import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Request, RequestHandler, Response, Router } from 'express';
import { z } from 'zod';
import { HttpError } from './pdfMart.js';

type Row = Record<string, unknown>;

export interface McqRecordingsQueryClient {
  query(text: string, params?: unknown[]): Promise<{ rows: Row[]; rowCount?: number | null }>;
}

export interface McqRecordingsDeps {
  router: Router;
  database: McqRecordingsQueryClient;
  publicLimiter: RequestHandler;
  writeLimiter: RequestHandler;
  requireMcqAuth: RequestHandler;
  requireMcqTeacher: RequestHandler;
  asyncRoute: (fn: (req: Request, res: Response) => Promise<void>) => RequestHandler;
  userOf: (req: Request) => { id: string; loginId: string; name: string; role: string; isSuperAdmin: boolean };
  resolveActorFromCookies: (req: Request) => Promise<{ id: string; name?: string; displayName?: string; email?: string; isTeacher?: boolean; isStudent?: boolean } | null>;
  recordingsDir: () => string;
  ensureWallet: (userId: string) => Promise<{
    userId: string;
    storageQuotaBytes: number;
    storageUsedBytes: number;
    storageReservedBytes?: number;
  }>;
  maxCloudVideoBytes: number;
}

const ID_RE = /^[a-zA-Z0-9_-]{4,80}$/;
const PLAYBACK_TOKEN_TTL_SECONDS = 900; // 15 minutes
const UPLOAD_SESSION_TTL_SECONDS = 3600; // 1 hour
const TRASH_RETENTION_DAYS = 30;
const ALLOWED_MIME_TYPES = ['video/webm', 'video/mp4'] as const;

const STORAGE_PACKS = [
  { code: 'STORAGE_10GB_199', label: '10 GB Cloud', gb: 10, bytes: 10 * 1024 * 1024 * 1024, amountPaise: 19900, amountInr: 199 },
  { code: 'STORAGE_50GB_499', label: '50 GB Pro Cloud', gb: 50, bytes: 50 * 1024 * 1024 * 1024, amountPaise: 49900, amountInr: 499, highlight: true },
  { code: 'STORAGE_200GB_1499', label: '200 GB Academy Cloud', gb: 200, bytes: 200 * 1024 * 1024 * 1024, amountPaise: 149900, amountInr: 1499 },
] as const;

// ---------------------------------------------------------------------------
// Pure Helpers (Exported for unit testing)
// ---------------------------------------------------------------------------

export function parseYouTubeVideoId(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  let candidate = '';
  if (host === 'youtu.be') {
    candidate = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
  } else if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    if (parsed.pathname === '/watch') {
      candidate = parsed.searchParams.get('v') ?? '';
    } else {
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts.length >= 2 && (parts[0] === 'embed' || parts[0] === 'shorts' || parts[0] === 'live')) {
        candidate = parts[1];
      }
    }
  } else {
    return null;
  }
  return /^[a-zA-Z0-9_-]{11}$/.test(candidate) ? candidate : null;
}

export interface PlaybackTokenPayload {
  recordingId: string;
  actorId: string;
  version: number;
  exp: number;
}

function getPlaybackSecret(): string {
  return (
    process.env.ELTNOY_RECORDING_TOKEN_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim() ||
    process.env.DATABASE_URL?.trim() ||
    'eltnoy-local-recording-playback-dev-secret'
  );
}

export function signPlaybackToken(payload: PlaybackTokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = createHmac('sha256', getPlaybackSecret()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyPlaybackToken(token: string, nowUnixSec = Math.floor(Date.now() / 1000)): PlaybackTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expected = createHmac('sha256', getPlaybackSecret()).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as PlaybackTokenPayload;
    if (!parsed || typeof parsed.recordingId !== 'string' || typeof parsed.exp !== 'number') return null;
    if (parsed.exp < nowUnixSec) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function computeBoundedProgressUpdate(params: {
  prevResumeSeconds: number;
  prevWatchedSeconds: number;
  prevMaxPositionSeconds: number;
  prevCompleted: boolean;
  reportedPositionSeconds: number;
  reportedDeltaSeconds: number;
  durationSeconds: number;
  elapsedWallSeconds: number;
}): {
  resumeSeconds: number;
  watchedSeconds: number;
  maxPositionSeconds: number;
  completed: boolean;
} {
  const duration = Math.max(0, Math.round(params.durationSeconds));
  const clampedPos = duration > 0
    ? Math.max(0, Math.min(duration, Math.round(params.reportedPositionSeconds)))
    : Math.max(0, Math.round(params.reportedPositionSeconds));
  // Bound watched delta to prevent counting skipped seeks or inflated replays.
  // Also cap against wall-clock elapsed seconds (with a small 2.2x tolerance for 2x playback speed).
  const maxWallDelta = Math.max(5, Math.min(120, Math.round(Math.max(1, params.elapsedWallSeconds) * 2.2)));
  const safeDelta = Math.max(0, Math.min(Math.round(params.reportedDeltaSeconds), maxWallDelta));
  const rawWatched = params.prevWatchedSeconds + safeDelta;
  const watchedSeconds = duration > 0 ? Math.min(duration, rawWatched) : rawWatched;
  const maxPositionSeconds = Math.max(params.prevMaxPositionSeconds, clampedPos);
  const completed = params.prevCompleted || (duration > 0 && watchedSeconds >= Math.floor(duration * 0.9));
  return {
    resumeSeconds: clampedPos,
    watchedSeconds,
    maxPositionSeconds,
    completed,
  };
}

export function validateTransitionToPublished(params: {
  mediaState: string;
  visibility: 'private' | 'batches' | 'public';
  batchIdsCount: number;
  deletedAt: string | null;
}): { ok: true } | { ok: false; code: string; message: string } {
  if (params.deletedAt) {
    return { ok: false, code: 'IN_TRASH', message: 'Restore this recording from Trash before publishing.' };
  }
  if (params.mediaState !== 'ready') {
    return {
      ok: false,
      code: 'MEDIA_NOT_READY',
      message: `Cannot publish while media state is "${params.mediaState}". Wait until processing finishes.`,
    };
  }
  if (params.visibility === 'batches' && params.batchIdsCount === 0) {
    return {
      ok: false,
      code: 'BATCH_REQUIRED',
      message: 'Assign at least one LMS batch before publishing to batches.',
    };
  }
  return { ok: true };
}

export function encodeRecordingCursor(createdAt: string, id: string): string {
  return Buffer.from(JSON.stringify({ createdAt, id }), 'utf8').toString('base64url');
}

export function decodeRecordingCursor(cursor: string): { createdAt: string; id: string } | null {
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as { createdAt?: unknown; id?: unknown };
    if (typeof parsed.createdAt !== 'string' || typeof parsed.id !== 'string') return null;
    if (!ID_RE.test(parsed.id)) return null;
    return { createdAt: parsed.createdAt, id: parsed.id };
  } catch {
    return null;
  }
}

function iso(v: unknown): string | null {
  if (!v) return null;
  if (v instanceof Date) return v.toISOString();
  const s = String(v);
  return s ? s : null;
}

export function mapEnhancedRecordingRow(row: Row, batchIds: string[] = [], batchTitles: string[] = []) {
  const id = String(row.id);
  const isPublic = Boolean(row.is_public);
  const publicationState = String(row.publication_state || (isPublic ? 'published' : 'draft')) as 'draft' | 'scheduled' | 'published';
  const visibility = String(row.visibility || (isPublic ? 'public' : (batchIds.length > 0 ? 'batches' : 'private'))) as 'private' | 'batches' | 'public';
  const mediaState = String(row.media_state || 'ready') as 'uploading' | 'processing' | 'ready' | 'failed';
  const externalProvider = row.external_provider ? String(row.external_provider) : null;
  const externalVideoId = row.external_video_id ? String(row.external_video_id) : null;
  return {
    id,
    teacherId: String(row.teacher_id),
    teacherName: String(row.teacher_name ?? 'Educator'),
    sessionId: row.session_id ? String(row.session_id) : null,
    title: String(row.title),
    description: String(row.description ?? ''),
    subject: String(row.subject ?? 'General'),
    courseName: String(row.course_name ?? ''),
    chapterName: String(row.chapter_name ?? ''),
    sourceType: String(row.source_type ?? (externalProvider === 'youtube' ? 'youtube_link' : 'upload')) as 'upload' | 'browser_record' | 'live_session' | 'youtube_link',
    externalProvider,
    externalVideoId,
    thumbnailUrl: row.thumbnail_url ? String(row.thumbnail_url) : null,
    mimeType: String(row.mime_type ?? 'video/webm'),
    sizeBytes: Number(row.size_bytes ?? 0),
    originalSizeBytes: Number(row.original_size_bytes ?? 0),
    durationSeconds: Number(row.duration_seconds ?? 0),
    durationMs: Number(row.duration_ms ?? Number(row.duration_seconds ?? 0) * 1000),
    compressionPreset: String(row.compression_preset ?? 'auto-vp9-450k'),
    mediaState,
    publicationState,
    visibility,
    isPublic: visibility === 'public' && publicationState === 'published',
    publishAt: iso(row.publish_at),
    publishedAt: iso(row.published_at),
    version: Number(row.version ?? 1),
    status: (String(row.status) === 'archived' ? 'archived' : 'active') as 'active' | 'archived',
    deletedAt: iso(row.deleted_at),
    purgeAfter: iso(row.purge_after),
    batchIds,
    batchTitles,
    streamUrl: externalProvider === 'youtube' && externalVideoId
      ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(externalVideoId)}`
      : `/api/public/mcq-studio/recordings/${encodeURIComponent(id)}/stream`,
    createdAt: iso(row.created_at) ?? '',
    updatedAt: iso(row.updated_at) ?? iso(row.created_at) ?? '',
  };
}

function parseBody<T>(schema: z.ZodType<T>, req: Request): T {
  const parsed = schema.safeParse(req.body ?? {});
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new HttpError(400, issue?.message || 'Invalid request payload.', 'VALIDATION_ERROR');
  }
  return parsed.data;
}

// ---------------------------------------------------------------------------
// Zod Schemas
// ---------------------------------------------------------------------------

const createUploadSessionSchema = z.object({
  title: z.string().trim().min(2).max(160).default('Recorded MCQ Class'),
  subject: z.string().trim().min(1).max(80).default('General'),
  fileName: z.string().trim().max(240).default('recording.webm'),
  mimeType: z.enum(ALLOWED_MIME_TYPES).default('video/webm'),
  expectedBytes: z.number().int().min(1),
  idempotencyKey: z.string().trim().min(6).max(120).optional(),
}).strict();

const completeUploadSessionSchema = z.object({
  actualBytes: z.number().int().min(1),
  durationSeconds: z.number().int().min(0).max(86_400).optional(),
  checksumSha256: z.string().trim().max(128).optional(),
}).strict();

const createLinkSchema = z.object({
  title: z.string().trim().min(2).max(160),
  subject: z.string().trim().min(1).max(80).default('General'),
  description: z.string().trim().max(2000).default(''),
  courseName: z.string().trim().max(120).default(''),
  chapterName: z.string().trim().max(120).default(''),
  youtubeUrl: z.string().trim().url().max(400),
  durationSeconds: z.number().int().min(0).max(86_400).default(0),
  batchIds: z.array(z.string().trim().regex(ID_RE)).max(30).default([]),
  visibility: z.enum(['private', 'batches', 'public']).default('private'),
}).strict();

const detailsPatchSchema = z.object({
  version: z.number().int().min(1).optional(),
  title: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(2000).optional(),
  subject: z.string().trim().min(1).max(80).optional(),
  courseName: z.string().trim().max(120).optional(),
  chapterName: z.string().trim().max(120).optional(),
  visibility: z.enum(['private', 'batches', 'public']).optional(),
  isPublic: z.boolean().optional(),
}).strict();

const assignBatchesSchema = z.object({
  batchIds: z.array(z.string().trim().regex(ID_RE)).max(50),
}).strict();

const publishSchema = z.object({
  visibility: z.enum(['batches', 'public']).optional(),
  publishAt: z.string().datetime().nullable().optional(),
}).strict();

const progressSchema = z.object({
  positionSeconds: z.number().min(0).max(86_400),
  watchedDeltaSeconds: z.number().min(0).max(120).default(0),
  durationSeconds: z.number().min(0).max(86_400).optional(),
}).strict();

const bulkActionSchema = z.object({
  recordingIds: z.array(z.string().trim().regex(ID_RE)).min(1).max(50),
  action: z.enum(['trash', 'restore', 'assign_batches', 'publish_public', 'unpublish']),
  batchIds: z.array(z.string().trim().regex(ID_RE)).max(30).optional(),
}).strict();

// ---------------------------------------------------------------------------
// Router Registration
// ---------------------------------------------------------------------------

export function registerMcqRecordingsRoutes(deps: McqRecordingsDeps): void {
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
    recordingsDir,
    ensureWallet,
    maxCloudVideoBytes,
  } = deps;

  async function writeAudit(teacherId: string, actorId: string, action: string, targetId: string, details: Record<string, unknown> = {}) {
    await database.query(
      `INSERT INTO mcq_recording_audit_events (id, teacher_id, actor_id, action, target_id, details_json)
       VALUES ($1, $2, $3, $4, $5, $6::jsonb)`,
      [`reca-${randomUUID().slice(0, 12)}`, teacherId, actorId, action, targetId, JSON.stringify(details)],
    ).catch(() => undefined);
  }

  async function loadBatchesMapForRecordings(recordingIds: string[]): Promise<Map<string, Array<{ id: string; title: string }>>> {
    const map = new Map<string, Array<{ id: string; title: string }>>();
    if (recordingIds.length === 0) return map;
    const { rows } = await database.query(
      `SELECT rb.recording_id, rb.batch_id, b.title
         FROM mcq_recording_batches rb
         JOIN mcq_studio_lms_batches b ON b.id = rb.batch_id
        WHERE rb.recording_id = ANY($1::text[])
        ORDER BY b.title ASC`,
      [recordingIds],
    ).catch(() => ({ rows: [] as Row[] }));
    for (const r of rows) {
      const recId = String(r.recording_id);
      const list = map.get(recId) ?? [];
      list.push({ id: String(r.batch_id), title: String(r.title) });
      map.set(recId, list);
    }
    return map;
  }

  async function releaseExpiredUploadReservations(teacherId: string): Promise<void> {
    const { rows } = await database.query(
      `UPDATE mcq_recording_upload_sessions
          SET state = 'expired', updated_at = NOW()
        WHERE teacher_id = $1 AND state = 'open' AND expires_at < NOW()
        RETURNING reserved_bytes`,
      [teacherId],
    ).catch(() => ({ rows: [] as Row[] }));
    const freedBytes = rows.reduce((sum, r) => sum + Math.max(0, Number(r.reserved_bytes ?? 0)), 0);
    if (freedBytes > 0) {
      await database.query(
        `UPDATE mcq_studio_wallets
            SET storage_reserved_bytes = GREATEST(0, storage_reserved_bytes - $2), updated_at = NOW()
          WHERE user_id = $1`,
        [teacherId, freedBytes],
      ).catch(() => undefined);
    }
  }

  // ---- Static paths BEFORE dynamic :id paths ----

  router.get('/mcq-studio/recordings/storage', requireMcqTeacher, asyncRoute(async (request, response) => {
    const user = userOf(request);
    await releaseExpiredUploadReservations(user.id);
    const wallet = await ensureWallet(user.id);
    const quotaBytes = Math.max(0, Number(wallet.storageQuotaBytes ?? 0));
    const usedBytes = Math.max(0, Number(wallet.storageUsedBytes ?? 0));
    const reservedBytes = Math.max(0, Number(wallet.storageReservedBytes ?? 0));
    const remainingBytes = Math.max(0, quotaBytes - usedBytes - reservedBytes);

    const { rows: countRows } = await database.query(
      `SELECT COUNT(*)::int AS active_count,
              COUNT(*) FILTER (WHERE deleted_at IS NOT NULL)::int AS trash_count
         FROM mcq_studio_recordings
        WHERE teacher_id = $1 AND status = 'active'`,
      [user.id],
    ).catch(() => ({ rows: [{ active_count: 0, trash_count: 0 }] as Row[] }));

    const activeCount = Number(countRows[0]?.active_count ?? 0);
    const trashCount = Number(countRows[0]?.trash_count ?? 0);
    const hasCloudPlan = quotaBytes > 0;

    response.set('Cache-Control', 'no-store').json({
      hasCloudPlan,
      quotaBytes,
      usedBytes,
      reservedBytes,
      remainingBytes,
      maxFileBytes: maxCloudVideoBytes,
      allowedMimeTypes: ALLOWED_MIME_TYPES,
      canUpload: hasCloudPlan && remainingBytes > 0,
      isLocalOnly: !hasCloudPlan,
      planExpiredWithVideos: !hasCloudPlan && activeCount > 0,
      activeCount,
      trashCount,
      trashRetentionDays: TRASH_RETENTION_DAYS,
      packs: STORAGE_PACKS,
    });
  }));

  router.get('/mcq-studio/recordings/library', requireMcqTeacher, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const q = typeof request.query.q === 'string' ? request.query.q.trim().slice(0, 120) : '';
    const subject = typeof request.query.subject === 'string' ? request.query.subject.trim() : '';
    const batchId = typeof request.query.batchId === 'string' ? request.query.batchId.trim() : '';
    const visibility = typeof request.query.visibility === 'string' ? request.query.visibility.trim() : '';
    const mediaState = typeof request.query.mediaState === 'string' ? request.query.mediaState.trim() : '';
    const includeTrash = String(request.query.trash ?? 'false') === 'true';
    const sort = typeof request.query.sort === 'string' ? request.query.sort : 'newest';
    const limit = Math.max(1, Math.min(60, Number(request.query.limit ?? 24) || 24));
    const cursorRaw = typeof request.query.cursor === 'string' ? request.query.cursor.trim() : '';
    const cursor = cursorRaw ? decodeRecordingCursor(cursorRaw) : null;

    const conditions: string[] = ['r.teacher_id = $1'];
    const params: unknown[] = [user.id];

    if (includeTrash) {
      conditions.push(`(r.deleted_at IS NOT NULL OR r.status = 'archived')`);
    } else {
      conditions.push(`r.deleted_at IS NULL AND r.status = 'active'`);
    }

    if (q) {
      params.push(`%${q.toLowerCase()}%`);
      const idx = params.length;
      conditions.push(`(LOWER(r.title) LIKE $${idx} OR LOWER(COALESCE(r.subject,'')) LIKE $${idx} OR LOWER(COALESCE(r.course_name,'')) LIKE $${idx} OR LOWER(COALESCE(r.chapter_name,'')) LIKE $${idx})`);
    }
    if (subject && subject !== 'ALL') {
      params.push(subject);
      conditions.push(`r.subject = $${params.length}`);
    }
    if (batchId && batchId !== 'ALL') {
      if (batchId === 'UNFILED') {
        conditions.push(`NOT EXISTS (SELECT 1 FROM mcq_recording_batches rb WHERE rb.recording_id = r.id)`);
      } else if (ID_RE.test(batchId)) {
        params.push(batchId);
        conditions.push(`EXISTS (SELECT 1 FROM mcq_recording_batches rb WHERE rb.recording_id = r.id AND rb.batch_id = $${params.length})`);
      }
    }
    if (visibility === 'public' || visibility === 'batches' || visibility === 'private') {
      params.push(visibility);
      conditions.push(`COALESCE(r.visibility, CASE WHEN r.is_public THEN 'public' ELSE 'private' END) = $${params.length}`);
    }
    if (mediaState === 'uploading' || mediaState === 'processing' || mediaState === 'ready' || mediaState === 'failed') {
      params.push(mediaState);
      conditions.push(`COALESCE(r.media_state, 'ready') = $${params.length}`);
    }
    if (cursor && sort === 'newest') {
      params.push(cursor.createdAt, cursor.id);
      conditions.push(`(r.created_at, r.id) < ($${params.length - 1}::timestamptz, $${params.length})`);
    }

    let orderBy = 'r.created_at DESC, r.id DESC';
    if (sort === 'oldest') orderBy = 'r.created_at ASC, r.id ASC';
    else if (sort === 'title') orderBy = 'LOWER(r.title) ASC, r.id ASC';
    else if (sort === 'longest') orderBy = 'r.duration_seconds DESC, r.created_at DESC';
    else if (sort === 'smallest') orderBy = 'r.size_bytes ASC, r.created_at DESC';

    params.push(limit + 1);
    const { rows } = await database.query(
      `SELECT r.*
         FROM mcq_studio_recordings r
        WHERE ${conditions.join(' AND ')}
        ORDER BY ${orderBy}
        LIMIT $${params.length}`,
      params,
    );

    const hasMore = rows.length > limit;
    const pageRows = hasMore ? rows.slice(0, limit) : rows;
    const ids = pageRows.map((r) => String(r.id));
    const batchesMap = await loadBatchesMapForRecordings(ids);

    const recordings = pageRows.map((r) => {
      const assigned = batchesMap.get(String(r.id)) ?? [];
      return mapEnhancedRecordingRow(r, assigned.map((b) => b.id), assigned.map((b) => b.title));
    });

    const last = pageRows[pageRows.length - 1];
    const nextCursor = hasMore && last && sort === 'newest'
      ? encodeRecordingCursor(iso(last.created_at) ?? '', String(last.id))
      : null;

    const { rows: batchesRows } = await database.query(
      `SELECT id, title, subject, status FROM mcq_studio_lms_batches WHERE teacher_id = $1 ORDER BY title ASC`,
      [user.id],
    ).catch(() => ({ rows: [] as Row[] }));

    response.set('Cache-Control', 'no-store').json({
      recordings,
      nextCursor,
      hasMore,
      batches: batchesRows.map((b) => ({
        id: String(b.id),
        title: String(b.title),
        subject: String(b.subject ?? ''),
        status: String(b.status ?? 'active'),
      })),
    });
  }));

  router.post('/mcq-studio/recordings/uploads', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const data = parseBody(createUploadSessionSchema, request);
    if (data.expectedBytes > maxCloudVideoBytes) {
      throw new HttpError(413, `Maximum single video size is ${Math.round(maxCloudVideoBytes / (1024 * 1024))} MB.`, 'VIDEO_TOO_LARGE');
    }

    await releaseExpiredUploadReservations(user.id);

    if (data.idempotencyKey) {
      const existing = await database.query(
        `SELECT * FROM mcq_recording_upload_sessions WHERE teacher_id = $1 AND idempotency_key = $2 LIMIT 1`,
        [user.id, data.idempotencyKey],
      );
      if (existing.rows[0]) {
        response.status(200).json({ uploadSession: existing.rows[0], deduplicated: true });
        return;
      }
    }

    const wallet = await ensureWallet(user.id);
    if (wallet.storageQuotaBytes <= 0) {
      throw new HttpError(402, 'Cloud storage is not active on your account. Choose a storage plan or save locally for free.', 'STORAGE_REQUIRED');
    }

    // Atomic conditional quota reservation: used + reserved + requested <= quota
    const reserveRes = await database.query(
      `UPDATE mcq_studio_wallets
          SET storage_reserved_bytes = storage_reserved_bytes + $2, updated_at = NOW()
        WHERE user_id = $1
          AND (storage_used_bytes + storage_reserved_bytes + $2) <= storage_quota_bytes
        RETURNING storage_quota_bytes, storage_used_bytes, storage_reserved_bytes`,
      [user.id, data.expectedBytes],
    );
    if ((reserveRes.rowCount ?? reserveRes.rows.length) === 0) {
      throw new HttpError(402, 'Not enough Cloud Storage quota remaining for this upload.', 'STORAGE_QUOTA_EXCEEDED');
    }

    const uploadId = `recu-${randomUUID().slice(0, 12)}`;
    const expiresAt = new Date(Date.now() + UPLOAD_SESSION_TTL_SECONDS * 1000).toISOString();
    const { rows } = await database.query(
      `INSERT INTO mcq_recording_upload_sessions (
         id, teacher_id, expected_bytes, reserved_bytes, mime_type, file_name, title, subject, state, idempotency_key, expires_at
       ) VALUES ($1,$2,$3,$3,$4,$5,$6,$7,'open',$8,$9)
       RETURNING *`,
      [uploadId, user.id, data.expectedBytes, data.mimeType, data.fileName, data.title, data.subject, data.idempotencyKey ?? null, expiresAt],
    );

    await writeAudit(user.id, user.id, 'upload_reserved', uploadId, { expectedBytes: data.expectedBytes });

    response.status(201).json({
      uploadSession: {
        id: String(rows[0].id),
        expectedBytes: Number(rows[0].expected_bytes),
        reservedBytes: Number(rows[0].reserved_bytes),
        state: String(rows[0].state),
        expiresAt: iso(rows[0].expires_at),
      },
      quota: {
        quotaBytes: Number(reserveRes.rows[0].storage_quota_bytes),
        usedBytes: Number(reserveRes.rows[0].storage_used_bytes),
        reservedBytes: Number(reserveRes.rows[0].storage_reserved_bytes),
      },
    });
  }));

  router.get('/mcq-studio/recordings/uploads/:uploadId', requireMcqTeacher, asyncRoute(async (request, response) => {
    const uploadId = String(request.params.uploadId ?? '');
    if (!ID_RE.test(uploadId)) throw new HttpError(404, 'Upload session not found.', 'NOT_FOUND');
    const user = userOf(request);
    const { rows } = await database.query(
      `SELECT * FROM mcq_recording_upload_sessions WHERE id = $1 LIMIT 1`,
      [uploadId],
    );
    const sess = rows[0];
    if (!sess) throw new HttpError(404, 'Upload session not found.', 'NOT_FOUND');
    if (String(sess.teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Forbidden.', 'FORBIDDEN');
    }
    response.set('Cache-Control', 'no-store').json({
      uploadSession: {
        id: String(sess.id),
        state: String(sess.state),
        expectedBytes: Number(sess.expected_bytes),
        reservedBytes: Number(sess.reserved_bytes),
        actualBytes: Number(sess.actual_bytes ?? 0),
        recordingId: sess.recording_id ? String(sess.recording_id) : null,
        expiresAt: iso(sess.expires_at),
      },
    });
  }));

  router.post('/mcq-studio/recordings/uploads/:uploadId/complete', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const uploadId = String(request.params.uploadId ?? '');
    if (!ID_RE.test(uploadId)) throw new HttpError(404, 'Upload session not found.', 'NOT_FOUND');
    const user = userOf(request);
    const data = parseBody(completeUploadSessionSchema, request);

    const { rows } = await database.query(
      `SELECT * FROM mcq_recording_upload_sessions WHERE id = $1 LIMIT 1`,
      [uploadId],
    );
    const sess = rows[0];
    if (!sess) throw new HttpError(404, 'Upload session not found.', 'NOT_FOUND');
    if (String(sess.teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Forbidden.', 'FORBIDDEN');
    }
    if (String(sess.state) === 'completed') {
      response.json({ uploadSession: sess, deduplicated: true });
      return;
    }
    if (String(sess.state) !== 'open') {
      throw new HttpError(409, `Upload session cannot be completed from state "${sess.state}".`, 'INVALID_STATE');
    }
    if (data.actualBytes > maxCloudVideoBytes) {
      throw new HttpError(413, 'Uploaded file exceeds the maximum allowed video size.', 'VIDEO_TOO_LARGE');
    }

    const reserved = Number(sess.reserved_bytes);
    const upd = await database.query(
      `UPDATE mcq_recording_upload_sessions
          SET state = 'completed', actual_bytes = $2, completed_at = NOW(), updated_at = NOW()
        WHERE id = $1 AND state = 'open'
        RETURNING *`,
      [uploadId, data.actualBytes],
    );
    if (!upd.rows[0]) {
      response.json({ uploadSession: sess, deduplicated: true });
      return;
    }

    await database.query(
      `UPDATE mcq_studio_wallets
          SET storage_reserved_bytes = GREATEST(0, storage_reserved_bytes - $2),
              storage_used_bytes = storage_used_bytes + $3,
              updated_at = NOW()
        WHERE user_id = $1`,
      [String(sess.teacher_id), reserved, data.actualBytes],
    );
    await writeAudit(String(sess.teacher_id), user.id, 'upload_completed', uploadId, { actualBytes: data.actualBytes });

    response.json({
      uploadSession: {
        id: String(upd.rows[0].id),
        state: 'completed',
        actualBytes: data.actualBytes,
      },
    });
  }));

  router.post('/mcq-studio/recordings/uploads/:uploadId/abort', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const uploadId = String(request.params.uploadId ?? '');
    if (!ID_RE.test(uploadId)) throw new HttpError(404, 'Upload session not found.', 'NOT_FOUND');
    const user = userOf(request);
    const { rows } = await database.query(
      `SELECT * FROM mcq_recording_upload_sessions WHERE id = $1 LIMIT 1`,
      [uploadId],
    );
    const sess = rows[0];
    if (!sess) throw new HttpError(404, 'Upload session not found.', 'NOT_FOUND');
    if (String(sess.teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Forbidden.', 'FORBIDDEN');
    }
    const upd = await database.query(
      `UPDATE mcq_recording_upload_sessions
          SET state = 'aborted', updated_at = NOW()
        WHERE id = $1 AND state = 'open'
        RETURNING reserved_bytes`,
      [uploadId],
    );
    if (upd.rows[0]) {
      const freed = Number(upd.rows[0].reserved_bytes ?? 0);
      await database.query(
        `UPDATE mcq_studio_wallets
            SET storage_reserved_bytes = GREATEST(0, storage_reserved_bytes - $2), updated_at = NOW()
          WHERE user_id = $1`,
        [String(sess.teacher_id), freed],
      );
      await writeAudit(String(sess.teacher_id), user.id, 'upload_aborted', uploadId, { freedBytes: freed });
    }
    response.json({ ok: true, state: 'aborted' });
  }));

  router.post('/mcq-studio/recordings/links', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const data = parseBody(createLinkSchema, request);
    const videoId = parseYouTubeVideoId(data.youtubeUrl);
    if (!videoId) {
      throw new HttpError(400, 'Enter a valid YouTube watch, share, live, shorts, or embed URL.', 'INVALID_YOUTUBE_URL');
    }
    if (data.visibility === 'batches' && data.batchIds.length === 0) {
      throw new HttpError(400, 'Select at least one batch when visibility is set to Batches.', 'BATCH_REQUIRED');
    }
    const recordingId = `mcql-${randomUUID().slice(0, 12)}`;
    const storageKey = `yt:${recordingId}:${videoId}`;
    const isPublic = data.visibility === 'public';
    const inserted = await database.query(
      `INSERT INTO mcq_studio_recordings (
         id, teacher_id, teacher_name, title, description, subject, course_name, chapter_name,
         storage_key, mime_type, size_bytes, original_size_bytes, duration_seconds, duration_ms,
         source_type, external_provider, external_video_id, thumbnail_url,
         media_state, publication_state, visibility, is_public, published_at, status, version
       ) VALUES (
         $1,$2,$3,$4,$5,$6,$7,$8,
         $9,'text/html',1,0,$10,$11,
         'youtube_link','youtube',$12,$13,
         'ready',$14,$15,$16,$17,'active',1
       ) RETURNING *`,
      [
        recordingId,
        user.id,
        user.name || 'Educator',
        data.title,
        data.description,
        data.subject,
        data.courseName,
        data.chapterName,
        storageKey,
        data.durationSeconds,
        data.durationSeconds * 1000,
        videoId,
        `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
        data.visibility === 'private' ? 'draft' : 'published',
        data.visibility,
        isPublic,
        data.visibility === 'private' ? null : new Date().toISOString(),
      ],
    );
    const assignedTitles: string[] = [];
    if (data.batchIds.length > 0) {
      const { rows: validBatches } = await database.query(
        `SELECT id, title FROM mcq_studio_lms_batches WHERE teacher_id = $1 AND id = ANY($2::text[])`,
        [user.id, data.batchIds],
      );
      for (const b of validBatches) {
        await database.query(
          `INSERT INTO mcq_recording_batches (id, teacher_id, recording_id, batch_id, assigned_by)
           VALUES ($1,$2,$3,$4,$2) ON CONFLICT (recording_id, batch_id) DO NOTHING`,
          [`recb-${randomUUID().slice(0, 12)}`, user.id, recordingId, String(b.id)],
        );
        assignedTitles.push(String(b.title));
      }
    }
    await writeAudit(user.id, user.id, 'youtube_link_created', recordingId, { videoId });
    response.status(201).json({
      recording: mapEnhancedRecordingRow(inserted.rows[0], data.batchIds, assignedTitles),
      message: 'YouTube lesson linked (uses 0 B cloud storage).',
    });
  }));

  router.post('/mcq-studio/recordings/bulk', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const data = parseBody(bulkActionSchema, request);
    const outcomes: Array<{ id: string; ok: boolean; error?: string }> = [];

    for (const recId of data.recordingIds) {
      try {
        const { rows } = await database.query(`SELECT * FROM mcq_studio_recordings WHERE id = $1 LIMIT 1`, [recId]);
        const rec = rows[0];
        if (!rec || (String(rec.teacher_id) !== user.id && !user.isSuperAdmin)) {
          outcomes.push({ id: recId, ok: false, error: 'Not found or forbidden' });
          continue;
        }
        if (data.action === 'trash') {
          const purgeAfter = new Date(Date.now() + TRASH_RETENTION_DAYS * 86_400_000).toISOString();
          await database.query(
            `UPDATE mcq_studio_recordings SET deleted_at = NOW(), purge_after = $2, publication_state = 'draft', is_public = false, version = version + 1, updated_at = NOW() WHERE id = $1`,
            [recId, purgeAfter],
          );
          outcomes.push({ id: recId, ok: true });
        } else if (data.action === 'restore') {
          await database.query(
            `UPDATE mcq_studio_recordings SET deleted_at = NULL, purge_after = NULL, status = 'active', version = version + 1, updated_at = NOW() WHERE id = $1`,
            [recId],
          );
          outcomes.push({ id: recId, ok: true });
        } else if (data.action === 'unpublish') {
          await database.query(
            `UPDATE mcq_studio_recordings SET publication_state = 'draft', visibility = 'private', is_public = false, version = version + 1, updated_at = NOW() WHERE id = $1`,
            [recId],
          );
          outcomes.push({ id: recId, ok: true });
        } else if (data.action === 'publish_public') {
          const check = validateTransitionToPublished({
            mediaState: String(rec.media_state ?? 'ready'),
            visibility: 'public',
            batchIdsCount: 0,
            deletedAt: iso(rec.deleted_at),
          });
          if (!check.ok) {
            outcomes.push({ id: recId, ok: false, error: check.message });
            continue;
          }
          await database.query(
            `UPDATE mcq_studio_recordings SET publication_state = 'published', visibility = 'public', is_public = true, published_at = COALESCE(published_at, NOW()), version = version + 1, updated_at = NOW() WHERE id = $1`,
            [recId],
          );
          outcomes.push({ id: recId, ok: true });
        } else if (data.action === 'assign_batches') {
          const batchIds = data.batchIds ?? [];
          const { rows: valid } = await database.query(
            `SELECT id FROM mcq_studio_lms_batches WHERE teacher_id = $1 AND id = ANY($2::text[])`,
            [String(rec.teacher_id), batchIds],
          );
          for (const b of valid) {
            await database.query(
              `INSERT INTO mcq_recording_batches (id, teacher_id, recording_id, batch_id, assigned_by)
               VALUES ($1,$2,$3,$4,$5) ON CONFLICT (recording_id, batch_id) DO NOTHING`,
              [`recb-${randomUUID().slice(0, 12)}`, String(rec.teacher_id), recId, String(b.id), user.id],
            );
          }
          outcomes.push({ id: recId, ok: true });
        }
      } catch (err) {
        outcomes.push({ id: recId, ok: false, error: err instanceof Error ? err.message : 'Failed' });
      }
    }

    response.json({ outcomes });
  }));

  // ---- Dynamic :id routes ----

  router.get('/mcq-studio/recordings/:id', requireMcqAuth, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!ID_RE.test(id)) throw new HttpError(404, 'Recording not found.', 'NOT_FOUND');
    const actor = await resolveActorFromCookies(request);
    if (!actor) throw new HttpError(401, 'Sign in required.', 'UNAUTHORIZED');
    const { rows } = await database.query(`SELECT * FROM mcq_studio_recordings WHERE id = $1 LIMIT 1`, [id]);
    const rec = rows[0];
    if (!rec) throw new HttpError(404, 'Recording not found.', 'NOT_FOUND');

    const isOwner = actor.id === String(rec.teacher_id);
    const batchesMap = await loadBatchesMapForRecordings([id]);
    const assigned = batchesMap.get(id) ?? [];
    const vis = String(rec.visibility ?? (rec.is_public ? 'public' : 'private'));
    const pub = String(rec.publication_state ?? (rec.is_public ? 'published' : 'draft'));

    if (!isOwner && !(pub === 'published' && vis === 'public' && !rec.deleted_at)) {
      if (pub === 'published' && vis === 'batches' && !rec.deleted_at && assigned.length > 0) {
        const { rows: enrolled } = await database.query(
          `SELECT id FROM mcq_studio_lms_enrollments
            WHERE student_id = $1 AND status = 'approved' AND batch_id = ANY($2::text[])
            LIMIT 1`,
          [actor.id, assigned.map((b) => b.id)],
        );
        if (!enrolled[0]) throw new HttpError(403, 'Enroll in an assigned batch to view this recording.', 'FORBIDDEN');
      } else {
        throw new HttpError(403, 'You do not have access to this recording.', 'FORBIDDEN');
      }
    }

    response.set('Cache-Control', 'no-store').json({
      recording: mapEnhancedRecordingRow(rec, assigned.map((b) => b.id), assigned.map((b) => b.title)),
      allowedActions: isOwner
        ? ['preview', 'rename', 'edit', 'assign_batches', 'publish', 'unpublish', 'analytics', 'trash', 'restore']
        : ['preview'],
    });
  }));

  router.patch('/mcq-studio/recordings/:id/details', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!ID_RE.test(id)) throw new HttpError(404, 'Recording not found.', 'NOT_FOUND');
    const user = userOf(request);
    const data = parseBody(detailsPatchSchema, request);

    const { rows } = await database.query(`SELECT * FROM mcq_studio_recordings WHERE id = $1 LIMIT 1`, [id]);
    const rec = rows[0];
    if (!rec) throw new HttpError(404, 'Recording not found.', 'NOT_FOUND');
    if (String(rec.teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Only the owner can edit this recording.', 'FORBIDDEN');
    }
    const currentVersion = Number(rec.version ?? 1);
    if (data.version !== undefined && data.version !== currentVersion) {
      throw new HttpError(409, 'This recording was updated elsewhere. Refresh and try again.', 'VERSION_CONFLICT');
    }

    const nextVisibility = data.visibility ?? (data.isPublic !== undefined ? (data.isPublic ? 'public' : 'private') : String(rec.visibility ?? (rec.is_public ? 'public' : 'private')));
    const nextIsPublic = nextVisibility === 'public';
    const nextPubState = nextVisibility === 'private' ? 'draft' : String(rec.publication_state ?? 'published');

    const updated = await database.query(
      `UPDATE mcq_studio_recordings
          SET title = $2, description = $3, subject = $4, course_name = $5, chapter_name = $6,
              visibility = $7, is_public = $8, publication_state = $9, version = version + 1, updated_at = NOW()
        WHERE id = $1 AND version = $10
        RETURNING *`,
      [
        id,
        data.title ?? String(rec.title),
        data.description ?? String(rec.description ?? ''),
        data.subject ?? String(rec.subject ?? 'General'),
        data.courseName ?? String(rec.course_name ?? ''),
        data.chapterName ?? String(rec.chapter_name ?? ''),
        nextVisibility,
        nextIsPublic,
        nextPubState,
        currentVersion,
      ],
    );
    if (!updated.rows[0]) {
      throw new HttpError(409, 'Concurrent update detected. Please retry.', 'VERSION_CONFLICT');
    }
    const batchesMap = await loadBatchesMapForRecordings([id]);
    const assigned = batchesMap.get(id) ?? [];
    await writeAudit(String(rec.teacher_id), user.id, 'details_updated', id, { fields: Object.keys(data) });
    response.json({
      recording: mapEnhancedRecordingRow(updated.rows[0], assigned.map((b) => b.id), assigned.map((b) => b.title)),
    });
  }));

  router.put('/mcq-studio/recordings/:id/batches', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!ID_RE.test(id)) throw new HttpError(404, 'Recording not found.', 'NOT_FOUND');
    const user = userOf(request);
    const data = parseBody(assignBatchesSchema, request);

    const { rows } = await database.query(`SELECT * FROM mcq_studio_recordings WHERE id = $1 LIMIT 1`, [id]);
    const rec = rows[0];
    if (!rec) throw new HttpError(404, 'Recording not found.', 'NOT_FOUND');
    if (String(rec.teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Only the owner can assign batches.', 'FORBIDDEN');
    }

    const { rows: validBatches } = data.batchIds.length > 0
      ? await database.query(
          `SELECT id, title FROM mcq_studio_lms_batches WHERE teacher_id = $1 AND id = ANY($2::text[])`,
          [String(rec.teacher_id), data.batchIds],
        )
      : { rows: [] as Row[] };

    await database.query(`DELETE FROM mcq_recording_batches WHERE recording_id = $1`, [id]);
    for (const b of validBatches) {
      await database.query(
        `INSERT INTO mcq_recording_batches (id, teacher_id, recording_id, batch_id, assigned_by)
         VALUES ($1,$2,$3,$4,$5) ON CONFLICT (recording_id, batch_id) DO NOTHING`,
        [`recb-${randomUUID().slice(0, 12)}`, String(rec.teacher_id), id, String(b.id), user.id],
      );
    }

    const assignedIds = validBatches.map((b) => String(b.id));
    const assignedTitles = validBatches.map((b) => String(b.title));
    await writeAudit(String(rec.teacher_id), user.id, 'batches_replaced', id, { batchIds: assignedIds });
    response.json({
      recording: mapEnhancedRecordingRow(rec, assignedIds, assignedTitles),
      batchIds: assignedIds,
      batchTitles: assignedTitles,
    });
  }));

  router.post('/mcq-studio/recordings/:id/publish', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!ID_RE.test(id)) throw new HttpError(404, 'Recording not found.', 'NOT_FOUND');
    const user = userOf(request);
    const data = parseBody(publishSchema, request);

    const { rows } = await database.query(`SELECT * FROM mcq_studio_recordings WHERE id = $1 LIMIT 1`, [id]);
    const rec = rows[0];
    if (!rec) throw new HttpError(404, 'Recording not found.', 'NOT_FOUND');
    if (String(rec.teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Only the owner can publish this recording.', 'FORBIDDEN');
    }

    const batchesMap = await loadBatchesMapForRecordings([id]);
    const assigned = batchesMap.get(id) ?? [];
    const targetVisibility = data.visibility ?? (assigned.length > 0 ? 'batches' : 'public');
    const check = validateTransitionToPublished({
      mediaState: String(rec.media_state ?? 'ready'),
      visibility: targetVisibility,
      batchIdsCount: assigned.length,
      deletedAt: iso(rec.deleted_at),
    });
    if (!check.ok) {
      throw new HttpError(400, check.message, check.code);
    }

    const isScheduled = Boolean(data.publishAt && new Date(data.publishAt).getTime() > Date.now());
    const nextPubState = isScheduled ? 'scheduled' : 'published';
    const nextIsPublic = targetVisibility === 'public' && !isScheduled;

    const updated = await database.query(
      `UPDATE mcq_studio_recordings
          SET publication_state = $2,
              visibility = $3,
              is_public = $4,
              publish_at = $5,
              published_at = CASE WHEN $2 = 'published' THEN COALESCE(published_at, NOW()) ELSE published_at END,
              version = version + 1,
              updated_at = NOW()
        WHERE id = $1
        RETURNING *`,
      [id, nextPubState, targetVisibility, nextIsPublic, isScheduled ? data.publishAt : null],
    );
    await writeAudit(String(rec.teacher_id), user.id, isScheduled ? 'scheduled' : 'published', id, { visibility: targetVisibility, publishAt: data.publishAt ?? null });
    response.json({
      recording: mapEnhancedRecordingRow(updated.rows[0], assigned.map((b) => b.id), assigned.map((b) => b.title)),
    });
  }));

  router.post('/mcq-studio/recordings/:id/unpublish', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!ID_RE.test(id)) throw new HttpError(404, 'Recording not found.', 'NOT_FOUND');
    const user = userOf(request);
    const { rows } = await database.query(`SELECT * FROM mcq_studio_recordings WHERE id = $1 LIMIT 1`, [id]);
    const rec = rows[0];
    if (!rec) throw new HttpError(404, 'Recording not found.', 'NOT_FOUND');
    if (String(rec.teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Only the owner can unpublish this recording.', 'FORBIDDEN');
    }
    const updated = await database.query(
      `UPDATE mcq_studio_recordings
          SET publication_state = 'draft', visibility = 'private', is_public = false, publish_at = NULL,
              version = version + 1, updated_at = NOW()
        WHERE id = $1
        RETURNING *`,
      [id],
    );
    const batchesMap = await loadBatchesMapForRecordings([id]);
    const assigned = batchesMap.get(id) ?? [];
    await writeAudit(String(rec.teacher_id), user.id, 'unpublished', id, {});
    response.json({
      recording: mapEnhancedRecordingRow(updated.rows[0], assigned.map((b) => b.id), assigned.map((b) => b.title)),
    });
  }));

  router.post('/mcq-studio/recordings/:id/playback', publicLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!ID_RE.test(id)) throw new HttpError(404, 'Recording not found.', 'NOT_FOUND');
    const { rows } = await database.query(
      `SELECT * FROM mcq_studio_recordings WHERE id = $1 AND status = 'active' AND deleted_at IS NULL LIMIT 1`,
      [id],
    );
    const rec = rows[0];
    if (!rec) throw new HttpError(404, 'Recording not found.', 'NOT_FOUND');

    const actor = await resolveActorFromCookies(request).catch(() => null);
    const isOwner = Boolean(actor && actor.id === String(rec.teacher_id));
    const vis = String(rec.visibility ?? (rec.is_public ? 'public' : 'private'));
    const pub = String(rec.publication_state ?? (rec.is_public ? 'published' : 'draft'));

    if (!isOwner && !(pub === 'published' && vis === 'public')) {
      if (!actor) throw new HttpError(401, 'Sign in to watch this recording.', 'UNAUTHORIZED');
      if (pub === 'published' && vis === 'batches') {
        const batchesMap = await loadBatchesMapForRecordings([id]);
        const assigned = batchesMap.get(id) ?? [];
        if (assigned.length === 0) throw new HttpError(403, 'Access restricted.', 'FORBIDDEN');
        const { rows: enrolled } = await database.query(
          `SELECT id FROM mcq_studio_lms_enrollments
            WHERE student_id = $1 AND status = 'approved' AND batch_id = ANY($2::text[])
            LIMIT 1`,
          [actor.id, assigned.map((b) => b.id)],
        );
        if (!enrolled[0]) throw new HttpError(403, 'Enroll in an assigned batch to play this recording.', 'FORBIDDEN');
      } else {
        throw new HttpError(403, 'This recording is private.', 'FORBIDDEN');
      }
    }

    if (String(rec.external_provider ?? '') === 'youtube' && rec.external_video_id) {
      response.set('Cache-Control', 'no-store').json({
        provider: 'youtube',
        videoId: String(rec.external_video_id),
        embedUrl: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(String(rec.external_video_id))}?rel=0`,
        expiresAt: null,
      });
      return;
    }

    const exp = Math.floor(Date.now() / 1000) + PLAYBACK_TOKEN_TTL_SECONDS;
    const token = signPlaybackToken({
      recordingId: id,
      actorId: actor?.id ?? 'anonymous',
      version: Number(rec.version ?? 1),
      exp,
    });
    response.set('Cache-Control', 'no-store').json({
      provider: 'eltnoy',
      playbackUrl: `/api/public/mcq-studio/recordings/${encodeURIComponent(id)}/stream-authorized?token=${encodeURIComponent(token)}`,
      expiresAt: new Date(exp * 1000).toISOString(),
    });
  }));

  router.get('/public/mcq-studio/recordings/:id/stream-authorized', publicLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    const token = typeof request.query.token === 'string' ? request.query.token : '';
    const payload = verifyPlaybackToken(token);
    if (!payload || payload.recordingId !== id) {
      throw new HttpError(403, 'Playback link expired or invalid. Refresh the player.', 'PLAYBACK_TOKEN_EXPIRED');
    }
    const { rows } = await database.query(
      `SELECT * FROM mcq_studio_recordings WHERE id = $1 AND status = 'active' AND deleted_at IS NULL LIMIT 1`,
      [id],
    );
    const rec = rows[0];
    if (!rec) throw new HttpError(404, 'Recording not found.', 'NOT_FOUND');
    if (Number(rec.version ?? 1) !== payload.version) {
      throw new HttpError(403, 'Recording access changed. Please reopen the player.', 'PLAYBACK_REVOKED');
    }
    const storageKey = path.basename(String(rec.storage_key));
    const filePath = path.join(recordingsDir(), storageKey);
    const stat = await fs.stat(filePath).catch(() => null);
    if (!stat || stat.size <= 0) throw new HttpError(404, 'Recording file is unavailable.', 'FILE_NOT_FOUND');

    const mimeType = String(rec.mime_type || 'video/webm');
    const range = request.headers.range;
    if (range) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(range.trim());
      if (!match) {
        response.status(416).set('Content-Range', `bytes */${stat.size}`).end();
        return;
      }
      const start = Number(match[1]);
      const end = match[2] ? Math.min(Number(match[2]), stat.size - 1) : Math.min(start + 2 * 1024 * 1024 - 1, stat.size - 1);
      if (start >= stat.size || end < start) {
        response.status(416).set('Content-Range', `bytes */${stat.size}`).end();
        return;
      }
      response.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${stat.size}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
        'Content-Type': mimeType,
        'Cache-Control': 'private, no-store',
      });
      createReadStream(filePath, { start, end }).pipe(response);
      return;
    }
    response.writeHead(200, {
      'Accept-Ranges': 'bytes',
      'Content-Length': stat.size,
      'Content-Type': mimeType,
      'Cache-Control': 'private, no-store',
    });
    createReadStream(filePath).pipe(response);
  }));

  router.put('/mcq-studio/recordings/:id/progress', requireMcqAuth, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!ID_RE.test(id)) throw new HttpError(404, 'Recording not found.', 'NOT_FOUND');
    const actor = await resolveActorFromCookies(request);
    if (!actor) throw new HttpError(401, 'Sign in required.', 'UNAUTHORIZED');
    const data = parseBody(progressSchema, request);

    const { rows } = await database.query(`SELECT id, teacher_id, duration_seconds FROM mcq_studio_recordings WHERE id = $1 LIMIT 1`, [id]);
    const rec = rows[0];
    if (!rec) throw new HttpError(404, 'Recording not found.', 'NOT_FOUND');

    const { rows: prevRows } = await database.query(
      `SELECT * FROM mcq_recording_playback_progress WHERE user_id = $1 AND recording_id = $2 LIMIT 1`,
      [actor.id, id],
    );
    const prev = prevRows[0];
    const elapsedWallSeconds = prev?.last_reported_at
      ? Math.max(1, (Date.now() - new Date(String(prev.last_reported_at)).getTime()) / 1000)
      : 30;
    const durationSeconds = Math.max(Number(rec.duration_seconds ?? 0), data.durationSeconds ?? 0);

    const next = computeBoundedProgressUpdate({
      prevResumeSeconds: Number(prev?.resume_seconds ?? 0),
      prevWatchedSeconds: Number(prev?.watched_seconds ?? 0),
      prevMaxPositionSeconds: Number(prev?.max_position_seconds ?? 0),
      prevCompleted: Boolean(prev?.completed ?? false),
      reportedPositionSeconds: data.positionSeconds,
      reportedDeltaSeconds: data.watchedDeltaSeconds,
      durationSeconds,
      elapsedWallSeconds,
    });

    await database.query(
      `INSERT INTO mcq_recording_playback_progress (
         id, teacher_id, user_id, user_role, recording_id,
         resume_seconds, watched_seconds, max_position_seconds, completed, last_reported_at, last_seen_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,NOW(),NOW())
       ON CONFLICT (user_id, recording_id) DO UPDATE SET
         resume_seconds = EXCLUDED.resume_seconds,
         watched_seconds = EXCLUDED.watched_seconds,
         max_position_seconds = EXCLUDED.max_position_seconds,
         completed = EXCLUDED.completed,
         last_reported_at = NOW(),
         last_seen_at = NOW()`,
      [
        prev ? String(prev.id) : `recp-${randomUUID().slice(0, 12)}`,
        String(rec.teacher_id),
        actor.id,
        actor.isTeacher ? 'teacher' : 'student',
        id,
        next.resumeSeconds,
        next.watchedSeconds,
        next.maxPositionSeconds,
        next.completed,
      ],
    );

    response.json({ progress: next });
  }));

  router.get('/mcq-studio/recordings/:id/analytics', requireMcqTeacher, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!ID_RE.test(id)) throw new HttpError(404, 'Recording not found.', 'NOT_FOUND');
    const user = userOf(request);
    const { rows } = await database.query(`SELECT * FROM mcq_studio_recordings WHERE id = $1 LIMIT 1`, [id]);
    const rec = rows[0];
    if (!rec) throw new HttpError(404, 'Recording not found.', 'NOT_FOUND');
    if (String(rec.teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Only the owner can view analytics.', 'FORBIDDEN');
    }

    const isExternal = String(rec.external_provider ?? '') === 'youtube';
    const { rows: statsRows } = await database.query(
      `SELECT COUNT(DISTINCT user_id)::int AS unique_viewers,
              COALESCE(SUM(watched_seconds), 0)::bigint AS total_watch_seconds,
              COUNT(*) FILTER (WHERE completed = true)::int AS completed_viewers,
              COALESCE(AVG(watched_seconds), 0)::float AS avg_watch_seconds
         FROM mcq_recording_playback_progress
        WHERE recording_id = $1`,
      [id],
    );
    const stats = statsRows[0] ?? {};
    const duration = Math.max(0, Number(rec.duration_seconds ?? 0));
    const avgWatch = Number(stats.avg_watch_seconds ?? 0);

    response.set('Cache-Control', 'no-store').json({
      recordingId: id,
      source: isExternal ? 'youtube' : 'eltnoy',
      externalMetricsNote: isExternal ? 'YouTube external view counts are unavailable here; metrics reflect in-app playback only.' : null,
      uniqueViewers: Number(stats.unique_viewers ?? 0),
      totalWatchSeconds: Number(stats.total_watch_seconds ?? 0),
      completedViewers: Number(stats.completed_viewers ?? 0),
      avgWatchSeconds: Math.round(avgWatch),
      avgCompletionPercent: duration > 0 ? Math.min(100, Math.round((avgWatch / duration) * 100)) : 0,
    });
  }));

  router.post('/mcq-studio/recordings/:id/trash', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!ID_RE.test(id)) throw new HttpError(404, 'Recording not found.', 'NOT_FOUND');
    const user = userOf(request);
    const { rows } = await database.query(`SELECT * FROM mcq_studio_recordings WHERE id = $1 LIMIT 1`, [id]);
    const rec = rows[0];
    if (!rec) throw new HttpError(404, 'Recording not found.', 'NOT_FOUND');
    if (String(rec.teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Only the owner can move this recording to trash.', 'FORBIDDEN');
    }
    const purgeAfter = new Date(Date.now() + TRASH_RETENTION_DAYS * 86_400_000).toISOString();
    const updated = await database.query(
      `UPDATE mcq_studio_recordings
          SET deleted_at = NOW(), purge_after = $2, publication_state = 'draft', visibility = 'private',
              is_public = false, version = version + 1, updated_at = NOW()
        WHERE id = $1
        RETURNING *`,
      [id, purgeAfter],
    );
    await writeAudit(String(rec.teacher_id), user.id, 'moved_to_trash', id, { purgeAfter });
    response.json({
      recording: mapEnhancedRecordingRow(updated.rows[0]),
      message: `Moved to Trash. You can restore it within ${TRASH_RETENTION_DAYS} days.`,
    });
  }));

  router.post('/mcq-studio/recordings/:id/restore', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!ID_RE.test(id)) throw new HttpError(404, 'Recording not found.', 'NOT_FOUND');
    const user = userOf(request);
    const { rows } = await database.query(`SELECT * FROM mcq_studio_recordings WHERE id = $1 LIMIT 1`, [id]);
    const rec = rows[0];
    if (!rec) throw new HttpError(404, 'Recording not found.', 'NOT_FOUND');
    if (String(rec.teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Only the owner can restore this recording.', 'FORBIDDEN');
    }
    if (String(rec.status) === 'archived' && !rec.deleted_at) {
      throw new HttpError(400, 'Permanently archived recordings cannot be restored.', 'CANNOT_RESTORE');
    }
    const updated = await database.query(
      `UPDATE mcq_studio_recordings
          SET deleted_at = NULL, purge_after = NULL, status = 'active', version = version + 1, updated_at = NOW()
        WHERE id = $1
        RETURNING *`,
      [id],
    );
    const batchesMap = await loadBatchesMapForRecordings([id]);
    const assigned = batchesMap.get(id) ?? [];
    await writeAudit(String(rec.teacher_id), user.id, 'restored_from_trash', id, {});
    response.json({
      recording: mapEnhancedRecordingRow(updated.rows[0], assigned.map((b) => b.id), assigned.map((b) => b.title)),
      message: 'Recording restored as Private draft.',
    });
  }));
}
