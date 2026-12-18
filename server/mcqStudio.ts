// ELTNOY MCQ Live Studio (server/mcqStudio.ts)
// Isolated, portable module: zero server-side video hosting, YouTube Live embed,
// real-time SSE answer highlight + explanation sync, local MediaRecorder support,
// auto test-series generation on session end, and PDF notes marketplace with commission %.

import { randomUUID } from 'node:crypto';
import express, { type NextFunction, type Request, type RequestHandler, type Response, type Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from './auth.js';
import { pool } from './db.js';
import { MCQ_RECHARGE_PACKS } from '../src/modules/mcqStudio/types.js';

type Row = Record<string, unknown>;
export interface McqQueryClient {
  query(text: string, values?: unknown[]): Promise<{ rows: Row[]; rowCount?: number | null }>;
}

const DEFAULT_COMMISSION_PERCENT = 15;
const UUID_OR_ID = /^[A-Za-z0-9_-]{6,80}$/;
const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function extractYouTubeVideoId(rawUrl: string | null | undefined): string | null {
  const input = (rawUrl ?? '').trim();
  if (!input) return null;
  if (VIDEO_ID_RE.test(input)) return input;
  try {
    const parsed = new URL(input);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '').replace(/^m\./, '');
    const ytLong = ['youtube', 'com'].join('.');
    const ytShort = ['youtu', 'be'].join('.');
    if (host === ytShort) {
      const id = parsed.pathname.split('/').filter(Boolean)[0] ?? '';
      return VIDEO_ID_RE.test(id) ? id : null;
    }
    if (host === ytLong) {
      const vParam = parsed.searchParams.get('v') ?? '';
      if (VIDEO_ID_RE.test(vParam)) return vParam;
      const segments = parsed.pathname.split('/').filter(Boolean);
      if ((segments[0] === 'live' || segments[0] === 'embed' || segments[0] === 'shorts') && segments[1] && VIDEO_ID_RE.test(segments[1])) {
        return segments[1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

function isHttpProtocolUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code: string,
  ) {
    super(message);
  }
}

const isSchemaMissing = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && ['42P01', '42703'].includes(String((error as { code?: string }).code));

function asyncRoute(handler: (request: Request, response: Response) => Promise<void>): RequestHandler {
  return (request, response, next: NextFunction) => {
    handler(request, response).catch((error: unknown) => {
      if (error instanceof HttpError) {
        response.status(error.status).json({ error: error.message, code: error.code });
        return;
      }
      if (isSchemaMissing(error)) {
        response.status(503).json({
          error: 'MCQ Live Studio database migration has not been applied yet.',
          code: 'SCHEMA_NOT_INSTALLED',
        });
        return;
      }
      next(error);
    });
  };
}

function parseBody<T extends z.ZodTypeAny>(schema: T, request: Request): z.infer<T> {
  const parsed = schema.safeParse(request.body ?? {});
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new HttpError(400, `${issue?.path.join('.') || 'request'}: ${issue?.message ?? 'invalid'}`, 'INVALID_REQUEST');
  }
  return parsed.data;
}

const userOf = (request: Request) => (request as AuthenticatedRequest).user!;
const iso = (v: unknown): string | null =>
  v instanceof Date ? v.toISOString() : v === null || v === undefined ? null : String(v);

// In-memory SSE subscriber registry keyed by sessionId for instant answer/explanation broadcast.
const sseSubscribers = new Map<string, Set<Response>>();

function broadcastSessionEvent(sessionId: string, payload: Record<string, unknown>): void {
  const clients = sseSubscribers.get(sessionId);
  if (!clients || clients.size === 0) return;
  const frame = `data: ${JSON.stringify(payload)}\n\n`;
  for (const res of clients) {
    try {
      res.write(frame);
    } catch {
      clients.delete(res);
    }
  }
}

function mapSessionRow(row: Row) {
  return {
    id: String(row.id),
    teacherId: String(row.teacher_id),
    teacherName: String(row.teacher_name ?? 'Educator'),
    title: String(row.title),
    subject: String(row.subject ?? 'General'),
    description: String(row.description ?? ''),
    youtubeUrl: row.youtube_url ? String(row.youtube_url) : null,
    youtubeVideoId: row.youtube_video_id ? String(row.youtube_video_id) : null,
    status: String(row.status) as 'draft' | 'live' | 'ended',
    currentQuestionIndex: Number(row.current_question_index ?? 0),
    revealedOptionIndex: row.revealed_option_index === null || row.revealed_option_index === undefined ? null : Number(row.revealed_option_index),
    showExplanation: Boolean(row.show_explanation),
    isFreeTrial: Boolean(row.is_free_trial),
    maxDurationMinutes: Number(row.max_duration_minutes ?? 30),
    questionCount: Number(row.question_count ?? 0),
    noteCount: Number(row.note_count ?? 0),
    testSeriesId: row.test_series_id ? String(row.test_series_id) : null,
    startedAt: iso(row.started_at),
    endedAt: iso(row.ended_at),
    createdAt: iso(row.created_at) ?? '',
  };
}

function mapNoteRow(row: Row) {
  return {
    id: String(row.id),
    sessionId: String(row.session_id),
    title: String(row.title),
    description: String(row.description ?? ''),
    fileUrl: String(row.file_url),
    pricePaise: Number(row.price_paise ?? 0),
    platformCommissionPercent: Number(row.platform_commission_percent ?? DEFAULT_COMMISSION_PERCENT),
    createdAt: iso(row.created_at) ?? '',
  };
}

function mapTestSeriesRow(row: Row) {
  return {
    id: String(row.id),
    sessionId: String(row.session_id),
    teacherName: String(row.teacher_name ?? 'Educator'),
    title: String(row.title),
    subject: String(row.subject ?? 'General'),
    questionCount: Number(row.question_count ?? 0),
    pricePaise: Number(row.price_paise ?? 0),
    platformCommissionPercent: Number(row.platform_commission_percent ?? DEFAULT_COMMISSION_PERCENT),
    createdAt: iso(row.created_at) ?? '',
  };
}

const questionSchema = z.object({
  questionText: z.string().trim().min(2).max(2000),
  options: z.array(z.string().trim().min(1).max(500)).min(2).max(6),
  correctIndex: z.number().int().min(0).max(5),
  explanation: z.string().trim().max(2500).optional().default(''),
}).strict();

const createSessionSchema = z.object({
  title: z.string().trim().min(3).max(160),
  subject: z.string().trim().min(2).max(80).optional().default('General'),
  description: z.string().trim().max(800).optional().default(''),
  youtubeUrl: z.string().trim().max(300).optional().or(z.literal('')),
  questions: z.array(questionSchema).max(150).optional().default([]),
}).strict();

const replaceQuestionsSchema = z.object({
  questions: z.array(questionSchema).min(1).max(150),
}).strict();

const controlSchema = z.object({
  action: z.enum(['goto', 'select_option', 'toggle_explanation', 'clear_selection']),
  questionIndex: z.number().int().min(0).max(200).optional(),
  optionIndex: z.number().int().min(0).max(5).optional(),
  showExplanation: z.boolean().optional(),
}).strict();

const endSessionSchema = z.object({
  testSeriesPriceInr: z.coerce.number().min(0).max(100_000).optional().default(0),
}).strict();

const noteSchema = z.object({
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(600).optional().default(''),
  fileUrl: z.string().trim().url().max(500).refine(
    isHttpProtocolUrl,
    'Notes link must be a valid web URL (e.g., Google Drive / PDF link).',
  ),
  priceInr: z.coerce.number().min(0).max(100_000).optional().default(0),
}).strict();

const rechargeSchema = z.object({
  packCode: z.enum(['PACK_199_30H', 'PACK_299_60H', 'PACK_499_120H']),
  utrNumber: z.string().trim().min(6).max(40),
}).strict();

const attemptSchema = z.object({
  answers: z.record(z.string(), z.number().int().min(0).max(5)),
}).strict();

const publicLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many requests. Please try again in a minute.' },
});

const writeLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 60,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many updates. Please slow down.' },
});

const SESSION_SELECT_SQL = `
  SELECT
    s.*,
    (SELECT count(*)::int FROM mcq_studio_questions q WHERE q.session_id = s.id AND q.is_active = true) AS question_count,
    (SELECT count(*)::int FROM mcq_studio_notes n WHERE n.session_id = s.id) AS note_count,
    (SELECT ts.id FROM mcq_studio_test_series ts WHERE ts.session_id = s.id LIMIT 1) AS test_series_id
  FROM mcq_studio_sessions s
`;

export function createMcqStudioRouter(database: McqQueryClient = pool as unknown as McqQueryClient): Router {
  const router = express.Router();

  async function ensureWallet(userId: string) {
    await database.query(
      `INSERT INTO mcq_studio_wallets (user_id, free_trials_remaining, free_trial_minutes, credits_minutes)
       VALUES ($1, 3, 30, 0)
       ON CONFLICT (user_id) DO NOTHING`,
      [userId],
    );
    const { rows } = await database.query('SELECT * FROM mcq_studio_wallets WHERE user_id = $1 LIMIT 1', [userId]);
    const w = rows[0];
    return {
      userId: String(w.user_id),
      freeTrialsRemaining: Number(w.free_trials_remaining ?? 0),
      freeTrialMinutes: Number(w.free_trial_minutes ?? 30),
      creditsMinutes: Number(w.credits_minutes ?? 0),
      totalSessionsCompleted: Number(w.total_sessions_completed ?? 0),
    };
  }

  async function loadSessionDetail(sessionId: string, revealAllAnswers: boolean) {
    const [sessRes, qRes, nRes, tsRes] = await Promise.all([
      database.query(`${SESSION_SELECT_SQL} WHERE s.id = $1 LIMIT 1`, [sessionId]),
      database.query('SELECT * FROM mcq_studio_questions WHERE session_id = $1 AND is_active = true ORDER BY order_index ASC', [sessionId]),
      database.query('SELECT * FROM mcq_studio_notes WHERE session_id = $1 ORDER BY created_at DESC', [sessionId]),
      database.query('SELECT * FROM mcq_studio_test_series WHERE session_id = $1 LIMIT 1', [sessionId]),
    ]);
    if (!sessRes.rows[0]) throw new HttpError(404, 'MCQ session not found.', 'NOT_FOUND');
    const session = mapSessionRow(sessRes.rows[0]);
    const questions = qRes.rows.map((r, idx) => {
      const isCurrent = idx === session.currentQuestionIndex;
      const shouldRevealAnswer = revealAllAnswers || session.status === 'ended' || (isCurrent && session.revealedOptionIndex !== null);
      const shouldRevealExplanation = revealAllAnswers || session.status === 'ended' || (isCurrent && session.showExplanation);
      const options = Array.isArray(r.options_json) ? r.options_json.map(String) : [];
      return {
        id: String(r.id),
        orderIndex: Number(r.order_index ?? idx),
        questionText: String(r.question_text),
        options,
        correctIndex: shouldRevealAnswer ? Number(r.correct_index) : null,
        explanation: shouldRevealExplanation ? String(r.explanation ?? '') : null,
      };
    });
    return {
      ...session,
      questions,
      notes: nRes.rows.map(mapNoteRow),
      testSeries: tsRes.rows[0] ? mapTestSeriesRow(tsRes.rows[0]) : null,
    };
  }

  // -------------------------------------------------------------------------
  // PUBLIC ROUTES
  // -------------------------------------------------------------------------

  router.get('/public/mcq-studio/plans', publicLimiter, asyncRoute(async (_request, response) => {
    response.set('Cache-Control', 'no-store').json({
      freeTrial: { sessions: 3, minutesPerSession: 30 },
      packs: MCQ_RECHARGE_PACKS,
      platformCommissionPercent: DEFAULT_COMMISSION_PERCENT,
    });
  }));

  router.get('/public/mcq-studio/sessions', publicLimiter, asyncRoute(async (_request, response) => {
    const [sessionsRes, tsRes] = await Promise.all([
      database.query(
        `${SESSION_SELECT_SQL}
         WHERE s.status IN ('live', 'ended', 'draft')
         ORDER BY CASE WHEN s.status = 'live' THEN 0 WHEN s.status = 'draft' THEN 1 ELSE 2 END, s.updated_at DESC
         LIMIT 60`,
      ),
      database.query(
        `SELECT * FROM mcq_studio_test_series WHERE is_published = true ORDER BY created_at DESC LIMIT 60`,
      ),
    ]);
    response.set('Cache-Control', 'no-store').json({
      sessions: sessionsRes.rows.map(mapSessionRow),
      testSeries: tsRes.rows.map(mapTestSeriesRow),
    });
  }));

  router.get('/public/mcq-studio/sessions/:id', publicLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const detail = await loadSessionDetail(id, false);
    response.set('Cache-Control', 'no-store').json({ session: detail });
  }));

  // Real-time Server-Sent Events stream for student live view
  router.get('/public/mcq-studio/sessions/:id/stream', publicLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const detail = await loadSessionDetail(id, false);

    response.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    });
    response.write(`data: ${JSON.stringify({ type: 'snapshot', session: detail })}\n\n`);

    let clients = sseSubscribers.get(id);
    if (!clients) {
      clients = new Set<Response>();
      sseSubscribers.set(id, clients);
    }
    clients.add(response);

    const keepAlive = setInterval(() => {
      try {
        response.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
      }
    }, 25_000);

    request.on('close', () => {
      clearInterval(keepAlive);
      const set = sseSubscribers.get(id);
      if (set) {
        set.delete(response);
        if (set.size === 0) sseSubscribers.delete(id);
      }
    });
  }));

  // -------------------------------------------------------------------------
  // AUTHENTICATED ROUTES (Any registered Student or Institute user)
  // -------------------------------------------------------------------------

  router.get('/mcq-studio/wallet', requireAuth, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const wallet = await ensureWallet(user.id);
    const { rows: orders } = await database.query(
      'SELECT * FROM mcq_studio_recharge_orders WHERE teacher_id = $1 ORDER BY created_at DESC LIMIT 20',
      [user.id],
    );
    response.set('Cache-Control', 'no-store').json({
      wallet,
      orders: orders.map((r) => ({
        id: String(r.id),
        packCode: String(r.pack_code),
        hours: Number(r.hours),
        amountPaise: Number(r.amount_paise),
        utrNumber: r.utr_number ? String(r.utr_number) : null,
        status: String(r.status),
        createdAt: iso(r.created_at),
      })),
    });
  }));

  router.get('/mcq-studio/my-sessions', requireAuth, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const { rows } = await database.query(
      `${SESSION_SELECT_SQL} WHERE s.teacher_id = $1 ORDER BY s.updated_at DESC LIMIT 50`,
      [user.id],
    );
    response.set('Cache-Control', 'no-store').json({
      sessions: rows.map(mapSessionRow),
    });
  }));

  router.get('/mcq-studio/sessions/:id/teacher', requireAuth, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const user = userOf(request);
    const detail = await loadSessionDetail(id, true);
    if (detail.teacherId !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Only the session teacher can open studio controls.', 'FORBIDDEN');
    }
    response.set('Cache-Control', 'no-store').json({ session: detail });
  }));

  router.post('/mcq-studio/sessions', requireAuth, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const data = parseBody(createSessionSchema, request);
    const sessionId = `mcq-${randomUUID().slice(0, 12)}`;
    const youtubeVideoId = extractYouTubeVideoId(data.youtubeUrl);

    if (data.youtubeUrl && !youtubeVideoId) {
      throw new HttpError(400, 'Enter a valid YouTube Live or video URL.', 'INVALID_YOUTUBE_URL');
    }

    await ensureWallet(user.id);

    await database.query(
      `INSERT INTO mcq_studio_sessions (
         id, teacher_id, teacher_name, title, subject, description, youtube_url, youtube_video_id, status
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'draft')`,
      [
        sessionId,
        user.id,
        user.name || 'Educator',
        data.title,
        data.subject,
        data.description,
        data.youtubeUrl || null,
        youtubeVideoId,
      ],
    );

    for (let i = 0; i < data.questions.length; i += 1) {
      const q = data.questions[i];
      if (q.correctIndex >= q.options.length) {
        throw new HttpError(400, `Question #${i + 1}: correctIndex out of range.`, 'INVALID_QUESTION');
      }
      await database.query(
        `INSERT INTO mcq_studio_questions (id, session_id, order_index, question_text, options_json, correct_index, explanation)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7)`,
        [`mcqq-${randomUUID().slice(0, 12)}`, sessionId, i, q.questionText, JSON.stringify(q.options), q.correctIndex, q.explanation],
      );
    }

    const detail = await loadSessionDetail(sessionId, true);
    response.status(201).json({ session: detail });
  }));

  router.put('/mcq-studio/sessions/:id/questions', requireAuth, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const user = userOf(request);
    const data = parseBody(replaceQuestionsSchema, request);

    const { rows } = await database.query('SELECT teacher_id, status FROM mcq_studio_sessions WHERE id = $1 LIMIT 1', [id]);
    if (!rows[0]) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    if (String(rows[0].teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Not authorized to edit this session.', 'FORBIDDEN');
    }

    await database.query('UPDATE mcq_studio_questions SET is_active = false WHERE session_id = $1', [id]);
    for (let i = 0; i < data.questions.length; i += 1) {
      const q = data.questions[i];
      if (q.correctIndex >= q.options.length) {
        throw new HttpError(400, `Question #${i + 1}: correctIndex out of range.`, 'INVALID_QUESTION');
      }
      await database.query(
        `INSERT INTO mcq_studio_questions (id, session_id, order_index, question_text, options_json, correct_index, explanation)
         VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7)`,
        [`mcqq-${randomUUID().slice(0, 12)}`, id, i, q.questionText, JSON.stringify(q.options), q.correctIndex, q.explanation],
      );
    }
    await database.query('UPDATE mcq_studio_sessions SET updated_at = NOW() WHERE id = $1', [id]);
    const detail = await loadSessionDetail(id, true);
    response.json({ session: detail });
  }));

  router.post('/mcq-studio/sessions/:id/start', requireAuth, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const user = userOf(request);

    const { rows } = await database.query('SELECT * FROM mcq_studio_sessions WHERE id = $1 LIMIT 1', [id]);
    const sess = rows[0];
    if (!sess) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    if (String(sess.teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Only the session teacher can start this live class.', 'FORBIDDEN');
    }
    if (String(sess.status) === 'live') {
      response.json({ session: await loadSessionDetail(id, true) });
      return;
    }

    const qCountRes = await database.query('SELECT count(*)::int AS n FROM mcq_studio_questions WHERE session_id = $1 AND is_active = true', [id]);
    if (Number(qCountRes.rows[0]?.n ?? 0) === 0) {
      throw new HttpError(400, 'Add at least 1 MCQ before starting the live session.', 'NO_QUESTIONS');
    }

    const wallet = await ensureWallet(user.id);
    let isFreeTrial = false;
    let maxDurationMinutes = 30;

    if (wallet.freeTrialsRemaining > 0) {
      isFreeTrial = true;
      maxDurationMinutes = wallet.freeTrialMinutes;
      await database.query(
        'UPDATE mcq_studio_wallets SET free_trials_remaining = free_trials_remaining - 1, updated_at = NOW() WHERE user_id = $1 AND free_trials_remaining > 0',
        [user.id],
      );
    } else if (wallet.creditsMinutes >= 15) {
      isFreeTrial = false;
      maxDurationMinutes = Math.min(wallet.creditsMinutes, 180);
    } else {
      throw new HttpError(
        402,
        'Your 3 free live sessions (30 min each) are used up. Recharge hours (₹199 for 30 hrs / ₹299 for 60 hrs) to go live.',
        'CREDITS_REQUIRED',
      );
    }

    await database.query(
      `UPDATE mcq_studio_sessions
          SET status = 'live',
              is_free_trial = $2,
              max_duration_minutes = $3,
              current_question_index = 0,
              revealed_option_index = NULL,
              show_explanation = FALSE,
              started_at = NOW(),
              updated_at = NOW()
        WHERE id = $1`,
      [id, isFreeTrial, maxDurationMinutes],
    );

    const publicSnap = await loadSessionDetail(id, false);
    broadcastSessionEvent(id, { type: 'snapshot', session: publicSnap });
    response.json({ session: await loadSessionDetail(id, true), wallet: await ensureWallet(user.id) });
  }));

  router.post('/mcq-studio/sessions/:id/control', requireAuth, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const user = userOf(request);
    const data = parseBody(controlSchema, request);

    const { rows } = await database.query('SELECT * FROM mcq_studio_sessions WHERE id = $1 LIMIT 1', [id]);
    const sess = rows[0];
    if (!sess) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    if (String(sess.teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Only the session teacher can control this live class.', 'FORBIDDEN');
    }

    let nextIdx = Number(sess.current_question_index ?? 0);
    let nextRevealed: number | null = sess.revealed_option_index === null || sess.revealed_option_index === undefined ? null : Number(sess.revealed_option_index);
    let nextExplain = Boolean(sess.show_explanation);

    if (data.action === 'goto' && data.questionIndex !== undefined) {
      nextIdx = data.questionIndex;
      nextRevealed = null;
      nextExplain = false;
    } else if (data.action === 'select_option' && data.optionIndex !== undefined) {
      nextRevealed = data.optionIndex;
    } else if (data.action === 'clear_selection') {
      nextRevealed = null;
    } else if (data.action === 'toggle_explanation') {
      nextExplain = data.showExplanation !== undefined ? data.showExplanation : !nextExplain;
    }

    await database.query(
      `UPDATE mcq_studio_sessions
          SET current_question_index = $2,
              revealed_option_index = $3,
              show_explanation = $4,
              updated_at = NOW()
        WHERE id = $1`,
      [id, nextIdx, nextRevealed, nextExplain],
    );

    const publicSnap = await loadSessionDetail(id, false);
    broadcastSessionEvent(id, { type: 'snapshot', session: publicSnap });
    response.json({ session: await loadSessionDetail(id, true) });
  }));

  router.post('/mcq-studio/sessions/:id/end', requireAuth, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const user = userOf(request);
    const data = parseBody(endSessionSchema, request);

    const { rows } = await database.query('SELECT * FROM mcq_studio_sessions WHERE id = $1 LIMIT 1', [id]);
    const sess = rows[0];
    if (!sess) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    if (String(sess.teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Only the session teacher can end this live class.', 'FORBIDDEN');
    }

    const qCountRes = await database.query('SELECT count(*)::int AS n FROM mcq_studio_questions WHERE session_id = $1 AND is_active = true', [id]);
    const questionCount = Number(qCountRes.rows[0]?.n ?? 0);

    await database.query(
      `UPDATE mcq_studio_sessions
          SET status = 'ended',
              ended_at = NOW(),
              show_explanation = TRUE,
              updated_at = NOW()
        WHERE id = $1`,
      [id],
    );

    // Deduct elapsed minutes if this was a paid (non-free-trial) session
    if (!sess.is_free_trial && sess.started_at) {
      const elapsedMin = Math.max(1, Math.ceil((Date.now() - new Date(String(sess.started_at)).getTime()) / 60_000));
      await database.query(
        'UPDATE mcq_studio_wallets SET credits_minutes = GREATEST(0, credits_minutes - $2), total_sessions_completed = total_sessions_completed + 1, updated_at = NOW() WHERE user_id = $1',
        [String(sess.teacher_id), elapsedMin],
      );
    } else {
      await database.query(
        'UPDATE mcq_studio_wallets SET total_sessions_completed = total_sessions_completed + 1, updated_at = NOW() WHERE user_id = $1',
        [String(sess.teacher_id)],
      );
    }

    // Automatically generate a Test Series from this session's MCQs!
    const tsId = `mcqts-${randomUUID().slice(0, 12)}`;
    const pricePaise = Math.round(data.testSeriesPriceInr * 100);
    await database.query(
      `INSERT INTO mcq_studio_test_series (
         id, session_id, teacher_id, teacher_name, title, subject, question_count, price_paise, platform_commission_percent, is_published
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,TRUE)
       ON CONFLICT (session_id) DO UPDATE SET
         question_count = EXCLUDED.question_count,
         price_paise = EXCLUDED.price_paise,
         is_published = TRUE`,
      [
        tsId,
        id,
        String(sess.teacher_id),
        String(sess.teacher_name ?? 'Educator'),
        `${String(sess.title)} — Test Series`,
        String(sess.subject ?? 'General'),
        questionCount,
        pricePaise,
        DEFAULT_COMMISSION_PERCENT,
      ],
    );

    const endedPublic = await loadSessionDetail(id, false);
    broadcastSessionEvent(id, { type: 'snapshot', session: endedPublic });
    response.json({ session: endedPublic, message: 'Session ended and Test Series auto-generated!' });
  }));

  router.post('/mcq-studio/sessions/:id/notes', requireAuth, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const user = userOf(request);
    const data = parseBody(noteSchema, request);

    const { rows } = await database.query('SELECT teacher_id FROM mcq_studio_sessions WHERE id = $1 LIMIT 1', [id]);
    if (!rows[0]) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    if (String(rows[0].teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Only the session teacher can attach notes.', 'FORBIDDEN');
    }

    const noteId = `mcqn-${randomUUID().slice(0, 12)}`;
    const pricePaise = Math.round(data.priceInr * 100);
    const inserted = await database.query(
      `INSERT INTO mcq_studio_notes (id, session_id, teacher_id, title, description, file_url, price_paise, platform_commission_percent)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING *`,
      [noteId, id, user.id, data.title, data.description, data.fileUrl, pricePaise, DEFAULT_COMMISSION_PERCENT],
    );

    response.status(201).json({ note: mapNoteRow(inserted.rows[0]) });
  }));

  router.post('/mcq-studio/recharge', requireAuth, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const data = parseBody(rechargeSchema, request);
    const pack = MCQ_RECHARGE_PACKS.find((p) => p.code === data.packCode);
    if (!pack) throw new HttpError(400, 'Invalid recharge pack.', 'INVALID_PACK');

    await ensureWallet(user.id);
    const orderId = `mcqr-${randomUUID().slice(0, 12)}`;
    const inserted = await database.query(
      `INSERT INTO mcq_studio_recharge_orders (id, teacher_id, pack_code, hours, minutes, amount_paise, utr_number, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'pending_verification')
       RETURNING *`,
      [orderId, user.id, pack.code, pack.hours, pack.minutes, pack.amountPaise, data.utrNumber],
    );

    response.status(201).json({
      order: {
        id: String(inserted.rows[0].id),
        packCode: String(inserted.rows[0].pack_code),
        hours: Number(inserted.rows[0].hours),
        amountPaise: Number(inserted.rows[0].amount_paise),
        utrNumber: String(inserted.rows[0].utr_number),
        status: String(inserted.rows[0].status),
      },
      message: 'Recharge request submitted. Hours will be credited once verified.',
    });
  }));

  router.get('/mcq-studio/test-series/:id', requireAuth, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Test series not found.', 'NOT_FOUND');

    const { rows: tsRows } = await database.query('SELECT * FROM mcq_studio_test_series WHERE id = $1 LIMIT 1', [id]);
    if (!tsRows[0]) throw new HttpError(404, 'Test series not found.', 'NOT_FOUND');
    const ts = mapTestSeriesRow(tsRows[0]);
    const { rows: qRows } = await database.query(
      'SELECT id, order_index, question_text, options_json FROM mcq_studio_questions WHERE session_id = $1 AND is_active = true ORDER BY order_index ASC',
      [ts.sessionId],
    );

    response.set('Cache-Control', 'no-store').json({
      testSeries: ts,
      questions: qRows.map((r, idx) => ({
        id: String(r.id),
        orderIndex: Number(r.order_index ?? idx),
        questionText: String(r.question_text),
        options: Array.isArray(r.options_json) ? r.options_json.map(String) : [],
      })),
    });
  }));

  router.post('/mcq-studio/test-series/:id/attempt', requireAuth, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Test series not found.', 'NOT_FOUND');
    const data = parseBody(attemptSchema, request);

    const { rows: tsRows } = await database.query('SELECT session_id FROM mcq_studio_test_series WHERE id = $1 LIMIT 1', [id]);
    if (!tsRows[0]) throw new HttpError(404, 'Test series not found.', 'NOT_FOUND');

    const { rows: qRows } = await database.query(
      'SELECT id, correct_index, explanation FROM mcq_studio_questions WHERE session_id = $1 AND is_active = true ORDER BY order_index ASC',
      [String(tsRows[0].session_id)],
    );

    let score = 0;
    const breakdown = qRows.map((r) => {
      const qId = String(r.id);
      const correctIndex = Number(r.correct_index);
      const selectedIndex = data.answers[qId] !== undefined ? Number(data.answers[qId]) : null;
      const isCorrect = selectedIndex === correctIndex;
      if (isCorrect) score += 1;
      return {
        questionId: qId,
        selectedIndex,
        correctIndex,
        isCorrect,
        explanation: String(r.explanation ?? ''),
      };
    });

    const total = qRows.length;
    const percentage = total > 0 ? Math.round((score / total) * 100) : 0;
    response.json({ result: { score, total, percentage, breakdown } });
  }));

  return router;
}
