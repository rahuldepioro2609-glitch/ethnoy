import { createHash, randomUUID } from 'node:crypto';
import ExcelJS from 'exceljs';
import express, { type NextFunction, type Request, type Response, type Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRoles, type AuthenticatedRequest } from './auth.js';
import { requireCenterPermission } from './centerRbac.js';
import { pool } from './db.js';
import { auditActor, recordAuditEvent, recordRefusedAuditEvent, type AuditAction } from './audit.js';
import { questionShapeError } from '../src/utils/workspaceQuestions.js';
import { IMPORT_COLUMN_HELP, IMPORT_COLUMNS, IMPORT_MAX_ROWS, IMPORT_SHEET, checkImportTable, normalizeQuestionText, parseCsv, toCsv, type ImportIssue } from '../src/utils/questionImport.js';
import { WORKBOOK_MIME_TYPE, addWorkbookSheet, readWorkbookTable } from './adminWorkbook.js';
import {
  NEGATIVE_OUTCOMES, PENDING_OUTCOMES, POSITIVE_OUTCOMES, RECORD_IMPORT_MAX_ROWS, RECORD_IMPORT_SHEET, RECORD_INPUT_KEYS, RECORD_TYPES, OUTCOMES,
  checkRecordInput, checkRecordTable, importColumnsFor, meritCriteriaFor, normalizeSession, orderForMerit, recordIdentityKeys, recordImportHelp, recordsExportCsv,
  type MeritCriterion, type RecordImportIssue, type RecordType, type RecordValue,
} from '../src/utils/recordTypes.js';
import { isValidTimeZone } from '../src/utils/examSchedule.js';
import { isInstituteEditableExam } from '../src/utils/workspaceExams.js';
import { examCategoryFor, examConfigDateIssues, examDbModeFor, examConfigSchema, examConfigTooLarge } from '../src/utils/examConfig.js';
import { checkInstituteActiveSubscription, isSubscriptionSchemaMissing } from './instituteSubscription.js';

function asyncRoute(handler: (request: Request, response: Response) => Promise<void>): express.RequestHandler {
  return (request, response, next: NextFunction) => {
    handler(request, response).catch(next);
  };
}

function instituteIdOf(request: Request): string {
  return (request as AuthenticatedRequest).user!.id;
}

function sendValidationError(response: Response, error: z.ZodError): void {
  response.status(400).json({
    error: 'Invalid request.',
    details: error.issues.map((issue) => ({ field: issue.path.join('.'), message: issue.message })),
  });
}

function isUndefinedTableError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && (error as { code: string }).code === '42P01';
}

/** JSON text with object keys sorted at every level, for comparing a request with a jsonb column. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value as Record<string, unknown>).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson((value as Record<string, unknown>)[key])}`).join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

class RecordsChangedError extends Error {}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && (error as { code: string }).code === '23505';
}

export const EXAM_LIFECYCLE_TRANSITIONS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  draft: ['pending_approval', 'cancelled', 'archived'],
  pending_approval: ['approved', 'needs_changes', 'cancelled'],
  needs_changes: ['draft', 'pending_approval', 'cancelled'],
  approved: ['published', 'cancelled', 'archived'],
  published: ['approved', 'registration_open', 'closed', 'cancelled', 'archived'],
  registration_open: ['closed', 'cancelled'],
  closed: ['archived', 'registration_open'],
  cancelled: ['archived'],
  archived: [],
});

export function isValidExamTransition(fromStatus: string, toStatus: string): boolean {
  const allowed = EXAM_LIFECYCLE_TRANSITIONS[fromStatus];
  return Array.isArray(allowed) && allowed.includes(toStatus);
}

/**
 * Product Owner decision D-02 (Option B, 2026-11-27): Institutes prepare exams, admit cards, results
 * and merit-list drafts; the ELTNOY Super Admin reviews and officially publishes (A-04, A-06 preserved).
 *
 * The statuses below are official decisions and are therefore never set by an Institute route:
 * - exams: approved, needs_changes, published, registration_open, closed (reviewer and publication
 *   states), and any change to an exam once it has reached one of them;
 * - results: approved, published, and any change to a result in those states;
 * - admit cards (hall tickets): released, revoked.
 */
export const INSTITUTE_EXAM_TARGETS: ReadonlySet<string> = new Set(['draft', 'pending_approval', 'cancelled', 'archived']);
/** Exam states an Institute may still move out of (nothing official has happened yet). */
export const INSTITUTE_EXAM_EDITABLE_FROM: ReadonlySet<string> = new Set(['draft', 'pending_approval', 'needs_changes', 'cancelled']);
export const INSTITUTE_RESULT_STATUSES = ['evaluated', 'moderated'] as const;
export const OFFICIAL_RESULT_STATUSES: ReadonlySet<string> = new Set(['approved', 'published']);

/** Whether an Institute (not a Super Admin) may make this exam transition. */
export function isInstituteExamTransition(fromStatus: string, toStatus: string): boolean {
  return INSTITUTE_EXAM_EDITABLE_FROM.has(fromStatus) && INSTITUTE_EXAM_TARGETS.has(toStatus) && isValidExamTransition(fromStatus, toStatus);
}

/**
 * Question moderation inside an Institute's own bank. A question goes draft → in_review → approved or
 * rejected; any question not yet archived may be archived; nothing comes back from archived. There is no
 * route that edits a question, so a rejected question is not resubmitted unchanged: it is archived.
 */
export const QUESTION_MODERATION_TRANSITIONS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  draft: ['in_review', 'archived'],
  in_review: ['draft', 'approved', 'rejected'],
  approved: ['archived'],
  rejected: ['draft', 'archived'],
  archived: [],
});

/**
 * Product Owner decision (2026-11-29): ELTNOY Super Admins approve, reject or return questions for correction;
 * an Institute only prepares them. Institute moves: submit, withdraw from review, reopen a rejected question to
 * correct it, archive. ELTNOY moves: approve, reject, return (back to draft with a reason).
 */
export const INSTITUTE_QUESTION_TRANSITIONS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  draft: ['in_review', 'archived'],
  in_review: ['draft'],
  approved: ['archived'],
  rejected: ['draft', 'archived'],
  archived: [],
});
export const ELTNOY_QUESTION_DECISIONS = Object.freeze({ approve: 'approved', reject: 'rejected', return: 'draft' } as const);

export function isInstituteQuestionTransition(fromStatus: string, toStatus: string): boolean {
  return INSTITUTE_QUESTION_TRANSITIONS[fromStatus]?.includes(toStatus) ?? false;
}

/** The history action for an Institute move between two statuses. */
export function instituteQuestionAction(fromStatus: string, toStatus: string): 'submitted' | 'withdrawn' | 'edited' | 'archived' {
  if (toStatus === 'in_review') return 'submitted';
  if (toStatus === 'archived') return 'archived';
  if (fromStatus === 'in_review') return 'withdrawn';
  return 'edited';
}

export const QUESTION_EVENT_SQL = 'INSERT INTO institute_question_events (id, institute_id, question_id, action, actor_role, from_status, to_status, reason) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)';

export function isQuestionModerationTransition(fromStatus: string, toStatus: string): boolean {
  return QUESTION_MODERATION_TRANSITIONS[fromStatus]?.includes(toStatus) ?? false;
}

/** Shared with the question form (src/utils/workspaceQuestions.ts), so both apply the same rule. */
export { questionShapeError };

/**
 * Report datasets an Institute can view on screen. Every query is fixed (never built from input) and scoped
 * to the session Institute ($1). "fees" is left out: nothing records fee transactions yet (payments, F-6),
 * so it could only ever be empty. Export to a file is not offered: A-07 keeps full exports with the Super
 * Admin, and whether Institutes may export their applicant data is open (PERM-05).
 */
export const REPORT_DATASETS = ['applications', 'exams', 'attendance', 'results'] as const;
export const REPORT_ROW_LIMIT = 200;
export const REPORT_SQL: Readonly<Record<(typeof REPORT_DATASETS)[number], string>> = Object.freeze({
  applications: `SELECT a.application_number, a.candidate_name, e.exam_code, a.stage, a.payment_status, a.review_status, a.created_at
    FROM institute_candidate_applications a LEFT JOIN institute_exams e ON e.id = a.exam_id AND e.institute_id = a.institute_id
    WHERE a.institute_id = $1 ORDER BY a.created_at DESC LIMIT $2`,
  exams: `SELECT exam_code, title, category, mode, exam_date, lifecycle_status, created_at
    FROM institute_exams WHERE institute_id = $1 ORDER BY created_at DESC LIMIT $2`,
  attendance: `SELECT l.roll_number, l.candidate_name, e.exam_code, l.center_name, l.session_name, l.status, l.reason, l.created_at
    FROM institute_attendance_logs l LEFT JOIN institute_exams e ON e.id = l.exam_id AND e.institute_id = l.institute_id
    WHERE l.institute_id = $1 ORDER BY l.created_at DESC LIMIT $2`,
  results: `SELECT e.exam_code, r.roll_number, r.candidate_name, r.raw_score, r.max_score, r.percentage, r.qualifying_status, r.evaluation_status
    FROM institute_exam_results r JOIN institute_exams e ON e.id = r.exam_id AND e.institute_id = r.institute_id
    WHERE r.institute_id = $1 ORDER BY e.created_at DESC, e.exam_code, r.percentage DESC, r.roll_number LIMIT $2`,
});

/** 24-hour HH:MM (00:00–23:59). */
export const CLOCK_TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Panelist names as compared for conflicts: comma-separated, trimmed, case-insensitive, de-duplicated. */
export function normalisePanelists(names: string): string[] {
  return [...new Set(names.split(',').map((name) => name.trim().toLowerCase()).filter(Boolean))];
}

/**
 * Interviews are scheduled in India time. A time zone may be sent; it must be a real zone, and only
 * Asia/Kolkata is supported, so a time is never silently read in the wrong zone.
 */
const interviewTimeZone = z.string().trim().min(1).max(64)
  .refine(isValidTimeZone, 'Choose a valid time zone.')
  .refine((zone) => zone === 'Asia/Kolkata', 'Interviews are scheduled in India time (Asia/Kolkata); other time zones are not supported.')
  .optional();

/** Today's calendar date in India (YYYY-MM-DD); interview dates are Indian calendar dates. */
export function indiaDate(now: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** Interview queries. Fixed text; every one is scoped to the session Institute. */
const INTERVIEW_COLUMNS = `id, institute_id, exam_id, candidate_name, application_number, panel_name, panelist_names,
    to_char(scheduled_date, 'YYYY-MM-DD') AS scheduled_date, start_time, end_time, mode, status, created_at, updated_at`;

export const INTERVIEW_SQL = Object.freeze({
  list: `SELECT ${INTERVIEW_COLUMNS} FROM institute_interviews WHERE institute_id = $1 ORDER BY scheduled_date DESC, start_time ASC LIMIT 100`,
  changes: `SELECT id, interview_id, action, reason, previous_json, new_json, created_at
    FROM institute_interview_changes WHERE institute_id = $1 ORDER BY created_at DESC LIMIT 500`,
  // Overlap on the same day with the same panel (name) or any shared panelist; cancelled interviews never
  // count, so their slots are free again. $6: the requested panelists, normalised; $7: the interview being
  // rescheduled (excluded), or '' when booking a new one.
  conflict: `SELECT id, panel_name, panelist_names, candidate_name, start_time, end_time FROM institute_interviews
    WHERE institute_id = $1 AND scheduled_date = $3 AND status <> 'cancelled' AND id <> $7
      AND NOT (end_time <= $4 OR start_time >= $5)
      AND (lower(btrim(panel_name)) = lower(btrim($2))
        OR EXISTS (SELECT 1 FROM unnest(string_to_array(panelist_names, ',')) AS p(name) WHERE lower(btrim(p.name)) = ANY($6::text[])))
    ORDER BY start_time LIMIT 1`,
  current: `SELECT ${INTERVIEW_COLUMNS} FROM institute_interviews WHERE id = $1 AND institute_id = $2 FOR UPDATE`,
  hasScorecards: 'SELECT 1 FROM institute_interview_scorecards WHERE interview_id = $1 AND institute_id = $2 LIMIT 1',
  cancel: `UPDATE institute_interviews SET status = 'cancelled', updated_at = now()
    WHERE id = $1 AND institute_id = $2 AND status = 'scheduled' RETURNING ${INTERVIEW_COLUMNS}`,
  reschedule: `UPDATE institute_interviews
    SET scheduled_date = $3, start_time = $4, end_time = $5, panel_name = $6, panelist_names = $7, updated_at = now()
    WHERE id = $1 AND institute_id = $2 AND status = 'scheduled' RETURNING ${INTERVIEW_COLUMNS}`,
  insertChange: `INSERT INTO institute_interview_changes (id, institute_id, interview_id, action, reason, previous_json, new_json, actor_id)
    VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$2) RETURNING id, interview_id, action, reason, previous_json, new_json, created_at`,
  insert: `INSERT INTO institute_interviews (id, institute_id, candidate_name, application_number, panel_name, panelist_names, scheduled_date, start_time, end_time, mode, consent_recorded, recording_enabled, meeting_ref)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,false,false,'') RETURNING ${INTERVIEW_COLUMNS}`,
  forScorecard: "SELECT status, to_char(scheduled_date, 'YYYY-MM-DD') AS scheduled_date FROM institute_interviews WHERE id = $1 AND institute_id = $2",
  panelistScorecard: 'SELECT 1 FROM institute_interview_scorecards WHERE interview_id = $1 AND institute_id = $2 AND lower(btrim(panelist_name)) = lower(btrim($3))',
  insertScorecard: `INSERT INTO institute_interview_scorecards (id, institute_id, interview_id, panelist_name, subject_score, communication_score, pedagogy_score, problem_solving_score, remarks)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
});

/** Training queries. Fixed text; every one is scoped to the session Institute. Dates are calendar dates. */
export const TRAINING_SQL = Object.freeze({
  courses: 'SELECT id, title, category, module_count, created_at FROM institute_training_courses WHERE institute_id = $1 ORDER BY created_at DESC LIMIT 100',
  sessions: `SELECT id, course_id, title, to_char(session_date, 'YYYY-MM-DD') AS session_date, session_time, created_at
    FROM institute_training_sessions WHERE institute_id = $1 ORDER BY session_date ASC, session_time ASC LIMIT 100`,
  enrollments: 'SELECT id, course_id, learner_name, learner_email, created_at FROM institute_training_enrollments WHERE institute_id = $1 ORDER BY created_at DESC LIMIT 200',
  insertCourse: 'INSERT INTO institute_training_courses (id, institute_id, title, category, module_count) VALUES ($1,$2,$3,$4,$5) RETURNING id, title, category, module_count, created_at',
  insertSession: `INSERT INTO institute_training_sessions (id, institute_id, course_id, title, session_date, session_time) VALUES ($1,$2,$3,$4,$5,$6)
    RETURNING id, course_id, title, to_char(session_date, 'YYYY-MM-DD') AS session_date, session_time, created_at`,
  // A duplicate (same course and email, or same course and name without email) inserts nothing: the unique
  // indexes decide, so concurrent requests cannot both enrol the same learner.
  insertEnrollment: `INSERT INTO institute_training_enrollments (id, institute_id, course_id, learner_name, learner_email) VALUES ($1,$2,$3,$4,$5)
    ON CONFLICT DO NOTHING
    RETURNING id, course_id, learner_name, learner_email, created_at`,
});

/** Exams that take no new admit cards or results. */
export const CLOSED_EXAM_STATES: ReadonlySet<string> = new Set(['cancelled', 'archived']);

function sendExamClosed(response: Response): void {
  response.status(409).json({ error: 'This examination is cancelled or archived; it takes no new admit cards or results.', code: 'EXAM_CLOSED' });
}

const REVIEW_WORDS: Readonly<Record<string, string>> = Object.freeze({ verified: 'verified', correction_requested: 'waiting for a correction', flagged: 'flagged', rejected: 'rejected', pending: 'pending' });

/** Application review queries. Fixed text; every one is scoped to the session Institute. */
export const APPLICATION_SQL = Object.freeze({
  current: 'SELECT review_status FROM institute_candidate_applications WHERE id = $1 AND institute_id = $2 FOR UPDATE',
  releasedCard: "SELECT 1 FROM institute_hall_tickets WHERE application_id = $1 AND institute_id = $2 AND release_status = 'released' LIMIT 1",
  review: `UPDATE institute_candidate_applications
    SET review_status = $3, review_reason = $4, reviewer_id = $2, updated_at = now()
    WHERE id = $1 AND institute_id = $2 AND review_status = $5
    RETURNING *`,
  log: `INSERT INTO institute_verification_logs (id, institute_id, application_id, reviewer_id, action, target_field, reason)
    VALUES ($1,$2,$3,$2,$4,$5,$6)`,
});

/** Escapes LIKE wildcards so a search for "50%" or "A_1" matches those characters literally. */
export function likeEscape(value: string): string {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}

export const APPLICATION_REVIEW_STATUSES = ['pending', 'verified', 'correction_requested', 'flagged', 'rejected'] as const;

export const applicationSearchSchema = z.object({
  // 'all' = every examination; 'none' = applications recorded without an examination.
  examId: z.union([z.literal('all'), z.literal('none'), z.string().uuid()]).default('all'),
  status: z.enum(['all', ...APPLICATION_REVIEW_STATUSES]).default('all'),
  payment: z.enum(['all', 'unpaid', 'waived', 'paid']).default('all'),
  search: z.string().trim().max(100).default(''),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().refine((value) => [10, 25, 50].includes(value), 'Page size must be 10, 25 or 50.').default(10),
}).strict();

// $1 institute, $2 exam scope ('all' | 'none' | exam id). Filters: $3 status, $4 payment, $5 text pattern,
// $6 digits pattern for the mobile number. The exam join repeats the Institute (no cross-tenant title).
const APPLICATION_SCOPE = `a.institute_id = $1
         AND ($2 = 'all' OR ($2 = 'none' AND a.exam_id IS NULL) OR a.exam_id = $2)`;
const APPLICATION_FILTERS = `AND ($3::text IS NULL OR a.review_status = $3)
         AND ($4::text IS NULL OR a.payment_status = $4)
         AND ($5::text IS NULL OR a.candidate_name ILIKE $5 OR a.application_number ILIKE $5 OR a.candidate_email ILIKE $5
              OR ($6::text IS NOT NULL AND regexp_replace(a.candidate_mobile, '[^0-9]', '', 'g') LIKE $6))`;

export const APPLICATION_SEARCH_SQL = Object.freeze({
  page: `SELECT a.id, a.application_number, a.candidate_name, a.candidate_mobile, a.exam_id, e.exam_code, e.title AS exam_title,
         a.stage, a.payment_status, a.review_status, a.review_reason, a.created_at, a.updated_at
       FROM institute_candidate_applications a
       LEFT JOIN institute_exams e ON e.id = a.exam_id AND e.institute_id = a.institute_id
       WHERE ${APPLICATION_SCOPE}
         ${APPLICATION_FILTERS}
       ORDER BY a.created_at DESC, a.id`,
  total: `SELECT count(*)::int AS total FROM institute_candidate_applications a
       WHERE ${APPLICATION_SCOPE}
         ${APPLICATION_FILTERS}`,
  counts: `SELECT count(*)::int AS total,
         count(*) FILTER (WHERE a.review_status = 'pending')::int AS pending,
         count(*) FILTER (WHERE a.review_status = 'verified')::int AS verified,
         count(*) FILTER (WHERE a.review_status = 'rejected')::int AS rejected,
         count(*) FILTER (WHERE a.review_status = 'correction_requested')::int AS correction_requested,
         count(*) FILTER (WHERE a.review_status = 'flagged')::int AS flagged
       FROM institute_candidate_applications a
       WHERE ${APPLICATION_SCOPE}`,
  detail: `SELECT a.id, a.application_number, a.candidate_name, a.candidate_email, a.candidate_mobile, a.exam_id, e.exam_code,
         e.title AS exam_title, a.form_id, a.form_data_json, a.documents_json, a.stage, a.payment_status, a.review_status,
         a.review_reason, a.created_at, a.updated_at
       FROM institute_candidate_applications a
       LEFT JOIN institute_exams e ON e.id = a.exam_id AND e.institute_id = a.institute_id
       WHERE a.id = $1 AND a.institute_id = $2`,
});

// --- Question Bank (search, detail, edit, bulk, activity) ----------------------------------------------------

/** "QN-1A2B3C4D": a readable question ID from the first 8 hex digits of its id. */
const QUESTION_NUMBER = `'QN-' || upper(left(replace(q.id, '-', ''), 8))`;
export const questionSearchSchema = z.object({
  search: z.string().trim().max(100).default(''),
  subject: z.string().trim().max(80).default(''),
  topic: z.string().trim().max(120).default(''),
  type: z.enum(['all', 'mcq', 'multi_select', 'true_false', 'descriptive']).default('all'),
  difficulty: z.enum(['all', 'easy', 'medium', 'hard']).default('all'),
  status: z.enum(['all', 'draft', 'in_review', 'approved', 'rejected', 'archived']).default('all'),
  examId: z.union([z.literal('all'), z.string().uuid()]).default('all'),
  source: z.enum(['all', 'bank', 'tender', 'import']).default('all'),
  from: z.string().date().optional(),
  to: z.string().date().optional(),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().refine((value) => [10, 25, 50].includes(value), 'Page size must be 10, 25 or 50.').default(10),
}).strict();

/** $1 institute, $2 text pattern, $3 id pattern, $4 subject, $5 topic, $6 type, $7 difficulty, $8 status, $9 exam, $10 source, $11 from, $12 to. */
export function questionSearchValues(instituteId: string, q: z.infer<typeof questionSearchSchema>): unknown[] {
  const idMatch = /^QN-?([0-9A-F]{4,32})$/i.exec(q.search);
  return [
    instituteId, q.search && !idMatch ? `%${likeEscape(q.search)}%` : null, idMatch ? `${idMatch[1].toLowerCase()}%` : null,
    q.subject || null, q.topic ? `%${likeEscape(q.topic)}%` : null, q.type, q.difficulty, q.status, q.examId, q.source, q.from ?? null, q.to ?? null,
  ];
}

const QUESTION_FILTERS = `q.institute_id = $1
         AND ($2::text IS NULL OR q.question_text ILIKE $2 OR q.tags ILIKE $2 OR q.topic ILIKE $2)
         AND ($3::text IS NULL OR replace(q.id, '-', '') LIKE $3)
         AND ($4::text IS NULL OR q.subject = $4)
         AND ($5::text IS NULL OR q.topic ILIKE $5)
         AND ($6 = 'all' OR q.question_type = $6)
         AND ($7 = 'all' OR q.difficulty = $7)
         AND ($8 = 'all' OR q.moderation_status = $8)
         AND ($9 = 'all' OR EXISTS (SELECT 1 FROM institute_tenders t WHERE t.id = q.tender_id AND t.institute_id = q.institute_id AND t.exam_id = $9))
         AND ($10 = 'all' OR ($10 = 'import' AND q.import_id IS NOT NULL) OR ($10 IN ('bank', 'tender') AND ($10 = 'tender') = (q.tender_id IS NOT NULL)))
         AND ($11::date IS NULL OR q.created_at >= ($11::date::timestamp AT TIME ZONE 'Asia/Kolkata'))
         AND ($12::date IS NULL OR q.created_at < (($12::date + 1)::timestamp AT TIME ZONE 'Asia/Kolkata'))`;

export const QUESTION_SQL = Object.freeze({
  insert: `INSERT INTO institute_questions
       (id, institute_id, subject, topic, difficulty, question_type, question_text, options_json, correct_answer, explanation, marks, negative_marks, tags, moderation_status, authored_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13,$14,$2) RETURNING *`,
  // An Institute move; submitting clears the last ELTNOY reason (a new review starts).
  move: `UPDATE institute_questions SET moderation_status = $3, moderation_reason = CASE WHEN $3 = 'in_review' THEN '' ELSE moderation_reason END, updated_at = now()
       WHERE id = $1 AND institute_id = $2 AND moderation_status = $4 RETURNING *`,
  bulkMove: `UPDATE institute_questions q SET moderation_status = $3, moderation_reason = CASE WHEN $3 = 'in_review' THEN '' ELSE q.moderation_reason END, updated_at = now()
       FROM (SELECT id, moderation_status AS previous_status FROM institute_questions WHERE institute_id = $1 AND id = ANY($2::text[]) AND moderation_status = ANY($4::text[]) FOR UPDATE) p
       WHERE q.id = p.id RETURNING q.id, p.previous_status`,
  edit: `UPDATE institute_questions SET subject = $5, topic = $6, difficulty = $7, question_type = $8, question_text = $9, options_json = $10::jsonb, correct_answer = $11,
         explanation = $12, marks = $13, negative_marks = $14, tags = $15, moderation_status = 'draft', version = version + 1, updated_at = now()
       WHERE id = $1 AND institute_id = $2 AND moderation_status = $3 AND version = $4 RETURNING *`,
  page: `SELECT q.id, ${QUESTION_NUMBER} AS question_number, q.subject, q.topic, q.difficulty, q.question_type, left(q.question_text, 240) AS preview,
         q.marks::text AS marks, q.negative_marks::text AS negative_marks, q.moderation_status, q.moderation_reason, q.tender_id, q.language, q.version, q.created_at, q.updated_at
       FROM institute_questions q WHERE ${QUESTION_FILTERS}
       ORDER BY q.created_at DESC, q.id`,
  total: `SELECT count(*)::int AS total FROM institute_questions q WHERE ${QUESTION_FILTERS}`,
  counts: `SELECT count(*)::int AS total,
         count(*) FILTER (WHERE moderation_status = 'draft')::int AS draft,
         count(*) FILTER (WHERE moderation_status = 'in_review')::int AS in_review,
         count(*) FILTER (WHERE moderation_status = 'approved')::int AS approved,
         count(*) FILTER (WHERE moderation_status = 'rejected')::int AS rejected,
         count(*) FILTER (WHERE moderation_status = 'archived')::int AS archived,
         (SELECT count(*) FROM institute_paper_blueprints b WHERE b.institute_id = $1)::int
           + (SELECT count(*) FROM institute_paper_versions v WHERE v.institute_id = $1)::int
           + (SELECT count(*) FROM institute_section_papers sp WHERE sp.institute_id = $1)::int AS papers,
         (SELECT count(*) FROM institute_question_sets st WHERE st.institute_id = $1 AND st.status = 'active')::int AS sets
       FROM institute_questions WHERE institute_id = $1`,
  subjects: 'SELECT DISTINCT subject FROM institute_questions WHERE institute_id = $1 ORDER BY subject LIMIT 200',
  detail: `SELECT q.*, ${QUESTION_NUMBER} AS question_number, q.marks::text AS marks, q.negative_marks::text AS negative_marks, t.tender_code
       FROM institute_questions q LEFT JOIN institute_tenders t ON t.id = q.tender_id AND t.institute_id = q.institute_id
       WHERE q.id = $1 AND q.institute_id = $2`,
  events: 'SELECT id, action, actor_role, from_status, to_status, reason, created_at FROM institute_question_events WHERE institute_id = $1 AND question_id = $2 ORDER BY created_at DESC, id LIMIT 100',
  inBlueprints: `SELECT id, 'blueprint' AS kind, title, version, is_locked AS locked, created_at FROM institute_paper_blueprints
       WHERE institute_id = $1 AND question_ids_json ? $2 ORDER BY created_at DESC LIMIT 20`,
  inSectionBuilds: `SELECT b.id, 'section_paper' AS kind, p.title, b.build_number AS version, (b.status = 'final') AS locked, b.created_at
       FROM institute_section_paper_builds b JOIN institute_section_papers p ON p.id = b.paper_id AND p.institute_id = b.institute_id
       WHERE b.institute_id = $1 AND b.questions_json @> jsonb_build_array(jsonb_build_object('questionId', $2::text)) ORDER BY b.created_at DESC LIMIT 20`,
  inSets: `SELECT s.id, 'QS-' || upper(left(replace(s.id, '-', ''), 8)) AS set_code, s.name, s.status FROM institute_question_set_items i
       JOIN institute_question_sets s ON s.id = i.set_id AND s.institute_id = i.institute_id
       WHERE i.institute_id = $1 AND i.question_id = $2 AND i.removed_at IS NULL ORDER BY s.name LIMIT 50`,
  inPaperVersions: `SELECT id, 'tender_paper' AS kind, title, version, (status = 'final') AS locked, created_at FROM institute_paper_versions
       WHERE institute_id = $1 AND questions_json @> jsonb_build_array(jsonb_build_object('questionId', $2::text)) ORDER BY created_at DESC LIMIT 20`,
  // Recent activity from the Institute's own history tables (the audit trail is Super Admin only, A-12).
  activity: `SELECT * FROM (
         SELECT e.id, 'question' AS kind, e.action, e.actor_role, e.reason AS detail, e.created_at, 'QN-' || upper(left(replace(e.question_id, '-', ''), 8)) AS subject
           FROM institute_question_events e WHERE e.institute_id = $1
         UNION ALL
         SELECT e.id, 'tender' AS kind, e.action, 'institute' AS actor_role, e.detail, e.created_at, t.tender_code AS subject
           FROM institute_tender_events e JOIN institute_tenders t ON t.id = e.tender_id AND t.institute_id = e.institute_id WHERE e.institute_id = $1
       ) activity ORDER BY created_at DESC, id LIMIT 12`,
});

export const editQuestionSchema = z.object({
  subject: z.string().trim().min(2).max(80),
  topic: z.string().trim().max(120).default(''),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  questionType: z.enum(['mcq', 'multi_select', 'true_false', 'descriptive']),
  questionText: z.string().trim().min(3).max(4000),
  options: z.record(z.string().trim().min(1).max(10), z.string().trim().min(1).max(1000)).default({}),
  correctAnswer: z.string().trim().max(500).default(''),
  explanation: z.string().trim().max(2000).default(''),
  marks: z.coerce.number().positive().max(100),
  negativeMarks: z.coerce.number().min(0).max(100).default(0),
  tags: z.string().trim().max(200).default(''),
  expectedVersion: z.number().int().positive(),
}).strict();

/** Bulk Institute moves and the statuses each may start from. */
/** Question Bank stage 2: imports and bulk add (all or nothing; history kept in institute_question_imports). */
export const questionImportQuerySchema = z.object({
  mode: z.enum(['check', 'save']),
  source: z.enum(['csv', 'xlsx', 'bulk_add']),
  fileName: z.string().trim().max(120).regex(/^[^\\/<>:"|?*\u0000-\u001f]*$/, 'The file name has characters that are not allowed.').default(''),
  submit: z.enum(['0', '1']).default('0'),
}).strict();

export const IMPORT_SQL = Object.freeze({
  // Same normalisation as normalizeQuestionText (ASCII white space collapsed, ends trimmed, lower case).
  duplicates: `SELECT DISTINCT lower(btrim(regexp_replace(question_text, '[ \\t\\n\\r\\f\\v]+', ' ', 'g'))) AS norm FROM institute_questions
       WHERE institute_id = $1 AND moderation_status <> 'archived' AND lower(btrim(regexp_replace(question_text, '[ \\t\\n\\r\\f\\v]+', ' ', 'g'))) = ANY($2::text[])`,
  lock: `SELECT pg_advisory_xact_lock(hashtext('question-import:' || $1))`,
  record: `INSERT INTO institute_question_imports (id, institute_id, source, file_name, status, total_rows, imported_rows, error_count, errors_json, submitted)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10) RETURNING id, status, total_rows, imported_rows, error_count, submitted, created_at`,
  insertQuestion: `INSERT INTO institute_questions
       (id, institute_id, subject, topic, difficulty, question_type, question_text, options_json, correct_answer, explanation, marks, negative_marks, tags, moderation_status, authored_by, import_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,$13,$14,$2,$15) RETURNING id`,
  page: `SELECT i.id, i.source, i.file_name, i.status, i.total_rows, i.imported_rows, i.error_count, i.submitted, i.created_at,
              COALESCE(c.draft, 0)::int AS draft, COALESCE(c.in_review, 0)::int AS in_review, COALESCE(c.approved, 0)::int AS approved,
              COALESCE(c.rejected, 0)::int AS rejected, COALESCE(c.archived, 0)::int AS archived
       FROM institute_question_imports i
       LEFT JOIN LATERAL (
         SELECT count(*) FILTER (WHERE q.moderation_status = 'draft') AS draft, count(*) FILTER (WHERE q.moderation_status = 'in_review') AS in_review,
                count(*) FILTER (WHERE q.moderation_status = 'approved') AS approved, count(*) FILTER (WHERE q.moderation_status = 'rejected') AS rejected,
                count(*) FILTER (WHERE q.moderation_status = 'archived') AS archived
         FROM institute_questions q WHERE q.import_id = i.id AND q.institute_id = i.institute_id
       ) c ON true
       WHERE i.institute_id = $1 ORDER BY i.created_at DESC, i.id LIMIT $2 OFFSET $3`,
  total: `SELECT count(*)::int AS total FROM institute_question_imports WHERE institute_id = $1`,
  detail: `SELECT id, source, file_name, status, total_rows, imported_rows, error_count, errors_json, submitted, created_at
       FROM institute_question_imports WHERE id = $1 AND institute_id = $2`,
});

/** Rows whose text is already in the Institute's bank (not archived) get a problem and no question. */
export function markBankDuplicates(rows: Array<{ row: number; question: { questionText: string } | null }>, existing: ReadonlySet<string>, issues: ImportIssue[]): void {
  for (const entry of rows) {
    if (entry.question && existing.has(normalizeQuestionText(entry.question.questionText))) {
      issues.push({ row: entry.row, column: 'question_text', message: 'This question is already in your question bank.' });
      entry.question = null;
    }
  }
  issues.sort((a, b) => a.row - b.row);
}

/** Question Bank stage 3: question sets (groups of ELTNOY-approved questions; at most 500 per set). */
export const QUESTION_SET_MAX = 500;
const SET_CODE = `'QS-' || upper(left(replace(s.id, '-', ''), 8))`;
const SET_COLUMNS = `s.id, ${SET_CODE} AS set_code, s.name, s.description, s.status, s.version, s.created_at, s.updated_at`;
export const questionSetListSchema = z.object({
  search: z.string().trim().max(100).default(''),
  status: z.enum(['all', 'active', 'archived']).default('active'),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
  pageSize: z.coerce.number().int().refine((value) => [10, 50].includes(value), 'Page size must be 10 or 50.').default(10),
}).strict();
export const questionSetBodySchema = z.object({
  name: z.string().trim().min(3).max(120),
  description: z.string().trim().max(500).default(''),
}).strict();
const questionIdList = z.array(z.string().uuid()).min(1).max(200).refine((ids) => new Set(ids).size === ids.length, 'A question is listed twice.');

export const SET_SQL = Object.freeze({
  page: `SELECT ${SET_COLUMNS}, COALESCE(c.questions, 0)::int AS questions, COALESCE(c.usable, 0)::int AS usable, COALESCE(c.total_marks, 0)::text AS total_marks,
              COALESCE(c.easy, 0)::int AS easy, COALESCE(c.medium, 0)::int AS medium, COALESCE(c.hard, 0)::int AS hard, COALESCE(c.subjects, '{}') AS subjects
       FROM institute_question_sets s
       LEFT JOIN LATERAL (
         SELECT count(*) AS questions, count(*) FILTER (WHERE q.moderation_status = 'approved') AS usable,
                sum(q.marks) FILTER (WHERE q.moderation_status = 'approved') AS total_marks,
                count(*) FILTER (WHERE q.moderation_status = 'approved' AND q.difficulty = 'easy') AS easy,
                count(*) FILTER (WHERE q.moderation_status = 'approved' AND q.difficulty = 'medium') AS medium,
                count(*) FILTER (WHERE q.moderation_status = 'approved' AND q.difficulty = 'hard') AS hard,
                array_agg(DISTINCT q.subject ORDER BY q.subject) AS subjects
         FROM institute_question_set_items i JOIN institute_questions q ON q.id = i.question_id AND q.institute_id = i.institute_id
         WHERE i.set_id = s.id AND i.institute_id = s.institute_id AND i.removed_at IS NULL
       ) c ON true
       WHERE s.institute_id = $1 AND ($2::text IS NULL OR s.name ILIKE $2 OR s.description ILIKE $2) AND ($3 = 'all' OR s.status = $3)
       ORDER BY s.updated_at DESC, s.id LIMIT $4 OFFSET $5`,
  total: `SELECT count(*)::int AS total FROM institute_question_sets s
       WHERE s.institute_id = $1 AND ($2::text IS NULL OR s.name ILIKE $2 OR s.description ILIKE $2) AND ($3 = 'all' OR s.status = $3)`,
  counts: `SELECT count(*) FILTER (WHERE status = 'active')::int AS active, count(*) FILTER (WHERE status = 'archived')::int AS archived
       FROM institute_question_sets WHERE institute_id = $1`,
  insert: `INSERT INTO institute_question_sets (id, institute_id, name, description) VALUES ($1, $2, $3, $4)
       RETURNING id, 'QS-' || upper(left(replace(id, '-', ''), 8)) AS set_code, name, description, status, version, created_at, updated_at`,
  one: `SELECT ${SET_COLUMNS} FROM institute_question_sets s WHERE s.id = $1 AND s.institute_id = $2`,
  lock: `SELECT ${SET_COLUMNS} FROM institute_question_sets s WHERE s.id = $1 AND s.institute_id = $2 FOR UPDATE`,
  items: `SELECT q.id, ${QUESTION_NUMBER} AS question_number, q.subject, q.topic, q.difficulty, q.question_type, left(q.question_text, 240) AS preview,
              q.marks::text AS marks, q.negative_marks::text AS negative_marks, q.moderation_status, i.position, i.added_at
       FROM institute_question_set_items i JOIN institute_questions q ON q.id = i.question_id AND q.institute_id = i.institute_id
       WHERE i.set_id = $1 AND i.institute_id = $2 AND i.removed_at IS NULL ORDER BY i.position, q.id`,
  update: `UPDATE institute_question_sets s SET name = $4, description = $5, version = version + 1, updated_at = now()
       WHERE s.id = $1 AND s.institute_id = $2 AND s.version = $3 AND s.status = 'active' RETURNING ${SET_COLUMNS}`,
  status: `UPDATE institute_question_sets s SET status = $4, version = version + 1, updated_at = now()
       WHERE s.id = $1 AND s.institute_id = $2 AND s.version = $3 AND s.status = $5 RETURNING ${SET_COLUMNS}`,
  bump: `UPDATE institute_question_sets s SET version = version + 1, updated_at = now() WHERE s.id = $1 AND s.institute_id = $2 RETURNING ${SET_COLUMNS}`,
  // Locks the chosen questions so none can be archived while it is being added.
  candidates: `SELECT q.id, ${QUESTION_NUMBER} AS question_number, q.moderation_status FROM institute_questions q
       WHERE q.institute_id = $1 AND q.id = ANY($2::text[]) FOR SHARE`,
  members: 'SELECT question_id FROM institute_question_set_items WHERE set_id = $1 AND institute_id = $2 AND removed_at IS NULL',
  nextPosition: 'SELECT COALESCE(max(position), 0)::int AS last FROM institute_question_set_items WHERE set_id = $1 AND institute_id = $2',
  add: `INSERT INTO institute_question_set_items (set_id, question_id, institute_id, position)
       SELECT $1, x.question_id, $2, $3 + x.ord::int FROM unnest($4::text[]) WITH ORDINALITY AS x(question_id, ord)
       ON CONFLICT (set_id, question_id) DO UPDATE SET removed_at = NULL, position = EXCLUDED.position, added_at = now()
         WHERE institute_question_set_items.removed_at IS NOT NULL
       RETURNING question_id`,
  remove: `UPDATE institute_question_set_items SET removed_at = now()
       WHERE set_id = $1 AND institute_id = $2 AND question_id = ANY($3::text[]) AND removed_at IS NULL RETURNING question_id`,
});

/** Question Bank stage 4: section-based papers. Each section draws from one of the Institute's question sets. */
const quarterMarks = (value: number) => Math.abs(value * 4 - Math.round(value * 4)) < 1e-9;
export const paperSectionSchema = z.object({
  name: z.string().trim().min(1).max(80),
  setId: z.string().uuid(),
  mode: z.enum(['random', 'all']).default('random'),
  count: z.number().int().min(1).max(500).optional(),
  difficulty: z.enum(['any', 'easy', 'medium', 'hard']).default('any'),
  marksEach: z.number().positive().max(100).refine(quarterMarks, 'Marks must be in steps of 0.25.').optional(),
  negativeEach: z.number().min(0).max(100).refine(quarterMarks, 'Negative marks must be in steps of 0.25.').optional(),
}).strict().superRefine((section, ctx) => {
  if (section.mode === 'random' && section.count === undefined) ctx.addIssue({ code: 'custom', path: ['count'], message: 'Say how many questions this section takes.' });
  if (section.mode === 'all' && section.count !== undefined) ctx.addIssue({ code: 'custom', path: ['count'], message: 'A section that takes all questions has no count.' });
  if (section.negativeEach !== undefined && (section.marksEach === undefined || section.negativeEach > section.marksEach)) ctx.addIssue({ code: 'custom', path: ['negativeEach'], message: 'Negative marks need marks per question and cannot be more than them.' });
});
export const sectionPaperSchema = z.object({
  title: z.string().trim().min(3).max(160),
  examId: z.string().uuid().nullable().default(null),
  durationMinutes: z.number().int().min(10).max(600),
  instructions: z.string().trim().max(4000).default(''),
  sections: z.array(paperSectionSchema).min(1).max(10)
    .refine((sections) => new Set(sections.map((section) => section.name.toLowerCase())).size === sections.length, 'Each section needs its own name.')
    .refine((sections) => sections.reduce((sum, section) => sum + (section.count ?? 0), 0) <= 500, 'A paper can hold at most 500 questions.'),
}).strict();
export const paperBuildSchema = z.object({
  seed: z.string().regex(/^[A-Za-z0-9-]{1,40}$/).optional(),
  expectedTotalMarks: z.number().positive().max(100_000).optional(),
  expectedVersion: z.number().int().min(1),
}).strict();
export type PaperSection = z.infer<typeof paperSectionSchema>;

export interface SetPoolQuestion { id: string; setId: string; difficulty: string }
/**
 * Picks each section's questions from its own set, in a reproducible order for the seed, never using a question
 * twice in one paper (a question can sit in several sets). "all" takes every eligible question left in the set.
 */
export function selectSectionQuestions(pool: readonly SetPoolQuestion[], sections: readonly PaperSection[], seed: string):
  { ok: true; picks: Array<{ section: number; id: string }> } | { ok: false; error: string } {
  const used = new Set<string>();
  const picks: Array<{ section: number; id: string }> = [];
  for (const [index, section] of sections.entries()) {
    const own = pool.filter((question) => question.setId === section.setId && (section.difficulty === 'any' || question.difficulty === section.difficulty));
    const order = seededOrder([...new Set(own.map((question) => question.id))], `${seed}:${index + 1}`).filter((id) => !used.has(id));
    const take = section.mode === 'all' ? order.length : section.count!;
    const level = section.difficulty === 'any' ? '' : ` ${section.difficulty}`;
    if (take === 0 || order.length < take) {
      return { ok: false, error: `Section "${section.name}" needs ${section.mode === 'all' ? 'at least 1' : take}${level} approved question${take === 1 ? '' : 's'} from its set; ${order.length} ${order.length === 1 ? 'is' : 'are'} available${pool.some((q) => q.setId === section.setId && used.has(q.id)) ? ' after earlier sections' : ''}.` };
    }
    for (const id of order.slice(0, take)) { used.add(id); picks.push({ section: index, id }); }
  }
  return { ok: true, picks };
}

const PAPER_CODE = `'QP-' || upper(left(replace(p.id, '-', ''), 8))`;
const PAPER_COLUMNS = `p.id, ${PAPER_CODE} AS paper_code, p.exam_id, p.title, p.duration_minutes, p.instructions, p.sections_json, p.status, p.version, p.finalized_at, p.created_at, p.updated_at`;
export const PAPER_SQL = Object.freeze({
  page: `SELECT ${PAPER_COLUMNS}, e.exam_code, e.title AS exam_title,
              (SELECT count(*) FROM institute_section_paper_builds b WHERE b.paper_id = p.id AND b.institute_id = p.institute_id)::int AS builds,
              (SELECT b.question_count FROM institute_section_paper_builds b WHERE b.paper_id = p.id AND b.institute_id = p.institute_id ORDER BY b.build_number DESC LIMIT 1) AS last_question_count,
              (SELECT b.total_marks::text FROM institute_section_paper_builds b WHERE b.paper_id = p.id AND b.institute_id = p.institute_id ORDER BY b.build_number DESC LIMIT 1) AS last_total_marks
       FROM institute_section_papers p LEFT JOIN institute_exams e ON e.id = p.exam_id AND e.institute_id = p.institute_id
       WHERE p.institute_id = $1 AND ($2::text IS NULL OR p.title ILIKE $2) AND ($3 = 'all' OR p.status = $3)
       ORDER BY p.updated_at DESC, p.id LIMIT $4 OFFSET $5`,
  total: `SELECT count(*)::int AS total FROM institute_section_papers p WHERE p.institute_id = $1 AND ($2::text IS NULL OR p.title ILIKE $2) AND ($3 = 'all' OR p.status = $3)`,
  counts: `SELECT count(*) FILTER (WHERE status = 'draft')::int AS draft, count(*) FILTER (WHERE status = 'final')::int AS final FROM institute_section_papers WHERE institute_id = $1`,
  one: `SELECT ${PAPER_COLUMNS}, e.exam_code, e.title AS exam_title FROM institute_section_papers p
       LEFT JOIN institute_exams e ON e.id = p.exam_id AND e.institute_id = p.institute_id WHERE p.id = $1 AND p.institute_id = $2`,
  lock: `SELECT ${PAPER_COLUMNS} FROM institute_section_papers p WHERE p.id = $1 AND p.institute_id = $2 FOR UPDATE`,
  insert: `INSERT INTO institute_section_papers AS p (id, institute_id, exam_id, title, duration_minutes, instructions, sections_json)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb) RETURNING ${PAPER_COLUMNS}`,
  update: `UPDATE institute_section_papers p SET exam_id = $4, title = $5, duration_minutes = $6, instructions = $7, sections_json = $8::jsonb, version = version + 1, updated_at = now()
       WHERE p.id = $1 AND p.institute_id = $2 AND p.version = $3 AND p.status = 'draft' RETURNING ${PAPER_COLUMNS}`,
  // Active sets of this Institute among the ids named by the plan.
  ownSets: `SELECT id, name, status FROM institute_question_sets WHERE institute_id = $1 AND id = ANY($2::text[])`,
  // Approved questions currently in the plan's active sets, with what a snapshot needs.
  pool: `SELECT i.set_id, q.id, q.difficulty, q.topic, q.question_type, q.question_text, q.options_json, q.correct_answer, q.explanation,
              q.marks::text AS marks, q.negative_marks::text AS negative_marks, q.language, q.version
       FROM institute_question_set_items i
       JOIN institute_question_sets s ON s.id = i.set_id AND s.institute_id = i.institute_id AND s.status = 'active'
       JOIN institute_questions q ON q.id = i.question_id AND q.institute_id = i.institute_id AND q.moderation_status = 'approved'
       WHERE i.institute_id = $1 AND i.set_id = ANY($2::text[]) AND i.removed_at IS NULL`,
  nextBuild: 'SELECT COALESCE(max(build_number), 0)::int + 1 AS next FROM institute_section_paper_builds WHERE paper_id = $1 AND institute_id = $2',
  insertBuild: `INSERT INTO institute_section_paper_builds (id, institute_id, paper_id, build_number, plan_version, seed, rules_json, questions_json, answer_key_json, question_count, total_marks, duration_minutes)
       VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9::jsonb,$10,$11,$12) RETURNING id, build_number, plan_version, seed, question_count, total_marks::text AS total_marks, status, created_at`,
  builds: `SELECT id, build_number, plan_version, seed, question_count, total_marks::text AS total_marks, duration_minutes, status, finalized_at, created_at
       FROM institute_section_paper_builds WHERE paper_id = $1 AND institute_id = $2 ORDER BY build_number DESC`,
  build: `SELECT id, build_number, plan_version, seed, rules_json, questions_json, question_count, total_marks::text AS total_marks, duration_minutes, status, finalized_at, created_at
       FROM institute_section_paper_builds WHERE id = $1 AND paper_id = $2 AND institute_id = $3`,
  answerKey: 'SELECT build_number, answer_key_json FROM institute_section_paper_builds WHERE id = $1 AND paper_id = $2 AND institute_id = $3',
  finalizeBuild: `UPDATE institute_section_paper_builds SET status = 'final', finalized_at = now()
       WHERE id = $1 AND paper_id = $2 AND institute_id = $3 AND status = 'draft' RETURNING id, build_number`,
  finalizePaper: `UPDATE institute_section_papers p SET status = 'final', finalized_at = now(), version = version + 1, updated_at = now()
       WHERE p.id = $1 AND p.institute_id = $2 AND p.status = 'draft' RETURNING ${PAPER_COLUMNS}`,
});

/** Results & Records: universal record lists (D-02: Institutes prepare and submit; ELTNOY approves and publishes). */
const LIST_CODE = `'RL-' || upper(left(replace(l.id, '-', ''), 8))`;
const RECORD_CODE = `'REC-' || upper(left(replace(r.id, '-', ''), 8))`;
export const LIST_COLUMNS = `l.id, ${LIST_CODE} AS list_code, l.record_type, l.title, l.session_label, l.department, l.exam_id, l.eligibility_criteria, l.description,
  l.status, l.version, l.return_reason, l.submitted_merit_id, l.submitted_at, l.decided_at, l.published_at, l.created_at, l.updated_at`;
export const RECORD_COLUMNS = `r.id, ${RECORD_CODE} AS record_code, r.list_id, r.candidate_name, r.student_id, r.application_id, r.roll_number, r.department, r.category, r.outcome, r.remarks,
  r.marks::text AS marks, r.max_marks::text AS max_marks, r.percentage::text AS percentage, r.score::text AS score, r.grade, r.selection_priority, r.selection_category,
  r.amount::text AS amount, r.award_title, r.position_text AS position, r.certificate_number, r.organization, to_char(r.result_date, 'YYYY-MM-DD') AS result_date, r.version, r.created_at, r.updated_at`;
const RECORD_COUNT = '(SELECT count(*) FROM institute_records c WHERE c.list_id = l.id AND c.institute_id = l.institute_id AND c.removed_at IS NULL)::int';
const OUTCOME_GROUPS: Readonly<Record<string, readonly string[]>> = { positive: POSITIVE_OUTCOMES, negative: NEGATIVE_OUTCOMES, pending: PENDING_OUTCOMES };
const sessionParam = z.string().trim().max(20).transform((value, ctx) => { const session = normalizeSession(value); if (!session) { ctx.addIssue({ code: 'custom', message: 'Session must look like 2025-26 or FY 2025-26.' }); return z.NEVER; } return session; });
export const recordListBodySchema = z.object({
  recordType: z.enum(RECORD_TYPES),
  title: z.string().trim().min(3).max(160),
  session: sessionParam,
  department: z.string().trim().max(80).default(''),
  examId: z.string().uuid().nullable().default(null),
  eligibilityCriteria: z.string().trim().max(200).default(''),
  description: z.string().trim().max(500).default(''),
}).strict();
export const recordSearchSchema = z.object({
  search: z.string().trim().max(100).default(''),
  recordType: z.union([z.literal('all'), z.enum(RECORD_TYPES)]).default('all'),
  listId: z.string().uuid().optional(),
  session: z.string().trim().max(20).optional(),
  department: z.string().trim().max(80).optional(),
  category: z.string().trim().max(40).optional(),
  outcome: z.union([z.enum(['all', 'positive', 'negative', 'pending']), z.enum(OUTCOMES)]).default('all'),
  listStatus: z.enum(['all', 'draft', 'submitted', 'returned', 'approved', 'published']).default('all'),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().refine((value) => [10, 25, 50].includes(value), 'Page size must be 10, 25 or 50.').default(10),
}).strict();
/** $1 institute … $10 list status; see RECORD_SQL.page. */
export function recordSearchValues(instituteId: string, q: z.infer<typeof recordSearchSchema>): unknown[] {
  const code = /^REC-?([0-9A-F]{4,32})$/i.exec(q.search);
  const outcomes = q.outcome === 'all' ? null : OUTCOME_GROUPS[q.outcome] ? [...OUTCOME_GROUPS[q.outcome]] : [q.outcome];
  return [instituteId, q.search && !code ? `%${likeEscape(q.search)}%` : null, code ? `${code[1].toLowerCase()}%` : null, q.recordType, q.listId ?? null,
    q.session || null, q.department || null, q.category || null, outcomes, q.listStatus];
}
const RECORD_FILTERS = `r.institute_id = $1 AND r.removed_at IS NULL
         AND ($2::text IS NULL OR r.candidate_name ILIKE $2 OR r.student_id ILIKE $2 OR r.application_id ILIKE $2 OR r.roll_number ILIKE $2)
         AND ($3::text IS NULL OR replace(r.id, '-', '') LIKE $3)
         AND ($4 = 'all' OR l.record_type = $4) AND ($5::text IS NULL OR r.list_id = $5) AND ($6::text IS NULL OR l.session_label = $6)
         AND ($7::text IS NULL OR r.department = $7) AND ($8::text IS NULL OR r.category = $8) AND ($9::text[] IS NULL OR r.outcome = ANY($9::text[]))
         AND ($10 = 'all' OR l.status = $10)`;
const RECORD_FROM = 'FROM institute_records r JOIN institute_record_lists l ON l.id = r.list_id AND l.institute_id = r.institute_id';

export const RECORD_SQL = Object.freeze({
  page: `SELECT ${RECORD_COLUMNS}, l.record_type, l.title AS list_title, l.session_label, l.status AS list_status ${RECORD_FROM} WHERE ${RECORD_FILTERS}
       ORDER BY r.created_at DESC, r.id LIMIT $11 OFFSET $12`,
  total: `SELECT count(*)::int AS total ${RECORD_FROM} WHERE ${RECORD_FILTERS}`,
  // $2 record type ('all'), $3 positive, $4 negative, $5 pending outcomes.
  summary: `SELECT count(*)::int AS total,
         count(*) FILTER (WHERE l.status IN ('draft', 'returned'))::int AS draft, count(*) FILTER (WHERE l.status = 'submitted')::int AS submitted,
         count(*) FILTER (WHERE l.status = 'approved')::int AS approved, count(*) FILTER (WHERE l.status = 'published')::int AS published,
         count(*) FILTER (WHERE r.outcome = ANY($3::text[]))::int AS positive, count(*) FILTER (WHERE r.outcome = ANY($4::text[]))::int AS negative,
         count(*) FILTER (WHERE r.outcome = ANY($5::text[]))::int AS pending
       ${RECORD_FROM} WHERE r.institute_id = $1 AND r.removed_at IS NULL AND ($2 = 'all' OR l.record_type = $2)`,
  options: `SELECT
         ARRAY(SELECT DISTINCT session_label FROM institute_record_lists WHERE institute_id = $1 ORDER BY session_label DESC LIMIT 50) AS sessions,
         ARRAY(SELECT DISTINCT department FROM institute_records WHERE institute_id = $1 AND removed_at IS NULL AND department <> '' ORDER BY department LIMIT 100) AS departments,
         ARRAY(SELECT DISTINCT category FROM institute_records WHERE institute_id = $1 AND removed_at IS NULL AND category <> '' ORDER BY category LIMIT 50) AS categories`,
  lists: `SELECT ${LIST_COLUMNS}, ${RECORD_COUNT} AS record_count, e.exam_code
       FROM institute_record_lists l LEFT JOIN institute_exams e ON e.id = l.exam_id AND e.institute_id = l.institute_id
       WHERE l.institute_id = $1 AND ($2 = 'all' OR l.record_type = $2) AND ($3 = 'all' OR l.status = $3) AND ($4::text IS NULL OR l.title ILIKE $4)
       ORDER BY l.updated_at DESC, l.id LIMIT $5 OFFSET $6`,
  listsTotal: `SELECT count(*)::int AS total FROM institute_record_lists l
       WHERE l.institute_id = $1 AND ($2 = 'all' OR l.record_type = $2) AND ($3 = 'all' OR l.status = $3) AND ($4::text IS NULL OR l.title ILIKE $4)`,
  listCounts: `SELECT count(*) FILTER (WHERE status = 'draft')::int AS draft, count(*) FILTER (WHERE status = 'submitted')::int AS submitted,
         count(*) FILTER (WHERE status = 'returned')::int AS returned, count(*) FILTER (WHERE status = 'approved')::int AS approved,
         count(*) FILTER (WHERE status = 'published')::int AS published FROM institute_record_lists WHERE institute_id = $1`,
  list: `SELECT ${LIST_COLUMNS}, ${RECORD_COUNT} AS record_count, e.exam_code FROM institute_record_lists l
       LEFT JOIN institute_exams e ON e.id = l.exam_id AND e.institute_id = l.institute_id WHERE l.id = $1 AND l.institute_id = $2`,
  lock: `SELECT ${LIST_COLUMNS} FROM institute_record_lists l WHERE l.id = $1 AND l.institute_id = $2 FOR UPDATE`,
  insertList: `INSERT INTO institute_record_lists AS l (id, institute_id, record_type, title, session_label, department, exam_id, eligibility_criteria, description)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING ${LIST_COLUMNS}`,
  updateList: `UPDATE institute_record_lists l SET title = $4, session_label = $5, department = $6, exam_id = $7, eligibility_criteria = $8, description = $9,
         version = version + 1, updated_at = now()
       WHERE l.id = $1 AND l.institute_id = $2 AND l.version = $3 AND l.status IN ('draft', 'returned') RETURNING ${LIST_COLUMNS}`,
  bump: `UPDATE institute_record_lists l SET version = version + 1, updated_at = now() WHERE l.id = $1 AND l.institute_id = $2 RETURNING ${LIST_COLUMNS}`,
  submit: `UPDATE institute_record_lists l SET status = 'submitted', version = version + 1, submitted_at = now(), submitted_merit_id = $4, updated_at = now()
       WHERE l.id = $1 AND l.institute_id = $2 AND l.version = $3 AND l.status IN ('draft', 'returned') RETURNING ${LIST_COLUMNS}`,
  withdraw: `UPDATE institute_record_lists l SET status = 'draft', version = version + 1, submitted_merit_id = NULL, updated_at = now()
       WHERE l.id = $1 AND l.institute_id = $2 AND l.version = $3 AND l.status = 'submitted' RETURNING ${LIST_COLUMNS}`,
  records: `SELECT ${RECORD_COLUMNS} FROM institute_records r WHERE r.list_id = $1 AND r.institute_id = $2 AND r.removed_at IS NULL ORDER BY r.created_at, r.id LIMIT 5000`,
  identities: `SELECT lower(student_id) AS student_id, lower(application_id) AS application_id, lower(roll_number) AS roll_number
       FROM institute_records WHERE list_id = $1 AND institute_id = $2 AND removed_at IS NULL`,
  insertRecord: `INSERT INTO institute_records (id, institute_id, list_id, candidate_name, student_id, application_id, roll_number, department, category, outcome, remarks,
         marks, max_marks, percentage, score, grade, selection_priority, selection_category, amount, award_title, position_text, certificate_number, organization, result_date)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24) RETURNING id`,
  updateRecord: `UPDATE institute_records SET candidate_name = $5, student_id = $6, application_id = $7, roll_number = $8, department = $9, category = $10, outcome = $11, remarks = $12,
         marks = $13, max_marks = $14, percentage = $15, score = $16, grade = $17, selection_priority = $18, selection_category = $19, amount = $20, award_title = $21,
         position_text = $22, certificate_number = $23, organization = $24, result_date = $25, version = version + 1, updated_at = now()
       WHERE id = $1 AND list_id = $2 AND institute_id = $3 AND version = $4 AND removed_at IS NULL RETURNING id, version`,
  removeRecords: `UPDATE institute_records SET removed_at = now(), version = version + 1, updated_at = now()
       WHERE list_id = $1 AND institute_id = $2 AND id = ANY($3::text[]) AND removed_at IS NULL RETURNING id`,
  meritSource: `SELECT r.id, r.candidate_name, r.student_id, r.application_id, r.category, r.marks::float8 AS marks, r.percentage::float8 AS percentage,
         r.score::float8 AS score, r.selection_priority::float8 AS selection_priority
       FROM institute_records r WHERE r.list_id = $1 AND r.institute_id = $2 AND r.removed_at IS NULL AND ($3::text IS NULL OR r.category = $3)`,
  nextMerit: 'SELECT COALESCE(max(version), 0)::int + 1 AS next FROM institute_record_merit_lists WHERE list_id = $1 AND institute_id = $2',
  insertMerit: `INSERT INTO institute_record_merit_lists (id, institute_id, list_id, version, criterion, category_filter, list_version, entries_json, unranked_json, ranked_count, tie_groups)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10, $11) RETURNING id, version, criterion, category_filter, list_version, ranked_count, tie_groups, created_at`,
  merits: `SELECT id, version, criterion, category_filter, list_version, ranked_count, tie_groups, jsonb_array_length(unranked_json) AS unranked_count, created_at
       FROM institute_record_merit_lists WHERE list_id = $1 AND institute_id = $2 ORDER BY version DESC LIMIT 50`,
  merit: `SELECT id, version, criterion, category_filter, list_version, entries_json, unranked_json, ranked_count, tie_groups, created_at
       FROM institute_record_merit_lists WHERE id = $1 AND list_id = $2 AND institute_id = $3`,
  event: `INSERT INTO institute_record_list_events (id, institute_id, list_id, action, actor_role, from_status, to_status, record_count, detail)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
  events: `SELECT ev.id, ev.list_id, ev.action, ev.actor_role, ev.from_status, ev.to_status, ev.record_count, ev.detail, ev.created_at, l.title AS list_title, l.record_type
       FROM institute_record_list_events ev JOIN institute_record_lists l ON l.id = ev.list_id AND l.institute_id = ev.institute_id
       WHERE ev.institute_id = $1 AND ($2::text IS NULL OR ev.list_id = $2) ORDER BY ev.created_at DESC, ev.id LIMIT $3 OFFSET $4`,
  eventsTotal: 'SELECT count(*)::int AS total FROM institute_record_list_events WHERE institute_id = $1 AND ($2::text IS NULL OR list_id = $2)',
  // Reports. $2 positive, $3 negative, $4 pending outcomes.
  reportByType: `SELECT l.record_type, count(*)::int AS total, count(*) FILTER (WHERE r.outcome = ANY($2::text[]))::int AS positive,
         count(*) FILTER (WHERE r.outcome = ANY($3::text[]))::int AS negative, count(*) FILTER (WHERE r.outcome = ANY($4::text[]))::int AS pending,
         COALESCE(sum(r.amount) FILTER (WHERE r.outcome = ANY($2::text[])), 0)::text AS amount
       ${RECORD_FROM} WHERE r.institute_id = $1 AND r.removed_at IS NULL GROUP BY l.record_type ORDER BY l.record_type`,
  reportBySession: `SELECT l.session_label, count(*)::int AS total, count(*) FILTER (WHERE r.outcome = ANY($2::text[]))::int AS positive
       ${RECORD_FROM} WHERE r.institute_id = $1 AND r.removed_at IS NULL GROUP BY l.session_label ORDER BY l.session_label DESC LIMIT 20`,
  reportByDepartment: `SELECT COALESCE(NULLIF(r.department, ''), '(not given)') AS department, count(*)::int AS total, count(*) FILTER (WHERE r.outcome = ANY($2::text[]))::int AS positive
       ${RECORD_FROM} WHERE r.institute_id = $1 AND r.removed_at IS NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 20`,
  reportMerit: `SELECT count(*)::int AS snapshots, count(DISTINCT list_id)::int AS lists FROM institute_record_merit_lists WHERE institute_id = $1`,
});

export const RECORD_EVENT_LABEL_KEYS = ['created', 'edited', 'record_added', 'record_edited', 'records_removed', 'imported', 'merit_generated', 'submitted', 'withdrawn', 'approved', 'returned', 'published', 'exported'] as const;

/** Values for insertRecord ($4…$24) / updateRecord ($5…$25) in column order. */
export function recordColumnValues(v: RecordValue): unknown[] {
  return [v.candidateName, v.studentId, v.applicationId, v.rollNumber, v.department, v.category, v.outcome, v.remarks, v.marks, v.maxMarks, v.percentage, v.score,
    v.grade, v.selectionPriority, v.selectionCategory, v.amount, v.awardTitle, v.position, v.certificateNumber, v.organization, v.resultDate];
}
const recordBodySchema = z.object(Object.fromEntries(RECORD_INPUT_KEYS.map((key) => [key, z.union([z.string().max(1000), z.number()]).optional()])) as Record<string, z.ZodOptional<z.ZodUnion<[z.ZodString, z.ZodNumber]>>>);
export const recordCreateSchema = recordBodySchema.strict();
export const recordEditSchema = recordBodySchema.extend({ expectedVersion: z.number().int().min(1) }).strict();
const DUPLICATE_MESSAGE: Readonly<Record<string, string>> = {
  institute_records_student_uidx: 'Another record in this list has the same Student ID.',
  institute_records_application_uidx: 'Another record in this list has the same Application ID.',
  institute_records_roll_uidx: 'Another record in this list has the same roll number.',
  institute_record_lists_name_uidx: 'You already have a list of this type with this name for the session.',
};
const constraintOf = (error: unknown) => (typeof error === 'object' && error !== null && 'constraint' in error ? String((error as { constraint: unknown }).constraint) : '');
/** Marks import rows whose Student ID, Application ID or roll number is already in the list. */
export function markExistingRecords(rows: Array<{ row: number; value: RecordValue | null }>, existing: ReadonlySet<string>, issues: RecordImportIssue[]): void {
  for (const entry of rows) {
    if (entry.value && recordIdentityKeys(entry.value).some((key) => existing.has(key))) {
      issues.push({ row: entry.row, column: '', message: 'A record with this Student ID, Application ID or roll number is already in the list.' });
      entry.value = null;
    }
  }
  issues.sort((a, b) => a.row - b.row);
}

/** Exam Attendance Management. A mark is permanent; a candidate's current status is their latest mark per exam. */
export const MAIN_CENTRE = 'Main Center';
export const ATTENDANCE_SESSIONS = ['Morning', 'Afternoon', 'Evening'] as const;
export const ATTENDANCE_STATUSES = ['present', 'absent', 'late', 'exception'] as const;
/** "2025-26" → the Indian academic year 1 April 2025 to 31 March 2026 (IST), as [from, to) ISO dates. */
export function academicYearRange(label: string): [string, string] | null {
  const match = /^(\d{4})-(\d{2})$/.exec(label);
  if (!match) return null;
  const start = Number(match[1]);
  if ((start + 1) % 100 !== Number(match[2]) || start < 2000 || start > 2100) return null;
  return [`${start}-04-01`, `${start + 1}-04-01`];
}
export const attendanceFilterSchema = z.object({
  examId: z.string().uuid().optional(),
  academicYear: z.string().regex(/^\d{4}-\d{2}$/).refine((value) => academicYearRange(value) !== null, 'Academic year must look like 2025-26.').optional(),
}).strict();
const CURRENT_MARKS = `SELECT DISTINCT ON (a.exam_id, a.roll_number) a.*
       FROM institute_attendance_logs a
       WHERE a.institute_id = $1 AND ($2::text IS NULL OR a.exam_id = $2)
         AND ($3::date IS NULL OR a.created_at >= ($3::date::timestamp AT TIME ZONE 'Asia/Kolkata'))
         AND ($4::date IS NULL OR a.created_at < ($4::date::timestamp AT TIME ZONE 'Asia/Kolkata'))
       ORDER BY a.exam_id, a.roll_number, a.created_at DESC, a.id DESC`;
const ATTENDED = "count(*) FILTER (WHERE status IN ('present', 'late'))";
export const ATTENDANCE_SQL = Object.freeze({
  // $1 institute, $2 exam or null, $3 / $4 academic-year bounds or null.
  totals: `SELECT count(*)::int AS total, count(*) FILTER (WHERE status = 'present')::int AS present, count(*) FILTER (WHERE status = 'absent')::int AS absent,
         count(*) FILTER (WHERE status = 'late')::int AS late, count(*) FILTER (WHERE status = 'exception')::int AS exception, ${ATTENDED}::int AS attended
       FROM (${CURRENT_MARKS}) c`,
  trend: `SELECT to_char(created_at AT TIME ZONE 'Asia/Kolkata', 'YYYY-MM') AS month, count(*)::int AS total, ${ATTENDED}::int AS attended
       FROM (${CURRENT_MARKS}) c GROUP BY 1 ORDER BY 1 DESC LIMIT 12`,
  byCentre: `SELECT COALESCE(NULLIF(center_name, ''), 'Not recorded') AS name, count(*)::int AS total, ${ATTENDED}::int AS attended
       FROM (${CURRENT_MARKS}) c GROUP BY 1 ORDER BY 2 DESC LIMIT 12`,
  bySession: `SELECT COALESCE(NULLIF(session_name, ''), 'Not recorded') AS name, count(*)::int AS total, ${ATTENDED}::int AS attended
       FROM (${CURRENT_MARKS}) c GROUP BY 1 ORDER BY 1`,
  byExam: `SELECT e.id, e.exam_code, e.title, e.lifecycle_status,
         (SELECT count(*) FROM institute_hall_tickets h WHERE h.exam_id = e.id AND h.institute_id = e.institute_id AND h.release_status <> 'revoked')::int AS registered,
         count(c.id)::int AS total, count(c.id) FILTER (WHERE c.status = 'present')::int AS present, count(c.id) FILTER (WHERE c.status = 'absent')::int AS absent,
         count(c.id) FILTER (WHERE c.status = 'late')::int AS late, count(c.id) FILTER (WHERE c.status = 'exception')::int AS exception,
         count(c.id) FILTER (WHERE c.status IN ('present', 'late'))::int AS attended
       FROM (${CURRENT_MARKS}) c JOIN institute_exams e ON e.id = c.exam_id AND e.institute_id = c.institute_id
       GROUP BY e.id ORDER BY max(c.created_at) DESC LIMIT 20`,
  recent: `SELECT a.id, a.roll_number, a.candidate_name, a.center_name, a.session_name, a.status, a.reason, a.created_at, e.exam_code
       FROM institute_attendance_logs a LEFT JOIN institute_exams e ON e.id = a.exam_id AND e.institute_id = a.institute_id
       WHERE a.institute_id = $1 AND ($2::text IS NULL OR a.exam_id = $2) ORDER BY a.created_at DESC, a.id DESC LIMIT 6`,
  years: `SELECT DISTINCT CASE WHEN extract(month FROM created_at AT TIME ZONE 'Asia/Kolkata') >= 4 THEN extract(year FROM created_at AT TIME ZONE 'Asia/Kolkata')::int
         ELSE extract(year FROM created_at AT TIME ZONE 'Asia/Kolkata')::int - 1 END AS start_year FROM institute_attendance_logs WHERE institute_id = $1 ORDER BY 1 DESC LIMIT 10`,
  // $5 view ('current' | 'history'), $6 search pattern, $7 status, $8 centre, $9 session.
  records: `WITH marks AS (
         SELECT a.*, (a.id = first_value(a.id) OVER (PARTITION BY a.exam_id, a.roll_number ORDER BY a.created_at DESC, a.id DESC)) AS is_current
         FROM institute_attendance_logs a
         WHERE a.institute_id = $1 AND ($2::text IS NULL OR a.exam_id = $2)
           AND ($3::date IS NULL OR a.created_at >= ($3::date::timestamp AT TIME ZONE 'Asia/Kolkata'))
           AND ($4::date IS NULL OR a.created_at < ($4::date::timestamp AT TIME ZONE 'Asia/Kolkata')))
       SELECT m.id, m.exam_id, e.exam_code, e.title AS exam_title, m.roll_number, m.candidate_name, m.center_name, m.session_name, m.status, m.source, m.reason, m.created_at, m.is_current
       FROM marks m LEFT JOIN institute_exams e ON e.id = m.exam_id AND e.institute_id = m.institute_id
       WHERE ($5 = 'history' OR m.is_current) AND ($6::text IS NULL OR m.roll_number ILIKE $6 OR m.candidate_name ILIKE $6)
         AND ($7 = 'all' OR m.status = $7) AND ($8::text IS NULL OR m.center_name = $8) AND ($9::text IS NULL OR m.session_name = $9)
       ORDER BY m.created_at DESC, m.id DESC LIMIT $10 OFFSET $11`,
  recordsTotal: `WITH marks AS (
         SELECT a.*, (a.id = first_value(a.id) OVER (PARTITION BY a.exam_id, a.roll_number ORDER BY a.created_at DESC, a.id DESC)) AS is_current
         FROM institute_attendance_logs a
         WHERE a.institute_id = $1 AND ($2::text IS NULL OR a.exam_id = $2)
           AND ($3::date IS NULL OR a.created_at >= ($3::date::timestamp AT TIME ZONE 'Asia/Kolkata'))
           AND ($4::date IS NULL OR a.created_at < ($4::date::timestamp AT TIME ZONE 'Asia/Kolkata')))
       SELECT count(*)::int AS total FROM marks m
       WHERE ($5 = 'history' OR m.is_current) AND ($6::text IS NULL OR m.roll_number ILIKE $6 OR m.candidate_name ILIKE $6)
         AND ($7 = 'all' OR m.status = $7) AND ($8::text IS NULL OR m.center_name = $8) AND ($9::text IS NULL OR m.session_name = $9)`,
  ticket: `SELECT roll_number, candidate_name, center_name, release_status FROM institute_hall_tickets
       WHERE institute_id = $1 AND exam_id = $2 AND roll_number = $3 AND release_status <> 'revoked'`,
  ticketCount: "SELECT count(*)::int AS n FROM institute_hall_tickets WHERE institute_id = $1 AND exam_id = $2 AND release_status <> 'revoked'",
  current: `SELECT id, status, center_name, session_name, reason, created_at FROM institute_attendance_logs
       WHERE institute_id = $1 AND exam_id = $2 AND roll_number = $3 ORDER BY created_at DESC, id DESC LIMIT 1`,
  centres: "SELECT name, code, city FROM institute_branches WHERE institute_id = $1 AND status = 'active' ORDER BY name LIMIT 200",
  exam: 'SELECT id, exam_code, lifecycle_status FROM institute_exams WHERE id = $1 AND institute_id = $2',
  lock: "SELECT pg_advisory_xact_lock(hashtext('attendance:' || $1 || ':' || $2 || ':' || $3))",
  insert: `INSERT INTO institute_attendance_logs (id, institute_id, exam_id, roll_number, candidate_name, center_name, session_name, status, source, reason, actor_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'manual', $9, $2) RETURNING *`,
  export: `SELECT c.roll_number, c.candidate_name, e.exam_code, c.center_name, c.session_name, c.status, c.reason, c.created_at
       FROM (${CURRENT_MARKS}) c LEFT JOIN institute_exams e ON e.id = c.exam_id AND e.institute_id = c.institute_id ORDER BY e.exam_code NULLS LAST, c.roll_number LIMIT 20000`,
});
export const attendanceMarkSchema = z.object({
  examId: z.string().uuid(),
  rollNumber: z.string().trim().min(2).max(60).regex(/^[A-Za-z0-9/._-]+$/, 'Roll number: letters, digits, / . _ or - only.').transform((value) => value.toUpperCase()),
  candidateName: z.string().trim().min(2).max(120),
  centerName: z.string().trim().min(2).max(150),
  sessionName: z.enum(ATTENDANCE_SESSIONS),
  status: z.enum(ATTENDANCE_STATUSES),
  // Only manual marks can come from an Institute: no QR scanner or import pipeline exists (2026-11-28).
  source: z.literal('manual').default('manual'),
  reason: z.string().trim().max(500).default(''),
}).strict();

export const BULK_QUESTION_MOVES = Object.freeze({
  submit: { to: 'in_review', from: ['draft'] },
  withdraw: { to: 'draft', from: ['in_review'] },
  archive: { to: 'archived', from: ['draft', 'approved', 'rejected'] },
} as const);

class ReviewConflict extends Error {}

// --- Tender to Question Paper -----------------------------------------------------------------------------

export const TENDER_LANGUAGES = ['English', 'Hindi', 'Assamese', 'Bengali', 'Gujarati', 'Kannada', 'Malayalam', 'Marathi', 'Odia', 'Punjabi', 'Tamil', 'Telugu', 'Urdu'] as const;
export const TENDER_STATUSES = ['draft', 'open', 'closed', 'cancelled'] as const;
/** Draft → open (collecting questions) → closed; any of them → cancelled (with a reason). Nothing reopens. */
export const TENDER_TRANSITIONS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  draft: ['open', 'cancelled'], open: ['closed', 'cancelled'], closed: ['cancelled'], cancelled: [],
});

const tenderShape = {
  subject: z.string().trim().min(2).max(80),
  questionType: z.enum(['mcq', 'multi_select', 'true_false', 'descriptive']),
  requiredCount: z.number().int().min(1).max(1000),
  easyCount: z.number().int().min(0).max(1000),
  mediumCount: z.number().int().min(0).max(1000),
  hardCount: z.number().int().min(0).max(1000),
  marksPerQuestion: z.number().positive().max(100).multipleOf(0.25),
  negativeMarks: z.number().min(0).max(100).multipleOf(0.25),
  deadline: z.string().datetime({ offset: true }),
  topics: z.string().trim().max(2000).default(''),
  instructions: z.string().trim().max(4000).default(''),
  languages: z.array(z.enum(TENDER_LANGUAGES)).min(1).max(10),
  setterRequirements: z.string().trim().max(1000).default(''),
};
export const createTenderSchema = z.object({ examId: z.string().uuid(), ...tenderShape }).strict();
export const updateTenderSchema = z.object({ ...tenderShape, expectedUpdatedAt: z.string().datetime({ offset: true }) }).strict();

/** Specification rules shared by create and edit; returns the first problem, or null. */
export function tenderProblem(d: z.infer<typeof updateTenderSchema> | z.infer<typeof createTenderSchema>, now = Date.now()): string | null {
  if (d.easyCount + d.mediumCount + d.hardCount !== d.requiredCount) return 'The easy, medium and hard counts must add up to the number of questions required.';
  if (d.negativeMarks > d.marksPerQuestion) return 'Negative marks cannot be more than the marks per question.';
  if (new Set(d.languages).size !== d.languages.length) return 'Each language can be listed once.';
  if (Date.parse(d.deadline) <= now) return 'The submission deadline must be in the future.';
  return null;
}

export const tenderQuestionSchema = z.object({
  questionText: z.string().trim().min(3).max(4000),
  options: z.record(z.string().trim().min(1).max(10), z.string().trim().min(1).max(1000)).default({}),
  correctAnswer: z.string().trim().max(500).default(''),
  explanation: z.string().trim().max(2000).default(''),
  topic: z.string().trim().max(120).default(''),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  language: z.enum(TENDER_LANGUAGES),
}).strict();

export const paperRulesSchema = z.object({
  title: z.string().trim().min(3).max(160),
  durationMinutes: z.number().int().min(10).max(600),
  instructions: z.string().trim().max(4000).default(''),
  seed: z.string().regex(/^[A-Za-z0-9-]{1,40}$/).optional(),
  sections: z.array(z.object({
    name: z.string().trim().min(1).max(80),
    count: z.number().int().min(1).max(500),
    difficulty: z.enum(['any', 'easy', 'medium', 'hard']).default('any'),
    topic: z.string().trim().max(120).default(''),
  }).strict()).min(1).max(10),
  expectedTotalMarks: z.number().positive().max(100_000),
}).strict();

/** A reproducible order of question ids for a seed: ids are sorted first, so the database order never matters. */
export function seededOrder(ids: readonly string[], seed: string): string[] {
  const digest = createHash('sha256').update(seed).digest();
  let state = digest.readUInt32BE(0) || 1;
  const next = () => { // mulberry32
    state = (state + 0x6D2B79F5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const order = [...ids].sort();
  for (let index = order.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(next() * (index + 1));
    [order[index], order[swap]] = [order[swap], order[index]];
  }
  return order;
}

export interface PoolQuestion { id: string; difficulty: string; topic: string }
/** Picks each section's questions from the approved pool, never the same question twice. */
export function selectPaperQuestions(pool: readonly PoolQuestion[], sections: ReadonlyArray<{ name: string; count: number; difficulty: string; topic: string }>, seed: string):
  { ok: true; picks: Array<{ section: string; id: string }> } | { ok: false; error: string } {
  const byId = new Map(pool.map((question) => [question.id, question]));
  const order = seededOrder(pool.map((question) => question.id), seed);
  const used = new Set<string>();
  const picks: Array<{ section: string; id: string }> = [];
  for (const section of sections) {
    const topic = section.topic.toLowerCase();
    const eligible = order.filter((id) => {
      const question = byId.get(id)!;
      return !used.has(id) && (section.difficulty === 'any' || question.difficulty === section.difficulty) && (!topic || question.topic.toLowerCase() === topic);
    });
    if (eligible.length < section.count) {
      return { ok: false, error: `Section "${section.name}" needs ${section.count} approved question${section.count === 1 ? '' : 's'}${section.difficulty === 'any' ? '' : ` of ${section.difficulty} difficulty`}${topic ? ` on ${section.topic}` : ''}; only ${eligible.length} are available.` };
    }
    for (const id of eligible.slice(0, section.count)) {
      used.add(id);
      picks.push({ section: section.name, id });
    }
  }
  return { ok: true, picks };
}

export const TENDER_SQL = Object.freeze({
  // $1 institute, $2 exam ('all' or id), $3 status ('all' or a status), $4 search pattern.
  list: `SELECT t.id, t.tender_code, t.exam_id, e.exam_code, e.title AS exam_title, t.subject, t.question_type, t.required_count,
         t.marks_per_question::text AS marks_per_question, t.deadline, t.status, t.created_at, t.updated_at,
         (SELECT count(*) FROM institute_questions q WHERE q.tender_id = t.id AND q.institute_id = t.institute_id)::int AS submitted,
         (SELECT count(*) FROM institute_questions q WHERE q.tender_id = t.id AND q.institute_id = t.institute_id AND q.moderation_status = 'approved')::int AS approved,
         (SELECT count(*) FROM institute_questions q WHERE q.tender_id = t.id AND q.institute_id = t.institute_id AND q.moderation_status = 'in_review')::int AS in_review,
         (SELECT count(*) FROM institute_paper_versions p WHERE p.tender_id = t.id AND p.institute_id = t.institute_id)::int AS paper_versions,
         EXISTS (SELECT 1 FROM institute_paper_versions p WHERE p.tender_id = t.id AND p.institute_id = t.institute_id AND p.status = 'final') AS finalized
       FROM institute_tenders t JOIN institute_exams e ON e.id = t.exam_id AND e.institute_id = t.institute_id
       WHERE t.institute_id = $1 AND ($2 = 'all' OR t.exam_id = $2) AND ($3 = 'all' OR t.status = $3)
         AND ($4::text IS NULL OR t.tender_code ILIKE $4 OR t.subject ILIKE $4)
       ORDER BY t.created_at DESC, t.id`,
  listTotal: `SELECT count(*)::int AS total FROM institute_tenders t
       WHERE t.institute_id = $1 AND ($2 = 'all' OR t.exam_id = $2) AND ($3 = 'all' OR t.status = $3)
         AND ($4::text IS NULL OR t.tender_code ILIKE $4 OR t.subject ILIKE $4)`,
  counts: `SELECT count(*)::int AS total,
         count(*) FILTER (WHERE status = 'draft')::int AS draft, count(*) FILTER (WHERE status = 'open')::int AS open,
         count(*) FILTER (WHERE status = 'closed')::int AS closed, count(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
         count(*) FILTER (WHERE EXISTS (SELECT 1 FROM institute_paper_versions p WHERE p.tender_id = t.id AND p.institute_id = t.institute_id)) ::int AS with_paper,
         count(*) FILTER (WHERE EXISTS (SELECT 1 FROM institute_paper_versions p WHERE p.tender_id = t.id AND p.institute_id = t.institute_id AND p.status = 'final'))::int AS finalized,
         (SELECT count(*) FROM institute_questions q WHERE q.institute_id = $1 AND q.tender_id IS NOT NULL)::int AS questions
       FROM institute_tenders t WHERE t.institute_id = $1 AND ($2 = 'all' OR t.exam_id = $2)`,
  one: `SELECT t.*, t.marks_per_question::text AS marks_per_question, t.negative_marks::text AS negative_marks,
         to_char(t.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS updated_at,
         e.exam_code, e.title AS exam_title, e.lifecycle_status AS exam_status, e.duration_minutes AS exam_duration
       FROM institute_tenders t JOIN institute_exams e ON e.id = t.exam_id AND e.institute_id = t.institute_id
       WHERE t.id = $1 AND t.institute_id = $2`,
  events: 'SELECT id, action, from_status, to_status, detail, created_at FROM institute_tender_events WHERE institute_id = $1 AND tender_id = $2 ORDER BY created_at DESC, id LIMIT 100',
  event: 'INSERT INTO institute_tender_events (id, institute_id, tender_id, action, from_status, to_status, detail) VALUES ($1, $2, $3, $4, $5, $6, $7)',
  questionCounts: `SELECT count(*)::int AS submitted,
         count(*) FILTER (WHERE moderation_status = 'in_review')::int AS in_review,
         count(*) FILTER (WHERE moderation_status = 'approved')::int AS approved,
         count(*) FILTER (WHERE moderation_status = 'rejected')::int AS rejected,
         count(*) FILTER (WHERE moderation_status = 'approved' AND difficulty = 'easy')::int AS approved_easy,
         count(*) FILTER (WHERE moderation_status = 'approved' AND difficulty = 'medium')::int AS approved_medium,
         count(*) FILTER (WHERE moderation_status = 'approved' AND difficulty = 'hard')::int AS approved_hard
       FROM institute_questions WHERE institute_id = $1 AND tender_id = $2`,
  papers: `SELECT id, version, title, question_count, total_marks::text AS total_marks, duration_minutes, status, finalized_at, created_at, rules_json
       FROM institute_paper_versions WHERE institute_id = $1 AND tender_id = $2 ORDER BY version DESC`,
  // $3 status filter ('all' or a moderation status).
  questions: `SELECT id, subject, topic, difficulty, question_type, question_text, options_json, correct_answer, explanation, marks::text AS marks,
         negative_marks::text AS negative_marks, language, moderation_status, moderation_reason, created_at, updated_at
       FROM institute_questions WHERE institute_id = $1 AND tender_id = $2 AND ($3 = 'all' OR moderation_status = $3)
       ORDER BY created_at DESC, id`,
  questionsTotal: `SELECT count(*)::int AS total FROM institute_questions WHERE institute_id = $1 AND tender_id = $2 AND ($3 = 'all' OR moderation_status = $3)`,
  insertTender: `INSERT INTO institute_tenders (id, institute_id, exam_id, tender_code, subject, question_type, required_count, easy_count, medium_count, hard_count,
         marks_per_question, negative_marks, deadline, topics, instructions, languages, setter_requirements, created_by)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16::text[],$17,$2) RETURNING id, tender_code, status`,
  updateTender: `UPDATE institute_tenders SET subject = $4, question_type = $5, required_count = $6, easy_count = $7, medium_count = $8, hard_count = $9,
         marks_per_question = $10, negative_marks = $11, deadline = $12, topics = $13, instructions = $14, languages = $15::text[], setter_requirements = $16, updated_at = now()
       WHERE id = $1 AND institute_id = $2 AND status = 'draft' AND date_trunc('milliseconds', updated_at) = date_trunc('milliseconds', $3::timestamptz)
       RETURNING id`,
  transition: `UPDATE institute_tenders SET status = $4, status_reason = CASE WHEN $5 <> '' THEN $5 ELSE status_reason END, updated_at = now()
       WHERE id = $1 AND institute_id = $2 AND status = $3 RETURNING id`,
  insertQuestion: `INSERT INTO institute_questions (id, institute_id, subject, topic, difficulty, question_type, question_text, options_json, correct_answer, explanation,
         marks, negative_marks, moderation_status, authored_by, tender_id, language)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12,'in_review',$2,$13,$14) RETURNING id`,
  approvedPool: `SELECT id, difficulty, topic, question_type, question_text, options_json, correct_answer, explanation, marks::text AS marks,
         negative_marks::text AS negative_marks, language, version
       FROM institute_questions WHERE institute_id = $1 AND tender_id = $2 AND moderation_status = 'approved'`,
  nextVersion: 'SELECT COALESCE(MAX(version), 0)::int + 1 AS next, bool_or(status = \'final\') AS has_final FROM institute_paper_versions WHERE institute_id = $1 AND tender_id = $2',
  insertPaper: `INSERT INTO institute_paper_versions (id, institute_id, tender_id, version, title, rules_json, questions_json, answer_key_json, question_count, total_marks, duration_minutes, created_by)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8::jsonb,$9,$10,$11,$2) RETURNING id, version, status`,
  paper: `SELECT id, version, title, rules_json, questions_json, question_count, total_marks::text AS total_marks, duration_minutes, status, finalized_at, created_at
       FROM institute_paper_versions WHERE id = $1 AND institute_id = $2 AND tender_id = $3`,
  answerKey: 'SELECT version, answer_key_json FROM institute_paper_versions WHERE id = $1 AND institute_id = $2 AND tender_id = $3',
  finalize: `UPDATE institute_paper_versions SET status = 'final', finalized_at = now()
       WHERE id = $1 AND institute_id = $2 AND tender_id = $3 AND status = 'draft' RETURNING id, version`,
});

/** Snapshot of a question for a paper version (no answer) and its answer-key entry, kept apart. */
export function snapshotQuestion(row: Record<string, unknown>, number: number, section: string) {
  return {
    question: {
      number, section, questionId: String(row.id), sourceVersion: Number(row.version), type: String(row.question_type), difficulty: String(row.difficulty),
      topic: String(row.topic ?? ''), language: String(row.language ?? ''), text: String(row.question_text), options: row.options_json ?? {},
      marks: Number(row.marks), negativeMarks: Number(row.negative_marks),
    },
    answer: { number, questionId: String(row.id), correctAnswer: String(row.correct_answer ?? ''), explanation: String(row.explanation ?? '') },
  };
}

// --- Admit Cards (per-examination view) --------------------------------------------------------------------

export const ADMIT_CARD_TABS = ['all', 'eligible', 'unverified', 'draft', 'held', 'released', 'revoked', 'rejected'] as const;
export const admitCardSearchSchema = z.object({
  examId: z.string().uuid(),
  tab: z.enum(ADMIT_CARD_TABS).default('all'),
  search: z.string().trim().max(100).default(''),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  pageSize: z.coerce.number().int().refine((value) => [10, 25, 50].includes(value), 'Page size must be 10, 25 or 50.').default(10),
}).strict();

// The card joined to an application belongs to the same Institute and examination. $3 tab, $4 text pattern.
const ADMIT_CARD_FROM = `FROM institute_candidate_applications a
       LEFT JOIN institute_hall_tickets h ON h.application_id = a.id AND h.institute_id = a.institute_id AND h.exam_id = a.exam_id
       WHERE a.institute_id = $1 AND a.exam_id = $2
         AND CASE $3
           WHEN 'eligible' THEN a.review_status = 'verified' AND h.id IS NULL
           WHEN 'unverified' THEN a.review_status IN ('pending', 'correction_requested', 'flagged') AND h.id IS NULL
           WHEN 'rejected' THEN a.review_status = 'rejected' AND h.id IS NULL
           WHEN 'draft' THEN h.release_status = 'generated' AND a.review_status = 'verified'
           WHEN 'held' THEN h.release_status = 'generated' AND a.review_status <> 'verified'
           WHEN 'released' THEN h.release_status = 'released'
           WHEN 'revoked' THEN h.release_status = 'revoked'
           ELSE true END
         AND ($4::text IS NULL OR a.candidate_name ILIKE $4 OR a.application_number ILIKE $4 OR h.roll_number ILIKE $4)`;

export const ADMIT_CARD_SQL = Object.freeze({
  exam: `SELECT e.id, e.exam_code, e.title, to_char(e.exam_date, 'YYYY-MM-DD') AS exam_date, e.exam_time, e.duration_minutes, e.lifecycle_status,
         e.instructions, e.exam_config_json -> 'basics' ->> 'conductingUnit' AS conducting_unit, u.display_name AS institute_name
       FROM institute_exams e JOIN users u ON u.id = e.institute_id
       WHERE e.id = $1 AND e.institute_id = $2`,
  page: `SELECT a.id AS application_id, a.application_number, a.candidate_name, a.review_status, a.payment_status, a.created_at AS applied_at,
         h.id AS card_id, h.roll_number, h.center_code, h.center_name, h.seat_number, to_char(h.exam_date, 'YYYY-MM-DD') AS card_exam_date,
         h.exam_time AS card_exam_time, h.release_status, h.generated_at, h.released_at
       ${ADMIT_CARD_FROM}
       ORDER BY a.created_at DESC, a.id`,
  total: `SELECT count(*)::int AS total ${ADMIT_CARD_FROM}`,
  counts: `SELECT count(*)::int AS applications,
         count(*) FILTER (WHERE a.review_status = 'verified')::int AS verified,
         count(*) FILTER (WHERE a.review_status = 'verified' AND h.id IS NULL)::int AS eligible,
         count(*) FILTER (WHERE a.review_status IN ('pending', 'correction_requested', 'flagged') AND h.id IS NULL)::int AS unverified,
         count(*) FILTER (WHERE a.review_status = 'rejected' AND h.id IS NULL)::int AS rejected,
         count(h.id) FILTER (WHERE h.release_status = 'generated' AND a.review_status = 'verified')::int AS drafts,
         count(h.id) FILTER (WHERE h.release_status = 'generated' AND a.review_status <> 'verified')::int AS held,
         count(h.id) FILTER (WHERE h.release_status = 'released')::int AS released,
         count(h.id) FILTER (WHERE h.release_status = 'revoked')::int AS revoked
       FROM institute_candidate_applications a
       LEFT JOIN institute_hall_tickets h ON h.application_id = a.id AND h.institute_id = a.institute_id AND h.exam_id = a.exam_id
       WHERE a.institute_id = $1 AND a.exam_id = $2`,
  // The most recent card template for this examination (header and instructions), if the Institute made one.
  template: `SELECT header_title, instructions, show_photo FROM institute_admit_card_templates
       WHERE institute_id = $1 AND exam_id = $2 ORDER BY updated_at DESC LIMIT 1`,
});

// --- Payments & Fees (read-only finance views) ------------------------------------------------------------

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;
export const financeRangeSchema = z.object({
  from: z.string().regex(ISO_DAY).refine((value) => !Number.isNaN(Date.parse(value)), 'Enter a valid start date.').optional(),
  to: z.string().regex(ISO_DAY).refine((value) => !Number.isNaN(Date.parse(value)), 'Enter a valid end date.').optional(),
}).strict();

/** India-time date (YYYY-MM-DD) for a moment. */
function istDay(time: number): string {
  return new Date(time + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

/** The requested period (India dates, inclusive); by default the last 30 days. At most 366 days. */
export function financeRange(query: { from?: string; to?: string }, now = Date.now()): { from: string; to: string } | { error: string } {
  const to = query.to ?? istDay(now);
  const from = query.from ?? istDay(Date.parse(`${to}T00:00:00Z`) - 29 * 86_400_000);
  if (from > to) return { error: 'The start date must be on or before the end date.' };
  if ((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 > 365) return { error: 'Choose a period of at most one year.' };
  return { from, to };
}

// $1 institute; $2, $3 India dates (inclusive) or NULL for no limit.
const IN_RANGE = `($2::date IS NULL OR created_at >= ($2::date::timestamp AT TIME ZONE 'Asia/Kolkata'))
         AND ($3::date IS NULL OR created_at < (($3::date + 1)::timestamp AT TIME ZONE 'Asia/Kolkata'))`;

export const FINANCE_SQL = Object.freeze({
  // All-time wallet position. Balance = credits − debits (debits exist only for paid withdrawals); reserved =
  // requests still pending or approved but not yet paid (the same rule the withdrawal request route applies).
  wallet: `SELECT
         COALESCE((SELECT SUM(CASE WHEN entry_type = 'credit' THEN amount_paise ELSE -amount_paise END) FROM institute_wallet_entries WHERE institute_id = $1), 0)::text AS balance_paise,
         COALESCE((SELECT SUM(amount_paise) FROM institute_withdrawals WHERE institute_id = $1 AND status IN ('pending', 'approved')), 0)::text AS reserved_paise,
         COALESCE((SELECT SUM(amount_paise) FROM institute_withdrawals WHERE institute_id = $1 AND status = 'pending'), 0)::text AS requested_paise,
         COALESCE((SELECT SUM(amount_paise) FROM institute_withdrawals WHERE institute_id = $1 AND status = 'approved'), 0)::text AS approved_unpaid_paise,
         COALESCE((SELECT SUM(amount_paise) FROM institute_wallet_entries WHERE institute_id = $1 AND entry_type = 'credit'), 0)::text AS total_credits_paise,
         COALESCE((SELECT SUM(amount_paise) FROM institute_wallet_entries WHERE institute_id = $1 AND entry_type = 'debit'), 0)::text AS total_withdrawn_paise`,
  period: `SELECT
         COALESCE(SUM(amount_paise) FILTER (WHERE entry_type = 'credit'), 0)::text AS credits_paise,
         COALESCE(SUM(amount_paise) FILTER (WHERE entry_type = 'debit'), 0)::text AS withdrawn_paise,
         count(*) FILTER (WHERE entry_type = 'credit')::int AS credit_count,
         count(*) FILTER (WHERE entry_type = 'debit')::int AS debit_count
       FROM institute_wallet_entries WHERE institute_id = $1 AND ${IN_RANGE}`,
  // One row per India day in the period, zero when nothing was credited.
  trend: `SELECT to_char(d.day, 'YYYY-MM-DD') AS day,
         COALESCE(SUM(e.amount_paise) FILTER (WHERE e.entry_type = 'credit'), 0)::text AS credits_paise,
         COALESCE(SUM(e.amount_paise) FILTER (WHERE e.entry_type = 'debit'), 0)::text AS withdrawn_paise
       FROM generate_series($2::date, $3::date, interval '1 day') AS d(day)
       LEFT JOIN institute_wallet_entries e ON e.institute_id = $1 AND (e.created_at AT TIME ZONE 'Asia/Kolkata')::date = d.day::date
       GROUP BY d.day ORDER BY d.day`,
  // Fee transactions: nothing records them yet (no gateway, F-6). Read so the screen shows the real (empty) state.
  feeTransactions: `SELECT count(*)::int AS total,
         COALESCE(SUM(amount_paise) FILTER (WHERE status = 'successful'), 0)::text AS successful_paise,
         count(*) FILTER (WHERE status = 'successful')::int AS successful,
         count(*) FILTER (WHERE status IN ('initiated', 'pending'))::int AS pending,
         count(*) FILTER (WHERE status = 'failed')::int AS failed,
         count(*) FILTER (WHERE status = 'refunded')::int AS refunded
       FROM institute_fee_transactions WHERE institute_id = $1`,
  // Fee status the Institute recorded on applications (unpaid or waived; "paid" is never set by an Institute).
  applicationFees: `SELECT count(*)::int AS total,
         count(*) FILTER (WHERE payment_status = 'unpaid')::int AS unpaid,
         count(*) FILTER (WHERE payment_status = 'waived')::int AS waived,
         count(*) FILTER (WHERE payment_status = 'paid')::int AS paid
       FROM institute_candidate_applications WHERE institute_id = $1`,
  // Each examination's fee structure (from its configuration) and its applications by fee status.
  examFees: `SELECT e.id, e.exam_code, e.title, e.academic_year, e.lifecycle_status, e.fee_paise::text AS fee_paise,
         e.exam_config_json -> 'fees' AS fees, e.exam_config_json -> 'dates' -> 'lateDeadline' AS late_deadline,
         count(a.id)::int AS applications,
         count(a.id) FILTER (WHERE a.payment_status = 'unpaid')::int AS unpaid,
         count(a.id) FILTER (WHERE a.payment_status = 'waived')::int AS waived,
         count(a.id) FILTER (WHERE a.payment_status = 'paid')::int AS paid
       FROM institute_exams e
       LEFT JOIN institute_candidate_applications a ON a.exam_id = e.id AND a.institute_id = e.institute_id
       WHERE e.institute_id = $1
       GROUP BY e.id ORDER BY e.created_at DESC LIMIT 200`,
  // $4: 'all' | 'credit' | 'debit'. The payment and transfer references are the Institute's own records.
  ledger: `SELECT id, entry_type, amount_paise::text AS amount_paise, description, payment_reference, transfer_reference, withdrawal_id, created_at
       FROM institute_wallet_entries
       WHERE institute_id = $1 AND ${IN_RANGE} AND ($4 = 'all' OR entry_type = $4)
       ORDER BY created_at DESC, id`,
  ledgerTotal: `SELECT count(*)::int AS total FROM institute_wallet_entries
       WHERE institute_id = $1 AND ${IN_RANGE} AND ($4 = 'all' OR entry_type = $4)`,
  // reviewed_by is not sent: which Super Admin reviewed is ELTNOY's internal record.
  withdrawals: `SELECT id, amount_paise::text AS amount_paise, status, transfer_reference, reviewed_at, created_at
       FROM institute_withdrawals
       WHERE institute_id = $1 AND ($2 = 'all' OR status = $2)
       ORDER BY created_at DESC, id`,
  withdrawalsTotal: `SELECT count(*)::int AS total FROM institute_withdrawals WHERE institute_id = $1 AND ($2 = 'all' OR status = $2)`,
  withdrawalCounts: `SELECT count(*)::int AS total,
         count(*) FILTER (WHERE status = 'pending')::int AS pending,
         count(*) FILTER (WHERE status = 'approved')::int AS approved,
         count(*) FILTER (WHERE status = 'paid')::int AS paid,
         count(*) FILTER (WHERE status = 'rejected')::int AS rejected
       FROM institute_withdrawals WHERE institute_id = $1`,
});

type InterviewRow = { id: string; status: string; scheduled_date: string; start_time: string; end_time: string; panel_name: string; panelist_names: string; candidate_name: string };
type InterviewSlot = { scheduledDate: string; startTime: string; endTime: string; panelName: string; panelistNames: string };
type InterviewConflict = { panel_name: string; panelist_names: string; candidate_name: string; start_time: string; end_time: string; shared: string[] };

/** The details a change preserves. */
function interviewSnapshot(row: InterviewRow): InterviewSlot & { status: string } {
  return { scheduledDate: row.scheduled_date, startTime: row.start_time, endTime: row.end_time, panelName: row.panel_name, panelistNames: row.panelist_names, status: row.status };
}

/** One lock per Institute and day: bookings and moves into that day cannot both pass the overlap check. */
async function lockInterviewDay(client: import('pg').PoolClient, instituteId: string, date: string): Promise<void> {
  await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`eltnoy.interviews:${instituteId}:${date}`]);
}

async function findInterviewConflict(client: import('pg').PoolClient, instituteId: string, slot: InterviewSlot, excludeId: string): Promise<InterviewConflict | null> {
  const wanted = normalisePanelists(slot.panelistNames);
  const { rows } = await client.query(INTERVIEW_SQL.conflict, [instituteId, slot.panelName, slot.scheduledDate, slot.startTime, slot.endTime, wanted, excludeId]);
  if (!rows[0]) return null;
  const row = rows[0] as Omit<InterviewConflict, 'shared'>;
  return { ...row, shared: normalisePanelists(String(row.panelist_names ?? '')).filter((name) => wanted.includes(name)) };
}

function sendPanelConflict(response: Response, conflict: InterviewConflict): void {
  const who = conflict.shared.length > 0 ? `Panelist ${conflict.shared.join(', ')}` : `Panel ${conflict.panel_name}`;
  response.status(409).json({
    error: `${who} already has an interview from ${conflict.start_time} to ${conflict.end_time} on that date.`,
    code: 'PANEL_CONFLICT',
  });
}

/** The interview, locked, if it may still be cancelled or rescheduled; otherwise the refusal. */
async function changeableInterview(client: import('pg').PoolClient, id: string, instituteId: string): Promise<{ interview: InterviewRow } | { status: 404 } | { status: 409; code: string; error: string }> {
  const { rows } = await client.query(INTERVIEW_SQL.current, [id, instituteId]);
  const interview = rows[0] as InterviewRow | undefined;
  if (!interview) return { status: 404 };
  if (interview.status === 'cancelled') return { status: 409, code: 'INTERVIEW_CANCELLED', error: 'This interview is already cancelled. Schedule a new interview instead.' };
  if (interview.status !== 'scheduled') return { status: 409, code: 'INTERVIEW_HELD', error: 'This interview has been held; it can no longer be cancelled or rescheduled.' };
  const scored = await client.query(INTERVIEW_SQL.hasScorecards, [id, instituteId]);
  if (scored.rows[0]) return { status: 409, code: 'INTERVIEW_HELD', error: 'This interview already has a scorecard, so it was held; it can no longer be cancelled or rescheduled.' };
  return { interview };
}

function sendInterviewOutcome(response: Response, outcome: { status: 404 } | { status: 409; code: string; error: string } | { status: 200; interview: unknown; change: unknown }): void {
  if (outcome.status === 404) { response.status(404).json({ error: 'Interview not found.' }); return; }
  if (outcome.status === 409) { response.status(409).json({ error: outcome.error, code: outcome.code }); return; }
  response.json({ interview: outcome.interview, change: outcome.change });
}

type Row = Record<string, unknown>;
/** An integer column for audit metadata, or nothing (the audit contract refuses anything else). */
const intOrNone = (value: unknown): number | undefined => (Number.isSafeInteger(Number(value)) && value !== null && value !== '' ? Number(value) : undefined);
type WorkspaceEvent = { action: AuditAction; resourceId: string | null; metadata?: Record<string, unknown> };

/** A-11: records a Workspace action on its own transaction client (server/audit.ts). The Institute is the organisation. */
async function auditWorkspace(client: import('pg').PoolClient, request: Request, event: WorkspaceEvent): Promise<void> {
  await recordAuditEvent(client, { action: event.action, actor: auditActor(request), organizationId: instituteIdOf(request), resourceId: event.resourceId, metadata: event.metadata ?? {} });
}

/** One write and its audit event in one transaction: the event is recorded only when the write returned a row. */
async function auditedQuery(request: Request, sql: string, values: unknown[], describe: (row: Row) => WorkspaceEvent): Promise<Row[]> {
  return withTransaction(async (client) => {
    const { rows } = await client.query(sql, values);
    if (rows[0]) await auditWorkspace(client, request, describe(rows[0] as Row));
    return rows as Row[];
  });
}

/** D-02: an Institute's attempt to approve, publish or release, recorded as denied on its own transaction. */
async function auditPublicationRefused(request: Request, target: 'exam' | 'result' | 'admit_card' | 'question' | 'record_list', requestedStatus: string, resourceId: string | null): Promise<void> {
  await recordRefusedAuditEvent(pool, {
    action: 'workspace_publication.refused', actor: auditActor(request), outcome: 'denied', reasonCode: 'publication_requires_super_admin',
    organizationId: instituteIdOf(request), resourceId, metadata: { target, requested_status: requestedStatus },
  });
}

/** Runs `work` in one transaction on its own connection; rolls back on any error. */
async function withTransaction<T>(work: (client: import('pg').PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

/** Tables an Institute may reference by id from a request body. Fixed list: never built from input. */
const OWNED_TABLES = Object.freeze({ exam: 'institute_exams', form: 'institute_app_forms', course: 'institute_training_courses' } as const);

/**
 * Tenant isolation for ids taken from a request body: true only when the row exists AND belongs to this
 * Institute. Callers answer 404 otherwise, so another Institute's ids are indistinguishable from unknown ids.
 */
export async function ownsRow(kind: keyof typeof OWNED_TABLES, id: string | null | undefined, instituteId: string): Promise<boolean> {
  if (id === null || id === undefined) return true; // optional reference not given
  const { rows } = await pool.query(`SELECT 1 FROM ${OWNED_TABLES[kind]} WHERE id = $1 AND institute_id = $2`, [id, instituteId]);
  return rows.length === 1;
}

function sendNotFound(response: Response, what: string): void {
  response.status(404).json({ error: `${what} not found.` });
}

function sendPublicationForbidden(response: Response, what: string): void {
  response.status(403).json({
    error: `Official ${what} publication is done by the ELTNOY Super Admin. Institutes prepare drafts and submit them for review.`,
    code: 'PUBLICATION_REQUIRES_SUPER_ADMIN',
  });
}

export function createInstituteWorkspaceRouter(): Router {
  const router = express.Router();
  const guards = [requireAuth, requireRoles('center')] as const;

  // -------------------------------------------------------------------------
  // Section 01: Overview – Command Centre
  // -------------------------------------------------------------------------
  router.get('/center/overview', ...guards, requireCenterPermission('dashboard:read'), asyncRoute(async (request, response) => {
    const instituteId = instituteIdOf(request);
    const period = z.enum(['30d', '90d', '6m', '12m', 'all']).catch('6m').parse(request.query.period);
    const academicYear = typeof request.query.academicYear === 'string' && request.query.academicYear.trim()
      ? request.query.academicYear.trim()
      : null;

    const intervalSql = period === '30d' ? "interval '30 days'"
      : period === '90d' ? "interval '90 days'"
      : period === '6m' ? "interval '6 months'"
      : period === '12m' ? "interval '12 months'"
      : null;

    try {
      const [examsRes, appsRes, feesRes, recentExamsRes, activityRes, trendRes] = await Promise.all([
        pool.query(
          `SELECT
             count(*) FILTER (WHERE lifecycle_status IN ('published', 'registration_open'))::int AS active_exams,
             count(*) FILTER (WHERE exam_date >= CURRENT_DATE AND exam_date <= CURRENT_DATE + interval '30 days' AND lifecycle_status NOT IN ('cancelled', 'archived'))::int AS upcoming_exams,
             count(*)::int AS total_exams
           FROM institute_exams
           WHERE institute_id = $1
             AND ($2::text IS NULL OR academic_year = $2)`,
          [instituteId, academicYear],
        ),
        pool.query(
          `SELECT
             count(*)::int AS total,
             count(*) FILTER (WHERE review_status = 'verified')::int AS verified,
             count(*) FILTER (WHERE review_status IN ('pending', 'correction_requested'))::int AS pending,
             count(*) FILTER (WHERE review_status IN ('rejected', 'flagged'))::int AS rejected
           FROM institute_candidate_applications
           WHERE institute_id = $1
             ${intervalSql ? `AND created_at >= now() - ${intervalSql}` : ''}`,
          [instituteId],
        ),
        pool.query(
          `SELECT COALESCE(SUM(amount_paise) FILTER (WHERE status = 'successful'), 0)::text AS collected_paise
           FROM institute_fee_transactions
           WHERE institute_id = $1
             ${intervalSql ? `AND created_at >= now() - ${intervalSql}` : ''}`,
          [instituteId],
        ),
        pool.query(
          `SELECT e.id, e.exam_code, e.title, e.exam_date, e.lifecycle_status, e.mode,
                  count(a.id)::int AS application_count
           FROM institute_exams e
           LEFT JOIN institute_candidate_applications a ON a.exam_id = e.id AND a.institute_id = e.institute_id
           WHERE e.institute_id = $1
             AND ($2::text IS NULL OR e.academic_year = $2)
           GROUP BY e.id
           ORDER BY e.exam_date DESC, e.created_at DESC
           LIMIT 6`,
          [instituteId, academicYear],
        ),
        pool.query(
          `(SELECT 'exam' AS kind, title AS title, lifecycle_status AS detail, updated_at AS occurred_at
            FROM institute_exams WHERE institute_id = $1 ORDER BY updated_at DESC LIMIT 4)
           UNION ALL
           (SELECT 'application' AS kind, candidate_name AS title, review_status AS detail, updated_at AS occurred_at
            FROM institute_candidate_applications WHERE institute_id = $1 ORDER BY updated_at DESC LIMIT 4)
           ORDER BY occurred_at DESC LIMIT 6`,
          [instituteId],
        ),
        pool.query(
          `SELECT to_char(date_trunc('month', created_at AT TIME ZONE 'Asia/Kolkata'), 'YYYY-MM') AS month,
                  count(*)::int AS count
           FROM institute_candidate_applications
           WHERE institute_id = $1
             AND created_at >= (date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') - interval '5 months') AT TIME ZONE 'Asia/Kolkata'
           GROUP BY 1 ORDER BY 1`,
          [instituteId],
        ),
      ]);

      response.json({
        period,
        academicYear: academicYear ?? 'all',
        lastUpdatedAt: new Date().toISOString(),
        kpis: {
          activeExams: examsRes.rows[0]?.active_exams ?? 0,
          upcomingExams: examsRes.rows[0]?.upcoming_exams ?? 0,
          totalExams: examsRes.rows[0]?.total_exams ?? 0,
          applicationsTotal: appsRes.rows[0]?.total ?? 0,
          feesCollectedPaise: feesRes.rows[0]?.collected_paise ?? '0',
        },
        applicationStatus: {
          verified: appsRes.rows[0]?.verified ?? 0,
          pending: appsRes.rows[0]?.pending ?? 0,
          rejected: appsRes.rows[0]?.rejected ?? 0,
        },
        applicationsTrend: trendRes.rows,
        recentExams: recentExamsRes.rows,
        activityFeed: activityRes.rows,
      });
    } catch (error) {
      if (isUndefinedTableError(error)) {
        response.status(503).json({ error: 'Institute workspace tables are not migrated yet. Run npm run db:migrate.' });
        return;
      }
      throw error;
    }
  }));

  // -------------------------------------------------------------------------
  // Section 02: My Institute – Profile, Branches & Compliance
  // -------------------------------------------------------------------------
  router.get('/center/branches', ...guards, requireCenterPermission('settings:read'), asyncRoute(async (request, response) => {
    const instituteId = instituteIdOf(request);
    const [branchesRes, profileRes, docsRes, staffRes, verifRes] = await Promise.all([
      pool.query('SELECT * FROM institute_branches WHERE institute_id = $1 ORDER BY created_at DESC LIMIT 200', [instituteId]),
      pool.query('SELECT display_name, login_id, contact_email, registration_number, registered_address, website, account_status FROM users WHERE id = $1', [instituteId]),
      pool.query('SELECT count(*)::int AS doc_count FROM institution_documents WHERE institution_id = $1', [instituteId]).catch(() => ({ rows: [{ doc_count: 0 }] })),
      pool.query("SELECT count(*)::int AS staff_count FROM org_staff_members WHERE organization_id = $1 AND status <> 'removed'", [instituteId]).catch(() => ({ rows: [{ staff_count: 0 }] })),
      pool.query('SELECT institutional_status, mobile_verified_at, email_verified_at FROM institute_verifications WHERE institution_id = $1', [instituteId]).catch(() => ({ rows: [] })),
    ]);

    const profile = profileRes.rows[0] ?? {};
    const missingItems: string[] = [];
    if (!profile.display_name) missingItems.push('Institute name');
    if (!profile.contact_email) missingItems.push('Official email');
    if (!profile.registration_number) missingItems.push('Registration number');
    if (!profile.registered_address) missingItems.push('Registered address');
    if (!profile.website) missingItems.push('Official website');
    if ((branchesRes.rows.length ?? 0) === 0) missingItems.push('At least one branch/campus');
    if ((docsRes.rows[0]?.doc_count ?? 0) === 0) missingItems.push('Compliance document record');

    const totalChecks = 7;
    const completionPct = Math.round(((totalChecks - missingItems.length) / totalChecks) * 100);

    response.json({
      branches: branchesRes.rows,
      completionPct,
      missingItems,
      authorizedStaffCount: staffRes.rows[0]?.staff_count ?? 0,
      verification: verifRes.rows[0] ?? null,
    });
  }));

  router.post('/center/branches', ...guards, requireCenterPermission('settings:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({
      name: z.string().trim().min(2).max(150),
      code: z.string().trim().min(2).max(40).regex(/^[A-Za-z0-9_-]+$/),
      city: z.string().trim().min(2).max(100),
      state: z.string().trim().max(100).default(''),
      coordinatorName: z.string().trim().min(2).max(120),
      coordinatorEmail: z.string().trim().email().max(254).or(z.literal('')).default(''),
    }).safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const instituteId = instituteIdOf(request);
    try {
      const rows = await auditedQuery(request,
        `INSERT INTO institute_branches (id, institute_id, name, code, city, state, coordinator_name, coordinator_email, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active')
         RETURNING *`,
        [randomUUID(), instituteId, parsed.data.name, parsed.data.code.toUpperCase(), parsed.data.city, parsed.data.state, parsed.data.coordinatorName, parsed.data.coordinatorEmail],
        (row) => ({ action: 'workspace_branch.created', resourceId: String(row.id), metadata: { branch_code: String(row.code) } }),
      );
      response.status(201).json({ branch: rows[0] });
    } catch (error) {
      if (isUniqueViolation(error)) {
        response.status(409).json({ error: 'A branch with that code already exists in your institute.' });
        return;
      }
      throw error;
    }
  }));

  router.patch('/center/branches/:id', ...guards, requireCenterPermission('settings:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({
      status: z.enum(['active', 'pending', 'inactive']).optional(),
      coordinatorName: z.string().trim().min(2).max(120).optional(),
      coordinatorEmail: z.string().trim().email().max(254).or(z.literal('')).optional(),
    }).safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const instituteId = instituteIdOf(request);
    const rows = await auditedQuery(request,
      `UPDATE institute_branches
       SET status = COALESCE($3, status),
           coordinator_name = COALESCE($4, coordinator_name),
           coordinator_email = COALESCE($5, coordinator_email),
           updated_at = now()
       WHERE id = $1 AND institute_id = $2
       RETURNING *`,
      [request.params.id, instituteId, parsed.data.status ?? null, parsed.data.coordinatorName ?? null, parsed.data.coordinatorEmail ?? null],
      (row) => ({ action: 'workspace_branch.updated', resourceId: String(row.id), metadata: { branch_code: String(row.code), changed_fields: Object.keys(parsed.data).filter((key) => parsed.data[key as keyof typeof parsed.data] !== undefined), new_status: parsed.data.status } }),
    );
    if (!rows[0]) {
      response.status(404).json({ error: 'Branch not found.' });
      return;
    }
    response.json({ branch: rows[0] });
  }));

  // -------------------------------------------------------------------------
  // Section 03 & 04: Create Examination & Exam Management
  // -------------------------------------------------------------------------
  router.get('/center/exams', ...guards, requireCenterPermission('exams:read'), asyncRoute(async (request, response) => {
    const instituteId = instituteIdOf(request);
    const status = typeof request.query.status === 'string' && request.query.status !== 'all' ? request.query.status : null;
    const mode = typeof request.query.mode === 'string' && request.query.mode !== 'all' ? request.query.mode : null;
    const category = typeof request.query.category === 'string' && request.query.category !== 'all' ? request.query.category : null;
    const search = typeof request.query.search === 'string' && request.query.search.trim() ? `%${request.query.search.trim()}%` : null;

    const [listRes, countsRes, websiteRes] = await Promise.all([
      pool.query(
        `SELECT e.*,
                COALESCE((e.exam_config_json ->> 'showOnPersonalWebsite')::boolean, true) AS show_on_personal_website,
                count(a.id)::int AS application_count
         FROM institute_exams e
         LEFT JOIN institute_candidate_applications a ON a.exam_id = e.id AND a.institute_id = e.institute_id
         WHERE e.institute_id = $1
           AND ($2::text IS NULL OR e.lifecycle_status = $2)
           AND ($3::text IS NULL OR e.mode = $3)
           AND ($4::text IS NULL OR e.category = $4)
           AND ($5::text IS NULL OR e.title ILIKE $5 OR e.exam_code ILIKE $5)
         GROUP BY e.id
         ORDER BY e.created_at DESC
         LIMIT 200`,
        [instituteId, status, mode, category, search],
      ),
      pool.query(
        `SELECT
           count(*)::int AS total,
           count(*) FILTER (WHERE lifecycle_status = 'registration_open')::int AS registration_open,
           count(*) FILTER (WHERE lifecycle_status IN ('approved', 'published'))::int AS scheduled_live,
           count(*) FILTER (WHERE lifecycle_status IN ('closed', 'cancelled', 'archived'))::int AS closed_archived
         FROM institute_exams WHERE institute_id = $1`,
        [instituteId],
      ),
      pool.query(
        `SELECT slug, requested_slug, status, publish_status FROM institute_websites WHERE institute_id = $1`,
        [instituteId],
      ).catch(() => ({ rows: [] })),
    ]);
    const w = websiteRes.rows[0];
    response.json({
      exams: listRes.rows,
      summary: countsRes.rows[0],
      website: w ? {
        slug: w.slug ? String(w.slug) : null,
        requestedSlug: w.requested_slug ? String(w.requested_slug) : null,
        status: String(w.status ?? 'draft'),
        publishStatus: String(w.publish_status ?? w.status ?? 'draft'),
      } : null,
    });
  }));

  const WIZARD_STEP_KEYS = ['details', 'form', 'eligibility', 'setup', 'preview'] as const;
  type WizardStepKeyServer = (typeof WIZARD_STEP_KEYS)[number];

  interface WizardProgressView {
    currentStep: WizardStepKeyServer;
    completedSteps: Record<WizardStepKeyServer, boolean>;
    savedAt: Record<WizardStepKeyServer, string | null>;
  }

  function defaultWizardProgress(): WizardProgressView {
    return {
      currentStep: 'details',
      completedSteps: { details: false, form: false, eligibility: false, setup: false, preview: false },
      savedAt: { details: null, form: null, eligibility: null, setup: null, preview: null },
    };
  }

  function mapWizardProgressRow(row: Row | undefined): WizardProgressView {
    if (!row) return defaultWizardProgress();
    const toIso = (v: unknown): string | null => (v instanceof Date ? v.toISOString() : v ? String(v) : null);
    const stepRaw = String(row.current_step ?? 'details');
    const currentStep: WizardStepKeyServer = (WIZARD_STEP_KEYS as readonly string[]).includes(stepRaw)
      ? (stepRaw as WizardStepKeyServer)
      : 'details';
    return {
      currentStep,
      completedSteps: {
        details: Boolean(row.details_completed),
        form: Boolean(row.form_completed),
        eligibility: Boolean(row.eligibility_completed),
        setup: Boolean(row.setup_completed),
        preview: Boolean(row.preview_completed),
      },
      savedAt: {
        details: toIso(row.details_saved_at),
        form: toIso(row.form_saved_at),
        eligibility: toIso(row.eligibility_saved_at),
        setup: toIso(row.setup_saved_at),
        preview: toIso(row.preview_saved_at),
      },
    };
  }

  async function fetchWizardProgress(
    db: { query: typeof pool.query },
    examId: string,
    instituteId: string,
  ): Promise<WizardProgressView> {
    try {
      const { rows } = await db.query(
        'SELECT * FROM examination_wizard_progress WHERE exam_id = $1 AND institute_id = $2 LIMIT 1',
        [examId, instituteId],
      );
      return mapWizardProgressRow(rows[0] as Row | undefined);
    } catch (error) {
      if (isUndefinedTableError(error)) return defaultWizardProgress();
      throw error;
    }
  }

  async function upsertWizardProgress(
    client: import('pg').PoolClient,
    examId: string,
    instituteId: string,
    patch: {
      currentStep?: WizardStepKeyServer;
      markComplete?: WizardStepKeyServer[];
      invalidate?: WizardStepKeyServer[];
    },
  ): Promise<WizardProgressView> {
    try {
      const current = await fetchWizardProgress(client, examId, instituteId);
      const completed = { ...current.completedSteps };
      const savedAt = { ...current.savedAt };
      const nowIso = new Date().toISOString();
      for (const s of patch.invalidate ?? []) {
        completed[s] = false;
      }
      for (const s of patch.markComplete ?? []) {
        completed[s] = true;
        savedAt[s] = nowIso;
      }
      const nextStep = patch.currentStep ?? current.currentStep;
      const { rows } = await client.query(
        `INSERT INTO examination_wizard_progress (
           exam_id, institute_id, current_step,
           details_completed, form_completed, eligibility_completed, setup_completed, preview_completed,
           details_saved_at, form_saved_at, eligibility_saved_at, setup_saved_at, preview_saved_at,
           last_validated_at, updated_at
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,now(),now())
         ON CONFLICT (exam_id) DO UPDATE SET
           current_step = EXCLUDED.current_step,
           details_completed = EXCLUDED.details_completed,
           form_completed = EXCLUDED.form_completed,
           eligibility_completed = EXCLUDED.eligibility_completed,
           setup_completed = EXCLUDED.setup_completed,
           preview_completed = EXCLUDED.preview_completed,
           details_saved_at = EXCLUDED.details_saved_at,
           form_saved_at = EXCLUDED.form_saved_at,
           eligibility_saved_at = EXCLUDED.eligibility_saved_at,
           setup_saved_at = EXCLUDED.setup_saved_at,
           preview_saved_at = EXCLUDED.preview_saved_at,
           last_validated_at = now(),
           updated_at = now()
         RETURNING *`,
        [
          examId, instituteId, nextStep,
          completed.details, completed.form, completed.eligibility, completed.setup, completed.preview,
          savedAt.details, savedAt.form, savedAt.eligibility, savedAt.setup, savedAt.preview,
        ],
      );
      return mapWizardProgressRow(rows[0] as Row | undefined);
    } catch (error) {
      if (isUndefinedTableError(error)) return defaultWizardProgress();
      throw error;
    }
  }

  /** Authoritative backend step validator. Never trusts frontend completion flags. */
  function validateWizardStepServer(
    step: WizardStepKeyServer,
    input: {
      title: string;
      examCode?: string;
      academicYear: string;
      appOpenDate: string;
      appCloseDate: string;
      examDate: string;
      examTime: string;
      durationMinutes: number;
      config?: z.infer<typeof examConfigSchema> | null;
    },
  ): string[] {
    const issues: string[] = [];
    const cfg = input.config ?? null;
    if (step === 'details' || step === 'preview') {
      if (input.title.trim().length < 3) issues.push('Examination title must be at least 3 characters.');
      if (input.examCode !== undefined && !/^[A-Za-z0-9_-]{2,40}$/.test(input.examCode.trim())) {
        issues.push('Examination code must be 2–40 letters, digits, hyphens or underscores.');
      }
      if (cfg && cfg.basics.conductingUnit.trim().length < 2) {
        issues.push('Conducting institute / department name is required (at least 2 characters).');
      }
      if (input.academicYear.trim().length < 4) issues.push('Academic year is required (e.g. 2026-27).');
      if (!input.appOpenDate || !input.appCloseDate || !input.examDate) {
        issues.push('Application start date, end date, and examination date are required.');
      } else {
        if (input.appCloseDate < input.appOpenDate) issues.push('Application closing date must be on or after the opening date.');
        if (input.examDate < input.appCloseDate) issues.push('Examination date must be on or after the application closing date.');
      }
      if (!CLOCK_TIME.test(input.examTime)) issues.push('A valid examination start time (HH:MM) is required.');
      if (!Number.isInteger(input.durationMinutes) || input.durationMinutes < 10 || input.durationMinutes > 600) {
        issues.push('Duration must be between 10 and 600 minutes.');
      }
    }
    if (cfg && (step === 'form' || step === 'preview')) {
      const enabledSections = cfg.form.sections.filter((s) => s.enabled);
      if (enabledSections.length === 0) issues.push('Enable at least one application form section.');
      const enabledFieldCount = enabledSections.flatMap((s) => s.fields.filter((f) => f.enabled)).length;
      if (enabledFieldCount === 0) issues.push('Enable at least one applicant form field.');
    }
    if (cfg && (step === 'eligibility' || step === 'preview')) {
      const e = cfg.eligibility;
      const hasCriteria =
        cfg.qualifications.length > 0
        || e.requiredQualification.trim().length >= 2
        || e.minAge !== null
        || e.maxAge !== null
        || e.otherCriteria.trim().length >= 3
        || cfg.hospitalPosts.length > 0;
      if (!hasCriteria) {
        issues.push('Configure at least one eligibility criterion (qualification, age limit, or eligibility text).');
      }
    }
    if (cfg && (step === 'setup' || step === 'preview')) {
      const dateIssues = examConfigDateIssues(cfg, {
        appOpenDate: input.appOpenDate,
        appCloseDate: input.appCloseDate,
        examDate: input.examDate,
      });
      issues.push(...dateIssues);
      const docsSection = cfg.form.sections.find((s) => s.kind === 'documents');
      if (docsSection?.enabled && cfg.documents.length === 0) {
        issues.push('Add at least one document rule when the Documents upload section is enabled.');
      }
      if (cfg.form.consentRequired && cfg.form.declaration.trim().length < 10) {
        issues.push('Declaration text is required (at least 10 characters).');
      }
    }
    return [...new Set(issues)];
  }

  // Fields an Institute prepares for an examination. With a wizard configuration (`config`, validated by the
  // shared strict schema in src/utils/examConfig.ts), the existing category, mode and fee columns are derived
  // from it: the nearest existing category for the examination type, the nearest existing mode for the exact
  // mode, and the General / UR fee. The exact type and mode stay in the configuration. Unknown fields are refused.
  const examDetailsShape = {
    title: z.string().trim().min(3).max(160),
    category: z.enum(['Scholarship', 'Recruitment', 'Admission', 'Mock', 'Certification', 'Other']).optional(),
    mode: z.enum(['Online CBT', 'Offline', 'Hybrid']).optional(),
    eligibility: z.string().trim().min(2).max(300),
    academicYear: z.string().trim().min(4).max(20).default('2026-27'),
    appOpenDate: z.string().date(),
    appCloseDate: z.string().date(),
    examDate: z.string().date(),
    // Admit cards copy the exam time, so it must be a real 24-hour time; the time zone must be a real IANA zone.
    examTime: z.string().regex(CLOCK_TIME).default('10:00'),
    durationMinutes: z.coerce.number().int().min(10).max(600),
    feePaise: z.coerce.number().int().min(0).max(100_000_000).default(0),
    instructions: z.string().trim().max(4000).default(''),
    config: examConfigSchema.optional(),
    submitForApproval: z.boolean().optional(),
    completedStep: z.enum(['details', 'form', 'eligibility', 'setup', 'preview']).optional(),
  };
  const createExamSchema = z.object({
    ...examDetailsShape,
    examCode: z.string().trim().min(2).max(40).regex(/^[A-Za-z0-9_-]+$/),
    timezone: z.string().trim().min(2).max(64).refine(isValidTimeZone, 'Choose a valid time zone, for example Asia/Kolkata.').default('Asia/Kolkata'),
    sessionsInfo: z.string().trim().max(300).default(''),
    refundPolicy: z.string().trim().max(500).default(''),
    approvalMode: z.enum(['single', 'dual']).default('single'),
  }).strict();
  // The exam code is fixed once created (admit cards, results and the audit trail refer to it).
  const updateExamSchema = z.object({
    ...examDetailsShape,
    expectedUpdatedAt: z.string().datetime({ offset: true }),
  }).strict();

  type ExamDetails = z.infer<typeof updateExamSchema> | z.infer<typeof createExamSchema>;

  /** Category, mode and fee stored in the exam columns: derived from the configuration when there is one. */
  function examColumns(d: ExamDetails): { category: string; mode: string; feePaise: number } | null {
    if (d.config) {
      return { category: examCategoryFor(d.config.basics.examType), mode: examDbModeFor(d.config.basics.mode), feePaise: d.config.fees.categories.general.fee };
    }
    return d.category && d.mode ? { category: d.category, mode: d.mode, feePaise: d.feePaise } : null;
  }

  /** Date and size rules shared by create and edit; returns the first problem, or null. */
  function examDetailsProblem(d: ExamDetails): string | null {
    if (d.appCloseDate < d.appOpenDate) return 'Application closing date must be on or after the opening date.';
    if (d.examDate < d.appCloseDate) return 'Exam date must be on or after the application closing date.';
    if (!examColumns(d)) return 'Choose a category and a mode for the examination.';
    if (d.config) {
      if (examConfigTooLarge(d.config)) return 'The examination configuration is too large. Remove some text or entries.';
      const [issue] = examConfigDateIssues(d.config, { appOpenDate: d.appOpenDate, appCloseDate: d.appCloseDate, examDate: d.examDate });
      if (issue) return issue;
    }
    return null;
  }

  router.post('/center/exams', ...guards, requireCenterPermission('exams:write'), asyncRoute(async (request, response) => {
    const parsed = createExamSchema.safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const d = parsed.data;
    const problem = examDetailsProblem(d);
    if (problem) {
      response.status(400).json({ error: problem });
      return;
    }
    const stepToValidate: WizardStepKeyServer = d.submitForApproval ? 'preview' : (d.completedStep ?? 'details');
    if (d.config) {
      const wizardIssues = validateWizardStepServer(stepToValidate, {
        title: d.title,
        examCode: d.examCode,
        academicYear: d.academicYear,
        appOpenDate: d.appOpenDate,
        appCloseDate: d.appCloseDate,
        examDate: d.examDate,
        examTime: d.examTime,
        durationMinutes: d.durationMinutes,
        config: d.config,
      });
      if (wizardIssues.length > 0) {
        response.status(400).json({
          error: wizardIssues[0],
          code: 'WIZARD_INCOMPLETE',
          issues: wizardIssues,
        });
        return;
      }
    }
    const { category, mode, feePaise } = examColumns(d)!;
    const instituteId = instituteIdOf(request);
    // Enforce active, verified institute subscription before creating an examination.
    try {
      const subCheck = await checkInstituteActiveSubscription(pool, instituteId);
      if (!subCheck.active) {
        response.status(402).json({
          error: subCheck.status === 'pending_verification'
            ? 'Your institute subscription payment is pending Super Admin verification. Examination creation unlocks once verified.'
            : 'An active, verified ELTNOY institute subscription is required before creating an examination.',
          code: 'SUBSCRIPTION_REQUIRED',
          subscriptionStatus: subCheck.status,
        });
        return;
      }
    } catch (subErr) {
      if (!isSubscriptionSchemaMissing(subErr)) throw subErr;
    }
    const initialStatus = d.submitForApproval ? 'pending_approval' : 'draft';
    try {
      const created = await withTransaction(async (client) => {
        const { rows } = await client.query(
          `INSERT INTO institute_exams
           (id, institute_id, exam_code, title, category, mode, eligibility, academic_year,
            app_open_date, app_close_date, exam_date, exam_time, duration_minutes, timezone,
            sessions_info, fee_paise, refund_policy, instructions, approval_mode, lifecycle_status, created_by, exam_config_json)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$2,$21::jsonb)
           RETURNING *`,
          [randomUUID(), instituteId, d.examCode.toUpperCase(), d.title, category, mode, d.eligibility,
            d.academicYear, d.appOpenDate, d.appCloseDate, d.examDate, d.examTime, d.durationMinutes,
            d.timezone, d.sessionsInfo, feePaise, d.refundPolicy, d.instructions, d.approvalMode, initialStatus,
            JSON.stringify(d.config ?? {})],
        );
        const row = rows[0] as Row;
        const markComplete: WizardStepKeyServer[] = d.submitForApproval
          ? ['details', 'form', 'eligibility', 'setup', 'preview']
          : d.completedStep
            ? [d.completedStep]
            : ['details'];
        const progress = await upsertWizardProgress(client, String(row.id), instituteId, {
          currentStep: d.submitForApproval ? 'preview' : (d.completedStep ?? 'details'),
          markComplete,
        });
        await auditWorkspace(client, request, {
          action: 'workspace_exam.created',
          resourceId: String(row.id),
          metadata: { exam_code: String(row.exam_code), new_status: initialStatus, exam_type: d.config?.basics.examType },
        });
        return { ...row, wizard_progress: progress };
      });
      response.status(201).json({ exam: created });
    } catch (error) {
      if (isUniqueViolation(error)) {
        response.status(409).json({ error: 'An examination with that exam code already exists.' });
        return;
      }
      throw error;
    }
  }));

  // One examination with plain dates (YYYY-MM-DD) and its configuration, for editing in the wizard.
  const EXAM_FOR_EDIT_SQL = `SELECT id, exam_code, title, category, mode, eligibility, academic_year,
         to_char(app_open_date, 'YYYY-MM-DD') AS app_open_date, to_char(app_close_date, 'YYYY-MM-DD') AS app_close_date,
         to_char(exam_date, 'YYYY-MM-DD') AS exam_date, exam_time, duration_minutes, fee_paise::text AS fee_paise,
         instructions, lifecycle_status, status_reason, exam_config_json,
         COALESCE((exam_config_json ->> 'showOnPersonalWebsite')::boolean, true) AS show_on_personal_website,
         to_char(updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS updated_at
       FROM institute_exams WHERE id = $1 AND institute_id = $2`;

  router.get('/center/exams/:id', ...guards, requireCenterPermission('exams:read'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) { sendNotFound(response, 'Examination'); return; }
    const instituteId = instituteIdOf(request);
    const { rows } = await pool.query(EXAM_FOR_EDIT_SQL, [request.params.id, instituteId]);
    if (!rows[0]) { sendNotFound(response, 'Examination'); return; }
    const wizardProgress = await fetchWizardProgress(pool, String(rows[0].id), instituteId);
    response.json({ exam: { ...rows[0], wizard_progress: wizardProgress } });
  }));

  // Wizard progress & live server-side validation status per step.
  router.get('/center/exams/:id/progress', ...guards, requireCenterPermission('exams:read'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) { sendNotFound(response, 'Examination'); return; }
    const instituteId = instituteIdOf(request);
    const { rows } = await pool.query(EXAM_FOR_EDIT_SQL, [request.params.id, instituteId]);
    if (!rows[0]) { sendNotFound(response, 'Examination'); return; }
    const row = rows[0] as Row;
    const parsedCfg = examConfigSchema.safeParse(row.exam_config_json);
    const cfg = parsedCfg.success ? parsedCfg.data : null;
    const progress = await fetchWizardProgress(pool, String(row.id), instituteId);
    const stepValidation: Record<WizardStepKeyServer, { valid: boolean; completed: boolean; issues: string[] }> = {
      details: { valid: false, completed: false, issues: [] },
      form: { valid: false, completed: false, issues: [] },
      eligibility: { valid: false, completed: false, issues: [] },
      setup: { valid: false, completed: false, issues: [] },
      preview: { valid: false, completed: false, issues: [] },
    };
    for (const key of WIZARD_STEP_KEYS) {
      const issues = validateWizardStepServer(key, {
        title: String(row.title ?? ''),
        academicYear: String(row.academic_year ?? ''),
        appOpenDate: String(row.app_open_date ?? ''),
        appCloseDate: String(row.app_close_date ?? ''),
        examDate: String(row.exam_date ?? ''),
        examTime: String(row.exam_time ?? ''),
        durationMinutes: Number(row.duration_minutes ?? 0),
        config: cfg,
      });
      stepValidation[key] = {
        valid: issues.length === 0,
        completed: Boolean(progress.completedSteps[key]) && issues.length === 0,
        issues,
      };
    }
    const readyToSubmit = (['details', 'form', 'eligibility', 'setup'] as const).every(
      (k) => stepValidation[k].completed && stepValidation[k].valid,
    ) && stepValidation.preview.valid;
    response.set('Cache-Control', 'no-store').json({
      examId: String(row.id),
      lifecycleStatus: String(row.lifecycle_status),
      progress,
      steps: stepValidation,
      readyToSubmit,
    });
  }));

  // Edit an examination while it is still the Institute's to change: a draft, or one ELTNOY returned for
  // changes. Saving can also submit it for review (D-02: never approval or publication). Compare-and-set on the
  // status and on the version the Institute loaded, so a concurrent edit or Super Admin decision is never
  // overwritten.
  router.patch('/center/exams/:id', ...guards, requireCenterPermission('exams:write'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) { sendNotFound(response, 'Examination'); return; }
    const parsed = updateExamSchema.safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const d = parsed.data;
    const problem = examDetailsProblem(d);
    if (problem) {
      response.status(400).json({ error: problem });
      return;
    }
    const instituteId = instituteIdOf(request);
    const { rows: currentRows } = await pool.query(EXAM_FOR_EDIT_SQL, [request.params.id, instituteId]);
    const current = currentRows[0];
    if (!current) { sendNotFound(response, 'Examination'); return; }
    const currentStatus = String(current.lifecycle_status);
    if (!isInstituteEditableExam(currentStatus)) {
      response.status(409).json({ error: 'Only a draft, or an examination ELTNOY returned for changes, can be edited.', code: 'EXAM_NOT_EDITABLE' });
      return;
    }
    const { category, mode, feePaise } = examColumns(d)!;
    const nextConfigParsed = d.config ?? (examConfigSchema.safeParse(current.exam_config_json).success ? examConfigSchema.parse(current.exam_config_json) : null);
    // Validate requested step (or full wizard when submitting for approval).
    if (d.submitForApproval) {
      const currentProgress = await fetchWizardProgress(pool, String(current.id), instituteId);
      const missingSteps: WizardStepKeyServer[] = [];
      const allIssues: string[] = [];
      for (const s of ['details', 'form', 'eligibility', 'setup'] as const) {
        const sIssues = validateWizardStepServer(s, {
          title: d.title,
          academicYear: d.academicYear,
          appOpenDate: d.appOpenDate,
          appCloseDate: d.appCloseDate,
          examDate: d.examDate,
          examTime: d.examTime,
          durationMinutes: d.durationMinutes,
          config: nextConfigParsed,
        });
        if (sIssues.length > 0 || (d.config && !currentProgress.completedSteps[s] && d.completedStep !== s)) {
          missingSteps.push(s);
          allIssues.push(...sIssues);
        }
      }
      if (allIssues.length > 0 || (d.config && missingSteps.length > 0)) {
        response.status(400).json({
          error: allIssues[0] ?? `Complete and save all required steps before submitting (incomplete: ${missingSteps.join(', ')}).`,
          code: 'WIZARD_INCOMPLETE',
          missingSteps,
          issues: [...new Set(allIssues)],
        });
        return;
      }
    } else if (d.completedStep && nextConfigParsed) {
      const stepErrs = validateWizardStepServer(d.completedStep, {
        title: d.title,
        academicYear: d.academicYear,
        appOpenDate: d.appOpenDate,
        appCloseDate: d.appCloseDate,
        examDate: d.examDate,
        examTime: d.examTime,
        durationMinutes: d.durationMinutes,
        config: nextConfigParsed,
      });
      if (stepErrs.length > 0) {
        response.status(400).json({
          error: stepErrs[0],
          code: 'STEP_VALIDATION_FAILED',
          step: d.completedStep,
          issues: stepErrs,
        });
        return;
      }
    }
    const next: Record<string, unknown> = {
      title: d.title, category, mode, eligibility: d.eligibility, academic_year: d.academicYear,
      app_open_date: d.appOpenDate, app_close_date: d.appCloseDate, exam_date: d.examDate, exam_time: d.examTime,
      duration_minutes: d.durationMinutes, fee_paise: String(feePaise), instructions: d.instructions,
    };
    const changedFields = Object.keys(next).filter((key) => String(current[key] ?? '') !== String(next[key]));
    const nextConfig = d.config ?? (current.exam_config_json as Record<string, unknown>);
    // jsonb returns object keys in its own order, so compare with sorted keys.
    if (canonicalJson(nextConfig) !== canonicalJson(current.exam_config_json)) changedFields.push('exam_config');
    const newStatus = d.submitForApproval ? 'pending_approval' : currentStatus;
    // D-02: submitting is the only status change an edit can make, through the same rule as the transition route.
    if (newStatus !== currentStatus && !isInstituteExamTransition(currentStatus, newStatus)) {
      await auditPublicationRefused(request, 'exam', newStatus, String(current.id));
      sendPublicationForbidden(response, 'examination approval and');
      return;
    }
    if (changedFields.length === 0 && newStatus === currentStatus && !d.completedStep) {
      const wizardProgress = await fetchWizardProgress(pool, String(current.id), instituteId);
      response.json({ exam: { ...current, wizard_progress: wizardProgress }, unchanged: true });
      return;
    }
    const outcome = await withTransaction(async (client) => {
      let updatedRow: Row | undefined;
      if (changedFields.length > 0 || newStatus !== currentStatus) {
        const { rows } = await client.query(
          `UPDATE institute_exams
           SET title = $5, category = $6, mode = $7, eligibility = $8, academic_year = $9, app_open_date = $10,
               app_close_date = $11, exam_date = $12, exam_time = $13, duration_minutes = $14, fee_paise = $15,
               instructions = $16, exam_config_json = $17::jsonb, lifecycle_status = $18, updated_at = now()
           WHERE id = $1 AND institute_id = $2 AND lifecycle_status = $3
             AND date_trunc('milliseconds', updated_at) = date_trunc('milliseconds', $4::timestamptz)
           RETURNING id, exam_code, lifecycle_status`,
          [current.id, instituteId, currentStatus, d.expectedUpdatedAt, d.title, category, mode, d.eligibility, d.academicYear,
            d.appOpenDate, d.appCloseDate, d.examDate, d.examTime, d.durationMinutes, feePaise, d.instructions,
            JSON.stringify(nextConfig), newStatus],
        );
        updatedRow = rows[0] as Row | undefined;
        if (!updatedRow) return null;
        await auditWorkspace(client, request, {
          action: 'workspace_exam.updated',
          resourceId: String(current.id),
          metadata: { exam_code: String(current.exam_code), changed_fields: changedFields, previous_status: currentStatus, new_status: newStatus, exam_type: d.config?.basics.examType },
        });
      }
      const markComplete: WizardStepKeyServer[] = [];
      if (d.completedStep) markComplete.push(d.completedStep);
      if (d.submitForApproval) markComplete.push('preview');
      const progress = await upsertWizardProgress(client, String(current.id), instituteId, {
        currentStep: d.submitForApproval ? 'preview' : (d.completedStep ?? undefined),
        markComplete,
      });
      const { rows: fresh } = await client.query(EXAM_FOR_EDIT_SQL, [current.id, instituteId]);
      return { exam: { ...(fresh[0] ?? current), wizard_progress: progress }, unchanged: !updatedRow };
    });
    if (!outcome) {
      response.status(409).json({ error: 'The examination changed since you opened it. Reload it and make your changes again.', code: 'EXAM_CHANGED' });
      return;
    }
    response.json(outcome);
  }));

  // Dedicated step-save endpoint: validates and saves a single wizard step and updates DB progress.
  router.post('/center/exams/:id/steps/:step', ...guards, requireCenterPermission('exams:write'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) { sendNotFound(response, 'Examination'); return; }
    const stepParsed = z.enum(['details', 'form', 'eligibility', 'setup']).safeParse(request.params.step);
    if (!stepParsed.success) {
      response.status(400).json({ error: 'Invalid wizard step. Expected details, form, eligibility, or setup.' });
      return;
    }
    const step = stepParsed.data;
    const parsed = updateExamSchema.safeParse(request.body);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const d = parsed.data;
    const problem = examDetailsProblem(d);
    if (problem) { response.status(400).json({ error: problem }); return; }
    const instituteId = instituteIdOf(request);
    const { rows: currentRows } = await pool.query(EXAM_FOR_EDIT_SQL, [request.params.id, instituteId]);
    const current = currentRows[0];
    if (!current) { sendNotFound(response, 'Examination'); return; }
    const currentStatus = String(current.lifecycle_status);
    if (!isInstituteEditableExam(currentStatus)) {
      response.status(409).json({ error: 'Only a draft, or an examination ELTNOY returned for changes, can be edited.', code: 'EXAM_NOT_EDITABLE' });
      return;
    }
    const nextConfigParsed = d.config ?? (examConfigSchema.safeParse(current.exam_config_json).success ? examConfigSchema.parse(current.exam_config_json) : null);
    const stepErrs = validateWizardStepServer(step, {
      title: d.title,
      academicYear: d.academicYear,
      appOpenDate: d.appOpenDate,
      appCloseDate: d.appCloseDate,
      examDate: d.examDate,
      examTime: d.examTime,
      durationMinutes: d.durationMinutes,
      config: nextConfigParsed,
    });
    if (stepErrs.length > 0) {
      response.status(400).json({ error: stepErrs[0], code: 'STEP_VALIDATION_FAILED', step, issues: stepErrs });
      return;
    }
    const { category, mode, feePaise } = examColumns(d)!;
    const nextConfig = d.config ?? (current.exam_config_json as Record<string, unknown>);
    const result = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `UPDATE institute_exams
         SET title = $5, category = $6, mode = $7, eligibility = $8, academic_year = $9, app_open_date = $10,
             app_close_date = $11, exam_date = $12, exam_time = $13, duration_minutes = $14, fee_paise = $15,
             instructions = $16, exam_config_json = $17::jsonb, updated_at = now()
         WHERE id = $1 AND institute_id = $2 AND lifecycle_status = $3
           AND date_trunc('milliseconds', updated_at) = date_trunc('milliseconds', $4::timestamptz)
         RETURNING id`,
        [current.id, instituteId, currentStatus, d.expectedUpdatedAt, d.title, category, mode, d.eligibility, d.academicYear,
          d.appOpenDate, d.appCloseDate, d.examDate, d.examTime, d.durationMinutes, feePaise, d.instructions,
          JSON.stringify(nextConfig)],
      );
      if (!rows[0]) return null;
      const progress = await upsertWizardProgress(client, String(current.id), instituteId, {
        currentStep: step,
        markComplete: [step],
      });
      await auditWorkspace(client, request, {
        action: 'workspace_exam.updated',
        resourceId: String(current.id),
        metadata: { exam_code: String(current.exam_code), changed_fields: [`step_${step}`], previous_status: currentStatus, new_status: currentStatus },
      });
      const { rows: fresh } = await client.query(EXAM_FOR_EDIT_SQL, [current.id, instituteId]);
      return { exam: { ...(fresh[0] ?? current), wizard_progress: progress }, progress };
    });
    if (!result) {
      response.status(409).json({ error: 'The examination changed since you opened it. Reload it and try again.', code: 'EXAM_CHANGED' });
      return;
    }
    response.json(result);
  }));

  // Dedicated final submission endpoint: revalidates all 5 steps on backend before moving to pending_approval.
  router.post('/center/exams/:id/submit', ...guards, requireCenterPermission('exams:write'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) { sendNotFound(response, 'Examination'); return; }
    const instituteId = instituteIdOf(request);
    const { rows: currentRows } = await pool.query(EXAM_FOR_EDIT_SQL, [request.params.id, instituteId]);
    const current = currentRows[0];
    if (!current) { sendNotFound(response, 'Examination'); return; }
    const currentStatus = String(current.lifecycle_status);
    if (!isInstituteEditableExam(currentStatus)) {
      response.status(409).json({ error: 'Only a draft or returned examination can be submitted for review.', code: 'EXAM_NOT_EDITABLE' });
      return;
    }
    const parsedCfg = examConfigSchema.safeParse(current.exam_config_json);
    const cfg = parsedCfg.success ? parsedCfg.data : null;
    const progress = await fetchWizardProgress(pool, String(current.id), instituteId);
    const missingSteps: WizardStepKeyServer[] = [];
    const allIssues: string[] = [];
    for (const s of ['details', 'form', 'eligibility', 'setup'] as const) {
      const issues = validateWizardStepServer(s, {
        title: String(current.title ?? ''),
        academicYear: String(current.academic_year ?? ''),
        appOpenDate: String(current.app_open_date ?? ''),
        appCloseDate: String(current.app_close_date ?? ''),
        examDate: String(current.exam_date ?? ''),
        examTime: String(current.exam_time ?? ''),
        durationMinutes: Number(current.duration_minutes ?? 0),
        config: cfg,
      });
      if (issues.length > 0 || !progress.completedSteps[s]) {
        missingSteps.push(s);
        allIssues.push(...issues);
      }
    }
    if (missingSteps.length > 0 || allIssues.length > 0) {
      response.status(400).json({
        error: allIssues[0] ?? `Complete and save all wizard steps before submitting (incomplete: ${missingSteps.join(', ')}).`,
        code: 'WIZARD_INCOMPLETE',
        missingSteps,
        issues: [...new Set(allIssues)],
      });
      return;
    }
    const submitted = await withTransaction(async (client) => {
      const { rows } = await client.query(
        `UPDATE institute_exams
         SET lifecycle_status = 'pending_approval', updated_at = now()
         WHERE id = $1 AND institute_id = $2 AND lifecycle_status = $3
         RETURNING id`,
        [current.id, instituteId, currentStatus],
      );
      if (!rows[0]) return null;
      const nextProgress = await upsertWizardProgress(client, String(current.id), instituteId, {
        currentStep: 'preview',
        markComplete: ['preview'],
      });
      await auditWorkspace(client, request, {
        action: 'workspace_exam.status_changed',
        resourceId: String(current.id),
        metadata: { exam_code: String(current.exam_code), previous_status: currentStatus, new_status: 'pending_approval' },
      });
      const { rows: fresh } = await client.query(EXAM_FOR_EDIT_SQL, [current.id, instituteId]);
      return { exam: { ...(fresh[0] ?? current), wizard_progress: nextProgress }, progress: nextProgress };
    });
    if (!submitted) {
      response.status(409).json({ error: 'The examination changed while submitting. Reload and try again.', code: 'EXAM_CHANGED' });
      return;
    }
    response.json(submitted);
  }));

  // Institute permission toggle: decide whether this examination form appears on the institute's personal website.
  router.patch('/center/exams/:id/website-visibility', ...guards, requireCenterPermission('exams:write'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) { sendNotFound(response, 'Examination'); return; }
    const parsed = z.object({ showOnPersonalWebsite: z.boolean() }).strict().safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const instituteId = instituteIdOf(request);
    const rows = await auditedQuery(request,
      `UPDATE institute_exams
       SET exam_config_json = jsonb_set(COALESCE(exam_config_json, '{}'::jsonb), '{showOnPersonalWebsite}', to_jsonb($3::boolean), true),
           updated_at = now()
       WHERE id = $1 AND institute_id = $2
       RETURNING id, exam_code, lifecycle_status,
                 COALESCE((exam_config_json ->> 'showOnPersonalWebsite')::boolean, true) AS show_on_personal_website`,
      [request.params.id, instituteId, parsed.data.showOnPersonalWebsite],
      (row) => ({
        action: 'workspace_exam.updated',
        resourceId: String(row.id),
        metadata: {
          exam_code: String(row.exam_code),
          changed_fields: ['show_on_personal_website'],
          previous_status: String(row.lifecycle_status),
          new_status: String(row.lifecycle_status),
        },
      }),
    );
    if (!rows[0]) { sendNotFound(response, 'Examination'); return; }
    response.json({ exam: rows[0], showOnPersonalWebsite: parsed.data.showOnPersonalWebsite });
  }));

  router.post('/center/exams/:id/transition', ...guards, requireCenterPermission('exams:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({
      status: z.enum(['draft', 'pending_approval', 'needs_changes', 'approved', 'published', 'registration_open', 'closed', 'cancelled', 'archived']),
      reason: z.string().trim().max(500).default(''),
    }).safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const instituteId = instituteIdOf(request);
    const { rows: currentRows } = await pool.query('SELECT * FROM institute_exams WHERE id = $1 AND institute_id = $2', [request.params.id, instituteId]);
    const exam = currentRows[0];
    if (!exam) {
      response.status(404).json({ error: 'Examination not found.' });
      return;
    }
    if (!isValidExamTransition(String(exam.lifecycle_status), parsed.data.status)) {
      response.status(409).json({ error: `Cannot transition examination from ${String(exam.lifecycle_status)} to ${parsed.data.status}.` });
      return;
    }
    // D-02: approval, review outcomes and publication belong to the Super Admin.
    if (!isInstituteExamTransition(String(exam.lifecycle_status), parsed.data.status)) {
      await auditPublicationRefused(request, 'exam', parsed.data.status, String(exam.id));
      sendPublicationForbidden(response, 'examination approval and');
      return;
    }
    if (['cancelled', 'needs_changes'].includes(parsed.data.status) && parsed.data.reason.length < 5) {
      response.status(400).json({ error: 'A reason of at least 5 characters is required for this transition.' });
      return;
    }
    const rows = await auditedQuery(request,
      `UPDATE institute_exams
       SET lifecycle_status = $3,
           status_reason = CASE WHEN $4 <> '' THEN $4 ELSE status_reason END,
           updated_at = now()
       WHERE id = $1 AND institute_id = $2 AND lifecycle_status = $5
       RETURNING *`,
      [exam.id, instituteId, parsed.data.status, parsed.data.reason, String(exam.lifecycle_status)],
      () => ({ action: 'workspace_exam.status_changed', resourceId: String(exam.id), metadata: { exam_code: String(exam.exam_code), previous_status: String(exam.lifecycle_status), new_status: parsed.data.status, reason_text: parsed.data.reason || undefined } }),
    );
    // Compare-and-set: a concurrent change (for example a Super Admin decision) wins; nothing is overwritten.
    if (!rows[0]) {
      response.status(409).json({ error: 'The examination changed while your request was processed. Reload and try again.', code: 'EXAM_CHANGED' });
      return;
    }
    response.json({ exam: rows[0] });
  }));

  router.get('/center/exams/:id/broadcasts', ...guards, requireCenterPermission('exams:read'), asyncRoute(async (request, response) => {
    const instituteId = instituteIdOf(request);
    const { rows } = await pool.query(
      'SELECT * FROM institute_exam_broadcasts WHERE institute_id = $1 AND exam_id = $2 ORDER BY created_at DESC LIMIT 50',
      [instituteId, request.params.id],
    );
    response.json({ broadcasts: rows });
  }));

  // Messages to candidates are refused: nothing delivers them. There is no candidate inbox or notice page
  // for Institute examinations, and no email or SMS is sent from here, so storing one as "recorded" would
  // read as a sent message (review 2026-11-28). The list route stays for records made before.
  router.post('/center/exams/:id/broadcasts', ...guards, requireCenterPermission('exams:write'), (_request: Request, response: Response) => {
    response.status(409).json({
      error: 'Messages to candidates are not available yet: no candidate notice page, email or SMS delivery exists for Institute examinations.',
      code: 'BROADCASTS_NOT_AVAILABLE',
    });
  });

  // -------------------------------------------------------------------------
  // Section 05 & 06: Online Applications & Candidate Verification Queue
  // -------------------------------------------------------------------------
  router.get('/center/app-forms', ...guards, requireCenterPermission('forms:read'), asyncRoute(async (request, response) => {
    const instituteId = instituteIdOf(request);
    const { rows } = await pool.query(
      `SELECT f.*, e.title AS exam_title, e.exam_code
       FROM institute_app_forms f
       LEFT JOIN institute_exams e ON e.id = f.exam_id
       WHERE f.institute_id = $1 ORDER BY f.created_at DESC LIMIT 100`,
      [instituteId],
    );
    response.json({ forms: rows });
  }));

  router.post('/center/app-forms', ...guards, requireCenterPermission('forms:write'), asyncRoute(async (request, response) => {
    const fieldSchema = z.object({
      id: z.string().min(1).max(60),
      label: z.string().trim().min(1).max(120),
      type: z.enum(['text', 'date', 'select', 'radio', 'checkbox', 'file']),
      required: z.boolean().default(true),
      options: z.array(z.string().trim().max(100)).optional(),
    });
    const parsed = z.object({
      examId: z.string().uuid().optional().nullable(),
      title: z.string().trim().min(3).max(160),
      status: z.enum(['draft', 'published']).default('draft'),
      fields: z.array(fieldSchema).min(1).max(40),
      documentRules: z.array(z.string().trim().max(100)).max(10).default([]),
    }).safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const instituteId = instituteIdOf(request);
    if (!(await ownsRow('exam', parsed.data.examId, instituteId))) { sendNotFound(response, 'Examination'); return; }
    const verRes = await pool.query(
      'SELECT COALESCE(MAX(version), 0)::int + 1 AS next_version FROM institute_app_forms WHERE institute_id = $1 AND title = $2',
      [instituteId, parsed.data.title],
    );
    const rows = await auditedQuery(request,
      `INSERT INTO institute_app_forms (id, institute_id, exam_id, title, version, status, fields_json, document_rules_json)
       VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb) RETURNING *`,
      [randomUUID(), instituteId, parsed.data.examId ?? null, parsed.data.title, verRes.rows[0].next_version, parsed.data.status, JSON.stringify(parsed.data.fields), JSON.stringify(parsed.data.documentRules)],
      (row) => ({ action: 'workspace_app_form.created', resourceId: String(row.id), metadata: { version: intOrNone(row.version), new_status: String(row.status), field_count: parsed.data.fields.length } }),
    );
    response.status(201).json({ form: rows[0] });
  }));

  router.patch('/center/app-forms/:id', ...guards, requireCenterPermission('forms:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({ status: z.enum(['draft', 'published', 'archived']) }).safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const instituteId = instituteIdOf(request);
    const rows = await auditedQuery(request,
      'UPDATE institute_app_forms SET status = $3, updated_at = now() WHERE id = $1 AND institute_id = $2 RETURNING *',
      [request.params.id, instituteId, parsed.data.status],
      (row) => ({ action: 'workspace_app_form.status_changed', resourceId: String(row.id), metadata: { version: intOrNone(row.version), new_status: String(row.status) } }),
    );
    if (!rows[0]) {
      response.status(404).json({ error: 'Application form not found.' });
      return;
    }
    response.json({ form: rows[0] });
  }));

  router.get('/center/applications', ...guards, requireCenterPermission('applications:read'), asyncRoute(async (request, response) => {
    const instituteId = instituteIdOf(request);
    const reviewStatus = typeof request.query.reviewStatus === 'string' && request.query.reviewStatus !== 'all' ? request.query.reviewStatus : null;
    const search = typeof request.query.search === 'string' && request.query.search.trim() ? `%${request.query.search.trim()}%` : null;

    const [appsRes, funnelRes] = await Promise.all([
      pool.query(
        `SELECT a.*, e.title AS exam_title, e.exam_code
         FROM institute_candidate_applications a
         LEFT JOIN institute_exams e ON e.id = a.exam_id
         WHERE a.institute_id = $1
           AND ($2::text IS NULL OR a.review_status = $2)
           AND ($3::text IS NULL OR a.candidate_name ILIKE $3 OR a.application_number ILIKE $3)
         ORDER BY a.created_at DESC LIMIT 200`,
        [instituteId, reviewStatus, search],
      ),
      pool.query(
        `SELECT
           count(*)::int AS total,
           count(*) FILTER (WHERE stage IN ('started', 'profile', 'documents', 'submitted'))::int AS started,
           count(*) FILTER (WHERE stage IN ('profile', 'documents', 'submitted'))::int AS profile,
           count(*) FILTER (WHERE stage IN ('documents', 'submitted'))::int AS documents,
           count(*) FILTER (WHERE stage = 'submitted')::int AS submitted,
           count(*) FILTER (WHERE review_status = 'pending')::int AS awaiting_review,
           count(*) FILTER (WHERE review_status = 'verified')::int AS verified,
           count(*) FILTER (WHERE review_status = 'flagged')::int AS flagged,
           count(*) FILTER (WHERE review_status = 'correction_requested')::int AS correction_requested
         FROM institute_candidate_applications WHERE institute_id = $1`,
        [instituteId],
      ),
    ]);
    response.json({ applications: appsRes.rows, summary: funnelRes.rows[0] });
  }));

  router.post('/center/applications', ...guards, requireCenterPermission('applications:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({
      examId: z.string().uuid().optional().nullable(),
      formId: z.string().uuid().optional().nullable(),
      candidateName: z.string().trim().min(2).max(120),
      candidateEmail: z.string().trim().email().max(254).or(z.literal('')).default(''),
      candidateMobile: z.string().trim().max(20).default(''),
      stage: z.enum(['started', 'profile', 'documents', 'submitted']).default('submitted'),
      // 'paid' is never accepted from an Institute: no payment is verified here (payments, F-6, are
      // deferred). A fee is either still unpaid or waived by the Institute.
      paymentStatus: z.enum(['unpaid', 'waived']).default('unpaid'),
    }).strict().safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const instituteId = instituteIdOf(request);
    if (!(await ownsRow('exam', parsed.data.examId, instituteId))) { sendNotFound(response, 'Examination'); return; }
    if (!(await ownsRow('form', parsed.data.formId, instituteId))) { sendNotFound(response, 'Application form'); return; }
    const appNo = `APP-${new Date().getFullYear()}-${randomUUID().slice(0, 6).toUpperCase()}`;
    const rows = await auditedQuery(request,
      `INSERT INTO institute_candidate_applications
       (id, institute_id, exam_id, form_id, application_number, candidate_name, candidate_email, candidate_mobile, stage, payment_status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *`,
      [randomUUID(), instituteId, parsed.data.examId ?? null, parsed.data.formId ?? null, appNo,
        parsed.data.candidateName, parsed.data.candidateEmail, parsed.data.candidateMobile, parsed.data.stage, parsed.data.paymentStatus],
      // A-08: the application number and status only; never the candidate's name or contact details.
      (row) => ({ action: 'workspace_application.created', resourceId: String(row.id), metadata: { application_number: String(row.application_number), new_status: String(row.review_status) } }),
    );
    response.status(201).json({ application: rows[0] });
  }));

  router.post('/center/applications/:id/review', ...guards, requireCenterPermission('applications:review'), asyncRoute(async (request, response) => {
    const parsed = z.object({
      action: z.enum(['verified', 'correction_requested', 'flagged', 'rejected']),
      targetField: z.string().trim().max(100).default(''),
      reason: z.string().trim().max(500).default(''),
    }).strict().safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    if (parsed.data.action !== 'verified' && parsed.data.reason.length < 5) {
      response.status(400).json({ error: 'A clear reason (at least 5 characters) is required for correction, flagging, or rejection.' });
      return;
    }
    const instituteId = instituteIdOf(request);
    const outcome = await withTransaction(async (client) => {
      const current = await client.query(APPLICATION_SQL.current, [request.params.id, instituteId]);
      if (!current.rows[0]) return { status: 404 as const };
      const from = String(current.rows[0].review_status);
      if (from === parsed.data.action) return { status: 409 as const, code: 'NO_CHANGE', error: `This application is already ${REVIEW_WORDS[from] ?? from}.` };
      // An admit card ELTNOY already released stays valid until ELTNOY revokes it (A-06), so the application
      // cannot be un-verified underneath it. A draft card simply stops being releasable (the Super Admin release
      // only takes drafts of verified applications).
      if (from === 'verified') {
        const released = await client.query(APPLICATION_SQL.releasedCard, [request.params.id, instituteId]);
        if (released.rows[0]) return { status: 409 as const, code: 'ADMIT_CARD_RELEASED', error: 'ELTNOY has released an admit card for this application. Ask ELTNOY to revoke it before changing the review.' };
      }
      const { rows } = await client.query(APPLICATION_SQL.review, [request.params.id, instituteId, parsed.data.action, parsed.data.reason, from]);
      await client.query(APPLICATION_SQL.log, [randomUUID(), instituteId, request.params.id, parsed.data.action, parsed.data.targetField, parsed.data.reason]);
      await auditWorkspace(client, request, {
        action: 'workspace_application.reviewed', resourceId: request.params.id,
        metadata: { application_number: rows[0]?.application_number ? String(rows[0].application_number) : undefined, previous_status: from, new_status: parsed.data.action, reason_text: parsed.data.reason || undefined },
      });
      return { status: 200 as const, application: rows[0] };
    });
    if (outcome.status === 404) { sendNotFound(response, 'Application'); return; }
    if (outcome.status === 409) { response.status(409).json({ error: outcome.error, code: outcome.code }); return; }
    response.json({ application: outcome.application });
  }));

  // Applicants & Verification: one page of applications with the counts for the chosen examination. Search,
  // filters and paging run in the database; every query is scoped to the session Institute. Unknown query
  // parameters are refused.
  router.get('/center/applications/search', ...guards, requireCenterPermission('applications:read'), asyncRoute(async (request, response) => {
    const parsed = applicationSearchSchema.safeParse(request.query);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const instituteId = instituteIdOf(request);
    const q = parsed.data;
    if (q.examId !== 'all' && q.examId !== 'none' && !(await ownsRow('exam', q.examId, instituteId))) { sendNotFound(response, 'Examination'); return; }
    const scope = [instituteId, q.examId];
    const textPattern = q.search ? `%${likeEscape(q.search)}%` : null;
    // A mobile search matches the digits only, so "98765 43210" finds "+91 9876543210".
    const digits = q.search ? q.search.replace(/\D/g, '') : '';
    const mobilePattern = digits.length >= 4 ? `%${digits}%` : null;
    const filters = [...scope, q.status === 'all' ? null : q.status, q.payment === 'all' ? null : q.payment, textPattern, mobilePattern];
    const offset = (q.page - 1) * q.pageSize;
    const [pageRes, totalRes, countsRes] = await Promise.all([
      pool.query(`${APPLICATION_SEARCH_SQL.page} LIMIT ${q.pageSize} OFFSET ${offset}`, filters),
      pool.query(APPLICATION_SEARCH_SQL.total, filters),
      pool.query(APPLICATION_SEARCH_SQL.counts, scope),
    ]);
    response.json({
      applications: pageRes.rows, total: totalRes.rows[0]?.total ?? 0, page: q.page, pageSize: q.pageSize, counts: countsRes.rows[0],
    });
  }));

  // One application, for the details panel. Only what the Institute recorded; no document files exist.
  router.get('/center/applications/:id', ...guards, requireCenterPermission('applications:read'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) { sendNotFound(response, 'Application'); return; }
    const { rows } = await pool.query(APPLICATION_SEARCH_SQL.detail, [request.params.id, instituteIdOf(request)]);
    if (!rows[0]) { sendNotFound(response, 'Application'); return; }
    response.json({ application: rows[0] });
  }));

  router.get('/center/applications/:id/logs', ...guards, requireCenterPermission('applications:read'), asyncRoute(async (request, response) => {
    const instituteId = instituteIdOf(request);
    const { rows } = await pool.query(
      'SELECT * FROM institute_verification_logs WHERE institute_id = $1 AND application_id = $2 ORDER BY created_at DESC LIMIT 50',
      [instituteId, request.params.id],
    );
    response.json({ logs: rows });
  }));

  // -------------------------------------------------------------------------
  // Section 07: Payments & Fees – Financial Operations
  // -------------------------------------------------------------------------
  router.get('/center/payments', ...guards, requireCenterPermission('fees:read'), asyncRoute(async (request, response) => {
    const instituteId = instituteIdOf(request);
    const [txnsRes, refundsRes, summaryRes] = await Promise.all([
      pool.query(
        `SELECT t.*, e.title AS exam_title
         FROM institute_fee_transactions t
         LEFT JOIN institute_exams e ON e.id = t.exam_id
         WHERE t.institute_id = $1 ORDER BY t.created_at DESC LIMIT 200`,
        [instituteId],
      ),
      pool.query(
        `SELECT r.*, t.txn_ref, t.candidate_name
         FROM institute_fee_refunds r
         JOIN institute_fee_transactions t ON t.id = r.transaction_id
         WHERE r.institute_id = $1 ORDER BY r.created_at DESC LIMIT 100`,
        [instituteId],
      ),
      pool.query(
        `SELECT
           COALESCE(SUM(amount_paise) FILTER (WHERE status = 'successful'), 0)::text AS gross_paise,
           count(*) FILTER (WHERE status = 'successful')::int AS successful_count,
           count(*) FILTER (WHERE status IN ('initiated', 'pending', 'failed'))::int AS exception_count,
           count(*)::int AS total_count
         FROM institute_fee_transactions WHERE institute_id = $1`,
        [instituteId],
      ),
    ]);
    response.json({
      transactions: txnsRes.rows,
      refunds: refundsRes.rows,
      summary: summaryRes.rows[0],
    });
  }));

  // Payments & Fees (2026-11-29): read-only finance views for the session Institute. They only read what
  // exists: the wallet ledger (credits added by a Super Admin against a payment reference, debits recorded
  // when a Super Admin pays a withdrawal), withdrawal requests, fee transactions (nothing records them yet:
  // payments F-6 are not connected) and the fee status recorded on applications. Nothing here writes.
  router.get('/center/finance/overview', ...guards, requireCenterPermission('finance:read'), asyncRoute(async (request, response) => {
    const parsed = financeRangeSchema.safeParse(request.query);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const range = financeRange(parsed.data);
    if ('error' in range) { response.status(400).json({ error: range.error }); return; }
    const instituteId = instituteIdOf(request);
    const [wallet, period, trend, fees, applications, exams, recent] = await Promise.all([
      pool.query(FINANCE_SQL.wallet, [instituteId]),
      pool.query(FINANCE_SQL.period, [instituteId, range.from, range.to]),
      pool.query(FINANCE_SQL.trend, [instituteId, range.from, range.to]),
      pool.query(FINANCE_SQL.feeTransactions, [instituteId]),
      pool.query(FINANCE_SQL.applicationFees, [instituteId]),
      pool.query(FINANCE_SQL.examFees, [instituteId]),
      pool.query(`${FINANCE_SQL.ledger} LIMIT 5 OFFSET 0`, [instituteId, null, null, 'all']),
    ]);
    const w = wallet.rows[0];
    response.json({
      range,
      wallet: { ...w, available_paise: (BigInt(w.balance_paise) - BigInt(w.reserved_paise)).toString() },
      period: period.rows[0], trend: trend.rows, feeTransactions: fees.rows[0], applicationFees: applications.rows[0],
      exams: exams.rows, recentEntries: recent.rows,
    });
  }));

  router.get('/center/finance/ledger', ...guards, requireCenterPermission('finance:read'), asyncRoute(async (request, response) => {
    const parsed = financeRangeSchema.extend({
      type: z.enum(['all', 'credit', 'debit']).default('all'),
      page: z.coerce.number().int().min(1).max(100_000).default(1),
      pageSize: z.coerce.number().int().refine((value) => [10, 25, 50].includes(value), 'Page size must be 10, 25 or 50.').default(10),
    }).strict().safeParse(request.query);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const range = financeRange(parsed.data);
    if ('error' in range) { response.status(400).json({ error: range.error }); return; }
    const instituteId = instituteIdOf(request);
    const values = [instituteId, range.from, range.to, parsed.data.type];
    const [rows, total] = await Promise.all([
      pool.query(`${FINANCE_SQL.ledger} LIMIT ${parsed.data.pageSize} OFFSET ${(parsed.data.page - 1) * parsed.data.pageSize}`, values),
      pool.query(FINANCE_SQL.ledgerTotal, values),
    ]);
    response.json({ entries: rows.rows, total: total.rows[0]?.total ?? 0, page: parsed.data.page, pageSize: parsed.data.pageSize, range });
  }));

  router.get('/center/finance/withdrawals', ...guards, requireCenterPermission('finance:read'), asyncRoute(async (request, response) => {
    const parsed = z.object({
      status: z.enum(['all', 'pending', 'approved', 'paid', 'rejected']).default('all'),
      page: z.coerce.number().int().min(1).max(100_000).default(1),
      pageSize: z.coerce.number().int().refine((value) => [10, 25, 50].includes(value), 'Page size must be 10, 25 or 50.').default(10),
    }).strict().safeParse(request.query);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const instituteId = instituteIdOf(request);
    const values = [instituteId, parsed.data.status];
    const [rows, total, counts] = await Promise.all([
      pool.query(`${FINANCE_SQL.withdrawals} LIMIT ${parsed.data.pageSize} OFFSET ${(parsed.data.page - 1) * parsed.data.pageSize}`, values),
      pool.query(FINANCE_SQL.withdrawalsTotal, values),
      pool.query(FINANCE_SQL.withdrawalCounts, [instituteId]),
    ]);
    response.json({ withdrawals: rows.rows, total: total.rows[0]?.total ?? 0, page: parsed.data.page, pageSize: parsed.data.pageSize, counts: counts.rows[0] });
  }));

  router.post('/center/payments/refunds', ...guards, requireCenterPermission('finance:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({
      transactionId: z.string().uuid(),
      amountPaise: z.coerce.number().int().positive(),
      reason: z.string().trim().min(5).max(500),
    }).safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const instituteId = instituteIdOf(request);
    const txnRes = await pool.query(
      "SELECT id, amount_paise, status FROM institute_fee_transactions WHERE id = $1 AND institute_id = $2 AND status = 'successful'",
      [parsed.data.transactionId, instituteId],
    );
    if (!txnRes.rows[0]) {
      response.status(404).json({ error: 'Successful transaction not found.' });
      return;
    }
    if (BigInt(parsed.data.amountPaise) > BigInt(txnRes.rows[0].amount_paise)) {
      response.status(400).json({ error: 'Refund amount cannot exceed the original transaction amount.' });
      return;
    }
    const rows = await auditedQuery(request,
      `INSERT INTO institute_fee_refunds (id, institute_id, transaction_id, amount_paise, reason, status, requested_by)
       VALUES ($1,$2,$3,$4,$5,'requested',$2) RETURNING *`,
      [randomUUID(), instituteId, parsed.data.transactionId, parsed.data.amountPaise, parsed.data.reason],
      (row) => ({ action: 'workspace_refund.requested', resourceId: String(row.id), metadata: { amount_paise: parsed.data.amountPaise } }),
    );
    response.status(201).json({ refund: rows[0] });
  }));

  router.patch('/center/payments/refunds/:id', ...guards, requireCenterPermission('finance:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({ status: z.enum(['approved', 'rejected', 'processed']) }).strict().safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    // No money moves here and nobody independent approves (payments, F-6, are deferred): an Institute may only
    // withdraw its own request ('rejected'). Approving or marking a refund processed would record a refund
    // that never happened (review 2026-11-28).
    if (parsed.data.status !== 'rejected') {
      response.status(403).json({ error: 'Refunds cannot be approved or marked processed yet: no payment system returns the money. You can only withdraw the request.', code: 'REFUND_DECISION_NOT_AVAILABLE' });
      return;
    }
    const instituteId = instituteIdOf(request);
    const rows = await auditedQuery(request,
      `UPDATE institute_fee_refunds
       SET status = $3, approved_by = $2, updated_at = now()
       WHERE id = $1 AND institute_id = $2 AND status IN ('requested', 'approved')
       RETURNING *`,
      [request.params.id, instituteId, parsed.data.status],
      (row) => ({ action: 'workspace_refund.withdrawn', resourceId: String(row.id) }),
    );
    if (!rows[0]) {
      response.status(404).json({ error: 'Refund request not found or already finalized.' });
      return;
    }
    response.json({ refund: rows[0] });
  }));

  // -------------------------------------------------------------------------
  // Section 08: Admit Cards – Hall Ticket Operations
  // -------------------------------------------------------------------------
  router.get('/center/admit-cards', ...guards, requireCenterPermission('admit_cards:read'), asyncRoute(async (request, response) => {
    const instituteId = instituteIdOf(request);
    const [templatesRes, ticketsRes, eligibleRes] = await Promise.all([
      pool.query('SELECT * FROM institute_admit_card_templates WHERE institute_id = $1 ORDER BY updated_at DESC LIMIT 20', [instituteId]),
      pool.query(
        `SELECT h.*, e.title AS exam_title, e.exam_code
         FROM institute_hall_tickets h
         JOIN institute_exams e ON e.id = h.exam_id
         WHERE h.institute_id = $1 ORDER BY h.generated_at DESC LIMIT 200`,
        [instituteId],
      ),
      pool.query("SELECT count(*)::int AS eligible_count FROM institute_candidate_applications WHERE institute_id = $1 AND review_status = 'verified'", [instituteId]),
    ]);
    response.json({
      templates: templatesRes.rows,
      tickets: ticketsRes.rows,
      eligibleCount: eligibleRes.rows[0]?.eligible_count ?? 0,
    });
  }));

  // Admit Cards (2026-11-29): one examination's applications with their admit cards, counts per workflow state,
  // search and paging in the database, scoped to the session Institute. Read-only; generation stays
  // POST /center/admit-cards/generate and release stays with the Super Admin (D-02 / A-06).
  router.get('/center/admit-cards/search', ...guards, requireCenterPermission('admit_cards:read'), asyncRoute(async (request, response) => {
    const parsed = admitCardSearchSchema.safeParse(request.query);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const instituteId = instituteIdOf(request);
    const q = parsed.data;
    const { rows: examRows } = await pool.query(ADMIT_CARD_SQL.exam, [q.examId, instituteId]);
    if (!examRows[0]) { sendNotFound(response, 'Examination'); return; }
    const textPattern = q.search ? `%${likeEscape(q.search)}%` : null;
    const values = [instituteId, q.examId, q.tab, textPattern];
    const [pageRes, totalRes, countsRes, templateRes] = await Promise.all([
      pool.query(`${ADMIT_CARD_SQL.page} LIMIT ${q.pageSize} OFFSET ${(q.page - 1) * q.pageSize}`, values),
      pool.query(ADMIT_CARD_SQL.total, values),
      pool.query(ADMIT_CARD_SQL.counts, [instituteId, q.examId]),
      pool.query(ADMIT_CARD_SQL.template, [instituteId, q.examId]),
    ]);
    response.json({
      exam: examRows[0], template: templateRes.rows[0] ?? null, counts: countsRes.rows[0],
      rows: pageRes.rows, total: totalRes.rows[0]?.total ?? 0, page: q.page, pageSize: q.pageSize,
    });
  }));

  router.post('/center/admit-cards/templates', ...guards, requireCenterPermission('admit_cards:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({
      examId: z.string().uuid().optional().nullable(),
      templateName: z.string().trim().min(2).max(120),
      headerTitle: z.string().trim().max(160).default(''),
      instructions: z.string().trim().max(2000).default(''),
      showPhoto: z.boolean().default(true),
      showQr: z.boolean().default(true),
    }).safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const instituteId = instituteIdOf(request);
    if (!(await ownsRow('exam', parsed.data.examId, instituteId))) { sendNotFound(response, 'Examination'); return; }
    const rows = await auditedQuery(request,
      `INSERT INTO institute_admit_card_templates (id, institute_id, exam_id, template_name, header_title, instructions, show_photo, show_qr)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [randomUUID(), instituteId, parsed.data.examId ?? null, parsed.data.templateName, parsed.data.headerTitle, parsed.data.instructions, parsed.data.showPhoto, parsed.data.showQr],
      (row) => ({ action: 'workspace_admit_card_template.created', resourceId: String(row.id), metadata: { show_photo: row.show_photo === true, show_qr: row.show_qr === true } }),
    );
    response.status(201).json({ template: rows[0] });
  }));

  router.post('/center/admit-cards/generate', ...guards, requireCenterPermission('admit_cards:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({
      examId: z.string().uuid(),
      centerCode: z.string().trim().min(2).max(40),
      centerName: z.string().trim().min(2).max(150),
    }).safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const instituteId = instituteIdOf(request);
    const examRes = await pool.query('SELECT id, exam_code, exam_date, exam_time, lifecycle_status FROM institute_exams WHERE id = $1 AND institute_id = $2', [parsed.data.examId, instituteId]);
    const exam = examRes.rows[0];
    if (!exam) {
      response.status(404).json({ error: 'Examination not found.' });
      return;
    }
    if (CLOSED_EXAM_STATES.has(String(exam.lifecycle_status))) {
      sendExamClosed(response);
      return;
    }
    // One transaction under a per-exam lock: concurrent requests cannot interleave, seat numbers
    // continue from the cards already generated, and only rows actually inserted are counted. The
    // unique (exam_id, application_id) index is the database-level guarantee. Cards stay drafts
    // ('generated'); release is a Super Admin decision (D-02).
    const generated = await withTransaction(async (client) => {
      await client.query("SELECT pg_advisory_xact_lock(hashtext('eltnoy.hall_tickets:' || $1))", [exam.id]);
      const eligibleApps = await client.query(
        `SELECT a.id, a.candidate_name
         FROM institute_candidate_applications a
         WHERE a.institute_id = $1 AND a.exam_id = $2 AND a.review_status = 'verified'
           AND NOT EXISTS (SELECT 1 FROM institute_hall_tickets h WHERE h.application_id = a.id AND h.exam_id = $2)
         ORDER BY a.created_at, a.id`,
        [instituteId, exam.id],
      );
      const { rows: countRows } = await client.query('SELECT count(*)::int AS existing FROM institute_hall_tickets WHERE institute_id = $1 AND exam_id = $2', [instituteId, exam.id]);
      let seat = Number(countRows[0]?.existing ?? 0);
      let inserted = 0;
      for (const appRow of eligibleApps.rows) {
        const roll = `${String(exam.exam_code).slice(0, 6)}-${randomUUID().slice(0, 6).toUpperCase()}`;
        const qrHash = createHash('sha256').update(`${instituteId}:${exam.id}:${appRow.id}:${roll}`).digest('hex');
        const result = await client.query(
          `INSERT INTO institute_hall_tickets (id, institute_id, exam_id, application_id, roll_number, candidate_name, center_code, center_name, seat_number, exam_date, exam_time, qr_token_hash)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
           ON CONFLICT DO NOTHING`,
          [randomUUID(), instituteId, exam.id, appRow.id, roll, appRow.candidate_name, parsed.data.centerCode.toUpperCase(), parsed.data.centerName, `S-${seat + 1}`, exam.exam_date, exam.exam_time, qrHash],
        );
        if (result.rowCount === 1) {
          seat += 1;
          inserted += 1;
        }
      }
      if (inserted > 0) await auditWorkspace(client, request, { action: 'workspace_admit_cards.generated', resourceId: String(exam.id), metadata: { exam_code: String(exam.exam_code), row_count: inserted } });
      return inserted;
    });
    response.status(201).json({ generated });
  }));

  // D-02 / A-06: releasing or revoking an admit card is an official publication decision. Institutes
  // generate drafts (release_status 'generated'); the Super Admin releases. Kept as a route so the
  // existing route policy stays valid; it always refuses and changes nothing.
  router.patch('/center/admit-cards/:id/release', ...guards, requireCenterPermission('admit_cards:write'), asyncRoute(async (request, response) => {
    await auditPublicationRefused(request, 'admit_card', 'released', z.string().uuid().safeParse(request.params.id).success ? request.params.id : null);
    sendPublicationForbidden(response, 'admit card');
  }));

  // -------------------------------------------------------------------------
  // Section 09: Question Bank – Assessment Content Studio
  // -------------------------------------------------------------------------
  router.get('/center/questions', ...guards, requireCenterPermission('questions:read'), asyncRoute(async (request, response) => {
    const instituteId = instituteIdOf(request);
    const [qRes, bpRes] = await Promise.all([
      pool.query('SELECT * FROM institute_questions WHERE institute_id = $1 ORDER BY created_at DESC LIMIT 300', [instituteId]),
      pool.query('SELECT * FROM institute_paper_blueprints WHERE institute_id = $1 ORDER BY created_at DESC LIMIT 50', [instituteId]),
    ]);
    response.json({ questions: qRes.rows, blueprints: bpRes.rows });
  }));

  router.post('/center/questions', ...guards, requireCenterPermission('questions:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({
      subject: z.string().trim().min(2).max(80),
      topic: z.string().trim().max(120).default(''),
      difficulty: z.enum(['easy', 'medium', 'hard']).default('medium'),
      questionType: z.enum(['mcq', 'multi_select', 'true_false', 'descriptive']).default('mcq'),
      questionText: z.string().trim().min(3).max(4000),
      options: z.record(z.string().trim().min(1).max(10), z.string().trim().min(1).max(1000)).default({}),
      correctAnswer: z.string().trim().max(500).default(''),
      explanation: z.string().trim().max(2000).default(''),
      marks: z.coerce.number().positive().max(100).default(1),
      negativeMarks: z.coerce.number().min(0).max(100).default(0),
      tags: z.string().trim().max(200).default(''),
      submitForReview: z.boolean().optional(),
    }).strict().safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const d = parsed.data;
    const shapeError = questionShapeError(d.questionType, d.options, d.correctAnswer);
    if (shapeError) {
      response.status(400).json({ error: shapeError });
      return;
    }
    if (d.negativeMarks > d.marks) {
      response.status(400).json({ error: 'Negative marks cannot be more than the marks for the question.' });
      return;
    }
    const instituteId = instituteIdOf(request);
    const status = d.submitForReview ? 'in_review' : 'draft';
    const row = await withTransaction(async (client) => {
      const { rows } = await client.query(QUESTION_SQL.insert, [randomUUID(), instituteId, d.subject, d.topic, d.difficulty, d.questionType, d.questionText, JSON.stringify(d.options), d.correctAnswer, d.explanation, d.marks, d.negativeMarks, d.tags, status]);
      await client.query(QUESTION_EVENT_SQL, [randomUUID(), instituteId, rows[0].id, 'created', 'institute', '', 'draft', '']);
      if (status === 'in_review') await client.query(QUESTION_EVENT_SQL, [randomUUID(), instituteId, rows[0].id, 'submitted', 'institute', 'draft', 'in_review', '']);
      await auditWorkspace(client, request, { action: 'workspace_question.created', resourceId: String(rows[0].id), metadata: { question_type: String(rows[0].question_type), new_status: status } });
      return rows[0];
    });
    response.status(201).json({ question: row });
  }));

  router.patch('/center/questions/:id/moderate', ...guards, requireCenterPermission('questions:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({ status: z.enum(['draft', 'in_review', 'approved', 'rejected', 'archived']) }).strict().safeParse(request.body);
    const id = z.string().uuid().safeParse(request.params.id);
    if (!parsed.success || !id.success) {
      if (!parsed.success) sendValidationError(response, parsed.error);
      else response.status(400).json({ error: 'Invalid question id.' });
      return;
    }
    const instituteId = instituteIdOf(request);
    const to = parsed.data.status;
    // Approving and rejecting are ELTNOY decisions (Product Owner decision 2026-11-29); refused and recorded.
    if (to === 'approved' || to === 'rejected') {
      await auditPublicationRefused(request, 'question', to, id.data);
      sendPublicationForbidden(response, 'question approval and');
      return;
    }
    const current = await pool.query('SELECT moderation_status FROM institute_questions WHERE id = $1 AND institute_id = $2', [id.data, instituteId]);
    if (!current.rows[0]) { sendNotFound(response, 'Question'); return; }
    const from = String(current.rows[0].moderation_status);
    if (!isInstituteQuestionTransition(from, to)) {
      response.status(409).json({ error: `A question that is ${from.replace('_', ' ')} cannot be moved to ${to.replace('_', ' ')}.`, code: 'INVALID_TRANSITION' });
      return;
    }
    // Compare-and-set: a concurrent change (for example an ELTNOY decision) is reported, not overwritten.
    const row = await withTransaction(async (client) => {
      const { rows } = await client.query(QUESTION_SQL.move, [id.data, instituteId, to, from]);
      if (!rows[0]) return null;
      await client.query(QUESTION_EVENT_SQL, [randomUUID(), instituteId, id.data, instituteQuestionAction(from, to), 'institute', from, to, '']);
      await auditWorkspace(client, request, { action: 'workspace_question.moderated', resourceId: id.data, metadata: { previous_status: from, new_status: to } });
      return rows[0];
    });
    if (!row) {
      response.status(409).json({ error: 'This question changed while you were working. Reload and try again.', code: 'QUESTION_CHANGED' });
      return;
    }
    response.json({ question: row });
  }));

  // Question Bank (2026-11-29): server-side search and paging, one question with its history, editing a draft
  // or rejected question, bulk Institute moves, and recent activity. All scoped to the session Institute.
  router.get('/center/questions/search', ...guards, requireCenterPermission('questions:read'), asyncRoute(async (request, response) => {
    const parsed = questionSearchSchema.safeParse(request.query);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const q = parsed.data;
    if (q.from && q.to && q.from > q.to) { response.status(400).json({ error: 'The start date must be on or before the end date.' }); return; }
    const instituteId = instituteIdOf(request);
    const values = questionSearchValues(instituteId, q);
    const [rows, total, counts, subjects] = await Promise.all([
      pool.query(`${QUESTION_SQL.page} LIMIT ${q.pageSize} OFFSET ${(q.page - 1) * q.pageSize}`, values),
      pool.query(QUESTION_SQL.total, values),
      pool.query(QUESTION_SQL.counts, [instituteId]),
      pool.query(QUESTION_SQL.subjects, [instituteId]),
    ]);
    response.json({ questions: rows.rows, total: total.rows[0]?.total ?? 0, page: q.page, pageSize: q.pageSize, counts: counts.rows[0], subjects: subjects.rows.map((row) => row.subject) });
  }));

  router.get('/center/questions/activity', ...guards, requireCenterPermission('questions:read'), asyncRoute(async (request, response) => {
    const { rows } = await pool.query(QUESTION_SQL.activity, [instituteIdOf(request)]);
    response.json({ activity: rows });
  }));

  // Institute moves on many questions at once: all or nothing, only from the allowed statuses.
  router.post('/center/questions/bulk', ...guards, requireCenterPermission('questions:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({ questionIds: z.array(z.string().uuid()).min(1).max(200), action: z.enum(['submit', 'withdraw', 'archive']) }).strict().safeParse(request.body);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const d = parsed.data;
    if (new Set(d.questionIds).size !== d.questionIds.length) { response.status(400).json({ error: 'Each question can be listed once.' }); return; }
    const plan = BULK_QUESTION_MOVES[d.action];
    const instituteId = instituteIdOf(request);
    const moved = await withTransaction(async (client) => {
      const { rows } = await client.query(QUESTION_SQL.bulkMove, [instituteId, d.questionIds, plan.to, plan.from]);
      if (rows.length !== d.questionIds.length) throw new ReviewConflict();
      for (const row of rows) await client.query(QUESTION_EVENT_SQL, [randomUUID(), instituteId, row.id, instituteQuestionAction(String(row.previous_status), plan.to), 'institute', String(row.previous_status), plan.to, '']);
      await auditWorkspace(client, request, { action: 'workspace_question.bulk_moderated', resourceId: null, metadata: { new_status: plan.to, row_count: rows.length } });
      return rows.length;
    }).catch((error: unknown) => { if (error instanceof ReviewConflict) return null; throw error; });
    if (moved === null) {
      response.status(409).json({ error: `Some selected questions cannot be ${d.action === 'submit' ? 'submitted' : d.action === 'withdraw' ? 'withdrawn' : 'archived'} in their current status. Nothing was changed.`, code: 'QUESTIONS_NOT_ELIGIBLE' });
      return;
    }
    response.json({ moved });
  }));

  // Question Bank stage 2. Bulk add sends its rows as CSV, so all three sources share one check and one history.
  // "check" never writes; "save" imports every row or none, and records the attempt either way.
  const importBody = express.raw({ type: [WORKBOOK_MIME_TYPE, 'text/csv'], limit: '5mb' });
  router.post('/center/questions/import', ...guards, requireCenterPermission('questions:write'), importBody, asyncRoute(async (request, response) => {
    const parsed = questionImportQuerySchema.safeParse(request.query);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const q = parsed.data;
    const xlsx = q.source === 'xlsx';
    if (!Buffer.isBuffer(request.body) || request.body.length === 0 || !request.is(xlsx ? WORKBOOK_MIME_TYPE : 'text/csv')) {
      response.status(400).json({ error: xlsx ? 'Upload an Excel (.xlsx) file made from the template.' : 'Upload a CSV file made from the template.' });
      return;
    }
    let table: string[][];
    try {
      table = xlsx ? await readWorkbookTable(request.body, IMPORT_SHEET, IMPORT_MAX_ROWS) : parseCsv(new TextDecoder('utf-8', { fatal: true }).decode(request.body));
    } catch (error) {
      response.status(400).json({ error: error instanceof TypeError ? 'Save the CSV file as UTF-8 and try again.' : error instanceof Error ? error.message : 'The file could not be read.' });
      return;
    }
    const check = checkImportTable(table);
    if (check.fileError) { response.status(400).json({ error: check.fileError }); return; }
    const instituteId = instituteIdOf(request);
    const texts = (rows: typeof check.rows) => rows.flatMap((entry) => (entry.question ? [normalizeQuestionText(entry.question.questionText)] : []));
    const issues = [...check.issues];
    const existing = await pool.query(IMPORT_SQL.duplicates, [instituteId, texts(check.rows)]);
    markBankDuplicates(check.rows, new Set(existing.rows.map((row) => String(row.norm))), issues);
    const valid = check.rows.filter((entry) => entry.question);
    const status = q.submit === '1' ? 'in_review' : 'draft';

    if (q.mode === 'check') {
      response.json({
        total: check.rows.length, valid: valid.length, issueCount: issues.length, issues: issues.slice(0, 500),
        preview: valid.slice(0, 5).map((entry) => ({ row: entry.row, subject: entry.question!.subject, questionType: entry.question!.questionType, difficulty: entry.question!.difficulty, text: entry.question!.questionText.slice(0, 160) })),
      });
      return;
    }
    if (issues.length > 0) {
      const recorded = await withTransaction(async (client) => {
        const { rows } = await client.query(IMPORT_SQL.record, [randomUUID(), instituteId, q.source, q.fileName, 'failed', check.rows.length, 0, issues.length, JSON.stringify(issues.slice(0, 200)), false]);
        await auditWorkspace(client, request, { action: 'workspace_question.imported', resourceId: String(rows[0].id), metadata: { source: q.source, status: 'failed', row_count: check.rows.length, error_count: issues.length } });
        return rows[0];
      });
      response.status(422).json({ error: `${issues.length} problem${issues.length === 1 ? '' : 's'} found. Nothing was imported.`, code: 'IMPORT_HAS_ERRORS', importId: recorded.id, issueCount: issues.length, issues: issues.slice(0, 500) });
      return;
    }
    const result = await withTransaction(async (client) => {
      // One import at a time per Institute, then the bank is checked again so two imports cannot add the same text.
      await client.query(IMPORT_SQL.lock, [instituteId]);
      const again = await client.query(IMPORT_SQL.duplicates, [instituteId, texts(check.rows)]);
      if (again.rows.length > 0) return { conflict: again.rows.length };
      const importId = randomUUID();
      const { rows } = await client.query(IMPORT_SQL.record, [importId, instituteId, q.source, q.fileName, 'imported', valid.length, valid.length, 0, '[]', status === 'in_review']);
      for (const entry of valid) {
        const d = entry.question!;
        const created = await client.query(IMPORT_SQL.insertQuestion, [randomUUID(), instituteId, d.subject, d.topic, d.difficulty, d.questionType, d.questionText, JSON.stringify(d.options), d.correctAnswer, d.explanation, d.marks, d.negativeMarks, d.tags, status, importId]);
        const questionId = String(created.rows[0].id);
        await client.query(QUESTION_EVENT_SQL, [randomUUID(), instituteId, questionId, 'created', 'institute', '', 'draft', '']);
        if (status === 'in_review') await client.query(QUESTION_EVENT_SQL, [randomUUID(), instituteId, questionId, 'submitted', 'institute', 'draft', 'in_review', '']);
      }
      await auditWorkspace(client, request, { action: 'workspace_question.imported', resourceId: importId, metadata: { source: q.source, status: 'imported', row_count: valid.length, error_count: 0, new_status: status } });
      return { record: rows[0] };
    });
    if ('conflict' in result) {
      response.status(409).json({ error: 'Some of these questions were added to your bank a moment ago. Check the file again.', code: 'IMPORT_CHANGED' });
      return;
    }
    response.status(201).json({ import: result.record, imported: valid.length, status });
  }));

  router.get('/center/questions/import-template', ...guards, requireCenterPermission('questions:read'), asyncRoute(async (_request, response) => {
    const workbook = new ExcelJS.Workbook();
    addWorkbookSheet(workbook, IMPORT_SHEET, [...IMPORT_COLUMNS]);
    addWorkbookSheet(workbook, 'Instructions', ['column', 'what to enter'], IMPORT_COLUMN_HELP.map(([column, text]) => ({ column, 'what to enter': text })));
    const buffer = await workbook.xlsx.writeBuffer();
    response.type(WORKBOOK_MIME_TYPE);
    response.setHeader('Content-Disposition', 'attachment; filename="eltnoy-question-import-template.xlsx"');
    response.setHeader('Cache-Control', 'no-store');
    response.send(Buffer.from(buffer));
  }));

  router.get('/center/questions/imports', ...guards, requireCenterPermission('questions:read'), asyncRoute(async (request, response) => {
    const parsed = z.object({ page: z.coerce.number().int().min(1).max(10_000).default(1) }).strict().safeParse(request.query);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const instituteId = instituteIdOf(request);
    const pageSize = 10;
    const [rows, total] = await Promise.all([
      pool.query(IMPORT_SQL.page, [instituteId, pageSize, (parsed.data.page - 1) * pageSize]),
      pool.query(IMPORT_SQL.total, [instituteId]),
    ]);
    response.json({ imports: rows.rows, total: total.rows[0]?.total ?? 0, page: parsed.data.page, pageSize });
  }));

  router.get('/center/questions/imports/:id', ...guards, requireCenterPermission('questions:read'), asyncRoute(async (request, response) => {
    const id = z.string().uuid().safeParse(request.params.id);
    if (!id.success) { response.status(400).json({ error: 'Invalid import id.' }); return; }
    const { rows } = await pool.query(IMPORT_SQL.detail, [id.data, instituteIdOf(request)]);
    if (!rows[0]) { response.status(404).json({ error: 'Import not found.' }); return; }
    response.json({ import: rows[0] });
  }));

  // Question Bank stage 3: question sets. Only questions ELTNOY approved can be added (the database checks too).
  router.get('/center/question-sets', ...guards, requireCenterPermission('questions:read'), asyncRoute(async (request, response) => {
    const parsed = questionSetListSchema.safeParse(request.query);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const q = parsed.data;
    const instituteId = instituteIdOf(request);
    const pageSize = q.pageSize;
    const filters = [instituteId, q.search ? `%${likeEscape(q.search)}%` : null, q.status];
    const [rows, total, counts] = await Promise.all([
      pool.query(SET_SQL.page, [...filters, pageSize, (q.page - 1) * pageSize]),
      pool.query(SET_SQL.total, filters),
      pool.query(SET_SQL.counts, [instituteId]),
    ]);
    response.json({ sets: rows.rows, total: total.rows[0]?.total ?? 0, page: q.page, pageSize, counts: counts.rows[0] ?? { active: 0, archived: 0 } });
  }));

  router.post('/center/question-sets', ...guards, requireCenterPermission('questions:write'), asyncRoute(async (request, response) => {
    const parsed = questionSetBodySchema.safeParse(request.body);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    try {
      const row = await withTransaction(async (client) => {
        const { rows } = await client.query(SET_SQL.insert, [randomUUID(), instituteIdOf(request), parsed.data.name, parsed.data.description]);
        await auditWorkspace(client, request, { action: 'workspace_question_set.created', resourceId: String(rows[0].id) });
        return rows[0];
      });
      response.status(201).json({ set: row });
    } catch (error) {
      if (isUniqueViolation(error)) { response.status(409).json({ error: 'You already have a question set with this name.', code: 'DUPLICATE_SET_NAME' }); return; }
      throw error;
    }
  }));

  router.get('/center/question-sets/:id', ...guards, requireCenterPermission('questions:read'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) { sendNotFound(response, 'Question set'); return; }
    const instituteId = instituteIdOf(request);
    const { rows } = await pool.query(SET_SQL.one, [request.params.id, instituteId]);
    if (!rows[0]) { sendNotFound(response, 'Question set'); return; }
    const items = await pool.query(SET_SQL.items, [request.params.id, instituteId]);
    response.json({ set: rows[0], questions: items.rows });
  }));

  router.patch('/center/question-sets/:id', ...guards, requireCenterPermission('questions:write'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) { sendNotFound(response, 'Question set'); return; }
    const parsed = questionSetBodySchema.extend({ expectedVersion: z.number().int().min(1) }).strict().safeParse(request.body);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const d = parsed.data;
    try {
      const row = await withTransaction(async (client) => {
        const { rows } = await client.query(SET_SQL.update, [request.params.id, instituteIdOf(request), d.expectedVersion, d.name, d.description]);
        if (rows[0]) await auditWorkspace(client, request, { action: 'workspace_question_set.updated', resourceId: String(rows[0].id), metadata: { version: Number(rows[0].version) } });
        return rows[0];
      });
      if (!row) { response.status(409).json({ error: 'This question set changed or is archived. Reload it and try again.', code: 'SET_CHANGED' }); return; }
      response.json({ set: row });
    } catch (error) {
      if (isUniqueViolation(error)) { response.status(409).json({ error: 'You already have a question set with this name.', code: 'DUPLICATE_SET_NAME' }); return; }
      throw error;
    }
  }));

  router.post('/center/question-sets/:id/status', ...guards, requireCenterPermission('questions:write'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) { sendNotFound(response, 'Question set'); return; }
    const parsed = z.object({ status: z.enum(['active', 'archived']), expectedVersion: z.number().int().min(1) }).strict().safeParse(request.body);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const from = parsed.data.status === 'archived' ? 'active' : 'archived';
    const row = await withTransaction(async (client) => {
      const { rows } = await client.query(SET_SQL.status, [request.params.id, instituteIdOf(request), parsed.data.expectedVersion, parsed.data.status, from]);
      if (rows[0]) await auditWorkspace(client, request, { action: 'workspace_question_set.status_changed', resourceId: String(rows[0].id), metadata: { previous_status: from, new_status: parsed.data.status } });
      return rows[0];
    });
    if (!row) { response.status(409).json({ error: 'This question set changed since you opened it. Reload it and try again.', code: 'SET_CHANGED' }); return; }
    response.json({ set: row });
  }));

  // Add questions: every chosen question must be the Institute's and approved by ELTNOY, or nothing is added.
  // Questions already in the set are skipped and reported.
  router.post('/center/question-sets/:id/questions', ...guards, requireCenterPermission('questions:write'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) { sendNotFound(response, 'Question set'); return; }
    const parsed = z.object({ questionIds: questionIdList }).strict().safeParse(request.body);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const ids = parsed.data.questionIds;
    const instituteId = instituteIdOf(request);
    type Outcome = { status: number; body: Record<string, unknown> };
    const outcome = await withTransaction(async (client): Promise<Outcome> => {
      const { rows: sets } = await client.query(SET_SQL.lock, [request.params.id, instituteId]);
      if (!sets[0]) return { status: 404, body: { error: 'Question set not found.' } };
      if (sets[0].status !== 'active') return { status: 409, body: { error: 'Restore this question set before changing it.', code: 'SET_ARCHIVED' } };
      const { rows: found } = await client.query(SET_SQL.candidates, [instituteId, ids]);
      if (found.length !== ids.length) return { status: 404, body: { error: 'One or more questions were not found.' } };
      const notApproved = found.filter((row) => row.moderation_status !== 'approved').map((row) => String(row.question_number));
      if (notApproved.length) return { status: 409, body: { error: `Only questions approved by ELTNOY can be added. Not approved: ${notApproved.slice(0, 10).join(', ')}${notApproved.length > 10 ? ' …' : ''}.`, code: 'QUESTION_NOT_APPROVED' } };
      const members = new Set((await client.query(SET_SQL.members, [request.params.id, instituteId])).rows.map((row) => String(row.question_id)));
      const fresh = ids.filter((id) => !members.has(id));
      if (members.size + fresh.length > QUESTION_SET_MAX) return { status: 409, body: { error: `A question set can hold at most ${QUESTION_SET_MAX} questions; this one has ${members.size}.`, code: 'SET_FULL' } };
      if (fresh.length === 0) return { status: 200, body: { added: 0, alreadyInSet: ids.length, set: sets[0] } };
      const { rows: last } = await client.query(SET_SQL.nextPosition, [request.params.id, instituteId]);
      const added = await client.query(SET_SQL.add, [request.params.id, instituteId, Number(last[0]?.last ?? 0), fresh]);
      if (added.rows.length !== fresh.length) throw new Error('question set insert count mismatch');
      const { rows: bumped } = await client.query(SET_SQL.bump, [request.params.id, instituteId]);
      await auditWorkspace(client, request, { action: 'workspace_question_set.questions_changed', resourceId: String(request.params.id), metadata: { change: 'added', row_count: fresh.length, question_count: members.size + fresh.length } });
      return { status: 200, body: { added: fresh.length, alreadyInSet: ids.length - fresh.length, set: bumped[0] } };
    });
    response.status(outcome.status).json(outcome.body);
  }));

  router.post('/center/question-sets/:id/questions/remove', ...guards, requireCenterPermission('questions:write'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) { sendNotFound(response, 'Question set'); return; }
    const parsed = z.object({ questionIds: questionIdList }).strict().safeParse(request.body);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const instituteId = instituteIdOf(request);
    type Outcome = { status: number; body: Record<string, unknown> };
    const outcome = await withTransaction(async (client): Promise<Outcome> => {
      const { rows: sets } = await client.query(SET_SQL.lock, [request.params.id, instituteId]);
      if (!sets[0]) return { status: 404, body: { error: 'Question set not found.' } };
      if (sets[0].status !== 'active') return { status: 409, body: { error: 'Restore this question set before changing it.', code: 'SET_ARCHIVED' } };
      const removed = await client.query(SET_SQL.remove, [request.params.id, instituteId, parsed.data.questionIds]);
      if (removed.rows.length === 0) return { status: 409, body: { error: 'None of these questions are in the set any more. Reload it.', code: 'SET_CHANGED' } };
      const { rows: bumped } = await client.query(SET_SQL.bump, [request.params.id, instituteId]);
      const remaining = (await client.query(SET_SQL.members, [request.params.id, instituteId])).rows.length;
      await auditWorkspace(client, request, { action: 'workspace_question_set.questions_changed', resourceId: String(request.params.id), metadata: { change: 'removed', row_count: removed.rows.length, question_count: remaining } });
      return { status: 200, body: { removed: removed.rows.length, set: bumped[0] } };
    });
    response.status(outcome.status).json(outcome.body);
  }));

  // Question Bank stage 4: section-based papers from question sets. Builds are immutable snapshots of approved
  // questions; the answer key is read on its own route and every reading is recorded. Not sent to ELTNOY (F-5).
  const checkPlanSets = async (instituteId: string, sections: readonly PaperSection[]): Promise<string | null> => {
    const ids = [...new Set(sections.map((section) => section.setId))];
    const { rows } = await pool.query(PAPER_SQL.ownSets, [instituteId, ids]);
    if (rows.length !== ids.length) return 'One or more question sets were not found.';
    const archived = rows.filter((row) => row.status !== 'active').map((row) => String(row.name));
    return archived.length ? `Restore these question sets first: ${archived.join(', ')}.` : null;
  };

  router.get('/center/papers', ...guards, requireCenterPermission('exams:read'), asyncRoute(async (request, response) => {
    const parsed = z.object({ search: z.string().trim().max(100).default(''), status: z.enum(['all', 'draft', 'final']).default('all'), page: z.coerce.number().int().min(1).max(10_000).default(1) }).strict().safeParse(request.query);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const q = parsed.data;
    const instituteId = instituteIdOf(request);
    const filters = [instituteId, q.search ? `%${likeEscape(q.search)}%` : null, q.status];
    const [rows, total, counts] = await Promise.all([pool.query(PAPER_SQL.page, [...filters, 10, (q.page - 1) * 10]), pool.query(PAPER_SQL.total, filters), pool.query(PAPER_SQL.counts, [instituteId])]);
    response.json({ papers: rows.rows, total: total.rows[0]?.total ?? 0, page: q.page, pageSize: 10, counts: counts.rows[0] ?? { draft: 0, final: 0 } });
  }));

  router.post('/center/papers', ...guards, requireCenterPermission('questions:write'), asyncRoute(async (request, response) => {
    const parsed = sectionPaperSchema.safeParse(request.body);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const d = parsed.data;
    const instituteId = instituteIdOf(request);
    if (!(await ownsRow('exam', d.examId, instituteId))) { sendNotFound(response, 'Examination'); return; }
    const setProblem = await checkPlanSets(instituteId, d.sections);
    if (setProblem) { response.status(409).json({ error: setProblem, code: 'SET_UNAVAILABLE' }); return; }
    const row = await withTransaction(async (client) => {
      const { rows } = await client.query(PAPER_SQL.insert, [randomUUID(), instituteId, d.examId, d.title, d.durationMinutes, d.instructions, JSON.stringify(d.sections)]);
      await auditWorkspace(client, request, { action: 'workspace_section_paper.created', resourceId: String(rows[0].id), metadata: { section_count: d.sections.length } });
      return rows[0];
    });
    response.status(201).json({ paper: row });
  }));

  router.get('/center/papers/:id', ...guards, requireCenterPermission('papers:read'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) { sendNotFound(response, 'Paper'); return; }
    const instituteId = instituteIdOf(request);
    const { rows } = await pool.query(PAPER_SQL.one, [request.params.id, instituteId]);
    if (!rows[0]) { sendNotFound(response, 'Paper'); return; }
    const builds = await pool.query(PAPER_SQL.builds, [request.params.id, instituteId]);
    response.json({ paper: rows[0], builds: builds.rows });
  }));

  router.patch('/center/papers/:id', ...guards, requireCenterPermission('papers:write'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) { sendNotFound(response, 'Paper'); return; }
    const parsed = sectionPaperSchema.safeExtend({ expectedVersion: z.number().int().min(1) }).safeParse(request.body);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const d = parsed.data;
    const instituteId = instituteIdOf(request);
    if (!(await ownsRow('exam', d.examId, instituteId))) { sendNotFound(response, 'Examination'); return; }
    const setProblem = await checkPlanSets(instituteId, d.sections);
    if (setProblem) { response.status(409).json({ error: setProblem, code: 'SET_UNAVAILABLE' }); return; }
    const row = await withTransaction(async (client) => {
      const { rows } = await client.query(PAPER_SQL.update, [request.params.id, instituteId, d.expectedVersion, d.examId, d.title, d.durationMinutes, d.instructions, JSON.stringify(d.sections)]);
      if (rows[0]) await auditWorkspace(client, request, { action: 'workspace_section_paper.updated', resourceId: String(rows[0].id), metadata: { version: Number(rows[0].version), section_count: d.sections.length } });
      return rows[0];
    });
    if (!row) { response.status(409).json({ error: 'This paper changed or is final. Reload it and try again.', code: 'PAPER_CHANGED' }); return; }
    response.json({ paper: row });
  }));

  router.post('/center/papers/:id/builds', ...guards, requireCenterPermission('papers:write'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) { sendNotFound(response, 'Paper'); return; }
    const parsed = paperBuildSchema.safeParse(request.body);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const d = parsed.data;
    const instituteId = instituteIdOf(request);
    const seed = d.seed ?? randomUUID().slice(0, 8).toUpperCase();
    type Outcome = { status: number; body: Record<string, unknown> };
    const outcome = await withTransaction(async (client): Promise<Outcome> => {
      const { rows: papers } = await client.query(PAPER_SQL.lock, [request.params.id, instituteId]);
      const paper = papers[0];
      if (!paper) return { status: 404, body: { error: 'Paper not found.' } };
      if (paper.status !== 'draft') return { status: 409, body: { error: 'This paper is final. No new builds can be generated.', code: 'PAPER_FINAL' } };
      if (Number(paper.version) !== d.expectedVersion) return { status: 409, body: { error: 'The paper plan changed since you opened it. Reload it and try again.', code: 'PAPER_CHANGED' } };
      const sections = z.array(paperSectionSchema).parse(paper.sections_json);
      const setIds = [...new Set(sections.map((section) => section.setId))];
      const { rows: sets } = await client.query(PAPER_SQL.ownSets, [instituteId, setIds]);
      const archived = sets.filter((row) => row.status !== 'active').map((row) => String(row.name));
      if (sets.length !== setIds.length || archived.length) return { status: 409, body: { error: archived.length ? `Restore these question sets first: ${archived.join(', ')}.` : 'A question set in this plan no longer exists.', code: 'SET_UNAVAILABLE' } };
      const { rows: pool_ } = await client.query(PAPER_SQL.pool, [instituteId, setIds]);
      const selection = selectSectionQuestions(pool_.map((row) => ({ id: String(row.id), setId: String(row.set_id), difficulty: String(row.difficulty) })), sections, seed);
      if (!selection.ok) return { status: 400, body: { error: selection.error, code: 'NOT_ENOUGH_QUESTIONS' } };
      const byId = new Map(pool_.map((row) => [String(row.id), row]));
      const snapshots = selection.picks.map((pick, index) => {
        const section = sections[pick.section];
        const snap = snapshotQuestion(byId.get(pick.id)!, index + 1, section.name);
        if (section.marksEach !== undefined) { snap.question.marks = section.marksEach; snap.question.negativeMarks = section.negativeEach ?? 0; }
        return snap;
      });
      if (snapshots.length > 500) return { status: 400, body: { error: `This plan selects ${snapshots.length} questions; a paper can hold at most 500.`, code: 'TOO_MANY_QUESTIONS' } };
      const totalMarks = Math.round(snapshots.reduce((sum, item) => sum + item.question.marks, 0) * 100) / 100;
      if (d.expectedTotalMarks !== undefined && Math.abs(totalMarks - d.expectedTotalMarks) > 0.001) return { status: 400, body: { error: `The selected questions total ${totalMarks} marks, not ${d.expectedTotalMarks}.`, code: 'MARKS_MISMATCH' } };
      const { rows: next } = await client.query(PAPER_SQL.nextBuild, [request.params.id, instituteId]);
      const buildNumber = Number(next[0].next);
      const sectionTotals = sections.map((section) => {
        const own = snapshots.filter((item) => item.question.section === section.name);
        return { name: section.name, questions: own.length, marks: Math.round(own.reduce((sum, item) => sum + item.question.marks, 0) * 100) / 100 };
      });
      const rules = { sections, seed, title: String(paper.title), instructions: String(paper.instructions), sectionTotals };
      const { rows } = await client.query(PAPER_SQL.insertBuild, [randomUUID(), instituteId, request.params.id, buildNumber, Number(paper.version), seed, JSON.stringify(rules),
        JSON.stringify(snapshots.map((item) => item.question)), JSON.stringify(snapshots.map((item) => item.answer)), snapshots.length, totalMarks, Number(paper.duration_minutes)]);
      await auditWorkspace(client, request, { action: 'workspace_section_paper.build_generated', resourceId: String(request.params.id), metadata: { build_number: buildNumber, question_count: snapshots.length } });
      return { status: 201, body: { build: { ...rows[0], total_marks: totalMarks, sectionTotals } } };
    });
    response.status(outcome.status).json(outcome.body);
  }));

  router.get('/center/papers/:id/builds/:buildId', ...guards, requireCenterPermission('papers:read'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success || !z.string().uuid().safeParse(request.params.buildId).success) { sendNotFound(response, 'Paper build'); return; }
    const { rows } = await pool.query(PAPER_SQL.build, [request.params.buildId, request.params.id, instituteIdOf(request)]);
    if (!rows[0]) { sendNotFound(response, 'Paper build'); return; }
    response.json({ build: rows[0] });
  }));

  router.get('/center/papers/:id/builds/:buildId/answer-key', ...guards, requireCenterPermission('papers:read'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success || !z.string().uuid().safeParse(request.params.buildId).success) { sendNotFound(response, 'Paper build'); return; }
    const key = await withTransaction(async (client) => {
      const { rows } = await client.query(PAPER_SQL.answerKey, [request.params.buildId, request.params.id, instituteIdOf(request)]);
      if (!rows[0]) return null;
      await auditWorkspace(client, request, { action: 'workspace_section_paper.answer_key_viewed', resourceId: String(request.params.id), metadata: { build_number: Number(rows[0].build_number) } });
      return rows[0];
    });
    if (!key) { sendNotFound(response, 'Paper build'); return; }
    response.set('Cache-Control', 'no-store');
    response.json({ buildNumber: key.build_number, answerKey: key.answer_key_json });
  }));

  // Finalize one build: the build and the paper become final together; no more edits or builds. Not a publication.
  router.post('/center/papers/:id/builds/:buildId/finalize', ...guards, requireCenterPermission('papers:write'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success || !z.string().uuid().safeParse(request.params.buildId).success) { sendNotFound(response, 'Paper build'); return; }
    const instituteId = instituteIdOf(request);
    type Outcome = { status: number; body: Record<string, unknown> };
    try {
      const outcome = await withTransaction(async (client): Promise<Outcome> => {
        const { rows: papers } = await client.query(PAPER_SQL.lock, [request.params.id, instituteId]);
        if (!papers[0]) return { status: 404, body: { error: 'Paper not found.' } };
        if (papers[0].status !== 'draft') return { status: 409, body: { error: 'This paper is already final.', code: 'PAPER_FINAL' } };
        const { rows } = await client.query(PAPER_SQL.finalizeBuild, [request.params.buildId, request.params.id, instituteId]);
        if (!rows[0]) return { status: 404, body: { error: 'Paper build not found.' } };
        const { rows: paper } = await client.query(PAPER_SQL.finalizePaper, [request.params.id, instituteId]);
        if (!paper[0]) throw new Error('paper finalize did not change a row');
        await auditWorkspace(client, request, { action: 'workspace_section_paper.build_finalized', resourceId: String(request.params.id), metadata: { build_number: Number(rows[0].build_number) } });
        return { status: 200, body: { paper: paper[0], build: { id: rows[0].id, build_number: rows[0].build_number, status: 'final' } } };
      });
      response.status(outcome.status).json(outcome.body);
    } catch (error) {
      if (isUniqueViolation(error)) { response.status(409).json({ error: 'Another build of this paper is already final.', code: 'PAPER_FINAL' }); return; }
      throw error;
    }
  }));

  // Results & Records (universal module). D-02: Institutes prepare and submit record lists; ELTNOY Super Admins
  // approve, return or publish them (server/instituteWorkspaceAdmin.ts). Records change only while their list is a
  // draft or returned (also enforced by a trigger). Every write is audited with counts and statuses only.
  type Outcome_ = { status: number; body: Record<string, unknown> };
  const listEvent = (client: import('pg').PoolClient, instituteId: string, listId: string, action: string, from: string, to: string, count: number, detail = '') =>
    client.query(RECORD_SQL.event, [randomUUID(), instituteId, listId, action, 'institute', from, to, count, detail.slice(0, 500)]);
  const positiveArgs = () => [[...POSITIVE_OUTCOMES], [...NEGATIVE_OUTCOMES], [...PENDING_OUTCOMES]];
  /** Locks an editable list of this Institute inside a transaction, or says why it cannot change. */
  const lockEditableList = async (client: import('pg').PoolClient, listId: string, instituteId: string): Promise<{ list: Record<string, unknown> } | Outcome_> => {
    const { rows } = await client.query(RECORD_SQL.lock, [listId, instituteId]);
    if (!rows[0]) return { status: 404, body: { error: 'Record list not found.' } };
    if (!['draft', 'returned'].includes(String(rows[0].status))) return { status: 409, body: { error: 'This list is with ELTNOY or published. Records can change only while it is a draft or returned for correction.', code: 'LIST_LOCKED' } };
    return { list: rows[0] };
  };

  router.get('/center/records/summary', ...guards, requireCenterPermission('records:read'), asyncRoute(async (request, response) => {
    const parsed = z.object({ recordType: z.union([z.literal('all'), z.enum(RECORD_TYPES)]).default('all') }).strict().safeParse(request.query);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const instituteId = instituteIdOf(request);
    const [summary, lists, options] = await Promise.all([
      pool.query(RECORD_SQL.summary, [instituteId, parsed.data.recordType, ...positiveArgs()]),
      pool.query(RECORD_SQL.listCounts, [instituteId]),
      pool.query(RECORD_SQL.options, [instituteId]),
    ]);
    response.json({ summary: summary.rows[0], lists: lists.rows[0], options: options.rows[0] });
  }));

  router.get('/center/records', ...guards, requireCenterPermission('records:read'), asyncRoute(async (request, response) => {
    const parsed = recordSearchSchema.safeParse(request.query);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const q = parsed.data;
    const values = recordSearchValues(instituteIdOf(request), q);
    const [rows, total] = await Promise.all([pool.query(RECORD_SQL.page, [...values, q.pageSize, (q.page - 1) * q.pageSize]), pool.query(RECORD_SQL.total, values)]);
    response.json({ records: rows.rows, total: total.rows[0]?.total ?? 0, page: q.page, pageSize: q.pageSize });
  }));

  router.get('/center/records/import-template', ...guards, requireCenterPermission('records:read'), asyncRoute(async (request, response) => {
    const parsed = z.object({ type: z.enum(RECORD_TYPES) }).strict().safeParse(request.query);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const workbook = new ExcelJS.Workbook();
    addWorkbookSheet(workbook, RECORD_IMPORT_SHEET, importColumnsFor(parsed.data.type));
    addWorkbookSheet(workbook, 'Instructions', ['column', 'what to enter'], recordImportHelp(parsed.data.type).map(([column, text]) => ({ column, 'what to enter': text })));
    const buffer = await workbook.xlsx.writeBuffer();
    response.type(WORKBOOK_MIME_TYPE);
    response.setHeader('Content-Disposition', `attachment; filename="eltnoy-${parsed.data.type.replace(/_/g, '-')}-template.xlsx"`);
    response.setHeader('Cache-Control', 'no-store');
    response.send(Buffer.from(buffer));
  }));

  router.get('/center/records/history', ...guards, requireCenterPermission('records:read'), asyncRoute(async (request, response) => {
    const parsed = z.object({ listId: z.string().uuid().optional(), page: z.coerce.number().int().min(1).max(10_000).default(1) }).strict().safeParse(request.query);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const instituteId = instituteIdOf(request);
    const [rows, total] = await Promise.all([
      pool.query(RECORD_SQL.events, [instituteId, parsed.data.listId ?? null, 20, (parsed.data.page - 1) * 20]),
      pool.query(RECORD_SQL.eventsTotal, [instituteId, parsed.data.listId ?? null]),
    ]);
    response.json({ events: rows.rows, total: total.rows[0]?.total ?? 0, page: parsed.data.page, pageSize: 20 });
  }));

  router.get('/center/records/reports', ...guards, requireCenterPermission('reports:read'), asyncRoute(async (request, response) => {
    if (Object.keys(request.query ?? {}).length) { response.status(400).json({ error: 'This report takes no filters.' }); return; }
    const instituteId = instituteIdOf(request);
    const [positive, negative, pending] = positiveArgs();
    const [byType, bySession, byDepartment, merit, lists] = await Promise.all([
      pool.query(RECORD_SQL.reportByType, [instituteId, positive, negative, pending]),
      pool.query(RECORD_SQL.reportBySession, [instituteId, positive]),
      pool.query(RECORD_SQL.reportByDepartment, [instituteId, positive]),
      pool.query(RECORD_SQL.reportMerit, [instituteId]),
      pool.query(RECORD_SQL.listCounts, [instituteId]),
    ]);
    response.json({ byType: byType.rows, bySession: bySession.rows, byDepartment: byDepartment.rows, merit: merit.rows[0], lists: lists.rows[0] });
  }));

  router.get('/center/record-lists', ...guards, requireCenterPermission('records:read'), asyncRoute(async (request, response) => {
    const parsed = z.object({
      recordType: z.union([z.literal('all'), z.enum(RECORD_TYPES)]).default('all'),
      status: z.enum(['all', 'draft', 'submitted', 'returned', 'approved', 'published']).default('all'),
      search: z.string().trim().max(100).default(''),
      page: z.coerce.number().int().min(1).max(10_000).default(1),
      pageSize: z.coerce.number().int().refine((value) => [10, 50].includes(value), 'Page size must be 10 or 50.').default(10),
    }).strict().safeParse(request.query);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const q = parsed.data;
    const filters = [instituteIdOf(request), q.recordType, q.status, q.search ? `%${likeEscape(q.search)}%` : null];
    const [rows, total] = await Promise.all([pool.query(RECORD_SQL.lists, [...filters, q.pageSize, (q.page - 1) * q.pageSize]), pool.query(RECORD_SQL.listsTotal, filters)]);
    response.json({ lists: rows.rows, total: total.rows[0]?.total ?? 0, page: q.page, pageSize: q.pageSize });
  }));

  router.post('/center/record-lists', ...guards, requireCenterPermission('records:write'), asyncRoute(async (request, response) => {
    const parsed = recordListBodySchema.safeParse(request.body);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const d = parsed.data;
    const instituteId = instituteIdOf(request);
    if (d.examId && d.recordType !== 'examination_result') { response.status(400).json({ error: 'Only an examination result list can be linked to an examination.' }); return; }
    if (!(await ownsRow('exam', d.examId, instituteId))) { sendNotFound(response, 'Examination'); return; }
    try {
      const list = await withTransaction(async (client) => {
        const { rows } = await client.query(RECORD_SQL.insertList, [randomUUID(), instituteId, d.recordType, d.title, d.session, d.department, d.examId, d.eligibilityCriteria, d.description]);
        await listEvent(client, instituteId, String(rows[0].id), 'created', '', 'draft', 0);
        await auditWorkspace(client, request, { action: 'workspace_record_list.created', resourceId: String(rows[0].id), metadata: { record_type: d.recordType } });
        return rows[0];
      });
      response.status(201).json({ list });
    } catch (error) {
      if (isUniqueViolation(error)) { response.status(409).json({ error: DUPLICATE_MESSAGE[constraintOf(error)] ?? 'This list already exists.', code: 'DUPLICATE_LIST' }); return; }
      throw error;
    }
  }));

  router.get('/center/record-lists/:id', ...guards, requireCenterPermission('records:read'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) { sendNotFound(response, 'Record list'); return; }
    const instituteId = instituteIdOf(request);
    const { rows } = await pool.query(RECORD_SQL.list, [request.params.id, instituteId]);
    if (!rows[0]) { sendNotFound(response, 'Record list'); return; }
    const [merits, events] = await Promise.all([pool.query(RECORD_SQL.merits, [request.params.id, instituteId]), pool.query(RECORD_SQL.events, [instituteId, request.params.id, 50, 0])]);
    response.json({ list: rows[0], merits: merits.rows, events: events.rows });
  }));

  router.patch('/center/record-lists/:id', ...guards, requireCenterPermission('records:write'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) { sendNotFound(response, 'Record list'); return; }
    const parsed = recordListBodySchema.omit({ recordType: true }).extend({ expectedVersion: z.number().int().min(1) }).strict().safeParse(request.body);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const d = parsed.data;
    const instituteId = instituteIdOf(request);
    if (!(await ownsRow('exam', d.examId, instituteId))) { sendNotFound(response, 'Examination'); return; }
    try {
      const outcome = await withTransaction(async (client): Promise<Outcome_> => {
        const { rows: current } = await client.query(RECORD_SQL.lock, [request.params.id, instituteId]);
        if (!current[0]) return { status: 404, body: { error: 'Record list not found.' } };
        if (d.examId && current[0].record_type !== 'examination_result') return { status: 400, body: { error: 'Only an examination result list can be linked to an examination.' } };
        const { rows } = await client.query(RECORD_SQL.updateList, [request.params.id, instituteId, d.expectedVersion, d.title, d.session, d.department, d.examId, d.eligibilityCriteria, d.description]);
        if (!rows[0]) return { status: 409, body: { error: 'This list changed or is with ELTNOY. Reload it and try again.', code: 'LIST_CHANGED' } };
        await listEvent(client, instituteId, request.params.id, 'edited', String(rows[0].status), String(rows[0].status), 0);
        await auditWorkspace(client, request, { action: 'workspace_record_list.edited', resourceId: request.params.id, metadata: { version: Number(rows[0].version) } });
        return { status: 200, body: { list: rows[0] } };
      });
      response.status(outcome.status).json(outcome.body);
    } catch (error) {
      if (isUniqueViolation(error)) { response.status(409).json({ error: DUPLICATE_MESSAGE[constraintOf(error)] ?? 'This list already exists.', code: 'DUPLICATE_LIST' }); return; }
      throw error;
    }
  }));

  router.post('/center/record-lists/:id/records', ...guards, requireCenterPermission('records:write'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) { sendNotFound(response, 'Record list'); return; }
    const parsed = recordCreateSchema.safeParse(request.body);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const instituteId = instituteIdOf(request);
    try {
      const outcome = await withTransaction(async (client): Promise<Outcome_> => {
        const locked = await lockEditableList(client, request.params.id, instituteId);
        if (!('list' in locked)) return locked;
        const checked = checkRecordInput(locked.list.record_type as RecordType, parsed.data);
        if (!checked.value) return { status: 400, body: { error: checked.issues[0].message, issues: checked.issues } };
        const { rows } = await client.query(RECORD_SQL.insertRecord, [randomUUID(), instituteId, request.params.id, ...recordColumnValues(checked.value)]);
        const { rows: list } = await client.query(RECORD_SQL.bump, [request.params.id, instituteId]);
        await listEvent(client, instituteId, request.params.id, 'record_added', String(list[0].status), String(list[0].status), 1);
        await auditWorkspace(client, request, { action: 'workspace_record_list.records_changed', resourceId: request.params.id, metadata: { change: 'added', row_count: 1 } });
        return { status: 201, body: { recordId: rows[0].id, list: list[0] } };
      });
      response.status(outcome.status).json(outcome.body);
    } catch (error) {
      if (isUniqueViolation(error)) { response.status(409).json({ error: DUPLICATE_MESSAGE[constraintOf(error)] ?? 'This record is already in the list.', code: 'DUPLICATE_RECORD' }); return; }
      throw error;
    }
  }));

  router.patch('/center/record-lists/:id/records/:recordId', ...guards, requireCenterPermission('records:write'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success || !z.string().uuid().safeParse(request.params.recordId).success) { sendNotFound(response, 'Record'); return; }
    const parsed = recordEditSchema.safeParse(request.body);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const { expectedVersion, ...input } = parsed.data;
    const instituteId = instituteIdOf(request);
    try {
      const outcome = await withTransaction(async (client): Promise<Outcome_> => {
        const locked = await lockEditableList(client, request.params.id, instituteId);
        if (!('list' in locked)) return locked;
        const checked = checkRecordInput(locked.list.record_type as RecordType, input);
        if (!checked.value) return { status: 400, body: { error: checked.issues[0].message, issues: checked.issues } };
        const { rows } = await client.query(RECORD_SQL.updateRecord, [request.params.recordId, request.params.id, instituteId, expectedVersion, ...recordColumnValues(checked.value)]);
        if (!rows[0]) return { status: 409, body: { error: 'This record changed or was removed. Reload it and edit again.', code: 'RECORD_CHANGED' } };
        const { rows: list } = await client.query(RECORD_SQL.bump, [request.params.id, instituteId]);
        await listEvent(client, instituteId, request.params.id, 'record_edited', String(list[0].status), String(list[0].status), 1);
        await auditWorkspace(client, request, { action: 'workspace_record_list.records_changed', resourceId: request.params.id, metadata: { change: 'edited', row_count: 1 } });
        return { status: 200, body: { record: rows[0], list: list[0] } };
      });
      response.status(outcome.status).json(outcome.body);
    } catch (error) {
      if (isUniqueViolation(error)) { response.status(409).json({ error: DUPLICATE_MESSAGE[constraintOf(error)] ?? 'This record is already in the list.', code: 'DUPLICATE_RECORD' }); return; }
      throw error;
    }
  }));

  router.post('/center/record-lists/:id/records/remove', ...guards, requireCenterPermission('records:write'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) { sendNotFound(response, 'Record list'); return; }
    const parsed = z.object({ recordIds: z.array(z.string().uuid()).min(1).max(500).refine((ids) => new Set(ids).size === ids.length, 'A record is listed twice.') }).strict().safeParse(request.body);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const instituteId = instituteIdOf(request);
    const outcome = await withTransaction(async (client): Promise<Outcome_> => {
      const locked = await lockEditableList(client, request.params.id, instituteId);
      if (!('list' in locked)) return locked;
      const { rows } = await client.query(RECORD_SQL.removeRecords, [request.params.id, instituteId, parsed.data.recordIds]);
      if (rows.length !== parsed.data.recordIds.length) throw new RecordsChangedError();
      const { rows: list } = await client.query(RECORD_SQL.bump, [request.params.id, instituteId]);
      await listEvent(client, instituteId, request.params.id, 'records_removed', String(list[0].status), String(list[0].status), rows.length);
      await auditWorkspace(client, request, { action: 'workspace_record_list.records_changed', resourceId: request.params.id, metadata: { change: 'removed', row_count: rows.length } });
      return { status: 200, body: { removed: rows.length, list: list[0] } };
    }).catch((error) => { if (error instanceof RecordsChangedError) return { status: 409, body: { error: 'Some of these records were already removed. Nothing was changed; reload the list.', code: 'RECORDS_CHANGED' } }; throw error; });
    response.status(outcome.status).json(outcome.body);
  }));

  // Bulk import. "check" never writes. "save" imports every row, or, only when validOnly=1 is sent after the
  // Institute confirmed it, just the valid rows; the skipped rows are reported and counted in the history.
  const recordImportBody = express.raw({ type: [WORKBOOK_MIME_TYPE, 'text/csv'], limit: '5mb' });
  router.post('/center/record-lists/:id/import', ...guards, requireCenterPermission('records:write'), recordImportBody, asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) { sendNotFound(response, 'Record list'); return; }
    const parsed = z.object({
      mode: z.enum(['check', 'save']), source: z.enum(['csv', 'xlsx']),
      fileName: z.string().trim().max(120).regex(/^[^\\/<>:"|?*\u0000-\u001f]*$/, 'The file name has characters that are not allowed.').default(''),
      validOnly: z.enum(['0', '1']).default('0'),
    }).strict().safeParse(request.query);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const q = parsed.data;
    const xlsx = q.source === 'xlsx';
    if (!Buffer.isBuffer(request.body) || request.body.length === 0 || !request.is(xlsx ? WORKBOOK_MIME_TYPE : 'text/csv')) {
      response.status(400).json({ error: xlsx ? 'Upload an Excel (.xlsx) file made from the template.' : 'Upload a CSV file made from the template.' });
      return;
    }
    const instituteId = instituteIdOf(request);
    const { rows: lists } = await pool.query(RECORD_SQL.list, [request.params.id, instituteId]);
    if (!lists[0]) { sendNotFound(response, 'Record list'); return; }
    let table: string[][];
    try {
      table = xlsx ? await readWorkbookTable(request.body, RECORD_IMPORT_SHEET, RECORD_IMPORT_MAX_ROWS) : parseCsv(new TextDecoder('utf-8', { fatal: true }).decode(request.body));
    } catch (error) {
      response.status(400).json({ error: error instanceof TypeError ? 'Save the CSV file as UTF-8 and try again.' : error instanceof Error ? error.message : 'The file could not be read.' });
      return;
    }
    const type = lists[0].record_type as RecordType;
    const check = checkRecordTable(type, table);
    if (check.fileError) { response.status(400).json({ error: check.fileError }); return; }
    const existingKeys = async (client: { query: typeof pool.query }) => {
      const { rows } = await client.query(RECORD_SQL.identities, [request.params.id, instituteId]);
      return new Set(rows.flatMap((row) => [row.student_id && `s:${row.student_id}`, row.application_id && `a:${row.application_id}`, row.roll_number && `r:${row.roll_number}`].filter(Boolean) as string[]));
    };
    const issues = [...check.issues];
    markExistingRecords(check.rows, await existingKeys(pool), issues);
    const valid = check.rows.filter((entry) => entry.value);
    const invalidRows = new Set(issues.map((issue) => issue.row)).size;
    if (q.mode === 'check') {
      response.json({ total: check.rows.length, valid: valid.length, invalidRows, issueCount: issues.length, issues: issues.slice(0, 1000), preview: valid.slice(0, 5).map((entry) => ({ row: entry.row, name: entry.value!.candidateName, outcome: entry.value!.outcome })) });
      return;
    }
    if (issues.length > 0 && q.validOnly !== '1') {
      response.status(422).json({ error: `${invalidRows} row${invalidRows === 1 ? ' has' : 's have'} problems. Correct them, or confirm importing only the ${valid.length} valid row${valid.length === 1 ? '' : 's'}.`, code: 'IMPORT_HAS_ERRORS', issueCount: issues.length, issues: issues.slice(0, 1000) });
      return;
    }
    if (valid.length === 0) { response.status(422).json({ error: 'No row is valid. Nothing was imported.', code: 'IMPORT_HAS_ERRORS', issueCount: issues.length, issues: issues.slice(0, 1000) }); return; }
    try {
      const outcome = await withTransaction(async (client): Promise<Outcome_> => {
        const locked = await lockEditableList(client, request.params.id, instituteId);
        if (!('list' in locked)) return locked;
        const again = await existingKeys(client as unknown as { query: typeof pool.query });
        if (valid.some((entry) => recordIdentityKeys(entry.value!).some((key) => again.has(key)))) return { status: 409, body: { error: 'Records were added to this list meanwhile. Check the file again.', code: 'IMPORT_CHANGED' } };
        for (const entry of valid) await client.query(RECORD_SQL.insertRecord, [randomUUID(), instituteId, request.params.id, ...recordColumnValues(entry.value!)]);
        const { rows: list } = await client.query(RECORD_SQL.bump, [request.params.id, instituteId]);
        const skipped = check.rows.length - valid.length;
        await listEvent(client, instituteId, request.params.id, 'imported', String(list[0].status), String(list[0].status), valid.length, `${q.source.toUpperCase()}${q.fileName ? ` ${q.fileName}` : ''}: ${valid.length} imported${skipped ? `, ${skipped} skipped with problems` : ''}`);
        await auditWorkspace(client, request, { action: 'workspace_record_list.records_changed', resourceId: request.params.id, metadata: { change: 'imported', row_count: valid.length, skipped_count: skipped } });
        return { status: 201, body: { imported: valid.length, skipped, list: list[0], issues: issues.slice(0, 1000) } };
      });
      response.status(outcome.status).json(outcome.body);
    } catch (error) {
      if (isUniqueViolation(error)) { response.status(409).json({ error: 'Records were added to this list meanwhile. Check the file again.', code: 'IMPORT_CHANGED' }); return; }
      throw error;
    }
  }));

  // Merit order: by one criterion the type records; ties stay unresolved groups (ML-1, ML-2 are open). Each
  // generation is an append-only version tied to the list version it was made from.
  router.post('/center/record-lists/:id/merit', ...guards, requireCenterPermission('records:write'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) { sendNotFound(response, 'Record list'); return; }
    const parsed = z.object({ criterion: z.enum(['marks', 'percentage', 'score', 'selection_priority']), category: z.string().trim().max(40).default(''), expectedVersion: z.number().int().min(1) }).strict().safeParse(request.body);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const d = parsed.data;
    const instituteId = instituteIdOf(request);
    const outcome = await withTransaction(async (client): Promise<Outcome_> => {
      const locked = await lockEditableList(client, request.params.id, instituteId);
      if (!('list' in locked)) return locked;
      const list = locked.list;
      if (Number(list.version) !== d.expectedVersion) return { status: 409, body: { error: 'The list changed since you opened it. Reload it and try again.', code: 'LIST_CHANGED' } };
      if (!meritCriteriaFor(list.record_type as RecordType).includes(d.criterion as MeritCriterion)) return { status: 400, body: { error: 'This record type does not record that value, so it cannot be ordered by it.', code: 'CRITERION_NOT_RECORDED' } };
      const { rows } = await client.query(RECORD_SQL.meritSource, [request.params.id, instituteId, d.category || null]);
      if (rows.length === 0) return { status: 400, body: { error: d.category ? `No records in category ${d.category}.` : 'This list has no records yet.', code: 'NO_RECORDS' } };
      const ordered = orderForMerit(rows.map((row) => ({ id: String(row.id), name: String(row.candidate_name), value: row[d.criterion] === null ? null : Number(row[d.criterion]) })), d.criterion as MeritCriterion);
      if (ordered.entries.length === 0) return { status: 400, body: { error: 'No record has a value for this criterion, so nothing can be ordered.', code: 'NOTHING_TO_RANK' } };
      const byId = new Map(rows.map((row) => [String(row.id), row]));
      const entries = ordered.entries.map((entry) => { const row = byId.get(entry.id)!; return { ...entry, studentId: String(row.student_id), applicationId: String(row.application_id), category: String(row.category) }; });
      const tieGroups = new Set(entries.filter((entry) => entry.tie).map((entry) => entry.from)).size;
      const { rows: next } = await client.query(RECORD_SQL.nextMerit, [request.params.id, instituteId]);
      const { rows: merit } = await client.query(RECORD_SQL.insertMerit, [randomUUID(), instituteId, request.params.id, Number(next[0].next), d.criterion, d.category, Number(list.version), JSON.stringify(entries), JSON.stringify(ordered.unranked), entries.length, tieGroups]);
      await listEvent(client, instituteId, request.params.id, 'merit_generated', String(list.status), String(list.status), entries.length, `Merit order version ${next[0].next}: ${d.criterion}${d.category ? `, category ${d.category}` : ''}`);
      await auditWorkspace(client, request, { action: 'workspace_record_list.merit_generated', resourceId: request.params.id, metadata: { version: Number(next[0].next), row_count: entries.length, criterion: d.criterion } });
      return { status: 201, body: { merit: { ...merit[0], unranked_count: ordered.unranked.length } } };
    });
    response.status(outcome.status).json(outcome.body);
  }));

  router.get('/center/record-lists/:id/merit/:meritId', ...guards, requireCenterPermission('records:read'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success || !z.string().uuid().safeParse(request.params.meritId).success) { sendNotFound(response, 'Merit order'); return; }
    const { rows } = await pool.query(RECORD_SQL.merit, [request.params.meritId, request.params.id, instituteIdOf(request)]);
    if (!rows[0]) { sendNotFound(response, 'Merit order'); return; }
    response.json({ merit: rows[0] });
  }));

  // The Institute submits a list for ELTNOY review or withdraws it. Approving, returning and publishing are
  // ELTNOY decisions (D-02): asked for here, they are refused and recorded.
  router.post('/center/record-lists/:id/status', ...guards, requireCenterPermission('records:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({ status: z.enum(['submitted', 'draft', 'approved', 'returned', 'published']), expectedVersion: z.number().int().min(1), meritId: z.string().uuid().optional() }).strict().safeParse(request.body);
    const validId = z.string().uuid().safeParse(request.params.id).success;
    if (!parsed.success || !validId) { if (!parsed.success) sendValidationError(response, parsed.error); else sendNotFound(response, 'Record list'); return; }
    const d = parsed.data;
    if (d.status === 'approved' || d.status === 'returned' || d.status === 'published') {
      await auditPublicationRefused(request, 'record_list', d.status, request.params.id);
      sendPublicationForbidden(response, 'record');
      return;
    }
    const instituteId = instituteIdOf(request);
    const outcome = await withTransaction(async (client): Promise<Outcome_> => {
      const { rows: current } = await client.query(RECORD_SQL.lock, [request.params.id, instituteId]);
      if (!current[0]) return { status: 404, body: { error: 'Record list not found.' } };
      const list = current[0];
      const from = String(list.status);
      if (Number(list.version) !== d.expectedVersion) return { status: 409, body: { error: 'The list changed since you opened it. Reload it and try again.', code: 'LIST_CHANGED' } };
      const { rows: count } = await client.query(RECORD_SQL.identities, [request.params.id, instituteId]);
      if (d.status === 'submitted') {
        if (!['draft', 'returned'].includes(from)) return { status: 409, body: { error: 'Only a draft or returned list can be submitted.', code: 'LIST_LOCKED' } };
        if (count.length === 0) return { status: 400, body: { error: 'Add records before submitting the list.', code: 'NO_RECORDS' } };
        if (d.meritId) {
          const { rows: merit } = await client.query(RECORD_SQL.merit, [d.meritId, request.params.id, instituteId]);
          if (!merit[0]) return { status: 404, body: { error: 'Merit order not found.' } };
          if (Number(merit[0].list_version) !== Number(list.version)) return { status: 409, body: { error: 'The records changed after this merit order was generated. Generate it again before submitting.', code: 'MERIT_STALE' } };
        }
      } else if (from !== 'submitted') return { status: 409, body: { error: 'Only a submitted list can be withdrawn.', code: 'LIST_LOCKED' } };
      const { rows } = d.status === 'submitted'
        ? await client.query(RECORD_SQL.submit, [request.params.id, instituteId, d.expectedVersion, d.meritId ?? null])
        : await client.query(RECORD_SQL.withdraw, [request.params.id, instituteId, d.expectedVersion]);
      if (!rows[0]) return { status: 409, body: { error: 'The list changed since you opened it. Reload it and try again.', code: 'LIST_CHANGED' } };
      await listEvent(client, instituteId, request.params.id, d.status === 'submitted' ? 'submitted' : 'withdrawn', from, d.status, count.length);
      await auditWorkspace(client, request, { action: 'workspace_record_list.status_changed', resourceId: request.params.id, metadata: { previous_status: from, new_status: d.status, row_count: count.length } });
      return { status: 200, body: { list: rows[0] } };
    });
    response.status(outcome.status).json(outcome.body);
  }));

  // Export of a published list (the Institute's own official records); every export is recorded before data is sent.
  router.get('/center/record-lists/:id/export', ...guards, requireCenterPermission('records:read'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) { sendNotFound(response, 'Record list'); return; }
    if (Object.keys(request.query ?? {}).length) { response.status(400).json({ error: 'The export takes no options.' }); return; }
    const instituteId = instituteIdOf(request);
    const outcome = await withTransaction(async (client): Promise<Outcome_ | { csv: string; name: string }> => {
      const { rows: lists } = await client.query(RECORD_SQL.list, [request.params.id, instituteId]);
      if (!lists[0]) return { status: 404, body: { error: 'Record list not found.' } };
      if (lists[0].status !== 'published') return { status: 409, body: { error: 'Only a list ELTNOY has published can be exported.', code: 'NOT_PUBLISHED' } };
      const { rows } = await client.query(RECORD_SQL.records, [request.params.id, instituteId]);
      await client.query(RECORD_SQL.event, [randomUUID(), instituteId, request.params.id, 'exported', 'institute', 'published', 'published', rows.length, '']);
      await auditWorkspace(client, request, { action: 'workspace_record_list.exported', resourceId: request.params.id, metadata: { row_count: rows.length } });
      return { csv: recordsExportCsv(lists[0].record_type as RecordType, rows), name: `${String(lists[0].list_code)}.csv` };
    });
    if ('status' in outcome) { response.status(outcome.status).json(outcome.body); return; }
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader('Content-Disposition', `attachment; filename="${outcome.name}"`);
    response.setHeader('Cache-Control', 'no-store');
    response.send(`\uFEFF${outcome.csv}`);
  }));

  router.get('/center/record-lists/:id/records', ...guards, requireCenterPermission('records:read'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) { sendNotFound(response, 'Record list'); return; }
    if (Object.keys(request.query ?? {}).length) { response.status(400).json({ error: 'Use /center/records to search.' }); return; }
    const instituteId = instituteIdOf(request);
    const { rows: lists } = await pool.query(RECORD_SQL.list, [request.params.id, instituteId]);
    if (!lists[0]) { sendNotFound(response, 'Record list'); return; }
    const { rows } = await pool.query(RECORD_SQL.records, [request.params.id, instituteId]);
    response.json({ list: lists[0], records: rows });
  }));

  router.get('/center/questions/:id', ...guards, requireCenterPermission('questions:read'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) { sendNotFound(response, 'Question'); return; }
    const instituteId = instituteIdOf(request);
    const { rows } = await pool.query(QUESTION_SQL.detail, [request.params.id, instituteId]);
    if (!rows[0]) { sendNotFound(response, 'Question'); return; }
    const [events, blueprints, versions, sets, sectionBuilds] = await Promise.all([
      pool.query(QUESTION_SQL.events, [instituteId, request.params.id]),
      pool.query(QUESTION_SQL.inBlueprints, [instituteId, request.params.id]),
      pool.query(QUESTION_SQL.inPaperVersions, [instituteId, request.params.id]),
      pool.query(QUESTION_SQL.inSets, [instituteId, request.params.id]),
      pool.query(QUESTION_SQL.inSectionBuilds, [instituteId, request.params.id]),
    ]);
    response.json({ question: rows[0], events: events.rows, papers: [...sectionBuilds.rows, ...blueprints.rows, ...versions.rows], sets: sets.rows });
  }));

  // Edit a draft or rejected question (a rejected one returns to draft for correction). Tender questions keep
  // the tender's subject, type and marks. Compare-and-set on the version.
  router.patch('/center/questions/:id', ...guards, requireCenterPermission('questions:write'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) { sendNotFound(response, 'Question'); return; }
    const parsed = editQuestionSchema.safeParse(request.body);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const d = parsed.data;
    const shapeError = questionShapeError(d.questionType, d.options, d.correctAnswer);
    if (shapeError) { response.status(400).json({ error: shapeError }); return; }
    if (d.negativeMarks > d.marks) { response.status(400).json({ error: 'Negative marks cannot be more than the marks for the question.' }); return; }
    const instituteId = instituteIdOf(request);
    const { rows: currentRows } = await pool.query(QUESTION_SQL.detail, [request.params.id, instituteId]);
    const current = currentRows[0];
    if (!current) { sendNotFound(response, 'Question'); return; }
    const from = String(current.moderation_status);
    if (from !== 'draft' && from !== 'rejected') { response.status(409).json({ error: 'Only a draft or rejected question can be edited.', code: 'QUESTION_NOT_EDITABLE' }); return; }
    if (current.tender_id && (d.subject !== current.subject || d.questionType !== current.question_type || Number(d.marks) !== Number(current.marks) || Number(d.negativeMarks) !== Number(current.negative_marks))) {
      response.status(400).json({ error: 'A tender question keeps the tender’s subject, question type and marks.' });
      return;
    }
    try {
      const row = await withTransaction(async (client) => {
        const { rows } = await client.query(QUESTION_SQL.edit, [request.params.id, instituteId, from, d.expectedVersion, d.subject, d.topic, d.difficulty, d.questionType, d.questionText,
          JSON.stringify(d.options), d.correctAnswer, d.explanation, d.marks, d.negativeMarks, d.tags]);
        if (!rows[0]) return null;
        await client.query(QUESTION_EVENT_SQL, [randomUUID(), instituteId, request.params.id, 'edited', 'institute', from, 'draft', '']);
        await auditWorkspace(client, request, { action: 'workspace_question.edited', resourceId: String(request.params.id), metadata: { previous_status: from, version: Number(rows[0].version) } });
        return rows[0];
      });
      if (!row) { response.status(409).json({ error: 'This question changed since you opened it. Reload it and edit again.', code: 'QUESTION_CHANGED' }); return; }
      response.json({ question: row });
    } catch (error) {
      if (isUniqueViolation(error)) { response.status(409).json({ error: 'The same question text is already in this tender.', code: 'DUPLICATE_QUESTION' }); return; }
      throw error;
    }
  }));

  router.post('/center/paper-blueprints', ...guards, requireCenterPermission('papers:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({
      examId: z.string().uuid().optional().nullable(),
      title: z.string().trim().min(3).max(160),
      durationMinutes: z.coerce.number().int().min(10).max(600),
      questionIds: z.array(z.string().uuid()).min(1).max(200)
        .refine((ids) => new Set(ids).size === ids.length, 'A question can appear only once in a paper.'),
    }).strict().safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const instituteId = instituteIdOf(request);
    if (!(await ownsRow('exam', parsed.data.examId, instituteId))) { sendNotFound(response, 'Examination'); return; }
    const qRes = await pool.query(
      "SELECT id, marks FROM institute_questions WHERE institute_id = $1 AND id = ANY($2::text[]) AND moderation_status = 'approved'",
      [instituteId, parsed.data.questionIds],
    );
    if (qRes.rows.length !== parsed.data.questionIds.length) {
      response.status(400).json({ error: 'Only approved questions belonging to your institute can enter a paper blueprint.' });
      return;
    }
    const totalMarks = qRes.rows.reduce((sum, row) => sum + Number(row.marks), 0);
    const rows = await auditedQuery(request,
      `INSERT INTO institute_paper_blueprints (id, institute_id, exam_id, title, total_marks, duration_minutes, question_ids_json)
       VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb) RETURNING *`,
      [randomUUID(), instituteId, parsed.data.examId ?? null, parsed.data.title, totalMarks, parsed.data.durationMinutes, JSON.stringify(parsed.data.questionIds)],
      (row) => ({ action: 'workspace_paper.created', resourceId: String(row.id), metadata: { question_count: parsed.data.questionIds.length, duration_minutes: intOrNone(row.duration_minutes) } }),
    );
    response.status(201).json({ blueprint: rows[0] });
  }));

  router.post('/center/paper-blueprints/:id/lock', ...guards, requireCenterPermission('papers:write'), asyncRoute(async (request, response) => {
    if (!z.string().uuid().safeParse(request.params.id).success) {
      response.status(400).json({ error: 'Invalid blueprint id.' });
      return;
    }
    const instituteId = instituteIdOf(request);
    const rows = await auditedQuery(request,
      `UPDATE institute_paper_blueprints
       SET is_locked = true, locked_by = $2, locked_at = now()
       WHERE id = $1 AND institute_id = $2 AND is_locked = false RETURNING *`,
      [request.params.id, instituteId],
      (row) => ({ action: 'workspace_paper.locked', resourceId: String(row.id), metadata: { question_count: Array.isArray(row.question_ids_json) ? row.question_ids_json.length : undefined } }),
    );
    if (!rows[0]) {
      response.status(404).json({ error: 'Unlocked blueprint not found.' });
      return;
    }
    response.json({ blueprint: rows[0] });
  }));

  // -------------------------------------------------------------------------
  // Section 10: CBT Exam Center
  // No route writes CBT sessions or incidents yet: online delivery of Institute exams (candidate attempts,
  // heartbeats, incident reporting) does not exist and needs a product decision. These two routes only read
  // and review what would be recorded, so the CBT screen keeps its "not connected" view.
  // -------------------------------------------------------------------------
  // -------------------------------------------------------------------------
  // Tender to Question Paper (2026-11-29). Institute-internal: tenders, questions entered against them by the
  // Institute account, review with the existing moderation states, and immutable paper versions generated from
  // approved questions. Nothing is sent to or published by ELTNOY from here (F-5).
  // -------------------------------------------------------------------------
  const uuidParam = z.string().uuid();
  const pageQuery = {
    page: z.coerce.number().int().min(1).max(100_000).default(1),
    pageSize: z.coerce.number().int().refine((value) => [10, 25, 50].includes(value), 'Page size must be 10, 25 or 50.').default(10),
  };

  async function loadTender(request: Request, response: Response): Promise<Record<string, unknown> | null> {
    if (!uuidParam.safeParse(request.params.id).success) { sendNotFound(response, 'Tender'); return null; }
    const { rows } = await pool.query(TENDER_SQL.one, [request.params.id, instituteIdOf(request)]);
    if (!rows[0]) { sendNotFound(response, 'Tender'); return null; }
    return rows[0];
  }

  router.get('/center/tenders', ...guards, requireCenterPermission('questions:read'), asyncRoute(async (request, response) => {
    const parsed = z.object({
      examId: z.union([z.literal('all'), z.string().uuid()]).default('all'),
      status: z.enum(['all', ...TENDER_STATUSES]).default('all'),
      search: z.string().trim().max(100).default(''),
      ...pageQuery,
    }).strict().safeParse(request.query);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const q = parsed.data;
    const instituteId = instituteIdOf(request);
    const values = [instituteId, q.examId, q.status, q.search ? `%${likeEscape(q.search)}%` : null];
    const [rows, total, counts] = await Promise.all([
      pool.query(`${TENDER_SQL.list} LIMIT ${q.pageSize} OFFSET ${(q.page - 1) * q.pageSize}`, values),
      pool.query(TENDER_SQL.listTotal, values),
      pool.query(TENDER_SQL.counts, [instituteId, q.examId]),
    ]);
    response.json({ tenders: rows.rows, total: total.rows[0]?.total ?? 0, page: q.page, pageSize: q.pageSize, counts: counts.rows[0] });
  }));

  router.post('/center/tenders', ...guards, requireCenterPermission('questions:write'), asyncRoute(async (request, response) => {
    const parsed = createTenderSchema.safeParse(request.body);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const d = parsed.data;
    const problem = tenderProblem(d);
    if (problem) { response.status(400).json({ error: problem }); return; }
    const instituteId = instituteIdOf(request);
    const { rows: examRows } = await pool.query('SELECT id, lifecycle_status FROM institute_exams WHERE id = $1 AND institute_id = $2', [d.examId, instituteId]);
    if (!examRows[0]) { sendNotFound(response, 'Examination'); return; }
    if (CLOSED_EXAM_STATES.has(String(examRows[0].lifecycle_status))) { sendExamClosed(response); return; }
    const created = await withTransaction(async (client) => {
      // One code sequence per Institute and year: TND-2027-001, TND-2027-002, ...
      const year = new Date(d.deadline).getUTCFullYear();
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`eltnoy.tenders:${instituteId}:${year}`]);
      const { rows: seq } = await client.query("SELECT count(*)::int + 1 AS next FROM institute_tenders WHERE institute_id = $1 AND tender_code LIKE $2", [instituteId, `TND-${year}-%`]);
      const code = `TND-${year}-${String(seq[0].next).padStart(3, '0')}`;
      const { rows } = await client.query(TENDER_SQL.insertTender, [randomUUID(), instituteId, d.examId, code, d.subject, d.questionType, d.requiredCount, d.easyCount, d.mediumCount, d.hardCount,
        d.marksPerQuestion, d.negativeMarks, d.deadline, d.topics, d.instructions, d.languages, d.setterRequirements]);
      await client.query(TENDER_SQL.event, [randomUUID(), instituteId, rows[0].id, 'created', '', 'draft', '']);
      await auditWorkspace(client, request, { action: 'workspace_tender.created', resourceId: String(rows[0].id), metadata: { tender_code: code, question_type: d.questionType, required_count: d.requiredCount } });
      return rows[0];
    });
    response.status(201).json({ tender: created });
  }));

  router.get('/center/tenders/:id', ...guards, requireCenterPermission('questions:read'), asyncRoute(async (request, response) => {
    const tender = await loadTender(request, response);
    if (!tender) return;
    const instituteId = instituteIdOf(request);
    const [events, counts, papers] = await Promise.all([
      pool.query(TENDER_SQL.events, [instituteId, tender.id]),
      pool.query(TENDER_SQL.questionCounts, [instituteId, tender.id]),
      pool.query(TENDER_SQL.papers, [instituteId, tender.id]),
    ]);
    response.json({ tender, events: events.rows, questionCounts: counts.rows[0], papers: papers.rows });
  }));

  // Edit while the tender is a draft only; compare-and-set on the version loaded.
  router.patch('/center/tenders/:id', ...guards, requireCenterPermission('questions:write'), asyncRoute(async (request, response) => {
    const parsed = updateTenderSchema.safeParse(request.body);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const d = parsed.data;
    const problem = tenderProblem(d);
    if (problem) { response.status(400).json({ error: problem }); return; }
    const tender = await loadTender(request, response);
    if (!tender) return;
    if (tender.status !== 'draft') { response.status(409).json({ error: 'Only a draft tender can be edited.', code: 'TENDER_NOT_EDITABLE' }); return; }
    const instituteId = instituteIdOf(request);
    const next: Record<string, unknown> = {
      subject: d.subject, question_type: d.questionType, required_count: d.requiredCount, easy_count: d.easyCount, medium_count: d.mediumCount, hard_count: d.hardCount,
      marks_per_question: Number(d.marksPerQuestion).toFixed(2), negative_marks: Number(d.negativeMarks).toFixed(2), topics: d.topics, instructions: d.instructions,
      setter_requirements: d.setterRequirements,
    };
    const changed = Object.keys(next).filter((key) => String(tender[key]) !== String(next[key]));
    if (Date.parse(String(tender.deadline instanceof Date ? (tender.deadline as Date).toISOString() : tender.deadline)) !== Date.parse(d.deadline)) changed.push('deadline');
    if (JSON.stringify(tender.languages) !== JSON.stringify(d.languages)) changed.push('languages');
    if (changed.length === 0) { response.json({ tender: { id: tender.id }, unchanged: true }); return; }
    const ok = await withTransaction(async (client) => {
      const { rows } = await client.query(TENDER_SQL.updateTender, [tender.id, instituteId, d.expectedUpdatedAt, d.subject, d.questionType, d.requiredCount, d.easyCount, d.mediumCount, d.hardCount,
        d.marksPerQuestion, d.negativeMarks, d.deadline, d.topics, d.instructions, d.languages, d.setterRequirements]);
      if (!rows[0]) return false;
      await client.query(TENDER_SQL.event, [randomUUID(), instituteId, tender.id, 'edited', 'draft', 'draft', changed.join(', ').slice(0, 500)]);
      await auditWorkspace(client, request, { action: 'workspace_tender.updated', resourceId: String(tender.id), metadata: { tender_code: String(tender.tender_code), changed_fields: changed } });
      return true;
    });
    if (!ok) { response.status(409).json({ error: 'The tender changed since you opened it. Reload it and make your changes again.', code: 'TENDER_CHANGED' }); return; }
    response.json({ tender: { id: tender.id }, changedFields: changed });
  }));

  router.post('/center/tenders/:id/transition', ...guards, requireCenterPermission('questions:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({ to: z.enum(['open', 'closed', 'cancelled']), reason: z.string().trim().max(500).default('') }).strict().safeParse(request.body);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const tender = await loadTender(request, response);
    if (!tender) return;
    const from = String(tender.status);
    const to = parsed.data.to;
    if (!(TENDER_TRANSITIONS[from] ?? []).includes(to)) { response.status(409).json({ error: `A ${from} tender cannot be ${to === 'open' ? 'opened' : to}.`, code: 'INVALID_TRANSITION' }); return; }
    if (to === 'cancelled' && parsed.data.reason.length < 5) { response.status(400).json({ error: 'Give a reason of at least 5 characters for cancelling.' }); return; }
    if (to === 'open' && Date.parse(String(tender.deadline instanceof Date ? (tender.deadline as Date).toISOString() : tender.deadline)) <= Date.now()) {
      response.status(409).json({ error: 'The submission deadline has passed. Edit the draft with a new deadline before opening it.', code: 'DEADLINE_PASSED' });
      return;
    }
    if (to === 'open' && CLOSED_EXAM_STATES.has(String(tender.exam_status))) { sendExamClosed(response); return; }
    const instituteId = instituteIdOf(request);
    const ok = await withTransaction(async (client) => {
      const { rows } = await client.query(TENDER_SQL.transition, [tender.id, instituteId, from, to, parsed.data.reason]);
      if (!rows[0]) return false;
      await client.query(TENDER_SQL.event, [randomUUID(), instituteId, tender.id, to === 'open' ? 'opened' : to, from, to, parsed.data.reason]);
      await auditWorkspace(client, request, { action: 'workspace_tender.status_changed', resourceId: String(tender.id), metadata: { tender_code: String(tender.tender_code), previous_status: from, new_status: to, reason_text: parsed.data.reason || undefined } });
      return true;
    });
    if (!ok) { response.status(409).json({ error: 'The tender changed while your request was processed. Reload and try again.', code: 'TENDER_CHANGED' }); return; }
    response.json({ tender: { id: tender.id, status: to } });
  }));

  router.get('/center/tenders/:id/questions', ...guards, requireCenterPermission('questions:read'), asyncRoute(async (request, response) => {
    const parsed = z.object({ status: z.enum(['all', 'in_review', 'approved', 'rejected', 'archived', 'draft']).default('all'), ...pageQuery }).strict().safeParse(request.query);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const tender = await loadTender(request, response);
    if (!tender) return;
    const instituteId = instituteIdOf(request);
    const values = [instituteId, tender.id, parsed.data.status];
    const [rows, total] = await Promise.all([
      pool.query(`${TENDER_SQL.questions} LIMIT ${parsed.data.pageSize} OFFSET ${(parsed.data.page - 1) * parsed.data.pageSize}`, values),
      pool.query(TENDER_SQL.questionsTotal, values),
    ]);
    response.json({ questions: rows.rows, total: total.rows[0]?.total ?? 0, page: parsed.data.page, pageSize: parsed.data.pageSize });
  }));

  // A question entered against an open tender, before its deadline. Subject, type and marks come from the tender.
  router.post('/center/tenders/:id/questions', ...guards, requireCenterPermission('questions:write'), asyncRoute(async (request, response) => {
    const parsed = tenderQuestionSchema.safeParse(request.body);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const d = parsed.data;
    const tender = await loadTender(request, response);
    if (!tender) return;
    if (tender.status !== 'open') { response.status(409).json({ error: 'Questions can be submitted only while the tender is open.', code: 'TENDER_NOT_OPEN' }); return; }
    const deadline = Date.parse(String(tender.deadline instanceof Date ? (tender.deadline as Date).toISOString() : tender.deadline));
    if (Date.now() > deadline) { response.status(409).json({ error: 'The submission deadline for this tender has passed.', code: 'DEADLINE_PASSED' }); return; }
    if (!(tender.languages as string[]).includes(d.language)) { response.status(400).json({ error: `This tender accepts questions in ${(tender.languages as string[]).join(', ')} only.` }); return; }
    if (Number(tender[`${d.difficulty}_count`]) === 0) { response.status(400).json({ error: `This tender does not ask for ${d.difficulty} questions.` }); return; }
    const shapeError = questionShapeError(String(tender.question_type), d.options, d.correctAnswer);
    if (shapeError) { response.status(400).json({ error: shapeError }); return; }
    const instituteId = instituteIdOf(request);
    try {
      const outcome = await withTransaction(async (client) => {
        await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`eltnoy.tender:${String(tender.id)}`]);
        // Re-read the status and count under the lock: a close or a burst of submissions cannot slip past.
        const { rows: state } = await client.query("SELECT status, (SELECT count(*) FROM institute_questions q WHERE q.tender_id = t.id AND q.moderation_status <> 'rejected')::int AS active FROM institute_tenders t WHERE t.id = $1 AND t.institute_id = $2", [tender.id, instituteId]);
        if (state[0]?.status !== 'open') return { status: 409 as const, code: 'TENDER_NOT_OPEN', error: 'Questions can be submitted only while the tender is open.' };
        if (Number(state[0].active) >= Number(tender.required_count) * 3) return { status: 409 as const, code: 'TENDER_FULL', error: 'This tender already has three times the required number of questions. Review them before adding more.' };
        const { rows } = await client.query(TENDER_SQL.insertQuestion, [randomUUID(), instituteId, tender.subject, d.topic, d.difficulty, tender.question_type, d.questionText,
          JSON.stringify(d.options), d.correctAnswer, d.explanation, tender.marks_per_question, tender.negative_marks, tender.id, d.language]);
        await client.query(QUESTION_EVENT_SQL, [randomUUID(), instituteId, rows[0].id, 'created', 'institute', '', 'draft', `Tender ${String(tender.tender_code)}`]);
        await client.query(QUESTION_EVENT_SQL, [randomUUID(), instituteId, rows[0].id, 'submitted', 'institute', 'draft', 'in_review', '']);
        await auditWorkspace(client, request, { action: 'workspace_tender.question_submitted', resourceId: String(rows[0].id), metadata: { tender_code: String(tender.tender_code), question_type: String(tender.question_type), difficulty: d.difficulty } });
        return { status: 201 as const, id: String(rows[0].id) };
      });
      if (outcome.status === 409) { response.status(409).json({ error: outcome.error, code: outcome.code }); return; }
      response.status(201).json({ question: { id: outcome.id, moderation_status: 'in_review' } });
    } catch (error) {
      if (isUniqueViolation(error)) { response.status(409).json({ error: 'This question has already been submitted for this tender.', code: 'DUPLICATE_QUESTION' }); return; }
      throw error;
    }
  }));

  // Reviewing tender questions is an ELTNOY decision (Product Owner decision 2026-11-29): they enter the
  // ELTNOY question review queue like any other question. Kept as a route so callers get a clear refusal.
  router.post('/center/tenders/:id/questions/review', ...guards, requireCenterPermission('questions:write'), asyncRoute(async (request, response) => {
    await auditPublicationRefused(request, 'question', 'approved', z.string().uuid().safeParse(request.params.id).success ? request.params.id : null);
    sendPublicationForbidden(response, 'question approval and');
  }));

  // Generate a new immutable paper version from the tender's approved questions.
  router.post('/center/tenders/:id/papers', ...guards, requireCenterPermission('questions:write'), asyncRoute(async (request, response) => {
    const parsed = paperRulesSchema.safeParse(request.body);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const d = parsed.data;
    const tender = await loadTender(request, response);
    if (!tender) return;
    if (tender.status === 'cancelled') { response.status(409).json({ error: 'This tender is cancelled.', code: 'TENDER_CANCELLED' }); return; }
    const instituteId = instituteIdOf(request);
    const seed = d.seed ?? randomUUID().slice(0, 8).toUpperCase();
    const outcome = await withTransaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`eltnoy.tender:${String(tender.id)}`]);
      const { rows: versionRows } = await client.query(TENDER_SQL.nextVersion, [instituteId, tender.id]);
      if (versionRows[0]?.has_final) return { status: 409 as const, code: 'PAPER_FINALIZED', error: 'A paper version is already final for this tender. No new versions can be generated.' };
      const { rows: approved } = await client.query(TENDER_SQL.approvedPool, [instituteId, tender.id]);
      const selection = selectPaperQuestions(approved.map((row) => ({ id: String(row.id), difficulty: String(row.difficulty), topic: String(row.topic ?? '') })), d.sections, seed);
      if (!selection.ok) return { status: 400 as const, code: 'NOT_ENOUGH_QUESTIONS', error: selection.error };
      const byId = new Map(approved.map((row) => [String(row.id), row]));
      const snapshots = selection.picks.map((pick, index) => snapshotQuestion(byId.get(pick.id)!, index + 1, pick.section));
      const totalMarks = Math.round(snapshots.reduce((sum, item) => sum + item.question.marks, 0) * 100) / 100;
      if (Math.abs(totalMarks - d.expectedTotalMarks) > 0.001) return { status: 400 as const, code: 'MARKS_MISMATCH', error: `The selected questions total ${totalMarks} marks, not ${d.expectedTotalMarks}.` };
      const version = Number(versionRows[0].next);
      const rules = { sections: d.sections, seed, instructions: d.instructions, expectedTotalMarks: d.expectedTotalMarks };
      const { rows } = await client.query(TENDER_SQL.insertPaper, [randomUUID(), instituteId, tender.id, version, d.title, JSON.stringify(rules),
        JSON.stringify(snapshots.map((item) => item.question)), JSON.stringify(snapshots.map((item) => item.answer)), snapshots.length, totalMarks, d.durationMinutes]);
      await client.query(TENDER_SQL.event, [randomUUID(), instituteId, tender.id, 'paper_generated', '', '', `Version ${version}: ${snapshots.length} questions, ${totalMarks} marks, seed ${seed}`]);
      await auditWorkspace(client, request, { action: 'workspace_paper.version_generated', resourceId: String(rows[0].id), metadata: { tender_code: String(tender.tender_code), version, question_count: snapshots.length } });
      return { status: 201 as const, paper: { ...rows[0], total_marks: totalMarks, question_count: snapshots.length, seed } };
    });
    if (outcome.status !== 201) { response.status(outcome.status).json({ error: outcome.error, code: outcome.code }); return; }
    response.status(201).json({ paper: outcome.paper });
  }));

  router.get('/center/tenders/:id/papers/:paperId', ...guards, requireCenterPermission('questions:read'), asyncRoute(async (request, response) => {
    const tender = await loadTender(request, response);
    if (!tender) return;
    if (!uuidParam.safeParse(request.params.paperId).success) { sendNotFound(response, 'Paper version'); return; }
    const { rows } = await pool.query(TENDER_SQL.paper, [request.params.paperId, instituteIdOf(request), tender.id]);
    if (!rows[0]) { sendNotFound(response, 'Paper version'); return; }
    response.json({ paper: rows[0] });
  }));

  // The answer key is read on its own route, and every reading is recorded (A-11).
  router.get('/center/tenders/:id/papers/:paperId/answer-key', ...guards, requireCenterPermission('questions:read'), asyncRoute(async (request, response) => {
    const tender = await loadTender(request, response);
    if (!tender) return;
    if (!uuidParam.safeParse(request.params.paperId).success) { sendNotFound(response, 'Paper version'); return; }
    const instituteId = instituteIdOf(request);
    const key = await withTransaction(async (client) => {
      const { rows } = await client.query(TENDER_SQL.answerKey, [request.params.paperId, instituteId, tender.id]);
      if (!rows[0]) return null;
      await auditWorkspace(client, request, { action: 'workspace_paper.answer_key_viewed', resourceId: request.params.paperId, metadata: { tender_code: String(tender.tender_code), version: Number(rows[0].version) } });
      return rows[0];
    });
    if (!key) { sendNotFound(response, 'Paper version'); return; }
    response.set('Cache-Control', 'no-store');
    response.json({ version: key.version, answerKey: key.answer_key_json });
  }));

  // Finalize one version inside the Institute (no further versions). Not a publication: F-5 is open.
  router.post('/center/tenders/:id/papers/:paperId/finalize', ...guards, requireCenterPermission('questions:write'), asyncRoute(async (request, response) => {
    const tender = await loadTender(request, response);
    if (!tender) return;
    if (!uuidParam.safeParse(request.params.paperId).success) { sendNotFound(response, 'Paper version'); return; }
    if (tender.status === 'cancelled') { response.status(409).json({ error: 'This tender is cancelled.', code: 'TENDER_CANCELLED' }); return; }
    const instituteId = instituteIdOf(request);
    try {
      const done = await withTransaction(async (client) => {
        const { rows } = await client.query(TENDER_SQL.finalize, [request.params.paperId, instituteId, tender.id]);
        if (!rows[0]) return null;
        await client.query(TENDER_SQL.event, [randomUUID(), instituteId, tender.id, 'paper_finalized', '', '', `Version ${rows[0].version}`]);
        await auditWorkspace(client, request, { action: 'workspace_paper.version_finalized', resourceId: request.params.paperId, metadata: { tender_code: String(tender.tender_code), version: Number(rows[0].version) } });
        return rows[0];
      });
      if (!done) { response.status(409).json({ error: 'This version is not a draft any more, or does not belong to this tender.', code: 'PAPER_NOT_DRAFT' }); return; }
      response.json({ paper: { id: done.id, version: done.version, status: 'final' } });
    } catch (error) {
      if (isUniqueViolation(error)) { response.status(409).json({ error: 'Another version of this paper is already final.', code: 'PAPER_FINALIZED' }); return; }
      throw error;
    }
  }));

  router.get('/center/cbt-sessions', ...guards, requireCenterPermission('cbt:read'), asyncRoute(async (request, response) => {
    const instituteId = instituteIdOf(request);
    const [sessionsRes, incidentsRes] = await Promise.all([
      pool.query('SELECT * FROM institute_cbt_sessions WHERE institute_id = $1 ORDER BY updated_at DESC LIMIT 200', [instituteId]),
      pool.query(
        `SELECT i.*, s.candidate_name, s.roll_number
         FROM institute_cbt_incidents i
         JOIN institute_cbt_sessions s ON s.id = i.session_id AND s.institute_id = i.institute_id
         WHERE i.institute_id = $1 ORDER BY i.created_at DESC LIMIT 100`,
        [instituteId],
      ),
    ]);
    // No "delivery health" figures: nothing measures CBT delivery, so none is reported.
    response.json({ sessions: sessionsRes.rows, incidents: incidentsRes.rows });
  }));

  router.post('/center/cbt-incidents/:id/review', ...guards, requireCenterPermission('cbt:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({
      reviewStatus: z.enum(['reviewed', 'escalated', 'dismissed']),
      reviewReason: z.string().trim().min(5).max(500),
    }).strict().safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    if (!z.string().uuid().safeParse(request.params.id).success) {
      response.status(400).json({ error: 'Invalid incident id.' });
      return;
    }
    const instituteId = instituteIdOf(request);
    // Only an open incident is decided, once: a later review cannot overwrite the earlier decision and reason.
    const rows = await auditedQuery(request,
      `UPDATE institute_cbt_incidents
       SET review_status = $3, review_reason = $4, reviewed_by = $2
       WHERE id = $1 AND institute_id = $2 AND review_status = 'open' RETURNING *`,
      [request.params.id, instituteId, parsed.data.reviewStatus, parsed.data.reviewReason],
      (row) => ({ action: 'workspace_cbt_incident.reviewed', resourceId: String(row.id), metadata: { review_status: parsed.data.reviewStatus, reason_text: parsed.data.reviewReason } }),
    );
    if (!rows[0]) {
      response.status(404).json({ error: 'Open incident not found. It may already have been reviewed.' });
      return;
    }
    response.json({ incident: rows[0] });
  }));

  // -------------------------------------------------------------------------
  // Section 11: Results & Merit List – Evaluation & Publishing
  // -------------------------------------------------------------------------
  router.get('/center/results', ...guards, requireCenterPermission('results:read'), asyncRoute(async (request, response) => {
    const instituteId = instituteIdOf(request);
    const [resultsRes, appealsRes] = await Promise.all([
      pool.query(
        `SELECT r.*, e.title AS exam_title, e.exam_code
         FROM institute_exam_results r
         JOIN institute_exams e ON e.id = r.exam_id
         WHERE r.institute_id = $1 ORDER BY r.percentage DESC, r.updated_at DESC LIMIT 300`,
        [instituteId],
      ),
      pool.query('SELECT * FROM institute_result_appeals WHERE institute_id = $1 ORDER BY created_at DESC LIMIT 100', [instituteId]),
    ]);
    response.json({ results: resultsRes.rows, appeals: appealsRes.rows });
  }));

  router.post('/center/results', ...guards, requireCenterPermission('results:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({
      examId: z.string().uuid(),
      rollNumber: z.string().trim().min(2).max(60),
      candidateName: z.string().trim().min(2).max(120),
      rawScore: z.coerce.number().min(-1000).max(10000),
      maxScore: z.coerce.number().positive().max(10000),
      qualifyingStatus: z.enum(['passed', 'failed', 'pending']).default('pending'),
    }).safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const d = parsed.data;
    const instituteId = instituteIdOf(request);
    if (d.rawScore > d.maxScore) {
      response.status(400).json({ error: 'Marks obtained cannot be more than the maximum marks.' });
      return;
    }
    const pct = Math.round((d.rawScore / d.maxScore) * 10000) / 100;
    // Tenant isolation: the exam must belong to this Institute (the INSERT ... SELECT writes nothing otherwise).
    // D-02 / A-16: a result already approved or published is never overwritten from here.
    const rows = await auditedQuery(request,
      `INSERT INTO institute_exam_results (id, institute_id, exam_id, roll_number, candidate_name, raw_score, max_score, percentage, qualifying_status, evaluation_status)
       SELECT $1, e.institute_id, e.id, $4, $5, $6, $7, $8, $9, 'evaluated'
         FROM institute_exams e WHERE e.id = $3 AND e.institute_id = $2 AND e.lifecycle_status NOT IN ('cancelled', 'archived')
       ON CONFLICT (institute_id, exam_id, roll_number) DO UPDATE SET
         candidate_name = EXCLUDED.candidate_name,
         raw_score = EXCLUDED.raw_score, max_score = EXCLUDED.max_score, percentage = EXCLUDED.percentage,
         qualifying_status = EXCLUDED.qualifying_status, evaluation_status = 'evaluated', version = institute_exam_results.version + 1, updated_at = now()
         WHERE institute_exam_results.evaluation_status NOT IN ('approved', 'published')
       RETURNING *, (xmax = 0) AS inserted`,
      [randomUUID(), instituteId, d.examId, d.rollNumber.toUpperCase(), d.candidateName, d.rawScore, d.maxScore, pct, d.qualifyingStatus],
      (row) => ({ action: 'workspace_results.written', resourceId: String(row.id), metadata: { roll_number: String(row.roll_number), version: intOrNone(row.version), corrected: row.inserted === false } }),
    );
    if (!rows[0]) {
      const { rows: exists } = await pool.query('SELECT lifecycle_status FROM institute_exams WHERE id = $1 AND institute_id = $2', [d.examId, instituteId]);
      if (!exists[0]) {
        response.status(404).json({ error: 'Examination not found.' });
        return;
      }
      if (CLOSED_EXAM_STATES.has(String(exists[0].lifecycle_status))) {
        sendExamClosed(response);
        return;
      }
      response.status(409).json({ error: 'This result is already approved or published. Corrections go through the ELTNOY Super Admin.', code: 'RESULT_LOCKED' });
      return;
    }
    const { inserted, ...result } = rows[0] as Record<string, unknown> & { inserted: boolean };
    response.status(inserted ? 201 : 200).json({ result, corrected: !inserted });
  }));

  router.patch('/center/results/:id/status', ...guards, requireCenterPermission('results:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({
      evaluationStatus: z.enum(['moderated', 'approved', 'published']),
    }).safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    // D-02 / A-04: approval and publication are Super Admin decisions.
    if (OFFICIAL_RESULT_STATUSES.has(parsed.data.evaluationStatus)) {
      await auditPublicationRefused(request, 'result', parsed.data.evaluationStatus, z.string().uuid().safeParse(request.params.id).success ? request.params.id : null);
      sendPublicationForbidden(response, 'result');
      return;
    }
    const instituteId = instituteIdOf(request);
    // An Institute may mark its own evaluated result as moderated (ready for review), never touch an
    // approved or published one.
    const rows = await auditedQuery(request,
      `UPDATE institute_exam_results
       SET evaluation_status = $3, updated_at = now()
       WHERE id = $1 AND institute_id = $2 AND evaluation_status IN ('pending', 'evaluated', 'moderated') RETURNING *`,
      [request.params.id, instituteId, parsed.data.evaluationStatus],
      (row) => ({ action: 'workspace_results.marked_ready', resourceId: String(row.id), metadata: { roll_number: String(row.roll_number), new_status: parsed.data.evaluationStatus } }),
    );
    if (!rows[0]) {
      response.status(404).json({ error: 'Result record not found, or it is already approved or published.' });
      return;
    }
    response.json({ result: rows[0] });
  }));

  // -------------------------------------------------------------------------
  // Section 12: Reports & Analytics – Business Intelligence
  // -------------------------------------------------------------------------
  router.get('/center/reports/saved', ...guards, requireCenterPermission('reports:read'), asyncRoute(async (request, response) => {
    const instituteId = instituteIdOf(request);
    const { rows } = await pool.query(
      'SELECT * FROM institute_saved_reports WHERE institute_id = $1 ORDER BY created_at DESC LIMIT 50',
      [instituteId],
    );
    response.json({ reports: rows });
  }));

  router.post('/center/reports/preview', ...guards, requireCenterPermission('reports:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({ dataset: z.enum(REPORT_DATASETS) }).strict().safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const instituteId = instituteIdOf(request);
    // One row more than shown tells the screen honestly that older rows were left out.
    const { rows } = await pool.query(REPORT_SQL[parsed.data.dataset], [instituteId, REPORT_ROW_LIMIT + 1]);
    response.json({
      dataset: parsed.data.dataset,
      generatedAt: new Date().toISOString(),
      rowCount: Math.min(rows.length, REPORT_ROW_LIMIT),
      truncated: rows.length > REPORT_ROW_LIMIT,
      rows: rows.slice(0, REPORT_ROW_LIMIT),
    });
  }));
  router.post('/center/reports/saved', ...guards, requireCenterPermission('reports:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({
      name: z.string().trim().min(3).max(160),
      dataset: z.enum(REPORT_DATASETS),
      outputFormat: z.enum(['csv', 'json']).default('csv'),
    }).safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const instituteId = instituteIdOf(request);
    const rows = await auditedQuery(request,
      `INSERT INTO institute_saved_reports (id, institute_id, name, dataset, output_format, created_by)
       VALUES ($1,$2,$3,$4,$5,$2) RETURNING *`,
      [randomUUID(), instituteId, parsed.data.name, parsed.data.dataset, parsed.data.outputFormat],
      (row) => ({ action: 'workspace_report.saved', resourceId: String(row.id), metadata: { dataset: String(row.dataset), output_format: String(row.output_format) } }),
    );
    response.status(201).json({ report: rows[0] });
  }));

  // Section 13 (Staff & Roles audit log) has no Institute route: A-12 keeps audit reads with the Super Admin,
  // and whether an Institute may see its own activity log is open (C-03). Removed at integration (2026-11-28).

  // -------------------------------------------------------------------------
  // Section 14: Exam Attendance Management
  // -------------------------------------------------------------------------
  router.get('/center/attendance', ...guards, requireCenterPermission('attendance:read'), asyncRoute(async (request, response) => {
    const instituteId = instituteIdOf(request);
    const { rows } = await pool.query(
      'SELECT * FROM institute_attendance_logs WHERE institute_id = $1 ORDER BY created_at DESC LIMIT 300',
      [instituteId],
    );
    response.json({ records: rows });
  }));

  // Marks for the Institute's own examinations: always a new, permanent row with a reason. The examination must be
  // the Institute's; when it has admit cards, the roll number must be on one (and the name comes from it); the centre
  // is the main centre or one of the Institute's active branches; re-marking the identical current status is refused.
  router.post('/center/attendance/mark', ...guards, requireCenterPermission('attendance:write'), asyncRoute(async (request, response) => {
    const parsed = attendanceMarkSchema.safeParse(request.body);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const d = parsed.data;
    if (d.reason.length < 3) { response.status(400).json({ error: 'A reason is required for manual attendance marking.' }); return; }
    const instituteId = instituteIdOf(request);
    type Outcome = { status: number; body: Record<string, unknown> };
    const outcome = await withTransaction(async (client): Promise<Outcome> => {
      const { rows: exams } = await client.query(ATTENDANCE_SQL.exam, [d.examId, instituteId]);
      if (!exams[0]) return { status: 404, body: { error: 'Examination not found.' } };
      if (CLOSED_EXAM_STATES.has(String(exams[0].lifecycle_status))) return { status: 409, body: { error: 'This examination is cancelled or archived; attendance cannot be marked.', code: 'EXAM_CLOSED' } };
      if (d.centerName !== MAIN_CENTRE) {
        const { rows: centres } = await client.query(ATTENDANCE_SQL.centres, [instituteId]);
        if (!centres.some((centre) => centre.name === d.centerName)) return { status: 400, body: { error: 'Choose your main centre or one of your active branches as the centre.', code: 'UNKNOWN_CENTRE' } };
      }
      await client.query(ATTENDANCE_SQL.lock, [instituteId, d.examId, d.rollNumber]);
      let candidateName = d.candidateName;
      const { rows: count } = await client.query(ATTENDANCE_SQL.ticketCount, [instituteId, d.examId]);
      if (Number(count[0].n) > 0) {
        const { rows: ticket } = await client.query(ATTENDANCE_SQL.ticket, [instituteId, d.examId, d.rollNumber]);
        if (!ticket[0]) return { status: 404, body: { error: 'No admit card of this examination has that roll number.', code: 'UNKNOWN_ROLL' } };
        candidateName = String(ticket[0].candidate_name);
      }
      const { rows: current } = await client.query(ATTENDANCE_SQL.current, [instituteId, d.examId, d.rollNumber]);
      if (current[0] && current[0].status === d.status && current[0].center_name === d.centerName && current[0].session_name === d.sessionName) {
        return { status: 409, body: { error: `This candidate is already marked ${d.status} for this centre and session. Nothing was recorded.`, code: 'ALREADY_CURRENT' } };
      }
      const { rows } = await client.query(ATTENDANCE_SQL.insert, [randomUUID(), instituteId, d.examId, d.rollNumber, candidateName, d.centerName, d.sessionName, d.status, d.reason]);
      await auditWorkspace(client, request, { action: 'workspace_attendance.marked', resourceId: String(rows[0].id), metadata: { exam_code: String(exams[0].exam_code), status: d.status, reason_text: d.reason } });
      return { status: 201, body: { record: rows[0], replaced: current[0] ? String(current[0].status) : null } };
    });
    response.status(outcome.status).json(outcome.body);
  }));

  const attendanceFilters = (instituteId: string, q: z.infer<typeof attendanceFilterSchema>) => {
    const range = q.academicYear ? academicYearRange(q.academicYear) : null;
    return [instituteId, q.examId ?? null, range?.[0] ?? null, range?.[1] ?? null];
  };
  router.get('/center/attendance/overview', ...guards, requireCenterPermission('attendance:read'), asyncRoute(async (request, response) => {
    const parsed = attendanceFilterSchema.safeParse(request.query);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const instituteId = instituteIdOf(request);
    const filters = attendanceFilters(instituteId, parsed.data);
    const [totals, trend, byCentre, bySession, byExam, recent, years, centres] = await Promise.all([
      pool.query(ATTENDANCE_SQL.totals, filters), pool.query(ATTENDANCE_SQL.trend, filters), pool.query(ATTENDANCE_SQL.byCentre, filters),
      pool.query(ATTENDANCE_SQL.bySession, filters), pool.query(ATTENDANCE_SQL.byExam, filters), pool.query(ATTENDANCE_SQL.recent, [instituteId, parsed.data.examId ?? null]),
      pool.query(ATTENDANCE_SQL.years, [instituteId]), pool.query(ATTENDANCE_SQL.centres, [instituteId]),
    ]);
    response.json({
      totals: totals.rows[0], trend: [...trend.rows].reverse(), byCentre: byCentre.rows, bySession: bySession.rows, byExam: byExam.rows, recent: recent.rows,
      academicYears: years.rows.map((row) => `${row.start_year}-${String((Number(row.start_year) + 1) % 100).padStart(2, '0')}`),
      centres: [{ name: MAIN_CENTRE, code: '', city: '', main: true }, ...centres.rows.map((row) => ({ ...row, main: false }))], sessions: ATTENDANCE_SESSIONS,
    });
  }));

  router.get('/center/attendance/records', ...guards, requireCenterPermission('attendance:read'), asyncRoute(async (request, response) => {
    const parsed = attendanceFilterSchema.extend({
      view: z.enum(['current', 'history']).default('current'), search: z.string().trim().max(100).default(''),
      status: z.union([z.literal('all'), z.enum(ATTENDANCE_STATUSES)]).default('all'), centre: z.string().trim().max(150).optional(), session: z.enum(ATTENDANCE_SESSIONS).optional(),
      page: z.coerce.number().int().min(1).max(100_000).default(1),
      pageSize: z.coerce.number().int().refine((value) => [10, 25, 50].includes(value), 'Page size must be 10, 25 or 50.').default(10),
    }).strict().safeParse(request.query);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const q = parsed.data;
    const values = [...attendanceFilters(instituteIdOf(request), q), q.view, q.search ? `%${likeEscape(q.search)}%` : null, q.status, q.centre || null, q.session ?? null];
    const [rows, total] = await Promise.all([pool.query(ATTENDANCE_SQL.records, [...values, q.pageSize, (q.page - 1) * q.pageSize]), pool.query(ATTENDANCE_SQL.recordsTotal, values)]);
    response.json({ records: rows.rows, total: total.rows[0]?.total ?? 0, page: q.page, pageSize: q.pageSize, view: q.view });
  }));

  router.get('/center/attendance/candidate', ...guards, requireCenterPermission('attendance:read'), asyncRoute(async (request, response) => {
    const parsed = z.object({ examId: z.string().uuid(), rollNumber: attendanceMarkSchema.shape.rollNumber }).strict().safeParse(request.query);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const instituteId = instituteIdOf(request);
    const { rows: exams } = await pool.query(ATTENDANCE_SQL.exam, [parsed.data.examId, instituteId]);
    if (!exams[0]) { sendNotFound(response, 'Examination'); return; }
    const [count, ticket, current] = await Promise.all([
      pool.query(ATTENDANCE_SQL.ticketCount, [instituteId, parsed.data.examId]), pool.query(ATTENDANCE_SQL.ticket, [instituteId, parsed.data.examId, parsed.data.rollNumber]),
      pool.query(ATTENDANCE_SQL.current, [instituteId, parsed.data.examId, parsed.data.rollNumber]),
    ]);
    response.json({ examHasAdmitCards: Number(count.rows[0].n) > 0, admitCard: ticket.rows[0] ?? null, current: current.rows[0] ?? null });
  }));

  router.get('/center/attendance/export', ...guards, requireCenterPermission('attendance:read'), asyncRoute(async (request, response) => {
    const parsed = attendanceFilterSchema.safeParse(request.query);
    if (!parsed.success) { sendValidationError(response, parsed.error); return; }
    const instituteId = instituteIdOf(request);
    const csv = await withTransaction(async (client) => {
      const { rows } = await client.query(ATTENDANCE_SQL.export, attendanceFilters(instituteId, parsed.data));
      await auditWorkspace(client, request, { action: 'workspace_attendance.exported', resourceId: parsed.data.examId ?? null, metadata: { row_count: rows.length, exam_code: parsed.data.examId ? String(rows[0]?.exam_code ?? '') || undefined : undefined } });
      return toCsv([['roll_number', 'candidate_name', 'exam_code', 'centre', 'session', 'status', 'reason', 'marked_at'],
        ...rows.map((row) => [String(row.roll_number), String(row.candidate_name), String(row.exam_code ?? ''), String(row.center_name), String(row.session_name), String(row.status), String(row.reason), new Date(String(row.created_at)).toISOString()])]);
    });
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader('Content-Disposition', 'attachment; filename="attendance.csv"');
    response.setHeader('Cache-Control', 'no-store');
    response.send(`\uFEFF${csv}`);
  }));

  // -------------------------------------------------------------------------
  // Section 15: Online Interview – Virtual Interview Studio
  // -------------------------------------------------------------------------
  router.get('/center/interviews', ...guards, requireCenterPermission('interviews:read'), asyncRoute(async (request, response) => {
    const instituteId = instituteIdOf(request);
    const [interviewsRes, scorecardsRes, changesRes] = await Promise.all([
      pool.query(INTERVIEW_SQL.list, [instituteId]),
      pool.query('SELECT * FROM institute_interview_scorecards WHERE institute_id = $1 ORDER BY created_at DESC LIMIT 200', [instituteId]),
      pool.query(INTERVIEW_SQL.changes, [instituteId]),
    ]);
    response.json({ interviews: interviewsRes.rows, scorecards: scorecardsRes.rows, changes: changesRes.rows });
  }));

  router.post('/center/interviews', ...guards, requireCenterPermission('interviews:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({
      candidateName: z.string().trim().min(2).max(120),
      applicationNumber: z.string().trim().max(60).default(''),
      panelName: z.string().trim().min(2).max(80),
      panelistNames: z.string().trim().max(300).default(''),
      scheduledDate: z.string().date(),
      startTime: z.string().regex(CLOCK_TIME),
      endTime: z.string().regex(CLOCK_TIME),
      mode: z.enum(['video', 'in_person']).default('video'),
      timezone: interviewTimeZone,
    }).strict().safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const d = parsed.data;
    if (d.endTime <= d.startTime) {
      response.status(400).json({ error: 'Interview end time must be after start time.' });
      return;
    }
    if (d.scheduledDate < indiaDate(new Date())) {
      response.status(400).json({ error: 'An interview cannot be scheduled on a past date.' });
      return;
    }
    const instituteId = instituteIdOf(request);
    const outcome = await withTransaction(async (client) => {
      await lockInterviewDay(client, instituteId, d.scheduledDate);
      const conflict = await findInterviewConflict(client, instituteId, d, '');
      if (conflict) return { kind: 'conflict' as const, conflict };
      // No meeting link or reference is generated: ELTNOY hosts no video and records nothing (R-11).
      const { rows } = await client.query(INTERVIEW_SQL.insert, [randomUUID(), instituteId, d.candidateName, d.applicationNumber, d.panelName, d.panelistNames, d.scheduledDate, d.startTime, d.endTime, d.mode]);
      await auditWorkspace(client, request, { action: 'workspace_interview.scheduled', resourceId: String(rows[0].id), metadata: { scheduled_date: d.scheduledDate } });
      return { kind: 'created' as const, interview: rows[0] };
    });
    if (outcome.kind === 'conflict') {
      sendPanelConflict(response, outcome.conflict);
      return;
    }
    response.status(201).json({ interview: outcome.interview });
  }));
  router.post('/center/interviews/:id/scorecards', ...guards, requireCenterPermission('interviews:write'), asyncRoute(async (request, response) => {
    const score = z.coerce.number().min(0).max(10);
    const parsed = z.object({
      panelistName: z.string().trim().min(2).max(120),
      subjectScore: score,
      communicationScore: score,
      pedagogyScore: score,
      problemSolvingScore: score,
      remarks: z.string().trim().max(1000).default(''),
    }).strict().safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const id = z.string().uuid().safeParse(request.params.id);
    if (!id.success) {
      response.status(400).json({ error: 'Invalid interview id.' });
      return;
    }
    const d = parsed.data;
    const instituteId = instituteIdOf(request);
    const outcome = await withTransaction(async (client) => {
      // Serialises scorecards for one interview (the app role has no UPDATE here, so no row lock).
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`eltnoy.interview_scorecards:${id.data}`]);
      const interview = await client.query(INTERVIEW_SQL.forScorecard, [id.data, instituteId]);
      if (!interview.rows[0]) return { status: 404 as const };
      const row = interview.rows[0] as { status: string; scheduled_date: string };
      if (row.status === 'cancelled') return { status: 409 as const, code: 'INTERVIEW_CANCELLED', error: 'This interview was cancelled.' };
      if (row.scheduled_date > indiaDate(new Date())) return { status: 409 as const, code: 'INTERVIEW_NOT_HELD', error: 'A scorecard can be entered on or after the interview date.' };
      const duplicate = await client.query(INTERVIEW_SQL.panelistScorecard, [id.data, instituteId, d.panelistName]);
      if (duplicate.rows[0]) return { status: 409 as const, code: 'SCORECARD_EXISTS', error: 'This panelist already has a scorecard for this interview.' };
      const { rows } = await client.query(INTERVIEW_SQL.insertScorecard, [randomUUID(), instituteId, id.data, d.panelistName, d.subjectScore, d.communicationScore, d.pedagogyScore, d.problemSolvingScore, d.remarks]);
      // Scores and the panelist's name stay in the scorecard table; the audit event records that one was submitted.
      await auditWorkspace(client, request, { action: 'workspace_scorecard.submitted', resourceId: id.data });
      return { status: 201 as const, scorecard: rows[0] };
    });
    if (outcome.status === 404) { sendNotFound(response, 'Interview'); return; }
    if (outcome.status === 409) { response.status(409).json({ error: outcome.error, code: outcome.code }); return; }
    response.status(201).json({ scorecard: outcome.scorecard });
  }));

  // Cancel or reschedule an interview that is still scheduled and has no scorecard (an interview with a
  // scorecard was held). Each change keeps the earlier details and the reason in institute_interview_changes,
  // in the same transaction. Locks: the interview's own lock (shared with scorecards), then the target day's.
  router.post('/center/interviews/:id/cancel', ...guards, requireCenterPermission('interviews:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({ reason: z.string().trim().min(5).max(500) }).strict().safeParse(request.body);
    const id = z.string().uuid().safeParse(request.params.id);
    if (!id.success) { response.status(400).json({ error: 'Invalid interview id.' }); return; }
    if (!parsed.success) {
      response.status(400).json({ error: 'A cancellation reason of at least 5 characters is required.' });
      return;
    }
    const instituteId = instituteIdOf(request);
    const outcome = await withTransaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`eltnoy.interview_scorecards:${id.data}`]);
      const current = await changeableInterview(client, id.data, instituteId);
      if ('status' in current) return current;
      const { rows } = await client.query(INTERVIEW_SQL.cancel, [id.data, instituteId]);
      const change = await client.query(INTERVIEW_SQL.insertChange, [randomUUID(), instituteId, id.data, 'cancelled', parsed.data.reason, JSON.stringify(interviewSnapshot(current.interview)), null]);
      await auditWorkspace(client, request, { action: 'workspace_interview.cancelled', resourceId: id.data, metadata: { previous_date: current.interview.scheduled_date, reason_text: parsed.data.reason } });
      return { status: 200 as const, interview: rows[0], change: change.rows[0] };
    });
    sendInterviewOutcome(response, outcome);
  }));

  router.post('/center/interviews/:id/reschedule', ...guards, requireCenterPermission('interviews:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({
      scheduledDate: z.string().date(),
      startTime: z.string().regex(CLOCK_TIME),
      endTime: z.string().regex(CLOCK_TIME),
      panelName: z.string().trim().min(2).max(80).optional(),
      panelistNames: z.string().trim().max(300).optional(),
      timezone: interviewTimeZone,
      reason: z.string().trim().min(5).max(500),
    }).strict().safeParse(request.body);
    const id = z.string().uuid().safeParse(request.params.id);
    if (!id.success) { response.status(400).json({ error: 'Invalid interview id.' }); return; }
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const d = parsed.data;
    if (d.endTime <= d.startTime) {
      response.status(400).json({ error: 'Interview end time must be after start time.' });
      return;
    }
    if (d.scheduledDate < indiaDate(new Date())) {
      response.status(400).json({ error: 'An interview cannot be moved to a past date.' });
      return;
    }
    const instituteId = instituteIdOf(request);
    const outcome = await withTransaction(async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`eltnoy.interview_scorecards:${id.data}`]);
      await lockInterviewDay(client, instituteId, d.scheduledDate);
      const current = await changeableInterview(client, id.data, instituteId);
      if ('status' in current) return current;
      const before = interviewSnapshot(current.interview);
      const after = {
        scheduledDate: d.scheduledDate, startTime: d.startTime, endTime: d.endTime,
        panelName: d.panelName ?? before.panelName, panelistNames: d.panelistNames ?? before.panelistNames,
      };
      if (after.scheduledDate === before.scheduledDate && after.startTime === before.startTime && after.endTime === before.endTime
        && after.panelName === before.panelName && after.panelistNames === before.panelistNames) {
        return { status: 409 as const, code: 'NO_CHANGE', error: 'The new date, time and panel are the same as the current ones.' };
      }
      const conflict = await findInterviewConflict(client, instituteId, after, id.data);
      if (conflict) return { status: 'conflict' as const, conflict };
      const { rows } = await client.query(INTERVIEW_SQL.reschedule, [id.data, instituteId, after.scheduledDate, after.startTime, after.endTime, after.panelName, after.panelistNames]);
      const change = await client.query(INTERVIEW_SQL.insertChange, [randomUUID(), instituteId, id.data, 'rescheduled', d.reason, JSON.stringify(before), JSON.stringify(after)]);
      await auditWorkspace(client, request, { action: 'workspace_interview.rescheduled', resourceId: id.data, metadata: { previous_date: before.scheduledDate, new_date: after.scheduledDate, reason_text: d.reason } });
      return { status: 200 as const, interview: rows[0], change: change.rows[0] };
    });
    if (outcome.status === 'conflict') {
      sendPanelConflict(response, outcome.conflict);
      return;
    }
    sendInterviewOutcome(response, outcome);
  }));

  // -------------------------------------------------------------------------
  // Section 16: Online Training – Learning & Certification
  // -------------------------------------------------------------------------
  // Training (R-12): the Institute's own records of courses, scheduled sessions and enrolled learners.
  // - No "published" state is accepted: there is no learner-facing page, so publishing would change nothing.
  // - No progress is accepted: completed modules could only be typed once, at enrolment, and never updated.
  // - ELTNOY hosts no live session; a session is a scheduled date and time.
  // - Certificates are refused: R-13 requires verifiable certificate IDs and nothing can verify them yet.
  router.get('/center/training', ...guards, requireCenterPermission('training:read'), asyncRoute(async (request, response) => {
    const instituteId = instituteIdOf(request);
    const [coursesRes, sessionsRes, enrollmentsRes] = await Promise.all([
      pool.query(TRAINING_SQL.courses, [instituteId]),
      pool.query(TRAINING_SQL.sessions, [instituteId]),
      pool.query(TRAINING_SQL.enrollments, [instituteId]),
    ]);
    response.json({ courses: coursesRes.rows, sessions: sessionsRes.rows, enrollments: enrollmentsRes.rows });
  }));
  router.post('/center/training/courses', ...guards, requireCenterPermission('training:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({
      title: z.string().trim().min(3).max(160),
      category: z.string().trim().min(2).max(80).default('General'),
      moduleCount: z.coerce.number().int().min(1).max(100),
    }).strict().safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const instituteId = instituteIdOf(request);
    const rows = await auditedQuery(request, TRAINING_SQL.insertCourse, [randomUUID(), instituteId, parsed.data.title, parsed.data.category, parsed.data.moduleCount],
      (row) => ({ action: 'workspace_training.course_created', resourceId: String(row.id), metadata: { module_count: intOrNone(row.module_count) } }));
    response.status(201).json({ course: rows[0] });
  }));
  router.post('/center/training/sessions', ...guards, requireCenterPermission('training:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({
      courseId: z.string().uuid().optional().nullable(),
      title: z.string().trim().min(3).max(160),
      sessionDate: z.string().date(),
      sessionTime: z.string().regex(CLOCK_TIME),
    }).strict().safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    if (parsed.data.sessionDate < indiaDate(new Date())) {
      response.status(400).json({ error: 'A session cannot be scheduled on a past date.' });
      return;
    }
    const instituteId = instituteIdOf(request);
    if (!(await ownsRow('course', parsed.data.courseId, instituteId))) { sendNotFound(response, 'Course'); return; }
    const rows = await auditedQuery(request, TRAINING_SQL.insertSession, [randomUUID(), instituteId, parsed.data.courseId ?? null, parsed.data.title, parsed.data.sessionDate, parsed.data.sessionTime],
      (row) => ({ action: 'workspace_training.session_scheduled', resourceId: String(row.id), metadata: { scheduled_date: String(row.session_date) } }));
    response.status(201).json({ session: rows[0] });
  }));
  router.post('/center/training/enrollments', ...guards, requireCenterPermission('training:write'), asyncRoute(async (request, response) => {
    const parsed = z.object({
      courseId: z.string().uuid(),
      learnerName: z.string().trim().min(2).max(120),
      learnerEmail: z.string().trim().email().max(254).or(z.literal('')).default(''),
    }).strict().safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const instituteId = instituteIdOf(request);
    if (!(await ownsRow('course', parsed.data.courseId, instituteId))) { sendNotFound(response, 'Course'); return; }
    // The learner's name and email stay in the enrolment; the audit event records the course only.
    const rows = await auditedQuery(request, TRAINING_SQL.insertEnrollment, [randomUUID(), instituteId, parsed.data.courseId, parsed.data.learnerName, parsed.data.learnerEmail.toLowerCase()],
      () => ({ action: 'workspace_training.learner_enrolled', resourceId: parsed.data.courseId }));
    if (!rows[0]) {
      response.status(409).json({
        error: parsed.data.learnerEmail
          ? 'This learner (same email) is already enrolled in this course.'
          : 'A learner with this name and no email is already enrolled in this course. Add the learner\'s email to enrol a different person with the same name.',
        code: 'ENROLLMENT_EXISTS',
      });
      return;
    }
    response.status(201).json({ enrollment: rows[0] });
  }));
  router.post('/center/training/enrollments/:id/certificate', ...guards, requireCenterPermission('training:write'), (_request: Request, response: Response) => {
    response.status(403).json({
      error: 'Training certificates are not available yet: certificates need IDs that anyone can verify, and verification does not exist.',
      code: 'CERTIFICATES_NOT_AVAILABLE',
    });
  });

  // Section 17 (Settings & Support) moved to server/instituteSettings.ts (2026-11-29): documents, verification,
  // identity, compliance and a real support queue. The earlier read-only integration list and the refused
  // ticket routes (/center/settings, /center/tickets) are removed; no screen used them.

  return router;
}
