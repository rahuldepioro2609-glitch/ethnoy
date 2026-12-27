import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Request, RequestHandler, Response, Router } from 'express';
import { z } from 'zod';
import { HttpError } from './pdfMart.js';

type Row = Record<string, unknown>;

export interface McqLiveLmsQueryClient {
  query(text: string, params?: unknown[]): Promise<{ rows: Row[] }>;
}

export interface McqLiveLmsDeps {
  router: Router;
  database: McqLiveLmsQueryClient;
  publicLimiter: RequestHandler;
  writeLimiter: RequestHandler;
  requireMcqAuth: RequestHandler;
  requireMcqTeacher: RequestHandler;
  asyncRoute: (fn: (req: Request, res: Response) => Promise<void>) => RequestHandler;
  userOf: (req: Request) => { id: string; loginId: string; name: string; role: string; isSuperAdmin: boolean };
  resolveActorFromCookies: (req: Request) => Promise<{ id: string; name?: string; displayName?: string; email?: string; isTeacher?: boolean; isStudent?: boolean } | null>;
  broadcastSessionEvent: (sessionId: string, payload: Record<string, unknown>) => void;
}

const ID_RE = /^[a-zA-Z0-9_-]{4,80}$/;

function parseBody<T>(schema: z.ZodType<T>, req: Request): T {
  const parsed = schema.safeParse(req.body ?? {});
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new HttpError(400, issue?.message || 'Invalid request payload.', 'VALIDATION_ERROR');
  }
  return parsed.data;
}

// ---------------------------------------------------------------------------
// Signed MediaMTX Stream Token Engine (Zero-Cost Self-Hosted Live Security)
// ---------------------------------------------------------------------------

export interface LiveStreamTokenPayload {
  role: 'publish' | 'read';
  path: string;
  sessionId: string;
  actorId: string;
  deviceId: string;
  exp: number;
}

function getLiveStreamSecret(): string {
  const secret =
    process.env.ELTNOY_LIVE_STREAM_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    'eltnoy-local-live-stream-dev-secret-change-me';
  return secret;
}

export function signLiveStreamToken(payload: LiveStreamTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', getLiveStreamSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyLiveStreamToken(token: string): LiveStreamTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = createHmac('sha256', getLiveStreamSecret()).update(encoded).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Partial<LiveStreamTokenPayload>;
    if (
      (parsed.role !== 'publish' && parsed.role !== 'read') ||
      typeof parsed.path !== 'string' ||
      typeof parsed.sessionId !== 'string' ||
      typeof parsed.actorId !== 'string' ||
      typeof parsed.deviceId !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    return parsed as LiveStreamTokenPayload;
  } catch {
    return null;
  }
}

// Active viewer tracker per session: enforces per-session viewer caps + single-device lock
interface ActiveViewerEntry {
  deviceId: string;
  lastSeenMs: number;
}

const VIEWER_TTL_MS = 90_000;
const activeViewersBySession = new Map<string, Map<string, ActiveViewerEntry>>();

function pruneSessionViewers(sessionId: string): Map<string, ActiveViewerEntry> {
  let map = activeViewersBySession.get(sessionId);
  if (!map) {
    map = new Map<string, ActiveViewerEntry>();
    activeViewersBySession.set(sessionId, map);
    return map;
  }
  const now = Date.now();
  for (const [studentId, entry] of map.entries()) {
    if (now - entry.lastSeenMs > VIEWER_TTL_MS) {
      map.delete(studentId);
    }
  }
  return map;
}

export function getActiveViewerCount(sessionId: string): number {
  return pruneSessionViewers(sessionId).size;
}

export function registerActiveViewer(sessionId: string, studentId: string, deviceId: string): void {
  const map = pruneSessionViewers(sessionId);
  map.set(studentId, { deviceId, lastSeenMs: Date.now() });
}

export function isDeviceStillActive(sessionId: string, studentId: string, deviceId: string): boolean {
  const map = pruneSessionViewers(sessionId);
  const current = map.get(studentId);
  if (!current) return true; // allow initial reconnect before heartbeat
  return current.deviceId === deviceId;
}

/**
 * Internal MediaMTX HTTP authentication callback handler.
 * Mounted at POST /api/internal/mediamtx/auth (internal Docker / loopback peers only).
 */
export function evaluateMediaMtxAuthRequest(body: Record<string, unknown>): { allowed: boolean; reason: string } {
  const action = String(body.action ?? '').trim().toLowerCase();
  const rawPath = String(body.path ?? '').trim().replace(/^\/+/, '');
  const query = String(body.query ?? '');
  const password = String(body.password ?? '').trim();

  let token = '';
  if (query) {
    const params = new URLSearchParams(query.startsWith('?') ? query.slice(1) : query);
    token = (params.get('token') ?? '').trim();
  }
  if (!token && password) {
    token = password;
  }

  const verified = verifyLiveStreamToken(token);
  if (!verified) {
    return { allowed: false, reason: 'invalid_or_expired_token' };
  }
  if (verified.path !== rawPath) {
    return { allowed: false, reason: 'path_mismatch' };
  }

  if (action === 'publish') {
    if (verified.role !== 'publish') {
      return { allowed: false, reason: 'publish_forbidden' };
    }
    return { allowed: true, reason: 'publish_ok' };
  }

  if (action === 'read' || action === 'playback') {
    if (verified.role === 'publish') {
      return { allowed: true, reason: 'teacher_preview_ok' };
    }
    if (!isDeviceStillActive(verified.sessionId, verified.actorId, verified.deviceId)) {
      return { allowed: false, reason: 'superseded_by_another_device' };
    }
    registerActiveViewer(verified.sessionId, verified.actorId, verified.deviceId);
    return { allowed: true, reason: 'student_read_ok' };
  }

  return { allowed: false, reason: 'unsupported_action' };
}

// ---------------------------------------------------------------------------
// Zod Schemas
// ---------------------------------------------------------------------------

const createBatchSchema = z.object({
  title: z.string().trim().min(3, 'Batch title must be at least 3 characters.').max(140),
  subject: z.string().trim().min(2).max(80).default('General'),
  examCategory: z.string().trim().max(80).default(''),
  description: z.string().trim().max(2000).default(''),
  coverImageUrl: z.string().trim().max(500).default(''),
  pricePaise: z.number().int().min(0).max(5_000_000).default(0),
  validityDays: z.number().int().min(1).max(1825).default(90),
  maxStudents: z.number().int().min(1).max(5000).default(100),
  autoApproveFree: z.boolean().default(true),
});

const updateBatchSchema = z.object({
  title: z.string().trim().min(3).max(140).optional(),
  subject: z.string().trim().min(2).max(80).optional(),
  examCategory: z.string().trim().max(80).optional(),
  description: z.string().trim().max(2000).optional(),
  coverImageUrl: z.string().trim().max(500).optional(),
  pricePaise: z.number().int().min(0).max(5_000_000).optional(),
  validityDays: z.number().int().min(1).max(1825).optional(),
  maxStudents: z.number().int().min(1).max(5000).optional(),
  autoApproveFree: z.boolean().optional(),
  status: z.enum(['active', 'draft', 'archived']).optional(),
});

const enrollBatchSchema = z.object({
  utrNumber: z.string().trim().max(40).optional(),
});

const teacherAddStudentSchema = z.object({
  studentEmail: z.string().trim().email('Enter a valid student email.').max(180),
  studentName: z.string().trim().min(2).max(120).optional(),
});

const enrollmentDecisionSchema = z.object({
  status: z.enum(['approved', 'rejected', 'revoked']),
});

const createLmsLiveSessionSchema = z.object({
  batchId: z.string().trim().min(4).max(80).optional().nullable(),
  title: z.string().trim().min(3, 'Class title must be at least 3 characters.').max(160),
  subject: z.string().trim().min(2).max(80).default('General'),
  chapter: z.string().trim().max(120).default(''),
  description: z.string().trim().max(2000).default(''),
  streamMode: z.enum(['eltnoy_live', 'youtube', 'audio_board']).default('eltnoy_live'),
  accessMode: z.enum(['batch_only', 'invite_code', 'public_youtube']).default('batch_only'),
  youtubeUrl: z.string().trim().max(400).optional().nullable(),
  maxConcurrentViewers: z.number().int().min(1).max(250).default(60),
  inviteCode: z.string().trim().max(32).optional().nullable(),
  scheduledAt: z.string().datetime().optional().nullable(),
  durationMinutes: z.number().int().min(5).max(480).default(30),
  timezone: z.string().trim().min(2).max(64).default('Asia/Kolkata'),
  recurringRule: z.enum(['none', 'daily', 'weekdays', 'weekly']).default('none'),
  recurringCount: z.number().int().min(1).max(12).optional(),
  recordingEnabled: z.boolean().default(true),
  allowChat: z.boolean().default(true),
  allowPolls: z.boolean().default(true),
  themeKey: z.string().trim().max(40).default('emerald'),
  tickerText: z.string().trim().max(240).default(''),
  timerSeconds: z.number().int().min(10).max(300).default(30),
  questionBankFolderId: z.string().trim().min(4).max(80).optional().nullable(),
  attachedPdfId: z.string().trim().min(4).max(80).optional().nullable(),
  forceOverlap: z.boolean().default(false),
  questions: z
    .array(
      z.object({
        questionText: z.string().trim().min(3).max(2000),
        options: z.array(z.string().trim().min(1).max(500)).min(2).max(6),
        correctIndex: z.number().int().min(0).max(5),
        explanation: z.string().trim().max(2000).default(''),
      }),
    )
    .max(200)
    .default([]),
});

const updateLmsLiveSessionSchema = z.object({
  batchId: z.string().trim().min(4).max(80).optional().nullable(),
  title: z.string().trim().min(3).max(160).optional(),
  subject: z.string().trim().min(2).max(80).optional(),
  chapter: z.string().trim().max(120).optional(),
  description: z.string().trim().max(2000).optional(),
  streamMode: z.enum(['eltnoy_live', 'youtube', 'audio_board']).optional(),
  accessMode: z.enum(['batch_only', 'invite_code', 'public_youtube']).optional(),
  youtubeUrl: z.string().trim().max(400).optional().nullable(),
  maxConcurrentViewers: z.number().int().min(1).max(250).optional(),
  scheduledAt: z.string().datetime().optional().nullable(),
  durationMinutes: z.number().int().min(5).max(480).optional(),
  timezone: z.string().trim().min(2).max(64).optional(),
  recurringRule: z.enum(['none', 'daily', 'weekdays', 'weekly']).optional(),
  recordingEnabled: z.boolean().optional(),
  allowChat: z.boolean().optional(),
  allowPolls: z.boolean().optional(),
  attachedPdfId: z.string().trim().min(4).max(80).optional().nullable(),
  status: z.enum(['draft', 'cancelled']).optional(),
  forceOverlap: z.boolean().default(false),
});

const watchTokenSchema = z.object({
  inviteCode: z.string().trim().max(40).optional(),
  deviceSessionId: z.string().trim().max(80).optional(),
});

const heartbeatSchema = z.object({
  deviceSessionId: z.string().trim().max(80).optional(),
  deltaSeconds: z.number().int().min(1).max(60).default(15),
});

const createPollSchema = z.object({
  questionId: z.string().trim().max(80).optional().nullable(),
  questionText: z.string().trim().min(2).max(600),
  options: z.array(z.string().trim().min(1).max(300)).min(2).max(6),
  correctIndex: z.number().int().min(0).max(5).optional().nullable(),
});

const votePollSchema = z.object({
  selectedIndex: z.number().int().min(0).max(5),
  responseMs: z.number().int().min(0).max(600_000).default(0),
});

const postChatSchema = z.object({
  message: z.string().trim().min(1, 'Message cannot be empty.').max(600),
  isDoubt: z.boolean().default(false),
});

const moderateChatSchema = z.object({
  isPinned: z.boolean().optional(),
  isResolved: z.boolean().optional(),
  isDeleted: z.boolean().optional(),
});

function extractYouTubeId(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  const patterns = [
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/live\/|youtube\.com\/embed\/)([A-Za-z0-9_-]{11})/,
  ];
  for (const re of patterns) {
    const m = trimmed.match(re);
    if (m?.[1]) return m[1];
  }
  return null;
}

function mapBatchRow(r: Row) {
  return {
    id: String(r.id),
    teacherId: String(r.teacher_id),
    teacherName: String(r.teacher_name ?? 'Educator'),
    title: String(r.title),
    subject: String(r.subject ?? 'General'),
    examCategory: String(r.exam_category ?? ''),
    description: String(r.description ?? ''),
    coverImageUrl: String(r.cover_image_url ?? ''),
    pricePaise: Number(r.price_paise ?? 0),
    validityDays: Number(r.validity_days ?? 90),
    maxStudents: Number(r.max_students ?? 100),
    autoApproveFree: Boolean(r.auto_approve_free),
    status: String(r.status ?? 'active'),
    enrolledCount: Number(r.enrolled_count ?? 0),
    pendingCount: Number(r.pending_count ?? 0),
    liveSessionCount: Number(r.live_session_count ?? 0),
    myEnrollmentStatus: r.my_enrollment_status ? String(r.my_enrollment_status) : null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

// ---------------------------------------------------------------------------
// Route Registration
// ---------------------------------------------------------------------------

export function registerMcqLiveLmsRoutes(deps: McqLiveLmsDeps): void {
  const {
    router,
    database,
    publicLimiter,
    writeLimiter,
    requireMcqAuth,
    requireMcqTeacher,
    asyncRoute,
    userOf,
    resolveActorFromCookies,
    broadcastSessionEvent,
  } = deps;

  async function verifyStudentSessionAccess(
    sessionRow: Row,
    actorId: string,
    isTeacherOwner: boolean,
    inviteCode?: string,
  ): Promise<{ allowed: boolean; reason?: string }> {
    if (isTeacherOwner) return { allowed: true };
    const accessMode = String(sessionRow.access_mode ?? 'batch_only');
    const streamMode = String(sessionRow.stream_mode ?? 'eltnoy_live');

    // Public mode is strictly restricted to YouTube embeds so VPS bandwidth cannot be drained by anonymous users
    if (accessMode === 'public_youtube' && streamMode === 'youtube') {
      return { allowed: true };
    }

    if (accessMode === 'invite_code') {
      const expected = String(sessionRow.invite_code ?? '').trim();
      if (!expected || !inviteCode || inviteCode.trim().toLowerCase() !== expected.toLowerCase()) {
        return { allowed: false, reason: 'Valid class invite code is required to join this live session.' };
      }
      return { allowed: true };
    }

    const batchId = sessionRow.batch_id ? String(sessionRow.batch_id) : '';
    if (!batchId) {
      return { allowed: false, reason: 'This live class is restricted to enrolled LMS batch students.' };
    }

    const { rows } = await database.query(
      `SELECT id, status, expires_at
         FROM mcq_studio_lms_enrollments
        WHERE batch_id = $1 AND student_id = $2
        LIMIT 1`,
      [batchId, actorId],
    );
    const enrollment = rows[0];
    if (!enrollment || String(enrollment.status) !== 'approved') {
      return {
        allowed: false,
        reason: enrollment?.status === 'pending'
          ? 'Your batch enrollment is pending teacher approval.'
          : 'Enroll in this LMS Batch to unlock the live classroom.',
      };
    }
    if (enrollment.expires_at && new Date(String(enrollment.expires_at)).getTime() < Date.now()) {
      return { allowed: false, reason: 'Your batch enrollment validity has expired.' };
    }
    return { allowed: true };
  }

  // -------------------------------------------------------------------------
  // 1. Teacher LMS Batch Management
  // -------------------------------------------------------------------------

  router.get('/mcq-studio/live-lms/batches', requireMcqTeacher, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const { rows } = await database.query(
      `SELECT b.*,
              (SELECT count(*)::int FROM mcq_studio_lms_enrollments e WHERE e.batch_id = b.id AND e.status = 'approved') AS enrolled_count,
              (SELECT count(*)::int FROM mcq_studio_lms_enrollments e WHERE e.batch_id = b.id AND e.status = 'pending') AS pending_count,
              (SELECT count(*)::int FROM mcq_studio_sessions s WHERE s.batch_id = b.id AND s.status = 'live') AS live_session_count
         FROM mcq_studio_lms_batches b
        WHERE b.teacher_id = $1 AND b.status <> 'archived'
        ORDER BY b.updated_at DESC`,
      [user.id],
    );
    response.json({ batches: rows.map(mapBatchRow) });
  }));

  router.post('/mcq-studio/live-lms/batches', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const data = parseBody(createBatchSchema, request);
    const id = `batch-${randomUUID().slice(0, 12)}`;
    const { rows } = await database.query(
      `INSERT INTO mcq_studio_lms_batches (
         id, teacher_id, teacher_name, title, subject, exam_category, description,
         cover_image_url, price_paise, validity_days, max_students, auto_approve_free, status
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'active')
       RETURNING *`,
      [
        id,
        user.id,
        user.name || 'Educator',
        data.title,
        data.subject,
        data.examCategory,
        data.description,
        data.coverImageUrl,
        data.pricePaise,
        data.validityDays,
        data.maxStudents,
        data.autoApproveFree,
      ],
    );
    response.status(201).json({ batch: mapBatchRow(rows[0]) });
  }));

  router.patch('/mcq-studio/live-lms/batches/:id', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!ID_RE.test(id)) throw new HttpError(404, 'Batch not found.', 'NOT_FOUND');
    const user = userOf(request);
    const data = parseBody(updateBatchSchema, request);

    const { rows: existing } = await database.query(
      'SELECT * FROM mcq_studio_lms_batches WHERE id = $1 LIMIT 1',
      [id],
    );
    if (!existing[0]) throw new HttpError(404, 'Batch not found.', 'NOT_FOUND');
    if (String(existing[0].teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Not authorized to edit this batch.', 'FORBIDDEN');
    }

    const row = existing[0];
    const { rows } = await database.query(
      `UPDATE mcq_studio_lms_batches
          SET title = $2,
              subject = $3,
              exam_category = $4,
              description = $5,
              cover_image_url = $6,
              price_paise = $7,
              validity_days = $8,
              max_students = $9,
              auto_approve_free = $10,
              status = $11,
              updated_at = NOW()
        WHERE id = $1
        RETURNING *`,
      [
        id,
        data.title ?? row.title,
        data.subject ?? row.subject,
        data.examCategory ?? row.exam_category,
        data.description ?? row.description,
        data.coverImageUrl ?? row.cover_image_url,
        data.pricePaise ?? row.price_paise,
        data.validityDays ?? row.validity_days,
        data.maxStudents ?? row.max_students,
        data.autoApproveFree ?? row.auto_approve_free,
        data.status ?? row.status,
      ],
    );
    response.json({ batch: mapBatchRow(rows[0]) });
  }));

  router.get('/mcq-studio/live-lms/batches/:id/enrollments', requireMcqTeacher, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!ID_RE.test(id)) throw new HttpError(404, 'Batch not found.', 'NOT_FOUND');
    const user = userOf(request);
    const { rows: batchRows } = await database.query(
      'SELECT teacher_id FROM mcq_studio_lms_batches WHERE id = $1 LIMIT 1',
      [id],
    );
    if (!batchRows[0]) throw new HttpError(404, 'Batch not found.', 'NOT_FOUND');
    if (String(batchRows[0].teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Not authorized to view enrollments for this batch.', 'FORBIDDEN');
    }
    const { rows } = await database.query(
      `SELECT * FROM mcq_studio_lms_enrollments
        WHERE batch_id = $1
        ORDER BY CASE WHEN status = 'pending' THEN 0 WHEN status = 'approved' THEN 1 ELSE 2 END, enrolled_at DESC`,
      [id],
    );
    response.json({
      enrollments: rows.map((r) => ({
        id: String(r.id),
        batchId: String(r.batch_id),
        studentId: String(r.student_id),
        studentName: String(r.student_name ?? 'Student'),
        studentEmail: String(r.student_email ?? ''),
        status: String(r.status),
        paymentMode: String(r.payment_mode),
        amountPaise: Number(r.amount_paise ?? 0),
        utrNumber: r.utr_number ? String(r.utr_number) : null,
        expiresAt: r.expires_at,
        enrolledAt: r.enrolled_at,
      })),
    });
  }));

  router.post('/mcq-studio/live-lms/batches/:id/enrollments/add', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const batchId = String(request.params.id ?? '');
    if (!ID_RE.test(batchId)) throw new HttpError(404, 'Batch not found.', 'NOT_FOUND');
    const user = userOf(request);
    const data = parseBody(teacherAddStudentSchema, request);

    const { rows: batchRows } = await database.query(
      'SELECT * FROM mcq_studio_lms_batches WHERE id = $1 LIMIT 1',
      [batchId],
    );
    const batch = batchRows[0];
    if (!batch) throw new HttpError(404, 'Batch not found.', 'NOT_FOUND');
    if (String(batch.teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Not authorized to manage this batch.', 'FORBIDDEN');
    }

    const email = data.studentEmail.toLowerCase();
    const { rows: stRows } = await database.query(
      'SELECT id, full_name, email FROM mcq_studio_students WHERE LOWER(email) = $1 LIMIT 1',
      [email],
    );
    const studentId = stRows[0] ? String(stRows[0].id) : `invited-${email}`;
    const studentName = stRows[0] ? String(stRows[0].full_name) : (data.studentName || email.split('@')[0]);
    const validityDays = Number(batch.validity_days ?? 90);
    const expiresAt = new Date(Date.now() + validityDays * 86_400_000).toISOString();

    const id = `enr-${randomUUID().slice(0, 12)}`;
    const { rows } = await database.query(
      `INSERT INTO mcq_studio_lms_enrollments (
         id, batch_id, teacher_id, student_id, student_name, student_email,
         status, payment_mode, amount_paise, expires_at
       ) VALUES ($1,$2,$3,$4,$5,$6,'approved','teacher_added',0,$7)
       ON CONFLICT (batch_id, student_id)
       DO UPDATE SET status = 'approved', payment_mode = 'teacher_added', expires_at = EXCLUDED.expires_at, updated_at = NOW()
       RETURNING *`,
      [id, batchId, user.id, studentId, studentName, email, expiresAt],
    );
    response.status(201).json({ enrollment: rows[0] });
  }));

  router.post('/mcq-studio/live-lms/enrollments/:id/decision', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!ID_RE.test(id)) throw new HttpError(404, 'Enrollment not found.', 'NOT_FOUND');
    const user = userOf(request);
    const data = parseBody(enrollmentDecisionSchema, request);

    const { rows: enrRows } = await database.query(
      `SELECT e.*, b.validity_days
         FROM mcq_studio_lms_enrollments e
         JOIN mcq_studio_lms_batches b ON b.id = e.batch_id
        WHERE e.id = $1 LIMIT 1`,
      [id],
    );
    const enr = enrRows[0];
    if (!enr) throw new HttpError(404, 'Enrollment not found.', 'NOT_FOUND');
    if (String(enr.teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Not authorized to decide this enrollment.', 'FORBIDDEN');
    }

    const expiresAt =
      data.status === 'approved'
        ? new Date(Date.now() + Number(enr.validity_days ?? 90) * 86_400_000).toISOString()
        : enr.expires_at;

    const { rows } = await database.query(
      `UPDATE mcq_studio_lms_enrollments
          SET status = $2, expires_at = $3, updated_at = NOW()
        WHERE id = $1
        RETURNING *`,
      [id, data.status, expiresAt],
    );
    response.json({ enrollment: rows[0] });
  }));

  // -------------------------------------------------------------------------
  // 2. Public & Student LMS Batch Discovery + Enrollment
  // -------------------------------------------------------------------------

  router.get('/public/mcq-studio/live-lms/batches', publicLimiter, asyncRoute(async (request, response) => {
    const actor = await resolveActorFromCookies(request);
    const teacherId = typeof request.query.teacherId === 'string' ? request.query.teacherId.trim() : '';

    const params: unknown[] = [];
    let where = `b.status = 'active'`;
    if (teacherId && ID_RE.test(teacherId)) {
      params.push(teacherId);
      where += ` AND b.teacher_id = $${params.length}`;
    }

    let enrollmentCol = 'NULL::text AS my_enrollment_status';
    if (actor) {
      params.push(actor.id);
      enrollmentCol = `(SELECT e.status FROM mcq_studio_lms_enrollments e WHERE e.batch_id = b.id AND e.student_id = $${params.length} LIMIT 1) AS my_enrollment_status`;
    }

    const { rows } = await database.query(
      `SELECT b.*,
              (SELECT count(*)::int FROM mcq_studio_lms_enrollments e WHERE e.batch_id = b.id AND e.status = 'approved') AS enrolled_count,
              (SELECT count(*)::int FROM mcq_studio_sessions s WHERE s.batch_id = b.id AND s.status = 'live') AS live_session_count,
              ${enrollmentCol}
         FROM mcq_studio_lms_batches b
        WHERE ${where}
        ORDER BY live_session_count DESC, b.updated_at DESC
        LIMIT 60`,
      params,
    );
    response.json({ batches: rows.map(mapBatchRow) });
  }));

  router.post('/mcq-studio/live-lms/batches/:id/enroll', requireMcqAuth, writeLimiter, asyncRoute(async (request, response) => {
    const batchId = String(request.params.id ?? '');
    if (!ID_RE.test(batchId)) throw new HttpError(404, 'Batch not found.', 'NOT_FOUND');
    const user = userOf(request);
    const data = parseBody(enrollBatchSchema, request);

    const { rows: batchRows } = await database.query(
      `SELECT b.*,
              (SELECT count(*)::int FROM mcq_studio_lms_enrollments e WHERE e.batch_id = b.id AND e.status = 'approved') AS enrolled_count
         FROM mcq_studio_lms_batches b
        WHERE b.id = $1 AND b.status = 'active'
        LIMIT 1`,
      [batchId],
    );
    const batch = batchRows[0];
    if (!batch) throw new HttpError(404, 'Active LMS batch not found.', 'NOT_FOUND');
    if (Number(batch.enrolled_count ?? 0) >= Number(batch.max_students ?? 100)) {
      throw new HttpError(409, 'This batch has reached its maximum student seat capacity.', 'BATCH_FULL');
    }

    const pricePaise = Number(batch.price_paise ?? 0);
    let status: 'approved' | 'pending' = 'pending';
    let paymentMode: 'free' | 'upi_utr' = 'free';
    let utrNumber: string | null = null;

    if (pricePaise === 0) {
      status = Boolean(batch.auto_approve_free) ? 'approved' : 'pending';
      paymentMode = 'free';
    } else {
      const utr = (data.utrNumber ?? '').trim();
      if (!/^[A-Za-z0-9]{8,32}$/.test(utr)) {
        throw new HttpError(400, 'Enter a valid 8–32 character UPI UTR / transaction reference.', 'INVALID_UTR');
      }
      // Cross-table UTR replay protection
      const dup = await database.query(
        `SELECT 1 FROM mcq_studio_lms_enrollments WHERE LOWER(TRIM(utr_number)) = LOWER($1) AND status <> 'rejected'
         UNION ALL
         SELECT 1 FROM mcq_studio_pdf_purchases WHERE LOWER(TRIM(utr_number)) = LOWER($1) AND status <> 'rejected'
         UNION ALL
         SELECT 1 FROM mcq_studio_student_pass_orders WHERE LOWER(TRIM(utr_number)) = LOWER($1) AND status <> 'rejected'
         UNION ALL
         SELECT 1 FROM mcq_studio_recharge_orders WHERE LOWER(TRIM(utr_number)) = LOWER($1) AND status <> 'rejected'
         UNION ALL
         SELECT 1 FROM mcq_studio_storage_orders WHERE LOWER(TRIM(utr_number)) = LOWER($1) AND status <> 'rejected'
         LIMIT 1`,
        [utr],
      );
      if (dup.rows.length > 0) {
        throw new HttpError(409, 'This UTR / transaction reference has already been submitted.', 'DUPLICATE_UTR');
      }
      status = 'pending';
      paymentMode = 'upi_utr';
      utrNumber = utr;
    }

    const expiresAt =
      status === 'approved'
        ? new Date(Date.now() + Number(batch.validity_days ?? 90) * 86_400_000).toISOString()
        : null;

    const id = `enr-${randomUUID().slice(0, 12)}`;
    const { rows } = await database.query(
      `INSERT INTO mcq_studio_lms_enrollments (
         id, batch_id, teacher_id, student_id, student_name, student_email,
         status, payment_mode, amount_paise, utr_number, expires_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (batch_id, student_id)
       DO UPDATE SET
         status = CASE WHEN mcq_studio_lms_enrollments.status = 'approved' THEN 'approved' ELSE EXCLUDED.status END,
         utr_number = COALESCE(EXCLUDED.utr_number, mcq_studio_lms_enrollments.utr_number),
         updated_at = NOW()
       RETURNING *`,
      [
        id,
        batchId,
        String(batch.teacher_id),
        user.id,
        user.name || 'Student',
        user.loginId || '',
        status,
        paymentMode,
        pricePaise,
        utrNumber,
        expiresAt,
      ],
    );
    response.status(201).json({
      enrollment: rows[0],
      message:
        status === 'approved'
          ? 'Enrolled! You can now join live classes in this batch.'
          : 'Enrollment submitted. Waiting for teacher approval.',
    });
  }));

  router.get('/mcq-studio/live-lms/my-batches', requireMcqAuth, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const { rows: batches } = await database.query(
      `SELECT b.*, e.status AS my_enrollment_status, e.expires_at AS enrollment_expires_at,
              (SELECT count(*)::int FROM mcq_studio_sessions s WHERE s.batch_id = b.id AND s.status = 'live') AS live_session_count
         FROM mcq_studio_lms_enrollments e
         JOIN mcq_studio_lms_batches b ON b.id = e.batch_id
        WHERE e.student_id = $1 AND b.status <> 'archived'
        ORDER BY live_session_count DESC, e.updated_at DESC`,
      [user.id],
    );

    const approvedBatchIds = batches
      .filter((b) => String(b.my_enrollment_status) === 'approved')
      .map((b) => String(b.id));

    let sessions: Row[] = [];
    if (approvedBatchIds.length > 0) {
      const sessRes = await database.query(
        `SELECT s.id, s.batch_id, s.teacher_id, s.teacher_name, s.title, s.subject, s.description,
                s.stream_mode, s.access_mode, s.status, s.scheduled_at, s.started_at, s.ended_at,
                s.max_concurrent_viewers, s.allow_chat, s.allow_polls, s.youtube_video_id,
                (SELECT count(*)::int FROM mcq_studio_questions q WHERE q.session_id = s.id AND q.is_active = true) AS question_count
           FROM mcq_studio_sessions s
          WHERE s.batch_id = ANY($1::text[])
          ORDER BY CASE WHEN s.status = 'live' THEN 0 WHEN s.status = 'draft' THEN 1 ELSE 2 END, s.updated_at DESC
          LIMIT 50`,
        [approvedBatchIds],
      );
      sessions = sessRes.rows;
    }

    response.json({
      batches: batches.map(mapBatchRow),
      sessions: sessions.map((s) => ({
        id: String(s.id),
        batchId: s.batch_id ? String(s.batch_id) : null,
        teacherId: String(s.teacher_id),
        teacherName: String(s.teacher_name ?? 'Educator'),
        title: String(s.title),
        subject: String(s.subject ?? 'General'),
        description: String(s.description ?? ''),
        streamMode: String(s.stream_mode ?? 'eltnoy_live'),
        accessMode: String(s.access_mode ?? 'batch_only'),
        status: String(s.status),
        scheduledAt: s.scheduled_at,
        startedAt: s.started_at,
        endedAt: s.ended_at,
        questionCount: Number(s.question_count ?? 0),
        activeViewers: getActiveViewerCount(String(s.id)),
        maxConcurrentViewers: Number(s.max_concurrent_viewers ?? 60),
        allowChat: Boolean(s.allow_chat),
        allowPolls: Boolean(s.allow_polls),
        youtubeVideoId: s.youtube_video_id ? String(s.youtube_video_id) : null,
      })),
    });
  }));

  // -------------------------------------------------------------------------
  // 3. Self-Hosted LMS Live Session CRUD + Broadcast/Watch Signed Tokens
  // -------------------------------------------------------------------------

  async function findScheduleConflicts(
    teacherId: string,
    scheduledAtIso: string,
    durationMinutes: number,
    excludeSessionId?: string,
  ): Promise<Array<{ id: string; title: string; scheduledAt: string; durationMinutes: number }>> {
    const startMs = new Date(scheduledAtIso).getTime();
    if (!Number.isFinite(startMs)) return [];
    const endMs = startMs + durationMinutes * 60_000;
    const { rows } = await database.query(
      `SELECT id, title, scheduled_at, COALESCE(duration_minutes, 30) AS duration_minutes
         FROM mcq_studio_sessions
        WHERE teacher_id = $1
          AND status IN ('draft', 'live')
          AND scheduled_at IS NOT NULL
          ${excludeSessionId ? 'AND id <> $2' : ''}`,
      excludeSessionId ? [teacherId, excludeSessionId] : [teacherId],
    );
    const conflicts: Array<{ id: string; title: string; scheduledAt: string; durationMinutes: number }> = [];
    for (const r of rows) {
      const sStart = new Date(String(r.scheduled_at)).getTime();
      if (!Number.isFinite(sStart)) continue;
      const sDur = Number(r.duration_minutes ?? 30);
      const sEnd = sStart + sDur * 60_000;
      if (startMs < sEnd && sStart < endMs) {
        conflicts.push({
          id: String(r.id),
          title: String(r.title),
          scheduledAt: String(r.scheduled_at),
          durationMinutes: sDur,
        });
      }
    }
    return conflicts;
  }

  function mapStudioSessionRow(s: Row) {
    return {
      id: String(s.id),
      batchId: s.batch_id ? String(s.batch_id) : null,
      batchName: s.batch_name ? String(s.batch_name) : null,
      teacherId: String(s.teacher_id),
      teacherName: String(s.teacher_name ?? 'Educator'),
      title: String(s.title),
      subject: String(s.subject ?? 'General'),
      chapter: String(s.chapter ?? ''),
      description: String(s.description ?? ''),
      streamMode: String(s.stream_mode ?? 'eltnoy_live'),
      accessMode: String(s.access_mode ?? 'batch_only'),
      youtubeUrl: s.youtube_url ? String(s.youtube_url) : null,
      youtubeVideoId: s.youtube_video_id ? String(s.youtube_video_id) : null,
      inviteCode: s.invite_code ? String(s.invite_code) : null,
      status: String(s.status ?? 'draft'),
      scheduledAt: s.scheduled_at ? String(s.scheduled_at) : null,
      durationMinutes: Number(s.duration_minutes ?? 30),
      timezone: String(s.timezone ?? 'Asia/Kolkata'),
      recurringRule: String(s.recurring_rule ?? 'none'),
      recordingEnabled: s.recording_enabled === undefined ? true : Boolean(s.recording_enabled),
      attachedPdfId: s.attached_pdf_id ? String(s.attached_pdf_id) : null,
      allowChat: s.allow_chat === undefined ? true : Boolean(s.allow_chat),
      allowPolls: s.allow_polls === undefined ? true : Boolean(s.allow_polls),
      maxConcurrentViewers: Number(s.max_concurrent_viewers ?? 60),
      questionCount: Number(s.question_count ?? 0),
      activeViewers: getActiveViewerCount(String(s.id)),
      startedAt: s.started_at ? String(s.started_at) : null,
      endedAt: s.ended_at ? String(s.ended_at) : null,
      cancelledAt: s.cancelled_at ? String(s.cancelled_at) : null,
      createdAt: s.created_at ? String(s.created_at) : null,
      updatedAt: s.updated_at ? String(s.updated_at) : null,
    };
  }

  router.get('/mcq-studio/live-lms/sessions', requireMcqTeacher, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const statusFilter = typeof request.query.status === 'string' ? request.query.status.trim().toLowerCase() : '';
    const search = typeof request.query.search === 'string' ? request.query.search.trim().toLowerCase() : '';
    const batchId = typeof request.query.batchId === 'string' ? request.query.batchId.trim() : '';

    const params: unknown[] = [user.id];
    const clauses = ['s.teacher_id = $1'];
    if (batchId && ID_RE.test(batchId)) {
      params.push(batchId);
      clauses.push(`s.batch_id = $${params.length}`);
    }
    if (statusFilter === 'live' || statusFilter === 'ended' || statusFilter === 'cancelled' || statusFilter === 'draft') {
      params.push(statusFilter);
      clauses.push(`s.status = $${params.length}`);
    } else if (statusFilter === 'upcoming') {
      clauses.push(`s.status = 'draft' AND s.scheduled_at IS NOT NULL`);
    } else if (statusFilter === 'drafts') {
      clauses.push(`s.status = 'draft' AND s.scheduled_at IS NULL`);
    }
    if (search) {
      params.push(`%${search}%`);
      clauses.push(`(LOWER(s.title) LIKE $${params.length} OR LOWER(s.subject) LIKE $${params.length} OR LOWER(COALESCE(s.chapter,'')) LIKE $${params.length})`);
    }

    const { rows } = await database.query(
      `SELECT s.*, b.title AS batch_name,
              (SELECT count(*)::int FROM mcq_studio_questions q WHERE q.session_id = s.id AND q.is_active = true) AS question_count
         FROM mcq_studio_sessions s
         LEFT JOIN mcq_studio_lms_batches b ON b.id = s.batch_id
        WHERE ${clauses.join(' AND ')}
        ORDER BY CASE WHEN s.status = 'live' THEN 0 WHEN s.status = 'draft' AND s.scheduled_at IS NOT NULL THEN 1 WHEN s.status = 'draft' THEN 2 WHEN s.status = 'ended' THEN 3 ELSE 4 END,
                 s.scheduled_at ASC NULLS LAST, s.updated_at DESC
        LIMIT 200`,
      params,
    );

    response.json({ sessions: rows.map(mapStudioSessionRow) });
  }));

  router.post('/mcq-studio/live-lms/sessions', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const data = parseBody(createLmsLiveSessionSchema, request);

    if (data.accessMode === 'batch_only' && !data.batchId) {
      throw new HttpError(400, 'Select an LMS Batch for batch-gated live classes.', 'BATCH_REQUIRED');
    }
    if (data.accessMode === 'public_youtube' && data.streamMode !== 'youtube') {
      throw new HttpError(400, 'Open/public mode is only allowed with YouTube Live to protect server bandwidth.', 'SELF_HOSTED_MUST_BE_GATED');
    }
    let batchName: string | null = null;
    if (data.batchId) {
      const { rows: bRows } = await database.query(
        'SELECT teacher_id, title FROM mcq_studio_lms_batches WHERE id = $1 LIMIT 1',
        [data.batchId],
      );
      if (!bRows[0]) throw new HttpError(404, 'Selected LMS batch not found.', 'BATCH_NOT_FOUND');
      if (String(bRows[0].teacher_id) !== user.id && !user.isSuperAdmin) {
        throw new HttpError(403, 'You can only schedule classes in your own LMS batches.', 'FORBIDDEN');
      }
      batchName = String(bRows[0].title ?? '');
    }

    const ytId = extractYouTubeId(data.youtubeUrl);
    if (data.streamMode === 'youtube' && !ytId) {
      throw new HttpError(400, 'Enter a valid YouTube Live URL when YouTube mode is selected.', 'INVALID_YOUTUBE_URL');
    }

    const computeRecurrenceDates = (baseIso: string, rule: 'none' | 'daily' | 'weekdays' | 'weekly', count: number): string[] => {
      if (rule === 'none' || count <= 1) return [baseIso];
      const dates: string[] = [baseIso];
      const cursor = new Date(baseIso);
      if (Number.isNaN(cursor.getTime())) return [baseIso];
      while (dates.length < count) {
        if (rule === 'daily') {
          cursor.setUTCDate(cursor.getUTCDate() + 1);
          dates.push(cursor.toISOString());
        } else if (rule === 'weekly') {
          cursor.setUTCDate(cursor.getUTCDate() + 7);
          dates.push(cursor.toISOString());
        } else if (rule === 'weekdays') {
          cursor.setUTCDate(cursor.getUTCDate() + 1);
          const day = cursor.getUTCDay();
          if (day !== 0 && day !== 6) {
            dates.push(cursor.toISOString());
          }
        }
      }
      return dates;
    };

    const totalOccurrences =
      data.recurringRule !== 'none' && data.scheduledAt
        ? Math.max(1, Math.min(12, data.recurringCount ?? (data.recurringRule === 'weekly' ? 4 : 5)))
        : 1;
    const occurrenceDates: (string | null)[] = data.scheduledAt
      ? computeRecurrenceDates(data.scheduledAt, data.recurringRule, totalOccurrences)
      : [null];

    if (data.scheduledAt && !data.forceOverlap) {
      for (const occDate of occurrenceDates) {
        if (!occDate) continue;
        const conflicts = await findScheduleConflicts(user.id, occDate, data.durationMinutes);
        if (conflicts.length > 0) {
          response.status(409).json({
            error: `Scheduling conflict with "${conflicts[0].title}".`,
            code: 'SCHEDULE_CONFLICT',
            conflicts,
            conflictingDate: occDate,
          });
          return;
        }
      }
    }

    // Pre-validate inline questions and load Question Bank / PDF Mart once so all occurrences share them
    for (let i = 0; i < data.questions.length; i += 1) {
      const q = data.questions[i];
      if (q.correctIndex >= q.options.length) {
        throw new HttpError(400, `Question #${i + 1}: correctIndex out of range.`, 'INVALID_QUESTION');
      }
    }

    let bankQuestionsToClone: Array<{ questionText: string; options: string[]; correctIndex: number; explanation: string }> = [];
    if (data.questionBankFolderId && ID_RE.test(data.questionBankFolderId)) {
      const { rows: bankRows } = await database.query(
        `SELECT question_text, options_json, correct_index, explanation
           FROM mcq_studio_bank_questions
          WHERE folder_id = $1 AND teacher_id = $2
          ORDER BY created_at ASC
          LIMIT 200`,
        [data.questionBankFolderId, user.id],
      );
      bankQuestionsToClone = bankRows
        .map((bq) => {
          const opts = Array.isArray(bq.options_json) ? bq.options_json.map(String) : [];
          if (opts.length < 2) return null;
          return {
            questionText: String(bq.question_text),
            options: opts,
            correctIndex: Math.max(0, Math.min(opts.length - 1, Number(bq.correct_index ?? 0))),
            explanation: String(bq.explanation ?? ''),
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null);
    }

    let pdfToAttach: { title: string; description: string; fileUrl: string; pricePaise: number } | null = null;
    if (data.attachedPdfId && ID_RE.test(data.attachedPdfId)) {
      const { rows: pdfRows } = await database.query(
        'SELECT title, description, file_url, default_price_paise FROM mcq_studio_pdf_mart WHERE id = $1 AND teacher_id = $2 LIMIT 1',
        [data.attachedPdfId, user.id],
      );
      if (pdfRows[0]) {
        pdfToAttach = {
          title: String(pdfRows[0].title),
          description: String(pdfRows[0].description ?? ''),
          fileUrl: String(pdfRows[0].file_url),
          pricePaise: Number(pdfRows[0].default_price_paise ?? 0),
        };
      }
    }

    const createdSessions: Array<Record<string, unknown>> = [];

    for (let occIdx = 0; occIdx < occurrenceDates.length; occIdx += 1) {
      const occScheduledAt = occurrenceDates[occIdx];
      const sessionId = `mcq-${randomUUID().slice(0, 12)}`;
      const streamPath = `live/${sessionId}`;
      const inviteCode =
        data.accessMode === 'invite_code'
          ? (occIdx === 0 && data.inviteCode?.trim() ? data.inviteCode.trim() : randomUUID().slice(0, 8).toUpperCase())
          : null;
      const occTitle =
        occurrenceDates.length > 1 ? `${data.title} (Part ${occIdx + 1}/${occurrenceDates.length})` : data.title;

      await database.query(
        `INSERT INTO mcq_studio_sessions (
           id, teacher_id, teacher_name, title, subject, chapter, description,
           youtube_url, youtube_video_id, theme_key, ticker_text, timer_seconds,
           batch_id, stream_mode, access_mode, stream_path, max_concurrent_viewers,
           invite_code, scheduled_at, duration_minutes, timezone, recurring_rule,
           recording_enabled, attached_pdf_id, allow_chat, allow_polls, status
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23,$24,$25,$26,'draft')`,
        [
          sessionId,
          user.id,
          user.name || 'Educator',
          occTitle,
          data.subject,
          data.chapter,
          data.description,
          data.youtubeUrl || null,
          ytId,
          data.themeKey,
          data.tickerText,
          data.timerSeconds,
          data.batchId || null,
          data.streamMode,
          data.accessMode,
          streamPath,
          data.maxConcurrentViewers,
          inviteCode,
          occScheduledAt,
          data.durationMinutes,
          data.timezone,
          data.recurringRule,
          data.recordingEnabled,
          data.attachedPdfId || null,
          data.allowChat,
          data.allowPolls,
        ],
      );

      let questionOrder = 0;
      for (const bq of bankQuestionsToClone) {
        await database.query(
          `INSERT INTO mcq_studio_questions (id, session_id, order_index, question_text, options_json, correct_index, explanation)
           VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7)`,
          [
            `mcqq-${randomUUID().slice(0, 12)}`,
            sessionId,
            questionOrder,
            bq.questionText,
            JSON.stringify(bq.options),
            bq.correctIndex,
            bq.explanation,
          ],
        );
        questionOrder += 1;
      }

      for (const q of data.questions) {
        await database.query(
          `INSERT INTO mcq_studio_questions (id, session_id, order_index, question_text, options_json, correct_index, explanation)
           VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7)`,
          [`mcqq-${randomUUID().slice(0, 12)}`, sessionId, questionOrder, q.questionText, JSON.stringify(q.options), q.correctIndex, q.explanation],
        );
        questionOrder += 1;
      }

      if (pdfToAttach) {
        await database.query(
          `INSERT INTO mcq_studio_notes (id, session_id, teacher_id, title, description, file_url, price_paise)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [
            `mcqn-${randomUUID().slice(0, 12)}`,
            sessionId,
            user.id,
            pdfToAttach.title,
            pdfToAttach.description,
            pdfToAttach.fileUrl,
            pdfToAttach.pricePaise,
          ],
        );
      }

      createdSessions.push({
        id: sessionId,
        batchId: data.batchId || null,
        batchName,
        teacherId: user.id,
        teacherName: user.name || 'Educator',
        title: occTitle,
        subject: data.subject,
        chapter: data.chapter,
        description: data.description,
        streamMode: data.streamMode,
        accessMode: data.accessMode,
        streamPath,
        inviteCode,
        scheduledAt: occScheduledAt,
        durationMinutes: data.durationMinutes,
        timezone: data.timezone,
        recurringRule: data.recurringRule,
        recordingEnabled: data.recordingEnabled,
        attachedPdfId: data.attachedPdfId || null,
        maxConcurrentViewers: data.maxConcurrentViewers,
        allowChat: data.allowChat,
        allowPolls: data.allowPolls,
        questionCount: questionOrder,
        status: 'draft',
      });
    }

    response.status(201).json({
      session: createdSessions[0],
      generatedSessions: createdSessions,
      recurrenceCount: createdSessions.length,
    });
  }));

  router.patch('/mcq-studio/live-lms/sessions/:id', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!ID_RE.test(id)) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const user = userOf(request);
    const data = parseBody(updateLmsLiveSessionSchema, request);

    const { rows: existingRows } = await database.query(
      'SELECT * FROM mcq_studio_sessions WHERE id = $1 LIMIT 1',
      [id],
    );
    const existing = existingRows[0];
    if (!existing) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    if (String(existing.teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Not authorized to edit this session.', 'FORBIDDEN');
    }

    const nextStreamMode = data.streamMode ?? String(existing.stream_mode ?? 'eltnoy_live');
    const nextAccessMode = data.accessMode ?? String(existing.access_mode ?? 'batch_only');
    const nextBatchId = data.batchId !== undefined ? data.batchId : (existing.batch_id ? String(existing.batch_id) : null);
    const nextYoutubeUrl = data.youtubeUrl !== undefined ? data.youtubeUrl : (existing.youtube_url ? String(existing.youtube_url) : null);
    const nextYoutubeId = extractYouTubeId(nextYoutubeUrl);

    if (nextAccessMode === 'batch_only' && !nextBatchId) {
      throw new HttpError(400, 'Select an LMS Batch for batch-gated live classes.', 'BATCH_REQUIRED');
    }
    if (nextAccessMode === 'public_youtube' && nextStreamMode !== 'youtube') {
      throw new HttpError(400, 'Open/public mode is only allowed with YouTube Live to protect server bandwidth.', 'SELF_HOSTED_MUST_BE_GATED');
    }
    if (nextStreamMode === 'youtube' && !nextYoutubeId) {
      throw new HttpError(400, 'Enter a valid YouTube Live URL when YouTube mode is selected.', 'INVALID_YOUTUBE_URL');
    }

    const nextScheduledAt = data.scheduledAt !== undefined ? data.scheduledAt : (existing.scheduled_at ? String(existing.scheduled_at) : null);
    const nextDuration = data.durationMinutes ?? Number(existing.duration_minutes ?? 30);
    const nextStatus = data.status ?? String(existing.status ?? 'draft');

    if (nextScheduledAt && nextStatus !== 'cancelled' && !data.forceOverlap && (data.scheduledAt !== undefined || data.durationMinutes !== undefined)) {
      const conflicts = await findScheduleConflicts(user.id, nextScheduledAt, nextDuration, id);
      if (conflicts.length > 0) {
        response.status(409).json({
          error: `Scheduling conflict with "${conflicts[0].title}".`,
          code: 'SCHEDULE_CONFLICT',
          conflicts,
        });
        return;
      }
    }

    const nextInviteCode =
      nextAccessMode === 'invite_code'
        ? (existing.invite_code ? String(existing.invite_code) : randomUUID().slice(0, 8).toUpperCase())
        : existing.invite_code;

    const cancelledAt =
      data.status === 'cancelled'
        ? new Date().toISOString()
        : data.status === 'draft'
          ? null
          : existing.cancelled_at ?? null;

    const { rows } = await database.query(
      `UPDATE mcq_studio_sessions
          SET title = $2,
              subject = $3,
              chapter = $4,
              description = $5,
              batch_id = $6,
              stream_mode = $7,
              access_mode = $8,
              youtube_url = $9,
              youtube_video_id = $10,
              invite_code = $11,
              scheduled_at = $12,
              duration_minutes = $13,
              timezone = $14,
              recurring_rule = $15,
              recording_enabled = $16,
              allow_chat = $17,
              allow_polls = $18,
              max_concurrent_viewers = $19,
              attached_pdf_id = $20,
              status = $21,
              cancelled_at = $22,
              updated_at = NOW()
        WHERE id = $1
        RETURNING *`,
      [
        id,
        data.title ?? existing.title,
        data.subject ?? existing.subject,
        data.chapter ?? existing.chapter ?? '',
        data.description ?? existing.description ?? '',
        nextBatchId,
        nextStreamMode,
        nextAccessMode,
        nextYoutubeUrl,
        nextYoutubeId,
        nextInviteCode,
        nextScheduledAt,
        nextDuration,
        data.timezone ?? existing.timezone ?? 'Asia/Kolkata',
        data.recurringRule ?? existing.recurring_rule ?? 'none',
        data.recordingEnabled ?? (existing.recording_enabled === undefined ? true : Boolean(existing.recording_enabled)),
        data.allowChat ?? Boolean(existing.allow_chat ?? true),
        data.allowPolls ?? Boolean(existing.allow_polls ?? true),
        data.maxConcurrentViewers ?? Number(existing.max_concurrent_viewers ?? 60),
        data.attachedPdfId !== undefined ? data.attachedPdfId : (existing.attached_pdf_id ?? null),
        nextStatus,
        cancelledAt,
      ],
    );

    response.json({ session: mapStudioSessionRow(rows[0]) });
  }));

  router.post('/mcq-studio/live-lms/sessions/:id/import-folder', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!ID_RE.test(id)) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const user = userOf(request);
    const body = request.body as { folderId?: string; replaceExisting?: boolean } | undefined;
    const folderId = typeof body?.folderId === 'string' ? body.folderId.trim() : '';
    const replaceExisting = Boolean(body?.replaceExisting);
    if (!ID_RE.test(folderId)) {
      throw new HttpError(400, 'Select a valid MCQ Series / Question Bank folder.', 'INVALID_FOLDER');
    }

    const { rows: sessRows } = await database.query(
      'SELECT id, teacher_id FROM mcq_studio_sessions WHERE id = $1 LIMIT 1',
      [id],
    );
    const sess = sessRows[0];
    if (!sess) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    if (String(sess.teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Not authorized to import MCQs into this session.', 'FORBIDDEN');
    }

    const { rows: bankRows } = await database.query(
      `SELECT question_text, options_json, correct_index, explanation
         FROM mcq_studio_bank_questions
        WHERE folder_id = $1 AND teacher_id = $2
        ORDER BY created_at ASC
        LIMIT 200`,
      [folderId, user.id],
    );
    if (bankRows.length === 0) {
      throw new HttpError(400, 'Selected MCQ Series has no questions yet.', 'EMPTY_FOLDER');
    }

    let orderIdx = 0;
    if (replaceExisting) {
      await database.query('UPDATE mcq_studio_questions SET is_active = false WHERE session_id = $1', [id]);
    } else {
      const { rows: maxRows } = await database.query(
        'SELECT COALESCE(MAX(order_index), -1)::int AS max_idx FROM mcq_studio_questions WHERE session_id = $1 AND is_active = true',
        [id],
      );
      orderIdx = Number(maxRows[0]?.max_idx ?? -1) + 1;
    }

    let importedCount = 0;
    for (const bq of bankRows) {
      const opts = Array.isArray(bq.options_json) ? bq.options_json.map(String) : [];
      if (opts.length < 2) continue;
      const correctIdx = Math.max(0, Math.min(opts.length - 1, Number(bq.correct_index ?? 0)));
      await database.query(
        `INSERT INTO mcq_studio_questions (id, session_id, order_index, question_text, options_json, correct_index, explanation)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7)`,
        [
          `mcqq-${randomUUID().slice(0, 12)}`,
          id,
          orderIdx,
          String(bq.question_text),
          JSON.stringify(opts),
          correctIdx,
          String(bq.explanation ?? ''),
        ],
      );
      orderIdx += 1;
      importedCount += 1;
    }

    await database.query(
      `UPDATE mcq_studio_sessions
          SET current_question_index = CASE WHEN $2 THEN 0 ELSE current_question_index END,
              updated_at = NOW()
        WHERE id = $1`,
      [id, replaceExisting],
    );

    broadcastSessionEvent(id, { type: 'questions_imported', sessionId: id, importedCount });
    response.json({ ok: true, sessionId: id, importedCount, totalQuestions: orderIdx });
  }));

  router.post('/mcq-studio/live-lms/sessions/:id/duplicate', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!ID_RE.test(id)) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const user = userOf(request);

    const { rows: existingRows } = await database.query(
      'SELECT * FROM mcq_studio_sessions WHERE id = $1 LIMIT 1',
      [id],
    );
    const src = existingRows[0];
    if (!src) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    if (String(src.teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Not authorized to duplicate this session.', 'FORBIDDEN');
    }

    const newId = `mcq-${randomUUID().slice(0, 12)}`;
    const newStreamPath = `live/${newId}`;
    const newInviteCode =
      String(src.access_mode ?? '') === 'invite_code' ? randomUUID().slice(0, 8).toUpperCase() : null;
    const copyTitle = `${String(src.title)} (Copy)`.slice(0, 160);

    const { rows: inserted } = await database.query(
      `INSERT INTO mcq_studio_sessions (
         id, teacher_id, teacher_name, title, subject, chapter, description,
         youtube_url, youtube_video_id, theme_key, ticker_text, timer_seconds,
         batch_id, stream_mode, access_mode, stream_path, max_concurrent_viewers,
         invite_code, scheduled_at, duration_minutes, timezone, recurring_rule,
         recording_enabled, attached_pdf_id, allow_chat, allow_polls, status
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,NULL,$19,$20,$21,$22,$23,$24,$25,'draft')
       RETURNING *`,
      [
        newId,
        user.id,
        String(src.teacher_name ?? user.name ?? 'Educator'),
        copyTitle,
        String(src.subject ?? 'General'),
        String(src.chapter ?? ''),
        String(src.description ?? ''),
        src.youtube_url ?? null,
        src.youtube_video_id ?? null,
        String(src.theme_key ?? 'emerald'),
        String(src.ticker_text ?? ''),
        Number(src.timer_seconds ?? 30),
        src.batch_id ?? null,
        String(src.stream_mode ?? 'eltnoy_live'),
        String(src.access_mode ?? 'batch_only'),
        newStreamPath,
        Number(src.max_concurrent_viewers ?? 60),
        newInviteCode,
        Number(src.duration_minutes ?? 30),
        String(src.timezone ?? 'Asia/Kolkata'),
        String(src.recurring_rule ?? 'none'),
        src.recording_enabled === undefined ? true : Boolean(src.recording_enabled),
        src.attached_pdf_id ?? null,
        Boolean(src.allow_chat ?? true),
        Boolean(src.allow_polls ?? true),
      ],
    );

    const { rows: qRows } = await database.query(
      'SELECT order_index, question_text, options_json, correct_index, explanation FROM mcq_studio_questions WHERE session_id = $1 AND is_active = true ORDER BY order_index ASC',
      [id],
    );
    for (const q of qRows) {
      await database.query(
        `INSERT INTO mcq_studio_questions (id, session_id, order_index, question_text, options_json, correct_index, explanation)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7)`,
        [
          `mcqq-${randomUUID().slice(0, 12)}`,
          newId,
          Number(q.order_index ?? 0),
          String(q.question_text),
          JSON.stringify(Array.isArray(q.options_json) ? q.options_json : []),
          Number(q.correct_index ?? 0),
          String(q.explanation ?? ''),
        ],
      );
    }

    response.status(201).json({
      session: {
        ...mapStudioSessionRow(inserted[0]),
        questionCount: qRows.length,
      },
    });
  }));

  router.delete('/mcq-studio/live-lms/sessions/:id', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!ID_RE.test(id)) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const user = userOf(request);

    const { rows: existingRows } = await database.query(
      'SELECT id, teacher_id, status FROM mcq_studio_sessions WHERE id = $1 LIMIT 1',
      [id],
    );
    const existing = existingRows[0];
    if (!existing) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    if (String(existing.teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Not authorized to delete this session.', 'FORBIDDEN');
    }
    if (String(existing.status) === 'live') {
      throw new HttpError(409, 'End the live class before deleting it.', 'CANNOT_DELETE_LIVE');
    }

    await database.query('DELETE FROM mcq_studio_sessions WHERE id = $1', [id]);
    response.json({ ok: true, deletedId: id });
  }));

  router.post('/mcq-studio/live-lms/sessions/:id/broadcast-token', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!ID_RE.test(id)) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const user = userOf(request);

    const { rows } = await database.query(
      'SELECT id, teacher_id, stream_mode, stream_path, status FROM mcq_studio_sessions WHERE id = $1 LIMIT 1',
      [id],
    );
    const sess = rows[0];
    if (!sess) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    if (String(sess.teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Only the session teacher can broadcast.', 'FORBIDDEN');
    }

    const streamPath = String(sess.stream_path || `live/${id}`);
    const expiresAtMs = Date.now() + 4 * 3_600_000;
    const publishToken = signLiveStreamToken({
      role: 'publish',
      path: streamPath,
      sessionId: id,
      actorId: user.id,
      deviceId: `teacher-${randomUUID().slice(0, 8)}`,
      exp: expiresAtMs,
    });

    const basePublicUrl = (process.env.ELTNOY_LIVE_PUBLIC_BASE_URL || '').replace(/\/+$/, '');
    const rtmpHost = (process.env.ELTNOY_LIVE_RTMP_HOST || 'eltnoy.com').trim();
    const whipUrl = `${basePublicUrl}/live-stream/webrtc/${streamPath}/whip?token=${encodeURIComponent(publishToken)}`;
    const whepPreviewUrl = `${basePublicUrl}/live-stream/webrtc/${streamPath}/whep?token=${encodeURIComponent(publishToken)}`;
    const hlsPreviewUrl = `${basePublicUrl}/live-stream/hls/${streamPath}/index.m3u8?token=${encodeURIComponent(publishToken)}`;

    response.json({
      sessionId: id,
      streamMode: String(sess.stream_mode ?? 'eltnoy_live'),
      streamPath,
      publishToken,
      expiresAt: new Date(expiresAtMs).toISOString(),
      whipUrl,
      whepPreviewUrl,
      hlsPreviewUrl,
      rtmpServerUrl: `rtmp://${rtmpHost}:1935/live`,
      rtmpStreamKey: `${id}?token=${publishToken}`,
      recommendedPreset: {
        videoWidth: 854,
        videoHeight: 480,
        frameRate: 24,
        maxVideoBitrateKbps: 750,
        audioBitrateKbps: 64,
      },
    });
  }));

  router.post('/mcq-studio/live-lms/sessions/:id/watch-token', requireMcqAuth, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!ID_RE.test(id)) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const user = userOf(request);
    const data = parseBody(watchTokenSchema, request);

    const { rows } = await database.query(
      'SELECT * FROM mcq_studio_sessions WHERE id = $1 LIMIT 1',
      [id],
    );
    const sess = rows[0];
    if (!sess) throw new HttpError(404, 'Live session not found.', 'NOT_FOUND');

    const isTeacherOwner = String(sess.teacher_id) === user.id || user.isSuperAdmin;
    const access = await verifyStudentSessionAccess(sess, user.id, isTeacherOwner, data.inviteCode);
    if (!access.allowed) {
      throw new HttpError(403, access.reason || 'Enrollment required to watch this live class.', 'LMS_ACCESS_DENIED');
    }

    const maxViewers = Number(sess.max_concurrent_viewers ?? 60);
    const currentViewers = getActiveViewerCount(id);
    if (!isTeacherOwner && currentViewers >= maxViewers) {
      throw new HttpError(503, `Classroom capacity (${maxViewers} students) is currently full.`, 'CLASSROOM_FULL');
    }

    const deviceSessionId = data.deviceSessionId?.trim() || `dev-${randomUUID().slice(0, 12)}`;
    registerActiveViewer(id, user.id, deviceSessionId);

    // Record LMS Live Attendance
    if (!isTeacherOwner) {
      await database.query(
        `INSERT INTO mcq_studio_live_attendance (id, session_id, batch_id, student_id, student_name, device_session_id)
         VALUES ($1,$2,$3,$4,$5,$6)
         ON CONFLICT (session_id, student_id)
         DO UPDATE SET last_ping_at = NOW(), left_at = NULL, device_session_id = EXCLUDED.device_session_id`,
        [`att-${randomUUID().slice(0, 12)}`, id, sess.batch_id || null, user.id, user.name || 'Student', deviceSessionId],
      );
    }

    const streamPath = String(sess.stream_path || `live/${id}`);
    const expiresAtMs = Date.now() + 2 * 3_600_000;
    const watchToken = signLiveStreamToken({
      role: 'read',
      path: streamPath,
      sessionId: id,
      actorId: user.id,
      deviceId: deviceSessionId,
      exp: expiresAtMs,
    });

    const basePublicUrl = (process.env.ELTNOY_LIVE_PUBLIC_BASE_URL || '').replace(/\/+$/, '');
    response.json({
      sessionId: id,
      streamMode: String(sess.stream_mode ?? 'eltnoy_live'),
      status: String(sess.status),
      youtubeVideoId: sess.youtube_video_id ? String(sess.youtube_video_id) : null,
      whepUrl: `${basePublicUrl}/live-stream/webrtc/${streamPath}/whep?token=${encodeURIComponent(watchToken)}`,
      hlsUrl: `${basePublicUrl}/live-stream/hls/${streamPath}/index.m3u8?token=${encodeURIComponent(watchToken)}`,
      watchToken,
      deviceSessionId,
      expiresAt: new Date(expiresAtMs).toISOString(),
      activeViewers: getActiveViewerCount(id),
      maxConcurrentViewers: maxViewers,
      allowChat: Boolean(sess.allow_chat),
      allowPolls: Boolean(sess.allow_polls),
    });
  }));

  // -------------------------------------------------------------------------
  // 4. Live Attendance Heartbeat & Teacher Attendance Export
  // -------------------------------------------------------------------------

  router.post('/mcq-studio/live-lms/sessions/:id/heartbeat', requireMcqAuth, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!ID_RE.test(id)) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const user = userOf(request);
    const data = parseBody(heartbeatSchema, request);

    if (data.deviceSessionId) {
      if (!isDeviceStillActive(id, user.id, data.deviceSessionId)) {
        throw new HttpError(409, 'Your account opened this live class on another device.', 'SESSION_SUPERSEDED');
      }
      registerActiveViewer(id, user.id, data.deviceSessionId);
    }

    await database.query(
      `UPDATE mcq_studio_live_attendance
          SET last_ping_at = NOW(),
              watch_seconds = watch_seconds + $3
        WHERE session_id = $1 AND student_id = $2`,
      [id, user.id, data.deltaSeconds],
    );

    response.json({ ok: true, activeViewers: getActiveViewerCount(id) });
  }));

  router.get('/mcq-studio/live-lms/sessions/:id/attendance', requireMcqTeacher, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!ID_RE.test(id)) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const user = userOf(request);
    const { rows: sessRows } = await database.query(
      'SELECT teacher_id FROM mcq_studio_sessions WHERE id = $1 LIMIT 1',
      [id],
    );
    if (!sessRows[0]) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    if (String(sessRows[0].teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Not authorized to view attendance.', 'FORBIDDEN');
    }

    const { rows } = await database.query(
      `SELECT student_id, student_name, joined_at, last_ping_at, watch_seconds
         FROM mcq_studio_live_attendance
        WHERE session_id = $1
        ORDER BY watch_seconds DESC, joined_at ASC`,
      [id],
    );
    const now = Date.now();
    response.json({
      activeViewers: getActiveViewerCount(id),
      totalAttendees: rows.length,
      attendance: rows.map((r) => ({
        studentId: String(r.student_id),
        studentName: String(r.student_name ?? 'Student'),
        joinedAt: r.joined_at,
        lastPingAt: r.last_ping_at,
        watchSeconds: Number(r.watch_seconds ?? 0),
        isOnline: r.last_ping_at ? now - new Date(String(r.last_ping_at)).getTime() <= VIEWER_TTL_MS : false,
      })),
    });
  }));

  // -------------------------------------------------------------------------
  // 5. Live Interactive MCQ Polls (SSE-synced)
  // -------------------------------------------------------------------------

  async function buildPollSummary(pollRow: Row, revealCorrect: boolean) {
    const pollId = String(pollRow.id);
    const options = Array.isArray(pollRow.options_json) ? (pollRow.options_json as string[]) : [];
    const { rows: voteRows } = await database.query(
      `SELECT selected_index, count(*)::int AS cnt
         FROM mcq_studio_live_poll_votes
        WHERE poll_id = $1
        GROUP BY selected_index`,
      [pollId],
    );
    const counts = options.map(() => 0);
    let totalVotes = 0;
    for (const v of voteRows) {
      const idx = Number(v.selected_index);
      const cnt = Number(v.cnt ?? 0);
      if (idx >= 0 && idx < counts.length) counts[idx] = cnt;
      totalVotes += cnt;
    }
    return {
      id: pollId,
      sessionId: String(pollRow.session_id),
      questionId: pollRow.question_id ? String(pollRow.question_id) : null,
      questionText: String(pollRow.question_text),
      options,
      status: String(pollRow.status),
      correctIndex: revealCorrect || String(pollRow.status) === 'closed'
        ? (pollRow.correct_index === null || pollRow.correct_index === undefined ? null : Number(pollRow.correct_index))
        : null,
      counts,
      totalVotes,
      createdAt: pollRow.created_at,
      closedAt: pollRow.closed_at,
    };
  }

  router.get('/mcq-studio/live-lms/sessions/:id/polls', requireMcqAuth, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!ID_RE.test(id)) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const user = userOf(request);
    const { rows: sessRows } = await database.query('SELECT * FROM mcq_studio_sessions WHERE id = $1 LIMIT 1', [id]);
    if (!sessRows[0]) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const isOwner = String(sessRows[0].teacher_id) === user.id || user.isSuperAdmin;
    const access = await verifyStudentSessionAccess(sessRows[0], user.id, isOwner);
    if (!access.allowed) throw new HttpError(403, access.reason || 'Access denied.', 'LMS_ACCESS_DENIED');

    const { rows } = await database.query(
      'SELECT * FROM mcq_studio_live_polls WHERE session_id = $1 ORDER BY created_at DESC LIMIT 20',
      [id],
    );
    const polls = await Promise.all(rows.map((p) => buildPollSummary(p, isOwner)));
    response.json({ polls });
  }));

  router.post('/mcq-studio/live-lms/sessions/:id/polls', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!ID_RE.test(id)) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const user = userOf(request);
    const data = parseBody(createPollSchema, request);

    const { rows: sessRows } = await database.query('SELECT teacher_id FROM mcq_studio_sessions WHERE id = $1 LIMIT 1', [id]);
    if (!sessRows[0]) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    if (String(sessRows[0].teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Only the session teacher can launch live polls.', 'FORBIDDEN');
    }

    // Close any previous open poll for this session
    await database.query(
      `UPDATE mcq_studio_live_polls SET status = 'closed', closed_at = NOW() WHERE session_id = $1 AND status = 'open'`,
      [id],
    );

    const pollId = `poll-${randomUUID().slice(0, 12)}`;
    const { rows } = await database.query(
      `INSERT INTO mcq_studio_live_polls (id, session_id, teacher_id, question_id, question_text, options_json, correct_index, status)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7,'open')
       RETURNING *`,
      [pollId, id, user.id, data.questionId || null, data.questionText, JSON.stringify(data.options), data.correctIndex ?? null],
    );
    const studentPoll = await buildPollSummary(rows[0], false);
    const teacherPoll = await buildPollSummary(rows[0], true);
    broadcastSessionEvent(id, { type: 'poll_opened', poll: studentPoll });
    response.status(201).json({ poll: teacherPoll });
  }));

  router.post('/mcq-studio/live-lms/polls/:pollId/vote', requireMcqAuth, writeLimiter, asyncRoute(async (request, response) => {
    const pollId = String(request.params.pollId ?? '');
    if (!ID_RE.test(pollId)) throw new HttpError(404, 'Poll not found.', 'NOT_FOUND');
    const user = userOf(request);
    const data = parseBody(votePollSchema, request);

    const { rows: pollRows } = await database.query('SELECT * FROM mcq_studio_live_polls WHERE id = $1 LIMIT 1', [pollId]);
    const poll = pollRows[0];
    if (!poll) throw new HttpError(404, 'Poll not found.', 'NOT_FOUND');
    if (String(poll.status) !== 'open') {
      throw new HttpError(409, 'This live poll is already closed.', 'POLL_CLOSED');
    }
    const options = Array.isArray(poll.options_json) ? poll.options_json : [];
    if (data.selectedIndex >= options.length) {
      throw new HttpError(400, 'Selected option is out of range.', 'INVALID_OPTION');
    }

    const sessionId = String(poll.session_id);
    const { rows: sessRows } = await database.query('SELECT * FROM mcq_studio_sessions WHERE id = $1 LIMIT 1', [sessionId]);
    if (!sessRows[0]) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const isOwner = String(sessRows[0].teacher_id) === user.id || user.isSuperAdmin;
    const access = await verifyStudentSessionAccess(sessRows[0], user.id, isOwner);
    if (!access.allowed) throw new HttpError(403, access.reason || 'Access denied.', 'LMS_ACCESS_DENIED');

    await database.query(
      `INSERT INTO mcq_studio_live_poll_votes (poll_id, student_id, student_name, selected_index, response_ms)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (poll_id, student_id) DO NOTHING`,
      [pollId, user.id, user.name || 'Student', data.selectedIndex, data.responseMs],
    );

    const summary = await buildPollSummary(poll, false);
    broadcastSessionEvent(sessionId, { type: 'poll_updated', poll: summary });
    response.json({ poll: summary, selectedIndex: data.selectedIndex });
  }));

  router.post('/mcq-studio/live-lms/polls/:pollId/close', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const pollId = String(request.params.pollId ?? '');
    if (!ID_RE.test(pollId)) throw new HttpError(404, 'Poll not found.', 'NOT_FOUND');
    const user = userOf(request);

    const { rows: pollRows } = await database.query('SELECT * FROM mcq_studio_live_polls WHERE id = $1 LIMIT 1', [pollId]);
    if (!pollRows[0]) throw new HttpError(404, 'Poll not found.', 'NOT_FOUND');
    if (String(pollRows[0].teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Not authorized to close this poll.', 'FORBIDDEN');
    }

    const { rows } = await database.query(
      `UPDATE mcq_studio_live_polls SET status = 'closed', closed_at = NOW() WHERE id = $1 RETURNING *`,
      [pollId],
    );
    const summary = await buildPollSummary(rows[0], true);
    broadcastSessionEvent(String(rows[0].session_id), { type: 'poll_closed', poll: summary });
    response.json({ poll: summary });
  }));

  // -------------------------------------------------------------------------
  // 6. Live Classroom Chat & Doubt Queue (SSE-synced)
  // -------------------------------------------------------------------------

  router.get('/mcq-studio/live-lms/sessions/:id/chat', requireMcqAuth, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!ID_RE.test(id)) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const user = userOf(request);
    const { rows: sessRows } = await database.query('SELECT * FROM mcq_studio_sessions WHERE id = $1 LIMIT 1', [id]);
    if (!sessRows[0]) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const isOwner = String(sessRows[0].teacher_id) === user.id || user.isSuperAdmin;
    const access = await verifyStudentSessionAccess(sessRows[0], user.id, isOwner);
    if (!access.allowed) throw new HttpError(403, access.reason || 'Access denied.', 'LMS_ACCESS_DENIED');

    const { rows } = await database.query(
      `SELECT id, session_id, sender_id, sender_role, sender_name, message, is_doubt, is_pinned, is_resolved, created_at
         FROM mcq_studio_live_chat
        WHERE session_id = $1 AND is_deleted = false
        ORDER BY created_at DESC
        LIMIT 100`,
      [id],
    );
    response.json({
      messages: rows.reverse().map((r) => ({
        id: String(r.id),
        sessionId: String(r.session_id),
        senderId: String(r.sender_id),
        senderRole: String(r.sender_role),
        senderName: String(r.sender_name),
        message: String(r.message),
        isDoubt: Boolean(r.is_doubt),
        isPinned: Boolean(r.is_pinned),
        isResolved: Boolean(r.is_resolved),
        createdAt: r.created_at,
      })),
    });
  }));

  router.post('/mcq-studio/live-lms/sessions/:id/chat', requireMcqAuth, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!ID_RE.test(id)) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const user = userOf(request);
    const data = parseBody(postChatSchema, request);

    const { rows: sessRows } = await database.query('SELECT * FROM mcq_studio_sessions WHERE id = $1 LIMIT 1', [id]);
    const sess = sessRows[0];
    if (!sess) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const isOwner = String(sess.teacher_id) === user.id || user.isSuperAdmin;
    if (!isOwner && !sess.allow_chat) {
      throw new HttpError(403, 'Chat is disabled for this live class.', 'CHAT_DISABLED');
    }
    const access = await verifyStudentSessionAccess(sess, user.id, isOwner);
    if (!access.allowed) throw new HttpError(403, access.reason || 'Access denied.', 'LMS_ACCESS_DENIED');

    const msgId = `msg-${randomUUID().slice(0, 12)}`;
    const senderRole = isOwner ? 'teacher' : 'student';
    const { rows } = await database.query(
      `INSERT INTO mcq_studio_live_chat (id, session_id, sender_id, sender_role, sender_name, message, is_doubt)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING *`,
      [msgId, id, user.id, senderRole, user.name || (isOwner ? 'Educator' : 'Student'), data.message, data.isDoubt],
    );
    const msg = {
      id: String(rows[0].id),
      sessionId: id,
      senderId: user.id,
      senderRole,
      senderName: String(rows[0].sender_name),
      message: String(rows[0].message),
      isDoubt: Boolean(rows[0].is_doubt),
      isPinned: false,
      isResolved: false,
      createdAt: rows[0].created_at,
    };
    broadcastSessionEvent(id, { type: 'chat_message', message: msg });
    response.status(201).json({ message: msg });
  }));

  router.patch('/mcq-studio/live-lms/chat/:msgId', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const msgId = String(request.params.msgId ?? '');
    if (!ID_RE.test(msgId)) throw new HttpError(404, 'Message not found.', 'NOT_FOUND');
    const user = userOf(request);
    const data = parseBody(moderateChatSchema, request);

    const { rows: msgRows } = await database.query(
      `SELECT c.*, s.teacher_id
         FROM mcq_studio_live_chat c
         JOIN mcq_studio_sessions s ON s.id = c.session_id
        WHERE c.id = $1 LIMIT 1`,
      [msgId],
    );
    const row = msgRows[0];
    if (!row) throw new HttpError(404, 'Message not found.', 'NOT_FOUND');
    if (String(row.teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Not authorized to moderate this chat.', 'FORBIDDEN');
    }

    const { rows } = await database.query(
      `UPDATE mcq_studio_live_chat
          SET is_pinned = $2, is_resolved = $3, is_deleted = $4
        WHERE id = $1
        RETURNING *`,
      [
        msgId,
        data.isPinned ?? row.is_pinned,
        data.isResolved ?? row.is_resolved,
        data.isDeleted ?? row.is_deleted,
      ],
    );
    broadcastSessionEvent(String(row.session_id), {
      type: 'chat_moderated',
      messageId: msgId,
      isPinned: Boolean(rows[0].is_pinned),
      isResolved: Boolean(rows[0].is_resolved),
      isDeleted: Boolean(rows[0].is_deleted),
    });
    response.json({ message: rows[0] });
  }));
}
