import { createHash, randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { NextFunction, Request, RequestHandler, Response, Router } from 'express';
import { z } from 'zod';
import {
  isValidCalendarDate,
  withOptionalTransaction,
  type SchoolAppRole,
  type SchoolMobileQueryClient,
  type SchoolMobileRequest,
  type SchoolMobileSessionPrincipal,
} from './schoolMobileApp.js';

type Row = Record<string, unknown>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SESSION_TTL_DAYS = 30;

const SCHOOL_ONLY_SQL_PREDICATE = `(
  upper(coalesce(nullif(iw.organization_type_code, ''), nullif(ii.organization_type_code, ''), nullif(iip.institute_type, ''))) = 'ET-001'
  OR lower(coalesce(iw.site_template, '')) = 'school'
)`;

function asyncRoute(handler: (request: Request, response: Response, next: NextFunction) => Promise<void>): RequestHandler {
  return (request, response, next) => {
    handler(request, response, next).catch(next);
  };
}

function hashToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

function isoString(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

const safeHttpUrl = z
  .string()
  .trim()
  .max(500)
  .refine(
    (val) => {
      if (!val) return true;
      try {
        const parsed = new URL(val);
        return parsed.protocol === 'https:' || parsed.protocol === 'http:';
      } catch {
        return false;
      }
    },
    { message: 'URL must start with http:// or https://.' },
  );

export async function recordSchoolAudit(
  database: SchoolMobileQueryClient,
  principal: SchoolMobileSessionPrincipal,
  action: string,
  resourceType: string,
  resourceId: string,
  metadata: Record<string, unknown> = {},
): Promise<void> {
  try {
    await database.query(
      `INSERT INTO school_audit_events
         (id, institute_id, actor_account_id, actor_role, action, resource_type, resource_id, metadata_json)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)`,
      [
        randomUUID(),
        principal.instituteId,
        principal.accountId,
        principal.role,
        action,
        resourceType,
        resourceId,
        JSON.stringify(metadata),
      ],
    );
  } catch {
    // Non-blocking audit fallback if V2 migration is not yet applied on an older DB
  }
}

export interface AuthorizedChildSummary {
  studentAccountId: string;
  fullName: string;
  classOrBatch: string;
  rollNo: string;
  relationship: string;
}

/**
 * Returns ONLY explicitly approved children for a parent account in the active school.
 * Combines verified `school_parent_links` (status = 'approved') with legacy `linked_student_account_id`.
 */
export async function getApprovedParentChildren(
  database: SchoolMobileQueryClient,
  principal: SchoolMobileSessionPrincipal,
): Promise<AuthorizedChildSummary[]> {
  if (principal.role !== 'parent') return [];

  const childrenById = new Map<string, AuthorizedChildSummary>();

  const linksRes = await database
    .query(
      `SELECT l.student_account_id, l.relationship, a.full_name, a.class_or_batch, a.roll_or_emp_code
         FROM school_parent_links l
         JOIN school_app_accounts a ON a.id = l.student_account_id
        WHERE l.institute_id = $1
          AND l.parent_account_id = $2
          AND l.status = 'approved'
          AND a.institute_id = $1
          AND a.role = 'student'
          AND a.status = 'active'
          AND a.removed_at IS NULL
        ORDER BY a.full_name ASC`,
      [principal.instituteId, principal.accountId],
    )
    .catch(() => ({ rows: [] as Row[] }));

  for (const r of linksRes.rows) {
    const sid = String(r.student_account_id);
    childrenById.set(sid, {
      studentAccountId: sid,
      fullName: String(r.full_name ?? ''),
      classOrBatch: String(r.class_or_batch ?? ''),
      rollNo: String(r.roll_or_emp_code ?? ''),
      relationship: String(r.relationship ?? 'Parent'),
    });
  }

  if (principal.linkedStudentAccountId && !childrenById.has(principal.linkedStudentAccountId)) {
    const legacyRes = await database
      .query(
        `SELECT id, full_name, class_or_batch, roll_or_emp_code
           FROM school_app_accounts
          WHERE id = $1 AND institute_id = $2 AND role = 'student' AND status = 'active' AND removed_at IS NULL
          LIMIT 1`,
        [principal.linkedStudentAccountId, principal.instituteId],
      )
      .catch(() => ({ rows: [] as Row[] }));
    const r = legacyRes.rows[0];
    if (r) {
      const sid = String(r.id);
      childrenById.set(sid, {
        studentAccountId: sid,
        fullName: String(r.full_name ?? ''),
        classOrBatch: String(r.class_or_batch ?? ''),
        rollNo: String(r.roll_or_emp_code ?? ''),
        relationship: 'Parent',
      });
    }
  }

  return [...childrenById.values()];
}

export interface TeacherAssignmentScope {
  classSectionIds: Set<string>;
  classLabels: string[];
  classLabelsLower: Set<string>;
  subjectIds: Set<string>;
  subjectNamesLower: Set<string>;
}

const GENERIC_CLASS_LABELS = new Set([
  '',
  'all',
  'all classes',
  'faculty',
  'teacher',
  'teachers',
  'staff',
  'administration',
]);

export function normalizeClassLabel(label: string | null | undefined): string {
  return String(label ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function addClassLabelVariants(
  target: Set<string>,
  displayLabels: string[],
  raw: string | null | undefined,
): void {
  const cleaned = String(raw ?? '').trim();
  const norm = normalizeClassLabel(cleaned);
  if (!norm || GENERIC_CLASS_LABELS.has(norm)) return;
  if (!target.has(norm)) {
    target.add(norm);
    displayLabels.push(cleaned);
  }
  const withoutPrefix = norm.replace(/^class\s+/, '');
  if (withoutPrefix && withoutPrefix !== norm) {
    target.add(withoutPrefix);
  } else if (!norm.startsWith('class ') && /^\d+[a-z-]/i.test(norm)) {
    target.add(`class ${norm}`);
  }
}

/**
 * Resolves the authoritative set of classes and subjects assigned to the signed-in teacher
 * strictly from verified session identity (never from client-supplied IDs).
 */
export async function getTeacherAssignmentScope(
  database: SchoolMobileQueryClient,
  principal: SchoolMobileSessionPrincipal,
): Promise<TeacherAssignmentScope> {
  const classSectionIds = new Set<string>();
  const classLabels: string[] = [];
  const classLabelsLower = new Set<string>();
  const subjectIds = new Set<string>();
  const subjectNamesLower = new Set<string>();

  if (principal.role !== 'teacher') {
    return { classSectionIds, classLabels, classLabelsLower, subjectIds, subjectNamesLower };
  }

  for (const part of String(principal.classOrBatch ?? '').split(/[,;]/)) {
    addClassLabelVariants(classLabelsLower, classLabels, part);
  }

  const [clsRes, subjRes, ttRes] = await Promise.all([
    database
      .query(
        `SELECT id, grade_name, section_name
           FROM school_class_sections
          WHERE institute_id = $1 AND status = 'active' AND class_teacher_account_id = $2`,
        [principal.instituteId, principal.accountId],
      )
      .catch(() => ({ rows: [] as Row[] })),
    database
      .query(
        `SELECT s.id, s.class_section_id, s.name, c.grade_name, c.section_name
           FROM school_subjects s
           JOIN school_class_sections c ON c.id = s.class_section_id
          WHERE s.institute_id = $1 AND s.status <> 'archived' AND s.teacher_account_id = $2`,
        [principal.instituteId, principal.accountId],
      )
      .catch(() => ({ rows: [] as Row[] })),
    database
      .query(
        `SELECT class_section_id, class_label, subject_id, subject_name
           FROM school_timetable_entries
          WHERE institute_id = $1 AND status = 'active' AND teacher_account_id = $2`,
        [principal.instituteId, principal.accountId],
      )
      .catch(() => ({ rows: [] as Row[] })),
  ]);

  for (const r of clsRes.rows) {
    if (r.id) classSectionIds.add(String(r.id));
    addClassLabelVariants(
      classLabelsLower,
      classLabels,
      `${String(r.grade_name ?? '')}-${String(r.section_name ?? '')}`,
    );
  }
  for (const r of subjRes.rows) {
    if (r.id) subjectIds.add(String(r.id));
    if (r.class_section_id) classSectionIds.add(String(r.class_section_id));
    addClassLabelVariants(
      classLabelsLower,
      classLabels,
      `${String(r.grade_name ?? '')}-${String(r.section_name ?? '')}`,
    );
    const sName = String(r.name ?? '').trim().toLowerCase();
    if (sName) subjectNamesLower.add(sName);
  }
  for (const r of ttRes.rows) {
    if (r.class_section_id) classSectionIds.add(String(r.class_section_id));
    if (r.subject_id) subjectIds.add(String(r.subject_id));
    addClassLabelVariants(classLabelsLower, classLabels, String(r.class_label ?? ''));
    const sName = String(r.subject_name ?? '').trim().toLowerCase();
    if (sName) subjectNamesLower.add(sName);
  }

  return { classSectionIds, classLabels, classLabelsLower, subjectIds, subjectNamesLower };
}

export function isClassAllowedForTeacher(
  scope: TeacherAssignmentScope,
  classLabel?: string | null,
  classSectionId?: string | null,
): boolean {
  if (classSectionId && scope.classSectionIds.has(classSectionId)) return true;
  const norm = normalizeClassLabel(classLabel);
  if (!norm || GENERIC_CLASS_LABELS.has(norm)) return false;
  return scope.classLabelsLower.has(norm);
}

export async function isStudentAuthorizedForTeacher(
  database: SchoolMobileQueryClient,
  principal: SchoolMobileSessionPrincipal,
  studentAccountId: string,
  preloadedScope?: TeacherAssignmentScope,
): Promise<{ authorized: boolean; existsInSchool: boolean; classOrBatch: string }> {
  const stuRes = await database.query(
    `SELECT id, class_or_batch
       FROM school_app_accounts
      WHERE id = $1 AND institute_id = $2 AND role = 'student' AND removed_at IS NULL
      LIMIT 1`,
    [studentAccountId, principal.instituteId],
  );
  const stu = stuRes.rows[0];
  if (!stu) {
    return { authorized: false, existsInSchool: false, classOrBatch: '' };
  }
  const studentClass = String(stu.class_or_batch ?? '');
  if (principal.role === 'school_admin') {
    return { authorized: true, existsInSchool: true, classOrBatch: studentClass };
  }
  const scope = preloadedScope ?? (await getTeacherAssignmentScope(database, principal));
  if (isClassAllowedForTeacher(scope, studentClass, null)) {
    return { authorized: true, existsInSchool: true, classOrBatch: studentClass };
  }
  if (scope.classSectionIds.size > 0) {
    const enrollRes = await database
      .query(
        `SELECT class_section_id FROM school_enrollments
          WHERE institute_id = $1 AND student_account_id = $2 AND status = 'active'`,
        [principal.instituteId, studentAccountId],
      )
      .catch(() => ({ rows: [] as Row[] }));
    for (const r of enrollRes.rows) {
      if (scope.classSectionIds.has(String(r.class_section_id))) {
        return { authorized: true, existsInSchool: true, classOrBatch: studentClass };
      }
    }
  }
  return { authorized: false, existsInSchool: true, classOrBatch: studentClass };
}

/**
 * Resolves the target studentAccountId strictly within tenant and role boundaries.
 * - Student: only their own accountId (403 if requesting another student's ID).
 * - Parent: only an explicitly approved linked child (403 if requesting an unlinked studentId).
 * - Teacher: optional studentId verified to belong to the active institute AND an assigned class.
 * - School Admin: optional studentId verified to belong to the active institute.
 */
export async function resolveAuthorizedStudentId(
  database: SchoolMobileQueryClient,
  principal: SchoolMobileSessionPrincipal,
  requestedStudentId?: string | null,
): Promise<{ ok: true; studentId: string | null } | { ok: false; status: number; error: string }> {
  const reqId = typeof requestedStudentId === 'string' && requestedStudentId.trim() ? requestedStudentId.trim() : null;

  if (principal.role === 'student') {
    if (reqId && reqId !== principal.accountId) {
      return { ok: false, status: 403, error: 'Students can only access their own academic records.' };
    }
    return { ok: true, studentId: principal.accountId };
  }

  if (principal.role === 'parent') {
    const children = await getApprovedParentChildren(database, principal);
    if (reqId) {
      const allowed = children.some((c) => c.studentAccountId === reqId);
      if (!allowed) {
        return { ok: false, status: 403, error: 'You are not authorized to access records for this student.' };
      }
      return { ok: true, studentId: reqId };
    }
    return { ok: true, studentId: children[0]?.studentAccountId ?? null };
  }

  if (reqId) {
    if (!UUID_RE.test(reqId)) {
      return { ok: false, status: 400, error: 'Invalid student ID format.' };
    }
    const check = await isStudentAuthorizedForTeacher(database, principal, reqId);
    if (!check.existsInSchool) {
      return { ok: false, status: 404, error: 'Student not found in this school.' };
    }
    if (!check.authorized) {
      return { ok: false, status: 403, error: 'You are not assigned to this student’s class.' };
    }
    return { ok: true, studentId: reqId };
  }

  return { ok: true, studentId: null };
}

// Zod schemas for V2 domain endpoints
const switchOrgSchema = z.object({
  instituteId: z.string().trim().min(2).max(120),
  role: z.enum(['student', 'parent', 'teacher', 'school_admin']).optional(),
  password: z.string().min(1).max(128).optional(),
}).strict();

const createAcademicYearSchema = z.object({
  label: z.string().trim().min(3).max(40),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Start date must be YYYY-MM-DD.'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'End date must be YYYY-MM-DD.'),
  isCurrent: z.boolean().optional().default(true),
}).strict();

const createClassSectionSchema = z.object({
  academicYearId: z.string().uuid().optional().nullable(),
  gradeName: z.string().trim().min(1).max(60),
  sectionName: z.string().trim().min(1).max(20).default('A'),
  roomLabel: z.string().trim().max(40).optional().default(''),
  classTeacherAccountId: z.string().uuid().optional().nullable(),
}).strict();

const createSubjectSchema = z.object({
  classSectionId: z.string().uuid(),
  name: z.string().trim().min(2).max(80),
  code: z.string().trim().max(24).optional().default(''),
  iconKey: z.string().trim().max(32).optional().default('book'),
  accentColor: z.string().trim().max(20).optional().default('#0B63F6'),
  teacherAccountId: z.string().uuid().optional().nullable(),
}).strict();

const createEnrollmentSchema = z.object({
  academicYearId: z.string().uuid().optional().nullable(),
  classSectionId: z.string().uuid(),
  studentAccountId: z.string().uuid(),
  rollNo: z.string().trim().max(40).optional().default(''),
}).strict();

const createParentLinkSchema = z.object({
  parentAccountId: z.string().uuid().optional(),
  studentAccountId: z.string().uuid().optional(),
  studentLoginId: z.string().trim().min(2).max(120).optional(),
  relationship: z.enum(['Parent', 'Father', 'Mother', 'Guardian']).optional().default('Parent'),
}).strict();

const updateParentLinkSchema = z.object({
  status: z.enum(['approved', 'revoked']),
}).strict();

const createTimetableSchema = z.object({
  classSectionId: z.string().uuid().optional().nullable(),
  classLabel: z.string().trim().min(1).max(80).default('All Classes'),
  subjectId: z.string().uuid().optional().nullable(),
  subjectName: z.string().trim().min(1).max(80),
  teacherAccountId: z.string().uuid().optional().nullable(),
  teacherName: z.string().trim().max(120).optional().default(''),
  dayOfWeek: z.coerce.number().int().min(1).max(7),
  startTime: z.string().trim().min(3).max(20),
  endTime: z.string().trim().min(3).max(20),
  roomLabel: z.string().trim().max(40).optional().default(''),
  entryType: z.enum(['class', 'break', 'assembly', 'lab']).optional().default('class'),
  changeNotice: z.string().trim().max(240).optional().default(''),
}).strict();

const createLessonSchema = z.object({
  subjectId: z.string().uuid().optional().nullable(),
  classSectionId: z.string().uuid().optional().nullable(),
  subjectName: z.string().trim().min(1).max(80).default('General'),
  classLabel: z.string().trim().min(1).max(80).default('All Classes'),
  title: z.string().trim().min(2).max(180),
  summary: z.string().trim().max(2000).optional().default(''),
  chapterOrder: z.coerce.number().int().min(1).max(500).optional().default(1),
  videoUrl: safeHttpUrl.optional().default(''),
  durationLabel: z.string().trim().max(40).optional().default('30 min'),
  notesUrl: safeHttpUrl.optional().default(''),
  status: z.enum(['published', 'locked', 'draft']).optional().default('published'),
}).strict();

const lessonProgressSchema = z.object({
  progressPct: z.coerce.number().int().min(0).max(100),
}).strict();

const submitHomeworkSchema = z.object({
  submissionText: z.string().trim().min(2, 'Enter your answer or work summary.').max(4000),
  attachmentUrl: safeHttpUrl.optional().default(''),
}).strict();

const reviewHomeworkSchema = z.object({
  status: z.enum(['reviewed', 'needs_revision']),
  marksAwarded: z.coerce.number().min(0).max(1000).optional().nullable(),
  teacherFeedback: z.string().trim().max(1000).optional().default(''),
}).strict();

const submitTestAttemptSchema = z.object({
  answers: z.record(z.string(), z.enum(['A', 'B', 'C', 'D'])),
}).strict();

export function registerSchoolDomainV2Routes(
  router: Router,
  database: SchoolMobileQueryClient,
  requireSchoolMobileAuth: RequestHandler,
  requireMobileRoles: (...allowed: SchoolAppRole[]) => RequestHandler,
): void {
  // =========================================================================
  // 1. MULTI-ORGANISATION DISCOVERY & SERVER-VERIFIED CONTEXT SWITCHING
  // =========================================================================

  router.get('/mobile/v1/school/organizations', requireSchoolMobileAuth, asyncRoute(async (request, response) => {
    const p = (request as SchoolMobileRequest).schoolMobile!;
    const memberships: Array<{
      instituteId: string;
      instituteCode: string;
      instituteName: string;
      tagline: string;
      role: SchoolAppRole;
      accountId: string;
      accountSource: 'school_app' | 'center_owner';
      isCurrent: boolean;
    }> = [];

    if (p.accountSource === 'center_owner') {
      const ownerRes = await database.query(
        `SELECT u.id AS institute_id,
                coalesce(ii.institute_code, u.login_id) AS institute_code,
                coalesce(nullif(iw.title, ''), u.display_name, 'ELTNOY School') AS institute_name,
                coalesce(iw.tagline, 'Powered by ELTNOY School OS') AS tagline
           FROM users u
           LEFT JOIN institute_identifiers ii ON ii.institute_id = u.id
           LEFT JOIN institute_websites iw ON iw.institute_id = u.id
           LEFT JOIN institute_identity_profiles iip ON iip.institute_id = u.id
          WHERE u.id = $1 AND u.role = 'center' AND u.account_status = 'approved' AND ${SCHOOL_ONLY_SQL_PREDICATE}
          LIMIT 1`,
        [p.instituteId],
      );
      for (const r of ownerRes.rows) {
        memberships.push({
          instituteId: String(r.institute_id),
          instituteCode: String(r.institute_code),
          instituteName: String(r.institute_name),
          tagline: String(r.tagline),
          role: 'school_admin',
          accountId: p.accountId,
          accountSource: 'center_owner',
          isCurrent: String(r.institute_id) === p.instituteId,
        });
      }
    } else {
      // Find approved schools where this exact login_id holds an active account at the same role (plus current account)
      const selfAccRes = await database.query(
        `SELECT login_id, mobile, email FROM school_app_accounts WHERE id = $1 LIMIT 1`,
        [p.accountId],
      );
      const selfAcc = selfAccRes.rows[0];
      const loginId = String(selfAcc?.login_id ?? p.loginId).trim();

      const { rows } = await database.query(
        `SELECT a.id AS account_id, a.institute_id, a.role,
                coalesce(ii.institute_code, u.login_id) AS institute_code,
                coalesce(nullif(iw.title, ''), u.display_name, 'ELTNOY School') AS institute_name,
                coalesce(iw.tagline, 'Powered by ELTNOY School OS') AS tagline
           FROM school_app_accounts a
           JOIN users u ON u.id = a.institute_id AND u.role = 'center' AND u.account_status = 'approved'
           LEFT JOIN institute_identifiers ii ON ii.institute_id = u.id
           LEFT JOIN institute_websites iw ON iw.institute_id = u.id
           LEFT JOIN institute_identity_profiles iip ON iip.institute_id = u.id
          WHERE a.removed_at IS NULL
            AND a.status = 'active'
            AND ${SCHOOL_ONLY_SQL_PREDICATE}
            AND (
              a.id = $1
              OR (lower(a.login_id) = lower($2) AND a.role = $3)
            )
          ORDER BY (a.institute_id = $4) DESC, institute_name ASC
          LIMIT 50`,
        [p.accountId, loginId, p.role, p.instituteId],
      );
      for (const r of rows) {
        memberships.push({
          instituteId: String(r.institute_id),
          instituteCode: String(r.institute_code),
          instituteName: String(r.institute_name),
          tagline: String(r.tagline),
          role: String(r.role) as SchoolAppRole,
          accountId: String(r.account_id),
          accountSource: 'school_app',
          isCurrent: String(r.institute_id) === p.instituteId && String(r.account_id) === p.accountId,
        });
      }
    }

    response.json({ organizations: memberships });
  }));

  router.post('/mobile/v1/school/organizations/switch', requireSchoolMobileAuth, asyncRoute(async (request, response) => {
    const p = (request as SchoolMobileRequest).schoolMobile!;
    const parsed = switchOrgSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid organization selection.' });
      return;
    }
    const { instituteId: targetInstituteId, role: requestedRole, password } = parsed.data;

    if (p.accountSource === 'center_owner') {
      if (targetInstituteId !== p.instituteId) {
        response.status(403).json({ error: 'You do not have membership in the requested school.' });
        return;
      }
      response.status(400).json({ error: 'Already active in this school.' });
      return;
    }

    const selfAccRes = await database.query(
      `SELECT login_id, mobile, email FROM school_app_accounts WHERE id = $1 LIMIT 1`,
      [p.accountId],
    );
    const selfAcc = selfAccRes.rows[0];
    const loginId = String(selfAcc?.login_id ?? p.loginId).trim();

    const params: unknown[] = [targetInstituteId, loginId];
    let roleClause = '';
    if (requestedRole) {
      params.push(requestedRole);
      roleClause = ` AND a.role = $${params.length}`;
    }

    const targetRes = await database.query(
      `SELECT a.*,
              coalesce(ii.institute_code, u.login_id) AS institute_code,
              coalesce(nullif(iw.title, ''), u.display_name, 'ELTNOY School') AS institute_name,
              coalesce(iw.tagline, 'Powered by ELTNOY School OS') AS tagline
         FROM school_app_accounts a
         JOIN users u ON u.id = a.institute_id AND u.role = 'center' AND u.account_status = 'approved'
         LEFT JOIN institute_identifiers ii ON ii.institute_id = u.id
         LEFT JOIN institute_websites iw ON iw.institute_id = u.id
         LEFT JOIN institute_identity_profiles iip ON iip.institute_id = u.id
        WHERE a.institute_id = $1
          AND a.removed_at IS NULL
          AND a.status = 'active'
          AND ${SCHOOL_ONLY_SQL_PREDICATE}
          AND lower(a.login_id) = lower($2)
          ${roleClause}
        LIMIT 1`,
      params,
    );

    const target = targetRes.rows[0];
    if (!target) {
      response.status(403).json({ error: 'You do not have an active membership in that school.' });
      return;
    }
    if (String(target.id) !== p.accountId) {
      const passwordValid = Boolean(password) && (await bcrypt.compare(password!, String(target.password_hash ?? '')));
      if (!passwordValid) {
        response.status(401).json({ error: 'Password verification is required to switch to another school or role account.' });
        return;
      }
    }

    const rawToken = randomBytes(32).toString('base64url');
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
    await database.query(
      `INSERT INTO school_app_sessions
         (id, token_hash, account_id, account_source, institute_id, role, device_name, expires_at)
       VALUES ($1, $2, $3, 'school_app', $4, $5, 'ELTNOY School Switch', $6)`,
      [randomUUID(), tokenHash, String(target.id), String(target.institute_id), String(target.role), expiresAt.toISOString()],
    );

    await recordSchoolAudit(database, p, 'organization.switched', 'school', String(target.institute_id), {
      fromInstituteId: p.instituteId,
      toInstituteId: String(target.institute_id),
      toRole: String(target.role),
    });

    response.json({
      token: rawToken,
      expiresAt: expiresAt.toISOString(),
      account: {
        id: String(target.id),
        instituteId: String(target.institute_id),
        role: String(target.role) as SchoolAppRole,
        fullName: String(target.full_name ?? ''),
        loginId: String(target.login_id ?? ''),
        mobile: String(target.mobile ?? ''),
        email: String(target.email ?? ''),
        classOrBatch: String(target.class_or_batch ?? ''),
        rollOrEmpCode: String(target.roll_or_emp_code ?? ''),
        linkedStudentAccountId: target.linked_student_account_id ? String(target.linked_student_account_id) : null,
        status: 'active',
        lastLoginAt: isoString(target.last_login_at),
        createdAt: isoString(target.created_at),
      },
      institute: {
        instituteId: String(target.institute_id),
        instituteCode: String(target.institute_code),
        instituteName: String(target.institute_name),
        tagline: String(target.tagline),
      },
    });
  }));

  // =========================================================================
  // 2. PARENT LINKED CHILDREN & VERIFICATION WORKFLOW
  // =========================================================================

  router.get(
    '/mobile/v1/school/parent/children',
    requireSchoolMobileAuth,
    requireMobileRoles('parent'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      const children = await getApprovedParentChildren(database, p);
      response.json({ children });
    }),
  );

  router.get(
    '/mobile/v1/school/parent/overview',
    requireSchoolMobileAuth,
    requireMobileRoles('parent'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      const requestedStudentId = typeof request.query.studentId === 'string' ? request.query.studentId : null;
      const children = await getApprovedParentChildren(database, p);
      const authz = await resolveAuthorizedStudentId(database, p, requestedStudentId);
      if (!authz.ok) {
        response.status(authz.status).json({ error: authz.error });
        return;
      }
      const studentId = authz.studentId;
      if (!studentId) {
        response.json({
          children: [],
          activeChild: null,
          attendance: { total: 0, present: 0, absent: 0, late: 0, percent: 0, todayStatus: null },
          homework: { total: 0, submitted: 0, pending: 0 },
          recentResults: [],
          averageScorePct: 0,
        });
        return;
      }

      const activeChild = children.find((c) => c.studentAccountId === studentId) ?? null;

      const [attRes, hwRes, subRes, rcRes] = await Promise.all([
        database.query(
          `SELECT attendance_date, status FROM school_app_attendance
            WHERE institute_id = $1 AND student_account_id = $2
            ORDER BY attendance_date DESC LIMIT 60`,
          [p.instituteId, studentId],
        ),
        database.query(
          `SELECT id FROM school_app_homework
            WHERE institute_id = $1 AND removed_at IS NULL AND status = 'published'`,
          [p.instituteId],
        ),
        database
          .query(
            `SELECT homework_id, status FROM school_homework_submissions
              WHERE institute_id = $1 AND student_account_id = $2`,
            [p.instituteId, studentId],
          )
          .catch(() => ({ rows: [] as Row[] })),
        database.query(
          `SELECT id, exam_title, subject, marks_obtained, max_marks, grade, remarks, published_at
             FROM school_app_report_cards
            WHERE institute_id = $1 AND student_account_id = $2
            ORDER BY published_at DESC LIMIT 10`,
          [p.instituteId, studentId],
        ),
      ]);

      const present = attRes.rows.filter((r) => r.status === 'present').length;
      const absent = attRes.rows.filter((r) => r.status === 'absent').length;
      const late = attRes.rows.filter((r) => r.status === 'late').length;
      const totalAtt = attRes.rows.length;
      const todayStatus = attRes.rows[0] ? String(attRes.rows[0].status) : null;

      const submittedIds = new Set(subRes.rows.map((r) => String(r.homework_id)));
      const totalHw = hwRes.rows.length;
      const submittedHw = hwRes.rows.filter((h) => submittedIds.has(String(h.id))).length;

      const recentResults = rcRes.rows.map((r) => {
        const obtained = Number(r.marks_obtained ?? 0);
        const max = Number(r.max_marks ?? 100);
        const percentage = max > 0 ? Number(((obtained / max) * 100).toFixed(1)) : 0;
        return {
          id: String(r.id),
          examTitle: String(r.exam_title),
          subject: String(r.subject),
          marksObtained: obtained,
          maxMarks: max,
          percentage,
          grade: String(r.grade ?? ''),
          remarks: String(r.remarks ?? ''),
          publishedAt: isoString(r.published_at),
        };
      });

      const averageScorePct =
        recentResults.length > 0
          ? Math.round(recentResults.reduce((acc, item) => acc + item.percentage, 0) / recentResults.length)
          : 0;

      response.json({
        children,
        activeChild,
        attendance: {
          total: totalAtt,
          present,
          absent,
          late,
          percent: totalAtt > 0 ? Math.round(((present + late) / totalAtt) * 100) : 0,
          todayStatus,
        },
        homework: {
          total: totalHw,
          submitted: submittedHw,
          pending: Math.max(0, totalHw - submittedHw),
        },
        recentResults,
        averageScorePct,
      });
    }),
  );

  router.get(
    '/mobile/v1/school/parent-links',
    requireSchoolMobileAuth,
    requireMobileRoles('parent', 'school_admin'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      const params: unknown[] = [p.instituteId];
      let filter = '';
      if (p.role === 'parent') {
        params.push(p.accountId);
        filter = ` AND l.parent_account_id = $${params.length}`;
      }
      const { rows } = await database.query(
        `SELECT l.*, pa.full_name AS parent_name, pa.login_id AS parent_login_id,
                sa.full_name AS student_name, sa.class_or_batch, sa.roll_or_emp_code
           FROM school_parent_links l
           JOIN school_app_accounts pa ON pa.id = l.parent_account_id
           JOIN school_app_accounts sa ON sa.id = l.student_account_id
          WHERE l.institute_id = $1 ${filter}
          ORDER BY l.created_at DESC LIMIT 200`,
        params,
      );
      response.json({
        links: rows.map((r) => ({
          id: String(r.id),
          parentAccountId: String(r.parent_account_id),
          parentName: String(r.parent_name ?? ''),
          parentLoginId: String(r.parent_login_id ?? ''),
          studentAccountId: String(r.student_account_id),
          studentName: String(r.student_name ?? ''),
          classOrBatch: String(r.class_or_batch ?? ''),
          rollNo: String(r.roll_or_emp_code ?? ''),
          relationship: String(r.relationship ?? 'Parent'),
          status: String(r.status) as 'pending' | 'approved' | 'revoked',
          verifiedAt: isoString(r.verified_at),
          createdAt: isoString(r.created_at),
        })),
      });
    }),
  );

  router.post(
    '/mobile/v1/school/parent-links',
    requireSchoolMobileAuth,
    requireMobileRoles('parent', 'school_admin'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      const parsed = createParentLinkSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid parent link details.' });
        return;
      }
      const d = parsed.data;
      const parentId = p.role === 'parent' ? p.accountId : d.parentAccountId;
      if (!parentId) {
        response.status(400).json({ error: 'Parent account ID is required.' });
        return;
      }

      // Verify parent belongs to this school
      const parentRes = await database.query(
        `SELECT id FROM school_app_accounts
          WHERE id = $1 AND institute_id = $2 AND role = 'parent' AND removed_at IS NULL LIMIT 1`,
        [parentId, p.instituteId],
      );
      if (!parentRes.rows[0]) {
        response.status(404).json({ error: 'Parent account not found in this school.' });
        return;
      }

      // Resolve student in this school
      let studentId = d.studentAccountId ?? null;
      if (!studentId && d.studentLoginId) {
        const stuRes = await database.query(
          `SELECT id FROM school_app_accounts
            WHERE institute_id = $1 AND role = 'student' AND removed_at IS NULL
              AND (lower(login_id) = lower($2) OR lower(roll_or_emp_code) = lower($2))
            LIMIT 1`,
          [p.instituteId, d.studentLoginId],
        );
        studentId = stuRes.rows[0] ? String(stuRes.rows[0].id) : null;
      }
      if (!studentId) {
        response.status(404).json({ error: 'Student account not found in this school.' });
        return;
      }
      const stuCheck = await database.query(
        `SELECT id FROM school_app_accounts
          WHERE id = $1 AND institute_id = $2 AND role = 'student' AND removed_at IS NULL LIMIT 1`,
        [studentId, p.instituteId],
      );
      if (!stuCheck.rows[0]) {
        response.status(404).json({ error: 'Student account not found in this school.' });
        return;
      }

      // Only School Admin can immediately approve; parent self-requests start as pending!
      const initialStatus = p.role === 'school_admin' ? 'approved' : 'pending';
      const id = randomUUID();
      const { rows } = await database.query(
        `INSERT INTO school_parent_links
           (id, institute_id, parent_account_id, student_account_id, relationship, status, verified_by_account_id, verified_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (institute_id, parent_account_id, student_account_id)
         DO UPDATE SET relationship = EXCLUDED.relationship,
                       status = CASE WHEN $6 = 'approved' THEN 'approved' ELSE school_parent_links.status END,
                       verified_by_account_id = CASE WHEN $6 = 'approved' THEN $7 ELSE school_parent_links.verified_by_account_id END,
                       verified_at = CASE WHEN $6 = 'approved' THEN now() ELSE school_parent_links.verified_at END,
                       updated_at = now()
         RETURNING *`,
        [
          id,
          p.instituteId,
          parentId,
          studentId,
          d.relationship,
          initialStatus,
          p.role === 'school_admin' ? p.accountId : '',
          p.role === 'school_admin' ? new Date().toISOString() : null,
        ],
      );

      await recordSchoolAudit(database, p, 'parent_link.created', 'parent_link', String(rows[0].id), {
        parentAccountId: parentId,
        studentAccountId: studentId,
        status: initialStatus,
      });

      response.status(201).json({ link: rows[0] });
    }),
  );

  router.patch(
    '/mobile/v1/school/parent-links/:id',
    requireSchoolMobileAuth,
    requireMobileRoles('school_admin'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      const linkId = String(request.params.id ?? '');
      if (!UUID_RE.test(linkId)) {
        response.status(400).json({ error: 'Invalid parent link ID.' });
        return;
      }
      const parsed = updateParentLinkSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid status.' });
        return;
      }
      const { rows } = await database.query(
        `UPDATE school_parent_links
            SET status = $1,
                verified_by_account_id = $2,
                verified_at = CASE WHEN $1 = 'approved' THEN now() ELSE verified_at END,
                updated_at = now()
          WHERE id = $3 AND institute_id = $4
          RETURNING *`,
        [parsed.data.status, p.accountId, linkId, p.instituteId],
      );
      if (!rows[0]) {
        response.status(404).json({ error: 'Parent link not found.' });
        return;
      }
      await recordSchoolAudit(database, p, 'parent_link.status_changed', 'parent_link', linkId, {
        status: parsed.data.status,
      });
      response.json({ link: rows[0] });
    }),
  );

  // =========================================================================
  // 3. ACADEMIC STRUCTURE (YEARS, CLASSES/SECTIONS, SUBJECTS, ENROLLMENTS)
  // =========================================================================

  router.get('/mobile/v1/school/academic-years', requireSchoolMobileAuth, asyncRoute(async (request, response) => {
    const p = (request as SchoolMobileRequest).schoolMobile!;
    const { rows } = await database.query(
      `SELECT * FROM school_academic_years WHERE institute_id = $1 ORDER BY is_current DESC, start_date DESC LIMIT 20`,
      [p.instituteId],
    );
    response.json({
      academicYears: rows.map((r) => ({
        id: String(r.id),
        label: String(r.label),
        startDate: String(r.start_date).slice(0, 10),
        endDate: String(r.end_date).slice(0, 10),
        isCurrent: Boolean(r.is_current),
        status: String(r.status),
      })),
    });
  }));

  router.post(
    '/mobile/v1/school/academic-years',
    requireSchoolMobileAuth,
    requireMobileRoles('school_admin'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      const parsed = createAcademicYearSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid academic year.' });
        return;
      }
      const d = parsed.data;
      if (!isValidCalendarDate(d.startDate) || !isValidCalendarDate(d.endDate)) {
        response.status(400).json({ error: 'Start date and end date must be valid YYYY-MM-DD calendar dates.' });
        return;
      }
      if (d.endDate < d.startDate) {
        response.status(400).json({ error: 'End date must be on or after start date.' });
        return;
      }
      const id = randomUUID();
      const academicYear = await withOptionalTransaction(database, async (tx) => {
        if (d.isCurrent) {
          await tx.query(
            `UPDATE school_academic_years SET is_current = false, updated_at = now() WHERE institute_id = $1 AND is_current = true`,
            [p.instituteId],
          );
        }
        const { rows } = await tx.query(
          `INSERT INTO school_academic_years
             (id, institute_id, label, start_date, end_date, is_current, created_by_account_id)
           VALUES ($1, $2, $3, $4::date, $5::date, $6, $7)
           RETURNING *`,
          [id, p.instituteId, d.label, d.startDate, d.endDate, d.isCurrent, p.accountId],
        );
        return rows[0];
      });
      await recordSchoolAudit(database, p, 'academic_year.created', 'academic_year', id, { label: d.label });
      response.status(201).json({ academicYear });
    }),
  );

  router.get('/mobile/v1/school/classes', requireSchoolMobileAuth, asyncRoute(async (request, response) => {
    const p = (request as SchoolMobileRequest).schoolMobile!;
    const [clsRes, enrollRes, stuAccRes, teacherScope] = await Promise.all([
      database.query(
        `SELECT c.*, t.full_name AS class_teacher_name
           FROM school_class_sections c
           LEFT JOIN school_app_accounts t ON t.id = c.class_teacher_account_id
          WHERE c.institute_id = $1 AND c.status = 'active'
          ORDER BY c.grade_name ASC, c.section_name ASC LIMIT 100`,
        [p.instituteId],
      ),
      database
        .query(
          `SELECT class_section_id, count(DISTINCT student_account_id)::int AS cnt
             FROM school_enrollments
            WHERE institute_id = $1 AND status = 'active'
            GROUP BY class_section_id`,
          [p.instituteId],
        )
        .catch(() => ({ rows: [] as Row[] })),
      database
        .query(
          `SELECT lower(trim(coalesce(class_or_batch, ''))) AS cls_key, count(*)::int AS cnt
             FROM school_app_accounts
            WHERE institute_id = $1 AND role = 'student' AND status = 'active' AND removed_at IS NULL
            GROUP BY lower(trim(coalesce(class_or_batch, '')))`,
          [p.instituteId],
        )
        .catch(() => ({ rows: [] as Row[] })),
      p.role === 'teacher' ? getTeacherAssignmentScope(database, p) : Promise.resolve(null),
    ]);

    const enrollCountBySection = new Map<string, number>();
    for (const r of enrollRes.rows) {
      enrollCountBySection.set(String(r.class_section_id), Number(r.cnt ?? 0));
    }
    const accountCountByLabel = new Map<string, number>();
    for (const r of stuAccRes.rows) {
      const k = normalizeClassLabel(String(r.cls_key ?? ''));
      if (k) accountCountByLabel.set(k, (accountCountByLabel.get(k) ?? 0) + Number(r.cnt ?? 0));
    }

    const mapped = clsRes.rows
      .map((r) => {
        const id = String(r.id);
        const displayName = `${String(r.grade_name)}-${String(r.section_name)}`;
        const normDisplay = normalizeClassLabel(displayName);
        const enrollCnt = enrollCountBySection.get(id) ?? 0;
        const accCnt = accountCountByLabel.get(normDisplay) ?? 0;
        return {
          id,
          academicYearId: r.academic_year_id ? String(r.academic_year_id) : null,
          gradeName: String(r.grade_name),
          sectionName: String(r.section_name),
          displayName,
          roomLabel: String(r.room_label ?? ''),
          classTeacherAccountId: r.class_teacher_account_id ? String(r.class_teacher_account_id) : null,
          classTeacherName: String(r.class_teacher_name ?? ''),
          studentCount: Math.max(enrollCnt, accCnt),
        };
      })
      .filter((c) => {
        if (p.role !== 'teacher' || !teacherScope) return true;
        return (
          c.classTeacherAccountId === p.accountId ||
          isClassAllowedForTeacher(teacherScope, c.displayName, c.id)
        );
      });

    response.json({ classes: mapped });
  }));

  router.post(
    '/mobile/v1/school/classes',
    requireSchoolMobileAuth,
    requireMobileRoles('school_admin'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      const parsed = createClassSectionSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid class section.' });
        return;
      }
      const d = parsed.data;
      if (d.academicYearId) {
        const ayRes = await database.query(
          `SELECT id FROM school_academic_years WHERE id = $1 AND institute_id = $2 LIMIT 1`,
          [d.academicYearId, p.instituteId],
        );
        if (!ayRes.rows[0]) {
          response.status(404).json({ error: 'Academic year not found in this school.' });
          return;
        }
      }
      if (d.classTeacherAccountId) {
        const tRes = await database.query(
          `SELECT id FROM school_app_accounts
            WHERE id = $1 AND institute_id = $2 AND role IN ('teacher', 'school_admin') AND removed_at IS NULL
            LIMIT 1`,
          [d.classTeacherAccountId, p.instituteId],
        );
        if (!tRes.rows[0]) {
          response.status(404).json({ error: 'Class teacher account not found in this school.' });
          return;
        }
      }
      const id = randomUUID();
      const { rows } = await database.query(
        `INSERT INTO school_class_sections
           (id, institute_id, academic_year_id, grade_name, section_name, room_label, class_teacher_account_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [id, p.instituteId, d.academicYearId || null, d.gradeName, d.sectionName, d.roomLabel, d.classTeacherAccountId || null],
      );
      await recordSchoolAudit(database, p, 'class_section.created', 'class_section', id, {
        gradeName: d.gradeName,
        sectionName: d.sectionName,
      });
      response.status(201).json({ classSection: rows[0] });
    }),
  );

  router.get('/mobile/v1/school/subjects', requireSchoolMobileAuth, asyncRoute(async (request, response) => {
    const p = (request as SchoolMobileRequest).schoolMobile!;
    const requestedStudentId = typeof request.query.studentId === 'string' ? request.query.studentId : null;
    const authz = await resolveAuthorizedStudentId(database, p, requestedStudentId);
    if (!authz.ok) {
      response.status(authz.status).json({ error: authz.error });
      return;
    }
    const studentId = authz.studentId;

    const [subjectsRes, lessonsRes, progressRes, teacherScope] = await Promise.all([
      database.query(
        `SELECT s.*, c.grade_name, c.section_name, t.full_name AS teacher_name
           FROM school_subjects s
           JOIN school_class_sections c ON c.id = s.class_section_id
           LEFT JOIN school_app_accounts t ON t.id = s.teacher_account_id
          WHERE s.institute_id = $1 AND s.status <> 'archived'
          ORDER BY s.name ASC LIMIT 200`,
        [p.instituteId],
      ),
      database.query(
        `SELECT id, subject_id, status FROM school_lessons
          WHERE institute_id = $1 AND status <> 'draft'`,
        [p.instituteId],
      ),
      studentId
        ? database.query(
            `SELECT lesson_id, progress_pct, completed_at FROM school_lesson_progress
              WHERE institute_id = $1 AND student_account_id = $2`,
            [p.instituteId, studentId],
          )
        : Promise.resolve({ rows: [] as Row[] }),
      p.role === 'teacher' ? getTeacherAssignmentScope(database, p) : Promise.resolve(null),
    ]);

    const progressByLesson = new Map<string, number>();
    for (const r of progressRes.rows) {
      progressByLesson.set(String(r.lesson_id), Number(r.progress_pct ?? 0));
    }

    const lessonsBySubject = new Map<string, string[]>();
    for (const l of lessonsRes.rows) {
      const sid = l.subject_id ? String(l.subject_id) : '';
      if (!sid) continue;
      const arr = lessonsBySubject.get(sid) ?? [];
      arr.push(String(l.id));
      lessonsBySubject.set(sid, arr);
    }

    const subjects = subjectsRes.rows
      .map((r) => {
        const subjectId = String(r.id);
        const classSectionId = String(r.class_section_id);
        const classLabel = `${String(r.grade_name)}-${String(r.section_name)}`;
        const lessonIds = lessonsBySubject.get(subjectId) ?? [];
        let progressPct = 0;
        if (lessonIds.length > 0 && studentId) {
          const sum = lessonIds.reduce((acc, lid) => acc + (progressByLesson.get(lid) ?? 0), 0);
          progressPct = Math.round(sum / lessonIds.length);
        }
        return {
          id: subjectId,
          classSectionId,
          classLabel,
          name: String(r.name),
          code: String(r.code ?? ''),
          iconKey: String(r.icon_key ?? 'book'),
          accentColor: String(r.accent_color ?? '#0B63F6'),
          teacherAccountId: r.teacher_account_id ? String(r.teacher_account_id) : null,
          teacherName: String(r.teacher_name ?? ''),
          status: String(r.status) as 'active' | 'completed',
          lessonCount: lessonIds.length,
          progressPct,
        };
      })
      .filter((s) => {
        if (p.role !== 'teacher' || !teacherScope) return true;
        return (
          s.teacherAccountId === p.accountId ||
          isClassAllowedForTeacher(teacherScope, s.classLabel, s.classSectionId)
        );
      });

    response.json({ subjects });
  }));

  router.post(
    '/mobile/v1/school/subjects',
    requireSchoolMobileAuth,
    requireMobileRoles('school_admin', 'teacher'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      const parsed = createSubjectSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid subject details.' });
        return;
      }
      const d = parsed.data;
      const clsCheck = await database.query(
        `SELECT id, grade_name, section_name FROM school_class_sections WHERE id = $1 AND institute_id = $2 LIMIT 1`,
        [d.classSectionId, p.instituteId],
      );
      if (!clsCheck.rows[0]) {
        response.status(404).json({ error: 'Class section not found in this school.' });
        return;
      }
      if (p.role === 'teacher') {
        const scope = await getTeacherAssignmentScope(database, p);
        const classLabel = `${String(clsCheck.rows[0].grade_name ?? '')}-${String(clsCheck.rows[0].section_name ?? '')}`;
        if (!isClassAllowedForTeacher(scope, classLabel, d.classSectionId)) {
          response.status(403).json({ error: 'You are not assigned to this class section.' });
          return;
        }
      }
      if (p.role === 'school_admin' && d.teacherAccountId) {
        const tRes = await database.query(
          `SELECT id FROM school_app_accounts
            WHERE id = $1 AND institute_id = $2 AND role IN ('teacher', 'school_admin') AND removed_at IS NULL
            LIMIT 1`,
          [d.teacherAccountId, p.instituteId],
        );
        if (!tRes.rows[0]) {
          response.status(404).json({ error: 'Teacher account not found in this school.' });
          return;
        }
      }
      const id = randomUUID();
      const teacherId = p.role === 'teacher' ? p.accountId : (d.teacherAccountId || null);
      const { rows } = await database.query(
        `INSERT INTO school_subjects
           (id, institute_id, class_section_id, name, code, icon_key, accent_color, teacher_account_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [id, p.instituteId, d.classSectionId, d.name, d.code, d.iconKey, d.accentColor, teacherId],
      );
      await recordSchoolAudit(database, p, 'subject.created', 'subject', id, {
        classSectionId: d.classSectionId,
        name: d.name,
      });
      response.status(201).json({ subject: rows[0] });
    }),
  );

  router.post(
    '/mobile/v1/school/enrollments',
    requireSchoolMobileAuth,
    requireMobileRoles('school_admin'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      const parsed = createEnrollmentSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid enrollment.' });
        return;
      }
      const d = parsed.data;
      const [clsRes, stuRes, ayRes] = await Promise.all([
        database.query(`SELECT id FROM school_class_sections WHERE id = $1 AND institute_id = $2 LIMIT 1`, [d.classSectionId, p.instituteId]),
        database.query(`SELECT id FROM school_app_accounts WHERE id = $1 AND institute_id = $2 AND role = 'student' AND removed_at IS NULL LIMIT 1`, [d.studentAccountId, p.instituteId]),
        d.academicYearId
          ? database.query(`SELECT id FROM school_academic_years WHERE id = $1 AND institute_id = $2 LIMIT 1`, [d.academicYearId, p.instituteId])
          : Promise.resolve({ rows: [{ id: 'ok' }] }),
      ]);
      if (!clsRes.rows[0] || !stuRes.rows[0] || !ayRes.rows[0]) {
        response.status(404).json({ error: 'Academic year, class section, or student not found in this school.' });
        return;
      }
      const id = randomUUID();
      const { rows } = await database.query(
        `INSERT INTO school_enrollments
           (id, institute_id, academic_year_id, class_section_id, student_account_id, roll_no)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (institute_id, class_section_id, student_account_id)
         DO UPDATE SET roll_no = EXCLUDED.roll_no, status = 'active', updated_at = now()
         RETURNING *`,
        [id, p.instituteId, d.academicYearId || null, d.classSectionId, d.studentAccountId, d.rollNo],
      );
      response.status(201).json({ enrollment: rows[0] });
    }),
  );

  // =========================================================================
  // 4. WEEKLY TIMETABLE
  // =========================================================================

  router.get('/mobile/v1/school/timetable', requireSchoolMobileAuth, asyncRoute(async (request, response) => {
    const p = (request as SchoolMobileRequest).schoolMobile!;
    const requestedStudentId = typeof request.query.studentId === 'string' ? request.query.studentId : null;
    const authz = await resolveAuthorizedStudentId(database, p, requestedStudentId);
    if (!authz.ok) {
      response.status(authz.status).json({ error: authz.error });
      return;
    }

    const rawDate = typeof request.query.date === 'string' ? request.query.date.trim() : '';
    let resolvedDate: string | null = null;
    let derivedDayFromDate: number | null = null;
    if (rawDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
        response.status(400).json({ error: 'Invalid date format. Expected YYYY-MM-DD.' });
        return;
      }
      const parsedDate = new Date(`${rawDate}T00:00:00Z`);
      if (Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== rawDate) {
        response.status(400).json({ error: 'Invalid calendar date.' });
        return;
      }
      resolvedDate = rawDate;
      const utcDay = parsedDate.getUTCDay(); // 0=Sun..6=Sat
      derivedDayFromDate = utcDay === 0 ? 7 : utcDay;
    }

    const rawDay = typeof request.query.dayOfWeek === 'string' ? request.query.dayOfWeek.trim() : '';
    let dayParam: number | null = derivedDayFromDate;
    if (rawDay) {
      const parsedDay = Number(rawDay);
      if (!Number.isInteger(parsedDay) || parsedDay < 1 || parsedDay > 7) {
        response.status(400).json({ error: 'dayOfWeek must be an integer between 1 and 7.' });
        return;
      }
      dayParam = parsedDay;
    }

    const params: unknown[] = [p.instituteId];
    let where = `institute_id = $1 AND status = 'active'`;
    if (dayParam !== null) {
      params.push(dayParam);
      where += ` AND day_of_week = $${params.length}`;
    }

    // Scope students strictly to their own class/section (plus school-wide entries)
    if (p.role === 'student' && p.classOrBatch && p.classOrBatch.trim()) {
      params.push(p.classOrBatch.trim());
      where += ` AND (lower(coalesce(class_label, '')) = lower($${params.length}) OR lower(coalesce(class_label, '')) IN ('', 'all classes', 'all'))`;
    }

    const [ttRes, teacherScope] = await Promise.all([
      database.query(
        `SELECT * FROM school_timetable_entries
          WHERE ${where}
          ORDER BY day_of_week ASC, start_time ASC LIMIT 200`,
        params,
      ),
      p.role === 'teacher' ? getTeacherAssignmentScope(database, p) : Promise.resolve(null),
    ]);

    const filteredRows = ttRes.rows.filter((r) => {
      if (p.role !== 'teacher' || !teacherScope) return true;
      const entryTeacherId = r.teacher_account_id ? String(r.teacher_account_id) : null;
      if (entryTeacherId === p.accountId) return true;
      const entryClassLabel = String(r.class_label ?? '');
      const entryClassId = r.class_section_id ? String(r.class_section_id) : null;
      if (isClassAllowedForTeacher(teacherScope, entryClassLabel, entryClassId)) return true;
      const entryType = String(r.entry_type ?? 'class');
      if (entryType === 'break' || entryType === 'assembly') {
        const normLabel = normalizeClassLabel(entryClassLabel);
        return normLabel === '' || normLabel === 'all classes' || normLabel === 'all';
      }
      return false;
    });

    response.json({
      date: resolvedDate,
      dayOfWeek: dayParam,
      entries: filteredRows.map((r) => ({
        id: String(r.id),
        classSectionId: r.class_section_id ? String(r.class_section_id) : null,
        classLabel: String(r.class_label ?? 'All Classes'),
        subjectId: r.subject_id ? String(r.subject_id) : null,
        subjectName: String(r.subject_name),
        teacherName: String(r.teacher_name ?? ''),
        dayOfWeek: Number(r.day_of_week),
        startTime: String(r.start_time),
        endTime: String(r.end_time),
        roomLabel: String(r.room_label ?? ''),
        entryType: String(r.entry_type) as 'class' | 'break' | 'assembly' | 'lab',
        changeNotice: String(r.change_notice ?? ''),
      })),
    });
  }));

  router.post(
    '/mobile/v1/school/timetable',
    requireSchoolMobileAuth,
    requireMobileRoles('teacher', 'school_admin'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      const parsed = createTimetableSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid timetable entry.' });
        return;
      }
      const d = parsed.data;
      if (p.role === 'teacher') {
        const scope = await getTeacherAssignmentScope(database, p);
        if (!isClassAllowedForTeacher(scope, d.classLabel, d.classSectionId || null)) {
          response.status(403).json({ error: 'You can only schedule periods for your assigned classes.' });
          return;
        }
      }
      if (d.classSectionId) {
        const clsRes = await database.query(
          `SELECT id FROM school_class_sections WHERE id = $1 AND institute_id = $2 LIMIT 1`,
          [d.classSectionId, p.instituteId],
        );
        if (!clsRes.rows[0]) {
          response.status(404).json({ error: 'Class section not found in this school.' });
          return;
        }
      }
      if (d.subjectId) {
        const subRes = await database.query(
          `SELECT id FROM school_subjects WHERE id = $1 AND institute_id = $2 LIMIT 1`,
          [d.subjectId, p.instituteId],
        );
        if (!subRes.rows[0]) {
          response.status(404).json({ error: 'Subject not found in this school.' });
          return;
        }
      }
      if (p.role === 'school_admin' && d.teacherAccountId) {
        const tRes = await database.query(
          `SELECT id FROM school_app_accounts
            WHERE id = $1 AND institute_id = $2 AND role IN ('teacher', 'school_admin') AND removed_at IS NULL
            LIMIT 1`,
          [d.teacherAccountId, p.instituteId],
        );
        if (!tRes.rows[0]) {
          response.status(404).json({ error: 'Teacher account not found in this school.' });
          return;
        }
      }
      const id = randomUUID();
      const { rows } = await database.query(
        `INSERT INTO school_timetable_entries
           (id, institute_id, class_section_id, class_label, subject_id, subject_name, teacher_account_id, teacher_name,
            day_of_week, start_time, end_time, room_label, entry_type, change_notice)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
         RETURNING *`,
        [
          id,
          p.instituteId,
          d.classSectionId || null,
          d.classLabel,
          d.subjectId || null,
          d.subjectName,
          p.role === 'teacher' ? p.accountId : (d.teacherAccountId || null),
          p.role === 'teacher' ? p.fullName : (d.teacherName || p.fullName),
          d.dayOfWeek,
          d.startTime,
          d.endTime,
          d.roomLabel,
          d.entryType,
          d.changeNotice,
        ],
      );
      await recordSchoolAudit(database, p, 'timetable.created', 'timetable_entry', id, {
        classLabel: d.classLabel,
        subjectName: d.subjectName,
        dayOfWeek: d.dayOfWeek,
      });
      response.status(201).json({ entry: rows[0] });
    }),
  );

  // =========================================================================
  // 5. LESSONS & RECORDED LESSON PLAYER PROGRESS
  // =========================================================================

  router.get('/mobile/v1/school/lessons', requireSchoolMobileAuth, asyncRoute(async (request, response) => {
    const p = (request as SchoolMobileRequest).schoolMobile!;
    const subjectId = typeof request.query.subjectId === 'string' && UUID_RE.test(request.query.subjectId)
      ? request.query.subjectId
      : null;
    const requestedStudentId = typeof request.query.studentId === 'string' ? request.query.studentId : null;
    const authz = await resolveAuthorizedStudentId(database, p, requestedStudentId);
    if (!authz.ok) {
      response.status(authz.status).json({ error: authz.error });
      return;
    }

    const params: unknown[] = [p.instituteId];
    let where = `institute_id = $1`;
    if (p.role === 'student' || p.role === 'parent') {
      where += ` AND status <> 'draft'`;
    }
    if (subjectId) {
      params.push(subjectId);
      where += ` AND subject_id = $${params.length}`;
    }

    const [lessonsRes, progressRes, teacherScope] = await Promise.all([
      database.query(
        `SELECT * FROM school_lessons WHERE ${where} ORDER BY chapter_order ASC, created_at ASC LIMIT 200`,
        params,
      ),
      authz.studentId
        ? database.query(
            `SELECT lesson_id, progress_pct, completed_at FROM school_lesson_progress
              WHERE institute_id = $1 AND student_account_id = $2`,
            [p.instituteId, authz.studentId],
          )
        : Promise.resolve({ rows: [] as Row[] }),
      p.role === 'teacher' ? getTeacherAssignmentScope(database, p) : Promise.resolve(null),
    ]);

    const progressMap = new Map<string, { progressPct: number; completedAt: string | null }>();
    for (const r of progressRes.rows) {
      progressMap.set(String(r.lesson_id), {
        progressPct: Number(r.progress_pct ?? 0),
        completedAt: isoString(r.completed_at),
      });
    }

    const filteredLessons = lessonsRes.rows.filter((r) => {
      if (p.role !== 'teacher' || !teacherScope) return true;
      if (r.created_by_account_id && String(r.created_by_account_id) === p.accountId) return true;
      if (r.subject_id && teacherScope.subjectIds.has(String(r.subject_id))) return true;
      return isClassAllowedForTeacher(
        teacherScope,
        String(r.class_label ?? ''),
        r.class_section_id ? String(r.class_section_id) : null,
      );
    });

    response.json({
      lessons: filteredLessons.map((r) => {
        const lid = String(r.id);
        const prog = progressMap.get(lid);
        return {
          id: lid,
          subjectId: r.subject_id ? String(r.subject_id) : null,
          subjectName: String(r.subject_name ?? 'General'),
          classLabel: String(r.class_label ?? 'All Classes'),
          title: String(r.title),
          summary: String(r.summary ?? ''),
          chapterOrder: Number(r.chapter_order ?? 1),
          videoUrl: String(r.video_url ?? ''),
          durationLabel: String(r.duration_label ?? '30 min'),
          notesUrl: String(r.notes_url ?? ''),
          teacherName: String(r.teacher_name ?? ''),
          status: String(r.status) as 'published' | 'locked' | 'draft',
          progressPct: prog?.progressPct ?? 0,
          completedAt: prog?.completedAt ?? null,
        };
      }),
    });
  }));

  router.post(
    '/mobile/v1/school/lessons',
    requireSchoolMobileAuth,
    requireMobileRoles('teacher', 'school_admin'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      const parsed = createLessonSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid lesson.' });
        return;
      }
      const d = parsed.data;
      if (p.role === 'teacher') {
        const scope = await getTeacherAssignmentScope(database, p);
        const allowed =
          (d.subjectId && scope.subjectIds.has(d.subjectId)) ||
          isClassAllowedForTeacher(scope, d.classLabel, d.classSectionId || null);
        if (!allowed) {
          response.status(403).json({ error: 'You can only publish lessons for your assigned classes or subjects.' });
          return;
        }
      }
      if (d.subjectId) {
        const subRes = await database.query(
          `SELECT id FROM school_subjects WHERE id = $1 AND institute_id = $2 LIMIT 1`,
          [d.subjectId, p.instituteId],
        );
        if (!subRes.rows[0]) {
          response.status(404).json({ error: 'Subject not found in this school.' });
          return;
        }
      }
      if (d.classSectionId) {
        const clsRes = await database.query(
          `SELECT id FROM school_class_sections WHERE id = $1 AND institute_id = $2 LIMIT 1`,
          [d.classSectionId, p.instituteId],
        );
        if (!clsRes.rows[0]) {
          response.status(404).json({ error: 'Class section not found in this school.' });
          return;
        }
      }
      const id = randomUUID();
      const { rows } = await database.query(
        `INSERT INTO school_lessons
           (id, institute_id, subject_id, class_section_id, subject_name, class_label, title, summary,
            chapter_order, video_url, duration_label, notes_url, teacher_name, status, created_by_account_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
         RETURNING *`,
        [
          id,
          p.instituteId,
          d.subjectId || null,
          d.classSectionId || null,
          d.subjectName,
          d.classLabel,
          d.title,
          d.summary,
          d.chapterOrder,
          d.videoUrl,
          d.durationLabel,
          d.notesUrl,
          p.fullName,
          d.status,
          p.accountId,
        ],
      );
      await recordSchoolAudit(database, p, 'lesson.created', 'lesson', id, {
        classLabel: d.classLabel,
        subjectName: d.subjectName,
        title: d.title,
      });
      response.status(201).json({ lesson: rows[0] });
    }),
  );

  router.post(
    '/mobile/v1/school/lessons/:id/progress',
    requireSchoolMobileAuth,
    requireMobileRoles('student'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      const lessonId = String(request.params.id ?? '');
      if (!UUID_RE.test(lessonId)) {
        response.status(400).json({ error: 'Invalid lesson ID.' });
        return;
      }
      const parsed = lessonProgressSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid progress.' });
        return;
      }
      const lessonCheck = await database.query(
        `SELECT id, status FROM school_lessons WHERE id = $1 AND institute_id = $2 LIMIT 1`,
        [lessonId, p.instituteId],
      );
      if (!lessonCheck.rows[0] || lessonCheck.rows[0].status !== 'published') {
        response.status(404).json({ error: 'Published lesson not found in this school.' });
        return;
      }
      const isComplete = parsed.data.progressPct >= 100;
      const { rows } = await database.query(
        `INSERT INTO school_lesson_progress (id, institute_id, student_account_id, lesson_id, progress_pct, completed_at)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (institute_id, student_account_id, lesson_id)
         DO UPDATE SET progress_pct = GREATEST(school_lesson_progress.progress_pct, EXCLUDED.progress_pct),
                       completed_at = COALESCE(school_lesson_progress.completed_at, EXCLUDED.completed_at),
                       updated_at = now()
         RETURNING *`,
        [randomUUID(), p.instituteId, p.accountId, lessonId, parsed.data.progressPct, isComplete ? new Date().toISOString() : null],
      );
      response.json({
        progress: {
          lessonId,
          progressPct: Number(rows[0].progress_pct),
          completedAt: isoString(rows[0].completed_at),
        },
      });
    }),
  );

  // =========================================================================
  // 6. HOMEWORK SUBMISSIONS & TEACHER FEEDBACK
  // =========================================================================

  router.get('/mobile/v1/school/homework/submissions', requireSchoolMobileAuth, asyncRoute(async (request, response) => {
    const p = (request as SchoolMobileRequest).schoolMobile!;
    const homeworkId = typeof request.query.homeworkId === 'string' && UUID_RE.test(request.query.homeworkId)
      ? request.query.homeworkId
      : null;
    const requestedStudentId = typeof request.query.studentId === 'string' ? request.query.studentId : null;
    const authz = await resolveAuthorizedStudentId(database, p, requestedStudentId);
    if (!authz.ok) {
      response.status(authz.status).json({ error: authz.error });
      return;
    }
    if ((p.role === 'student' || p.role === 'parent') && !authz.studentId) {
      response.json({ submissions: [] });
      return;
    }

    const params: unknown[] = [p.instituteId];
    let where = `s.institute_id = $1`;
    if (authz.studentId) {
      params.push(authz.studentId);
      where += ` AND s.student_account_id = $${params.length}`;
    }
    if (homeworkId) {
      params.push(homeworkId);
      where += ` AND s.homework_id = $${params.length}`;
    }

    const [subRes, teacherScope] = await Promise.all([
      database.query(
        `SELECT s.*, a.full_name AS student_name, a.class_or_batch,
                h.title AS homework_title, h.subject, h.batch_name, h.due_date, h.created_by_account_id AS hw_created_by
           FROM school_homework_submissions s
           JOIN school_app_accounts a ON a.id = s.student_account_id
           JOIN school_app_homework h ON h.id = s.homework_id
          WHERE ${where}
          ORDER BY s.submitted_at DESC LIMIT 200`,
        params,
      ),
      p.role === 'teacher' ? getTeacherAssignmentScope(database, p) : Promise.resolve(null),
    ]);

    const filteredRows = subRes.rows.filter((r) => {
      if (p.role !== 'teacher' || !teacherScope) return true;
      if (r.hw_created_by && String(r.hw_created_by) === p.accountId) return true;
      return (
        isClassAllowedForTeacher(teacherScope, String(r.class_or_batch ?? '')) ||
        isClassAllowedForTeacher(teacherScope, String(r.batch_name ?? ''))
      );
    });

    response.json({
      submissions: filteredRows.map((r) => ({
        id: String(r.id),
        homeworkId: String(r.homework_id),
        homeworkTitle: String(r.homework_title ?? ''),
        subject: String(r.subject ?? ''),
        dueDate: String(r.due_date ?? ''),
        studentAccountId: String(r.student_account_id),
        studentName: String(r.student_name ?? ''),
        classOrBatch: String(r.class_or_batch ?? ''),
        submissionText: String(r.submission_text ?? ''),
        attachmentUrl: String(r.attachment_url ?? ''),
        status: String(r.status) as 'submitted' | 'reviewed' | 'needs_revision',
        marksAwarded: r.marks_awarded !== null && r.marks_awarded !== undefined ? Number(r.marks_awarded) : null,
        teacherFeedback: String(r.teacher_feedback ?? ''),
        submittedAt: isoString(r.submitted_at),
        reviewedAt: isoString(r.reviewed_at),
      })),
    });
  }));

  router.post(
    '/mobile/v1/school/homework/:id/submissions',
    requireSchoolMobileAuth,
    requireMobileRoles('student'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      const homeworkId = String(request.params.id ?? '');
      if (!UUID_RE.test(homeworkId)) {
        response.status(400).json({ error: 'Invalid homework ID.' });
        return;
      }
      const parsed = submitHomeworkSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid submission.' });
        return;
      }
      const hwCheck = await database.query(
        `SELECT id FROM school_app_homework
          WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL AND status = 'published' LIMIT 1`,
        [homeworkId, p.instituteId],
      );
      if (!hwCheck.rows[0]) {
        response.status(404).json({ error: 'Homework assignment not found in this school.' });
        return;
      }

      const id = randomUUID();
      const { rows } = await database.query(
        `INSERT INTO school_homework_submissions
           (id, institute_id, homework_id, student_account_id, submission_text, attachment_url, status, submitted_at)
         VALUES ($1, $2, $3, $4, $5, $6, 'submitted', now())
         ON CONFLICT (institute_id, homework_id, student_account_id)
         DO UPDATE SET submission_text = EXCLUDED.submission_text,
                       attachment_url = EXCLUDED.attachment_url,
                       status = 'submitted',
                       submitted_at = now(),
                       updated_at = now()
         RETURNING *`,
        [id, p.instituteId, homeworkId, p.accountId, parsed.data.submissionText, parsed.data.attachmentUrl],
      );
      response.status(201).json({ submission: rows[0] });
    }),
  );

  router.patch(
    '/mobile/v1/school/homework/submissions/:id/review',
    requireSchoolMobileAuth,
    requireMobileRoles('teacher', 'school_admin'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      const submissionId = String(request.params.id ?? '');
      if (!UUID_RE.test(submissionId)) {
        response.status(400).json({ error: 'Invalid submission ID.' });
        return;
      }
      const parsed = reviewHomeworkSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid review payload.' });
        return;
      }
      if (p.role === 'teacher') {
        const subMetaRes = await database.query(
          `SELECT s.id, a.class_or_batch, h.batch_name, h.created_by_account_id
             FROM school_homework_submissions s
             JOIN school_app_accounts a ON a.id = s.student_account_id
             JOIN school_app_homework h ON h.id = s.homework_id
            WHERE s.id = $1 AND s.institute_id = $2
            LIMIT 1`,
          [submissionId, p.instituteId],
        );
        const subMeta = subMetaRes.rows[0];
        if (!subMeta) {
          response.status(404).json({ error: 'Submission not found in this school.' });
          return;
        }
        const scope = await getTeacherAssignmentScope(database, p);
        const authorized =
          (subMeta.created_by_account_id && String(subMeta.created_by_account_id) === p.accountId) ||
          isClassAllowedForTeacher(scope, String(subMeta.class_or_batch ?? '')) ||
          isClassAllowedForTeacher(scope, String(subMeta.batch_name ?? ''));
        if (!authorized) {
          response.status(403).json({ error: 'You are not assigned to review submissions for this class.' });
          return;
        }
      }
      const { rows } = await database.query(
        `UPDATE school_homework_submissions
            SET status = $1,
                marks_awarded = $2,
                teacher_feedback = $3,
                reviewed_by_account_id = $4,
                reviewed_at = now(),
                updated_at = now()
          WHERE id = $5 AND institute_id = $6
          RETURNING *`,
        [parsed.data.status, parsed.data.marksAwarded ?? null, parsed.data.teacherFeedback, p.accountId, submissionId, p.instituteId],
      );
      if (!rows[0]) {
        response.status(404).json({ error: 'Submission not found in this school.' });
        return;
      }
      await recordSchoolAudit(database, p, 'homework.reviewed', 'homework_submission', submissionId, {
        status: parsed.data.status,
        marksAwarded: parsed.data.marksAwarded ?? null,
      });
      response.json({ submission: rows[0] });
    }),
  );

  // =========================================================================
  // 7. SECURE ONLINE TEST ATTEMPTS (SERVER-SIDE SCORING)
  // =========================================================================

  router.get('/mobile/v1/school/tests/attempts', requireSchoolMobileAuth, asyncRoute(async (request, response) => {
    const p = (request as SchoolMobileRequest).schoolMobile!;
    const requestedStudentId = typeof request.query.studentId === 'string' ? request.query.studentId : null;
    const authz = await resolveAuthorizedStudentId(database, p, requestedStudentId);
    if (!authz.ok) {
      response.status(authz.status).json({ error: authz.error });
      return;
    }
    if ((p.role === 'student' || p.role === 'parent') && !authz.studentId) {
      response.json({ attempts: [] });
      return;
    }

    const params: unknown[] = [p.instituteId];
    let where = `t.institute_id = $1`;
    if (authz.studentId) {
      params.push(authz.studentId);
      where += ` AND t.student_account_id = $${params.length}`;
    }
    const [attRes, teacherScope] = await Promise.all([
      database.query(
        `SELECT t.*, a.full_name AS student_name, a.class_or_batch
           FROM school_test_attempts t
           JOIN school_app_accounts a ON a.id = t.student_account_id
          WHERE ${where}
          ORDER BY t.submitted_at DESC NULLS LAST, t.created_at DESC LIMIT 100`,
        params,
      ),
      p.role === 'teacher' ? getTeacherAssignmentScope(database, p) : Promise.resolve(null),
    ]);

    const filteredRows = attRes.rows.filter((r) => {
      if (p.role !== 'teacher' || !teacherScope) return true;
      return isClassAllowedForTeacher(teacherScope, String(r.class_or_batch ?? ''));
    });

    response.json({
      attempts: filteredRows.map((r) => ({
        id: String(r.id),
        testId: String(r.test_id),
        testTitle: String(r.test_title ?? ''),
        subject: String(r.subject ?? 'General'),
        studentAccountId: String(r.student_account_id),
        studentName: String(r.student_name ?? ''),
        classOrBatch: String(r.class_or_batch ?? ''),
        score: Number(r.score ?? 0),
        maxScore: Number(r.max_score ?? 100),
        percentage: Number(r.percentage ?? 0),
        passed: Boolean(r.passed),
        status: String(r.status),
        submittedAt: isoString(r.submitted_at),
      })),
    });
  }));

  router.post(
    '/mobile/v1/school/tests/:id/attempts',
    requireSchoolMobileAuth,
    requireMobileRoles('student'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      const testId = String(request.params.id ?? '').trim();
      if (!testId || testId.length > 120) {
        response.status(400).json({ error: 'Invalid test ID.' });
        return;
      }
      const parsed = submitTestAttemptSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid answers payload.' });
        return;
      }

      // Load authoritative test definition from institute_lms_hub scoped to principal.instituteId
      const hubRes = await database
        .query('SELECT state_json FROM institute_lms_hub WHERE institute_id = $1 LIMIT 1', [p.instituteId])
        .catch(() => ({ rows: [] as Row[] }));
      const hub = (hubRes.rows[0]?.state_json && typeof hubRes.rows[0].state_json === 'object'
        ? (hubRes.rows[0].state_json as Record<string, unknown>)
        : {}) as Record<string, unknown>;
      const rawTests = Array.isArray(hub.tests) ? (hub.tests as Array<Record<string, unknown>>) : [];
      const test = rawTests.find((t) => String(t.id ?? '') === testId && t.status === 'published');
      if (!test) {
        response.status(404).json({ error: 'Published online test not found in this school.' });
        return;
      }

      const testClassNorm = normalizeClassLabel(String(test.classBatch ?? ''));
      const studentClassNorm = normalizeClassLabel(p.classOrBatch);
      if (
        testClassNorm &&
        !GENERIC_CLASS_LABELS.has(testClassNorm) &&
        studentClassNorm &&
        testClassNorm !== studentClassNorm
      ) {
        response.status(403).json({ error: 'This online test is not assigned to your class.' });
        return;
      }

      const existingAttempt = await database.query(
        `SELECT id FROM school_test_attempts
          WHERE institute_id = $1 AND test_id = $2 AND student_account_id = $3
          LIMIT 1`,
        [p.instituteId, testId, p.accountId],
      );
      if (existingAttempt.rows[0]) {
        response.status(409).json({ error: 'You have already submitted an attempt for this online test.' });
        return;
      }

      const rawQuestions = Array.isArray(test.questions) ? (test.questions as Array<Record<string, unknown>>) : [];
      const negativeMarking =
        typeof test.negativeMarking === 'boolean'
          ? (test.negativeMarking ? 0.25 : 0)
          : Math.max(0, Number(test.negativeMarking ?? 0) || 0);
      let score = 0;
      let maxScore = 0;
      let correctCount = 0;
      let wrongCount = 0;

      for (let i = 0; i < rawQuestions.length; i += 1) {
        const q = rawQuestions[i];
        const qId = String(q.id ?? `q-${i + 1}`);
        const qMarks = Number(q.marks ?? 1);
        const correctOpt = String(q.correctOption ?? 'A');
        maxScore += qMarks;
        const chosen = parsed.data.answers[qId];
        if (!chosen) continue;
        if (chosen === correctOpt) {
          score += qMarks;
          correctCount += 1;
        } else {
          score = Math.max(0, score - negativeMarking);
          wrongCount += 1;
        }
      }

      if (maxScore === 0) maxScore = Number(test.totalMarks ?? 100);
      const percentage = maxScore > 0 ? Number(((score / maxScore) * 100).toFixed(2)) : 0;
      const passingMarks = Number(test.passingMarks ?? Math.ceil(maxScore * 0.35));
      const passed = score >= passingMarks;

      const attemptId = randomUUID();
      const { rows } = await database.query(
        `INSERT INTO school_test_attempts
           (id, institute_id, test_id, test_title, subject, student_account_id, answers_json, score, max_score, percentage, passed, status, submitted_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11, 'submitted', now())
         RETURNING *`,
        [
          attemptId,
          p.instituteId,
          testId,
          String(test.title ?? 'Online Test'),
          String(test.subject ?? 'General'),
          p.accountId,
          JSON.stringify(parsed.data.answers),
          score,
          maxScore,
          percentage,
          passed,
        ],
      );

      response.status(201).json({
        attempt: {
          id: String(rows[0].id),
          testId,
          testTitle: String(test.title ?? 'Online Test'),
          subject: String(test.subject ?? 'General'),
          score,
          maxScore,
          percentage,
          passed,
          correctCount,
          wrongCount,
          unansweredCount: Math.max(0, rawQuestions.length - correctCount - wrongCount),
          submittedAt: isoString(rows[0].submitted_at),
        },
      });
    }),
  );
}
