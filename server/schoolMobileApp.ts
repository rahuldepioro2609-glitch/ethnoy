import { createHash, randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import express, { type NextFunction, type Request, type RequestHandler, type Response, type Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { requireAuth, requireRoles, type AuthenticatedRequest } from './auth.js';
import { requireCenterPermission } from './centerRbac.js';
import { pool } from './db.js';
import {
  getTeacherAssignmentScope,
  isClassAllowedForTeacher,
  isStudentAuthorizedForTeacher,
  normalizeClassLabel,
  recordSchoolAudit,
  registerSchoolDomainV2Routes,
  resolveAuthorizedStudentId,
} from './schoolDomainV2.js';

type Row = Record<string, unknown>;

export interface SchoolMobileQueryClient {
  query(text: string, values?: unknown[]): Promise<{ rows: Row[] }>;
}

interface TransactionalPoolClient extends SchoolMobileQueryClient {
  release?: () => void;
}

export async function withOptionalTransaction<T>(
  database: SchoolMobileQueryClient,
  fn: (client: SchoolMobileQueryClient) => Promise<T>,
): Promise<T> {
  const poolLike = database as SchoolMobileQueryClient & {
    connect?: () => Promise<TransactionalPoolClient>;
  };
  if (typeof poolLike.connect !== 'function') {
    return fn(database);
  }
  const client = await poolLike.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release?.();
  }
}

export type SchoolAppRole = 'student' | 'parent' | 'teacher' | 'school_admin';

export interface SchoolMobileSessionPrincipal {
  sessionId: string;
  accountId: string;
  accountSource: 'school_app' | 'center_owner';
  instituteId: string;
  role: SchoolAppRole;
  fullName: string;
  loginId: string;
  classOrBatch: string;
  rollOrEmpCode: string;
  linkedStudentAccountId: string | null;
}

export interface SchoolMobileRequest extends Request {
  schoolMobile?: SchoolMobileSessionPrincipal;
}

const CENTER_ONLY = [requireAuth, requireRoles('center')] as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SESSION_TTL_DAYS = 30;
const BCRYPT_ROUNDS = 10;

function asyncRoute(handler: (request: Request, response: Response, next: NextFunction) => Promise<void>): RequestHandler {
  return (request, response, next: NextFunction) => {
    handler(request, response, next).catch(next);
  };
}

function hashToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

function extractBearerToken(request: Request): string | null {
  const header = request.headers.authorization;
  if (typeof header !== 'string') return null;
  const match = /^Bearer\s+([A-Za-z0-9._-]{24,256})$/i.exec(header.trim());
  return match ? match[1] : null;
}

function isoString(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function todayIstDate(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

function mapAccountRow(row: Row) {
  return {
    id: String(row.id),
    instituteId: String(row.institute_id),
    role: String(row.role) as SchoolAppRole,
    fullName: String(row.full_name ?? ''),
    loginId: String(row.login_id ?? ''),
    mobile: String(row.mobile ?? ''),
    email: String(row.email ?? ''),
    classOrBatch: String(row.class_or_batch ?? ''),
    rollOrEmpCode: String(row.roll_or_emp_code ?? ''),
    linkedStudentAccountId: row.linked_student_account_id ? String(row.linked_student_account_id) : null,
    status: String(row.status ?? 'active') as 'active' | 'suspended',
    lastLoginAt: isoString(row.last_login_at),
    createdAt: isoString(row.created_at),
  };
}

async function resolveSchoolBranding(
  database: SchoolMobileQueryClient,
  instituteId: string,
): Promise<{ instituteId: string; instituteCode: string; instituteName: string; tagline: string }> {
  const [userRes, identRes, webRes] = await Promise.all([
    database.query('SELECT id, display_name, login_id FROM users WHERE id = $1 LIMIT 1', [instituteId]).catch(() => ({ rows: [] as Row[] })),
    database.query('SELECT institute_code FROM institute_identifiers WHERE institute_id = $1 LIMIT 1', [instituteId]).catch(() => ({ rows: [] as Row[] })),
    database.query('SELECT title, tagline FROM institute_websites WHERE institute_id = $1 LIMIT 1', [instituteId]).catch(() => ({ rows: [] as Row[] })),
  ]);
  const instituteName = String(webRes.rows[0]?.title || userRes.rows[0]?.display_name || 'ELTNOY School').trim();
  const instituteCode = String(identRes.rows[0]?.institute_code || userRes.rows[0]?.login_id || instituteId).trim();
  const tagline = String(webRes.rows[0]?.tagline || 'Powered by ELTNOY School OS').trim();
  return { instituteId, instituteCode, instituteName, tagline };
}

const SCHOOL_ONLY_SQL_PREDICATE = `(
  upper(coalesce(nullif(iw.organization_type_code, ''), nullif(ii.organization_type_code, ''), nullif(iip.institute_type, ''))) = 'ET-001'
  OR lower(coalesce(iw.site_template, '')) = 'school'
)`;

async function resolveInstituteByCode(
  database: SchoolMobileQueryClient,
  rawCode: string,
): Promise<{ instituteId: string; instituteCode: string; instituteName: string; tagline: string } | null> {
  const code = rawCode.trim();
  if (!code) return null;
  const { rows } = await database.query(
    `SELECT u.id AS institute_id,
            coalesce(ii.institute_code, u.login_id) AS institute_code,
            coalesce(nullif(iw.title, ''), u.display_name, 'ELTNOY School') AS institute_name,
            coalesce(iw.tagline, 'Powered by ELTNOY School OS') AS tagline
       FROM users u
       LEFT JOIN institute_identifiers ii ON ii.institute_id = u.id
       LEFT JOIN institute_websites iw ON iw.institute_id = u.id
       LEFT JOIN institute_identity_profiles iip ON iip.institute_id = u.id
      WHERE u.role = 'center'
        AND u.account_status = 'approved'
        AND ${SCHOOL_ONLY_SQL_PREDICATE}
        AND (
          lower(coalesce(ii.institute_code, '')) = lower($1)
          OR lower(u.login_id) = lower($1)
          OR lower(coalesce(iw.slug, '')) = lower($1)
          OR u.id = $1
        )
      LIMIT 1`,
    [code],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    instituteId: String(row.institute_id),
    instituteCode: String(row.institute_code),
    instituteName: String(row.institute_name),
    tagline: String(row.tagline),
  };
}

const createAccountSchema = z.object({
  role: z.enum(['student', 'parent', 'teacher', 'school_admin']),
  fullName: z.string().trim().min(2, 'Full name is required.').max(120),
  loginId: z.string().trim().min(3, 'Login ID (mobile, email, or roll no.) is required.').max(120),
  password: z.string().min(6, 'Password must be at least 6 characters.').max(128),
  mobile: z.string().trim().max(24).optional().default(''),
  email: z.string().trim().max(160).optional().default(''),
  classOrBatch: z.string().trim().max(120).optional().default(''),
  rollOrEmpCode: z.string().trim().max(80).optional().default(''),
  linkedStudentAccountId: z.string().trim().optional().nullable(),
}).strict();

const updateAccountSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  mobile: z.string().trim().max(24).optional(),
  email: z.string().trim().max(160).optional(),
  classOrBatch: z.string().trim().max(120).optional(),
  rollOrEmpCode: z.string().trim().max(80).optional(),
  linkedStudentAccountId: z.string().trim().optional().nullable(),
  status: z.enum(['active', 'suspended']).optional(),
  password: z.string().min(6).max(128).optional(),
}).strict();

const mobileLoginSchema = z.object({
  instituteCode: z.string().trim().min(2, 'School Code is required.').max(80),
  role: z.enum(['student', 'parent', 'teacher', 'school_admin']),
  loginId: z.string().trim().min(2, 'Login ID is required.').max(120),
  password: z.string().min(1, 'Password is required.').max(128),
  deviceName: z.string().trim().max(120).optional().default('ELTNOY School App'),
}).strict();

const markAttendanceSchema = z.object({
  attendanceDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD.').optional(),
  batchName: z.string().trim().max(120).optional().default(''),
  entries: z.array(z.object({
    studentAccountId: z.string().uuid(),
    status: z.enum(['present', 'absent', 'late']),
    remarks: z.string().trim().max(200).optional().default(''),
  })).min(1).max(200),
}).strict();

export function isValidCalendarDate(ymd: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return false;
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

const safeOptionalUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine((val) => val === '' || /^https?:\/\//i.test(val), 'Attachment URL must start with http:// or https://.')
  .optional()
  .default('');

const createHomeworkSchema = z.object({
  batchName: z.string().trim().min(1).max(120).default('All Classes'),
  subject: z.string().trim().min(1).max(80).default('General'),
  title: z.string().trim().min(2, 'Homework title is required.').max(180),
  description: z.string().trim().max(2000).optional().default(''),
  dueDate: z.string().trim().max(40).optional().default(''),
  attachmentUrl: safeOptionalUrlSchema,
  status: z.enum(['draft', 'published']).optional().default('published'),
}).strict();

const createFeeSchema = z.object({
  studentAccountId: z.string().uuid(),
  feeTitle: z.string().trim().min(2).max(160),
  termLabel: z.string().trim().max(80).optional().default('Tuition Fee'),
  amountInr: z.coerce.number().int().min(0).max(10_000_000),
  dueDate: z.string().trim().max(40).optional().default(''),
  status: z.enum(['pending', 'paid', 'overdue']).optional().default('pending'),
  paymentMode: z.string().trim().max(60).optional().default(''),
  receiptRef: z.string().trim().max(80).optional().default(''),
}).strict();

const updateFeeSchema = z.object({
  status: z.enum(['pending', 'paid', 'overdue']),
  paymentMode: z.string().trim().max(60).optional(),
  receiptRef: z.string().trim().max(80).optional(),
}).strict();

const createNoticeSchema = z.object({
  title: z.string().trim().min(2, 'Notice title is required.').max(180),
  body: z.string().trim().max(3000).optional().default(''),
  audience: z.enum(['all', 'students', 'parents', 'teachers']).optional().default('all'),
  priority: z.enum(['normal', 'important', 'urgent']).optional().default('normal'),
}).strict();

const createReportCardSchema = z.object({
  studentAccountId: z.string().uuid(),
  examTitle: z.string().trim().min(2).max(160),
  subject: z.string().trim().min(1).max(80),
  marksObtained: z.coerce.number().min(0).max(10_000),
  maxMarks: z.coerce.number().min(1).max(10_000),
  grade: z.string().trim().max(20).optional().default(''),
  remarks: z.string().trim().max(300).optional().default(''),
}).strict();

const createLiveClassMobileSchema = z.object({
  title: z.string().trim().min(2).max(160),
  subject: z.string().trim().min(1).max(80).default('General'),
  batchName: z.string().trim().min(1).max(80).default('All Classes'),
  provider: z.enum(['youtube_live', 'zoom', 'obs', 'eltnoy']).default('youtube_live'),
  scheduleLabel: z.string().trim().min(1).max(120).default('Today · Live'),
  joinUrl: safeOptionalUrlSchema,
}).strict();

const createTestMobileSchema = z.object({
  title: z.string().trim().min(2, 'Assessment title is required.').max(180),
  subject: z.string().trim().min(1, 'Subject is required.').max(80),
  classBatch: z.string().trim().min(1, 'Class is required.').max(120),
  durationMinutes: z.coerce.number().int().min(5).max(300).default(30),
  totalMarks: z.coerce.number().min(1).max(1000).default(20),
  passingMarks: z.coerce.number().min(0).max(1000).default(8),
  negativeMarking: z.union([z.coerce.number().min(0).max(100), z.boolean()]).optional().default(0),
  status: z.enum(['draft', 'published']).optional().default('draft'),
  questions: z.array(z.object({
    id: z.string().trim().max(80).optional(),
    prompt: z.string().trim().min(2).max(1000),
    optionA: z.string().trim().min(1).max(300),
    optionB: z.string().trim().min(1).max(300),
    optionC: z.string().trim().min(1).max(300),
    optionD: z.string().trim().min(1).max(300),
    correctOption: z.enum(['A', 'B', 'C', 'D']).default('A'),
    marks: z.coerce.number().min(1).max(100).default(1),
  })).max(100).optional().default([]),
}).strict();

const updateTestStatusSchema = z.object({
  status: z.enum(['draft', 'published']),
}).strict();

export function createSchoolMobileAppRouter(database: SchoolMobileQueryClient = pool): Router {
  const router = express.Router();

  const mobileAuthLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many mobile sign-in attempts. Please wait a few minutes.' },
  });

  const requireSchoolMobileAuth: RequestHandler = asyncRoute(async (request, response, next) => {
    const rawToken = extractBearerToken(request);
    if (!rawToken) {
      response.status(401).json({ error: 'Mobile session token is required.', code: 'MOBILE_AUTH_REQUIRED' });
      return;
    }
    const tokenHash = hashToken(rawToken);
    const { rows } = await database.query(
      `SELECT id, account_id, account_source, institute_id, role, expires_at
         FROM school_app_sessions
        WHERE token_hash = $1
          AND revoked_at IS NULL
          AND expires_at > now()
        LIMIT 1`,
      [tokenHash],
    );
    const sess = rows[0];
    if (!sess) {
      response.status(401).json({ error: 'Session expired or signed out. Please sign in again.', code: 'MOBILE_SESSION_INVALID' });
      return;
    }

    const accountSource = String(sess.account_source) as 'school_app' | 'center_owner';
    if (accountSource === 'center_owner') {
      const ownerRes = await database.query(
        `SELECT id, display_name, login_id
           FROM users
          WHERE id = $1 AND role = 'center' AND account_status = 'approved'
          LIMIT 1`,
        [sess.account_id],
      );
      const owner = ownerRes.rows[0];
      if (!owner) {
        response.status(401).json({ error: 'School account is no longer active.' });
        return;
      }
      (request as SchoolMobileRequest).schoolMobile = {
        sessionId: String(sess.id),
        accountId: String(owner.id),
        accountSource: 'center_owner',
        instituteId: String(sess.institute_id),
        role: 'school_admin',
        fullName: String(owner.display_name || 'School Admin'),
        loginId: String(owner.login_id),
        classOrBatch: 'Administration',
        rollOrEmpCode: String(owner.login_id),
        linkedStudentAccountId: null,
      };
      next();
      return;
    }

    const accRes = await database.query(
      `SELECT id, institute_id, role, full_name, login_id, class_or_batch, roll_or_emp_code, linked_student_account_id, status
         FROM school_app_accounts
        WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL
        LIMIT 1`,
      [sess.account_id, sess.institute_id],
    );
    const acc = accRes.rows[0];
    if (!acc || String(acc.status) !== 'active') {
      response.status(401).json({ error: 'Account is suspended or removed.' });
      return;
    }
    (request as SchoolMobileRequest).schoolMobile = {
      sessionId: String(sess.id),
      accountId: String(acc.id),
      accountSource: 'school_app',
      instituteId: String(acc.institute_id),
      role: String(acc.role) as SchoolAppRole,
      fullName: String(acc.full_name),
      loginId: String(acc.login_id),
      classOrBatch: String(acc.class_or_batch ?? ''),
      rollOrEmpCode: String(acc.roll_or_emp_code ?? ''),
      linkedStudentAccountId: acc.linked_student_account_id ? String(acc.linked_student_account_id) : null,
    };
    next();
  });

  function requireMobileRoles(...allowed: SchoolAppRole[]): RequestHandler {
    return (request, response, next) => {
      const principal = (request as SchoolMobileRequest).schoolMobile;
      if (!principal || !allowed.includes(principal.role)) {
        response.status(403).json({ error: 'You do not have permission for this action.' });
        return;
      }
      next();
    };
  }

  async function insertSchoolAccount(
    instituteId: string,
    createdBy: string,
    payload: z.infer<typeof createAccountSchema>,
  ) {
    if (payload.linkedStudentAccountId) {
      if (!UUID_RE.test(payload.linkedStudentAccountId)) {
        return { error: 'Invalid linked student ID.', status: 400 as const };
      }
      const studentCheck = await database.query(
        `SELECT id FROM school_app_accounts
          WHERE id = $1 AND institute_id = $2 AND role = 'student' AND removed_at IS NULL
          LIMIT 1`,
        [payload.linkedStudentAccountId, instituteId],
      );
      if (!studentCheck.rows[0]) {
        return { error: 'Linked student account was not found in this school.', status: 404 as const };
      }
    }

    const dup = await database.query(
      `SELECT id FROM school_app_accounts
        WHERE institute_id = $1 AND lower(login_id) = lower($2) AND removed_at IS NULL
        LIMIT 1`,
      [instituteId, payload.loginId],
    );
    if (dup.rows[0]) {
      return { error: 'An account with this Login ID already exists in this school.', status: 409 as const };
    }

    const passwordHash = await bcrypt.hash(payload.password, BCRYPT_ROUNDS);
    const id = randomUUID();
    const { rows } = await database.query(
      `INSERT INTO school_app_accounts
         (id, institute_id, role, full_name, login_id, mobile, email, password_hash, class_or_batch, roll_or_emp_code, linked_student_account_id, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
       RETURNING *`,
      [
        id,
        instituteId,
        payload.role,
        payload.fullName,
        payload.loginId,
        payload.mobile,
        payload.email,
        passwordHash,
        payload.classOrBatch,
        payload.rollOrEmpCode,
        payload.role === 'parent' ? (payload.linkedStudentAccountId || null) : null,
        createdBy,
      ],
    );
    return { account: mapAccountRow(rows[0]) };
  }

  // =========================================================================
  // 1. WEB SCHOOL DASHBOARD ACCOUNT PROVISIONING (cookie center session)
  // =========================================================================

  router.get('/center/school-app/accounts', ...CENTER_ONLY, requireCenterPermission('erp:read'), asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const roleFilter = typeof request.query.role === 'string' ? request.query.role.trim() : '';
    const params: unknown[] = [instituteId];
    let where = 'institute_id = $1 AND removed_at IS NULL';
    if (['student', 'parent', 'teacher', 'school_admin'].includes(roleFilter)) {
      params.push(roleFilter);
      where += ` AND role = $${params.length}`;
    }
    const { rows } = await database.query(
      `SELECT * FROM school_app_accounts WHERE ${where} ORDER BY created_at DESC LIMIT 500`,
      params,
    );
    response.json({ accounts: rows.map(mapAccountRow) });
  }));

  router.post('/center/school-app/accounts', ...CENTER_ONLY, requireCenterPermission('erp:write'), asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const parsed = createAccountSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid account details.' });
      return;
    }
    const result = await insertSchoolAccount(instituteId, instituteId, parsed.data);
    if ('error' in result && result.error) {
      response.status(result.status ?? 400).json({ error: result.error });
      return;
    }
    response.status(201).json({ account: result.account });
  }));

  router.patch('/center/school-app/accounts/:id', ...CENTER_ONLY, requireCenterPermission('erp:write'), asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const accountId = String(request.params.id ?? '');
    if (!UUID_RE.test(accountId)) {
      response.status(400).json({ error: 'Invalid account ID.' });
      return;
    }
    const parsed = updateAccountSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid update details.' });
      return;
    }
    const d = parsed.data;
    if (d.linkedStudentAccountId) {
      if (!UUID_RE.test(d.linkedStudentAccountId)) {
        response.status(400).json({ error: 'Invalid linked student ID.' });
        return;
      }
      const studentCheck = await database.query(
        `SELECT id FROM school_app_accounts
          WHERE id = $1 AND institute_id = $2 AND role = 'student' AND removed_at IS NULL
          LIMIT 1`,
        [d.linkedStudentAccountId, instituteId],
      );
      if (!studentCheck.rows[0]) {
        response.status(404).json({ error: 'Linked student account was not found in this school.' });
        return;
      }
    }
    const sets: string[] = [];
    const params: unknown[] = [];
    if (d.fullName !== undefined) { params.push(d.fullName); sets.push(`full_name = $${params.length}`); }
    if (d.mobile !== undefined) { params.push(d.mobile); sets.push(`mobile = $${params.length}`); }
    if (d.email !== undefined) { params.push(d.email); sets.push(`email = $${params.length}`); }
    if (d.classOrBatch !== undefined) { params.push(d.classOrBatch); sets.push(`class_or_batch = $${params.length}`); }
    if (d.rollOrEmpCode !== undefined) { params.push(d.rollOrEmpCode); sets.push(`roll_or_emp_code = $${params.length}`); }
    if (d.linkedStudentAccountId !== undefined) { params.push(d.linkedStudentAccountId || null); sets.push(`linked_student_account_id = $${params.length}`); }
    if (d.status !== undefined) { params.push(d.status); sets.push(`status = $${params.length}`); }
    if (d.password !== undefined) {
      const hash = await bcrypt.hash(d.password, BCRYPT_ROUNDS);
      params.push(hash);
      sets.push(`password_hash = $${params.length}`);
    }
    if (sets.length === 0) {
      response.status(400).json({ error: 'No fields provided to update.' });
      return;
    }
    sets.push('updated_at = now()');
    params.push(accountId, instituteId);
    const { rows } = await database.query(
      `UPDATE school_app_accounts
          SET ${sets.join(', ')}
        WHERE id = $${params.length - 1} AND institute_id = $${params.length} AND removed_at IS NULL
        RETURNING *`,
      params,
    );
    if (!rows[0]) {
      response.status(404).json({ error: 'School app account not found.' });
      return;
    }
    if (d.status === 'suspended' || d.password !== undefined) {
      await database.query(
        `UPDATE school_app_sessions
            SET revoked_at = now()
          WHERE account_id = $1 AND institute_id = $2 AND revoked_at IS NULL`,
        [accountId, instituteId],
      );
    }
    response.json({ account: mapAccountRow(rows[0]) });
  }));

  // =========================================================================
  // 2. DEDICATED SCHOOL MOBILE APP API (/api/mobile/v1/school/*)
  // =========================================================================

  router.get('/mobile/v1/school/institutes', asyncRoute(async (request, response) => {
    const code = typeof request.query.code === 'string' ? request.query.code.trim() : '';
    if (code) {
      const institute = await resolveInstituteByCode(database, code);
      if (!institute) {
        response.status(404).json({ error: 'No approved ELTNOY School (ET-001) found for this School Code.' });
        return;
      }
      response.json({ institute });
      return;
    }
    const { rows } = await database.query(
      `SELECT u.id AS institute_id,
              coalesce(ii.institute_code, u.login_id) AS institute_code,
              coalesce(nullif(iw.title, ''), u.display_name, 'ELTNOY School') AS institute_name,
              coalesce(iw.tagline, 'Powered by ELTNOY School OS') AS tagline
         FROM users u
         LEFT JOIN institute_identifiers ii ON ii.institute_id = u.id
         LEFT JOIN institute_websites iw ON iw.institute_id = u.id
         LEFT JOIN institute_identity_profiles iip ON iip.institute_id = u.id
        WHERE u.role = 'center'
          AND u.account_status = 'approved'
          AND ${SCHOOL_ONLY_SQL_PREDICATE}
        ORDER BY u.created_at DESC
        LIMIT 50`,
    );
    response.json({
      institutes: rows.map((row) => ({
        instituteId: String(row.institute_id),
        instituteCode: String(row.institute_code),
        instituteName: String(row.institute_name),
        tagline: String(row.tagline),
      })),
    });
  }));

  router.post('/mobile/v1/school/auth/login', mobileAuthLimiter, asyncRoute(async (request, response) => {
    const parsed = mobileLoginSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid login details.' });
      return;
    }
    const d = parsed.data;
    const institute = await resolveInstituteByCode(database, d.instituteCode);
    if (!institute) {
      response.status(404).json({ error: 'Invalid School Code. Please verify your school code.' });
      return;
    }

    // 1. Check dedicated school_app_accounts first
    const accRes = await database.query(
      `SELECT * FROM school_app_accounts
        WHERE institute_id = $1
          AND role = $2
          AND lower(login_id) = lower($3)
          AND removed_at IS NULL
        LIMIT 1`,
      [institute.instituteId, d.role, d.loginId],
    );

    let accountId: string | null = null;
    let accountSource: 'school_app' | 'center_owner' = 'school_app';
    let accountPayload: Record<string, unknown> | null = null;
    let linkedStudent: ReturnType<typeof mapAccountRow> | null = null;

    const acc = accRes.rows[0];
    if (acc) {
      if (String(acc.status) !== 'active') {
        response.status(403).json({ error: 'This account is currently suspended. Contact your School Admin.' });
        return;
      }
      const valid = await bcrypt.compare(d.password, String(acc.password_hash ?? ''));
      if (!valid) {
        response.status(401).json({ error: 'Invalid Login ID or password.' });
        return;
      }
      accountId = String(acc.id);
      accountPayload = mapAccountRow(acc);
      await database.query('UPDATE school_app_accounts SET last_login_at = now(), updated_at = now() WHERE id = $1', [accountId]);

      if (d.role === 'parent' && acc.linked_student_account_id) {
        const childRes = await database.query(
          'SELECT * FROM school_app_accounts WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL LIMIT 1',
          [acc.linked_student_account_id, institute.instituteId],
        );
        if (childRes.rows[0]) linkedStudent = mapAccountRow(childRes.rows[0]);
      }
    } else if (d.role === 'school_admin') {
      // 2. Allow the School Owner (users.role = 'center') to sign directly into School Admin on mobile
      const ownerRes = await database.query(
        `SELECT id, display_name, login_id, contact_email, password_hash
           FROM users
          WHERE id = $1 AND role = 'center' AND account_status = 'approved'
            AND (lower(login_id) = lower($2) OR lower(coalesce(contact_email, '')) = lower($2))
          LIMIT 1`,
        [institute.instituteId, d.loginId],
      );
      const owner = ownerRes.rows[0];
      if (!owner || !(await bcrypt.compare(d.password, String(owner.password_hash ?? '')))) {
        response.status(401).json({ error: 'Invalid School Admin Login ID or password.' });
        return;
      }
      accountId = String(owner.id);
      accountSource = 'center_owner';
      accountPayload = {
        id: String(owner.id),
        instituteId: institute.instituteId,
        role: 'school_admin',
        fullName: String(owner.display_name || institute.instituteName),
        loginId: String(owner.login_id),
        mobile: '',
        email: String(owner.contact_email ?? ''),
        classOrBatch: 'Administration',
        rollOrEmpCode: institute.instituteCode,
        linkedStudentAccountId: null,
        status: 'active',
        lastLoginAt: new Date().toISOString(),
        createdAt: null,
      };
    } else {
      response.status(401).json({ error: 'Invalid Login ID or password.' });
      return;
    }

    const rawToken = randomBytes(32).toString('base64url');
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);
    await database.query(
      `INSERT INTO school_app_sessions
         (id, token_hash, account_id, account_source, institute_id, role, device_name, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [randomUUID(), tokenHash, accountId, accountSource, institute.instituteId, d.role, d.deviceName, expiresAt.toISOString()],
    );

    response.json({
      token: rawToken,
      expiresAt: expiresAt.toISOString(),
      account: accountPayload,
      institute,
      linkedStudent,
    });
  }));

  router.post('/mobile/v1/school/auth/logout', requireSchoolMobileAuth, asyncRoute(async (request, response) => {
    const principal = (request as SchoolMobileRequest).schoolMobile!;
    await database.query('UPDATE school_app_sessions SET revoked_at = now() WHERE id = $1', [principal.sessionId]);
    response.json({ loggedOut: true });
  }));

  router.get('/mobile/v1/school/me', requireSchoolMobileAuth, asyncRoute(async (request, response) => {
    const principal = (request as SchoolMobileRequest).schoolMobile!;
    const institute = await resolveSchoolBranding(database, principal.instituteId);
    let linkedStudent: ReturnType<typeof mapAccountRow> | null = null;
    if (principal.role === 'parent' && principal.linkedStudentAccountId) {
      const childRes = await database.query(
        'SELECT * FROM school_app_accounts WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL LIMIT 1',
        [principal.linkedStudentAccountId, principal.instituteId],
      );
      if (childRes.rows[0]) linkedStudent = mapAccountRow(childRes.rows[0]);
    }
    response.json({
      account: {
        id: principal.accountId,
        instituteId: principal.instituteId,
        role: principal.role,
        fullName: principal.fullName,
        loginId: principal.loginId,
        classOrBatch: principal.classOrBatch,
        rollOrEmpCode: principal.rollOrEmpCode,
        linkedStudentAccountId: principal.linkedStudentAccountId,
      },
      institute,
      linkedStudent,
    });
  }));

  // =========================================================================
  // 3. ROLE-AWARE CLASSPLUS DASHBOARD FEED
  // =========================================================================

  router.get('/mobile/v1/school/dashboard', requireSchoolMobileAuth, asyncRoute(async (request, response) => {
    const p = (request as SchoolMobileRequest).schoolMobile!;
    const targetStudentId = p.role === 'student' ? p.accountId : p.role === 'parent' ? p.linkedStudentAccountId : null;

    const [institute, hubRes, noticesRes, homeworkRes, accountsRes, attendanceRes, feesRes] = await Promise.all([
      resolveSchoolBranding(database, p.instituteId),
      database.query('SELECT state_json FROM institute_lms_hub WHERE institute_id = $1 LIMIT 1', [p.instituteId]).catch(() => ({ rows: [] as Row[] })),
      database.query(
        `SELECT id, title, body, audience, priority, created_by_name, created_at
           FROM school_app_notices
          WHERE institute_id = $1 AND removed_at IS NULL
          ORDER BY created_at DESC LIMIT 10`,
        [p.instituteId],
      ),
      database.query(
        `SELECT id, batch_name, subject, title, due_date, created_by_name, created_at
           FROM school_app_homework
          WHERE institute_id = $1 AND removed_at IS NULL AND status = 'published'
          ORDER BY created_at DESC LIMIT 10`,
        [p.instituteId],
      ),
      database.query(
        `SELECT role, count(*)::int AS cnt
           FROM school_app_accounts
          WHERE institute_id = $1 AND removed_at IS NULL AND status = 'active'
          GROUP BY role`,
        [p.instituteId],
      ),
      targetStudentId
        ? database.query(
            `SELECT status, count(*)::int AS cnt
               FROM school_app_attendance
              WHERE institute_id = $1 AND student_account_id = $2
              GROUP BY status`,
            [p.instituteId, targetStudentId],
          )
        : database.query(
            `SELECT status, count(*)::int AS cnt
               FROM school_app_attendance
              WHERE institute_id = $1 AND attendance_date = $2::date
              GROUP BY status`,
            [p.instituteId, todayIstDate()],
          ),
      targetStudentId
        ? database.query(
            `SELECT status, coalesce(sum(amount_inr), 0)::int AS total_inr, count(*)::int AS cnt
               FROM school_app_fees
              WHERE institute_id = $1 AND student_account_id = $2
              GROUP BY status`,
            [p.instituteId, targetStudentId],
          )
        : database.query(
            `SELECT status, coalesce(sum(amount_inr), 0)::int AS total_inr, count(*)::int AS cnt
               FROM school_app_fees
              WHERE institute_id = $1
              GROUP BY status`,
            [p.instituteId],
          ),
    ]);

    const teacherScope = p.role === 'teacher' ? await getTeacherAssignmentScope(database, p) : null;
    const allowBatch = (batch: unknown) =>
      !teacherScope || isClassAllowedForTeacher(teacherScope, String(batch ?? ''));

    const hub = (hubRes.rows[0]?.state_json && typeof hubRes.rows[0].state_json === 'object'
      ? (hubRes.rows[0].state_json as Record<string, unknown>)
      : {}) as Record<string, unknown>;
    const liveClasses = (Array.isArray(hub.liveClasses) ? (hub.liveClasses as Array<Record<string, unknown>>) : [])
      .filter((c) => allowBatch(c.batchName));
    const recordedVideos = (Array.isArray(hub.recordedVideos) ? (hub.recordedVideos as Array<Record<string, unknown>>) : [])
      .filter((v) => allowBatch(v.batchName));
    const pdfMaterials = (Array.isArray(hub.pdfMaterials) ? (hub.pdfMaterials as Array<Record<string, unknown>>) : [])
      .filter((m) => allowBatch(m.batchName));
    const tests = Array.isArray(hub.tests)
      ? (hub.tests as Array<Record<string, unknown>>).filter((t) => t.status === 'published' && allowBatch(t.classBatch))
      : [];

    const roleCounts: Record<string, number> = {};
    for (const r of accountsRes.rows) roleCounts[String(r.role)] = Number(r.cnt ?? 0);

    let presentCount = 0;
    let absentCount = 0;
    let lateCount = 0;
    for (const r of attendanceRes.rows) {
      if (r.status === 'present') presentCount = Number(r.cnt ?? 0);
      else if (r.status === 'absent') absentCount = Number(r.cnt ?? 0);
      else if (r.status === 'late') lateCount = Number(r.cnt ?? 0);
    }
    const totalAtt = presentCount + absentCount + lateCount;
    const attendancePercent = totalAtt > 0 ? Math.round(((presentCount + lateCount) / totalAtt) * 100) : 0;

    let feePaidInr = 0;
    let feePendingInr = 0;
    if (p.role !== 'teacher') {
      for (const r of feesRes.rows) {
        if (r.status === 'paid') feePaidInr += Number(r.total_inr ?? 0);
        else feePendingInr += Number(r.total_inr ?? 0);
      }
    }

    const audienceAllowed = new Set<string>(['all']);
    if (p.role === 'student') audienceAllowed.add('students');
    else if (p.role === 'parent') audienceAllowed.add('parents');
    else if (p.role === 'teacher') audienceAllowed.add('teachers');
    else { audienceAllowed.add('students'); audienceAllowed.add('parents'); audienceAllowed.add('teachers'); }

    const scopedHomework = homeworkRes.rows.filter((r) => allowBatch(r.batch_name));

    response.json({
      institute,
      role: p.role,
      kpis: {
        studentsCount: roleCounts.student ?? 0,
        parentsCount: p.role === 'teacher' ? 0 : (roleCounts.parent ?? 0),
        teachersCount: roleCounts.teacher ?? 0,
        liveClassesCount: liveClasses.length,
        recordedVideosCount: recordedVideos.length,
        pdfMaterialsCount: pdfMaterials.length,
        publishedTestsCount: tests.length,
        attendancePercent,
        presentCount,
        absentCount,
        feePaidInr,
        feePendingInr,
      },
      upcomingLiveClasses: liveClasses.slice(0, 5),
      recentHomework: scopedHomework.slice(0, 5).map((r) => ({
        id: String(r.id),
        batchName: String(r.batch_name),
        subject: String(r.subject),
        title: String(r.title),
        dueDate: String(r.due_date ?? ''),
        createdByName: String(r.created_by_name ?? 'Teacher'),
        createdAt: isoString(r.created_at),
      })),
      recentNotices: noticesRes.rows
        .filter((r) => audienceAllowed.has(String(r.audience ?? 'all')))
        .slice(0, 5)
        .map((r) => ({
          id: String(r.id),
          title: String(r.title),
          body: String(r.body ?? ''),
          audience: String(r.audience ?? 'all'),
          priority: String(r.priority ?? 'normal'),
          createdByName: String(r.created_by_name ?? 'School Admin'),
          createdAt: isoString(r.created_at),
        })),
    });
  }));

  // =========================================================================
  // 4. LMS: LIVE CLASSES, RECORDED VIDEOS, STUDY PDFs, PUBLISHED TESTS
  // =========================================================================

  router.get('/mobile/v1/school/lms', requireSchoolMobileAuth, asyncRoute(async (request, response) => {
    const p = (request as SchoolMobileRequest).schoolMobile!;
    const [hubRes, teacherScope] = await Promise.all([
      database
        .query('SELECT state_json FROM institute_lms_hub WHERE institute_id = $1 LIMIT 1', [p.instituteId])
        .catch(() => ({ rows: [] as Row[] })),
      p.role === 'teacher' ? getTeacherAssignmentScope(database, p) : Promise.resolve(null),
    ]);
    const hub = (hubRes.rows[0]?.state_json && typeof hubRes.rows[0].state_json === 'object'
      ? (hubRes.rows[0].state_json as Record<string, unknown>)
      : {}) as Record<string, unknown>;

    const allowBatch = (batch: unknown) =>
      !teacherScope || isClassAllowedForTeacher(teacherScope, String(batch ?? ''));

    const liveClasses = (Array.isArray(hub.liveClasses) ? (hub.liveClasses as Array<Record<string, unknown>>) : [])
      .filter((c) => allowBatch(c.batchName));
    const recordedVideos = Array.isArray(hub.recordedVideos)
      ? (hub.recordedVideos as Array<Record<string, unknown>>)
          .filter((v) => allowBatch(v.batchName))
          .map((v) => ({
            id: v.id,
            title: v.title,
            subject: v.subject,
            batchName: v.batchName,
            durationLabel: v.durationLabel,
            sourceType: v.sourceType,
            youtubeUrl: v.youtubeUrl,
            fileName: v.fileName,
            createdAt: v.createdAt,
          }))
      : [];
    const pdfMaterials = Array.isArray(hub.pdfMaterials)
      ? (hub.pdfMaterials as Array<Record<string, unknown>>)
          .filter((m) => allowBatch(m.batchName))
          .map((m) => ({
            id: m.id,
            title: m.title,
            subject: m.subject,
            batchName: m.batchName,
            category: m.category,
            fileName: m.fileName,
            sizeBytes: m.sizeBytes,
            createdAt: m.createdAt,
          }))
      : [];
    const includeAnswerKey = p.role === 'teacher' || p.role === 'school_admin';
    const tests = Array.isArray(hub.tests)
      ? (hub.tests as Array<Record<string, unknown>>)
          .filter((t) => (includeAnswerKey || t.status === 'published') && allowBatch(t.classBatch))
          .map((t) => {
            const rawQuestions = Array.isArray(t.questions) ? (t.questions as Array<Record<string, unknown>>) : [];
            return {
              id: t.id,
              title: t.title,
              subject: t.subject,
              classBatch: t.classBatch,
              durationMinutes: t.durationMinutes,
              totalMarks: t.totalMarks,
              passingMarks: t.passingMarks,
              negativeMarking: t.negativeMarking,
              status: t.status,
              questionCount: rawQuestions.length,
              questions: rawQuestions.map((q, idx) => ({
                id: String(q.id ?? `q-${idx + 1}`),
                prompt: String(q.prompt ?? ''),
                optionA: String(q.optionA ?? ''),
                optionB: String(q.optionB ?? ''),
                optionC: String(q.optionC ?? ''),
                optionD: String(q.optionD ?? ''),
                ...(includeAnswerKey ? { correctOption: String(q.correctOption ?? 'A') as 'A' | 'B' | 'C' | 'D' } : {}),
                marks: Number(q.marks ?? 1),
              })),
            };
          })
      : [];

    response.json({ liveClasses, recordedVideos, pdfMaterials, tests });
  }));

  router.post(
    '/mobile/v1/school/lms/live-classes',
    requireSchoolMobileAuth,
    requireMobileRoles('teacher', 'school_admin'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      const parsed = createLiveClassMobileSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid live class details.' });
        return;
      }
      const d = parsed.data;
      if (p.role === 'teacher') {
        const scope = await getTeacherAssignmentScope(database, p);
        if (!isClassAllowedForTeacher(scope, d.batchName)) {
          response.status(403).json({ error: 'You are not assigned to schedule a live class for this class.' });
          return;
        }
      }
      const newClass = {
        id: randomUUID(),
        title: d.title,
        subject: d.subject,
        batchName: d.batchName,
        teacherName: p.fullName,
        provider: d.provider,
        scheduleLabel: d.scheduleLabel,
        status: 'scheduled',
        youtubeLiveUrl: d.provider === 'youtube_live' ? d.joinUrl : '',
        zoomJoinUrl: d.provider === 'zoom' ? d.joinUrl : '',
        obsPlaybackUrl: d.provider === 'obs' ? d.joinUrl : '',
        createdAt: new Date().toISOString(),
      };
      await withOptionalTransaction(database, async (tx) => {
        const hubRes = await tx.query(
          'SELECT state_json FROM institute_lms_hub WHERE institute_id = $1 FOR UPDATE',
          [p.instituteId],
        );
        const existing = (hubRes.rows[0]?.state_json && typeof hubRes.rows[0].state_json === 'object'
          ? (hubRes.rows[0].state_json as Record<string, unknown>)
          : {}) as Record<string, unknown>;
        const liveClasses = Array.isArray(existing.liveClasses) ? [...existing.liveClasses] : [];
        const nextState = { ...existing, liveClasses: [newClass, ...liveClasses] };
        await tx.query(
          `INSERT INTO institute_lms_hub (institute_id, state_json, updated_at)
           VALUES ($1, $2::jsonb, now())
           ON CONFLICT (institute_id) DO UPDATE SET state_json = EXCLUDED.state_json, updated_at = now()`,
          [p.instituteId, JSON.stringify(nextState)],
        );
      });
      await recordSchoolAudit(database, p, 'live_class.scheduled', 'institute_lms_hub', newClass.id, {
        batchName: d.batchName,
        subject: d.subject,
      });
      response.status(201).json({ liveClass: newClass });
    }),
  );

  router.post(
    '/mobile/v1/school/lms/tests',
    requireSchoolMobileAuth,
    requireMobileRoles('teacher', 'school_admin'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      const parsed = createTestMobileSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid assessment details.' });
        return;
      }
      const d = parsed.data;
      if (d.passingMarks > d.totalMarks) {
        response.status(400).json({ error: 'Passing marks cannot exceed total marks.' });
        return;
      }
      if (p.role === 'teacher') {
        const scope = await getTeacherAssignmentScope(database, p);
        if (!isClassAllowedForTeacher(scope, d.classBatch)) {
          response.status(403).json({ error: 'You are not assigned to create assessments for this class.' });
          return;
        }
      }
      const normalizedQuestions = d.questions.map((q, idx) => ({
        id: q.id || `q-${idx + 1}`,
        prompt: q.prompt,
        optionA: q.optionA,
        optionB: q.optionB,
        optionC: q.optionC,
        optionD: q.optionD,
        correctOption: q.correctOption,
        marks: q.marks,
      }));
      const normalizedNegativeMarking =
        typeof d.negativeMarking === 'boolean' ? (d.negativeMarking ? 0.25 : 0) : d.negativeMarking;
      const newTest = {
        id: randomUUID(),
        title: d.title,
        subject: d.subject,
        classBatch: d.classBatch,
        durationMinutes: d.durationMinutes,
        totalMarks: d.totalMarks,
        passingMarks: d.passingMarks,
        negativeMarking: normalizedNegativeMarking,
        status: d.status,
        questionCount: normalizedQuestions.length,
        questions: normalizedQuestions,
        createdByAccountId: p.accountId,
        createdByName: p.fullName,
        createdAt: new Date().toISOString(),
        publishedAt: d.status === 'published' ? new Date().toISOString() : null,
      };
      await withOptionalTransaction(database, async (tx) => {
        const hubRes = await tx.query(
          'SELECT state_json FROM institute_lms_hub WHERE institute_id = $1 FOR UPDATE',
          [p.instituteId],
        );
        const existing = (hubRes.rows[0]?.state_json && typeof hubRes.rows[0].state_json === 'object'
          ? (hubRes.rows[0].state_json as Record<string, unknown>)
          : {}) as Record<string, unknown>;
        const tests = Array.isArray(existing.tests) ? [...(existing.tests as Array<Record<string, unknown>>)] : [];
        const nextState = { ...existing, tests: [newTest, ...tests] };
        await tx.query(
          `INSERT INTO institute_lms_hub (institute_id, state_json, updated_at)
           VALUES ($1, $2::jsonb, now())
           ON CONFLICT (institute_id) DO UPDATE SET state_json = EXCLUDED.state_json, updated_at = now()`,
          [p.instituteId, JSON.stringify(nextState)],
        );
      });
      await recordSchoolAudit(database, p, 'assessment.created', 'institute_lms_hub', newTest.id, {
        classBatch: d.classBatch,
        subject: d.subject,
        status: d.status,
      });
      response.status(201).json({ test: newTest });
    }),
  );

  router.patch(
    '/mobile/v1/school/lms/tests/:id/status',
    requireSchoolMobileAuth,
    requireMobileRoles('teacher', 'school_admin'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      const testId = String(request.params.id ?? '').trim();
      if (!testId || testId.length > 120) {
        response.status(400).json({ error: 'Invalid assessment ID.' });
        return;
      }
      const parsed = updateTestStatusSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid status.' });
        return;
      }
      const teacherScope = p.role === 'teacher' ? await getTeacherAssignmentScope(database, p) : null;
      const outcome = await withOptionalTransaction(database, async (tx) => {
        const hubRes = await tx.query(
          'SELECT state_json FROM institute_lms_hub WHERE institute_id = $1 FOR UPDATE',
          [p.instituteId],
        );
        const existing = (hubRes.rows[0]?.state_json && typeof hubRes.rows[0].state_json === 'object'
          ? (hubRes.rows[0].state_json as Record<string, unknown>)
          : {}) as Record<string, unknown>;
        const tests = Array.isArray(existing.tests) ? [...(existing.tests as Array<Record<string, unknown>>)] : [];
        const idx = tests.findIndex((t) => String(t.id ?? '') === testId);
        if (idx === -1) {
          return { ok: false as const, status: 404, error: 'Assessment not found.' };
        }
        const target = tests[idx];
        if (teacherScope && !isClassAllowedForTeacher(teacherScope, String(target.classBatch ?? ''))) {
          return { ok: false as const, status: 403, error: 'You are not assigned to update assessments for this class.' };
        }
        const updatedTest = {
          ...target,
          status: parsed.data.status,
          publishedAt: parsed.data.status === 'published' ? (target.publishedAt ?? new Date().toISOString()) : null,
          updatedAt: new Date().toISOString(),
        };
        tests[idx] = updatedTest;
        const nextState = { ...existing, tests };
        await tx.query(
          `INSERT INTO institute_lms_hub (institute_id, state_json, updated_at)
           VALUES ($1, $2::jsonb, now())
           ON CONFLICT (institute_id) DO UPDATE SET state_json = EXCLUDED.state_json, updated_at = now()`,
          [p.instituteId, JSON.stringify(nextState)],
        );
        return { ok: true as const, updatedTest, classBatch: String(target.classBatch ?? '') };
      });
      if (!outcome.ok) {
        response.status(outcome.status).json({ error: outcome.error });
        return;
      }
      await recordSchoolAudit(database, p, 'assessment.status_updated', 'institute_lms_hub', testId, {
        classBatch: outcome.classBatch,
        status: parsed.data.status,
      });
      response.json({ test: outcome.updatedTest });
    }),
  );

  // =========================================================================
  // 5. ATTENDANCE (STUDENT, PARENT, TEACHER, SCHOOL ADMIN)
  // =========================================================================

  router.get('/mobile/v1/school/attendance', requireSchoolMobileAuth, asyncRoute(async (request, response) => {
    const p = (request as SchoolMobileRequest).schoolMobile!;
    const rawDate = typeof request.query.date === 'string' ? request.query.date.trim() : '';
    if (rawDate && !isValidCalendarDate(rawDate)) {
      response.status(400).json({ error: 'Date must be a valid YYYY-MM-DD calendar date.' });
      return;
    }
    const dateParam = rawDate || todayIstDate();
    const classLabelFilter = typeof request.query.classLabel === 'string' ? request.query.classLabel.trim() : '';

    if (p.role === 'student' || p.role === 'parent') {
      const authz = await resolveAuthorizedStudentId(database, p, typeof request.query.studentId === 'string' ? request.query.studentId : null);
      if (!authz.ok) { response.status(authz.status).json({ error: authz.error }); return; }
      const studentId = authz.studentId;
      if (!studentId) {
        response.json({ records: [], summary: { total: 0, present: 0, absent: 0, late: 0, percent: 0 } });
        return;
      }
      const { rows } = await database.query(
        `SELECT id, batch_name, attendance_date, status, remarks
           FROM school_app_attendance
          WHERE institute_id = $1 AND student_account_id = $2
          ORDER BY attendance_date DESC LIMIT 90`,
        [p.instituteId, studentId],
      );
      const present = rows.filter((r) => r.status === 'present').length;
      const absent = rows.filter((r) => r.status === 'absent').length;
      const late = rows.filter((r) => r.status === 'late').length;
      const total = rows.length;
      response.json({
        records: rows.map((r) => ({
          id: String(r.id),
          batchName: String(r.batch_name ?? ''),
          attendanceDate: String(r.attendance_date).slice(0, 10),
          status: String(r.status),
          remarks: String(r.remarks ?? ''),
        })),
        summary: {
          total,
          present,
          absent,
          late,
          percent: total > 0 ? Math.round(((present + late) / total) * 100) : 0,
        },
      });
      return;
    }

    const teacherScope = p.role === 'teacher' ? await getTeacherAssignmentScope(database, p) : null;
    if (teacherScope && classLabelFilter && !isClassAllowedForTeacher(teacherScope, classLabelFilter)) {
      response.status(403).json({ error: 'You are not assigned to view attendance for this class.' });
      return;
    }

    // Teacher / School Admin: return student roster with marked status for dateParam
    const [studentsRes, markedRes] = await Promise.all([
      database.query(
        `SELECT id, full_name, class_or_batch, roll_or_emp_code
           FROM school_app_accounts
          WHERE institute_id = $1 AND role = 'student' AND status = 'active' AND removed_at IS NULL
          ORDER BY class_or_batch ASC, full_name ASC LIMIT 300`,
        [p.instituteId],
      ),
      database.query(
        `SELECT student_account_id, status, remarks
           FROM school_app_attendance
          WHERE institute_id = $1 AND attendance_date = $2::date`,
        [p.instituteId, dateParam],
      ),
    ]);
    const markedByStudent = new Map<string, { status: string; remarks: string }>();
    for (const r of markedRes.rows) {
      markedByStudent.set(String(r.student_account_id), { status: String(r.status), remarks: String(r.remarks ?? '') });
    }
    const normalizedFilter = classLabelFilter ? normalizeClassLabel(classLabelFilter) : '';
    const filteredStudents = studentsRes.rows.filter((s) => {
      const studentClass = String(s.class_or_batch ?? '');
      if (teacherScope && !isClassAllowedForTeacher(teacherScope, studentClass)) return false;
      if (normalizedFilter && normalizeClassLabel(studentClass) !== normalizedFilter) return false;
      return true;
    });
    response.json({
      date: dateParam,
      roster: filteredStudents.map((s) => {
        const sid = String(s.id);
        const marked = markedByStudent.get(sid);
        return {
          studentAccountId: sid,
          fullName: String(s.full_name),
          classOrBatch: String(s.class_or_batch ?? ''),
          rollNo: String(s.roll_or_emp_code ?? ''),
          status: marked?.status ?? null,
          remarks: marked?.remarks ?? '',
        };
      }),
    });
  }));

  router.post(
    '/mobile/v1/school/attendance/mark',
    requireSchoolMobileAuth,
    requireMobileRoles('teacher', 'school_admin'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      const parsed = markAttendanceSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid attendance payload.' });
        return;
      }
      const dateStr = parsed.data.attendanceDate || todayIstDate();
      if (!isValidCalendarDate(dateStr)) {
        response.status(400).json({ error: 'Attendance date must be a valid YYYY-MM-DD calendar date.' });
        return;
      }

      const studentIds = Array.from(new Set(parsed.data.entries.map((e) => e.studentAccountId)));
      const studentRes = await database.query(
        `SELECT id, class_or_batch
           FROM school_app_accounts
          WHERE institute_id = $1 AND role = 'student' AND status = 'active' AND removed_at IS NULL AND id = ANY($2::uuid[])`,
        [p.instituteId, studentIds],
      );
      const studentClassById = new Map<string, string>();
      for (const row of studentRes.rows) {
        studentClassById.set(String(row.id), String(row.class_or_batch ?? ''));
      }
      for (const sid of studentIds) {
        if (!studentClassById.has(sid)) {
          response.status(404).json({ error: 'One or more students were not found in this school.' });
          return;
        }
      }

      if (p.role === 'teacher') {
        const scope = await getTeacherAssignmentScope(database, p);
        if (parsed.data.batchName && !isClassAllowedForTeacher(scope, parsed.data.batchName)) {
          response.status(403).json({ error: 'You are not assigned to mark attendance for this class.' });
          return;
        }
        for (const sid of studentIds) {
          const studentClass = studentClassById.get(sid) ?? '';
          if (!isClassAllowedForTeacher(scope, studentClass)) {
            response.status(403).json({ error: 'One or more students are outside your assigned classes.' });
            return;
          }
        }
      }

      const savedCount = await withOptionalTransaction(database, async (tx) => {
        let count = 0;
        for (const entry of parsed.data.entries) {
          const resolvedBatch = parsed.data.batchName || studentClassById.get(entry.studentAccountId) || '';
          await tx.query(
            `INSERT INTO school_app_attendance
               (id, institute_id, student_account_id, batch_name, attendance_date, status, remarks, marked_by_account_id)
             VALUES ($1, $2, $3, $4, $5::date, $6, $7, $8)
             ON CONFLICT (institute_id, student_account_id, attendance_date)
             DO UPDATE SET status = EXCLUDED.status,
                           remarks = EXCLUDED.remarks,
                           batch_name = EXCLUDED.batch_name,
                           marked_by_account_id = EXCLUDED.marked_by_account_id,
                           updated_at = now()`,
            [randomUUID(), p.instituteId, entry.studentAccountId, resolvedBatch, dateStr, entry.status, entry.remarks, p.accountId],
          );
          count += 1;
        }
        return count;
      });
      await recordSchoolAudit(database, p, 'attendance.marked', 'school_app_attendance', dateStr, {
        count: savedCount,
        batchName: parsed.data.batchName,
      });
      response.json({ saved: true, date: dateStr, count: savedCount });
    }),
  );

  // =========================================================================
  // 6. HOMEWORK & STUDY NOTES
  // =========================================================================

  router.get('/mobile/v1/school/homework', requireSchoolMobileAuth, asyncRoute(async (request, response) => {
    const p = (request as SchoolMobileRequest).schoolMobile!;
    const isStaff = p.role === 'teacher' || p.role === 'school_admin';
    const [{ rows }, teacherScope] = await Promise.all([
      database.query(
        `SELECT id, batch_name, subject, title, description, due_date, attachment_url, status, created_by_account_id, created_by_name, created_at
           FROM school_app_homework
          WHERE institute_id = $1 AND removed_at IS NULL${isStaff ? '' : " AND status = 'published'"}
          ORDER BY created_at DESC LIMIT 100`,
        [p.instituteId],
      ),
      p.role === 'teacher' ? getTeacherAssignmentScope(database, p) : Promise.resolve(null),
    ]);
    const scopedRows = teacherScope
      ? rows.filter((r) => String(r.created_by_account_id ?? '') === p.accountId || isClassAllowedForTeacher(teacherScope, String(r.batch_name ?? '')))
      : rows;
    response.json({
      homework: scopedRows.map((r) => ({
        id: String(r.id),
        batchName: String(r.batch_name ?? 'All Classes'),
        subject: String(r.subject ?? 'General'),
        title: String(r.title),
        description: String(r.description ?? ''),
        dueDate: String(r.due_date ?? ''),
        attachmentUrl: String(r.attachment_url ?? ''),
        status: String(r.status ?? 'published') as 'draft' | 'published',
        createdByName: String(r.created_by_name ?? 'Teacher'),
        createdAt: isoString(r.created_at),
      })),
    });
  }));

  router.post(
    '/mobile/v1/school/homework',
    requireSchoolMobileAuth,
    requireMobileRoles('teacher', 'school_admin'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      const parsed = createHomeworkSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid homework details.' });
        return;
      }
      const d = parsed.data;
      if (p.role === 'teacher') {
        const scope = await getTeacherAssignmentScope(database, p);
        if (!isClassAllowedForTeacher(scope, d.batchName)) {
          response.status(403).json({ error: 'You are not assigned to publish homework for this class.' });
          return;
        }
      }
      const { rows } = await database.query(
        `INSERT INTO school_app_homework
           (id, institute_id, batch_name, subject, title, description, due_date, attachment_url, status, created_by_account_id, created_by_name)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING *`,
        [randomUUID(), p.instituteId, d.batchName, d.subject, d.title, d.description, d.dueDate, d.attachmentUrl, d.status, p.accountId, p.fullName],
      );
      const r = rows[0];
      await recordSchoolAudit(database, p, 'homework.created', 'school_app_homework', String(r.id), {
        batchName: d.batchName,
        subject: d.subject,
        status: d.status,
      });
      response.status(201).json({
        homework: {
          id: String(r.id),
          batchName: String(r.batch_name),
          subject: String(r.subject),
          title: String(r.title),
          description: String(r.description ?? ''),
          dueDate: String(r.due_date ?? ''),
          attachmentUrl: String(r.attachment_url ?? ''),
          status: String(r.status ?? d.status) as 'draft' | 'published',
          createdByName: String(r.created_by_name),
          createdAt: isoString(r.created_at),
        },
      });
    }),
  );

  // =========================================================================
  // 7. FEES & RECEIPTS
  // =========================================================================

  router.get('/mobile/v1/school/fees', requireSchoolMobileAuth, requireMobileRoles('student', 'parent', 'school_admin'), asyncRoute(async (request, response) => {
    const p = (request as SchoolMobileRequest).schoolMobile!;
    const authz = await resolveAuthorizedStudentId(database, p, typeof request.query.studentId === 'string' ? request.query.studentId : null);
    if (!authz.ok) { response.status(authz.status).json({ error: authz.error }); return; }
    const studentId = authz.studentId;
    if ((p.role === 'student' || p.role === 'parent') && !studentId) {
      response.json({ fees: [], summary: { totalPaidInr: 0, totalPendingInr: 0 } });
      return;
    }
    const { rows } = studentId
      ? await database.query(
          `SELECT f.*, a.full_name AS student_name, a.class_or_batch
             FROM school_app_fees f
             JOIN school_app_accounts a ON a.id = f.student_account_id
            WHERE f.institute_id = $1 AND f.student_account_id = $2
            ORDER BY f.created_at DESC LIMIT 100`,
          [p.instituteId, studentId],
        )
      : await database.query(
          `SELECT f.*, a.full_name AS student_name, a.class_or_batch
             FROM school_app_fees f
             JOIN school_app_accounts a ON a.id = f.student_account_id
            WHERE f.institute_id = $1
            ORDER BY f.created_at DESC LIMIT 200`,
          [p.instituteId],
        );

    let totalPaidInr = 0;
    let totalPendingInr = 0;
    const fees = rows.map((r) => {
      const amt = Number(r.amount_inr ?? 0);
      if (r.status === 'paid') totalPaidInr += amt;
      else totalPendingInr += amt;
      return {
        id: String(r.id),
        studentAccountId: String(r.student_account_id),
        studentName: String(r.student_name ?? ''),
        classOrBatch: String(r.class_or_batch ?? ''),
        feeTitle: String(r.fee_title),
        termLabel: String(r.term_label ?? 'Tuition Fee'),
        amountInr: amt,
        dueDate: String(r.due_date ?? ''),
        status: String(r.status) as 'pending' | 'paid' | 'overdue',
        paymentMode: String(r.payment_mode ?? ''),
        receiptRef: String(r.receipt_ref ?? ''),
        paidAt: isoString(r.paid_at),
        createdAt: isoString(r.created_at),
      };
    });

    response.json({ fees, summary: { totalPaidInr, totalPendingInr } });
  }));

  router.post(
    '/mobile/v1/school/fees',
    requireSchoolMobileAuth,
    requireMobileRoles('school_admin'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      const parsed = createFeeSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid fee record.' });
        return;
      }
      const d = parsed.data;
      const studentCheck = await database.query(
        `SELECT id FROM school_app_accounts
          WHERE id = $1 AND institute_id = $2 AND role = 'student' AND removed_at IS NULL
          LIMIT 1`,
        [d.studentAccountId, p.instituteId],
      );
      if (!studentCheck.rows[0]) {
        response.status(404).json({ error: 'Student account was not found in this school.' });
        return;
      }
      const id = randomUUID();
      const receiptRef = d.status === 'paid' ? (d.receiptRef || `RCP-${id.slice(0, 8).toUpperCase()}`) : d.receiptRef;
      const { rows } = await database.query(
        `INSERT INTO school_app_fees
           (id, institute_id, student_account_id, fee_title, term_label, amount_inr, due_date, status, payment_mode, receipt_ref, paid_at, created_by_account_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
         RETURNING *`,
        [
          id,
          p.instituteId,
          d.studentAccountId,
          d.feeTitle,
          d.termLabel,
          d.amountInr,
          d.dueDate,
          d.status,
          d.paymentMode,
          receiptRef,
          d.status === 'paid' ? new Date().toISOString() : null,
          p.accountId,
        ],
      );
      response.status(201).json({ fee: rows[0] });
    }),
  );

  router.patch(
    '/mobile/v1/school/fees/:id',
    requireSchoolMobileAuth,
    requireMobileRoles('school_admin'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      const feeId = String(request.params.id ?? '');
      if (!UUID_RE.test(feeId)) {
        response.status(400).json({ error: 'Invalid fee ID.' });
        return;
      }
      const parsed = updateFeeSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid fee update.' });
        return;
      }
      const d = parsed.data;
      const receiptRef = d.status === 'paid' ? (d.receiptRef || `RCP-${feeId.slice(0, 8).toUpperCase()}`) : (d.receiptRef ?? '');
      const { rows } = await database.query(
        `UPDATE school_app_fees
            SET status = $1,
                payment_mode = coalesce(nullif($2, ''), payment_mode),
                receipt_ref = coalesce(nullif($3, ''), receipt_ref),
                paid_at = CASE WHEN $1 = 'paid' THEN coalesce(paid_at, now()) ELSE NULL END,
                updated_at = now()
          WHERE id = $4 AND institute_id = $5
          RETURNING *`,
        [d.status, d.paymentMode ?? '', receiptRef, feeId, p.instituteId],
      );
      if (!rows[0]) {
        response.status(404).json({ error: 'Fee record not found.' });
        return;
      }
      response.json({ fee: rows[0] });
    }),
  );

  // =========================================================================
  // 8. NOTICES & CIRCULARS
  // =========================================================================

  router.get('/mobile/v1/school/notices', requireSchoolMobileAuth, asyncRoute(async (request, response) => {
    const p = (request as SchoolMobileRequest).schoolMobile!;
    const audienceAllowed = new Set<string>(['all']);
    if (p.role === 'student') audienceAllowed.add('students');
    else if (p.role === 'parent') audienceAllowed.add('parents');
    else if (p.role === 'teacher') audienceAllowed.add('teachers');
    else { audienceAllowed.add('students'); audienceAllowed.add('parents'); audienceAllowed.add('teachers'); }

    const { rows } = await database.query(
      `SELECT id, title, body, audience, priority, created_by_name, created_at
         FROM school_app_notices
        WHERE institute_id = $1 AND removed_at IS NULL
        ORDER BY created_at DESC LIMIT 100`,
      [p.instituteId],
    );
    response.json({
      notices: rows
        .filter((r) => audienceAllowed.has(String(r.audience ?? 'all')))
        .map((r) => ({
          id: String(r.id),
          title: String(r.title),
          body: String(r.body ?? ''),
          audience: String(r.audience ?? 'all'),
          priority: String(r.priority ?? 'normal'),
          createdByName: String(r.created_by_name ?? 'School Admin'),
          createdAt: isoString(r.created_at),
        })),
    });
  }));

  router.post(
    '/mobile/v1/school/notices',
    requireSchoolMobileAuth,
    requireMobileRoles('teacher', 'school_admin'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      const parsed = createNoticeSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid notice.' });
        return;
      }
      const d = parsed.data;
      const { rows } = await database.query(
        `INSERT INTO school_app_notices
           (id, institute_id, title, body, audience, priority, created_by_account_id, created_by_name)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING *`,
        [randomUUID(), p.instituteId, d.title, d.body, d.audience, d.priority, p.accountId, p.fullName],
      );
      const r = rows[0];
      response.status(201).json({
        notice: {
          id: String(r.id),
          title: String(r.title),
          body: String(r.body ?? ''),
          audience: String(r.audience),
          priority: String(r.priority),
          createdByName: String(r.created_by_name),
          createdAt: isoString(r.created_at),
        },
      });
    }),
  );

  // =========================================================================
  // 9. REPORT CARDS
  // =========================================================================

  router.get('/mobile/v1/school/report-cards', requireSchoolMobileAuth, asyncRoute(async (request, response) => {
    const p = (request as SchoolMobileRequest).schoolMobile!;
    const authz = await resolveAuthorizedStudentId(database, p, typeof request.query.studentId === 'string' ? request.query.studentId : null);
    if (!authz.ok) { response.status(authz.status).json({ error: authz.error }); return; }
    const studentId = authz.studentId;
    if ((p.role === 'student' || p.role === 'parent') && !studentId) {
      response.json({ reportCards: [] });
      return;
    }
    const [{ rows }, teacherScope] = await Promise.all([
      studentId
        ? database.query(
            `SELECT rc.*, a.full_name AS student_name, a.class_or_batch
               FROM school_app_report_cards rc
               JOIN school_app_accounts a ON a.id = rc.student_account_id
              WHERE rc.institute_id = $1 AND rc.student_account_id = $2
              ORDER BY rc.published_at DESC LIMIT 100`,
            [p.instituteId, studentId],
          )
        : database.query(
            `SELECT rc.*, a.full_name AS student_name, a.class_or_batch
               FROM school_app_report_cards rc
               JOIN school_app_accounts a ON a.id = rc.student_account_id
              WHERE rc.institute_id = $1
              ORDER BY rc.published_at DESC LIMIT 200`,
            [p.instituteId],
          ),
      p.role === 'teacher' && !studentId ? getTeacherAssignmentScope(database, p) : Promise.resolve(null),
    ]);
    const scopedRows = teacherScope
      ? rows.filter((r) => isClassAllowedForTeacher(teacherScope, String(r.class_or_batch ?? '')))
      : rows;

    response.json({
      reportCards: scopedRows.map((r) => {
        const obtained = Number(r.marks_obtained ?? 0);
        const max = Number(r.max_marks ?? 100);
        const percentage = max > 0 ? Number(((obtained / max) * 100).toFixed(1)) : 0;
        return {
          id: String(r.id),
          studentAccountId: String(r.student_account_id),
          studentName: String(r.student_name ?? ''),
          classOrBatch: String(r.class_or_batch ?? ''),
          examTitle: String(r.exam_title),
          subject: String(r.subject),
          marksObtained: obtained,
          maxMarks: max,
          percentage,
          grade: String(r.grade ?? ''),
          remarks: String(r.remarks ?? ''),
          publishedAt: isoString(r.published_at),
        };
      }),
    });
  }));

  router.post(
    '/mobile/v1/school/report-cards',
    requireSchoolMobileAuth,
    requireMobileRoles('teacher', 'school_admin'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      const parsed = createReportCardSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid report card entry.' });
        return;
      }
      const d = parsed.data;
      if (d.marksObtained > d.maxMarks) {
        response.status(400).json({ error: 'Marks obtained cannot exceed maximum marks.' });
        return;
      }
      const studentCheck = await database.query(
        `SELECT id, class_or_batch FROM school_app_accounts
          WHERE id = $1 AND institute_id = $2 AND role = 'student' AND status = 'active' AND removed_at IS NULL
          LIMIT 1`,
        [d.studentAccountId, p.instituteId],
      );
      if (!studentCheck.rows[0]) {
        response.status(404).json({ error: 'Student account was not found in this school.' });
        return;
      }
      if (p.role === 'teacher') {
        const authorized = await isStudentAuthorizedForTeacher(database, p, d.studentAccountId);
        if (!authorized) {
          response.status(403).json({ error: 'You are not assigned to publish results for this student.' });
          return;
        }
      }
      const pct = d.maxMarks > 0 ? (d.marksObtained / d.maxMarks) * 100 : 0;
      const autoGrade = d.grade || (pct >= 90 ? 'A+' : pct >= 75 ? 'A' : pct >= 60 ? 'B' : pct >= 45 ? 'C' : pct >= 33 ? 'D' : 'E');
      const { rows } = await database.query(
        `INSERT INTO school_app_report_cards
           (id, institute_id, student_account_id, exam_title, subject, marks_obtained, max_marks, grade, remarks, created_by_account_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING *`,
        [randomUUID(), p.instituteId, d.studentAccountId, d.examTitle, d.subject, d.marksObtained, d.maxMarks, autoGrade, d.remarks, p.accountId],
      );
      await recordSchoolAudit(database, p, 'report_card.published', 'school_app_report_cards', String(rows[0].id), {
        studentAccountId: d.studentAccountId,
        examTitle: d.examTitle,
        subject: d.subject,
      });
      response.status(201).json({ reportCard: rows[0] });
    }),
  );

  // =========================================================================
  // 10. DIRECTORY & MOBILE ADMIN ACCOUNT CREATION
  // =========================================================================

  router.get(
    '/mobile/v1/school/directory',
    requireSchoolMobileAuth,
    requireMobileRoles('teacher', 'school_admin'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      if (p.role === 'teacher') {
        const [scope, { rows }] = await Promise.all([
          getTeacherAssignmentScope(database, p),
          database.query(
            `SELECT id, institute_id, role, full_name, class_or_batch, roll_or_emp_code, status
               FROM school_app_accounts
              WHERE institute_id = $1 AND role = 'student' AND status = 'active' AND removed_at IS NULL
              ORDER BY class_or_batch ASC, full_name ASC LIMIT 500`,
            [p.instituteId],
          ),
        ]);
        const scoped = rows.filter((r) => isClassAllowedForTeacher(scope, String(r.class_or_batch ?? '')));
        response.json({
          accounts: scoped.map((row) => ({
            id: String(row.id),
            instituteId: String(row.institute_id),
            role: 'student' as SchoolAppRole,
            fullName: String(row.full_name ?? ''),
            loginId: '',
            mobile: '',
            email: '',
            classOrBatch: String(row.class_or_batch ?? ''),
            rollOrEmpCode: String(row.roll_or_emp_code ?? ''),
            linkedStudentAccountId: null,
            status: String(row.status ?? 'active') as 'active' | 'suspended',
            lastLoginAt: null,
            createdAt: null,
          })),
        });
        return;
      }
      const { rows } = await database.query(
        `SELECT * FROM school_app_accounts
          WHERE institute_id = $1 AND removed_at IS NULL
          ORDER BY role ASC, full_name ASC LIMIT 500`,
        [p.instituteId],
      );
      response.json({ accounts: rows.map(mapAccountRow) });
    }),
  );

  router.post(
    '/mobile/v1/school/accounts',
    requireSchoolMobileAuth,
    requireMobileRoles('school_admin'),
    asyncRoute(async (request, response) => {
      const p = (request as SchoolMobileRequest).schoolMobile!;
      const parsed = createAccountSchema.safeParse(request.body);
      if (!parsed.success) {
        response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid account details.' });
        return;
      }
      const result = await insertSchoolAccount(p.instituteId, p.accountId, parsed.data);
      if ('error' in result && result.error) {
        response.status(result.status ?? 400).json({ error: result.error });
        return;
      }
      response.status(201).json({ account: result.account });
    }),
  );

  registerSchoolDomainV2Routes(router, database, requireSchoolMobileAuth, requireMobileRoles);

  return router;
}
