// ELTNOY MCQCast Studio (server/mcqStudio.ts)
// Isolated, portable module (MCQCast · Powered by ELTNOY Technology):
// - 3x30 min free trial + ₹199 = 108,000 sec (30 hrs) recharge packs
// - YouTube Live embed on studio & Facebook-style Teacher Channel Page
// - Student Subscribe / Follow channels
// - Real-time SSE answer highlight, explanation & timer sync
// - Local MediaRecorder support (zero server video hosting) + optional compressed cloud add-on
// - Auto Test Series generation on session end + PDF Notes marketplace (10% commission, ₹1,000 min payout)

import { randomUUID } from 'node:crypto';
import express, { type NextFunction, type Request, type RequestHandler, type Response, type Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from './auth.js';
import { pool } from './db.js';
import {
  MCQ_FREE_TRIAL_MINUTES,
  MCQ_FREE_TRIAL_SECONDS,
  MCQ_FREE_TRIAL_VIDEOS,
  MCQ_MIN_PAYOUT_INR,
  MCQ_MIN_PAYOUT_PAISE,
  MCQ_PLATFORM_COMMISSION_PERCENT,
  MCQ_RECHARGE_PACKS,
  type McqThemeKey,
} from '../src/modules/mcqStudio/types.js';

type Row = Record<string, unknown>;
export interface McqQueryClient {
  query(text: string, values?: unknown[]): Promise<{ rows: Row[]; rowCount?: number | null }>;
}

const DEFAULT_COMMISSION_PERCENT = MCQ_PLATFORM_COMMISSION_PERCENT;
const UUID_OR_ID = /^[A-Za-z0-9_-]{6,80}$/;
const HANDLE_RE = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;
const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const THEME_KEYS: readonly McqThemeKey[] = ['midnight', 'classroom', 'emerald', 'gradient'];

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
      if (typeof error === 'object' && error !== null && (error as { code?: string }).code === '23505') {
        response.status(409).json({ error: 'This channel handle is already taken. Choose another.', code: 'HANDLE_TAKEN' });
        return;
      }
      if (isSchemaMissing(error)) {
        response.status(503).json({
          error: 'MCQCast Studio database migration has not been applied yet.',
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
  const rawTheme = String(row.theme_key ?? 'emerald');
  const themeKey: McqThemeKey = (THEME_KEYS as readonly string[]).includes(rawTheme) ? (rawTheme as McqThemeKey) : 'emerald';
  return {
    id: String(row.id),
    teacherId: String(row.teacher_id),
    teacherName: String(row.teacher_name ?? 'Educator'),
    title: String(row.title),
    subject: String(row.subject ?? 'General'),
    description: String(row.description ?? ''),
    youtubeUrl: row.youtube_url ? String(row.youtube_url) : null,
    youtubeVideoId: row.youtube_video_id ? String(row.youtube_video_id) : null,
    themeKey,
    tickerText: String(row.ticker_text ?? ''),
    timerSeconds: Number(row.timer_seconds ?? 30),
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

function mapChannelRow(row: Row) {
  return {
    userId: String(row.user_id),
    handle: String(row.handle),
    channelName: String(row.channel_name),
    tagline: String(row.tagline ?? ''),
    bio: String(row.bio ?? ''),
    youtubeChannelUrl: row.youtube_channel_url ? String(row.youtube_channel_url) : null,
    youtubeLiveUrl: row.youtube_live_url ? String(row.youtube_live_url) : null,
    youtubeLiveVideoId: row.youtube_live_video_id ? String(row.youtube_live_video_id) : null,
    bannerTagline: String(row.banner_tagline ?? ''),
    accentColor: String(row.accent_color ?? '#0F172A'),
    isPublic: Boolean(row.is_public ?? true),
    followerCount: Number(row.follower_count ?? 0),
    sessionCount: row.session_count !== undefined ? Number(row.session_count) : undefined,
    liveSessionId: row.live_session_id ? String(row.live_session_id) : null,
    createdAt: iso(row.created_at) ?? '',
    updatedAt: iso(row.updated_at) ?? '',
  };
}

function mapPayoutRow(row: Row) {
  return {
    id: String(row.id),
    teacherId: String(row.teacher_id),
    amountPaise: Number(row.amount_paise ?? 0),
    payoutMethod: (String(row.payout_method) === 'bank' ? 'bank' : 'upi') as 'upi' | 'bank',
    upiId: row.upi_id ? String(row.upi_id) : null,
    bankAccountHolder: row.bank_account_holder ? String(row.bank_account_holder) : null,
    bankAccountNumber: row.bank_account_number ? String(row.bank_account_number) : null,
    bankIfsc: row.bank_ifsc ? String(row.bank_ifsc) : null,
    status: String(row.status) as 'pending' | 'approved' | 'paid' | 'rejected',
    adminNote: String(row.admin_note ?? ''),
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
  themeKey: z.enum(['midnight', 'classroom', 'emerald', 'gradient']).optional().default('emerald'),
  tickerText: z.string().trim().max(240).optional().default(''),
  timerSeconds: z.coerce.number().int().min(10).max(300).optional().default(30),
  questions: z.array(questionSchema).max(150).optional().default([]),
}).strict();

const replaceQuestionsSchema = z.object({
  questions: z.array(questionSchema).min(1).max(150),
}).strict();

const controlSchema = z.object({
  action: z.enum(['goto', 'select_option', 'toggle_explanation', 'clear_selection', 'set_theme', 'set_ticker', 'set_timer']),
  questionIndex: z.number().int().min(0).max(200).optional(),
  optionIndex: z.number().int().min(0).max(5).optional(),
  showExplanation: z.boolean().optional(),
  themeKey: z.enum(['midnight', 'classroom', 'emerald', 'gradient']).optional(),
  tickerText: z.string().trim().max(240).optional(),
  timerSeconds: z.coerce.number().int().min(10).max(300).optional(),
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

const channelUpsertSchema = z.object({
  handle: z.string().trim().toLowerCase().regex(HANDLE_RE, 'Handle must be 3–40 lowercase letters, numbers, or hyphens (e.g. the-cadet-campus).'),
  channelName: z.string().trim().min(2).max(120),
  tagline: z.string().trim().max(180).optional().default(''),
  bio: z.string().trim().max(1200).optional().default(''),
  youtubeChannelUrl: z.string().trim().max(300).optional().or(z.literal('')),
  youtubeLiveUrl: z.string().trim().max(300).optional().or(z.literal('')),
  bannerTagline: z.string().trim().max(220).optional().default(''),
  accentColor: z.string().trim().regex(/^#[0-9a-fA-F]{6}$/).optional().default('#0F172A'),
  isPublic: z.boolean().optional().default(true),
}).strict();

const payoutRequestSchema = z.object({
  amountInr: z.coerce.number().min(MCQ_MIN_PAYOUT_INR, `Minimum payout is ₹${MCQ_MIN_PAYOUT_INR}.`).max(1_000_000),
  payoutMethod: z.enum(['upi', 'bank']).default('upi'),
  upiId: z.string().trim().max(120).optional().or(z.literal('')),
  bankAccountHolder: z.string().trim().max(120).optional().or(z.literal('')),
  bankAccountNumber: z.string().trim().max(40).optional().or(z.literal('')),
  bankIfsc: z.string().trim().max(20).optional().or(z.literal('')),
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

const CHANNEL_SELECT_SQL = `
  SELECT
    c.*,
    (SELECT count(*)::int FROM mcq_studio_channel_followers f WHERE f.channel_user_id = c.user_id AND f.status = 'active') AS follower_count,
    (SELECT count(*)::int FROM mcq_studio_sessions s WHERE s.teacher_id = c.user_id) AS session_count,
    (SELECT s.id FROM mcq_studio_sessions s WHERE s.teacher_id = c.user_id AND s.status = 'live' ORDER BY s.updated_at DESC LIMIT 1) AS live_session_id
  FROM mcq_studio_channels c
`;

export function createMcqStudioRouter(database: McqQueryClient = pool as unknown as McqQueryClient): Router {
  const router = express.Router();

  async function ensureWallet(userId: string) {
    await database.query(
      `INSERT INTO mcq_studio_wallets (user_id, free_trials_remaining, free_trial_minutes, credits_minutes, credits_seconds)
       VALUES ($1, $2, $3, 0, 0)
       ON CONFLICT (user_id) DO NOTHING`,
      [userId, MCQ_FREE_TRIAL_VIDEOS, MCQ_FREE_TRIAL_MINUTES],
    );
    const { rows } = await database.query('SELECT * FROM mcq_studio_wallets WHERE user_id = $1 LIMIT 1', [userId]);
    const w = rows[0];
    const creditsMinutes = Number(w.credits_minutes ?? 0);
    const creditsSeconds = Number(w.credits_seconds ?? creditsMinutes * 60);
    return {
      userId: String(w.user_id),
      freeTrialsRemaining: Number(w.free_trials_remaining ?? 0),
      freeTrialMinutes: Number(w.free_trial_minutes ?? MCQ_FREE_TRIAL_MINUTES),
      creditsMinutes,
      creditsSeconds,
      earningsPaise: Number(w.earnings_paise ?? 0),
      paidOutPaise: Number(w.paid_out_paise ?? 0),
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
      brand: 'MCQCast',
      poweredBy: 'Powered by ELTNOY Technology',
      freeTrial: {
        sessions: MCQ_FREE_TRIAL_VIDEOS,
        minutesPerSession: MCQ_FREE_TRIAL_MINUTES,
        totalSeconds: MCQ_FREE_TRIAL_SECONDS,
      },
      packs: MCQ_RECHARGE_PACKS,
      platformCommissionPercent: DEFAULT_COMMISSION_PERCENT,
      minPayoutInr: MCQ_MIN_PAYOUT_INR,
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

  router.get('/public/mcq-studio/channels', publicLimiter, asyncRoute(async (_request, response) => {
    const { rows } = await database.query(
      `${CHANNEL_SELECT_SQL}
       WHERE c.is_public = true
       ORDER BY (CASE WHEN EXISTS (SELECT 1 FROM mcq_studio_sessions s WHERE s.teacher_id = c.user_id AND s.status = 'live') THEN 0 ELSE 1 END),
                c.updated_at DESC
       LIMIT 60`,
    );
    response.set('Cache-Control', 'no-store').json({
      channels: rows.map(mapChannelRow),
    });
  }));

  router.get('/public/mcq-studio/channels/:handle', publicLimiter, asyncRoute(async (request, response) => {
    const handle = String(request.params.handle ?? '').trim().toLowerCase();
    if (!HANDLE_RE.test(handle)) throw new HttpError(404, 'Channel not found.', 'NOT_FOUND');
    const { rows } = await database.query(`${CHANNEL_SELECT_SQL} WHERE c.handle = $1 AND c.is_public = true LIMIT 1`, [handle]);
    if (!rows[0]) throw new HttpError(404, 'Channel not found.', 'NOT_FOUND');
    const channel = mapChannelRow(rows[0]);
    const [sessionsRes, tsRes, notesRes] = await Promise.all([
      database.query(
        `${SESSION_SELECT_SQL} WHERE s.teacher_id = $1 ORDER BY CASE WHEN s.status = 'live' THEN 0 ELSE 1 END, s.updated_at DESC LIMIT 30`,
        [channel.userId],
      ),
      database.query(
        `SELECT * FROM mcq_studio_test_series WHERE teacher_id = $1 AND is_published = true ORDER BY created_at DESC LIMIT 30`,
        [channel.userId],
      ),
      database.query(
        `SELECT * FROM mcq_studio_notes WHERE teacher_id = $1 ORDER BY created_at DESC LIMIT 30`,
        [channel.userId],
      ),
    ]);
    response.set('Cache-Control', 'no-store').json({
      channel,
      sessions: sessionsRes.rows.map(mapSessionRow),
      testSeries: tsRes.rows.map(mapTestSeriesRow),
      notes: notesRes.rows.map(mapNoteRow),
    });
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
        seconds: Number(r.minutes ?? 0) * 60,
        amountPaise: Number(r.amount_paise),
        utrNumber: r.utr_number ? String(r.utr_number) : null,
        status: String(r.status),
        createdAt: iso(r.created_at),
      })),
    });
  }));

  router.get('/mcq-studio/channel', requireAuth, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const { rows } = await database.query(`${CHANNEL_SELECT_SQL} WHERE c.user_id = $1 LIMIT 1`, [user.id]);
    response.set('Cache-Control', 'no-store').json({
      channel: rows[0] ? mapChannelRow(rows[0]) : null,
    });
  }));

  router.put('/mcq-studio/channel', requireAuth, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const data = parseBody(channelUpsertSchema, request);

    if (data.youtubeChannelUrl && !isHttpProtocolUrl(data.youtubeChannelUrl)) {
      throw new HttpError(400, 'Enter a valid YouTube Channel URL.', 'INVALID_URL');
    }
    const ytLiveVideoId = extractYouTubeVideoId(data.youtubeLiveUrl);
    if (data.youtubeLiveUrl && !ytLiveVideoId) {
      throw new HttpError(400, 'Enter a valid YouTube Live or video URL for your channel player.', 'INVALID_YOUTUBE_URL');
    }

    await database.query(
      `INSERT INTO mcq_studio_channels (
         user_id, handle, channel_name, tagline, bio, youtube_channel_url, youtube_live_url,
         youtube_live_video_id, banner_tagline, accent_color, is_public, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,NOW())
       ON CONFLICT (user_id) DO UPDATE SET
         handle = EXCLUDED.handle,
         channel_name = EXCLUDED.channel_name,
         tagline = EXCLUDED.tagline,
         bio = EXCLUDED.bio,
         youtube_channel_url = EXCLUDED.youtube_channel_url,
         youtube_live_url = EXCLUDED.youtube_live_url,
         youtube_live_video_id = EXCLUDED.youtube_live_video_id,
         banner_tagline = EXCLUDED.banner_tagline,
         accent_color = EXCLUDED.accent_color,
         is_public = EXCLUDED.is_public,
         updated_at = NOW()`,
      [
        user.id,
        data.handle,
        data.channelName,
        data.tagline,
        data.bio,
        data.youtubeChannelUrl || null,
        data.youtubeLiveUrl || null,
        ytLiveVideoId,
        data.bannerTagline,
        data.accentColor,
        data.isPublic,
      ],
    );

    const { rows } = await database.query(`${CHANNEL_SELECT_SQL} WHERE c.user_id = $1 LIMIT 1`, [user.id]);
    response.json({ channel: mapChannelRow(rows[0]) });
  }));

  router.get('/mcq-studio/following', requireAuth, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const { rows } = await database.query(
      `SELECT channel_user_id FROM mcq_studio_channel_followers WHERE follower_user_id = $1 AND status = 'active'`,
      [user.id],
    );
    response.set('Cache-Control', 'no-store').json({
      channelUserIds: rows.map((r) => String(r.channel_user_id)),
    });
  }));

  router.post('/mcq-studio/channels/:handle/follow', requireAuth, writeLimiter, asyncRoute(async (request, response) => {
    const handle = String(request.params.handle ?? '').trim().toLowerCase();
    if (!HANDLE_RE.test(handle)) throw new HttpError(404, 'Channel not found.', 'NOT_FOUND');
    const user = userOf(request);

    const { rows: chRows } = await database.query(
      'SELECT user_id FROM mcq_studio_channels WHERE handle = $1 AND is_public = true LIMIT 1',
      [handle],
    );
    if (!chRows[0]) throw new HttpError(404, 'Channel not found.', 'NOT_FOUND');
    const channelUserId = String(chRows[0].user_id);

    const { rows: existing } = await database.query(
      'SELECT status FROM mcq_studio_channel_followers WHERE channel_user_id = $1 AND follower_user_id = $2 LIMIT 1',
      [channelUserId, user.id],
    );

    const nextStatus = existing[0] && String(existing[0].status) === 'active' ? 'unfollowed' : 'active';
    await database.query(
      `INSERT INTO mcq_studio_channel_followers (channel_user_id, follower_user_id, status, updated_at)
       VALUES ($1,$2,$3,NOW())
       ON CONFLICT (channel_user_id, follower_user_id) DO UPDATE SET
         status = EXCLUDED.status,
         updated_at = NOW()`,
      [channelUserId, user.id, nextStatus],
    );

    const { rows: countRows } = await database.query(
      `SELECT count(*)::int AS n FROM mcq_studio_channel_followers WHERE channel_user_id = $1 AND status = 'active'`,
      [channelUserId],
    );
    response.json({
      following: nextStatus === 'active',
      followerCount: Number(countRows[0]?.n ?? 0),
    });
  }));

  router.get('/mcq-studio/payouts', requireAuth, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const wallet = await ensureWallet(user.id);
    const { rows } = await database.query(
      'SELECT * FROM mcq_studio_payout_requests WHERE teacher_id = $1 ORDER BY created_at DESC LIMIT 30',
      [user.id],
    );
    const payouts = rows.map(mapPayoutRow);
    const pendingPaise = payouts
      .filter((p) => p.status === 'pending' || p.status === 'approved')
      .reduce((sum, p) => sum + p.amountPaise, 0);
    const availablePaise = Math.max(0, wallet.earningsPaise - wallet.paidOutPaise - pendingPaise);
    response.set('Cache-Control', 'no-store').json({
      commissionPercent: DEFAULT_COMMISSION_PERCENT,
      minPayoutPaise: MCQ_MIN_PAYOUT_PAISE,
      minPayoutInr: MCQ_MIN_PAYOUT_INR,
      earningsPaise: wallet.earningsPaise,
      paidOutPaise: wallet.paidOutPaise,
      pendingPaise,
      availablePaise,
      payouts,
    });
  }));

  router.post('/mcq-studio/payouts', requireAuth, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const data = parseBody(payoutRequestSchema, request);
    if (data.payoutMethod === 'upi' && !(data.upiId ?? '').includes('@')) {
      throw new HttpError(400, 'Enter a valid UPI ID (e.g. name@upi).', 'INVALID_UPI');
    }
    if (data.payoutMethod === 'bank' && (!data.bankAccountHolder || !data.bankAccountNumber || !data.bankIfsc)) {
      throw new HttpError(400, 'Enter bank account holder name, account number, and IFSC code.', 'INVALID_BANK');
    }

    const wallet = await ensureWallet(user.id);
    const { rows: pendingRows } = await database.query(
      `SELECT COALESCE(SUM(amount_paise), 0)::int AS total FROM mcq_studio_payout_requests WHERE teacher_id = $1 AND status IN ('pending', 'approved')`,
      [user.id],
    );
    const pendingPaise = Number(pendingRows[0]?.total ?? 0);
    const availablePaise = Math.max(0, wallet.earningsPaise - wallet.paidOutPaise - pendingPaise);
    const amountPaise = Math.round(data.amountInr * 100);

    if (amountPaise < MCQ_MIN_PAYOUT_PAISE) {
      throw new HttpError(400, `Minimum payout is ₹${MCQ_MIN_PAYOUT_INR}.`, 'BELOW_MIN_PAYOUT');
    }
    if (amountPaise > availablePaise) {
      throw new HttpError(
        409,
        `Insufficient withdrawable balance (₹${(availablePaise / 100).toFixed(2)} available; ₹${MCQ_MIN_PAYOUT_INR} minimum required).`,
        'INSUFFICIENT_BALANCE',
      );
    }

    const payoutId = `mcqp-${randomUUID().slice(0, 12)}`;
    const inserted = await database.query(
      `INSERT INTO mcq_studio_payout_requests (
         id, teacher_id, amount_paise, payout_method, upi_id, bank_account_holder, bank_account_number, bank_ifsc, status
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pending')
       RETURNING *`,
      [
        payoutId,
        user.id,
        amountPaise,
        data.payoutMethod,
        data.upiId || null,
        data.bankAccountHolder || null,
        data.bankAccountNumber || null,
        data.bankIfsc ? data.bankIfsc.toUpperCase() : null,
      ],
    );
    response.status(201).json({
      payout: mapPayoutRow(inserted.rows[0]),
      message: 'Payout request submitted. Amount will be transferred after verification.',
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
         id, teacher_id, teacher_name, title, subject, description, youtube_url, youtube_video_id,
         theme_key, ticker_text, timer_seconds, status
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'draft')`,
      [
        sessionId,
        user.id,
        user.name || 'Educator',
        data.title,
        data.subject,
        data.description,
        data.youtubeUrl || null,
        youtubeVideoId,
        data.themeKey,
        data.tickerText,
        data.timerSeconds,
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
    let maxDurationMinutes = MCQ_FREE_TRIAL_MINUTES;

    if (wallet.freeTrialsRemaining > 0) {
      isFreeTrial = true;
      maxDurationMinutes = wallet.freeTrialMinutes;
      await database.query(
        'UPDATE mcq_studio_wallets SET free_trials_remaining = free_trials_remaining - 1, updated_at = NOW() WHERE user_id = $1 AND free_trials_remaining > 0',
        [user.id],
      );
    } else if (wallet.creditsSeconds >= 600) {
      isFreeTrial = false;
      maxDurationMinutes = Math.min(Math.floor(wallet.creditsSeconds / 60), 180);
    } else {
      throw new HttpError(
        402,
        'Your 3 free trial videos (30 min each) are used up. Recharge ₹199 for 108,000 sec (30 hrs) to go live.',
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
    let nextTheme = String(sess.theme_key ?? 'emerald');
    let nextTicker = String(sess.ticker_text ?? '');
    let nextTimer = Number(sess.timer_seconds ?? 30);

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
    } else if (data.action === 'set_theme' && data.themeKey) {
      nextTheme = data.themeKey;
    } else if (data.action === 'set_ticker' && data.tickerText !== undefined) {
      nextTicker = data.tickerText;
    } else if (data.action === 'set_timer' && data.timerSeconds !== undefined) {
      nextTimer = data.timerSeconds;
    }

    await database.query(
      `UPDATE mcq_studio_sessions
          SET current_question_index = $2,
              revealed_option_index = $3,
              show_explanation = $4,
              theme_key = $5,
              ticker_text = $6,
              timer_seconds = $7,
              updated_at = NOW()
        WHERE id = $1`,
      [id, nextIdx, nextRevealed, nextExplain, nextTheme, nextTicker, nextTimer],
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

    // Deduct exact elapsed seconds for paid (non-free-trial) sessions
    if (!sess.is_free_trial && sess.started_at) {
      const elapsedSec = Math.max(1, Math.ceil((Date.now() - new Date(String(sess.started_at)).getTime()) / 1000));
      await database.query(
        `UPDATE mcq_studio_wallets
            SET credits_seconds = GREATEST(0, credits_seconds - $2),
                credits_minutes = GREATEST(0, FLOOR(GREATEST(0, credits_seconds - $2) / 60)::int),
                total_sessions_completed = total_sessions_completed + 1,
                updated_at = NOW()
          WHERE user_id = $1`,
        [String(sess.teacher_id), elapsedSec],
      );
    } else {
      await database.query(
        'UPDATE mcq_studio_wallets SET total_sessions_completed = total_sessions_completed + 1, updated_at = NOW() WHERE user_id = $1',
        [String(sess.teacher_id)],
      );
    }

    // Automatically generate a Test Series from this session's MCQs (10% platform commission)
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
        seconds: pack.seconds,
        amountPaise: Number(inserted.rows[0].amount_paise),
        utrNumber: String(inserted.rows[0].utr_number),
        status: String(inserted.rows[0].status),
      },
      message: `Recharge request submitted (${pack.seconds.toLocaleString('en-IN')} sec / ${pack.hours} hrs). Balance will be credited once verified.`,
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
