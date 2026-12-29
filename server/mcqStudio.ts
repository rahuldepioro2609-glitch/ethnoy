// ELTNOY MCQCast Studio (server/mcqStudio.ts)
// Isolated, portable module (MCQCast · Powered by ELTNOY Technology):
// - 3x30 min free trial + ₹199 = 108,000 sec (30 hrs) recharge packs
// - YouTube Live embed on studio & Facebook-style Teacher Channel Page
// - Student Subscribe / Follow channels
// - Real-time SSE answer highlight, explanation & timer sync
// - Local MediaRecorder support (zero server video hosting) + optional compressed cloud add-on
// - Auto Test Series generation on session end + PDF Notes marketplace (10% commission, ₹1,000 min payout)

import { execFile } from 'node:child_process';
import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { createReadStream, createWriteStream, promises as fs } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import bcrypt from 'bcryptjs';
import ExcelJS from 'exceljs';
import express, { type NextFunction, type Request, type RequestHandler, type Response, type Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { authenticateRequest, requireAuth, requireRoles, requireSuperAdmin, type AuthenticatedRequest } from './auth.js';
import { pool } from './db.js';
import { parseEgressAddress, postThroughEgressWithResponse } from './egressTransport.js';
import { evaluatePdfAccess, HttpError, registerPdfMartV2Routes } from './pdfMart.js';
import { registerMcqLiveLmsRoutes } from './mcqLiveLms.js';
import { registerMcqRecordingsRoutes } from './mcqRecordings.js';
import {
  MCQ_FREE_TRIAL_MINUTES,
  MCQ_FREE_TRIAL_SECONDS,
  MCQ_FREE_TRIAL_VIDEOS,
  MCQ_LOW_BALANCE_THRESHOLD_SECONDS,
  MCQ_MIN_PAYOUT_INR,
  MCQ_MIN_PAYOUT_PAISE,
  MCQ_PLATFORM_COMMISSION_PERCENT,
  MCQ_RECHARGE_PACKS,
  MCQ_STORAGE_PACKS,
  MCQ_STUDENT_ACADEMY_SHARE_PER_TEST_PAISE,
  MCQ_STUDENT_FREE_TESTS,
  MCQ_STUDENT_MONTHLY_PASS_INR,
  MCQ_STUDENT_MONTHLY_PASS_PAISE,
  type McqStudentAccount,
  type McqTeacherAccount,
  type McqThemeKey,
} from '../src/modules/mcqStudio/types.js';

interface McqAuthRequest extends AuthenticatedRequest {
  mcqTeacher?: McqTeacherAccount;
  mcqStudent?: McqStudentAccount;
}

const MCQ_TEACHER_COOKIE = 'mcq_teacher_session';
const MCQ_TEACHER_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MCQ_STUDENT_COOKIE = 'mcq_student_session';
const MCQ_STUDENT_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MCQ_STUDENT_PASS_DAYS = 30;
const MCQ_OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_EMAILS_URL = new URL('https://api.resend.com/emails');

const VERHOEFF_D = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 2, 3, 4, 0, 6, 7, 8, 9, 5],
  [2, 3, 4, 0, 1, 7, 8, 9, 5, 6],
  [3, 4, 0, 1, 2, 8, 9, 5, 6, 7],
  [4, 0, 1, 2, 3, 9, 5, 6, 7, 8],
  [5, 9, 8, 7, 6, 0, 4, 3, 2, 1],
  [6, 5, 9, 8, 7, 1, 0, 4, 3, 2],
  [7, 6, 5, 9, 8, 2, 1, 0, 4, 3],
  [8, 7, 6, 5, 9, 3, 2, 1, 0, 4],
  [9, 8, 7, 6, 5, 4, 3, 2, 1, 0],
];
const VERHOEFF_P = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
  [1, 5, 7, 6, 2, 8, 3, 0, 9, 4],
  [5, 8, 0, 3, 7, 9, 6, 1, 4, 2],
  [8, 9, 1, 6, 0, 4, 3, 5, 2, 7],
  [9, 4, 5, 3, 1, 2, 6, 8, 7, 0],
  [4, 2, 8, 6, 5, 7, 3, 9, 0, 1],
  [2, 7, 9, 3, 8, 0, 6, 4, 1, 5],
  [7, 0, 4, 6, 9, 1, 3, 2, 5, 8],
];

function isValidAadhaarNumber(raw: string): boolean {
  const digits = raw.replace(/\D/g, '');
  if (!/^[2-9]\d{11}$/.test(digits)) return false;
  let c = 0;
  for (let i = 0; i < digits.length; i += 1) {
    const digit = Number(digits[digits.length - 1 - i]);
    c = VERHOEFF_D[c][VERHOEFF_P[i % 8][digit]];
  }
  return c === 0;
}

function hashAadhaarDigits(digits: string): string {
  const salt = (process.env.AADHAAR_HASH_SALT || process.env.SESSION_SECRET || 'eltnoy-mcqcast-kyc-v1').trim();
  return createHash('sha256').update(`${salt}:${digits}`).digest('hex');
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]!);
}

function hashTeacherToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function safeHashEquals(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'utf8');
  const bb = Buffer.from(b, 'utf8');
  if (ba.length !== bb.length) return false;
  return timingSafeEqual(ba, bb);
}

function newTeacherToken(): string {
  return randomBytes(32).toString('base64url');
}

function setTeacherCookie(response: Response, token: string): void {
  clearStudentCookie(response);
  response.cookie(MCQ_TEACHER_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: MCQ_TEACHER_TTL_MS,
  });
}

function clearTeacherCookie(response: Response): void {
  response.clearCookie(MCQ_TEACHER_COOKIE, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  });
}

function getTeacherCookieToken(request: Request): string | undefined {
  return request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${MCQ_TEACHER_COOKIE}=`))
    ?.slice(MCQ_TEACHER_COOKIE.length + 1);
}

function setStudentCookie(response: Response, token: string): void {
  clearTeacherCookie(response);
  response.cookie(MCQ_STUDENT_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: MCQ_STUDENT_TTL_MS,
  });
}

function clearStudentCookie(response: Response): void {
  response.clearCookie(MCQ_STUDENT_COOKIE, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
  });
}

function getStudentCookieToken(request: Request): string | undefined {
  return request.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${MCQ_STUDENT_COOKIE}=`))
    ?.slice(MCQ_STUDENT_COOKIE.length + 1);
}

function slugifyHandle(raw: string): string {
  const base = raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return base.length >= 3 ? base : `educator-${randomBytes(3).toString('hex')}`;
}

async function sendMcqCastEmail(payload: {
  to: string[];
  subject: string;
  text: string;
  html: string;
}): Promise<{ sent: boolean; reason?: string }> {
  const recipients = Array.from(new Set(payload.to.map((e) => e.trim().toLowerCase()).filter((e) => /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(e))));
  if (recipients.length === 0) return { sent: false, reason: 'no_recipients' };
  const from = (process.env.RESEND_FROM_EMAIL ?? process.env.RESEND_FROM ?? '').trim();
  if (!from) return { sent: false, reason: 'missing_from_email' };
  let apiKey = (process.env.RESEND_API_KEY ?? '').trim();
  const keyFile = (process.env.RESEND_API_KEY_FILE ?? '').trim();
  if (!apiKey && keyFile) {
    try {
      apiKey = (await fs.readFile(keyFile, 'utf8')).trim();
    } catch (err) {
      console.error('[mcqcast:mail] failed reading RESEND_API_KEY_FILE:', err instanceof Error ? err.message : String(err));
      return { sent: false, reason: 'missing_api_key_file' };
    }
  }
  if (!apiKey) return { sent: false, reason: 'missing_api_key' };

  const egressSetting = (process.env.RESEND_EGRESS_ADDRESS ?? '').trim();
  const egress = egressSetting ? parseEgressAddress(egressSetting) : null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const headers = {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    };
    const body = JSON.stringify({
      from,
      to: recipients,
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
    });
    let status = 0;
    let responseText = '';
    if (egress) {
      const result = await postThroughEgressWithResponse(egress, RESEND_EMAILS_URL, headers, body, controller.signal);
      status = result.status;
      responseText = result.body;
    } else {
      const res = await fetch(RESEND_EMAILS_URL, { method: 'POST', headers, body, signal: controller.signal });
      status = res.status;
      responseText = await res.text().catch(() => '');
    }
    if (status >= 200 && status <= 299) return { sent: true };
    console.error('[mcqcast:mail] Resend HTTP error:', status, responseText.slice(0, 300));
    return { sent: false, reason: `http_${status}` };
  } catch (err) {
    console.error('[mcqcast:mail] delivery exception:', err instanceof Error ? err.message : String(err));
    return { sent: false, reason: 'delivery_error' };
  } finally {
    clearTimeout(timer);
  }
}

type Row = Record<string, unknown>;
export interface McqTxClient {
  query(text: string, values?: unknown[]): Promise<{ rows: Row[]; rowCount?: number | null }>;
  release?: () => void;
}

export interface McqQueryClient {
  query(text: string, values?: unknown[]): Promise<{ rows: Row[]; rowCount?: number | null }>;
  connect?: () => Promise<McqTxClient>;
}

async function withMcqTx<T>(database: McqQueryClient, fn: (tx: McqTxClient) => Promise<T>): Promise<T> {
  if (typeof database.connect !== 'function') {
    return fn(database);
  }
  const client = await database.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release?.();
  }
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

// HttpError is imported from ./pdfMart.js so instanceof HttpError matches across both routers.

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
        const pgErr = error as { constraint?: string; detail?: string };
        const info = `${pgErr.constraint ?? ''} ${pgErr.detail ?? ''}`.toLowerCase();
        if (info.includes('email')) {
          response.status(409).json({ error: 'An account with this email already exists. Please sign in instead.', code: 'EMAIL_EXISTS' });
        } else if (info.includes('aadhaar')) {
          response.status(409).json({ error: 'An educator account is already registered with this Aadhaar number.', code: 'AADHAAR_EXISTS' });
        } else {
          response.status(409).json({ error: 'This channel handle is already taken. Choose another.', code: 'HANDLE_TAKEN' });
        }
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
    durationMinutes: Number(row.duration_minutes ?? 0),
    marksPerQuestion: Number(row.marks_per_question ?? 1),
    negativeMarks: Number(row.negative_marks ?? 0),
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
    logoUrl: String(row.logo_url ?? ''),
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

const MAX_CLOUD_VIDEO_BYTES = 180 * 1024 * 1024;
const MAX_PDF_UPLOAD_BYTES = 150 * 1024 * 1024;
const execFileAsync = promisify(execFile);

function recordingsDir(): string {
  const baseDir = (process.env.INSTITUTION_DOCUMENTS_DIR || '/var/lib/eltnoy/documents').trim();
  return path.join(baseDir, 'mcqcast-videos');
}

function pdfMartDir(): string {
  const baseDir = (process.env.INSTITUTION_DOCUMENTS_DIR || '/var/lib/eltnoy/documents').trim();
  return path.join(baseDir, 'mcqcast-pdfs');
}

const SERVER_PASSAGE_TAG_RE = /^\[\[PASSAGE:([^|\]]+)\|[^\]]*\]\]/;

function shuffleQuestionsPreservingPassages<T extends { questionText: string }>(group: T[]): T[] {
  if (group.length <= 1) return group;
  const units: T[][] = [];
  const passageUnitById = new Map<string, T[]>();
  for (const item of group) {
    const match = String(item.questionText || '').match(SERVER_PASSAGE_TAG_RE);
    if (match?.[1]) {
      const pid = match[1].trim();
      let bucket = passageUnitById.get(pid);
      if (!bucket) {
        bucket = [];
        passageUnitById.set(pid, bucket);
        units.push(bucket);
      }
      bucket.push(item);
    } else {
      units.push([item]);
    }
  }
  for (let i = units.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [units[i], units[j]] = [units[j], units[i]];
  }
  return units.flat();
}

type PdfMartMeta = {
  isPrintable: boolean;
  authorName: string;
  coverImageUrl: string;
  batchName: string;
};

const DEFAULT_PDF_META: PdfMartMeta = {
  isPrintable: false,
  authorName: '',
  coverImageUrl: '',
  batchName: '',
};

function parsePdfMetaRow(rawDesc: unknown): PdfMartMeta {
  try {
    const parsed = JSON.parse(String(rawDesc ?? '{}')) as Record<string, unknown>;
    return {
      isPrintable: Boolean(parsed?.isPrintable),
      authorName: typeof parsed?.authorName === 'string' ? parsed.authorName.trim().slice(0, 120) : '',
      coverImageUrl: typeof parsed?.coverImageUrl === 'string' ? parsed.coverImageUrl.trim().slice(0, 450_000) : '',
      batchName: typeof parsed?.batchName === 'string' ? parsed.batchName.trim().slice(0, 80) : '',
    };
  } catch {
    return { ...DEFAULT_PDF_META };
  }
}

function mapPdfMartRow(r: Row, metaOrPrintable: Partial<PdfMartMeta> | boolean = false) {
  const meta: PdfMartMeta = typeof metaOrPrintable === 'boolean'
    ? { ...DEFAULT_PDF_META, isPrintable: metaOrPrintable }
    : {
        isPrintable: Boolean(metaOrPrintable.isPrintable),
        authorName: String(metaOrPrintable.authorName ?? ''),
        coverImageUrl: String(metaOrPrintable.coverImageUrl ?? ''),
        batchName: String(metaOrPrintable.batchName ?? ''),
      };
  const resolvedAllowPrint = typeof r.allow_print === 'boolean' ? Boolean(r.allow_print) || meta.isPrintable : meta.isPrintable;
  const resolvedAuthor = String(r.author_name || meta.authorName || '');
  const resolvedCover = String(r.cover_image_url || meta.coverImageUrl || '');
  return {
    id: String(r.id),
    teacherId: String(r.teacher_id),
    title: String(r.title),
    subject: String(r.subject ?? 'General'),
    description: String(r.description ?? ''),
    fileUrl: String(r.file_url),
    defaultPricePaise: Number(r.default_price_paise ?? 0),
    platformCommissionPercent: Number(r.platform_commission_percent ?? DEFAULT_COMMISSION_PERCENT),
    storageKey: r.storage_key ? String(r.storage_key) : null,
    originalSizeBytes: Number(r.original_size_bytes ?? 0),
    compressedSizeBytes: Number(r.compressed_size_bytes ?? 0),
    compressionRatioPercent: Number(r.compression_ratio_percent ?? 0),
    isActive: Boolean(r.is_active),
    isPrintable: resolvedAllowPrint,
    allowPrint: resolvedAllowPrint,
    allowDownload: Boolean(r.allow_download),
    authorName: resolvedAuthor,
    coverImageUrl: resolvedCover,
    batchName: meta.batchName,
    examCategory: String(r.exam_category ?? ''),
    language: String(r.language ?? 'English'),
    tags: Array.isArray(r.tags_json) ? r.tags_json.map(String) : [],
    collectionId: r.collection_id ? String(r.collection_id) : null,
    pageCount: Number(r.page_count ?? 0),
    previewPageLimit: Number(r.preview_page_limit ?? 3),
    visibility: String(r.visibility ?? 'public'),
    studentAccess: String(r.student_access ?? 'all'),
    viewCount: Number(r.view_count ?? 0),
    readerCount: Number(r.reader_count ?? 0),
    createdAt: iso(r.created_at) ?? '',
    updatedAt: iso(r.updated_at) ?? '',
  };
}

async function compressPdfWithGhostscript(
  inputPath: string,
  outputPath: string,
  originalBytes: number,
): Promise<{ finalBytes: number; savedPercent: number; engine: string }> {
  // Adaptive quality so 5MB, 10MB, 50MB, 60MB, 100MB+ PDFs shrink dramatically while staying readable.
  const isHuge = originalBytes > 40 * 1024 * 1024;
  const isLarge = originalBytes > 10 * 1024 * 1024;
  const pdfSetting = isHuge ? '/ebook' : '/printer';
  const colorDpi = isHuge ? '180' : isLarge ? '200' : '240';
  const monoDpi = isHuge ? '240' : isLarge ? '280' : '300';

  const gsArgs = [
    '-sDEVICE=pdfwrite',
    '-dCompatibilityLevel=1.4',
    `-dPDFSETTINGS=${pdfSetting}`,
    '-dNOPAUSE',
    '-dQUIET',
    '-dBATCH',
    '-dDetectDuplicateImages=true',
    '-dCompressFonts=true',
    '-dSubsetFonts=true',
    '-dDownsampleColorImages=true',
    `-dColorImageResolution=${colorDpi}`,
    '-dColorImageDownsampleType=/Bicubic',
    '-dDownsampleGrayImages=true',
    `-dGrayImageResolution=${colorDpi}`,
    '-dGrayImageDownsampleType=/Bicubic',
    '-dDownsampleMonoImages=true',
    `-dMonoImageResolution=${monoDpi}`,
    '-dAutoRotatePages=/None',
    `-sOutputFile=${outputPath}`,
    inputPath,
  ];

  try {
    await execFileAsync('gs', gsArgs, { timeout: 180_000, maxBuffer: 4 * 1024 * 1024 });
    const outStat = await fs.stat(outputPath);
    if (outStat.size > 0 && outStat.size < originalBytes) {
      const savedPercent = Math.max(0, Math.min(99, Math.round(((originalBytes - outStat.size) / originalBytes) * 100)));
      return { finalBytes: outStat.size, savedPercent, engine: `ghostscript-${pdfSetting.slice(1)}-${colorDpi}dpi` };
    }
    // If already maximally compressed, keep the smaller original file.
    await fs.unlink(outputPath).catch(() => undefined);
    await fs.rename(inputPath, outputPath);
    return { finalBytes: originalBytes, savedPercent: 0, engine: 'already-optimized' };
  } catch {
    // Graceful fallback if Ghostscript is unavailable in local dev.
    await fs.unlink(outputPath).catch(() => undefined);
    await fs.rename(inputPath, outputPath);
    return { finalBytes: originalBytes, savedPercent: 0, engine: 'passthrough' };
  }
}

async function getPdfPageCount(pdfPath: string): Promise<number> {
  try {
    const escaped = pdfPath.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
    const { stdout } = await execFileAsync(
      'gs',
      ['-q', '-dNODISPLAY', '-dNOSAFER', '-c', `(${escaped}) (r) file runpdfbegin pdfpagecount = quit`],
      { timeout: 20_000, maxBuffer: 512 * 1024 },
    );
    const n = parseInt(String(stdout ?? '').trim(), 10);
    if (Number.isFinite(n) && n >= 1 && n <= 2000) return n;
  } catch {
    // Fallback to raw PDF buffer inspection if Ghostscript is unavailable.
  }
  try {
    const buf = await fs.readFile(pdfPath);
    const text = buf.toString('latin1');
    const matches = text.match(/\/Type\s*\/Page[^s]/g);
    if (matches && matches.length > 0) return Math.min(2000, matches.length);
  } catch {
    // ignore
  }
  return 1;
}

async function renderPdfPageJpeg(pdfPath: string, pdfId: string, pageNum: number): Promise<string> {
  const pageDir = path.join(pdfMartDir(), 'pages', path.basename(pdfId));
  const outPath = path.join(pageDir, `p-${pageNum}-r240.jpg`);
  try {
    const st = await fs.stat(outPath);
    if (st.size > 0) return outPath;
  } catch {
    // cache miss
  }
  await fs.mkdir(pageDir, { recursive: true });
  const tmpPath = path.join(pageDir, `.tmp-p-${pageNum}-${randomUUID().slice(0, 6)}.jpg`);
  try {
    await execFileAsync(
      'gs',
      [
        '-dSAFER',
        '-dBATCH',
        '-dNOPAUSE',
        '-dQUIET',
        '-sDEVICE=jpeg',
        '-dJPEGQ=92',
        '-r240',
        '-dTextAlphaBits=4',
        '-dGraphicsAlphaBits=4',
        `-dFirstPage=${pageNum}`,
        `-dLastPage=${pageNum}`,
        `-sOutputFile=${tmpPath}`,
        pdfPath,
      ],
      { timeout: 30_000, maxBuffer: 2 * 1024 * 1024 },
    );
    const st = await fs.stat(tmpPath);
    if (st.size <= 0) throw new Error('Empty rendered page');
    await fs.rename(tmpPath, outPath);
    return outPath;
  } catch (err) {
    await fs.unlink(tmpPath).catch(() => undefined);
    throw err;
  }
}

function mapStorageOrderRow(row: Row) {
  return {
    id: String(row.id),
    packCode: String(row.pack_code),
    gb: Number(row.gb ?? 0),
    bytes: Number(row.bytes ?? 0),
    amountPaise: Number(row.amount_paise ?? 0),
    utrNumber: row.utr_number ? String(row.utr_number) : null,
    status: String(row.status) as 'pending_verification' | 'approved' | 'rejected',
    createdAt: iso(row.created_at) ?? '',
  };
}

function mapRecordingRow(row: Row) {
  const id = String(row.id);
  return {
    id,
    teacherId: String(row.teacher_id),
    teacherName: String(row.teacher_name ?? 'Educator'),
    sessionId: row.session_id ? String(row.session_id) : null,
    title: String(row.title),
    subject: String(row.subject ?? 'General'),
    mimeType: String(row.mime_type ?? 'video/webm'),
    sizeBytes: Number(row.size_bytes ?? 0),
    originalSizeBytes: Number(row.original_size_bytes ?? 0),
    durationSeconds: Number(row.duration_seconds ?? 0),
    compressionPreset: String(row.compression_preset ?? 'auto-vp9-450k'),
    isPublic: Boolean(row.is_public ?? true),
    status: (String(row.status) === 'archived' ? 'archived' : 'active') as 'active' | 'archived',
    streamUrl: `/api/public/mcq-studio/recordings/${encodeURIComponent(id)}/stream`,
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
  durationMinutes: z.coerce.number().int().min(0).max(300).optional().default(0),
  marksPerQuestion: z.coerce.number().min(0.25).max(100).optional().default(1),
  negativeMarks: z.coerce.number().min(0).max(100).optional().default(0),
  failedStart: z.boolean().optional().default(false),
}).strict();

const testSeriesSettingsSchema = z.object({
  title: z.string().trim().min(3).max(200).optional(),
  priceInr: z.coerce.number().min(0).max(100_000).optional(),
  durationMinutes: z.coerce.number().int().min(0).max(300).optional(),
  marksPerQuestion: z.coerce.number().min(0.25).max(100).optional(),
  negativeMarks: z.coerce.number().min(0).max(100).optional(),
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
  timeTakenSeconds: z.coerce.number().int().min(0).max(86400).optional().default(0),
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
  logoUrl: z.string().trim().max(400_000).optional(),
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

const storageOrderSchema = z.object({
  packCode: z.enum(['STORAGE_10GB_199', 'STORAGE_50GB_499', 'STORAGE_200GB_1499']),
  utrNumber: z.string().trim().min(6).max(40),
}).strict();

const recordingPatchSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  subject: z.string().trim().min(2).max(80).optional(),
  isPublic: z.boolean().optional(),
  status: z.enum(['active', 'archived']).optional(),
}).strict();

const adminDecisionSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
}).strict();

const adminPayoutDecisionSchema = z.object({
  decision: z.enum(['approved', 'paid', 'rejected']),
  adminNote: z.string().trim().max(300).optional().default(''),
}).strict();

const teacherOtpSendSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(180),
  fullName: z.string().trim().max(120).optional().default(''),
}).strict();

const teacherOtpVerifySchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(180),
  otp: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit OTP sent to your email'),
}).strict();

const safeLogoUrlSchema = z
  .string()
  .trim()
  .max(450_000, 'Institute logo image is too large (max ~300KB)')
  .refine(
    (val) =>
      val === '' ||
      val.startsWith('https://') ||
      val.startsWith('http://') ||
      val.startsWith('/') ||
      /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+$/.test(val),
    'Upload a valid PNG, JPG, or WebP logo image',
  );

const teacherRegisterSchema = z.object({
  firstName: z.string().trim().min(1, 'Enter your first name').max(60),
  lastName: z.string().trim().min(1, 'Enter your last name').max(60),
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(180),
  emailVerificationToken: z.string().trim().min(16, 'Please verify your email with the 6-digit OTP first').max(128),
  phone: z.string().trim().min(7, 'Enter a valid mobile number').max(24),
  address: z.string().trim().min(3, 'Enter your coaching or institute address').max(300),
  channelName: z.string().trim().min(2, 'Enter your coaching or institute name').max(120),
  logoUrl: safeLogoUrlSchema.optional().default(''),
  subject: z.string().trim().min(2).max(80).optional().default('General'),
  bio: z.string().trim().max(800).optional().default(''),
  password: z.string().min(6, 'Password must be at least 6 characters').max(72),
}).strict();

const teacherLoginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(180),
  password: z.string().min(1, 'Password is required').max(72),
}).strict();

const teacherResubmitSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().min(7).max(24),
  channelName: z.string().trim().min(2).max(120),
  subject: z.string().trim().min(2).max(80).optional().default('General'),
  bio: z.string().trim().max(800).optional().default(''),
}).strict();

const adminTeacherDecisionSchema = z.object({
  decision: z.enum(['approved', 'rejected']),
  adminNote: z.string().trim().max(300).optional().default(''),
}).strict();

const studentOtpSendSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(180),
  fullName: z.string().trim().max(120).optional().default(''),
}).strict();

function normalizeStudentPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = String(raw).replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    const ten = digits.slice(2);
    return /^[6-9]\d{9}$/.test(ten) ? ten : null;
  }
  return /^[6-9]\d{9}$/.test(digits) ? digits : null;
}

const studentOtpVerifySchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(180),
  otp: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit OTP sent to your email'),
  fullName: z.string().trim().max(120).optional().default(''),
  phone: z.string().trim().max(20).optional(),
}).strict();

const studentSetPasswordSchema = z.object({
  password: z.string().min(6, 'Password must be at least 6 characters').max(72),
}).strict();

const studentRegisterSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address').max(180),
  phone: z.string().trim().max(20).optional(),
  fullName: z.string().trim().min(2, 'Enter your name').max(120).optional().default('Student'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(72),
  selectedChannelHandle: z.string().trim().max(80).optional(),
}).strict();

const studentLoginSchema = z.object({
  email: z.string().trim().toLowerCase().max(180).optional(),
  identifier: z.string().trim().max(180).optional(),
  password: z.string().min(1, 'Password is required').max(72),
}).strict();

const studentProfilePatchSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your name').max(120).optional(),
  phone: z.string().trim().max(20).nullable().optional(),
  selectedChannelHandle: z.string().trim().max(80).nullable().optional(),
}).strict();

const studentPassOrderSchema = z.object({
  utrNumber: z.string().trim().min(6, 'Enter a valid UTR / transaction ID').max(40),
}).strict();

function mapStudentRow(row: Row): McqStudentAccount {
  const passExpiresAt = iso(row.pass_expires_at);
  const hasActivePass = Boolean(passExpiresAt && new Date(passExpiresAt).getTime() > Date.now());
  return {
    id: String(row.id),
    email: String(row.email),
    phone: row.phone ? String(row.phone) : null,
    phoneVerified: Boolean(row.phone_verified),
    selectedChannelHandle: row.selected_channel_handle ? String(row.selected_channel_handle) : null,
    fullName: String(row.full_name ?? 'Student'),
    emailVerified: Boolean(row.email_verified),
    hasPassword: Boolean(row.password_hash && String(row.password_hash).trim().length > 0),
    freeTestsRemaining: Number(row.free_tests_remaining ?? 0),
    passExpiresAt,
    hasActivePass,
    createdAt: iso(row.created_at) ?? '',
  };
}

function mapStudentPassOrderRow(row: Row) {
  return {
    id: String(row.id),
    studentId: String(row.student_id),
    amountPaise: Number(row.amount_paise ?? MCQ_STUDENT_MONTHLY_PASS_PAISE),
    days: Number(row.days ?? MCQ_STUDENT_PASS_DAYS),
    utrNumber: row.utr_number ? String(row.utr_number) : null,
    status: String(row.status) as 'pending_verification' | 'approved' | 'rejected',
    createdAt: iso(row.created_at) ?? '',
  };
}

function mapTeacherRow(row: Row): McqTeacherAccount {
  const fullName = String(row.full_name ?? '').trim();
  const parts = fullName.split(/\s+/).filter(Boolean);
  return {
    id: String(row.id),
    email: String(row.email),
    firstName: String(row.first_name ?? '').trim() || parts[0] || '',
    lastName: String(row.last_name ?? '').trim() || parts.slice(1).join(' ') || '',
    fullName,
    phone: String(row.phone ?? ''),
    address: String(row.address ?? ''),
    channelName: String(row.channel_name),
    logoUrl: String(row.logo_url ?? ''),
    subject: String(row.subject ?? 'General'),
    bio: String(row.bio ?? ''),
    emailVerified: Boolean(row.email_verified),
    emailVerifiedAt: iso(row.email_verified_at),
    aadhaarLast4: String(row.aadhaar_last4 ?? ''),
    aadhaarName: String(row.aadhaar_name ?? ''),
    status: String(row.status) as 'pending_approval' | 'approved' | 'rejected',
    adminNote: String(row.admin_note ?? ''),
    approvedAt: iso(row.approved_at),
    createdAt: iso(row.created_at) ?? '',
  };
}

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
      wallet2TestPaise: Number(w.wallet2_test_paise ?? 0),
      paidOutPaise: Number(w.paid_out_paise ?? 0),
      storageQuotaBytes: Number(w.storage_quota_bytes ?? 0),
      storageUsedBytes: Number(w.storage_used_bytes ?? 0),
      storageReservedBytes: Number(w.storage_reserved_bytes ?? 0),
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
      storagePacks: MCQ_STORAGE_PACKS,
      platformCommissionPercent: DEFAULT_COMMISSION_PERCENT,
      minPayoutInr: MCQ_MIN_PAYOUT_INR,
    });
  }));

  router.get('/public/mcq-studio/sessions', publicLimiter, asyncRoute(async (_request, response) => {
    const [sessionsRes, tsRes, bankTsRes] = await Promise.all([
      database.query(
        `${SESSION_SELECT_SQL}
         WHERE s.status IN ('live', 'ended', 'draft')
         ORDER BY CASE WHEN s.status = 'live' THEN 0 WHEN s.status = 'draft' THEN 1 ELSE 2 END, s.updated_at DESC
         LIMIT 60`,
      ),
      database.query(
        `SELECT * FROM mcq_studio_test_series WHERE is_published = true ORDER BY created_at DESC LIMIT 60`,
      ),
      database.query(
        `SELECT f.*, COALESCE(ch.channel_name, t.full_name, 'Educator') AS teacher_name,
                COALESCE(cnt.q_count, 0)::int AS question_count
           FROM mcq_studio_question_folders f
           LEFT JOIN mcq_studio_channels ch ON ch.user_id = f.teacher_id
           LEFT JOIN mcq_studio_teachers t ON t.id = f.teacher_id
           LEFT JOIN (
             SELECT folder_id, COUNT(*)::int AS q_count
               FROM mcq_studio_bank_questions
              GROUP BY folder_id
           ) cnt ON cnt.folder_id = f.id
          WHERE f.is_published = true
            AND f.visibility = 'public'
            AND COALESCE(f.distribution_mode, 'b2c') <> 'b2b'
            AND COALESCE(cnt.q_count, 0) > 0
          ORDER BY f.updated_at DESC, f.created_at DESC
          LIMIT 60`,
      ),
    ]);
    const mappedBankSeries = bankTsRes.rows.map((r) => ({
      id: String(r.id),
      sessionId: String(r.id),
      teacherName: String(r.teacher_name ?? 'Educator'),
      title: String(r.name),
      subject: String(r.subject ?? 'General'),
      description: String(r.description ?? ''),
      questionCount: Number(r.question_count ?? 0),
      pricePaise: r.is_free === false ? Number(r.price_paise ?? 0) : 0,
      durationMinutes: Number(r.duration_minutes ?? 30),
      marksPerQuestion: 1,
      negativeMarks: 0,
      platformCommissionPercent: 10,
      createdAt: iso(r.created_at) ?? '',
    }));
    response.set('Cache-Control', 'no-store').json({
      sessions: sessionsRes.rows.map(mapSessionRow),
      testSeries: [...mappedBankSeries, ...tsRes.rows.map(mapTestSeriesRow)],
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
    // Deduplicate channels by userId and normalized channelName (keeps live / most recently updated)
    const seenUsers = new Set<string>();
    const seenNames = new Set<string>();
    const uniqueChannels = rows.map(mapChannelRow).filter((ch) => {
      const uidKey = ch.userId.trim().toLowerCase();
      const nameKey = ch.channelName.trim().toLowerCase().replace(/\s+/g, ' ');
      if (seenUsers.has(uidKey)) return false;
      if (nameKey && seenNames.has(nameKey)) return false;
      seenUsers.add(uidKey);
      if (nameKey) seenNames.add(nameKey);
      return true;
    });
    response.set('Cache-Control', 'no-store').json({
      channels: uniqueChannels,
    });
  }));

  router.get('/public/mcq-studio/channels/:handle', publicLimiter, asyncRoute(async (request, response) => {
    const handle = String(request.params.handle ?? '').trim().toLowerCase();
    if (!HANDLE_RE.test(handle)) throw new HttpError(404, 'Channel not found.', 'NOT_FOUND');
    const { rows } = await database.query(`${CHANNEL_SELECT_SQL} WHERE c.handle = $1 AND c.is_public = true LIMIT 1`, [handle]);
    if (!rows[0]) throw new HttpError(404, 'Channel not found.', 'NOT_FOUND');
    const channel = mapChannelRow(rows[0]);
    const [sessionsRes, tsRes, notesRes, recordingsRes, mcqMartRes, pdfMartRes, brandingRes] = await Promise.all([
      database.query(
        `${SESSION_SELECT_SQL} WHERE s.teacher_id = $1 ORDER BY CASE WHEN s.status = 'live' THEN 0 ELSE 1 END, s.updated_at DESC LIMIT 30`,
        [channel.userId],
      ),
      database.query(
        `SELECT * FROM mcq_studio_test_series WHERE teacher_id = $1 AND is_published = true ORDER BY created_at DESC LIMIT 50`,
        [channel.userId],
      ),
      database.query(
        `SELECT * FROM mcq_studio_notes WHERE teacher_id = $1 ORDER BY created_at DESC LIMIT 30`,
        [channel.userId],
      ),
      database.query(
        `SELECT * FROM mcq_studio_recordings WHERE teacher_id = $1 AND is_public = true AND status = 'active' ORDER BY created_at DESC LIMIT 30`,
        [channel.userId],
      ),
      database.query(
        `SELECT f.*, COALESCE(cnt.q_count, 0)::int AS question_count
           FROM mcq_studio_question_folders f
           LEFT JOIN (
             SELECT folder_id, COUNT(*)::int AS q_count
               FROM mcq_studio_bank_questions
              GROUP BY folder_id
           ) cnt ON cnt.folder_id = f.id
          WHERE f.teacher_id = $1
            AND f.is_published = true
            AND f.visibility = 'public'
            AND COALESCE(f.distribution_mode, 'b2c') <> 'b2b'
            AND COALESCE(cnt.q_count, 0) > 0
          ORDER BY f.updated_at DESC, f.created_at DESC
          LIMIT 80`,
        [channel.userId],
      ),
      database.query(
        `SELECT * FROM mcq_studio_pdf_mart WHERE teacher_id = $1 AND is_active = true ORDER BY updated_at DESC, created_at DESC LIMIT 60`,
        [channel.userId],
      ),
      database.query(
        `SELECT icon_key, name, logo_url, description
           FROM mcq_studio_mart_folders
          WHERE teacher_id = $1 AND icon_key IN ('__academy_banner__', '__academy_logo__', '__pdf_meta__')`,
        [channel.userId],
      ),
    ]);
    const pubBannerRow = brandingRes.rows.find((r) => String(r.icon_key) === '__academy_banner__');
    const pubLogoRow = brandingRes.rows.find((r) => String(r.icon_key) === '__academy_logo__');
    const pubPdfMetaMap = new Map<string, PdfMartMeta>();
    for (const r of brandingRes.rows) {
      if (String(r.icon_key) === '__pdf_meta__') {
        pubPdfMetaMap.set(String(r.name), parsePdfMetaRow(r.description));
      }
    }
    const enrichedChannel = {
      ...channel,
      logoUrl: channel.logoUrl || String(pubLogoRow?.logo_url || pubLogoRow?.description || ''),
      bannerUrl: String(pubBannerRow?.logo_url || pubBannerRow?.description || ''),
    };
    response.set('Cache-Control', 'no-store').json({
      channel: enrichedChannel,
      sessions: sessionsRes.rows.map(mapSessionRow),
      testSeries: tsRes.rows.map(mapTestSeriesRow),
      notes: notesRes.rows.map(mapNoteRow),
      recordings: recordingsRes.rows.map(mapRecordingRow),
      mcqMartBanks: mcqMartRes.rows.map((r) => ({
        id: String(r.id),
        teacherId: String(r.teacher_id),
        name: String(r.name),
        subject: String(r.subject ?? 'General'),
        chapterName: String(r.chapter_name ?? ''),
        examLevel: String(r.exam_level ?? 'Competitive Exam'),
        language: String(r.language ?? 'English'),
        visibility: 'public' as const,
        isFree: r.is_free !== false,
        pricePaise: Number(r.price_paise ?? 0),
        category: r.category === 'mock_test' || r.category === 'pyq' ? r.category : 'bank',
        shareSlug: String(r.share_slug ?? ''),
        shuffleQuestions: r.shuffle_questions !== false,
        shuffleOptions: r.shuffle_options !== false,
        isPublished: true,
        allowPyqPurchase: Boolean(r.allow_pyq_purchase),
        distributionMode: String(r.distribution_mode ?? (r.is_free !== false ? 'free' : 'b2c')),
        b2bSharePercent: Number(r.b2b_share_percent ?? 40),
        description: String(r.description ?? ''),
        questionCount: Number(r.question_count ?? 0),
        academyName: channel.channelName,
        academyLogoUrl: channel.logoUrl || '',
        teacherName: channel.channelName,
        channelHandle: channel.handle,
        createdAt: iso(r.created_at) ?? '',
        updatedAt: iso(r.updated_at) ?? '',
      })),
      pdfMartItems: pdfMartRes.rows.map((r) => mapPdfMartRow(r, pubPdfMetaMap.get(String(r.id)) ?? DEFAULT_PDF_META)),
      martFolders: await (async () => {
        const allFolders = await loadTeacherMartFolders(channel.userId);
        const byId = new Map(allFolders.map((f) => [f.id, f]));
        const isUnderPublishedRoot = (f: (typeof allFolders)[number]): boolean => {
          let cur: (typeof allFolders)[number] | undefined = f;
          const seen = new Set<string>();
          while (cur && !seen.has(cur.id)) {
            seen.add(cur.id);
            if (!cur.parentFolderId) return Boolean(cur.isPublished);
            cur = byId.get(cur.parentFolderId);
          }
          return false;
        };
        return allFolders.filter(isUnderPublishedRoot);
      })(),
    });
  }));

  // Public / Private-Link MCQ Mart Test Launcher (enforces scheduled launch_at lock!)
  router.get('/public/mcq-studio/mcq-mart/:id/questions', publicLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '').trim();
    if (!id || id.length > 100) throw new HttpError(404, 'Test not found.', 'NOT_FOUND');
    const { rows: folderRows } = await database.query(
      `SELECT f.*,
              COALESCE(ch.channel_name, t.full_name, 'Educator') AS teacher_name,
              t.full_name AS teacher_full_name,
              ch.handle AS channel_handle,
              ch.channel_name AS channel_display_name,
              ch.logo_url AS channel_logo_url,
              ch.tagline AS channel_tagline,
              ch.accent_color AS channel_accent_color,
              t.logo_url AS teacher_logo_url
         FROM mcq_studio_question_folders f
         LEFT JOIN mcq_studio_channels ch ON ch.user_id = f.teacher_id
         LEFT JOIN mcq_studio_teachers t ON t.id = f.teacher_id
        WHERE (LOWER(f.id) = LOWER($1) OR LOWER(f.id) = LOWER(regexp_replace($1, '^t-', '', 'i')) OR LOWER(f.share_slug) = LOWER($1) OR LOWER(f.share_slug) = LOWER(regexp_replace($1, '^t-', '', 'i')))
          AND (
            f.is_published = true
            OR f.visibility = 'private'
            OR f.distribution_mode = 'private'
            OR EXISTS (
              SELECT 1 FROM mcq_studio_mart_folder_tests l WHERE l.test_folder_id = f.id
            )
          )
        LIMIT 1`,
      [id],
    );
    const folder = folderRows[0];
    if (!folder) throw new HttpError(404, 'Test not found.', 'NOT_FOUND');
    let privateLinkMeta: { validityMode: 'period' | 'days' | 'month' | 'lifetime'; validityDays: number | null; expiresAt: string | null; serialNumber: number | null } | null = null;
    const { rows: plMetaRows } = await database.query(
      `SELECT description FROM mcq_studio_mart_folders WHERE id = $1 AND icon_key = '__private_link_meta__' LIMIT 1`,
      [`plink-${String(folder.id)}`],
    );
    if (plMetaRows[0]?.description) {
      try {
        const parsed = JSON.parse(String(plMetaRows[0].description));
        const mode: 'period' | 'days' | 'month' | 'lifetime' =
          parsed?.validityMode === 'period' || parsed?.validityMode === 'days' || parsed?.validityMode === 'month'
            ? parsed.validityMode
            : 'lifetime';
        const vDays = Number.isFinite(Number(parsed?.validityDays)) && Number(parsed?.validityDays) > 0 ? Math.round(Number(parsed.validityDays)) : (mode === 'month' ? 30 : null);
        const exp = typeof parsed?.expiresAt === 'string' && parsed.expiresAt ? parsed.expiresAt : null;
        const ser = Number.isFinite(Number(parsed?.serialNumber)) ? Number(parsed.serialNumber) : null;
        privateLinkMeta = { validityMode: mode, validityDays: vDays, expiresAt: exp, serialNumber: ser };
        if (mode !== 'lifetime' && exp) {
          const expMs = Date.parse(exp);
          if (Number.isFinite(expMs) && Date.now() > expMs) {
            throw new HttpError(
              410,
              'This private test link has expired. Please contact your academy for a new link.',
              'LINK_EXPIRED',
            );
          }
        }
      } catch (err) {
        if (err instanceof HttpError) throw err;
      }
    }
    if (folder.launch_at) {
      const launchMs = new Date(String(folder.launch_at)).getTime();
      if (Number.isFinite(launchMs) && launchMs > Date.now()) {
        const formatted = new Date(launchMs).toLocaleString('en-IN', {
          dateStyle: 'medium',
          timeStyle: 'short',
          timeZone: 'Asia/Kolkata',
        });
        throw new HttpError(
          403,
          `This test is scheduled to launch on ${formatted} IST. You cannot start before the scheduled launch time.`,
          'TEST_NOT_LAUNCHED_YET',
        );
      }
    }
    const { rows: qRows } = await database.query(
      `SELECT * FROM mcq_studio_bank_questions WHERE folder_id = $1 ORDER BY created_at ASC LIMIT 500`,
      [String(folder.id)],
    );
    // Never expose correctIndex or explanation before exam submission
    let questions = qRows.map((q, idx) => {
      const options = Array.isArray(q.options_json) ? q.options_json.map((o: unknown) => String(o)) : [];
      const optionImages = Array.isArray(q.option_images_json) ? q.option_images_json.map((o: unknown) => String(o)) : [];
      return {
        id: String(q.id),
        orderIndex: idx,
        questionText: String(q.question_text),
        questionImageUrl: String(q.question_image_url ?? ''),
        options,
        optionImages,
        points: Number(q.points ?? 1),
        negativeMarks: Number(q.negative_marks ?? 0),
        sectionName: String(q.section_name ?? 'Section A'),
      };
    });
    if (folder.shuffle_questions !== false && questions.length > 1) {
      // Group by sectionName so multi-section exams shuffle within each section without mixing subjects
      const sectionGroups = new Map<string, typeof questions>();
      for (const q of questions) {
        const sec = q.sectionName || 'Section A';
        const list = sectionGroups.get(sec) ?? [];
        list.push(q);
        sectionGroups.set(sec, list);
      }
      const shuffledGrouped: typeof questions = [];
      for (const group of sectionGroups.values()) {
        shuffledGrouped.push(...shuffleQuestionsPreservingPassages(group));
      }
      questions = shuffledGrouped.map((q, idx) => ({ ...q, orderIndex: idx }));
    }
    const firstPoints = questions[0]?.points ?? 1;
    const firstNegative = questions[0]?.negativeMarks ?? 0;
    const { rows: brandRows } = await database.query(
      `SELECT icon_key, logo_url, description
         FROM mcq_studio_mart_folders
        WHERE teacher_id = $1 AND icon_key IN ('__academy_banner__', '__academy_logo__')`,
      [String(folder.teacher_id)],
    );
    const bannerRow = brandRows.find((r) => String(r.icon_key) === '__academy_banner__');
    const logoFallbackRow = brandRows.find((r) => String(r.icon_key) === '__academy_logo__');
    const academyBranding = {
      academyName: String(folder.channel_display_name || folder.teacher_name || 'Academy'),
      academyHandle: String(folder.channel_handle || ''),
      directorName: String(folder.teacher_full_name || folder.teacher_name || 'Director'),
      logoUrl: String(folder.channel_logo_url || folder.teacher_logo_url || logoFallbackRow?.logo_url || logoFallbackRow?.description || ''),
      bannerUrl: String(bannerRow?.logo_url || bannerRow?.description || ''),
      tagline: String(folder.channel_tagline || ''),
      accentColor: String(folder.channel_accent_color || '#7C3AED'),
    };
    response.set('Cache-Control', 'no-store').json({
      testSeries: {
        id: String(folder.id),
        sessionId: String(folder.id),
        teacherId: String(folder.teacher_id),
        teacherName: String(folder.teacher_name ?? 'Educator'),
        title: String(folder.name),
        subject: String(folder.subject ?? 'General'),
        examLevel: String(folder.exam_level ?? ''),
        description: String(folder.description ?? ''),
        isFree: folder.is_free !== false,
        pricePaise: folder.is_free === false ? Number(folder.price_paise ?? 0) : 0,
        shareSlug: String(folder.share_slug ?? ''),
        visibility: String(folder.visibility ?? 'public'),
        distributionMode: String(folder.distribution_mode ?? 'mart'),
        durationMinutes: Number(folder.duration_minutes ?? 30),
        marksPerQuestion: firstPoints,
        negativeMarks: firstNegative,
        isPublished: true,
        questionCount: questions.length,
        attemptCount: 0,
        createdAt: iso(folder.created_at) ?? '',
      },
      academyBranding,
      privateLinkMeta,
      questions,
      requiresPass: false,
      leaderboard: [],
    });
  }));

  const resolvePdfActor = async (request: Request) => {
    const teacher = await loadTeacherFromCookie(request).catch(() => null);
    if (teacher) return { id: teacher.id, email: teacher.email, displayName: teacher.fullName, isTeacher: true };
    const student = await loadStudentFromCookie(request).catch(() => null);
    if (student) return { id: student.id, email: student.email, displayName: student.fullName, isStudent: true };
    const portalUser = (request as AuthenticatedRequest).user;
    if (portalUser?.id) return { id: String(portalUser.id), email: String(portalUser.loginId ?? ''), displayName: String(portalUser.name ?? '') };
    return null;
  };

  const checkPdfPaidEntitlement = async (actorId: string | undefined, pdfId: string): Promise<boolean> => {
    if (!actorId) return false;
    try {
      const { rows } = await database.query(
        `SELECT 1 FROM mcq_studio_pdf_purchases WHERE student_id = $1 AND pdf_id = $2 AND status = 'paid' LIMIT 1`,
        [actorId, pdfId],
      );
      return rows.length > 0;
    } catch {
      return false;
    }
  };

  // Public Compressed PDF Mart File Stream (Server-Side Access & Download Permission Enforced)
  router.get('/public/mcq-studio/pdf-mart/:id/file', publicLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '').trim();
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'PDF not found.', 'NOT_FOUND');
    const { rows } = await database.query(
      `SELECT id, teacher_id, title, storage_key, is_active, default_price_paise,
              COALESCE(visibility, 'public') AS visibility,
              COALESCE(preview_page_limit, 3) AS preview_page_limit,
              COALESCE(allow_download, false) AS allow_download
         FROM mcq_studio_pdf_mart WHERE id = $1 LIMIT 1`,
      [id],
    );
    const row = rows[0];
    if (!row || !row.storage_key) throw new HttpError(404, 'PDF file not found.', 'NOT_FOUND');
    const actor = await resolvePdfActor(request);
    const hasPaid = await checkPdfPaidEntitlement(actor?.id, id);
    const access = evaluatePdfAccess({
      isActive: Boolean(row.is_active),
      visibility: String(row.visibility ?? 'public'),
      pricePaise: Number(row.default_price_paise ?? 0),
      previewPageLimit: Number(row.preview_page_limit ?? 3),
      allowDownload: Boolean(row.allow_download),
      teacherId: String(row.teacher_id),
      actorId: actor?.id,
      hasPaidEntitlement: hasPaid,
    });
    if (!access.canViewMetadata) {
      throw new HttpError(404, 'PDF file not found.', 'NOT_FOUND');
    }
    const wantsDownload = String(request.query.download ?? '') === '1';
    const isOwner = Boolean(actor && actor.id === String(row.teacher_id));
    if (!access.hasFullAccess) {
      throw new HttpError(403, 'Purchase this publication to access the full PDF.', 'PAYMENT_REQUIRED');
    }
    if (wantsDownload && !isOwner) {
      throw new HttpError(403, 'Book download is disabled in ELTNOY PDF Mart.', 'DOWNLOAD_DISABLED');
    }
    const storageKey = path.basename(String(row.storage_key));
    const filePath = path.join(pdfMartDir(), storageKey);
    let stat;
    try {
      stat = await fs.stat(filePath);
    } catch {
      throw new HttpError(404, 'PDF file missing on server.', 'NOT_FOUND');
    }
    const safeName = String(row.title ?? 'notes').replace(/[^a-zA-Z0-9._-]+/g, '_').slice(0, 80) || 'notes';
    response.setHeader('Content-Type', 'application/pdf');
    response.setHeader('Content-Length', String(stat.size));
    response.setHeader('Content-Disposition', `${wantsDownload ? 'attachment' : 'inline'}; filename="${safeName}.pdf"`);
    response.setHeader('Cache-Control', 'private, no-store');
    const stream = createReadStream(filePath);
    response.on('close', () => {
      if (!stream.destroyed) stream.destroy();
    });
    stream.on('error', () => {
      if (!response.headersSent) response.status(404).end();
      else response.end();
    });
    stream.pipe(response);
  }));

  // Public Flipbook Metadata (page count, entitlement, reading progress, bookmarks, permissions)
  router.get('/public/mcq-studio/pdf-mart/:id/pages', publicLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '').trim();
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'PDF not found.', 'NOT_FOUND');
    const { rows } = await database.query(
      `SELECT p.id, p.teacher_id, p.title, p.storage_key, p.is_active, p.default_price_paise,
              COALESCE(p.visibility, 'public') AS visibility,
              COALESCE(p.page_count, 0) AS page_count,
              COALESCE(p.preview_page_limit, 3) AS preview_page_limit,
              COALESCE(p.allow_download, false) AS allow_download,
              COALESCE(p.allow_print, false) AS allow_print,
              COALESCE(c.channel_name, t.full_name, u.display_name, 'ELTNOY Academy') AS academy_name
         FROM mcq_studio_pdf_mart p
         LEFT JOIN mcq_studio_channels c ON c.user_id = p.teacher_id
         LEFT JOIN mcq_studio_teachers t ON t.id = p.teacher_id
         LEFT JOIN users u ON u.id = p.teacher_id
        WHERE p.id = $1
        LIMIT 1`,
      [id],
    );
    const row = rows[0];
    if (!row) throw new HttpError(404, 'PDF not found.', 'NOT_FOUND');
    const actor = await resolvePdfActor(request);
    const hasPaid = await checkPdfPaidEntitlement(actor?.id, id);
    const access = evaluatePdfAccess({
      isActive: Boolean(row.is_active),
      visibility: String(row.visibility ?? 'public'),
      pricePaise: Number(row.default_price_paise ?? 0),
      previewPageLimit: Number(row.preview_page_limit ?? 3),
      allowDownload: Boolean(row.allow_download),
      teacherId: String(row.teacher_id),
      actorId: actor?.id,
      hasPaidEntitlement: hasPaid,
    });
    if (!access.canViewMetadata) {
      throw new HttpError(404, 'PDF not found.', 'NOT_FOUND');
    }
    // Increment real view counter asynchronously
    database.query(`UPDATE mcq_studio_pdf_mart SET view_count = COALESCE(view_count, 0) + 1 WHERE id = $1`, [id]).catch(() => {});

    const metaRes = await database.query(
      `SELECT description FROM mcq_studio_mart_folders
        WHERE teacher_id = $1 AND icon_key = '__pdf_meta__' AND name = $2
        LIMIT 1`,
      [String(row.teacher_id), id],
    );
    const metaPrintable = metaRes.rows[0] ? parsePdfMetaRow(metaRes.rows[0].description).isPrintable : false;
    const isPrintable = Boolean(row.allow_print) || metaPrintable;
    let hasStoredPdf = false;
    let pageCount = Number(row.page_count ?? 0);
    if (row.storage_key) {
      const filePath = path.join(pdfMartDir(), path.basename(String(row.storage_key)));
      try {
        const st = await fs.stat(filePath);
        if (st.size > 0) {
          hasStoredPdf = true;
          if (pageCount <= 0) {
            pageCount = await getPdfPageCount(filePath);
            if (pageCount > 0) {
              database.query(`UPDATE mcq_studio_pdf_mart SET page_count = $2 WHERE id = $1`, [id, pageCount]).catch(() => {});
            }
          }
        }
      } catch {
        hasStoredPdf = false;
      }
    }
    let readingProgress: { currentPage: number; progressPercent: number } | null = null;
    let bookmarks: Array<{ id: string; pageNumber: number; label: string }> = [];
    if (actor?.id) {
      const [prRes, bmRes] = await Promise.all([
        database.query(`SELECT current_page, progress_percent FROM mcq_studio_pdf_reading_progress WHERE student_id = $1 AND pdf_id = $2 LIMIT 1`, [actor.id, id]).catch(() => ({ rows: [] })),
        database.query(`SELECT id, page_number, label FROM mcq_studio_pdf_bookmarks WHERE student_id = $1 AND pdf_id = $2 AND is_deleted = false ORDER BY page_number ASC`, [actor.id, id]).catch(() => ({ rows: [] })),
      ]);
      if (prRes.rows[0]) {
        readingProgress = {
          currentPage: Number(prRes.rows[0].current_page ?? 1),
          progressPercent: Number(prRes.rows[0].progress_percent ?? 0),
        };
      }
      bookmarks = bmRes.rows.map((b) => ({
        id: String(b.id),
        pageNumber: Number(b.page_number ?? 1),
        label: String(b.label ?? ''),
      }));
    }
    response.set('Cache-Control', 'private, no-store').json({
      id: String(row.id),
      title: String(row.title),
      academyName: String(row.academy_name || 'ELTNOY Academy'),
      isPrintable,
      allowPrint: isPrintable,
      allowDownload: access.canDownload,
      hasFullAccess: access.hasFullAccess,
      previewPageLimit: Number(row.preview_page_limit ?? 3),
      maxAllowedPage: access.maxAllowedPage,
      pricePaise: Number(row.default_price_paise ?? 0),
      hasStoredPdf,
      pageCount,
      readingProgress,
      bookmarks,
    });
  }));

  // Public Flipbook Rendered Page Image (Enforces Paid Preview Limit Server-Side)
  router.get('/public/mcq-studio/pdf-mart/:id/page/:pageNum', publicLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '').trim();
    const pageNum = parseInt(String(request.params.pageNum ?? ''), 10);
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'PDF not found.', 'NOT_FOUND');
    if (!Number.isFinite(pageNum) || pageNum < 1 || pageNum > 1000) {
      throw new HttpError(400, 'Invalid page number.', 'INVALID_PAGE');
    }
    const { rows } = await database.query(
      `SELECT id, teacher_id, storage_key, is_active, default_price_paise,
              COALESCE(visibility, 'public') AS visibility,
              COALESCE(preview_page_limit, 3) AS preview_page_limit,
              COALESCE(allow_download, false) AS allow_download
         FROM mcq_studio_pdf_mart WHERE id = $1 LIMIT 1`,
      [id],
    );
    const row = rows[0];
    if (!row || !row.storage_key) throw new HttpError(404, 'PDF page not found.', 'NOT_FOUND');
    const actor = await resolvePdfActor(request);
    const hasPaid = await checkPdfPaidEntitlement(actor?.id, id);
    const access = evaluatePdfAccess({
      isActive: Boolean(row.is_active),
      visibility: String(row.visibility ?? 'public'),
      pricePaise: Number(row.default_price_paise ?? 0),
      previewPageLimit: Number(row.preview_page_limit ?? 3),
      allowDownload: Boolean(row.allow_download),
      teacherId: String(row.teacher_id),
      actorId: actor?.id,
      hasPaidEntitlement: hasPaid,
    });
    if (!access.canViewMetadata) {
      throw new HttpError(404, 'PDF page not found.', 'NOT_FOUND');
    }
    if (access.maxAllowedPage !== null && pageNum > access.maxAllowedPage) {
      throw new HttpError(403, 'Sample preview limit reached. Purchase this publication to unlock all pages.', 'PREVIEW_LIMIT_REACHED');
    }
    const pdfPath = path.join(pdfMartDir(), path.basename(String(row.storage_key)));
    try {
      await fs.stat(pdfPath);
    } catch {
      throw new HttpError(404, 'PDF file missing on server.', 'NOT_FOUND');
    }
    let imgPath: string;
    try {
      const pageDir = path.join(pdfMartDir(), 'pages', path.basename(id));
      const cachedPath = path.join(pageDir, `p-${pageNum}-r240.jpg`);
      const hasCached = await fs.stat(cachedPath).then((st) => st.size > 0).catch(() => false);
      if (!hasCached) {
        const totalPages = await getPdfPageCount(pdfPath);
        if (pageNum > totalPages) {
          throw new HttpError(404, 'PDF page out of range.', 'PAGE_NOT_FOUND');
        }
      }
      imgPath = await renderPdfPageJpeg(pdfPath, id, pageNum);
    } catch (err) {
      if (err instanceof HttpError) throw err;
      throw new HttpError(503, 'Could not render PDF page.', 'RENDER_FAILED');
    }
    const stat = await fs.stat(imgPath);
    response.setHeader('Content-Type', 'image/jpeg');
    response.setHeader('Content-Length', String(stat.size));
    response.setHeader('Content-Disposition', 'inline');
    response.setHeader('Cache-Control', Boolean(row.is_active) && Number(row.default_price_paise ?? 0) === 0 && String(row.visibility ?? 'public') === 'public' ? 'public, max-age=86400' : 'private, no-store');
    const stream = createReadStream(imgPath);
    response.on('close', () => {
      if (!stream.destroyed) stream.destroy();
    });
    stream.on('error', () => {
      if (!response.headersSent) response.status(404).end();
      else response.end();
    });
    stream.pipe(response);
  }));

  router.get('/public/mcq-studio/recordings', publicLimiter, asyncRoute(async (request, response) => {
    const teacherId = typeof request.query.teacherId === 'string' ? request.query.teacherId.trim() : '';
    const { rows } = teacherId
      ? await database.query(
          `SELECT * FROM mcq_studio_recordings WHERE teacher_id = $1 AND is_public = true AND status = 'active' ORDER BY created_at DESC LIMIT 50`,
          [teacherId],
        )
      : await database.query(
          `SELECT * FROM mcq_studio_recordings WHERE is_public = true AND status = 'active' ORDER BY created_at DESC LIMIT 50`,
        );
    response.set('Cache-Control', 'no-store').json({
      recordings: rows.map(mapRecordingRow),
    });
  }));

  router.get('/public/mcq-studio/recordings/:id/stream', publicLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Recording not found.', 'NOT_FOUND');
    const { rows } = await database.query(
      `SELECT * FROM mcq_studio_recordings WHERE id = $1 AND status = 'active' LIMIT 1`,
      [id],
    );
    const rec = rows[0];
    if (!rec) throw new HttpError(404, 'Recording not found.', 'NOT_FOUND');
    if (!Boolean(rec.is_public)) {
      const teacher = await loadTeacherFromCookie(request).catch(() => null);
      if (!teacher || teacher.id !== String(rec.teacher_id)) {
        throw new HttpError(403, 'This recording is private.', 'FORBIDDEN');
      }
    }
    const storageKey = path.basename(String(rec.storage_key));
    const filePath = path.join(recordingsDir(), storageKey);
    let stat;
    try {
      stat = await fs.stat(filePath);
    } catch {
      throw new HttpError(404, 'Recording file is unavailable.', 'FILE_NOT_FOUND');
    }
    const fileSize = stat.size;
    if (fileSize <= 0) {
      throw new HttpError(404, 'Recording file is empty.', 'FILE_EMPTY');
    }
    const mimeType = String(rec.mime_type || 'video/webm');
    const cacheControl = Boolean(rec.is_public) ? 'public, max-age=300' : 'private, no-store';
    const range = request.headers.range;
    if (range) {
      const match = /^bytes=(\d+)-(\d*)$/.exec(range.trim());
      if (!match) {
        response.status(416).set('Content-Range', `bytes */${fileSize}`).end();
        return;
      }
      const start = Number(match[1]);
      const end = match[2] ? Math.min(Number(match[2]), fileSize - 1) : Math.min(start + 2 * 1024 * 1024 - 1, fileSize - 1);
      if (start >= fileSize || end < start) {
        response.status(416).set('Content-Range', `bytes */${fileSize}`).end();
        return;
      }
      response.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': end - start + 1,
        'Content-Type': mimeType,
        'Cache-Control': cacheControl,
      });
      const rangeStream = createReadStream(filePath, { start, end });
      response.on('close', () => {
        if (!rangeStream.destroyed) rangeStream.destroy();
      });
      rangeStream.on('error', () => {
        if (!response.headersSent) response.status(404).end();
        else response.end();
      });
      rangeStream.pipe(response);
      return;
    }
    response.writeHead(200, {
      'Content-Length': fileSize,
      'Accept-Ranges': 'bytes',
      'Content-Type': mimeType,
      'Cache-Control': cacheControl,
    });
    const fullStream = createReadStream(filePath);
    response.on('close', () => {
      if (!fullStream.destroyed) fullStream.destroy();
    });
    fullStream.on('error', () => {
      if (!response.headersSent) response.status(404).end();
      else response.end();
    });
    fullStream.pipe(response);
  }));

  // Real-time Server-Sent Events stream for student live view (capped to prevent FD/memory DoS)
  const MAX_SSE_PER_SESSION = 500;
  const MAX_SSE_GLOBAL = 3000;
  router.get('/public/mcq-studio/sessions/:id/stream', publicLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const existingClients = sseSubscribers.get(id);
    let totalSse = 0;
    for (const set of sseSubscribers.values()) totalSse += set.size;
    if ((existingClients && existingClients.size >= MAX_SSE_PER_SESSION) || totalSse >= MAX_SSE_GLOBAL) {
      throw new HttpError(503, 'Live stream is at full capacity. Please retry in a few seconds.', 'SSE_CAPACITY_EXCEEDED');
    }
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
  // STANDALONE MCQCAST TEACHER AUTH & ADMIN APPROVAL REQUEST (WITH EMAIL)
  // -------------------------------------------------------------------------

  async function resolveAdminEmails(): Promise<string[]> {
    const out: string[] = [];
    for (const raw of [process.env.MCQCAST_ADMIN_EMAIL, process.env.ADMIN_ALERT_EMAIL, process.env.RESEND_FROM_EMAIL]) {
      if (raw && raw.includes('@')) out.push(raw.trim());
    }
    try {
      const { rows } = await database.query(
        `SELECT contact_email FROM users WHERE is_super_admin = true AND contact_email IS NOT NULL LIMIT 10`,
      );
      for (const r of rows) {
        if (r.contact_email) out.push(String(r.contact_email).trim());
      }
    } catch {
      // Ignore if users table lookup fails in isolated test DBs
    }
    return Array.from(new Set(out.map((e) => e.toLowerCase())));
  }

  async function loadTeacherFromCookie(request: Request): Promise<McqTeacherAccount | null> {
    const token = getTeacherCookieToken(request);
    if (!token || token.length < 32 || token.length > 128) return null;
    const tokenHash = hashTeacherToken(token);
    try {
      const { rows } = await database.query(
        `SELECT t.*
           FROM mcq_studio_teacher_sessions s
           JOIN mcq_studio_teachers t ON t.id = s.teacher_id
          WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > NOW()
          LIMIT 1`,
        [tokenHash],
      );
      return rows[0] ? mapTeacherRow(rows[0]) : null;
    } catch (err) {
      if (isSchemaMissing(err)) return null;
      throw err;
    }
  }

  async function loadStudentFromCookie(request: Request): Promise<McqStudentAccount | null> {
    const token = getStudentCookieToken(request);
    if (!token || token.length < 32 || token.length > 128) return null;
    const tokenHash = hashTeacherToken(token);
    try {
      const { rows } = await database.query(
        `SELECT st.*
           FROM mcq_studio_student_sessions s
           JOIN mcq_studio_students st ON st.id = s.student_id
          WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > NOW()
          LIMIT 1`,
        [tokenHash],
      );
      return rows[0] ? mapStudentRow(rows[0]) : null;
    } catch (err) {
      if (isSchemaMissing(err)) return null;
      throw err;
    }
  }

  const requireMcqAuth: RequestHandler = async (request, response, next) => {
    try {
      const teacher = await loadTeacherFromCookie(request);
      if (teacher) {
        const req = request as McqAuthRequest;
        req.mcqTeacher = teacher;
        req.user = {
          id: teacher.id,
          loginId: teacher.email,
          name: teacher.fullName,
          role: 'candidate',
          isSuperAdmin: false,
        };
        next();
        return;
      }
      const student = await loadStudentFromCookie(request);
      if (student) {
        const req = request as McqAuthRequest;
        req.mcqStudent = student;
        req.user = {
          id: student.id,
          loginId: student.email,
          name: student.fullName,
          role: 'candidate',
          isSuperAdmin: false,
        };
        next();
        return;
      }
      if (await authenticateRequest(request as AuthenticatedRequest, response, 'session')) {
        next();
      }
    } catch (error) {
      next(error);
    }
  };

  // Strict Educator/Academy RBAC guard (OWASP API5 / BFLA): blocks student accounts from teacher-only routes
  const requireMcqTeacher: RequestHandler = (request, response, next) => {
    requireMcqAuth(request, response, (err?: unknown) => {
      if (err) {
        next(err);
        return;
      }
      const req = request as McqAuthRequest;
      if (req.mcqStudent && !req.mcqTeacher) {
        next(new HttpError(403, 'This action requires an Educator / Academy account.', 'TEACHER_ONLY'));
        return;
      }
      if (req.mcqTeacher && req.mcqTeacher.status === 'rejected') {
        next(new HttpError(403, 'Your Educator account request was not approved. Please resubmit for verification.', 'TEACHER_NOT_APPROVED'));
        return;
      }
      next();
    });
  };

  // Cross-table UTR replay guard (prevents reusing one UPI UTR across pass/recharge/storage/PDF orders)
  async function assertUtrUniqueInTx(tx: McqTxClient, utrNumber: string): Promise<void> {
    const normalized = utrNumber.trim();
    await tx.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`utr:${normalized.toLowerCase()}`]);
    const dup = await tx.query(
      `SELECT 1 FROM mcq_studio_student_pass_orders WHERE LOWER(TRIM(utr_number)) = LOWER($1) AND status <> 'rejected'
       UNION ALL
       SELECT 1 FROM mcq_studio_recharge_orders WHERE LOWER(TRIM(utr_number)) = LOWER($1) AND status <> 'rejected'
       UNION ALL
       SELECT 1 FROM mcq_studio_storage_orders WHERE LOWER(TRIM(utr_number)) = LOWER($1) AND status <> 'rejected'
       UNION ALL
       SELECT 1 FROM mcq_studio_pdf_purchases WHERE LOWER(TRIM(utr_number)) = LOWER($1) AND status <> 'rejected'
       LIMIT 1`,
      [normalized],
    );
    if (dup.rows[0]) {
      throw new HttpError(
        409,
        'This UPI UTR / transaction reference has already been submitted. Please enter a unique payment reference.',
        'DUPLICATE_UTR',
      );
    }
  }

  async function notifyAdminOfTeacherRequest(teacher: McqTeacherAccount, isResubmit = false): Promise<boolean> {
    const adminEmails = await resolveAdminEmails();
    const maskedAadhaar = teacher.aadhaarLast4 ? `XXXX XXXX ${teacher.aadhaarLast4}` : 'Not provided';
    const subject = isResubmit
      ? `MCQCast Teacher Re-Approval Request: ${teacher.fullName} (${teacher.channelName})`
      : `New Verified MCQCast Teacher Request: ${teacher.fullName} (${teacher.channelName})`;
    const text = [
      `${isResubmit ? 'Resubmitted' : 'New'} MCQCast Educator Registration Request (KYC Verified)`,
      `Name: ${teacher.fullName}`,
      `Email: ${teacher.email} (${teacher.emailVerified ? 'OTP Verified' : 'Unverified'})`,
      `Phone: ${teacher.phone}`,
      `Aadhaar KYC (Masked): ${maskedAadhaar}`,
      teacher.aadhaarName ? `Name on Aadhaar: ${teacher.aadhaarName}` : '',
      `Channel / Coaching: ${teacher.channelName}`,
      `Subject: ${teacher.subject}`,
      teacher.bio ? `Bio: ${teacher.bio}` : '',
      '',
      'Please review and approve/reject this teacher in Super Admin -> MCQCast Ops -> Teacher Requests.',
    ].filter(Boolean).join('\n');
    const html = `
      <div style="font-family:system-ui,-apple-system,sans-serif;max-width:580px;color:#0f172a">
        <h2 style="margin:0 0 12px;color:#0b1736">${isResubmit ? 'Resubmitted' : 'New Verified'} MCQCast Teacher Request</h2>
        <p style="margin:0 0 12px;color:#475569">An educator has completed Email OTP &amp; Masked Aadhaar KYC onboarding on <strong>MCQCast (Powered by ELTNOY Technology)</strong> and is awaiting Super Admin approval.</p>
        <table style="width:100%;border-collapse:collapse;font-size:14px">
          <tr><td style="padding:6px 0;color:#64748b"><strong>Name</strong></td><td style="padding:6px 0">${escapeHtml(teacher.fullName)}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b"><strong>Email</strong></td><td style="padding:6px 0">${escapeHtml(teacher.email)} ${teacher.emailVerified ? '<span style="background:#dcfce7;color:#166534;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700">OTP Verified</span>' : ''}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b"><strong>Phone</strong></td><td style="padding:6px 0">${escapeHtml(teacher.phone)}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b"><strong>Aadhaar KYC</strong></td><td style="padding:6px 0;font-family:monospace;font-weight:700">${escapeHtml(maskedAadhaar)}</td></tr>
          ${teacher.aadhaarName ? `<tr><td style="padding:6px 0;color:#64748b"><strong>Name on Aadhaar</strong></td><td style="padding:6px 0">${escapeHtml(teacher.aadhaarName)}</td></tr>` : ''}
          <tr><td style="padding:6px 0;color:#64748b"><strong>Channel / Coaching</strong></td><td style="padding:6px 0">${escapeHtml(teacher.channelName)}</td></tr>
          <tr><td style="padding:6px 0;color:#64748b"><strong>Primary Subject</strong></td><td style="padding:6px 0">${escapeHtml(teacher.subject)}</td></tr>
          ${teacher.bio ? `<tr><td style="padding:6px 0;color:#64748b"><strong>Bio</strong></td><td style="padding:6px 0">${escapeHtml(teacher.bio)}</td></tr>` : ''}
        </table>
        <p style="margin:16px 0 0;padding:12px;background:#f0fdf4;border-radius:8px;color:#166534;font-size:13px">
          Open <strong>Super Admin Dashboard &rarr; MCQCast Ops &rarr; Teacher Requests</strong> to Approve or Reject.
        </p>
      </div>`;
    const adminResult = await sendMcqCastEmail({ to: adminEmails, subject, text, html });
    await sendMcqCastEmail({
      to: [teacher.email],
      subject: `MCQCast Educator Application Received — Pending Admin Approval`,
      text: `Hi ${teacher.fullName},\n\nYour MCQCast Educator application (${teacher.channelName}) with verified email and masked Aadhaar KYC (${maskedAadhaar}) has been submitted to the ELTNOY Super Admin team.\n\nYou can sign in anytime at MCQCast to check your approval status and prepare your MCQs. Once approved, you can Go Live with 3 FREE 30-min classes.\n\nPowered by ELTNOY Technology`,
      html: `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;color:#0f172a">
        <h2 style="color:#0b1736">Welcome to MCQCast, ${escapeHtml(teacher.fullName)}!</h2>
        <p>Your educator onboarding for <strong>${escapeHtml(teacher.channelName)}</strong> (Email OTP Verified &middot; Aadhaar KYC <code>${escapeHtml(maskedAadhaar)}</code>) has been forwarded to the <strong>ELTNOY Super Admin</strong> team for approval.</p>
        <p>You can log in right now to your Teacher Dashboard, upload MCQs, and set up your Channel Page. Once Admin approves your request, you will receive an email and can Go Live immediately with <strong>3 FREE 30-minute classes</strong>.</p>
        <p style="color:#64748b;font-size:12px">MCQCast &middot; Powered by ELTNOY Technology</p>
      </div>`,
    });
    return adminResult.sent;
  }

  router.get('/public/mcq-studio/teacher/me', publicLimiter, asyncRoute(async (request, response) => {
    const teacher = await loadTeacherFromCookie(request);
    response.set('Cache-Control', 'no-store').json({ teacher });
  }));

  router.post('/public/mcq-studio/teacher/email-otp/send', writeLimiter, asyncRoute(async (request, response) => {
    const data = parseBody(teacherOtpSendSchema, request);
    const existing = await database.query('SELECT id FROM mcq_studio_teachers WHERE LOWER(email) = $1 LIMIT 1', [data.email]);
    if (existing.rows[0]) {
      throw new HttpError(409, 'An educator account with this email already exists. Please sign in instead.', 'EMAIL_EXISTS');
    }
    const recent = await database.query(
      `SELECT created_at FROM mcq_studio_teacher_email_otps WHERE LOWER(email) = $1 ORDER BY created_at DESC LIMIT 1`,
      [data.email],
    );
    if (recent.rows[0]?.created_at) {
      const ageMs = Date.now() - new Date(String(recent.rows[0].created_at)).getTime();
      if (ageMs < 30_000) {
        throw new HttpError(429, 'Please wait 30 seconds before requesting another OTP.', 'OTP_COOLDOWN');
      }
    }

    const otp = String(randomInt(100000, 1000000));
    const otpHash = hashTeacherToken(`${data.email}:${otp}`);
    const otpId = `mcqo-${randomUUID().slice(0, 12)}`;
    const expiresAt = new Date(Date.now() + MCQ_OTP_TTL_MS);
    await database.query(
      `INSERT INTO mcq_studio_teacher_email_otps (id, email, otp_hash, expires_at)
       VALUES ($1,$2,$3,$4)`,
      [otpId, data.email, otpHash, expiresAt],
    );

    const greetingName = data.fullName ? ` ${data.fullName}` : '';
    const mailRes = await sendMcqCastEmail({
      to: [data.email],
      subject: `${otp} is your MCQCast Educator Verification OTP`,
      text: `Hi${greetingName},\n\nYour 6-digit MCQCast Email Verification OTP is: ${otp}\n\nThis OTP is valid for 10 minutes. Do not share it with anyone.\n\nMCQCast · Powered by ELTNOY Technology`,
      html: `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;color:#0f172a;padding:8px">
        <h2 style="margin:0 0 8px;color:#0b1942">MCQCast Email Verification</h2>
        <p style="margin:0 0 16px;color:#475569;font-size:14px">Hi${escapeHtml(greetingName)}, use the 6-digit verification code below to confirm your educator email address:</p>
        <div style="background:#f4f3fb;border:1px solid #ddd6fe;border-radius:14px;padding:18px;text-align:center;font-size:30px;font-weight:900;letter-spacing:10px;color:#0b1942;font-family:monospace">${otp}</div>
        <p style="margin:14px 0 0;color:#64748b;font-size:12px">Valid for 10 minutes. Never share this OTP with anyone.<br/>MCQCast &middot; Powered by ELTNOY Technology</p>
      </div>`,
    });
    if (!mailRes.sent) {
      console.error('[mcqcast:otp] email delivery failed:', mailRes.reason);
      throw new HttpError(
        503,
        `Could not deliver OTP email right now (${mailRes.reason || 'mail_error'}). Please verify your email address or try again shortly.`,
        'OTP_DELIVERY_FAILED',
      );
    }
    response.json({
      ok: true,
      expiresInSeconds: Math.round(MCQ_OTP_TTL_MS / 1000),
      message: `6-digit verification OTP sent to ${data.email}. Check your inbox or spam folder.`,
    });
  }));

  router.post('/public/mcq-studio/teacher/email-otp/verify', writeLimiter, asyncRoute(async (request, response) => {
    const data = parseBody(teacherOtpVerifySchema, request);
    const { rows } = await database.query(
      `SELECT * FROM mcq_studio_teacher_email_otps
        WHERE LOWER(email) = $1 AND verified_at IS NULL AND expires_at > NOW()
        ORDER BY created_at DESC LIMIT 1`,
      [data.email],
    );
    const row = rows[0];
    if (!row) {
      throw new HttpError(400, 'OTP expired or not found. Please request a new 6-digit OTP.', 'OTP_EXPIRED');
    }
    const attempts = Number(row.attempts ?? 0);
    if (attempts >= 5) {
      throw new HttpError(429, 'Too many invalid attempts. Please request a fresh OTP.', 'OTP_MAX_ATTEMPTS');
    }
    const expectedHash = hashTeacherToken(`${data.email}:${data.otp}`);
    if (!safeHashEquals(expectedHash, String(row.otp_hash))) {
      await database.query('UPDATE mcq_studio_teacher_email_otps SET attempts = attempts + 1 WHERE id = $1', [String(row.id)]);
      throw new HttpError(400, 'Incorrect 6-digit OTP. Please check your email and try again.', 'OTP_INVALID');
    }
    const verificationToken = newTeacherToken();
    const verificationTokenHash = hashTeacherToken(verificationToken);
    await database.query(
      `UPDATE mcq_studio_teacher_email_otps
          SET verified_at = NOW(), verification_token_hash = $2
        WHERE id = $1`,
      [String(row.id), verificationTokenHash],
    );
    response.json({
      ok: true,
      verified: true,
      verificationToken,
      message: 'Email verified successfully!',
    });
  }));

  router.post('/public/mcq-studio/teacher/register', writeLimiter, asyncRoute(async (request, response) => {
    const data = parseBody(teacherRegisterSchema, request);
    const existing = await database.query('SELECT id FROM mcq_studio_teachers WHERE LOWER(email) = $1 LIMIT 1', [data.email]);
    if (existing.rows[0]) {
      throw new HttpError(409, 'An educator account with this email already exists. Please sign in instead.', 'EMAIL_EXISTS');
    }

    const emailTokenHash = hashTeacherToken(data.emailVerificationToken);
    const otpCheck = await database.query(
      `SELECT id FROM mcq_studio_teacher_email_otps
        WHERE LOWER(email) = $1
          AND verification_token_hash = $2
          AND verified_at IS NOT NULL
          AND verified_at > NOW() - INTERVAL '30 minutes'
        LIMIT 1`,
      [data.email, emailTokenHash],
    );
    if (!otpCheck.rows[0]) {
      throw new HttpError(400, 'Email OTP verification expired or invalid. Please re-verify your email.', 'EMAIL_NOT_VERIFIED');
    }

    const fullName = `${data.firstName.trim()} ${data.lastName.trim()}`.trim();
    const teacherId = `mcqt-${randomUUID().slice(0, 12)}`;
    const passwordHash = await bcrypt.hash(data.password, 10);
    const inserted = await database.query(
      `INSERT INTO mcq_studio_teachers (
         id, email, password_hash, first_name, last_name, full_name, phone, address, channel_name, logo_url, subject, bio,
         email_verified, email_verified_at, status, approved_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,true,NOW(),'approved',NOW())
       RETURNING *`,
      [
        teacherId,
        data.email,
        passwordHash,
        data.firstName.trim(),
        data.lastName.trim(),
        fullName,
        data.phone,
        data.address,
        data.channelName,
        data.logoUrl,
        data.subject,
        data.bio,
      ],
    );
    const teacher = mapTeacherRow(inserted.rows[0]);

    await ensureWallet(teacherId);
    // Auto-publish channel immediately on Email OTP verified signup (guarantee unique handle even for same institute names)
    let initialHandle = slugifyHandle(data.channelName);
    const handleTaken = await database.query('SELECT 1 FROM mcq_studio_channels WHERE LOWER(handle) = $1 LIMIT 1', [initialHandle]);
    if (handleTaken.rows.length > 0) {
      initialHandle = `${initialHandle.slice(0, 26)}-${randomBytes(2).toString('hex')}`;
    }
    await database.query(
      `INSERT INTO mcq_studio_channels (user_id, handle, channel_name, tagline, bio, logo_url, is_public)
       VALUES ($1,$2,$3,$4,$5,$6,true)
       ON CONFLICT (user_id) DO NOTHING`,
      [teacherId, initialHandle, data.channelName, `${data.subject} · ${data.address}`, data.bio, data.logoUrl],
    );

    const rawToken = newTeacherToken();
    const tokenHash = hashTeacherToken(rawToken);
    const expiresAt = new Date(Date.now() + MCQ_TEACHER_TTL_MS);
    await database.query(
      `INSERT INTO mcq_studio_teacher_sessions (token_hash, teacher_id, expires_at) VALUES ($1,$2,$3)`,
      [tokenHash, teacherId, expiresAt],
    );
    setTeacherCookie(response, rawToken);

    response.status(201).json({
      teacher,
      emailNotified: false,
      message: 'Account created & activated instantly! You have 3 FREE demo videos (with MCQCast watermark). Recharge ₹199 for 30 hrs watermark-free.',
    });
  }));

  router.post('/public/mcq-studio/teacher/login', writeLimiter, asyncRoute(async (request, response) => {
    const data = parseBody(teacherLoginSchema, request);
    const { rows } = await database.query('SELECT * FROM mcq_studio_teachers WHERE LOWER(email) = $1 LIMIT 1', [data.email]);
    const row = rows[0];
    if (!row || !(await bcrypt.compare(data.password, String(row.password_hash)))) {
      throw new HttpError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
    }
    const teacher = mapTeacherRow(row);
    const rawToken = newTeacherToken();
    const tokenHash = hashTeacherToken(rawToken);
    const expiresAt = new Date(Date.now() + MCQ_TEACHER_TTL_MS);
    await database.query(
      `INSERT INTO mcq_studio_teacher_sessions (token_hash, teacher_id, expires_at) VALUES ($1,$2,$3)`,
      [tokenHash, teacher.id, expiresAt],
    );
    setTeacherCookie(response, rawToken);
    response.json({ teacher });
  }));

  router.post('/public/mcq-studio/teacher/logout', writeLimiter, asyncRoute(async (request, response) => {
    const token = getTeacherCookieToken(request);
    if (token) {
      await database.query(
        `UPDATE mcq_studio_teacher_sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL`,
        [hashTeacherToken(token)],
      ).catch(() => undefined);
    }
    clearTeacherCookie(response);
    response.json({ ok: true });
  }));

  router.post('/public/mcq-studio/teacher/resubmit', writeLimiter, asyncRoute(async (request, response) => {
    const current = await loadTeacherFromCookie(request);
    if (!current) throw new HttpError(401, 'Please sign in as a teacher first.', 'UNAUTHENTICATED');
    const data = parseBody(teacherResubmitSchema, request);
    const updated = await database.query(
      `UPDATE mcq_studio_teachers
          SET full_name = $2, phone = $3, channel_name = $4, subject = $5, bio = $6,
              status = 'pending_approval', admin_note = '', updated_at = NOW()
        WHERE id = $1
        RETURNING *`,
      [current.id, data.fullName || current.fullName, data.phone, data.channelName, data.subject, data.bio],
    );
    const teacher = mapTeacherRow(updated.rows[0]);
    const emailNotified = await notifyAdminOfTeacherRequest(teacher, true);
    response.json({
      teacher,
      emailNotified,
      message: 'Approval request re-submitted and emailed to Admin.',
    });
  }));

  // -------------------------------------------------------------------------
  // STUDENT EMAIL-ONLY AUTH, 5 FREE TESTS & ₹200/MONTH PASS
  // -------------------------------------------------------------------------

  router.get('/public/mcq-studio/student/me', publicLimiter, asyncRoute(async (request, response) => {
    const student = await loadStudentFromCookie(request);
    response.set('Cache-Control', 'no-store').json({
      student,
      freeTestsTotal: MCQ_STUDENT_FREE_TESTS,
      monthlyPassInr: MCQ_STUDENT_MONTHLY_PASS_INR,
      monthlyPassPaise: MCQ_STUDENT_MONTHLY_PASS_PAISE,
    });
  }));

  router.post('/public/mcq-studio/student/email-otp/send', writeLimiter, asyncRoute(async (request, response) => {
    const data = parseBody(studentOtpSendSchema, request);
    const existing = await database.query(
      'SELECT id, password_hash FROM mcq_studio_students WHERE LOWER(email) = $1 LIMIT 1',
      [data.email],
    );
    const recent = await database.query(
      `SELECT created_at FROM mcq_studio_student_email_otps WHERE LOWER(email) = $1 ORDER BY created_at DESC LIMIT 1`,
      [data.email],
    );
    if (recent.rows[0]?.created_at) {
      const ageMs = Date.now() - new Date(String(recent.rows[0].created_at)).getTime();
      if (ageMs < 30_000) {
        throw new HttpError(429, 'Please wait 30 seconds before requesting another OTP.', 'OTP_COOLDOWN');
      }
    }

    const otp = String(randomInt(100000, 1000000));
    const otpHash = hashTeacherToken(`${data.email}:${otp}`);
    const otpId = `mcqso-${randomUUID().slice(0, 12)}`;
    const expiresAt = new Date(Date.now() + MCQ_OTP_TTL_MS);

    const greetingName = data.fullName ? ` ${data.fullName}` : '';
    const mailRes = await sendMcqCastEmail({
      to: [data.email],
      subject: `${otp} is your MCQCast Student Login OTP`,
      text: `Hi${greetingName},\n\nYour 6-digit MCQCast Student Email Verification OTP is: ${otp}\n\nThis OTP is valid for 10 minutes. Do not share it with anyone.\n\nMCQCast · Powered by ELTNOY Technology`,
      html: `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;color:#0f172a;padding:8px">
        <h2 style="margin:0 0 8px;color:#0b1942">MCQCast Student Email OTP</h2>
        <p style="margin:0 0 16px;color:#475569;font-size:14px">Hi${escapeHtml(greetingName)}, use the 6-digit code below to verify your email and sign in to MCQCast:</p>
        <div style="background:#f0fdfa;border:1px solid #99f6e4;border-radius:14px;padding:18px;text-align:center;font-size:30px;font-weight:900;letter-spacing:10px;color:#0f766e;font-family:monospace">${otp}</div>
        <p style="margin:14px 0 0;color:#64748b;font-size:12px">Valid for 10 minutes. Never share this OTP with anyone.<br/>MCQCast &middot; Powered by ELTNOY Technology</p>
      </div>`,
    });
    if (!mailRes.sent) {
      console.error('[mcqcast:student-otp] email delivery failed:', mailRes.reason);
      throw new HttpError(
        503,
        `Could not deliver OTP email right now (${mailRes.reason || 'mail_error'}). Please verify your email address or try again shortly.`,
        'OTP_DELIVERY_FAILED',
      );
    }
    await database.query(
      `INSERT INTO mcq_studio_student_email_otps (id, email, otp_hash, expires_at)
       VALUES ($1,$2,$3,$4)`,
      [otpId, data.email, otpHash, expiresAt],
    );
    response.json({
      ok: true,
      isExistingStudent: Boolean(existing.rows[0]),
      hasPassword: Boolean(existing.rows[0]?.password_hash && String(existing.rows[0].password_hash).trim().length > 0),
      expiresInSeconds: Math.round(MCQ_OTP_TTL_MS / 1000),
      message: `6-digit OTP sent to ${data.email}. Check your inbox or spam folder.`,
    });
  }));

  router.post('/public/mcq-studio/student/email-otp/verify', writeLimiter, asyncRoute(async (request, response) => {
    const data = parseBody(studentOtpVerifySchema, request);
    const { rows } = await database.query(
      `SELECT * FROM mcq_studio_student_email_otps
        WHERE LOWER(email) = $1 AND verified_at IS NULL AND expires_at > NOW()
        ORDER BY created_at DESC LIMIT 1`,
      [data.email],
    );
    const otpRow = rows[0];
    if (!otpRow) {
      throw new HttpError(400, 'OTP expired or not found. Please request a new 6-digit OTP.', 'OTP_EXPIRED');
    }
    if (Number(otpRow.attempts ?? 0) >= 5) {
      throw new HttpError(429, 'Too many invalid attempts. Please request a fresh OTP.', 'OTP_MAX_ATTEMPTS');
    }
    const expectedHash = hashTeacherToken(`${data.email}:${data.otp}`);
    if (!safeHashEquals(expectedHash, String(otpRow.otp_hash))) {
      await database.query('UPDATE mcq_studio_student_email_otps SET attempts = attempts + 1 WHERE id = $1', [String(otpRow.id)]);
      throw new HttpError(400, 'Incorrect 6-digit OTP. Please check your email and try again.', 'OTP_INVALID');
    }
    await database.query('UPDATE mcq_studio_student_email_otps SET verified_at = NOW() WHERE id = $1', [String(otpRow.id)]);

    const existingRes = await database.query('SELECT * FROM mcq_studio_students WHERE LOWER(email) = $1 LIMIT 1', [data.email]);
    let studentRow = existingRes.rows[0];
    let isNewStudent = false;
    const normalizedPhone = normalizeStudentPhone(data.phone);
    if (!studentRow) {
      isNewStudent = true;
      const studentId = `mcqs-${randomUUID().slice(0, 12)}`;
      const fallbackName = data.fullName.trim() || data.email.split('@')[0] || 'Student';
      const inserted = await database.query(
        `INSERT INTO mcq_studio_students (id, email, phone, full_name, password_hash, email_verified, email_verified_at, free_tests_remaining)
         VALUES ($1,$2,$3,$4,'',true,NOW(),$5)
         RETURNING *`,
        [studentId, data.email, normalizedPhone, fallbackName, MCQ_STUDENT_FREE_TESTS],
      );
      studentRow = inserted.rows[0];
    } else if (!studentRow.email_verified || (normalizedPhone && !studentRow.phone)) {
      const updated = await database.query(
        `UPDATE mcq_studio_students
            SET email_verified = true,
                email_verified_at = COALESCE(email_verified_at, NOW()),
                phone = COALESCE(phone, $2),
                updated_at = NOW()
          WHERE id = $1 RETURNING *`,
        [String(studentRow.id), normalizedPhone],
      );
      studentRow = updated.rows[0] ?? studentRow;
    }

    const student = mapStudentRow(studentRow);
    const rawToken = newTeacherToken();
    const tokenHash = hashTeacherToken(rawToken);
    const expiresAt = new Date(Date.now() + MCQ_STUDENT_TTL_MS);
    await database.query(
      `INSERT INTO mcq_studio_student_sessions (token_hash, student_id, expires_at) VALUES ($1,$2,$3)`,
      [tokenHash, student.id, expiresAt],
    );
    setStudentCookie(response, rawToken);
    response.status(isNewStudent ? 201 : 200).json({
      ok: true,
      student,
      isNewStudent,
      needsPasswordSetup: !student.hasPassword,
      message: isNewStudent
        ? `Email verified! ${MCQ_STUDENT_FREE_TESTS} FREE tests unlocked. You can now optionally set a password for future logins.`
        : `Welcome back, ${student.fullName}!`,
    });
  }));

  router.post('/mcq-studio/student/set-password', requireMcqAuth, writeLimiter, asyncRoute(async (request, response) => {
    const mcqStudent = (request as McqAuthRequest).mcqStudent;
    if (!mcqStudent) {
      throw new HttpError(403, 'Sign in with your student email account first.', 'STUDENT_ONLY');
    }
    const data = parseBody(studentSetPasswordSchema, request);
    const passwordHash = await bcrypt.hash(data.password, 10);
    const updated = await database.query(
      `UPDATE mcq_studio_students SET password_hash = $2, updated_at = NOW() WHERE id = $1 RETURNING *`,
      [mcqStudent.id, passwordHash],
    );
    const student = mapStudentRow(updated.rows[0]);
    response.json({
      ok: true,
      student,
      message: 'Password saved! Next time you can login directly with Email/Mobile + Password or Email OTP.',
    });
  }));

  router.patch('/mcq-studio/student/profile', requireMcqAuth, writeLimiter, asyncRoute(async (request, response) => {
    const mcqStudent = (request as McqAuthRequest).mcqStudent;
    if (!mcqStudent) {
      throw new HttpError(403, 'Sign in with your student account first.', 'STUDENT_ONLY');
    }
    const data = parseBody(studentProfilePatchSchema, request);
    let nextPhone: string | null | undefined = undefined;
    if (data.phone !== undefined) {
      if (data.phone === null || data.phone === '') {
        nextPhone = null;
      } else {
        const norm = normalizeStudentPhone(data.phone);
        if (!norm) throw new HttpError(400, 'Enter a valid 10-digit Indian mobile number.', 'INVALID_PHONE');
        const clash = await database.query(
          'SELECT id FROM mcq_studio_students WHERE phone = $1 AND id <> $2 LIMIT 1',
          [norm, mcqStudent.id],
        );
        if (clash.rows[0]) throw new HttpError(409, 'This mobile number is already linked to another student account.', 'PHONE_EXISTS');
        nextPhone = norm;
      }
    }
    const existingRes = await database.query('SELECT * FROM mcq_studio_students WHERE id = $1 LIMIT 1', [mcqStudent.id]);
    const cur = existingRes.rows[0];
    if (!cur) throw new HttpError(404, 'Student account not found.', 'NOT_FOUND');
    const updated = await database.query(
      `UPDATE mcq_studio_students
          SET full_name = $2,
              phone = $3,
              selected_channel_handle = $4,
              updated_at = NOW()
        WHERE id = $1 RETURNING *`,
      [
        mcqStudent.id,
        data.fullName ?? String(cur.full_name ?? 'Student'),
        nextPhone !== undefined ? nextPhone : (cur.phone ? String(cur.phone) : null),
        data.selectedChannelHandle !== undefined ? (data.selectedChannelHandle || null) : (cur.selected_channel_handle ? String(cur.selected_channel_handle) : null),
      ],
    );
    response.json({
      ok: true,
      student: mapStudentRow(updated.rows[0]),
      message: 'Student profile updated.',
    });
  }));

  router.post('/public/mcq-studio/student/register', writeLimiter, asyncRoute(async (request, response) => {
    const data = parseBody(studentRegisterSchema, request);
    const normalizedPhone = data.phone ? normalizeStudentPhone(data.phone) : null;
    if (data.phone && !normalizedPhone) {
      throw new HttpError(400, 'Enter a valid 10-digit Indian mobile number.', 'INVALID_PHONE');
    }
    const existing = await database.query('SELECT id FROM mcq_studio_students WHERE LOWER(email) = $1 LIMIT 1', [data.email]);
    if (existing.rows[0]) {
      throw new HttpError(409, 'A student account with this email already exists. Please sign in instead.', 'EMAIL_EXISTS');
    }
    if (normalizedPhone) {
      const phoneClash = await database.query('SELECT id FROM mcq_studio_students WHERE phone = $1 LIMIT 1', [normalizedPhone]);
      if (phoneClash.rows[0]) {
        throw new HttpError(409, 'This mobile number is already registered. Please sign in instead.', 'PHONE_EXISTS');
      }
    }
    const studentId = `mcqs-${randomUUID().slice(0, 12)}`;
    const passwordHash = await bcrypt.hash(data.password, 10);
    const inserted = await database.query(
      `INSERT INTO mcq_studio_students (id, email, phone, full_name, password_hash, selected_channel_handle, free_tests_remaining)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       RETURNING *`,
      [studentId, data.email, normalizedPhone, data.fullName || 'Student', passwordHash, data.selectedChannelHandle || null, MCQ_STUDENT_FREE_TESTS],
    );
    const student = mapStudentRow(inserted.rows[0]);
    const rawToken = newTeacherToken();
    const tokenHash = hashTeacherToken(rawToken);
    const expiresAt = new Date(Date.now() + MCQ_STUDENT_TTL_MS);
    await database.query(
      `INSERT INTO mcq_studio_student_sessions (token_hash, student_id, expires_at) VALUES ($1,$2,$3)`,
      [tokenHash, studentId, expiresAt],
    );
    setStudentCookie(response, rawToken);
    response.status(201).json({
      student,
      message: `Student account created! You have ${MCQ_STUDENT_FREE_TESTS} FREE tests. Verify your email from Profile anytime.`,
    });
  }));

  router.post('/public/mcq-studio/student/login', writeLimiter, asyncRoute(async (request, response) => {
    const data = parseBody(studentLoginSchema, request);
    const rawId = (data.identifier || data.email || '').trim();
    if (!rawId) {
      throw new HttpError(400, 'Enter your email address or 10-digit mobile number.', 'IDENTIFIER_REQUIRED');
    }
    const phoneCandidate = normalizeStudentPhone(rawId);
    const { rows } = phoneCandidate
      ? await database.query('SELECT * FROM mcq_studio_students WHERE phone = $1 LIMIT 1', [phoneCandidate])
      : await database.query('SELECT * FROM mcq_studio_students WHERE LOWER(email) = $1 LIMIT 1', [rawId.toLowerCase()]);
    const row = rows[0];
    if (!row) {
      throw new HttpError(401, 'No student account found for that email/mobile. Create an account or verify with Email OTP.', 'INVALID_CREDENTIALS');
    }
    if (!row.password_hash || String(row.password_hash).trim().length === 0) {
      throw new HttpError(400, 'No password set for this account yet. Sign in using Email OTP and set a password.', 'PASSWORD_NOT_SET');
    }
    if (!(await bcrypt.compare(data.password, String(row.password_hash)))) {
      throw new HttpError(401, 'Invalid email/mobile or password.', 'INVALID_CREDENTIALS');
    }
    const student = mapStudentRow(row);
    const rawToken = newTeacherToken();
    const tokenHash = hashTeacherToken(rawToken);
    const expiresAt = new Date(Date.now() + MCQ_STUDENT_TTL_MS);
    await database.query(
      `INSERT INTO mcq_studio_student_sessions (token_hash, student_id, expires_at) VALUES ($1,$2,$3)`,
      [tokenHash, student.id, expiresAt],
    );
    setStudentCookie(response, rawToken);
    response.json({ student });
  }));

  router.post('/public/mcq-studio/student/logout', writeLimiter, asyncRoute(async (request, response) => {
    const token = getStudentCookieToken(request);
    if (token) {
      await database.query(
        `UPDATE mcq_studio_student_sessions SET revoked_at = NOW() WHERE token_hash = $1 AND revoked_at IS NULL`,
        [hashTeacherToken(token)],
      ).catch(() => undefined);
    }
    clearStudentCookie(response);
    response.json({ ok: true });
  }));

  router.get('/mcq-studio/student/pass-orders', requireMcqAuth, asyncRoute(async (request, response) => {
    const mcqStudent = (request as McqAuthRequest).mcqStudent;
    if (!mcqStudent) {
      throw new HttpError(403, 'Sign in with your student email account to view pass orders.', 'STUDENT_ONLY');
    }
    const { rows } = await database.query(
      `SELECT * FROM mcq_studio_student_pass_orders WHERE student_id = $1 ORDER BY created_at DESC LIMIT 20`,
      [mcqStudent.id],
    );
    response.set('Cache-Control', 'no-store').json({
      student: mcqStudent,
      orders: rows.map(mapStudentPassOrderRow),
    });
  }));

  router.post('/mcq-studio/student/pass-order', requireMcqAuth, writeLimiter, asyncRoute(async (request, response) => {
    const mcqStudent = (request as McqAuthRequest).mcqStudent;
    if (!mcqStudent) {
      throw new HttpError(403, 'Sign in with your student email account to recharge the ₹200/month pass.', 'STUDENT_ONLY');
    }
    const data = parseBody(studentPassOrderSchema, request);
    const orderId = `mcqsp-${randomUUID().slice(0, 12)}`;
    const inserted = await withMcqTx(database, async (tx) => {
      await assertUtrUniqueInTx(tx, data.utrNumber);
      return tx.query(
        `INSERT INTO mcq_studio_student_pass_orders (id, student_id, amount_paise, days, utr_number, status)
         VALUES ($1,$2,$3,$4,$5,'pending_verification')
         RETURNING *`,
        [orderId, mcqStudent.id, MCQ_STUDENT_MONTHLY_PASS_PAISE, MCQ_STUDENT_PASS_DAYS, data.utrNumber],
      );
    });
    response.status(201).json({
      order: mapStudentPassOrderRow(inserted.rows[0]),
      message: `₹${MCQ_STUDENT_MONTHLY_PASS_INR}/month Student Test Pass request submitted! Unlimited tests activate once Super Admin verifies your UTR.`,
    });
  }));

  // -------------------------------------------------------------------------
  // AUTHENTICATED ROUTES (Standalone MCQCast Teacher OR Registered Portal User)
  // -------------------------------------------------------------------------

  router.get('/mcq-studio/wallet', requireMcqTeacher, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const wallet = await ensureWallet(user.id);
    const [ordersRes, storageOrdersRes] = await Promise.all([
      database.query(
        'SELECT * FROM mcq_studio_recharge_orders WHERE teacher_id = $1 ORDER BY created_at DESC LIMIT 20',
        [user.id],
      ),
      database.query(
        'SELECT * FROM mcq_studio_storage_orders WHERE teacher_id = $1 ORDER BY created_at DESC LIMIT 20',
        [user.id],
      ),
    ]);
    response.set('Cache-Control', 'no-store').json({
      wallet,
      orders: ordersRes.rows.map((r) => ({
        id: String(r.id),
        packCode: String(r.pack_code),
        hours: Number(r.hours),
        seconds: Number(r.minutes ?? 0) * 60,
        amountPaise: Number(r.amount_paise),
        utrNumber: r.utr_number ? String(r.utr_number) : null,
        status: String(r.status),
        createdAt: iso(r.created_at),
      })),
      storageOrders: storageOrdersRes.rows.map(mapStorageOrderRow),
    });
  }));

  router.get('/mcq-studio/channel', requireMcqTeacher, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const { rows } = await database.query(`${CHANNEL_SELECT_SQL} WHERE c.user_id = $1 LIMIT 1`, [user.id]);
    response.set('Cache-Control', 'no-store').json({
      channel: rows[0] ? mapChannelRow(rows[0]) : null,
    });
  }));

  router.put('/mcq-studio/channel', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const data = parseBody(channelUpsertSchema, request);

    if (data.youtubeChannelUrl && !isHttpProtocolUrl(data.youtubeChannelUrl)) {
      throw new HttpError(400, 'Enter a valid YouTube Channel URL.', 'INVALID_URL');
    }
    const ytLiveVideoId = extractYouTubeVideoId(data.youtubeLiveUrl);
    if (data.youtubeLiveUrl && !ytLiveVideoId) {
      throw new HttpError(400, 'Enter a valid YouTube Live or video URL for your channel player.', 'INVALID_YOUTUBE_URL');
    }

    const existingHandleRes = await database.query(
      'SELECT user_id FROM mcq_studio_channels WHERE LOWER(handle) = $1 LIMIT 1',
      [data.handle.toLowerCase()],
    );
    if (existingHandleRes.rows[0] && String(existingHandleRes.rows[0].user_id) !== user.id) {
      throw new HttpError(409, `The handle @${data.handle} is already taken. Please choose a different handle.`, 'HANDLE_TAKEN');
    }

    const nextLogoUrl = typeof data.logoUrl === 'string' ? data.logoUrl : null;
    await database.query(
      `INSERT INTO mcq_studio_channels (
         user_id, handle, channel_name, tagline, bio, youtube_channel_url, youtube_live_url,
         youtube_live_video_id, banner_tagline, accent_color, logo_url, is_public, updated_at
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,COALESCE($11, ''),$12,NOW())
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
         logo_url = COALESCE($11, mcq_studio_channels.logo_url),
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
        nextLogoUrl,
        data.isPublic,
      ],
    );

    const { rows } = await database.query(`${CHANNEL_SELECT_SQL} WHERE c.user_id = $1 LIMIT 1`, [user.id]);
    response.json({ channel: mapChannelRow(rows[0]) });
  }));

  router.get('/mcq-studio/following', requireMcqAuth, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const { rows } = await database.query(
      `SELECT channel_user_id FROM mcq_studio_channel_followers WHERE follower_user_id = $1 AND status = 'active'`,
      [user.id],
    );
    response.set('Cache-Control', 'no-store').json({
      channelUserIds: rows.map((r) => String(r.channel_user_id)),
    });
  }));

  router.post('/mcq-studio/channels/:handle/follow', requireMcqAuth, writeLimiter, asyncRoute(async (request, response) => {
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

  router.get('/mcq-studio/payouts', requireMcqTeacher, asyncRoute(async (request, response) => {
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
    const totalEarningsPaise = wallet.earningsPaise + wallet.wallet2TestPaise;
    const availablePaise = Math.max(0, totalEarningsPaise - wallet.paidOutPaise - pendingPaise);
    response.set('Cache-Control', 'no-store').json({
      commissionPercent: DEFAULT_COMMISSION_PERCENT,
      minPayoutPaise: MCQ_MIN_PAYOUT_PAISE,
      minPayoutInr: MCQ_MIN_PAYOUT_INR,
      pdfEarningsPaise: wallet.earningsPaise,
      wallet2TestPaise: wallet.wallet2TestPaise,
      earningsPaise: totalEarningsPaise,
      paidOutPaise: wallet.paidOutPaise,
      pendingPaise,
      availablePaise,
      payouts,
    });
  }));

  router.post('/mcq-studio/payouts', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const data = parseBody(payoutRequestSchema, request);
    if (data.payoutMethod === 'upi' && !(data.upiId ?? '').includes('@')) {
      throw new HttpError(400, 'Enter a valid UPI ID (e.g. name@upi).', 'INVALID_UPI');
    }
    if (data.payoutMethod === 'bank' && (!data.bankAccountHolder || !data.bankAccountNumber || !data.bankIfsc)) {
      throw new HttpError(400, 'Enter bank account holder name, account number, and IFSC code.', 'INVALID_BANK');
    }

    const amountPaise = Math.round(data.amountInr * 100);
    if (amountPaise < MCQ_MIN_PAYOUT_PAISE) {
      throw new HttpError(400, `Minimum payout is ₹${MCQ_MIN_PAYOUT_INR}.`, 'BELOW_MIN_PAYOUT');
    }

    await ensureWallet(user.id);
    const payoutId = `mcqp-${randomUUID().slice(0, 12)}`;
    // Lock wallet row inside a transaction so concurrent payout requests cannot over-withdraw
    const insertedRow = await withMcqTx(database, async (tx) => {
      const { rows: walletRows } = await tx.query(
        'SELECT earnings_paise, wallet2_test_paise, paid_out_paise FROM mcq_studio_wallets WHERE user_id = $1 FOR UPDATE',
        [user.id],
      );
      const w = walletRows[0];
      const { rows: pendingRows } = await tx.query(
        `SELECT COALESCE(SUM(amount_paise), 0)::int AS total FROM mcq_studio_payout_requests WHERE teacher_id = $1 AND status IN ('pending', 'approved')`,
        [user.id],
      );
      const pendingPaise = Number(pendingRows[0]?.total ?? 0);
      const totalEarningsPaise = Number(w?.earnings_paise ?? 0) + Number(w?.wallet2_test_paise ?? 0);
      const paidOutPaise = Number(w?.paid_out_paise ?? 0);
      const availablePaise = Math.max(0, totalEarningsPaise - paidOutPaise - pendingPaise);
      if (amountPaise > availablePaise) {
        throw new HttpError(
          409,
          `Insufficient withdrawable balance (₹${(availablePaise / 100).toFixed(2)} available; ₹${MCQ_MIN_PAYOUT_INR} minimum required).`,
          'INSUFFICIENT_BALANCE',
        );
      }
      const inserted = await tx.query(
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
      return inserted.rows[0];
    });
    response.status(201).json({
      payout: mapPayoutRow(insertedRow),
      message: 'Payout request submitted. Amount will be transferred after verification.',
    });
  }));

  router.get('/mcq-studio/my-sessions', requireMcqTeacher, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const { rows } = await database.query(
      `${SESSION_SELECT_SQL} WHERE s.teacher_id = $1 ORDER BY s.updated_at DESC LIMIT 50`,
      [user.id],
    );
    response.set('Cache-Control', 'no-store').json({
      sessions: rows.map(mapSessionRow),
    });
  }));

  router.get('/mcq-studio/sessions/:id/teacher', requireMcqTeacher, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Session not found.', 'NOT_FOUND');
    const user = userOf(request);
    const detail = await loadSessionDetail(id, true);
    if (detail.teacherId !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Only the session teacher can open studio controls.', 'FORBIDDEN');
    }
    response.set('Cache-Control', 'no-store').json({ session: detail });
  }));

  router.post('/mcq-studio/sessions', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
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

  router.put('/mcq-studio/sessions/:id/questions', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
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

  router.post('/mcq-studio/sessions/:id/start', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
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

    await ensureWallet(user.id);
    const alreadyLive = await withMcqTx(database, async (tx) => {
      const { rows: lockedSessRows } = await tx.query(
        'SELECT status FROM mcq_studio_sessions WHERE id = $1 FOR UPDATE',
        [id],
      );
      if (String(lockedSessRows[0]?.status ?? '') === 'live') {
        return true;
      }
      const { rows: walletRows } = await tx.query(
        'SELECT free_trials_remaining, free_trial_minutes, credits_seconds FROM mcq_studio_wallets WHERE user_id = $1 FOR UPDATE',
        [user.id],
      );
      const w = walletRows[0];
      const freeRemaining = Number(w?.free_trials_remaining ?? 0);
      const freeTrialMin = Number(w?.free_trial_minutes ?? MCQ_FREE_TRIAL_MINUTES);
      const creditsSec = Number(w?.credits_seconds ?? 0);

      let isFreeTrial = false;
      let maxDurationMinutes = MCQ_FREE_TRIAL_MINUTES;
      if (freeRemaining > 0) {
        const dec = await tx.query(
          'UPDATE mcq_studio_wallets SET free_trials_remaining = free_trials_remaining - 1, updated_at = NOW() WHERE user_id = $1 AND free_trials_remaining > 0 RETURNING user_id',
          [user.id],
        );
        if (!dec.rows[0]) {
          throw new HttpError(402, 'Your 3 free trial videos (30 min each) are used up. Recharge ₹199 for 108,000 sec (30 hrs) to go live.', 'CREDITS_REQUIRED');
        }
        isFreeTrial = true;
        maxDurationMinutes = freeTrialMin;
      } else if (creditsSec >= 600) {
        isFreeTrial = false;
        maxDurationMinutes = Math.min(Math.floor(creditsSec / 60), 180);
      } else {
        throw new HttpError(
          402,
          'Your 3 free trial videos (30 min each) are used up. Recharge ₹199 for 108,000 sec (30 hrs) to go live.',
          'CREDITS_REQUIRED',
        );
      }

      await tx.query(
        `UPDATE mcq_studio_sessions
            SET status = 'live',
                is_free_trial = $2,
                max_duration_minutes = $3,
                current_question_index = 0,
                revealed_option_index = NULL,
                show_explanation = FALSE,
                started_at = NOW(),
                updated_at = NOW()
          WHERE id = $1 AND status <> 'live'`,
        [id, isFreeTrial, maxDurationMinutes],
      );
      return false;
    });
    if (alreadyLive) {
      response.json({ session: await loadSessionDetail(id, true) });
      return;
    }

    const publicSnap = await loadSessionDetail(id, false);
    broadcastSessionEvent(id, { type: 'snapshot', session: publicSnap });
    response.json({ session: await loadSessionDetail(id, true), wallet: await ensureWallet(user.id) });
  }));

  router.post('/mcq-studio/sessions/:id/control', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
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
      const qCountRes = await database.query(
        'SELECT count(*)::int AS n FROM mcq_studio_questions WHERE session_id = $1 AND is_active = true',
        [id],
      );
      const maxIdx = Math.max(0, Number(qCountRes.rows[0]?.n ?? 1) - 1);
      nextIdx = Math.max(0, Math.min(maxIdx, Math.floor(data.questionIndex)));
      nextRevealed = null;
      nextExplain = false;
    } else if (data.action === 'select_option' && data.optionIndex !== undefined) {
      nextRevealed = Math.max(0, Math.floor(data.optionIndex));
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

  router.post('/mcq-studio/sessions/:id/end', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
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

    // Idempotency guard: prevent double wallet deduction & duplicate test series on repeat end calls
    if (String(sess.status) === 'ended') {
      response.json({
        session: await loadSessionDetail(id, true),
        message: 'Session was already ended.',
      });
      return;
    }

    const qCountRes = await database.query('SELECT count(*)::int AS n FROM mcq_studio_questions WHERE session_id = $1 AND is_active = true', [id]);
    const questionCount = Number(qCountRes.rows[0]?.n ?? 0);

    // Atomically transition to 'ended' (or 'cancelled' on failedStart within 60s with automatic refund) and deduct wallet seconds at most once
    const endOutcome = await withMcqTx(database, async (tx) => {
      const elapsedSec = sess.started_at
        ? Math.max(0, Math.ceil((Date.now() - new Date(String(sess.started_at)).getTime()) / 1000))
        : 0;
      const eligibleForRefund = Boolean(data.failedStart) && elapsedSec <= 60;
      const nextStatus = eligibleForRefund ? 'cancelled' : 'ended';

      const upd = await tx.query(
        `UPDATE mcq_studio_sessions
            SET status = $2,
                ended_at = NOW(),
                cancelled_at = CASE WHEN $2 = 'cancelled' THEN NOW() ELSE cancelled_at END,
                show_explanation = CASE WHEN $2 = 'ended' THEN TRUE ELSE show_explanation END,
                updated_at = NOW()
          WHERE id = $1 AND status NOT IN ('ended', 'cancelled')
          RETURNING id`,
        [id, nextStatus],
      );
      if (!upd.rows[0]) {
        return { endedNow: false, refunded: false, deductedSeconds: 0 };
      }

      if (eligibleForRefund) {
        if (sess.is_free_trial) {
          await tx.query(
            `UPDATE mcq_studio_wallets
                SET free_trials_remaining = LEAST($2, free_trials_remaining + 1),
                    updated_at = NOW()
              WHERE user_id = $1`,
            [String(sess.teacher_id), MCQ_FREE_TRIAL_VIDEOS],
          );
        }
        return { endedNow: true, refunded: true, deductedSeconds: 0 };
      }

      if (!sess.is_free_trial && sess.started_at) {
        const billableSec = Math.max(1, elapsedSec);
        await tx.query(
          `UPDATE mcq_studio_wallets
              SET credits_seconds = GREATEST(0, credits_seconds - $2),
                  credits_minutes = GREATEST(0, FLOOR(GREATEST(0, credits_seconds - $2) / 60)::int),
                  total_sessions_completed = total_sessions_completed + 1,
                  updated_at = NOW()
            WHERE user_id = $1`,
          [String(sess.teacher_id), billableSec],
        );
        return { endedNow: true, refunded: false, deductedSeconds: billableSec };
      }

      await tx.query(
        'UPDATE mcq_studio_wallets SET total_sessions_completed = total_sessions_completed + 1, updated_at = NOW() WHERE user_id = $1',
        [String(sess.teacher_id)],
      );
      return { endedNow: true, refunded: false, deductedSeconds: 0 };
    });
    if (!endOutcome.endedNow) {
      response.json({
        session: await loadSessionDetail(id, true),
        message: 'Session was already ended.',
      });
      return;
    }
    if (endOutcome.refunded) {
      const publicSnap = await loadSessionDetail(id, false);
      broadcastSessionEvent(id, { type: 'snapshot', session: publicSnap });
      response.json({
        session: await loadSessionDetail(id, true),
        wallet: await ensureWallet(user.id),
        refunded: true,
        deductedSeconds: 0,
        message: 'Failed broadcast aborted within 60s; streaming credit/trial was refunded.',
      });
      return;
    }

    // Automatically generate a Test Series from this session's MCQs (10% platform commission)
    const tsId = `mcqts-${randomUUID().slice(0, 12)}`;
    const pricePaise = Math.round(data.testSeriesPriceInr * 100);
    const durationMinutes = Number(data.durationMinutes ?? 0);
    const marksPerQuestion = Math.round(Number(data.marksPerQuestion ?? 1) * 100) / 100;
    const negativeMarks = Math.round(Number(data.negativeMarks ?? 0) * 100) / 100;
    await database.query(
      `INSERT INTO mcq_studio_test_series (
         id, session_id, teacher_id, teacher_name, title, subject, question_count, price_paise,
         duration_minutes, marks_per_question, negative_marks, platform_commission_percent, is_published
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,TRUE)
       ON CONFLICT (session_id) DO UPDATE SET
         question_count = EXCLUDED.question_count,
         price_paise = EXCLUDED.price_paise,
         duration_minutes = EXCLUDED.duration_minutes,
         marks_per_question = EXCLUDED.marks_per_question,
         negative_marks = EXCLUDED.negative_marks,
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
        durationMinutes,
        marksPerQuestion,
        negativeMarks,
        DEFAULT_COMMISSION_PERCENT,
      ],
    );

    const endedPublic = await loadSessionDetail(id, false);
    broadcastSessionEvent(id, { type: 'snapshot', session: endedPublic });
    response.json({ session: endedPublic, message: 'Session ended and Test Series auto-generated!' });
  }));

  router.post('/mcq-studio/sessions/:id/notes', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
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

  router.post('/mcq-studio/recharge', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const data = parseBody(rechargeSchema, request);
    const pack = MCQ_RECHARGE_PACKS.find((p) => p.code === data.packCode);
    if (!pack) throw new HttpError(400, 'Invalid recharge pack.', 'INVALID_PACK');

    await ensureWallet(user.id);
    const orderId = `mcqr-${randomUUID().slice(0, 12)}`;
    const inserted = await withMcqTx(database, async (tx) => {
      await assertUtrUniqueInTx(tx, data.utrNumber);
      return tx.query(
        `INSERT INTO mcq_studio_recharge_orders (id, teacher_id, pack_code, hours, minutes, amount_paise, utr_number, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'pending_verification')
         RETURNING *`,
        [orderId, user.id, pack.code, pack.hours, pack.minutes, pack.amountPaise, data.utrNumber],
      );
    });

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

  async function fetchTestLeaderboard(testSeriesId: string, currentStudentId?: string | null) {
    const { rows } = await database.query(
      `WITH best_per_student AS (
         SELECT DISTINCT ON (student_id)
                student_id,
                student_name,
                score,
                total_questions,
                percentage,
                time_taken_seconds,
                CASE WHEN max_marks > 0 THEN marks_obtained ELSE score::numeric END AS effective_marks,
                CASE WHEN max_marks > 0 THEN max_marks ELSE total_questions::numeric END AS effective_max_marks,
                created_at
           FROM mcq_studio_student_test_ledger
          WHERE test_series_id = $1 AND total_questions > 0
          ORDER BY student_id,
                   (CASE WHEN max_marks > 0 THEN marks_obtained ELSE score::numeric END) DESC,
                   score DESC,
                   time_taken_seconds ASC,
                   created_at ASC
       ),
       ranked AS (
         SELECT student_id,
                student_name,
                score,
                total_questions,
                percentage,
                time_taken_seconds,
                effective_marks,
                effective_max_marks,
                RANK() OVER (ORDER BY effective_marks DESC, score DESC, time_taken_seconds ASC, created_at ASC)::int AS rank_num,
                COUNT(*) OVER ()::int AS total_participants
           FROM best_per_student
       )
       SELECT * FROM ranked
        ORDER BY rank_num ASC, time_taken_seconds ASC
        LIMIT 50`,
      [testSeriesId],
    );
    const totalParticipants = rows[0] ? Number(rows[0].total_participants ?? rows.length) : 0;
    const myRow = currentStudentId ? rows.find((r) => String(r.student_id) === currentStudentId) : null;
    const rank = myRow ? Number(myRow.rank_num) : null;
    const percentile =
      rank !== null && totalParticipants > 0
        ? Math.max(1, Math.min(100, Math.round(((totalParticipants - rank + 1) / totalParticipants) * 100)))
        : null;
    const leaderboard = rows.slice(0, 10).map((r) => ({
      rank: Number(r.rank_num),
      studentName: String(r.student_name || 'Student'),
      score: Number(r.score ?? 0),
      total: Number(r.total_questions ?? 0),
      marksObtained: Number(r.effective_marks ?? r.score ?? 0),
      maxMarks: Number(r.effective_max_marks ?? r.total_questions ?? 0),
      percentage: Number(r.percentage ?? 0),
      timeTakenSeconds: Number(r.time_taken_seconds ?? 0),
      isCurrentUser: Boolean(currentStudentId && String(r.student_id) === currentStudentId),
    }));
    return { rank, totalParticipants, percentile, leaderboard };
  }

  router.get('/mcq-studio/student/attempts', requireMcqAuth, asyncRoute(async (request, response) => {
    const mcqStudent = (request as McqAuthRequest).mcqStudent;
    const studentId = mcqStudent?.id ?? userOf(request).id;
    const { rows } = await database.query(
      `SELECT l.id,
              l.test_series_id,
              l.score,
              l.total_questions,
              l.percentage,
              l.time_taken_seconds,
              l.marks_obtained,
              l.max_marks,
              l.correct_count,
              l.wrong_count,
              l.skipped_count,
              l.is_free_trial,
              l.created_at,
              COALESCE(ts.title, qf.name, 'CBT Test Series') AS test_title,
              COALESCE(ts.subject, qf.subject, 'General') AS subject,
              COALESCE(ts.teacher_name, ch.channel_name, t.full_name, 'Educator') AS teacher_name,
              COALESCE(ts.marks_per_question, 1) AS marks_per_question,
              COALESCE(ts.negative_marks, 0) AS negative_marks
         FROM mcq_studio_student_test_ledger l
         LEFT JOIN mcq_studio_test_series ts ON ts.id = l.test_series_id
         LEFT JOIN mcq_studio_question_folders qf ON qf.id = l.test_series_id
         LEFT JOIN mcq_studio_channels ch ON ch.user_id = COALESCE(ts.teacher_id, qf.teacher_id, l.teacher_id)
         LEFT JOIN mcq_studio_teachers t ON t.id = COALESCE(ts.teacher_id, qf.teacher_id, l.teacher_id)
        WHERE l.student_id = $1 AND l.total_questions > 0
        ORDER BY l.created_at DESC
        LIMIT 100`,
      [studentId],
    );
    const attempts = rows.map((r) => {
      const score = Number(r.score ?? 0);
      const totalQuestions = Number(r.total_questions ?? 0);
      const maxMarks = Number(r.max_marks ?? 0) > 0 ? Number(r.max_marks) : totalQuestions;
      const marksObtained = Number(r.max_marks ?? 0) > 0 ? Number(r.marks_obtained ?? 0) : score;
      const correctCount = Number(r.correct_count ?? 0) || score;
      const wrongCount = Number(r.wrong_count ?? 0);
      const skippedCount = Number(r.skipped_count ?? Math.max(0, totalQuestions - correctCount - wrongCount));
      return {
        id: String(r.id),
        testSeriesId: String(r.test_series_id),
        testTitle: String(r.test_title ?? 'CBT Test Series'),
        subject: String(r.subject ?? 'General'),
        teacherName: String(r.teacher_name ?? 'Educator'),
        score,
        totalQuestions,
        marksObtained,
        maxMarks,
        marksPerQuestion: Number(r.marks_per_question ?? 1),
        negativeMarks: Number(r.negative_marks ?? 0),
        correctCount,
        wrongCount,
        skippedCount,
        percentage: Number(r.percentage ?? 0),
        timeTakenSeconds: Number(r.time_taken_seconds ?? 0),
        isFreeTrial: Boolean(r.is_free_trial),
        createdAt: iso(r.created_at) ?? '',
      };
    });
    const totalAttempts = attempts.length;
    const avgPercentage = totalAttempts > 0 ? Math.round(attempts.reduce((s, a) => s + a.percentage, 0) / totalAttempts) : 0;
    const bestPercentage = totalAttempts > 0 ? Math.max(...attempts.map((a) => a.percentage)) : 0;
    const totalQuestionsSolved = attempts.reduce((s, a) => s + a.totalQuestions, 0);
    response.set('Cache-Control', 'no-store').json({
      attempts,
      summary: {
        totalAttempts,
        avgPercentage,
        bestPercentage,
        totalQuestionsSolved,
      },
    });
  }));

  router.post(
    '/mcq-studio/import-spreadsheet',
    requireMcqTeacher,
    writeLimiter,
    express.raw({ type: ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/octet-stream'], limit: '5mb' }),
    asyncRoute(async (request, response) => {
      const buffer = Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);
      if (buffer.length === 0) {
        throw new HttpError(400, 'Excel file is empty.', 'EMPTY_FILE');
      }
      const workbook = new ExcelJS.Workbook();
      try {
        await workbook.xlsx.load(buffer as unknown as Parameters<typeof workbook.xlsx.load>[0]);
      } catch {
        throw new HttpError(400, 'Could not read Excel (.xlsx) file. Please use a valid .xlsx workbook.', 'INVALID_XLSX');
      }
      const sheet = workbook.worksheets[0];
      if (!sheet) {
        throw new HttpError(400, 'No worksheet found inside the uploaded Excel file.', 'EMPTY_WORKBOOK');
      }
      const cellText = (v: ExcelJS.CellValue): string => {
        if (v === null || v === undefined) return '';
        if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return String(v).trim();
        if (typeof v === 'object') {
          if ('richText' in v && Array.isArray(v.richText)) return v.richText.map((r) => r.text).join('').trim();
          if ('result' in v && v.result !== undefined && v.result !== null) return String(v.result).trim();
          if ('text' in v && typeof v.text === 'string') return v.text.trim();
        }
        return '';
      };
      const parsed: Array<{ questionText: string; options: string[]; correctIndex: number; explanation: string }> = [];
      sheet.eachRow((row, rowNumber) => {
        if (parsed.length >= 150) return;
        const cols = [1, 2, 3, 4, 5, 6, 7].map((idx) => cellText(row.getCell(idx).value));
        const [qText, optA, optB, optC, optD, rawAns, expl] = cols;
        if (!qText || !optA || !optB) return;
        if (rowNumber === 1 && /^question/i.test(qText) && /^opt/i.test(optA)) return;
        const options = [optA, optB, optC, optD].filter(Boolean);
        if (options.length < 2) return;
        let correctIndex = 0;
        const ansNorm = rawAns.trim().toUpperCase();
        if (/^[A-F]$/.test(ansNorm)) {
          correctIndex = ansNorm.charCodeAt(0) - 65;
        } else if (/^[1-6]$/.test(ansNorm)) {
          correctIndex = Number(ansNorm) - 1;
        } else if (ansNorm) {
          const matchIdx = options.findIndex((o) => o.toLowerCase() === rawAns.trim().toLowerCase());
          if (matchIdx >= 0) correctIndex = matchIdx;
        }
        if (correctIndex < 0 || correctIndex >= options.length) correctIndex = 0;
        parsed.push({
          questionText: qText.slice(0, 2000),
          options: options.map((o) => o.slice(0, 500)),
          correctIndex,
          explanation: (expl || '').slice(0, 2500),
        });
      });
      if (parsed.length === 0) {
        throw new HttpError(
          400,
          'No valid MCQs found. Columns should be: Question, Option A, Option B, Option C, Option D, Correct (A-D), Explanation.',
          'NO_QUESTIONS_FOUND',
        );
      }
      response.json({ questions: parsed, count: parsed.length });
    }),
  );

  router.patch('/mcq-studio/test-series/:id/settings', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Test series not found.', 'NOT_FOUND');
    const user = userOf(request);
    const data = parseBody(testSeriesSettingsSchema, request);
    const { rows } = await database.query('SELECT * FROM mcq_studio_test_series WHERE id = $1 LIMIT 1', [id]);
    const ts = rows[0];
    if (!ts) throw new HttpError(404, 'Test series not found.', 'NOT_FOUND');
    if (String(ts.teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Only the owner teacher can update test series settings.', 'FORBIDDEN');
    }
    const nextTitle = data.title ?? String(ts.title);
    const nextPricePaise = data.priceInr !== undefined ? Math.round(data.priceInr * 100) : Number(ts.price_paise ?? 0);
    const nextDuration = data.durationMinutes !== undefined ? data.durationMinutes : Number(ts.duration_minutes ?? 0);
    const nextMarks = data.marksPerQuestion !== undefined ? Math.round(data.marksPerQuestion * 100) / 100 : Number(ts.marks_per_question ?? 1);
    const nextNeg = data.negativeMarks !== undefined ? Math.round(data.negativeMarks * 100) / 100 : Number(ts.negative_marks ?? 0);
    const updated = await database.query(
      `UPDATE mcq_studio_test_series
          SET title = $2,
              price_paise = $3,
              duration_minutes = $4,
              marks_per_question = $5,
              negative_marks = $6
        WHERE id = $1
        RETURNING *`,
      [id, nextTitle, nextPricePaise, nextDuration, nextMarks, nextNeg],
    );
    response.json({ testSeries: mapTestSeriesRow(updated.rows[0]) });
  }));

  router.get('/mcq-studio/test-series/:id', requireMcqAuth, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Test series not found.', 'NOT_FOUND');
    const mcqStudent = (request as McqAuthRequest).mcqStudent;
    const requiresPass = Boolean(mcqStudent && !mcqStudent.hasActivePass && mcqStudent.freeTestsRemaining <= 0);

    const { rows: tsRows } = await database.query('SELECT * FROM mcq_studio_test_series WHERE id = $1 LIMIT 1', [id]);
    if (tsRows[0]) {
      const ts = mapTestSeriesRow(tsRows[0]);
      const [qRes, upiRes, lb] = await Promise.all([
        requiresPass
          ? Promise.resolve({ rows: [] as Row[] })
          : database.query(
              'SELECT id, order_index, question_text, options_json FROM mcq_studio_questions WHERE session_id = $1 AND is_active = true ORDER BY order_index ASC',
              [ts.sessionId],
            ),
        database
          .query(`SELECT upi_id, upi_payee_name FROM subscription_settings WHERE id = 'default' LIMIT 1`)
          .catch(() => ({ rows: [] as Row[] })),
        fetchTestLeaderboard(id, mcqStudent?.id).catch(() => ({
          rank: null,
          totalParticipants: 0,
          percentile: null,
          leaderboard: [],
        })),
      ]);
      const upiRow = upiRes.rows[0];
      response.set('Cache-Control', 'no-store').json({
        testSeries: ts,
        requiresPass,
        canAttempt: !requiresPass,
        upiId: String(upiRow?.upi_id || process.env.ELTNOY_UPI_ID || '8816876007@jio'),
        upiPayeeName: String(upiRow?.upi_payee_name || process.env.ELTNOY_UPI_PAYEE_NAME || 'ELTNOY Technology'),
        monthlyPassInr: MCQ_STUDENT_MONTHLY_PASS_INR,
        leaderboard: lb.leaderboard,
        totalParticipants: lb.totalParticipants,
        questions: qRes.rows.map((r, idx) => ({
          id: String(r.id),
          orderIndex: Number(r.order_index ?? idx),
          questionText: String(r.question_text),
          options: Array.isArray(r.options_json) ? r.options_json.map(String) : [],
        })),
      });
      return;
    }

    // Fallback to Question Bank folder tests (mcqf-...) so Mobile App & HomeFeed open them seamlessly
    const { rows: folderRows } = await database.query(
      `SELECT f.*, COALESCE(ch.channel_name, t.full_name, 'Educator') AS teacher_name
         FROM mcq_studio_question_folders f
         LEFT JOIN mcq_studio_channels ch ON ch.user_id = f.teacher_id
         LEFT JOIN mcq_studio_teachers t ON t.id = f.teacher_id
        WHERE (LOWER(f.id) = LOWER($1) OR LOWER(f.id) = LOWER(regexp_replace($1, '^t-', '', 'i')) OR LOWER(f.share_slug) = LOWER($1) OR LOWER(f.share_slug) = LOWER(regexp_replace($1, '^t-', '', 'i')))
        LIMIT 1`,
      [id],
    );
    const folder = folderRows[0];
    if (!folder) throw new HttpError(404, 'Test series not found.', 'NOT_FOUND');
    if (folder.launch_at) {
      const launchMs = new Date(String(folder.launch_at)).getTime();
      if (Number.isFinite(launchMs) && launchMs > Date.now()) {
        const formatted = new Date(launchMs).toLocaleString('en-IN', {
          dateStyle: 'medium',
          timeStyle: 'short',
          timeZone: 'Asia/Kolkata',
        });
        throw new HttpError(
          403,
          `This test is scheduled to launch on ${formatted} IST. You cannot start before the scheduled launch time.`,
          'TEST_NOT_LAUNCHED_YET',
        );
      }
    }
    const [qRes, upiRes, lb] = await Promise.all([
      requiresPass
        ? Promise.resolve({ rows: [] as Row[] })
        : database.query(
            'SELECT * FROM mcq_studio_bank_questions WHERE folder_id = $1 ORDER BY created_at ASC LIMIT 500',
            [String(folder.id)],
          ),
      database
        .query(`SELECT upi_id, upi_payee_name FROM subscription_settings WHERE id = 'default' LIMIT 1`)
        .catch(() => ({ rows: [] as Row[] })),
      fetchTestLeaderboard(String(folder.id), mcqStudent?.id).catch(() => ({
        rank: null,
        totalParticipants: 0,
        percentile: null,
        leaderboard: [],
      })),
    ]);
    const upiRow = upiRes.rows[0];
    let bankQuestions = qRes.rows.map((q, idx) => ({
      id: String(q.id),
      orderIndex: idx,
      questionText: String(q.question_text),
      questionImageUrl: String(q.question_image_url ?? ''),
      options: Array.isArray(q.options_json) ? q.options_json.map(String) : [],
      optionImages: Array.isArray(q.option_images_json) ? q.option_images_json.map(String) : [],
      points: Number(q.points ?? 1),
      negativeMarks: Number(q.negative_marks ?? 0),
      sectionName: String(q.section_name ?? 'Section A'),
    }));
    if (folder.shuffle_questions !== false && bankQuestions.length > 1) {
      const sectionGroups = new Map<string, typeof bankQuestions>();
      for (const q of bankQuestions) {
        const sec = q.sectionName || 'Section A';
        const list = sectionGroups.get(sec) ?? [];
        list.push(q);
        sectionGroups.set(sec, list);
      }
      const shuffledGrouped: typeof bankQuestions = [];
      for (const group of sectionGroups.values()) {
        shuffledGrouped.push(...shuffleQuestionsPreservingPassages(group));
      }
      bankQuestions = shuffledGrouped.map((q, idx) => ({ ...q, orderIndex: idx }));
    }
    response.set('Cache-Control', 'no-store').json({
      testSeries: {
        id: String(folder.id),
        sessionId: String(folder.id),
        teacherName: String(folder.teacher_name ?? 'Educator'),
        title: String(folder.name),
        subject: String(folder.subject ?? 'General'),
        description: String(folder.description ?? ''),
        questionCount: bankQuestions.length,
        pricePaise: folder.is_free === false ? Number(folder.price_paise ?? 0) : 0,
        durationMinutes: Number(folder.duration_minutes ?? 30),
        marksPerQuestion: bankQuestions[0]?.points ?? 1,
        negativeMarks: bankQuestions[0]?.negativeMarks ?? 0,
        platformCommissionPercent: 10,
        createdAt: iso(folder.created_at) ?? '',
      },
      requiresPass,
      canAttempt: !requiresPass,
      upiId: String(upiRow?.upi_id || process.env.ELTNOY_UPI_ID || '8816876007@jio'),
      upiPayeeName: String(upiRow?.upi_payee_name || process.env.ELTNOY_UPI_PAYEE_NAME || 'ELTNOY Technology'),
      monthlyPassInr: MCQ_STUDENT_MONTHLY_PASS_INR,
      leaderboard: lb.leaderboard,
      totalParticipants: lb.totalParticipants,
      questions: bankQuestions,
    });
  }));

  router.get('/mcq-studio/test-series/:id/leaderboard', requireMcqAuth, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Test series not found.', 'NOT_FOUND');
    const mcqStudent = (request as McqAuthRequest).mcqStudent;
    const lb = await fetchTestLeaderboard(id, mcqStudent?.id);
    response.set('Cache-Control', 'no-store').json(lb);
  }));

  router.post('/mcq-studio/test-series/:id/attempt', requireMcqAuth, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Test series not found.', 'NOT_FOUND');
    const data = parseBody(attemptSchema, request);
    const mcqStudent = (request as McqAuthRequest).mcqStudent;

    const { rows: tsRows } = await database.query(
      'SELECT session_id, teacher_id, title, marks_per_question, negative_marks FROM mcq_studio_test_series WHERE id = $1 LIMIT 1',
      [id],
    );
    let isBankFolderTest = false;
    let resolvedTestId = id;
    let tsTeacherId = '';
    let marksPerQuestion = 1;
    let negativeMarks = 0;
    let qRows: Array<Record<string, unknown>> = [];

    if (tsRows[0]) {
      tsTeacherId = String(tsRows[0].teacher_id ?? '');
      marksPerQuestion = Number(tsRows[0].marks_per_question ?? 1);
      negativeMarks = Number(tsRows[0].negative_marks ?? 0);
    } else {
      const { rows: folderRows } = await database.query(
        `SELECT id, teacher_id, name, launch_at
           FROM mcq_studio_question_folders
          WHERE (LOWER(id) = LOWER($1) OR LOWER(id) = LOWER(regexp_replace($1, '^t-', '', 'i')) OR LOWER(share_slug) = LOWER($1) OR LOWER(share_slug) = LOWER(regexp_replace($1, '^t-', '', 'i')))
          LIMIT 1`,
        [id],
      );
      if (!folderRows[0]) throw new HttpError(404, 'Test series not found.', 'NOT_FOUND');
      if (folderRows[0].launch_at) {
        const launchMs = new Date(String(folderRows[0].launch_at)).getTime();
        if (Number.isFinite(launchMs) && launchMs > Date.now()) {
          throw new HttpError(403, 'This test has not launched yet.', 'TEST_NOT_LAUNCHED_YET');
        }
      }
      isBankFolderTest = true;
      resolvedTestId = String(folderRows[0].id);
      tsTeacherId = String(folderRows[0].teacher_id ?? '');
    }

    if (isBankFolderTest) {
      const bankRes = await database.query(
        'SELECT id, correct_index, explanation, points, negative_marks FROM mcq_studio_bank_questions WHERE folder_id = $1 ORDER BY created_at ASC LIMIT 500',
        [resolvedTestId],
      );
      qRows = bankRes.rows;
      if (qRows[0]) {
        marksPerQuestion = Number(qRows[0].points ?? 1);
        negativeMarks = Number(qRows[0].negative_marks ?? 0);
      }
    } else {
      const sessionQRes = await database.query(
        'SELECT id, correct_index, explanation FROM mcq_studio_questions WHERE session_id = $1 AND is_active = true ORDER BY order_index ASC',
        [String(tsRows[0].session_id)],
      );
      qRows = sessionQRes.rows;
    }

    if (qRows.length === 0) {
      throw new HttpError(400, 'This test has no questions yet and cannot be submitted.', 'EMPTY_TEST');
    }

    let updatedStudent: McqStudentAccount | null = null;
    let isPaidAttempt = false;
    let academyShareCreditedPaise = 0;

    if (mcqStudent) {
      if (mcqStudent.hasActivePass) {
        isPaidAttempt = true;
        updatedStudent = mcqStudent;
      } else if (mcqStudent.freeTestsRemaining > 0) {
        const decRes = await database.query(
          `UPDATE mcq_studio_students
              SET free_tests_remaining = GREATEST(0, free_tests_remaining - 1),
                  updated_at = NOW()
            WHERE id = $1 AND free_tests_remaining > 0
            RETURNING *`,
          [mcqStudent.id],
        );
        if (!decRes.rows[0]) {
          throw new HttpError(
            402,
            `Your ${MCQ_STUDENT_FREE_TESTS} free tests are used up. Recharge ₹${MCQ_STUDENT_MONTHLY_PASS_INR}/month Student Test Pass to continue.`,
            'STUDENT_PASS_REQUIRED',
          );
        }
        updatedStudent = mapStudentRow(decRes.rows[0]);
      } else {
        throw new HttpError(
          402,
          `Your ${MCQ_STUDENT_FREE_TESTS} free tests are used up. Recharge ₹${MCQ_STUDENT_MONTHLY_PASS_INR}/month Student Test Pass to continue.`,
          'STUDENT_PASS_REQUIRED',
        );
      }
    }

    let correctCount = 0;
    let wrongCount = 0;
    let skippedCount = 0;
    let rawMarksObtained = 0;
    let rawMaxMarks = 0;
    const breakdown = qRows.map((r) => {
      const qId = String(r.id);
      const correctIndex = Number(r.correct_index);
      const qMarks = isBankFolderTest ? Number(r.points ?? 1) : marksPerQuestion;
      const qNeg = isBankFolderTest ? Number(r.negative_marks ?? 0) : negativeMarks;
      rawMaxMarks += qMarks;
      const selectedIndex = data.answers[qId] !== undefined ? Number(data.answers[qId]) : null;
      const isCorrect = selectedIndex !== null && selectedIndex === correctIndex;
      if (selectedIndex === null) {
        skippedCount += 1;
      } else if (isCorrect) {
        correctCount += 1;
        rawMarksObtained += qMarks;
      } else {
        wrongCount += 1;
        rawMarksObtained -= qNeg;
      }
      return {
        questionId: qId,
        selectedIndex,
        correctIndex,
        isCorrect,
        explanation: String(r.explanation ?? ''),
      };
    });

    const score = correctCount;
    const total = qRows.length;
    const marksObtained = Math.round(rawMarksObtained * 100) / 100;
    const maxMarks = Math.round(rawMaxMarks * 100) / 100;
    const percentage = maxMarks > 0 ? Math.max(0, Math.round((marksObtained / maxMarks) * 100)) : 0;
    const attemptedCount = correctCount + wrongCount;
    const accuracy = attemptedCount > 0 ? Math.round((correctCount / attemptedCount) * 100) : 0;
    const timeTakenSeconds = Number(data.timeTakenSeconds ?? 0);

    if (mcqStudent && tsTeacherId) {
      // Atomically deduplicate Wallet 2 academy share + record ledger inside a single transaction
      if (isPaidAttempt) {
        await ensureWallet(tsTeacherId);
      }
      academyShareCreditedPaise = await withMcqTx(database, async (tx) => {
        let credited = 0;
        if (isPaidAttempt) {
          await tx.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`w2_share:${mcqStudent.id}:${resolvedTestId}`]);
          const priorCredit = await tx.query(
            `SELECT id FROM mcq_studio_student_test_ledger
              WHERE student_id = $1 AND test_series_id = $2 AND academy_share_paise > 0
                AND created_at > NOW() - INTERVAL '30 days'
              LIMIT 1`,
            [mcqStudent.id, resolvedTestId],
          );
          if (!priorCredit.rows[0]) {
            credited = MCQ_STUDENT_ACADEMY_SHARE_PER_TEST_PAISE;
            await tx.query(
              `UPDATE mcq_studio_wallets
                  SET wallet2_test_paise = wallet2_test_paise + $2,
                      updated_at = NOW()
                WHERE user_id = $1`,
              [tsTeacherId, credited],
            );
          }
        }
        await tx.query(
          `INSERT INTO mcq_studio_student_test_ledger (
             id, student_id, student_name, test_series_id, teacher_id,
             is_free_trial, academy_share_paise, score, total_questions, percentage, time_taken_seconds,
             marks_obtained, max_marks, correct_count, wrong_count, skipped_count
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
          [
            `mcql-${randomUUID().slice(0, 12)}`,
            mcqStudent.id,
            mcqStudent.fullName || 'Student',
            resolvedTestId,
            tsTeacherId,
            !isPaidAttempt,
            credited,
            score,
            total,
            percentage,
            timeTakenSeconds,
            marksObtained,
            maxMarks,
            correctCount,
            wrongCount,
            skippedCount,
          ],
        );
        return credited;
      });
    }

    const lb = await fetchTestLeaderboard(resolvedTestId, mcqStudent?.id).catch(() => ({
      rank: null,
      totalParticipants: 0,
      percentile: null,
      leaderboard: [],
    }));

    response.json({
      result: {
        score,
        total,
        marksObtained,
        maxMarks,
        marksPerQuestion,
        negativeMarks,
        percentage,
        correctCount,
        wrongCount,
        skippedCount,
        accuracy,
        timeTakenSeconds,
        rank: lb.rank,
        totalParticipants: lb.totalParticipants,
        percentile: lb.percentile,
        leaderboard: lb.leaderboard,
        breakdown,
      },
      student: updatedStudent,
      isPaidAttempt,
      academyShareCreditedPaise,
    });
  }));

  // -------------------------------------------------------------------------
  // CLOUD VIDEO STORAGE & COMPRESSED RECORDINGS
  // -------------------------------------------------------------------------

  router.post('/mcq-studio/storage/order', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const data = parseBody(storageOrderSchema, request);
    const pack = MCQ_STORAGE_PACKS.find((p) => p.code === data.packCode);
    if (!pack) throw new HttpError(400, 'Invalid storage pack.', 'INVALID_PACK');

    await ensureWallet(user.id);
    const orderId = `mcqs-${randomUUID().slice(0, 12)}`;
    const inserted = await withMcqTx(database, async (tx) => {
      await assertUtrUniqueInTx(tx, data.utrNumber);
      return tx.query(
        `INSERT INTO mcq_studio_storage_orders (id, teacher_id, pack_code, gb, bytes, amount_paise, utr_number, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,'pending_verification')
         RETURNING *`,
        [orderId, user.id, pack.code, pack.gb, pack.bytes, pack.amountPaise, data.utrNumber],
      );
    });

    response.status(201).json({
      order: mapStorageOrderRow(inserted.rows[0]),
      message: `Cloud Storage order (${pack.gb} GB) submitted. Quota unlocks automatically once Super Admin verifies UTR.`,
    });
  }));

  router.get('/mcq-studio/recordings', requireMcqTeacher, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const { rows } = await database.query(
      `SELECT * FROM mcq_studio_recordings WHERE teacher_id = $1 AND status = 'active' ORDER BY created_at DESC LIMIT 60`,
      [user.id],
    );
    response.set('Cache-Control', 'no-store').json({
      recordings: rows.map(mapRecordingRow),
    });
  }));

  router.post(
    '/mcq-studio/recordings',
    requireMcqTeacher,
    writeLimiter,
    express.raw({ type: ['video/webm', 'video/mp4', 'application/octet-stream'], limit: '180mb' }),
    asyncRoute(async (request, response) => {
      const user = userOf(request);
      const buffer = Buffer.isBuffer(request.body) ? request.body : Buffer.alloc(0);
      if (buffer.length === 0) {
        throw new HttpError(400, 'Video file body is empty.', 'EMPTY_VIDEO');
      }
      if (buffer.length > MAX_CLOUD_VIDEO_BYTES) {
        throw new HttpError(413, 'Compressed recording exceeds the 180 MB single-video limit.', 'VIDEO_TOO_LARGE');
      }

      const wallet = await ensureWallet(user.id);
      if (wallet.storageQuotaBytes <= 0) {
        throw new HttpError(
          402,
          'Cloud Storage is not active on your account. Buy a 10 GB / 50 GB Cloud Storage pack or save locally for free.',
          'STORAGE_REQUIRED',
        );
      }
      if (wallet.storageUsedBytes + buffer.length > wallet.storageQuotaBytes) {
        throw new HttpError(
          402,
          'Not enough Cloud Storage quota remaining. Upgrade your Cloud Storage pack or archive old recordings.',
          'STORAGE_QUOTA_EXCEEDED',
        );
      }

      const safeDecodeHeader = (val: unknown, fallback: string): string => {
        const raw = String(val ?? fallback);
        try {
          return decodeURIComponent(raw);
        } catch {
          return raw;
        }
      };
      const rawTitle = safeDecodeHeader(request.headers['x-recording-title'], 'Recorded MCQ Class').trim().slice(0, 160);
      const title = rawTitle.length >= 2 ? rawTitle : 'Recorded MCQ Class';
      const rawSubject = safeDecodeHeader(request.headers['x-recording-subject'], 'General').trim().slice(0, 80);
      const subject = rawSubject.length >= 2 ? rawSubject : 'General';
      const sessionIdHeader = String(request.headers['x-recording-session-id'] ?? '').trim();
      const sessionId = sessionIdHeader && UUID_OR_ID.test(sessionIdHeader) ? sessionIdHeader : null;
      const durationSeconds = Math.max(0, Math.min(86_400, Math.round(Number(request.headers['x-recording-duration'] ?? 0) || 0)));
      const originalSizeBytes = Math.max(buffer.length, Math.round(Number(request.headers['x-recording-original-bytes'] ?? buffer.length) || buffer.length));
      const preset = String(request.headers['x-recording-preset'] ?? 'auto-vp9-450k').trim().slice(0, 60) || 'auto-vp9-450k';
      const isPublic = String(request.headers['x-recording-public'] ?? 'true').toLowerCase() !== 'false';
      const rawContentType = String(request.headers['content-type'] ?? 'video/webm').split(';')[0].trim().toLowerCase();
      const mimeType = rawContentType === 'video/mp4' ? 'video/mp4' : 'video/webm';
      const ext = mimeType === 'video/mp4' ? 'mp4' : 'webm';

      const recordingId = `mcqv-${randomUUID().slice(0, 12)}`;
      const storageKey = `${recordingId}-${randomUUID().slice(0, 8)}.${ext}`;
      const dir = recordingsDir();
      await fs.mkdir(dir, { recursive: true });
      const filePath = path.join(dir, storageKey);
      await fs.writeFile(filePath, buffer);

      try {
        const inserted = await database.query(
          `INSERT INTO mcq_studio_recordings (
             id, teacher_id, teacher_name, session_id, title, subject, storage_key, mime_type,
             size_bytes, original_size_bytes, duration_seconds, compression_preset, is_public, status
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,'active')
           RETURNING *`,
          [
            recordingId,
            user.id,
            user.name || 'Educator',
            sessionId,
            title,
            subject,
            storageKey,
            mimeType,
            buffer.length,
            originalSizeBytes,
            durationSeconds,
            preset,
            isPublic,
          ],
        );
        const quotaRes = await database.query(
          `UPDATE mcq_studio_wallets
              SET storage_used_bytes = storage_used_bytes + $2, updated_at = NOW()
            WHERE user_id = $1 AND storage_used_bytes + $2 <= storage_quota_bytes
            RETURNING user_id`,
          [user.id, buffer.length],
        );
        if (quotaRes.rowCount === 0) {
          await database.query(`DELETE FROM mcq_studio_recordings WHERE id = $1`, [recordingId]).catch(() => undefined);
          throw new HttpError(
            402,
            'Not enough Cloud Storage quota remaining. Upgrade your Cloud Storage pack or archive old recordings.',
            'STORAGE_QUOTA_EXCEEDED',
          );
        }
        response.status(201).json({
          recording: mapRecordingRow(inserted.rows[0]),
          wallet: await ensureWallet(user.id),
          message: 'Compressed recording uploaded to Cloud Storage! Students can replay it anytime.',
        });
      } catch (dbErr) {
        await fs.unlink(filePath).catch(() => undefined);
        throw dbErr;
      }
    }),
  );

  router.patch('/mcq-studio/recordings/:id', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Recording not found.', 'NOT_FOUND');
    const user = userOf(request);
    const data = parseBody(recordingPatchSchema, request);

    const { rows } = await database.query('SELECT * FROM mcq_studio_recordings WHERE id = $1 LIMIT 1', [id]);
    const rec = rows[0];
    if (!rec) throw new HttpError(404, 'Recording not found.', 'NOT_FOUND');
    if (String(rec.teacher_id) !== user.id && !user.isSuperAdmin) {
      throw new HttpError(403, 'Only the owner can update this recording.', 'FORBIDDEN');
    }

    const nextTitle = data.title ?? String(rec.title);
    const nextSubject = data.subject ?? String(rec.subject ?? 'General');
    const nextPublic = data.isPublic !== undefined ? data.isPublic : Boolean(rec.is_public);
    const prevStatus = String(rec.status);
    const nextStatus = data.status ?? prevStatus;
    if (prevStatus === 'archived' && nextStatus === 'active') {
      throw new HttpError(400, 'Archived recordings cannot be restored because the media file has been removed.', 'CANNOT_RESTORE');
    }

    const isArchiving = prevStatus === 'active' && nextStatus === 'archived';
    const updated = isArchiving
      ? await database.query(
          `UPDATE mcq_studio_recordings
              SET title = $2, subject = $3, is_public = $4, status = 'archived', updated_at = NOW()
            WHERE id = $1 AND status = 'active'
            RETURNING *`,
          [id, nextTitle, nextSubject, nextPublic],
        )
      : await database.query(
          `UPDATE mcq_studio_recordings
              SET title = $2, subject = $3, is_public = $4, status = $5, updated_at = NOW()
            WHERE id = $1
            RETURNING *`,
          [id, nextTitle, nextSubject, nextPublic, nextStatus],
        );

    if (isArchiving && updated.rows[0]) {
      const sizeBytes = Number(rec.size_bytes ?? 0);
      await database.query(
        `UPDATE mcq_studio_wallets SET storage_used_bytes = GREATEST(0, storage_used_bytes - $2), updated_at = NOW() WHERE user_id = $1`,
        [String(rec.teacher_id), sizeBytes],
      );
      const filePath = path.join(recordingsDir(), path.basename(String(rec.storage_key)));
      await fs.unlink(filePath).catch(() => undefined);
    }

    const finalRow = updated.rows[0] ?? rec;

    response.json({
      recording: mapRecordingRow(finalRow),
      wallet: await ensureWallet(String(rec.teacher_id)),
    });
  }));

  // -------------------------------------------------------------------------
  // SUPER ADMIN MCQCAST OPS ROUTES
  // -------------------------------------------------------------------------

  const superAdminGuard = [requireAuth, requireRoles('official'), requireSuperAdmin];

  router.get('/admin/mcq-studio/overview', ...superAdminGuard, asyncRoute(async (_request, response) => {
    const safeQuery = (sql: string) => database.query(sql).catch(() => ({ rows: [] as Record<string, unknown>[] }));

    const [
      statsRes,
      teachersRes,
      rechargesRes,
      storageRes,
      payoutsRes,
      studentPassRes,
      channelsRes,
      sessionsRes,
      testSeriesRes,
      foldersRes,
      recordingsRes,
      pdfMartRes,
      pdfPurchasesRes,
      lmsBatchesRes,
      studentsRes,
      recentAttemptsRes,
      questionReportsRes,
    ] = await Promise.all([
      database.query(`
        SELECT
          (SELECT count(*)::int FROM mcq_studio_teachers WHERE status = 'pending_approval') AS pending_teachers_count,
          (SELECT count(*)::int FROM mcq_studio_teachers WHERE status = 'approved') AS approved_teachers_count,
          (SELECT count(*)::int FROM mcq_studio_channels WHERE is_public = true) AS channels_count,
          (SELECT count(*)::int FROM mcq_studio_channels) AS total_channels_count,
          (SELECT count(*)::int FROM mcq_studio_sessions) AS sessions_count,
          (SELECT count(*)::int FROM mcq_studio_sessions WHERE status = 'live') AS live_sessions_count,
          (SELECT count(*)::int FROM mcq_studio_recordings WHERE status = 'active') AS recordings_count,
          (SELECT COALESCE(SUM(size_bytes), 0)::bigint FROM mcq_studio_recordings WHERE status = 'active') AS total_storage_bytes,
          (SELECT count(*)::int FROM mcq_studio_student_pass_orders WHERE status = 'pending_verification') AS pending_student_passes_count,
          (SELECT count(*)::int FROM mcq_studio_students) AS students_count,
          (SELECT count(*)::int FROM mcq_studio_students WHERE pass_expires_at > NOW()) AS active_pass_students_count,
          (SELECT count(*)::int FROM mcq_studio_test_series) AS test_series_count,
          (SELECT count(*)::int FROM mcq_studio_test_series WHERE is_published = true) AS published_test_series_count,
          (SELECT count(*)::int FROM mcq_studio_question_folders) AS question_folders_count,
          (SELECT count(*)::int FROM mcq_studio_bank_questions) AS bank_questions_count,
          (SELECT count(*)::int FROM mcq_studio_pdf_mart WHERE is_active = true) AS pdf_mart_count,
          (SELECT count(*)::int FROM mcq_studio_pdf_purchases WHERE status = 'verified') AS pdf_purchases_count,
          (SELECT COALESCE(SUM(amount_paise), 0)::bigint FROM mcq_studio_pdf_purchases WHERE status = 'verified') AS pdf_revenue_paise,
          (SELECT count(*)::int FROM mcq_studio_lms_batches) AS lms_batches_count,
          (SELECT count(*)::int FROM mcq_studio_lms_enrollments WHERE status = 'approved') AS lms_enrollments_count,
          (SELECT count(*)::int FROM mcq_studio_student_test_ledger) AS total_attempts_count,
          (SELECT count(*)::int FROM mcq_studio_question_reports WHERE status = 'open') AS open_question_reports_count,
          (SELECT COALESCE(SUM(amount_paise), 0)::bigint FROM mcq_studio_recharge_orders WHERE status = 'approved') AS approved_recharge_paise,
          (SELECT COALESCE(SUM(amount_paise), 0)::bigint FROM mcq_studio_storage_orders WHERE status = 'approved') AS approved_storage_paise,
          (SELECT COALESCE(SUM(amount_paise), 0)::bigint FROM mcq_studio_student_pass_orders WHERE status = 'approved') AS approved_pass_paise,
          (SELECT COALESCE(SUM(amount_paise), 0)::bigint FROM mcq_studio_payout_requests WHERE status = 'paid') AS total_paid_out_paise
      `),
      database.query(`
        SELECT *
          FROM mcq_studio_teachers
         ORDER BY CASE WHEN status = 'pending_approval' THEN 0 WHEN status = 'approved' THEN 1 ELSE 2 END, created_at DESC
         LIMIT 150
      `),
      database.query(`
        SELECT r.*,
               COALESCE(t.full_name, u.display_name, u.login_id, r.teacher_id) AS teacher_name,
               COALESCE(t.email, u.contact_email) AS teacher_email
          FROM mcq_studio_recharge_orders r
          LEFT JOIN mcq_studio_teachers t ON t.id = r.teacher_id
          LEFT JOIN users u ON u.id = r.teacher_id
         ORDER BY CASE WHEN r.status = 'pending_verification' THEN 0 ELSE 1 END, r.created_at DESC
         LIMIT 150
      `),
      database.query(`
        SELECT s.*,
               COALESCE(t.full_name, u.display_name, u.login_id, s.teacher_id) AS teacher_name,
               COALESCE(t.email, u.contact_email) AS teacher_email
          FROM mcq_studio_storage_orders s
          LEFT JOIN mcq_studio_teachers t ON t.id = s.teacher_id
          LEFT JOIN users u ON u.id = s.teacher_id
         ORDER BY CASE WHEN s.status = 'pending_verification' THEN 0 ELSE 1 END, s.created_at DESC
         LIMIT 150
      `),
      database.query(`
        SELECT p.*,
               COALESCE(t.full_name, u.display_name, u.login_id, p.teacher_id) AS teacher_name,
               COALESCE(t.email, u.contact_email) AS teacher_email
          FROM mcq_studio_payout_requests p
          LEFT JOIN mcq_studio_teachers t ON t.id = p.teacher_id
          LEFT JOIN users u ON u.id = p.teacher_id
         ORDER BY CASE WHEN p.status IN ('pending', 'approved') THEN 0 ELSE 1 END, p.created_at DESC
         LIMIT 150
      `),
      database.query(`
        SELECT o.*,
               st.full_name AS student_name,
               st.email AS student_email
          FROM mcq_studio_student_pass_orders o
          LEFT JOIN mcq_studio_students st ON st.id = o.student_id
         ORDER BY CASE WHEN o.status = 'pending_verification' THEN 0 ELSE 1 END, o.created_at DESC
         LIMIT 150
      `),
      safeQuery(`
        SELECT c.user_id, c.handle, c.channel_name, c.tagline, c.is_public, c.youtube_channel_url, c.created_at,
               COALESCE(t.full_name, u.display_name, u.login_id, c.user_id) AS teacher_name,
               COALESCE(t.email, u.contact_email) AS teacher_email,
               COALESCE(w.credits_seconds, COALESCE(w.credits_minutes, 0) * 60, 0)::bigint AS credits_seconds,
               COALESCE(w.earnings_paise, 0)::bigint AS earnings_paise,
               COALESCE(w.paid_out_paise, 0)::bigint AS paid_out_paise,
               COALESCE(w.free_trials_remaining, 0)::int AS free_trials_remaining,
               COALESCE(w.total_sessions_completed, 0)::int AS total_sessions_completed,
               (SELECT count(*)::int FROM mcq_studio_channel_followers f WHERE f.channel_user_id = c.user_id AND f.status = 'following') AS followers_count,
               (SELECT count(*)::int FROM mcq_studio_sessions s WHERE s.teacher_id = c.user_id) AS sessions_count,
               (SELECT count(*)::int FROM mcq_studio_recordings r WHERE r.teacher_id = c.user_id AND r.status = 'active') AS recordings_count
          FROM mcq_studio_channels c
          LEFT JOIN mcq_studio_wallets w ON w.user_id = c.user_id
          LEFT JOIN mcq_studio_teachers t ON t.id = c.user_id
          LEFT JOIN users u ON u.id = c.user_id
         ORDER BY c.created_at DESC
         LIMIT 150
      `),
      safeQuery(`
        SELECT s.id, s.teacher_id, s.teacher_name, s.title, s.subject, s.status, s.is_free_trial,
               s.max_duration_minutes, s.youtube_video_id, s.started_at, s.ended_at, s.created_at,
               (SELECT count(*)::int FROM mcq_studio_questions q WHERE q.session_id = s.id AND q.is_active = true) AS questions_count,
               (SELECT count(*)::int FROM mcq_studio_notes n WHERE n.session_id = s.id) AS notes_count
          FROM mcq_studio_sessions s
         ORDER BY CASE WHEN s.status = 'live' THEN 0 ELSE 1 END, s.created_at DESC
         LIMIT 150
      `),
      safeQuery(`
        SELECT ts.id, ts.session_id, ts.teacher_id, ts.teacher_name, ts.title, ts.subject,
               ts.question_count, ts.price_paise, ts.platform_commission_percent, ts.is_published, ts.created_at,
               (SELECT count(*)::int FROM mcq_studio_student_test_ledger l WHERE l.test_series_id = ts.id) AS attempts_count
          FROM mcq_studio_test_series ts
         ORDER BY ts.created_at DESC
         LIMIT 150
      `),
      safeQuery(`
        SELECT f.id, f.teacher_id, f.name, f.subject, f.description, f.created_at,
               COALESCE(t.full_name, u.display_name, u.login_id, f.teacher_id) AS teacher_name,
               (SELECT count(*)::int FROM mcq_studio_bank_questions bq WHERE bq.folder_id = f.id) AS questions_count
          FROM mcq_studio_question_folders f
          LEFT JOIN mcq_studio_teachers t ON t.id = f.teacher_id
          LEFT JOIN users u ON u.id = f.teacher_id
         ORDER BY f.created_at DESC
         LIMIT 150
      `),
      safeQuery(`
        SELECT r.id, r.teacher_id, r.teacher_name, r.session_id, r.title, r.subject,
               r.size_bytes, r.original_size_bytes, r.duration_seconds, r.compression_preset,
               r.is_public, r.status, r.created_at
          FROM mcq_studio_recordings r
         ORDER BY r.created_at DESC
         LIMIT 150
      `),
      safeQuery(`
        SELECT p.id, p.teacher_id, p.title, p.subject, p.default_price_paise, p.platform_commission_percent,
               p.is_active, p.created_at,
               COALESCE(t.full_name, u.display_name, u.login_id, p.teacher_id) AS teacher_name,
               (SELECT count(*)::int FROM mcq_studio_pdf_purchases pur WHERE pur.pdf_id = p.id AND pur.status = 'verified') AS sales_count,
               (SELECT COALESCE(SUM(pur.amount_paise), 0)::bigint FROM mcq_studio_pdf_purchases pur WHERE pur.pdf_id = p.id AND pur.status = 'verified') AS sales_paise
          FROM mcq_studio_pdf_mart p
          LEFT JOIN mcq_studio_teachers t ON t.id = p.teacher_id
          LEFT JOIN users u ON u.id = p.teacher_id
         ORDER BY p.created_at DESC
         LIMIT 150
      `),
      safeQuery(`
        SELECT pur.id, pur.pdf_id, pur.teacher_id, pur.student_name, pur.student_email,
               pur.amount_paise, pur.platform_fee_paise, pur.creator_share_paise,
               pur.gateway, pur.utr_number, pur.status, pur.created_at,
               COALESCE(p.title, pur.pdf_id) AS pdf_title,
               COALESCE(t.full_name, pur.teacher_id) AS teacher_name
          FROM mcq_studio_pdf_purchases pur
          LEFT JOIN mcq_studio_pdf_mart p ON p.id = pur.pdf_id
          LEFT JOIN mcq_studio_teachers t ON t.id = pur.teacher_id
         ORDER BY pur.created_at DESC
         LIMIT 150
      `),
      safeQuery(`
        SELECT b.id, b.teacher_id, b.teacher_name, b.title, b.subject, b.exam_category,
               b.price_paise, b.validity_days, b.max_students, b.status, b.created_at,
               (SELECT count(*)::int FROM mcq_studio_lms_enrollments e WHERE e.batch_id = b.id AND e.status = 'approved') AS enrolled_count,
               (SELECT count(*)::int FROM mcq_studio_lms_enrollments e WHERE e.batch_id = b.id AND e.status = 'pending') AS pending_enrollments_count
          FROM mcq_studio_lms_batches b
         ORDER BY b.created_at DESC
         LIMIT 150
      `),
      safeQuery(`
        SELECT st.id, st.full_name, st.email, st.free_tests_remaining, st.pass_expires_at, st.created_at,
               (SELECT count(*)::int FROM mcq_studio_student_test_ledger l WHERE l.student_id = st.id) AS attempts_count,
               (SELECT count(*)::int FROM mcq_studio_pdf_purchases pur WHERE pur.student_id = st.id AND pur.status = 'verified') AS pdf_purchases_count
          FROM mcq_studio_students st
         ORDER BY st.created_at DESC
         LIMIT 150
      `),
      safeQuery(`
        SELECT l.id, l.student_id, l.test_series_id, l.teacher_id, l.is_free_trial, l.academy_share_paise, l.created_at,
               COALESCE(st.full_name, l.student_id) AS student_name,
               st.email AS student_email,
               COALESCE(ts.title, l.test_series_id) AS test_title,
               ts.subject AS test_subject,
               COALESCE(ts.teacher_name, l.teacher_id) AS teacher_name
          FROM mcq_studio_student_test_ledger l
          LEFT JOIN mcq_studio_students st ON st.id = l.student_id
          LEFT JOIN mcq_studio_test_series ts ON ts.id = l.test_series_id
         ORDER BY l.created_at DESC
         LIMIT 150
      `),
      safeQuery(`
        SELECT qr.id, qr.teacher_id, qr.test_id, qr.question_number, qr.reason, qr.details,
               qr.reporter_name, qr.status, qr.resolved_at, qr.created_at,
               COALESCE(ts.title, qr.test_id) AS test_title,
               COALESCE(t.full_name, ts.teacher_name, qr.teacher_id) AS teacher_name
          FROM mcq_studio_question_reports qr
          LEFT JOIN mcq_studio_test_series ts ON ts.id = qr.test_id
          LEFT JOIN mcq_studio_teachers t ON t.id = qr.teacher_id
         ORDER BY CASE WHEN qr.status = 'open' THEN 0 ELSE 1 END, qr.created_at DESC
         LIMIT 150
      `),
    ]);

    const st = statsRes.rows[0] ?? {};
    response.set('Cache-Control', 'no-store').json({
      stats: {
        pendingTeachersCount: Number(st.pending_teachers_count ?? 0),
        approvedTeachersCount: Number(st.approved_teachers_count ?? 0),
        channelsCount: Number(st.channels_count ?? 0),
        totalChannelsCount: Number(st.total_channels_count ?? 0),
        sessionsCount: Number(st.sessions_count ?? 0),
        liveSessionsCount: Number(st.live_sessions_count ?? 0),
        recordingsCount: Number(st.recordings_count ?? 0),
        totalStorageBytes: Number(st.total_storage_bytes ?? 0),
        pendingStudentPassesCount: Number(st.pending_student_passes_count ?? 0),
        studentsCount: Number(st.students_count ?? 0),
        activePassStudentsCount: Number(st.active_pass_students_count ?? 0),
        testSeriesCount: Number(st.test_series_count ?? 0),
        publishedTestSeriesCount: Number(st.published_test_series_count ?? 0),
        questionFoldersCount: Number(st.question_folders_count ?? 0),
        bankQuestionsCount: Number(st.bank_questions_count ?? 0),
        pdfMartCount: Number(st.pdf_mart_count ?? 0),
        pdfPurchasesCount: Number(st.pdf_purchases_count ?? 0),
        pdfRevenuePaise: Number(st.pdf_revenue_paise ?? 0),
        lmsBatchesCount: Number(st.lms_batches_count ?? 0),
        lmsEnrollmentsCount: Number(st.lms_enrollments_count ?? 0),
        totalAttemptsCount: Number(st.total_attempts_count ?? 0),
        openQuestionReportsCount: Number(st.open_question_reports_count ?? 0),
        approvedRechargePaise: Number(st.approved_recharge_paise ?? 0),
        approvedStoragePaise: Number(st.approved_storage_paise ?? 0),
        approvedPassPaise: Number(st.approved_pass_paise ?? 0),
        totalPaidOutPaise: Number(st.total_paid_out_paise ?? 0),
      },
      teachers: teachersRes.rows.map(mapTeacherRow),
      recharges: rechargesRes.rows.map((r) => ({
        id: String(r.id),
        teacherId: String(r.teacher_id),
        teacherName: String(r.teacher_name ?? r.teacher_id),
        teacherEmail: r.teacher_email ? String(r.teacher_email) : null,
        packCode: String(r.pack_code),
        hours: Number(r.hours ?? 0),
        seconds: Number(r.minutes ?? 0) * 60,
        amountPaise: Number(r.amount_paise ?? 0),
        utrNumber: r.utr_number ? String(r.utr_number) : null,
        status: String(r.status),
        createdAt: iso(r.created_at) ?? '',
      })),
      storageOrders: storageRes.rows.map((s) => ({
        ...mapStorageOrderRow(s),
        teacherId: String(s.teacher_id),
        teacherName: String(s.teacher_name ?? s.teacher_id),
        teacherEmail: s.teacher_email ? String(s.teacher_email) : null,
      })),
      payouts: payoutsRes.rows.map((p) => ({
        ...mapPayoutRow(p),
        teacherName: String(p.teacher_name ?? p.teacher_id),
        teacherEmail: p.teacher_email ? String(p.teacher_email) : null,
      })),
      studentPassOrders: studentPassRes.rows.map((o) => ({
        ...mapStudentPassOrderRow(o),
        studentName: String(o.student_name ?? 'Student'),
        studentEmail: o.student_email ? String(o.student_email) : null,
      })),
      channels: channelsRes.rows.map((c) => ({
        userId: String(c.user_id),
        handle: String(c.handle ?? ''),
        channelName: String(c.channel_name ?? ''),
        tagline: String(c.tagline ?? ''),
        isPublic: Boolean(c.is_public),
        youtubeChannelUrl: c.youtube_channel_url ? String(c.youtube_channel_url) : null,
        teacherName: String(c.teacher_name ?? c.user_id),
        teacherEmail: c.teacher_email ? String(c.teacher_email) : null,
        creditsSeconds: Number(c.credits_seconds ?? 0),
        earningsPaise: Number(c.earnings_paise ?? 0),
        paidOutPaise: Number(c.paid_out_paise ?? 0),
        freeTrialsRemaining: Number(c.free_trials_remaining ?? 0),
        totalSessionsCompleted: Number(c.total_sessions_completed ?? 0),
        followersCount: Number(c.followers_count ?? 0),
        sessionsCount: Number(c.sessions_count ?? 0),
        recordingsCount: Number(c.recordings_count ?? 0),
        createdAt: iso(c.created_at) ?? '',
      })),
      sessions: sessionsRes.rows.map((s) => ({
        id: String(s.id),
        teacherId: String(s.teacher_id),
        teacherName: String(s.teacher_name ?? s.teacher_id),
        title: String(s.title ?? ''),
        subject: String(s.subject ?? ''),
        status: String(s.status ?? 'draft'),
        isFreeTrial: Boolean(s.is_free_trial),
        maxDurationMinutes: Number(s.max_duration_minutes ?? 0),
        youtubeVideoId: s.youtube_video_id ? String(s.youtube_video_id) : null,
        questionsCount: Number(s.questions_count ?? 0),
        notesCount: Number(s.notes_count ?? 0),
        startedAt: iso(s.started_at),
        endedAt: iso(s.ended_at),
        createdAt: iso(s.created_at) ?? '',
      })),
      testSeries: testSeriesRes.rows.map((ts) => ({
        id: String(ts.id),
        sessionId: ts.session_id ? String(ts.session_id) : null,
        teacherId: String(ts.teacher_id),
        teacherName: String(ts.teacher_name ?? ts.teacher_id),
        title: String(ts.title ?? ''),
        subject: String(ts.subject ?? ''),
        questionCount: Number(ts.question_count ?? 0),
        pricePaise: Number(ts.price_paise ?? 0),
        commissionPercent: Number(ts.platform_commission_percent ?? 10),
        isPublished: Boolean(ts.is_published),
        attemptsCount: Number(ts.attempts_count ?? 0),
        createdAt: iso(ts.created_at) ?? '',
      })),
      questionFolders: foldersRes.rows.map((f) => ({
        id: String(f.id),
        teacherId: String(f.teacher_id),
        teacherName: String(f.teacher_name ?? f.teacher_id),
        name: String(f.name ?? ''),
        subject: String(f.subject ?? ''),
        description: String(f.description ?? ''),
        questionsCount: Number(f.questions_count ?? 0),
        createdAt: iso(f.created_at) ?? '',
      })),
      recordings: recordingsRes.rows.map((r) => ({
        id: String(r.id),
        teacherId: String(r.teacher_id),
        teacherName: String(r.teacher_name ?? r.teacher_id),
        sessionId: r.session_id ? String(r.session_id) : null,
        title: String(r.title ?? ''),
        subject: String(r.subject ?? ''),
        sizeBytes: Number(r.size_bytes ?? 0),
        originalSizeBytes: Number(r.original_size_bytes ?? 0),
        durationSeconds: Number(r.duration_seconds ?? 0),
        compressionPreset: String(r.compression_preset ?? ''),
        isPublic: Boolean(r.is_public),
        status: String(r.status ?? 'active'),
        createdAt: iso(r.created_at) ?? '',
      })),
      pdfMart: pdfMartRes.rows.map((p) => ({
        id: String(p.id),
        teacherId: String(p.teacher_id),
        teacherName: String(p.teacher_name ?? p.teacher_id),
        title: String(p.title ?? ''),
        subject: String(p.subject ?? ''),
        defaultPricePaise: Number(p.default_price_paise ?? 0),
        commissionPercent: Number(p.platform_commission_percent ?? 10),
        isActive: Boolean(p.is_active),
        salesCount: Number(p.sales_count ?? 0),
        salesPaise: Number(p.sales_paise ?? 0),
        createdAt: iso(p.created_at) ?? '',
      })),
      pdfPurchases: pdfPurchasesRes.rows.map((pur) => ({
        id: String(pur.id),
        pdfId: String(pur.pdf_id),
        pdfTitle: String(pur.pdf_title ?? pur.pdf_id),
        teacherName: String(pur.teacher_name ?? pur.teacher_id),
        studentName: String(pur.student_name ?? 'Student'),
        studentEmail: String(pur.student_email ?? ''),
        amountPaise: Number(pur.amount_paise ?? 0),
        platformFeePaise: Number(pur.platform_fee_paise ?? 0),
        creatorSharePaise: Number(pur.creator_share_paise ?? 0),
        gateway: String(pur.gateway ?? ''),
        utrNumber: pur.utr_number ? String(pur.utr_number) : null,
        status: String(pur.status ?? ''),
        createdAt: iso(pur.created_at) ?? '',
      })),
      lmsBatches: lmsBatchesRes.rows.map((b) => ({
        id: String(b.id),
        teacherId: String(b.teacher_id),
        teacherName: String(b.teacher_name ?? b.teacher_id),
        title: String(b.title ?? ''),
        subject: String(b.subject ?? ''),
        examCategory: String(b.exam_category ?? ''),
        pricePaise: Number(b.price_paise ?? 0),
        validityDays: Number(b.validity_days ?? 0),
        maxStudents: Number(b.max_students ?? 0),
        status: String(b.status ?? 'active'),
        enrolledCount: Number(b.enrolled_count ?? 0),
        pendingEnrollmentsCount: Number(b.pending_enrollments_count ?? 0),
        createdAt: iso(b.created_at) ?? '',
      })),
      students: studentsRes.rows.map((stRow) => ({
        id: String(stRow.id),
        fullName: String(stRow.full_name ?? ''),
        email: String(stRow.email ?? ''),
        freeTestsRemaining: Number(stRow.free_tests_remaining ?? 0),
        passExpiresAt: iso(stRow.pass_expires_at),
        attemptsCount: Number(stRow.attempts_count ?? 0),
        pdfPurchasesCount: Number(stRow.pdf_purchases_count ?? 0),
        createdAt: iso(stRow.created_at) ?? '',
      })),
      recentAttempts: recentAttemptsRes.rows.map((l) => ({
        id: String(l.id),
        studentName: String(l.student_name ?? l.student_id),
        studentEmail: l.student_email ? String(l.student_email) : null,
        testTitle: String(l.test_title ?? l.test_series_id),
        testSubject: l.test_subject ? String(l.test_subject) : '',
        teacherName: String(l.teacher_name ?? l.teacher_id),
        isFreeTrial: Boolean(l.is_free_trial),
        academySharePaise: Number(l.academy_share_paise ?? 0),
        createdAt: iso(l.created_at) ?? '',
      })),
      questionReports: questionReportsRes.rows.map((qr) => ({
        id: String(qr.id),
        testTitle: String(qr.test_title ?? qr.test_id),
        teacherName: String(qr.teacher_name ?? qr.teacher_id),
        questionNumber: Number(qr.question_number ?? 0),
        reason: String(qr.reason ?? ''),
        details: String(qr.details ?? ''),
        reporterName: String(qr.reporter_name ?? 'Student'),
        status: String(qr.status ?? 'open'),
        resolvedAt: iso(qr.resolved_at),
        createdAt: iso(qr.created_at) ?? '',
      })),
    });
  }));

  router.post('/admin/mcq-studio/student-pass-orders/:id/decision', ...superAdminGuard, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Student pass order not found.', 'NOT_FOUND');
    const { decision } = parseBody(adminDecisionSchema, request);

    const { rows } = await database.query('SELECT * FROM mcq_studio_student_pass_orders WHERE id = $1 LIMIT 1', [id]);
    const order = rows[0];
    if (!order) throw new HttpError(404, 'Student pass order not found.', 'NOT_FOUND');
    if (String(order.status) !== 'pending_verification') {
      throw new HttpError(409, `Student pass order is already ${String(order.status)}.`, 'ALREADY_DECIDED');
    }

    const upd = await database.query(
      `UPDATE mcq_studio_student_pass_orders SET status = $2, updated_at = NOW() WHERE id = $1 AND status = 'pending_verification'`,
      [id, decision],
    );
    if (!upd.rowCount) {
      throw new HttpError(409, 'Pass order was already processed.', 'ALREADY_DECIDED');
    }

    if (decision === 'approved') {
      const studentId = String(order.student_id);
      const days = Math.max(1, Number(order.days ?? MCQ_STUDENT_PASS_DAYS));
      await database.query(
        `UPDATE mcq_studio_students
            SET pass_expires_at = GREATEST(COALESCE(pass_expires_at, NOW()), NOW()) + ($2 || ' days')::interval,
                updated_at = NOW()
          WHERE id = $1`,
        [studentId, String(days)],
      );
    }

    response.json({ ok: true, id, status: decision });
  }));

  router.post('/admin/mcq-studio/teachers/:id/decision', ...superAdminGuard, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Teacher request not found.', 'NOT_FOUND');
    const { decision, adminNote } = parseBody(adminTeacherDecisionSchema, request);

    const { rows } = await database.query('SELECT * FROM mcq_studio_teachers WHERE id = $1 LIMIT 1', [id]);
    const existing = rows[0];
    if (!existing) throw new HttpError(404, 'Teacher request not found.', 'NOT_FOUND');

    const updated = await database.query(
      `UPDATE mcq_studio_teachers
          SET status = $2,
              admin_note = $3,
              approved_at = CASE WHEN $2 = 'approved' THEN NOW() ELSE approved_at END,
              updated_at = NOW()
        WHERE id = $1
        RETURNING *`,
      [id, decision, adminNote],
    );
    const teacher = mapTeacherRow(updated.rows[0]);

    if (decision === 'approved') {
      await database.query(
        `UPDATE mcq_studio_channels SET is_public = true, updated_at = NOW() WHERE user_id = $1`,
        [teacher.id],
      ).catch(() => undefined);
    }

    const emailRes = await sendMcqCastEmail({
      to: [teacher.email],
      subject: decision === 'approved'
        ? `Approved! Your MCQCast Educator Account (${teacher.channelName}) is Live`
        : `Update on Your MCQCast Educator Request (${teacher.channelName})`,
      text: decision === 'approved'
        ? `Hi ${teacher.fullName},\n\nGreat news! Your MCQCast Educator account (${teacher.channelName}) has been approved by ELTNOY Super Admin.\n\nSign in at MCQCast to start teaching live with 3 FREE 30-min classes and publish your Channel Page.\n\nPowered by ELTNOY Technology`
        : `Hi ${teacher.fullName},\n\nYour MCQCast Educator request (${teacher.channelName}) was not approved at this time.${adminNote ? `\n\nAdmin Note: ${adminNote}` : ''}\n\nYou can sign in to your MCQCast Teacher Dashboard, update your details, and re-submit for review.\n\nPowered by ELTNOY Technology`,
      html: decision === 'approved'
        ? `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;color:#0f172a">
            <h2 style="color:#059669">Your MCQCast Educator Account is Approved!</h2>
            <p>Hi <strong>${escapeHtml(teacher.fullName)}</strong>, your channel <strong>${escapeHtml(teacher.channelName)}</strong> has been approved by ELTNOY Super Admin.</p>
            <p>Sign in to your MCQCast Teacher Dashboard to go live with your <strong>3 FREE 30-min trial classes</strong>, embed your YouTube Live player, and sell PDF notes.</p>
            <p style="color:#64748b;font-size:12px">MCQCast &middot; Powered by ELTNOY Technology</p>
          </div>`
        : `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;color:#0f172a">
            <h2 style="color:#b91c1c">Update on Your MCQCast Educator Request</h2>
            <p>Hi <strong>${escapeHtml(teacher.fullName)}</strong>, your educator request for <strong>${escapeHtml(teacher.channelName)}</strong> was not approved right now.</p>
            ${adminNote ? `<p style="padding:10px 12px;background:#fef2f2;border-radius:8px;color:#991b1b"><strong>Admin Note:</strong> ${escapeHtml(adminNote)}</p>` : ''}
            <p>You can log in to your MCQCast Teacher Dashboard, update your profile details, and re-submit anytime.</p>
            <p style="color:#64748b;font-size:12px">MCQCast &middot; Powered by ELTNOY Technology</p>
          </div>`,
    });

    response.json({ ok: true, teacher, emailNotified: emailRes.sent });
  }));

  router.post('/admin/mcq-studio/recharges/:id/decision', ...superAdminGuard, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Recharge order not found.', 'NOT_FOUND');
    const { decision } = parseBody(adminDecisionSchema, request);

    const { rows } = await database.query('SELECT * FROM mcq_studio_recharge_orders WHERE id = $1 LIMIT 1', [id]);
    const order = rows[0];
    if (!order) throw new HttpError(404, 'Recharge order not found.', 'NOT_FOUND');
    if (String(order.status) !== 'pending_verification') {
      throw new HttpError(409, `Recharge order is already ${String(order.status)}.`, 'ALREADY_DECIDED');
    }

    const upd = await database.query(
      `UPDATE mcq_studio_recharge_orders SET status = $2, updated_at = NOW() WHERE id = $1 AND status = 'pending_verification'`,
      [id, decision],
    );
    if (!upd.rowCount) {
      throw new HttpError(409, 'Recharge order was already processed.', 'ALREADY_DECIDED');
    }

    if (decision === 'approved') {
      const teacherId = String(order.teacher_id);
      const minutes = Number(order.minutes ?? 0);
      const seconds = minutes * 60;
      await ensureWallet(teacherId);
      await database.query(
        `UPDATE mcq_studio_wallets
            SET credits_minutes = credits_minutes + $2,
                credits_seconds = credits_seconds + $3,
                updated_at = NOW()
          WHERE user_id = $1`,
        [teacherId, minutes, seconds],
      );
    }

    response.json({ ok: true, id, status: decision });
  }));

  router.post('/admin/mcq-studio/storage-orders/:id/decision', ...superAdminGuard, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Storage order not found.', 'NOT_FOUND');
    const { decision } = parseBody(adminDecisionSchema, request);

    const { rows } = await database.query('SELECT * FROM mcq_studio_storage_orders WHERE id = $1 LIMIT 1', [id]);
    const order = rows[0];
    if (!order) throw new HttpError(404, 'Storage order not found.', 'NOT_FOUND');
    if (String(order.status) !== 'pending_verification') {
      throw new HttpError(409, `Storage order is already ${String(order.status)}.`, 'ALREADY_DECIDED');
    }

    const upd = await database.query(
      `UPDATE mcq_studio_storage_orders SET status = $2, updated_at = NOW() WHERE id = $1 AND status = 'pending_verification'`,
      [id, decision],
    );
    if (!upd.rowCount) {
      throw new HttpError(409, 'Storage order was already processed.', 'ALREADY_DECIDED');
    }

    if (decision === 'approved') {
      const teacherId = String(order.teacher_id);
      const bytes = Number(order.bytes ?? 0);
      await ensureWallet(teacherId);
      await database.query(
        `UPDATE mcq_studio_wallets SET storage_quota_bytes = storage_quota_bytes + $2, updated_at = NOW() WHERE user_id = $1`,
        [teacherId, bytes],
      );
    }

    response.json({ ok: true, id, status: decision });
  }));

  router.post('/admin/mcq-studio/payouts/:id/decision', ...superAdminGuard, writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Payout request not found.', 'NOT_FOUND');
    const { decision, adminNote } = parseBody(adminPayoutDecisionSchema, request);

    const { rows } = await database.query('SELECT * FROM mcq_studio_payout_requests WHERE id = $1 LIMIT 1', [id]);
    const payout = rows[0];
    if (!payout) throw new HttpError(404, 'Payout request not found.', 'NOT_FOUND');
    const prevStatus = String(payout.status);
    if (prevStatus === 'paid' || prevStatus === 'rejected') {
      throw new HttpError(409, `Payout request is already ${prevStatus}.`, 'ALREADY_DECIDED');
    }

    const upd = await database.query(
      `UPDATE mcq_studio_payout_requests SET status = $2, admin_note = $3, updated_at = NOW() WHERE id = $1 AND status IN ('pending', 'approved')`,
      [id, decision, adminNote],
    );
    if (!upd.rowCount) {
      throw new HttpError(409, 'Payout request was already finalized.', 'ALREADY_DECIDED');
    }

    if (decision === 'paid') {
      const teacherId = String(payout.teacher_id);
      const amountPaise = Number(payout.amount_paise ?? 0);
      await ensureWallet(teacherId);
      await database.query(
        `UPDATE mcq_studio_wallets SET paid_out_paise = paid_out_paise + $2, updated_at = NOW() WHERE user_id = $1`,
        [teacherId, amountPaise],
      );
    }

    response.json({ ok: true, id, status: decision });
  }));

  // ================= QUESTION BANK (FOLDERS & REUSABLE QUESTIONS) =================
  const questionFolderSchema = z.object({
    name: z.string().trim().min(2, 'Enter a folder name').max(120),
    subject: z.string().trim().max(80).optional().default('Common / All Subjects'),
    chapterName: z.string().trim().max(120).optional().default(''),
    examLevel: z.string().trim().max(80).optional().default('Competitive Exam'),
    language: z.string().trim().max(40).optional().default('English'),
    visibility: z.enum(['private', 'public']).optional().default('private'),
    isFree: z.boolean().optional().default(true),
    priceInr: z.coerce.number().min(0).max(50_000).optional().default(0),
    category: z.enum(['bank', 'mock_test', 'pyq']).optional().default('bank'),
    shuffleQuestions: z.boolean().optional().default(true),
    shuffleOptions: z.boolean().optional().default(true),
    isPublished: z.boolean().optional().default(false),
    allowPyqPurchase: z.boolean().optional().default(false),
    description: z.string().trim().max(2000).optional().default(''),
    targetQuestionCount: z.coerce.number().int().min(1).max(500).optional().default(25),
    durationMinutes: z.coerce.number().int().min(1).max(360).optional().default(30),
    launchAt: z.string().trim().max(64).nullable().optional().default(null),
    testMode: z.enum(['single', 'group']).optional().default('single'),
    distributionMode: z.enum(['private', 'b2b', 'b2c', 'both', 'free']).optional().default('private'),
    b2bSharePercent: z.coerce.number().int().min(0).max(100).optional().default(40),
  }).strict();

  const questionFolderUpdateSchema = z.object({
    name: z.string().trim().min(2).max(120).optional(),
    subject: z.string().trim().max(80).optional(),
    chapterName: z.string().trim().max(120).optional(),
    examLevel: z.string().trim().max(80).optional(),
    language: z.string().trim().max(40).optional(),
    visibility: z.enum(['private', 'public']).optional(),
    isFree: z.boolean().optional(),
    priceInr: z.coerce.number().min(0).max(50_000).optional(),
    category: z.enum(['bank', 'mock_test', 'pyq']).optional(),
    shuffleQuestions: z.boolean().optional(),
    shuffleOptions: z.boolean().optional(),
    isPublished: z.boolean().optional(),
    allowPyqPurchase: z.boolean().optional(),
    description: z.string().trim().max(2000).optional(),
    targetQuestionCount: z.coerce.number().int().min(1).max(500).optional(),
    durationMinutes: z.coerce.number().int().min(1).max(360).optional(),
    launchAt: z.string().trim().max(64).nullable().optional(),
    testMode: z.enum(['single', 'group']).optional(),
    distributionMode: z.enum(['private', 'b2b', 'b2c', 'both', 'free']).optional(),
    b2bSharePercent: z.coerce.number().int().min(0).max(100).optional(),
  }).strict();

  const bankQuestionItemSchema = z.object({
    questionText: z.string().trim().min(1, 'Enter question text').max(10_000),
    questionImageUrl: z.string().trim().max(350_000).optional().default(''),
    options: z.array(z.string().trim().max(600)).min(2).max(6),
    optionImages: z.array(z.string().trim().max(350_000)).max(6).optional().default([]),
    correctIndex: z.coerce.number().int().min(0).max(5),
    explanation: z.string().trim().max(4000).optional().default(''),
    difficulty: z.string().trim().max(30).optional().default('Medium'),
    points: z.coerce.number().int().min(1).max(20).optional().default(1),
    negativeMarks: z.coerce.number().min(0).max(20).optional().default(0),
    sectionName: z.string().trim().max(80).optional().default('Section A'),
  }).strict();

  const bankQuestionsBulkSchema = z.object({
    questions: z.array(bankQuestionItemSchema).min(1, 'Add at least 1 question').max(250),
  }).strict();

  const mapBankFolder = (r: Record<string, unknown>) => ({
    id: String(r.id),
    teacherId: String(r.teacher_id),
    name: String(r.name),
    subject: String(r.subject ?? 'Common / All Subjects'),
    chapterName: String(r.chapter_name ?? ''),
    examLevel: String(r.exam_level ?? 'Competitive Exam'),
    language: String(r.language ?? 'English'),
    visibility: r.visibility === 'public' ? 'public' : 'private',
    isFree: r.is_free !== false,
    pricePaise: Number(r.price_paise ?? 0),
    category: r.category === 'mock_test' || r.category === 'pyq' ? r.category : 'bank',
    shareSlug: String(r.share_slug ?? ''),
    shuffleQuestions: r.shuffle_questions !== false,
    shuffleOptions: r.shuffle_options !== false,
    isPublished: Boolean(r.is_published),
    allowPyqPurchase: Boolean(r.allow_pyq_purchase),
    description: String(r.description ?? ''),
    questionCount: Number(r.question_count ?? 0),
    targetQuestionCount: Number(r.target_question_count ?? 25),
    durationMinutes: Number(r.duration_minutes ?? 30),
    launchAt: iso(r.launch_at) ?? null,
    testMode: r.test_mode === 'group' ? ('group' as const) : ('single' as const),
    distributionMode: (['private', 'b2b', 'b2c', 'both', 'free'].includes(String(r.distribution_mode))
      ? String(r.distribution_mode)
      : r.visibility === 'public'
        ? r.is_free !== false
          ? 'free'
          : r.allow_pyq_purchase
            ? 'both'
            : 'b2c'
        : 'private') as 'private' | 'b2b' | 'b2c' | 'both' | 'free',
    b2bSharePercent: Number(r.b2b_share_percent ?? 40),
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  });

  const mapBankQuestion = (r: Record<string, unknown>) => ({
    id: String(r.id),
    folderId: String(r.folder_id),
    teacherId: String(r.teacher_id),
    questionText: String(r.question_text),
    questionImageUrl: String(r.question_image_url ?? ''),
    options: Array.isArray(r.options_json) ? r.options_json.map(String) : [],
    optionImages: Array.isArray(r.option_images_json) ? r.option_images_json.map(String) : [],
    correctIndex: Number(r.correct_index ?? 0),
    explanation: String(r.explanation ?? ''),
    difficulty: String(r.difficulty ?? 'Medium'),
    points: Number(r.points ?? 1),
    negativeMarks: Number(r.negative_marks ?? 0),
    sectionName: String(r.section_name ?? 'Section A'),
    createdAt: iso(r.created_at),
  });

  const pdfMartCreateSchema = z.object({
    title: z.string().trim().min(2, 'Enter a PDF title').max(160),
    subject: z.string().trim().min(1).max(80).optional().default('General'),
    description: z.string().trim().max(1200).optional().default(''),
    fileUrl: z.string().trim().min(4, 'Enter a valid PDF or Drive URL').max(1200),
    priceInr: z.coerce.number().min(0).max(50_000).optional().default(0),
    isActive: z.boolean().optional().default(true),
    isPrintable: z.boolean().optional().default(false),
    allowPrint: z.boolean().optional(),
    allowDownload: z.boolean().optional().default(false),
    authorName: z.string().trim().max(120).optional().default(''),
    coverImageUrl: z.string().trim().max(600_000).optional().default(''),
    batchName: z.string().trim().max(80).optional().default(''),
    examCategory: z.string().trim().max(80).optional().default(''),
    language: z.string().trim().max(40).optional().default('English'),
    tags: z.array(z.string().trim().max(40)).max(15).optional().default([]),
    collectionId: z.string().trim().max(80).nullable().optional(),
    previewPageLimit: z.coerce.number().int().min(0).max(50).optional().default(3),
    visibility: z.enum(['public', 'unlisted', 'students_only', 'private']).optional().default('public'),
    studentAccess: z.enum(['all', 'enrolled', 'purchasers']).optional().default('all'),
  }).strict();

  const pdfMartUpdateSchema = z.object({
    title: z.string().trim().min(2).max(160).optional(),
    subject: z.string().trim().min(1).max(80).optional(),
    description: z.string().trim().max(1200).optional(),
    fileUrl: z.string().trim().min(4).max(1200).optional(),
    priceInr: z.coerce.number().min(0).max(50_000).optional(),
    isActive: z.boolean().optional(),
    isPrintable: z.boolean().optional(),
    allowPrint: z.boolean().optional(),
    allowDownload: z.boolean().optional(),
    authorName: z.string().trim().max(120).optional(),
    coverImageUrl: z.string().trim().max(600_000).optional(),
    batchName: z.string().trim().max(80).optional(),
    examCategory: z.string().trim().max(80).optional(),
    language: z.string().trim().max(40).optional(),
    tags: z.array(z.string().trim().max(40)).max(15).optional(),
    collectionId: z.string().trim().max(80).nullable().optional(),
    previewPageLimit: z.coerce.number().int().min(0).max(50).optional(),
    visibility: z.enum(['public', 'unlisted', 'students_only', 'private']).optional(),
    studentAccess: z.enum(['all', 'enrolled', 'purchasers']).optional(),
  }).strict();

  router.get('/mcq-studio/question-bank', requireMcqTeacher, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const folderId = typeof request.query.folderId === 'string' ? request.query.folderId.trim() : '';

    const [foldersRes, questionsRes] = await Promise.all([
      database.query(
        `SELECT f.*, COALESCE(cnt.q_count, 0)::int AS question_count
           FROM mcq_studio_question_folders f
           LEFT JOIN (
             SELECT folder_id, COUNT(*)::int AS q_count
               FROM mcq_studio_bank_questions
              WHERE teacher_id = $1
              GROUP BY folder_id
           ) cnt ON cnt.folder_id = f.id
          WHERE f.teacher_id = $1
          ORDER BY f.updated_at DESC, f.created_at DESC
          LIMIT 100`,
        [user.id],
      ),
      folderId && UUID_OR_ID.test(folderId)
        ? database.query(
            `SELECT * FROM mcq_studio_bank_questions
              WHERE teacher_id = $1 AND folder_id = $2
              ORDER BY created_at DESC LIMIT 500`,
            [user.id, folderId],
          )
        : database.query(
            `SELECT * FROM mcq_studio_bank_questions
              WHERE teacher_id = $1
              ORDER BY created_at DESC LIMIT 500`,
            [user.id],
          ),
    ]);

    response.set('Cache-Control', 'no-store').json({
      folders: foldersRes.rows.map((r) => mapBankFolder(r)),
      questions: questionsRes.rows.map((r) => mapBankQuestion(r)),
    });
  }));

  const parseOptionalLaunchAt = (raw: string | null | undefined): string | null => {
    if (!raw || !raw.trim()) return null;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) {
      throw new HttpError(400, 'Invalid launchAt date/time.', 'INVALID_LAUNCH_AT');
    }
    return d.toISOString();
  };

  router.post('/mcq-studio/question-bank/folders', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const data = parseBody(questionFolderSchema, request);
    const id = `mcqf-${randomUUID().slice(0, 12)}`;
    const shareSlug = `t-${randomUUID().slice(0, 6)}`;
    const pricePaise = data.isFree ? 0 : Math.round(data.priceInr * 100);
    const launchAtIso = parseOptionalLaunchAt(data.launchAt);
    const { rows } = await database.query(
      `INSERT INTO mcq_studio_question_folders (
         id, teacher_id, name, subject, chapter_name, exam_level, language,
         visibility, is_free, price_paise, category, share_slug,
         shuffle_questions, shuffle_options, is_published, allow_pyq_purchase, description,
         target_question_count, duration_minutes, launch_at, test_mode, distribution_mode, b2b_share_percent
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22,$23)
       RETURNING *`,
      [
        id,
        user.id,
        data.name,
        data.subject || 'Common / All Subjects',
        data.chapterName,
        data.examLevel,
        data.language,
        data.visibility,
        data.isFree,
        pricePaise,
        data.category,
        shareSlug,
        data.shuffleQuestions,
        data.shuffleOptions,
        data.isPublished,
        data.allowPyqPurchase,
        data.description,
        data.targetQuestionCount,
        data.durationMinutes,
        launchAtIso,
        data.testMode,
        data.distributionMode,
        data.b2bSharePercent,
      ],
    );
    response.status(201).json({
      folder: mapBankFolder({ ...rows[0], question_count: 0 }),
    });
  }));

  router.patch('/mcq-studio/question-bank/folders/:id', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Folder not found.', 'NOT_FOUND');
    const data = parseBody(questionFolderUpdateSchema, request);
    const existing = await database.query(
      'SELECT * FROM mcq_studio_question_folders WHERE id = $1 AND teacher_id = $2 LIMIT 1',
      [id, user.id],
    );
    const cur = existing.rows[0];
    if (!cur) throw new HttpError(404, 'Folder not found.', 'NOT_FOUND');

    const nextIsFree = data.isFree !== undefined ? data.isFree : cur.is_free !== false;
    const nextPricePaise = nextIsFree
      ? 0
      : data.priceInr !== undefined
        ? Math.round(data.priceInr * 100)
        : Number(cur.price_paise ?? 0);

    const nextLaunchAt =
      data.launchAt === undefined
        ? cur.launch_at ?? null
        : parseOptionalLaunchAt(data.launchAt);

    const { rows } = await database.query(
      `UPDATE mcq_studio_question_folders
          SET name = $1,
              subject = $2,
              chapter_name = $3,
              exam_level = $4,
              language = $5,
              visibility = $6,
              is_free = $7,
              price_paise = $8,
              category = $9,
              shuffle_questions = $10,
              shuffle_options = $11,
              is_published = $12,
              allow_pyq_purchase = $13,
              description = $14,
              target_question_count = $15,
              duration_minutes = $16,
              launch_at = $17,
              test_mode = $18,
              distribution_mode = $19,
              b2b_share_percent = $20,
              updated_at = NOW()
        WHERE id = $21 AND teacher_id = $22
        RETURNING *`,
      [
        data.name ?? cur.name,
        data.subject !== undefined ? (data.subject || 'Common / All Subjects') : cur.subject,
        data.chapterName ?? cur.chapter_name ?? '',
        data.examLevel ?? cur.exam_level ?? 'Competitive Exam',
        data.language ?? cur.language ?? 'English',
        data.visibility ?? cur.visibility ?? 'private',
        nextIsFree,
        nextPricePaise,
        data.category ?? cur.category ?? 'bank',
        data.shuffleQuestions !== undefined ? data.shuffleQuestions : cur.shuffle_questions !== false,
        data.shuffleOptions !== undefined ? data.shuffleOptions : cur.shuffle_options !== false,
        data.isPublished !== undefined ? data.isPublished : Boolean(cur.is_published),
        data.allowPyqPurchase !== undefined ? data.allowPyqPurchase : Boolean(cur.allow_pyq_purchase),
        data.description ?? cur.description ?? '',
        data.targetQuestionCount !== undefined ? data.targetQuestionCount : Number(cur.target_question_count ?? 25),
        data.durationMinutes !== undefined ? data.durationMinutes : Number(cur.duration_minutes ?? 30),
        nextLaunchAt,
        data.testMode ?? (cur.test_mode === 'group' ? 'group' : 'single'),
        data.distributionMode ?? cur.distribution_mode ?? 'private',
        data.b2bSharePercent !== undefined ? data.b2bSharePercent : Number(cur.b2b_share_percent ?? 40),
        id,
        user.id,
      ],
    );

    const cntRes = await database.query(
      'SELECT COUNT(*)::int AS q_count FROM mcq_studio_bank_questions WHERE folder_id = $1 AND teacher_id = $2',
      [id, user.id],
    );
    response.json({
      folder: mapBankFolder({ ...rows[0], question_count: Number(cntRes.rows[0]?.q_count ?? 0) }),
    });
  }));

  router.delete('/mcq-studio/question-bank/folders/:id', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Folder not found.', 'NOT_FOUND');
    const del = await database.query(
      'DELETE FROM mcq_studio_question_folders WHERE id = $1 AND teacher_id = $2 RETURNING id',
      [id, user.id],
    );
    if (!del.rows[0]) throw new HttpError(404, 'Folder not found.', 'NOT_FOUND');
    response.json({ ok: true, id });
  }));

  router.post('/mcq-studio/question-bank/folders/:id/questions', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const folderId = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(folderId)) throw new HttpError(404, 'Folder not found.', 'NOT_FOUND');
    const folderCheck = await database.query(
      'SELECT id FROM mcq_studio_question_folders WHERE id = $1 AND teacher_id = $2 LIMIT 1',
      [folderId, user.id],
    );
    if (!folderCheck.rows[0]) throw new HttpError(404, 'Folder not found.', 'NOT_FOUND');

    const data = parseBody(bankQuestionsBulkSchema, request);
    const inserted: Array<Record<string, unknown>> = [];
    for (const q of data.questions) {
      const qId = `mcqb-${randomUUID().slice(0, 12)}`;
      const safeCorrect = Math.min(Math.max(0, q.correctIndex), Math.max(0, q.options.length - 1));
      const { rows } = await database.query(
        `INSERT INTO mcq_studio_bank_questions (
           id, folder_id, teacher_id, question_text, question_image_url,
           options_json, option_images_json, correct_index, explanation, difficulty, points, negative_marks, section_name
         ) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,$9,$10,$11,$12,$13)
         RETURNING *`,
        [
          qId,
          folderId,
          user.id,
          q.questionText,
          q.questionImageUrl ?? '',
          JSON.stringify(q.options),
          JSON.stringify(q.optionImages ?? []),
          safeCorrect,
          q.explanation ?? '',
          q.difficulty ?? 'Medium',
          q.points ?? 1,
          q.negativeMarks ?? 0,
          q.sectionName?.trim() || 'Section A',
        ],
      );
      if (rows[0]) inserted.push(rows[0]);
    }
    await database.query('UPDATE mcq_studio_question_folders SET updated_at = NOW() WHERE id = $1', [folderId]);

    response.status(201).json({
      savedCount: inserted.length,
      questions: inserted.map((r) => mapBankQuestion(r)),
    });
  }));

  router.delete('/mcq-studio/question-bank/questions/:id', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Question not found.', 'NOT_FOUND');
    const del = await database.query(
      'DELETE FROM mcq_studio_bank_questions WHERE id = $1 AND teacher_id = $2 RETURNING id',
      [id, user.id],
    );
    if (!del.rows[0]) throw new HttpError(404, 'Question not found.', 'NOT_FOUND');
    response.json({ ok: true, id });
  }));

  router.patch('/mcq-studio/question-bank/questions/:id', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Question not found.', 'NOT_FOUND');
    const parsed = parseBody(bankQuestionItemSchema, request);
    const safeOptions = parsed.options.map((o) => String(o ?? '').trim());
    const safeOptionImages = Array.isArray(parsed.optionImages)
      ? parsed.optionImages.slice(0, safeOptions.length).map((u) => String(u ?? '').trim())
      : [];
    const safeCorrectIndex = Math.min(Math.max(0, parsed.correctIndex), Math.max(0, safeOptions.length - 1));
    const { rows } = await database.query(
      `UPDATE mcq_studio_bank_questions
       SET question_text = $1,
           question_image_url = $2,
           options_json = $3::jsonb,
           option_images_json = $4::jsonb,
           correct_index = $5,
           explanation = $6,
           difficulty = $7,
           points = $8,
           negative_marks = $9,
           section_name = $10
       WHERE id = $11 AND teacher_id = $12
       RETURNING *`,
      [
        parsed.questionText,
        parsed.questionImageUrl || '',
        JSON.stringify(safeOptions),
        JSON.stringify(safeOptionImages),
        safeCorrectIndex,
        parsed.explanation || '',
        parsed.difficulty || 'Medium',
        parsed.points ?? 1,
        parsed.negativeMarks ?? 0,
        parsed.sectionName?.trim() || 'Section A',
        id,
        user.id,
      ],
    );
    if (!rows[0]) throw new HttpError(404, 'Question not found.', 'NOT_FOUND');
    await database.query('UPDATE mcq_studio_question_folders SET updated_at = NOW() WHERE id = $1', [
      String(rows[0].folder_id),
    ]);
    response.json({ question: mapBankQuestion(rows[0]) });
  }));

  // ================= STUDENT QUESTION REPORTING (REPORT WRONG QUESTION / TYPO / ANSWER KEY) =================
  const questionReportSchema = z.object({
    testId: z.string().trim().min(1).max(120),
    questionId: z.string().trim().max(120).optional().default(''),
    questionNumber: z.coerce.number().int().min(1).max(5000).optional().default(1),
    reason: z.string().trim().min(2).max(120).optional().default('Wrong Answer Key'),
    details: z.string().trim().max(1000).optional().default(''),
    reporterName: z.string().trim().max(120).optional().default(''),
  }).strict();

  const mapQuestionReport = (r: Record<string, unknown>) => ({
    id: String(r.id),
    teacherId: String(r.teacher_id),
    testId: String(r.test_id),
    questionId: String(r.question_id ?? ''),
    questionNumber: Number(r.question_number ?? 1),
    reason: String(r.reason ?? 'Wrong Answer Key'),
    details: String(r.details ?? ''),
    reporterName: String(r.reporter_name ?? 'Student'),
    status: String(r.status ?? 'open') === 'resolved' ? 'resolved' : 'open',
    resolvedAt: r.resolved_at ? String(r.resolved_at) : null,
    createdAt: String(r.created_at ?? ''),
  });

  router.post('/public/mcq-studio/question-reports', writeLimiter, asyncRoute(async (request, response) => {
    const parsed = parseBody(questionReportSchema, request);
    const student = await loadStudentFromCookie(request);
    let teacherId = '';
    const folderLookup = await database.query(
      'SELECT teacher_id FROM mcq_studio_question_folders WHERE id = $1 LIMIT 1',
      [parsed.testId],
    );
    if (folderLookup.rows[0]?.teacher_id) {
      teacherId = String(folderLookup.rows[0].teacher_id);
    } else {
      const seriesLookup = await database.query(
        'SELECT teacher_id FROM mcq_studio_test_series WHERE id = $1 LIMIT 1',
        [parsed.testId],
      );
      if (seriesLookup.rows[0]?.teacher_id) {
        teacherId = String(seriesLookup.rows[0].teacher_id);
      } else if (parsed.questionId) {
        const qLookup = await database.query(
          'SELECT teacher_id FROM mcq_studio_bank_questions WHERE id = $1 LIMIT 1',
          [parsed.questionId],
        );
        if (qLookup.rows[0]?.teacher_id) {
          teacherId = String(qLookup.rows[0].teacher_id);
        }
      }
    }
    if (!teacherId) {
      throw new HttpError(404, 'Test not found for reporting.', 'NOT_FOUND');
    }

    const reportId = `qr_${randomUUID().replace(/-/g, '').slice(0, 20)}`;
    const reporterName = (parsed.reporterName || student?.fullName || 'Student').trim().slice(0, 120);
    const { rows } = await database.query(
      `INSERT INTO mcq_studio_question_reports (
        id, teacher_id, test_id, question_id, question_number, reason, details, reporter_name, reporter_user_id, status
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'open')
      RETURNING *`,
      [
        reportId,
        teacherId,
        parsed.testId,
        parsed.questionId || '',
        parsed.questionNumber,
        parsed.reason,
        parsed.details || '',
        reporterName,
        student?.id ?? null,
      ],
    );
    response.status(201).json({ report: mapQuestionReport(rows[0]) });
  }));

  router.get('/mcq-studio/question-reports', requireMcqTeacher, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const { rows } = await database.query(
      `SELECT *
       FROM mcq_studio_question_reports
       WHERE teacher_id = $1
       ORDER BY (status = 'open') DESC, created_at DESC
       LIMIT 300`,
      [user.id],
    );
    response.json({ reports: rows.map((r) => mapQuestionReport(r)) });
  }));

  router.patch('/mcq-studio/question-reports/:id/resolve', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Report not found.', 'NOT_FOUND');
    const { rows } = await database.query(
      `UPDATE mcq_studio_question_reports
       SET status = 'resolved', resolved_at = NOW(), resolved_by = $1
       WHERE id = $2 AND teacher_id = $1
       RETURNING *`,
      [user.id, id],
    );
    if (!rows[0]) throw new HttpError(404, 'Report not found.', 'NOT_FOUND');
    response.json({ report: mapQuestionReport(rows[0]) });
  }));

  // ================= PDF MART (REUSABLE PAID/FREE PDF NOTES LIBRARY + AUTO-COMPRESSOR, 90/10 SPLIT) =================
  const loadPdfMetaMap = async (teacherId: string): Promise<Map<string, PdfMartMeta>> => {
    const metaRes = await database.query(
      `SELECT name, description FROM mcq_studio_mart_folders
        WHERE teacher_id = $1 AND icon_key = '__pdf_meta__'`,
      [teacherId],
    );
    const map = new Map<string, PdfMartMeta>();
    for (const r of metaRes.rows) {
      map.set(String(r.name), parsePdfMetaRow(r.description));
    }
    return map;
  };

  const upsertPdfMeta = async (
    teacherId: string,
    pdfId: string,
    patch: Partial<PdfMartMeta>,
  ): Promise<PdfMartMeta> => {
    const existing = await database.query(
      `SELECT id, description FROM mcq_studio_mart_folders
        WHERE teacher_id = $1 AND icon_key = '__pdf_meta__' AND name = $2
        LIMIT 1`,
      [teacherId, pdfId],
    );
    const cur = existing.rows[0] ? parsePdfMetaRow(existing.rows[0].description) : { ...DEFAULT_PDF_META };
    const next: PdfMartMeta = {
      isPrintable: patch.isPrintable !== undefined ? Boolean(patch.isPrintable) : cur.isPrintable,
      authorName: patch.authorName !== undefined ? String(patch.authorName).trim().slice(0, 120) : cur.authorName,
      coverImageUrl: patch.coverImageUrl !== undefined ? String(patch.coverImageUrl).trim().slice(0, 450_000) : cur.coverImageUrl,
      batchName: patch.batchName !== undefined ? String(patch.batchName).trim().slice(0, 80) : cur.batchName,
    };
    const payload = JSON.stringify(next);
    if (existing.rows[0]) {
      await database.query(
        'UPDATE mcq_studio_mart_folders SET description = $1, updated_at = now() WHERE id = $2',
        [payload, String(existing.rows[0].id)],
      );
    } else {
      const rowId = `mcqmf-pdf-${randomUUID().slice(0, 10)}`;
      await database.query(
        `INSERT INTO mcq_studio_mart_folders (
           id, teacher_id, parent_folder_id, name, description, icon_key, logo_url,
           sell_b2c, b2c_price_paise, sell_b2b, b2b_price_paise, is_published
         ) VALUES ($1,$2,NULL,$3,$4,'__pdf_meta__','',false,0,false,0,false)`,
        [rowId, teacherId, pdfId, payload],
      );
    }
    return next;
  };

  // Register PDF Mart V2 static & student routes BEFORE /:id parameterized routes
  registerPdfMartV2Routes({
    router,
    database,
    publicLimiter,
    writeLimiter,
    requireMcqAuth,
    requireMcqTeacher,
    asyncRoute,
    userOf,
    resolveActorFromCookies: resolvePdfActor,
    pdfMartDir,
    compressPdfWithGhostscript: async (inPath, outPath, origBytes) => {
      const res = await compressPdfWithGhostscript(inPath, outPath, origBytes);
      return res.engine !== 'passthrough';
    },
    getPdfPageCount,
    renderPdfPageJpeg,
  });

  // Register Self-Hosted LMS Live Classroom routes (Batches, Enrollments, MediaMTX Tokens, Attendance, Polls, Chat)
  registerMcqLiveLmsRoutes({
    router,
    database,
    publicLimiter,
    writeLimiter,
    requireMcqAuth,
    requireMcqTeacher,
    asyncRoute,
    userOf,
    resolveActorFromCookies: resolvePdfActor,
    broadcastSessionEvent,
  });

  // Register Enhanced Recordings & Cloud Vault routes (Library, Reservations, Batches, Publish, Playback, Progress, Analytics, Trash/Restore)
  registerMcqRecordingsRoutes({
    router,
    database,
    publicLimiter,
    writeLimiter,
    requireMcqAuth,
    requireMcqTeacher,
    asyncRoute,
    userOf,
    resolveActorFromCookies: resolvePdfActor,
    recordingsDir,
    ensureWallet,
    maxCloudVideoBytes: MAX_CLOUD_VIDEO_BYTES,
  });

  router.get('/mcq-studio/pdf-mart', requireMcqTeacher, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const [pdfRes, metaMap] = await Promise.all([
      database.query(
        `SELECT p.*,
                (SELECT COUNT(DISTINCT rp.student_id)::int FROM mcq_studio_pdf_reading_progress rp WHERE rp.pdf_id = p.id) AS reader_count
           FROM mcq_studio_pdf_mart p
          WHERE p.teacher_id = $1
          ORDER BY p.updated_at DESC, p.created_at DESC
          LIMIT 200`,
        [user.id],
      ).catch(() =>
        database.query(
          `SELECT * FROM mcq_studio_pdf_mart WHERE teacher_id = $1 ORDER BY updated_at DESC, created_at DESC LIMIT 200`,
          [user.id],
        ),
      ),
      loadPdfMetaMap(user.id),
    ]);
    response.set('Cache-Control', 'no-store').json({
      items: pdfRes.rows.map((r) => mapPdfMartRow(r, metaMap.get(String(r.id)) ?? DEFAULT_PDF_META)),
    });
  }));

  router.post('/mcq-studio/pdf-mart', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const data = parseBody(pdfMartCreateSchema, request);
    const id = `mcqp-${randomUUID().slice(0, 12)}`;
    const pricePaise = Math.round(data.priceInr * 100);
    const allowPrint = data.allowPrint ?? Boolean(data.isPrintable);
    const { rows } = await database.query(
      `INSERT INTO mcq_studio_pdf_mart (
         id, teacher_id, title, subject, description, file_url, default_price_paise, platform_commission_percent, is_active,
         author_name, exam_category, language, tags_json, collection_id, cover_image_url,
         preview_page_limit, allow_download, allow_print, visibility, student_access
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14,$15,$16,$17,$18,$19,$20)
       RETURNING *`,
      [
        id, user.id, data.title, data.subject, data.description, data.fileUrl, pricePaise, DEFAULT_COMMISSION_PERCENT, data.isActive !== false,
        data.authorName || '', data.examCategory || '', data.language || 'English', JSON.stringify(data.tags ?? []), data.collectionId ?? null, data.coverImageUrl || '',
        data.previewPageLimit ?? 3, Boolean(data.allowDownload), allowPrint, data.visibility || 'public', data.studentAccess || 'all',
      ],
    );
    const meta = await upsertPdfMeta(user.id, id, {
      isPrintable: allowPrint,
      authorName: data.authorName || '',
      coverImageUrl: data.coverImageUrl || '',
      batchName: data.batchName || '',
    });
    response.status(201).json({
      item: mapPdfMartRow(rows[0], meta),
    });
  }));

  // Direct PDF Upload with Streaming to Disk + Automatic Ghostscript Compression (supports 5MB, 10MB, 50MB, 60MB, 100MB+ up to 150MB)
  router.post('/mcq-studio/pdf-mart/upload', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const safeDecodePdfHeader = (val: unknown, fallback: string): string => {
      const raw = String(val ?? fallback);
      try {
        return decodeURIComponent(raw);
      } catch {
        return raw;
      }
    };
    const qTitle = typeof request.query.title === 'string' ? request.query.title : undefined;
    const qSubject = typeof request.query.subject === 'string' ? request.query.subject : undefined;
    const qDesc = typeof request.query.description === 'string' ? request.query.description : undefined;
    const qPrice = typeof request.query.priceInr === 'string' ? request.query.priceInr : undefined;
    const qPrintable = typeof request.query.isPrintable === 'string' ? request.query.isPrintable : undefined;
    const qAuthor = typeof request.query.authorName === 'string' ? request.query.authorName : undefined;
    const qBatch = typeof request.query.batchName === 'string' ? request.query.batchName : undefined;
    const qActive = typeof request.query.isActive === 'string' ? request.query.isActive : undefined;
    const hdrOrQuery = (hdr: unknown, q: string | undefined): string => {
      const h = typeof hdr === 'string' ? hdr.trim() : '';
      return h || (q ?? '');
    };
    const rawTitle = safeDecodePdfHeader(hdrOrQuery(request.headers['x-pdf-title'], qTitle), '').trim().slice(0, 160);
    if (rawTitle.length < 2) {
      throw new HttpError(400, 'Enter a valid PDF title (min 2 chars).', 'INVALID_TITLE');
    }
    const rawSubject = safeDecodePdfHeader(hdrOrQuery(request.headers['x-pdf-subject'], qSubject), 'General').trim().slice(0, 80) || 'General';
    const rawDesc = safeDecodePdfHeader(hdrOrQuery(request.headers['x-pdf-description'], qDesc), '').trim().slice(0, 500);
    const rawAuthor = safeDecodePdfHeader(hdrOrQuery(request.headers['x-pdf-author'], qAuthor), '').trim().slice(0, 120);
    const rawBatch = safeDecodePdfHeader(hdrOrQuery(request.headers['x-pdf-batch'], qBatch), '').trim().slice(0, 80);
    const priceInr = Math.max(0, Math.min(50_000, Number(hdrOrQuery(request.headers['x-pdf-price-inr'] || request.headers['x-pdf-price'], qPrice) || 0) || 0));
    const pricePaise = Math.round(priceInr * 100);
    const rawPrintable = (hdrOrQuery(request.headers['x-pdf-printable'], qPrintable) || 'false').trim().toLowerCase();
    const isPrintable = rawPrintable === 'true' || rawPrintable === '1';
    const rawActive = (hdrOrQuery(request.headers['x-pdf-active'], qActive) || 'true').trim().toLowerCase();
    const isActiveUpload = rawActive !== 'false' && rawActive !== '0';

    const dir = pdfMartDir();
    await fs.mkdir(dir, { recursive: true });
    const id = `mcqp-${randomUUID().slice(0, 12)}`;
    const storageKey = `${id}-${randomUUID().slice(0, 8)}.pdf`;
    const tmpInputPath = path.join(dir, `.tmp-${id}-${randomUUID().slice(0, 6)}.pdf`);
    const finalOutputPath = path.join(dir, storageKey);

    let receivedBytes = 0;
    let checkedHeader = false;
    let isValidPdf = false;

    try {
      await new Promise<void>((resolve, reject) => {
        const ws = createWriteStream(tmpInputPath, { flags: 'w' });
        let settled = false;
        const fail = (err: Error) => {
          if (settled) return;
          settled = true;
          ws.destroy();
          request.destroy();
          reject(err);
        };
        request.on('data', (chunk: Buffer) => {
          if (settled) return;
          if (!checkedHeader) {
            checkedHeader = true;
            isValidPdf = chunk.subarray(0, 5).toString('ascii') === '%PDF-';
            if (!isValidPdf) {
              fail(new HttpError(400, 'Uploaded file must be a valid PDF document.', 'INVALID_PDF'));
              return;
            }
          }
          receivedBytes += chunk.length;
          if (receivedBytes > MAX_PDF_UPLOAD_BYTES) {
            fail(new HttpError(413, 'PDF exceeds the 150 MB upload limit.', 'PDF_TOO_LARGE'));
            return;
          }
          if (!ws.write(chunk)) {
            request.pause();
            ws.once('drain', () => request.resume());
          }
        });
        request.on('end', () => {
          if (settled) return;
          ws.end();
        });
        request.on('aborted', () => fail(new HttpError(499, 'PDF upload was cancelled before completion.', 'UPLOAD_ABORTED')));
        request.on('error', (err) => fail(err));
        ws.on('error', (err) => fail(err));
        ws.on('finish', () => {
          if (settled) return;
          settled = true;
          resolve();
        });
      });

      if (receivedBytes === 0 || !isValidPdf) {
        throw new HttpError(400, 'Uploaded PDF file is empty or invalid.', 'EMPTY_PDF');
      }

      const comp = await compressPdfWithGhostscript(tmpInputPath, finalOutputPath, receivedBytes);
      const pageCount = await getPdfPageCount(finalOutputPath).catch(() => 0);
      const fileUrl = `/api/public/mcq-studio/pdf-mart/${encodeURIComponent(id)}/file`;

      const { rows } = await database.query(
        `INSERT INTO mcq_studio_pdf_mart (
           id, teacher_id, title, subject, description, file_url, default_price_paise,
           platform_commission_percent, storage_key, original_size_bytes, compressed_size_bytes, compression_ratio_percent,
           author_name, page_count, allow_print
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
         RETURNING *`,
        [
          id,
          user.id,
          rawTitle,
          rawSubject,
          rawDesc,
          fileUrl,
          pricePaise,
          DEFAULT_COMMISSION_PERCENT,
          storageKey,
          receivedBytes,
          comp.finalBytes,
          comp.savedPercent,
          rawAuthor,
          pageCount,
          isPrintable,
        ],
      );

      if (!isActiveUpload) {
        await database.query('UPDATE mcq_studio_pdf_mart SET is_active = false WHERE id = $1 AND teacher_id = $2', [id, user.id]);
        if (rows[0]) rows[0].is_active = false;
      }
      const meta = await upsertPdfMeta(user.id, id, {
        isPrintable,
        authorName: rawAuthor,
        batchName: rawBatch,
      });
      // Pre-warm Page 1 cover thumbnail asynchronously
      renderPdfPageJpeg(finalOutputPath, id, 1).catch(() => {});

      response.status(201).json({
        item: mapPdfMartRow(rows[0], meta),
        compression: {
          originalBytes: receivedBytes,
          compressedBytes: comp.finalBytes,
          originalSizeBytes: receivedBytes,
          compressedSizeBytes: comp.finalBytes,
          savedPercent: comp.savedPercent,
          pageCount,
          engine: comp.engine,
        },
      });
    } catch (err) {
      await fs.unlink(finalOutputPath).catch(() => undefined);
      throw err;
    } finally {
      await fs.unlink(tmpInputPath).catch(() => undefined);
    }
  }));

  router.patch('/mcq-studio/pdf-mart/:id', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'PDF item not found.', 'NOT_FOUND');
    const data = parseBody(pdfMartUpdateSchema, request);
    const existing = await database.query(
      'SELECT * FROM mcq_studio_pdf_mart WHERE id = $1 AND teacher_id = $2 LIMIT 1',
      [id, user.id],
    );
    const cur = existing.rows[0];
    if (!cur) throw new HttpError(404, 'PDF item not found.', 'NOT_FOUND');
    const nextAllowPrint = typeof data.allowPrint === 'boolean'
      ? data.allowPrint
      : typeof data.isPrintable === 'boolean'
        ? data.isPrintable
        : Boolean(cur.allow_print);

    const { rows } = await database.query(
      `UPDATE mcq_studio_pdf_mart
          SET title = $2,
              subject = $3,
              description = $4,
              file_url = $5,
              default_price_paise = $6,
              is_active = $7,
              author_name = $9,
              exam_category = $10,
              language = $11,
              tags_json = $12::jsonb,
              collection_id = $13,
              cover_image_url = $14,
              preview_page_limit = $15,
              allow_download = $16,
              allow_print = $17,
              visibility = $18,
              student_access = $19,
              updated_at = NOW()
        WHERE id = $1 AND teacher_id = $8
        RETURNING *`,
      [
        id,
        data.title ?? String(cur.title),
        data.subject ?? String(cur.subject ?? 'General'),
        data.description ?? String(cur.description ?? ''),
        data.fileUrl ?? String(cur.file_url),
        typeof data.priceInr === 'number' ? Math.round(data.priceInr * 100) : Number(cur.default_price_paise ?? 0),
        typeof data.isActive === 'boolean' ? data.isActive : Boolean(cur.is_active),
        user.id,
        data.authorName !== undefined ? data.authorName : String(cur.author_name ?? ''),
        data.examCategory !== undefined ? data.examCategory : String(cur.exam_category ?? ''),
        data.language !== undefined ? data.language : String(cur.language ?? 'English'),
        JSON.stringify(data.tags !== undefined ? data.tags : (Array.isArray(cur.tags_json) ? cur.tags_json : [])),
        data.collectionId !== undefined ? data.collectionId : (cur.collection_id ? String(cur.collection_id) : null),
        data.coverImageUrl !== undefined ? data.coverImageUrl : String(cur.cover_image_url ?? ''),
        typeof data.previewPageLimit === 'number' ? data.previewPageLimit : Number(cur.preview_page_limit ?? 3),
        typeof data.allowDownload === 'boolean' ? data.allowDownload : Boolean(cur.allow_download),
        nextAllowPrint,
        data.visibility !== undefined ? data.visibility : String(cur.visibility ?? 'public'),
        data.studentAccess !== undefined ? data.studentAccess : String(cur.student_access ?? 'all'),
      ],
    );
    let pdfMeta: PdfMartMeta;
    if (
      typeof data.isPrintable === 'boolean' ||
      typeof data.allowPrint === 'boolean' ||
      data.authorName !== undefined ||
      data.coverImageUrl !== undefined ||
      data.batchName !== undefined
    ) {
      pdfMeta = await upsertPdfMeta(user.id, id, {
        isPrintable: nextAllowPrint,
        ...(data.authorName !== undefined ? { authorName: data.authorName } : {}),
        ...(data.coverImageUrl !== undefined ? { coverImageUrl: data.coverImageUrl } : {}),
        ...(data.batchName !== undefined ? { batchName: data.batchName } : {}),
      });
    } else {
      const metaMap = await loadPdfMetaMap(user.id);
      pdfMeta = metaMap.get(id) ?? { ...DEFAULT_PDF_META };
    }
    response.json({
      item: mapPdfMartRow(rows[0], pdfMeta),
    });
  }));

  router.delete('/mcq-studio/pdf-mart/:id', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'PDF item not found.', 'NOT_FOUND');
    const del = await database.query(
      'DELETE FROM mcq_studio_pdf_mart WHERE id = $1 AND teacher_id = $2 RETURNING id, storage_key',
      [id, user.id],
    );
    if (!del.rows[0]) throw new HttpError(404, 'PDF item not found.', 'NOT_FOUND');
    await database.query(
      `DELETE FROM mcq_studio_mart_folders
        WHERE teacher_id = $1 AND icon_key = '__pdf_meta__' AND name = $2`,
      [user.id, id],
    );
    if (del.rows[0].storage_key) {
      const filePath = path.join(pdfMartDir(), path.basename(String(del.rows[0].storage_key)));
      await fs.unlink(filePath).catch(() => undefined);
    }
    await fs.rm(path.join(pdfMartDir(), 'pages', path.basename(id)), { recursive: true, force: true }).catch(() => undefined);
    response.json({ ok: true, id });
  }));

  // ================= MCQ MART (PUBLISHED BANKS & PYQ MARKETPLACE) =================
  router.get('/mcq-studio/mcq-mart', asyncRoute(async (request, response) => {
    const teacherIdFilter = typeof request.query.teacherId === 'string' ? request.query.teacherId.trim() : '';
    const categoryFilter = typeof request.query.category === 'string' ? request.query.category.trim() : '';
    const conditions: string[] = ['f.is_published = true', "f.visibility = 'public'", 'COALESCE(cnt.q_count, 0) > 0'];
    const params: unknown[] = [];

    if (teacherIdFilter) {
      params.push(teacherIdFilter);
      conditions.push(`f.teacher_id = $${params.length}`);
    }
    if (categoryFilter && ['bank', 'mock_test', 'pyq'].includes(categoryFilter)) {
      params.push(categoryFilter);
      conditions.push(`f.category = $${params.length}`);
    }

    const { rows } = await database.query(
      `SELECT f.*,
              COALESCE(cnt.q_count, 0)::int AS question_count,
              COALESCE(ch.channel_name, t.full_name, 'Academy') AS academy_name,
              COALESCE(ch.logo_url, '') AS academy_logo_url,
              COALESCE(t.full_name, 'Teacher') AS teacher_name,
              COALESCE(ch.handle, '') AS channel_handle
         FROM mcq_studio_question_folders f
         LEFT JOIN (
           SELECT folder_id, COUNT(*)::int AS q_count
             FROM mcq_studio_bank_questions
            GROUP BY folder_id
         ) cnt ON cnt.folder_id = f.id
         LEFT JOIN mcq_studio_channels ch ON ch.user_id = f.teacher_id
         LEFT JOIN mcq_studio_teachers t ON t.id = f.teacher_id
        WHERE ${conditions.join(' AND ')}
        ORDER BY f.updated_at DESC, f.created_at DESC
        LIMIT 120`,
      params,
    );

    response.set('Cache-Control', 'no-store').json({
      banks: rows.map((r) => ({
        id: String(r.id),
        teacherId: String(r.teacher_id),
        name: String(r.name),
        subject: String(r.subject ?? 'General'),
        chapterName: String(r.chapter_name ?? ''),
        examLevel: String(r.exam_level ?? 'Competitive Exam'),
        language: String(r.language ?? 'English'),
        visibility: r.visibility === 'public' ? 'public' : 'private',
        isFree: r.is_free !== false,
        pricePaise: Number(r.price_paise ?? 0),
        category: r.category === 'mock_test' || r.category === 'pyq' ? r.category : 'bank',
        shareSlug: String(r.share_slug ?? ''),
        shuffleQuestions: r.shuffle_questions !== false,
        shuffleOptions: r.shuffle_options !== false,
        isPublished: Boolean(r.is_published),
        allowPyqPurchase: Boolean(r.allow_pyq_purchase),
        distributionMode: String(r.distribution_mode ?? (r.is_free !== false ? 'free' : 'b2c')),
        b2bSharePercent: Number(r.b2b_share_percent ?? 40),
        description: String(r.description ?? ''),
        questionCount: Number(r.question_count ?? 0),
        academyName: String(r.academy_name ?? 'Academy'),
        academyLogoUrl: String(r.academy_logo_url ?? ''),
        teacherName: String(r.teacher_name ?? 'Teacher'),
        channelHandle: String(r.channel_handle ?? ''),
        createdAt: iso(r.created_at),
        updatedAt: iso(r.updated_at),
      })),
    });
  }));

  router.post('/mcq-studio/question-bank/import-pyq/:id', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const sourceId = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(sourceId)) throw new HttpError(404, 'PYQ bank not found.', 'NOT_FOUND');

    const srcFolderRes = await database.query(
      `SELECT * FROM mcq_studio_question_folders
        WHERE id = $1 AND is_published = true AND (category = 'pyq' OR allow_pyq_purchase = true)
        LIMIT 1`,
      [sourceId],
    );
    const src = srcFolderRes.rows[0];
    if (!src) throw new HttpError(404, 'PYQ set not available for import.', 'NOT_FOUND');

    const srcQs = await database.query(
      'SELECT * FROM mcq_studio_bank_questions WHERE folder_id = $1 ORDER BY created_at ASC LIMIT 250',
      [sourceId],
    );

    const newFolderId = `mcqf-${randomUUID().slice(0, 12)}`;
    const newSlug = `${String(src.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}-${randomUUID().slice(0, 6)}`;
    const { rows: fRows } = await database.query(
      `INSERT INTO mcq_studio_question_folders (
         id, teacher_id, name, subject, chapter_name, exam_level, language,
         visibility, is_free, price_paise, category, share_slug,
         shuffle_questions, shuffle_options, is_published, allow_pyq_purchase, description,
         target_question_count, duration_minutes
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,'private',true,0,'pyq',$8,true,true,false,false,$9,$10,$11)
       RETURNING *`,
      [
        newFolderId,
        user.id,
        `${String(src.name)} (Imported PYQ)`,
        String(src.subject ?? 'General'),
        String(src.chapter_name ?? ''),
        String(src.exam_level ?? 'Competitive Exam'),
        String(src.language ?? 'English'),
        newSlug,
        String(src.description ?? ''),
        Number(src.target_question_count ?? Math.max(1, srcQs.rows.length)),
        Number(src.duration_minutes ?? Math.max(1, srcQs.rows.length)),
      ],
    );

    const copiedQuestions: Array<Record<string, unknown>> = [];
    for (const q of srcQs.rows) {
      const qId = `mcqb-${randomUUID().slice(0, 12)}`;
      const { rows: qRows } = await database.query(
        `INSERT INTO mcq_studio_bank_questions (
           id, folder_id, teacher_id, question_text, question_image_url,
           options_json, option_images_json, correct_index, explanation, difficulty, points, negative_marks, section_name
         ) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,$9,$10,$11,$12,$13)
         RETURNING *`,
        [
          qId,
          newFolderId,
          user.id,
          String(q.question_text),
          String(q.question_image_url ?? ''),
          JSON.stringify(Array.isArray(q.options_json) ? q.options_json : []),
          JSON.stringify(Array.isArray(q.option_images_json) ? q.option_images_json : []),
          Number(q.correct_index ?? 0),
          String(q.explanation ?? ''),
          String(q.difficulty ?? 'Medium'),
          Number(q.points ?? 1),
          Number(q.negative_marks ?? 0),
          String(q.section_name ?? 'Section A'),
        ],
      );
      if (qRows[0]) copiedQuestions.push(qRows[0]);
    }

    response.status(201).json({
      importedCount: copiedQuestions.length,
      folder: mapBankFolder({ ...fRows[0], question_count: copiedQuestions.length }),
      questions: copiedQuestions.map((q) => mapBankQuestion(q)),
    });
  }));

  // ================= EXAM ANALYTICS (PRIVATE & PUBLIC STUDENT REPORTS) =================
  router.get('/mcq-studio/exam-analytics', requireMcqTeacher, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const { rows } = await database.query(
      `SELECT l.id,
              l.score,
              l.total_questions AS total,
              l.marks_obtained,
              l.max_marks,
              l.percentage,
              l.correct_count,
              l.wrong_count,
              l.skipped_count,
              l.created_at,
              COALESCE(st.full_name, l.student_name, 'Student') AS student_name,
              COALESCE(st.email, '') AS student_email,
              COALESCE(ts.title, qf.name, 'Test Series') AS test_title,
              COALESCE(ts.subject, qf.subject, 'General') AS subject,
              COALESCE(qf.visibility, CASE WHEN COALESCE(ts.price_paise, 0) > 0 THEN 'private' ELSE 'public' END) AS visibility
         FROM mcq_studio_student_test_ledger l
         LEFT JOIN mcq_studio_test_series ts ON ts.id = l.test_series_id
         LEFT JOIN mcq_studio_question_folders qf ON qf.id = l.test_series_id
         LEFT JOIN mcq_studio_students st ON st.id = l.student_id
        WHERE l.teacher_id = $1
        ORDER BY l.created_at DESC
        LIMIT 300`,
      [user.id],
    );

    const attempts = rows.map((r) => ({
      id: String(r.id),
      studentName: String(r.student_name ?? 'Student'),
      studentEmail: String(r.student_email ?? ''),
      testTitle: String(r.test_title ?? 'Test Series'),
      subject: String(r.subject ?? 'General'),
      visibility: r.visibility === 'private' ? 'private' : 'public',
      score: Number(r.score ?? 0),
      total: Number(r.total ?? 0),
      marksObtained: Number(r.marks_obtained ?? r.score ?? 0),
      maxMarks: Number(r.max_marks ?? r.total ?? 0),
      percentage: Number(r.percentage ?? 0),
      correctCount: Number(r.correct_count ?? r.score ?? 0),
      wrongCount: Number(r.wrong_count ?? 0),
      skippedCount: Number(r.skipped_count ?? 0),
      createdAt: iso(r.created_at),
    }));

    const uniqueEmails = new Set(attempts.map((a) => a.studentEmail || a.studentName));
    const avgPercentage = attempts.length
      ? Math.round((attempts.reduce((sum, a) => sum + a.percentage, 0) / attempts.length) * 10) / 10
      : 0;
    const highestPercentage = attempts.length
      ? Math.max(...attempts.map((a) => a.percentage))
      : 0;

    response.set('Cache-Control', 'no-store').json({
      summary: {
        totalAttempts: attempts.length,
        uniqueStudents: uniqueEmails.size,
        avgPercentage,
        highestPercentage,
        publicAttempts: attempts.filter((a) => a.visibility === 'public').length,
        privateAttempts: attempts.filter((a) => a.visibility === 'private').length,
      },
      attempts,
    });
  }));

  // ============================================================================
  // 14. CUSTOM TEACHER TAXONOMY (AUTO-SAVED COURSES & SUBJECTS)
  // ============================================================================
  const DEFAULT_COURSES = ['SSC', 'UPSC', 'School', 'Banking', 'Railway', 'NEET / JEE', 'State PCS'];
  const DEFAULT_SUBJECTS = [
    'Mathematics',
    'General Studies',
    'Reasoning',
    'English Grammar',
    'Science',
    'Hindi',
    'Current Affairs',
    'Computer',
  ];

  const taxonomyInputSchema = z.object({
    kind: z.enum(['course', 'subject']),
    name: z.string().trim().min(1, 'Enter a name').max(80),
  }).strict();

  const loadTeacherTaxonomy = async (teacherId: string) => {
    const { rows } = await database.query(
      `SELECT kind, name FROM mcq_studio_teacher_taxonomy WHERE teacher_id = $1 ORDER BY created_at ASC`,
      [teacherId],
    );
    const customCourses = rows.filter((r) => r.kind === 'course').map((r) => String(r.name));
    const customSubjects = rows.filter((r) => r.kind === 'subject').map((r) => String(r.name));
    const mergeUnique = (base: string[], extra: string[]) => {
      const seen = new Set<string>();
      const out: string[] = [];
      for (const item of [...base, ...extra]) {
        const key = item.trim().toLowerCase();
        if (!key || seen.has(key)) continue;
        seen.add(key);
        out.push(item.trim());
      }
      return out;
    };
    return {
      courses: mergeUnique(DEFAULT_COURSES, customCourses),
      subjects: mergeUnique(DEFAULT_SUBJECTS, customSubjects),
      customCourses,
      customSubjects,
    };
  };

  router.get('/mcq-studio/taxonomy', requireMcqTeacher, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const data = await loadTeacherTaxonomy(user.id);
    response.set('Cache-Control', 'no-store').json(data);
  }));

  router.post('/mcq-studio/taxonomy', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const data = parseBody(taxonomyInputSchema, request);
    const id = `mcqt-${randomUUID().slice(0, 12)}`;
    await database.query(
      `INSERT INTO mcq_studio_teacher_taxonomy (id, teacher_id, kind, name)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (teacher_id, kind, name) DO NOTHING`,
      [id, user.id, data.kind, data.name],
    );
    const updated = await loadTeacherTaxonomy(user.id);
    response.status(201).json(updated);
  }));

  router.delete('/mcq-studio/taxonomy', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const data = parseBody(taxonomyInputSchema, request);
    await database.query(
      `DELETE FROM mcq_studio_teacher_taxonomy WHERE teacher_id = $1 AND kind = $2 AND LOWER(name) = LOWER($3::text)`,
      [user.id, data.kind, data.name],
    );
    const updated = await loadTeacherTaxonomy(user.id);
    response.json(updated);
  }));

  // ============================================================================
  // 15. LIVE MCQ MART — NESTED FOLDERS, CUSTOM ICON/LOGO, IMPORT TESTS, B2C/B2B FOLDER PRICING
  // ============================================================================
  const martFolderCreateSchema = z.object({
    parentFolderId: z.string().trim().max(80).nullable().optional().default(null),
    name: z.string().trim().min(1, 'Enter a folder name').max(120),
    description: z.string().trim().max(400).optional().default(''),
    iconKey: z.string().trim().max(40).optional().default('folder'),
    logoUrl: z.string().trim().max(350_000).optional().default(''),
    sellB2c: z.boolean().optional().default(true),
    b2cPriceInr: z.coerce.number().min(0).max(50_000).optional().default(0),
    sellB2b: z.boolean().optional().default(false),
    b2bPriceInr: z.coerce.number().min(0).max(200_000).optional().default(0),
    b2bSharePercent: z.coerce.number().min(0).max(90).optional(),
    b2bDemoTestIds: z.array(z.string().trim().min(1).max(80)).max(50).optional(),
    validityDays: z.coerce.number().int().min(0).max(3650).optional(),
    freeDemoDays: z.coerce.number().int().min(0).max(90).optional(),
    isPublished: z.boolean().optional().default(false),
  }).strict();

  const martFolderUpdateSchema = z.object({
    name: z.string().trim().min(1).max(120).optional(),
    description: z.string().trim().max(400).optional(),
    iconKey: z.string().trim().max(40).optional(),
    logoUrl: z.string().trim().max(350_000).optional(),
    sellB2c: z.boolean().optional(),
    b2cPriceInr: z.coerce.number().min(0).max(50_000).optional(),
    sellB2b: z.boolean().optional(),
    b2bPriceInr: z.coerce.number().min(0).max(200_000).optional(),
    b2bSharePercent: z.coerce.number().min(0).max(90).optional(),
    b2bDemoTestIds: z.array(z.string().trim().min(1).max(80)).max(50).optional(),
    validityDays: z.coerce.number().int().min(0).max(3650).optional(),
    freeDemoDays: z.coerce.number().int().min(0).max(90).optional(),
    isPublished: z.boolean().optional(),
  }).strict();

  const martFolderTestsSchema = z.object({
    testIds: z.array(z.string().trim().min(1).max(80)).min(1).max(100),
  }).strict();

  type MartFolderB2bMeta = {
    b2bSharePercent: number;
    b2bDemoTestIds: string[];
    validityDays: number;
    freeDemoDays: number;
    minFloorPricePaise: number;
    isImportedB2b: boolean;
    sourceCreatorId?: string;
    sourceFolderId?: string;
  };
  const DEFAULT_B2B_META: MartFolderB2bMeta = {
    b2bSharePercent: 40,
    b2bDemoTestIds: [],
    validityDays: 0,
    freeDemoDays: 0,
    minFloorPricePaise: 0,
    isImportedB2b: false,
  };
  const parseB2bMetaRow = (raw: unknown): MartFolderB2bMeta => {
    try {
      const parsed = JSON.parse(String(raw ?? '{}')) as Record<string, unknown>;
      const pct = Number(parsed.b2bSharePercent);
      const demoIds = Array.isArray(parsed.b2bDemoTestIds)
        ? parsed.b2bDemoTestIds.map((x) => String(x)).filter(Boolean).slice(0, 50)
        : [];
      const validity = Number(parsed.validityDays);
      const freeDemo = Number(parsed.freeDemoDays);
      const minFloor = Number(parsed.minFloorPricePaise);
      return {
        b2bSharePercent: Number.isFinite(pct) ? Math.max(0, Math.min(90, Math.round(pct))) : 40,
        b2bDemoTestIds: demoIds,
        validityDays: Number.isFinite(validity) ? Math.max(0, Math.min(3650, Math.round(validity))) : 0,
        freeDemoDays: Number.isFinite(freeDemo) ? Math.max(0, Math.min(90, Math.round(freeDemo))) : 0,
        minFloorPricePaise: Number.isFinite(minFloor) ? Math.max(0, Math.round(minFloor)) : 0,
        isImportedB2b: Boolean(parsed.isImportedB2b),
        ...(typeof parsed.sourceCreatorId === 'string' && parsed.sourceCreatorId ? { sourceCreatorId: parsed.sourceCreatorId } : {}),
        ...(typeof parsed.sourceFolderId === 'string' && parsed.sourceFolderId ? { sourceFolderId: parsed.sourceFolderId } : {}),
      };
    } catch {
      return { ...DEFAULT_B2B_META, b2bDemoTestIds: [] };
    }
  };

  const upsertMartFolderB2bMeta = async (
    teacherId: string,
    folderId: string,
    patch: Partial<MartFolderB2bMeta>,
  ) => {
    const existing = await database.query(
      `SELECT id, description FROM mcq_studio_mart_folders
        WHERE teacher_id = $1 AND icon_key = '__b2b_meta__' AND name = $2
        LIMIT 1`,
      [teacherId, folderId],
    );
    const cur = existing.rows[0] ? parseB2bMetaRow(existing.rows[0].description) : { ...DEFAULT_B2B_META, b2bDemoTestIds: [] };
    const next: MartFolderB2bMeta = {
      b2bSharePercent: patch.b2bSharePercent !== undefined
        ? Math.max(0, Math.min(90, Math.round(patch.b2bSharePercent)))
        : cur.b2bSharePercent,
      b2bDemoTestIds: patch.b2bDemoTestIds !== undefined
        ? Array.from(new Set(patch.b2bDemoTestIds.map((x) => String(x).trim()).filter(Boolean))).slice(0, 50)
        : cur.b2bDemoTestIds,
      validityDays: patch.validityDays !== undefined
        ? Math.max(0, Math.min(3650, Math.round(patch.validityDays)))
        : cur.validityDays,
      freeDemoDays: patch.freeDemoDays !== undefined
        ? Math.max(0, Math.min(90, Math.round(patch.freeDemoDays)))
        : cur.freeDemoDays,
      minFloorPricePaise: patch.minFloorPricePaise !== undefined
        ? Math.max(0, Math.round(patch.minFloorPricePaise))
        : cur.minFloorPricePaise,
      isImportedB2b: patch.isImportedB2b !== undefined ? Boolean(patch.isImportedB2b) : cur.isImportedB2b,
      ...(patch.sourceCreatorId !== undefined
        ? (patch.sourceCreatorId ? { sourceCreatorId: patch.sourceCreatorId } : {})
        : (cur.sourceCreatorId ? { sourceCreatorId: cur.sourceCreatorId } : {})),
      ...(patch.sourceFolderId !== undefined
        ? (patch.sourceFolderId ? { sourceFolderId: patch.sourceFolderId } : {})
        : (cur.sourceFolderId ? { sourceFolderId: cur.sourceFolderId } : {})),
    };
    const payload = JSON.stringify(next);
    if (existing.rows[0]) {
      await database.query(
        'UPDATE mcq_studio_mart_folders SET description = $1, updated_at = now() WHERE id = $2',
        [payload, String(existing.rows[0].id)],
      );
    } else {
      const rowId = `mcqmf-b2b-${randomUUID().slice(0, 10)}`;
      await database.query(
        `INSERT INTO mcq_studio_mart_folders (
           id, teacher_id, parent_folder_id, name, description, icon_key, logo_url,
           sell_b2c, b2c_price_paise, sell_b2b, b2b_price_paise, is_published
         ) VALUES ($1,$2,NULL,$3,$4,'__b2b_meta__','',false,0,false,0,false)`,
        [rowId, teacherId, folderId, payload],
      );
    }
  };

  const loadTeacherMartFolders = async (teacherId: string) => {
    const [foldersRes, linksRes, b2bMetaRes] = await Promise.all([
      database.query(
        `SELECT * FROM mcq_studio_mart_folders
          WHERE teacher_id = $1
            AND LEFT(COALESCE(icon_key, ''), 2) <> '__'
          ORDER BY sort_order ASC, created_at ASC`,
        [teacherId],
      ),
      database.query(
        `SELECT l.mart_folder_id, l.test_folder_id,
                f.name, f.subject, f.exam_level, f.chapter_name, f.language,
                f.target_question_count, f.shuffle_questions, f.shuffle_options,
                (SELECT COUNT(*)::int FROM mcq_studio_bank_questions q WHERE q.folder_id = f.id) AS question_count
           FROM mcq_studio_mart_folder_tests l
           JOIN mcq_studio_question_folders f ON f.id = l.test_folder_id
          WHERE l.teacher_id = $1
          ORDER BY l.sort_order ASC, l.created_at ASC`,
        [teacherId],
      ),
      database.query(
        `SELECT name, description FROM mcq_studio_mart_folders
          WHERE teacher_id = $1 AND icon_key = '__b2b_meta__'`,
        [teacherId],
      ),
    ]);

    const b2bMetaByFolder = new Map<string, MartFolderB2bMeta>();
    for (const row of b2bMetaRes.rows) {
      b2bMetaByFolder.set(String(row.name), parseB2bMetaRow(row.description));
    }

    const testsByFolder = new Map<string, Array<Record<string, unknown>>>();
    for (const row of linksRes.rows) {
      const fid = String(row.mart_folder_id);
      const list = testsByFolder.get(fid) ?? [];
      list.push({
        id: String(row.test_folder_id),
        name: String(row.name),
        subject: String(row.subject ?? 'General'),
        examLevel: String(row.exam_level ?? ''),
        chapterName: String(row.chapter_name ?? ''),
        language: String(row.language ?? 'English'),
        questionCount: Number(row.question_count ?? 0),
        targetQuestionCount: Number(row.target_question_count ?? 25),
        shuffleQuestions: row.shuffle_questions !== false,
        shuffleOptions: row.shuffle_options !== false,
      });
      testsByFolder.set(fid, list);
    }

    return foldersRes.rows.map((r) => {
      const id = String(r.id);
      const tests = testsByFolder.get(id) ?? [];
      const b2bMeta = b2bMetaByFolder.get(id) ?? { ...DEFAULT_B2B_META, b2bDemoTestIds: [] };
      return {
        id,
        teacherId: String(r.teacher_id),
        parentFolderId: r.parent_folder_id ? String(r.parent_folder_id) : null,
        name: String(r.name),
        description: String(r.description ?? ''),
        iconKey: String(r.icon_key ?? 'folder'),
        logoUrl: String(r.logo_url ?? ''),
        sellB2c: r.sell_b2c !== false,
        b2cPricePaise: Number(r.b2c_price_paise ?? 0),
        sellB2b: Boolean(r.sell_b2b),
        b2bPricePaise: Number(r.b2b_price_paise ?? 0),
        b2bSharePercent: b2bMeta.b2bSharePercent,
        b2bDemoTestIds: b2bMeta.b2bDemoTestIds,
        validityDays: b2bMeta.validityDays,
        freeDemoDays: b2bMeta.freeDemoDays,
        minFloorPricePaise: b2bMeta.minFloorPricePaise,
        isImportedB2b: b2bMeta.isImportedB2b,
        isPublished: Boolean(r.is_published),
        sortOrder: Number(r.sort_order ?? 0),
        testIds: tests.map((t) => String(t.id)),
        tests,
        createdAt: iso(r.created_at) ?? '',
        updatedAt: iso(r.updated_at) ?? '',
      };
    });
  };

  const academyBrandingSchema = z.object({
    bannerUrl: z.string().trim().max(750_000).optional(),
    logoUrl: z.string().trim().max(450_000).optional(),
  }).strict();

  const loadAcademyBranding = async (userId: string) => {
    const [hiddenRes, chRes, teacherRes] = await Promise.all([
      database.query(
        `SELECT icon_key, logo_url FROM mcq_studio_mart_folders
          WHERE teacher_id = $1 AND icon_key IN ('__academy_banner__', '__academy_logo__')`,
        [userId],
      ),
      database.query(
        `SELECT logo_url FROM mcq_studio_channels WHERE user_id = $1 LIMIT 1`,
        [userId],
      ),
      database.query(
        `SELECT logo_url FROM mcq_studio_teachers WHERE id = $1 LIMIT 1`,
        [userId],
      ),
    ]);
    const bannerRow = hiddenRes.rows.find((r) => String(r.icon_key) === '__academy_banner__');
    const logoRow = hiddenRes.rows.find((r) => String(r.icon_key) === '__academy_logo__');
    const bannerUrl = String(bannerRow?.logo_url ?? '');
    const logoUrl = String(
      (logoRow ? logoRow.logo_url : '') ||
      chRes.rows[0]?.logo_url ||
      teacherRes.rows[0]?.logo_url ||
      '',
    );
    return { bannerUrl, logoUrl };
  };

  router.get('/mcq-studio/academy-branding', requireMcqTeacher, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const branding = await loadAcademyBranding(user.id);
    response.set('Cache-Control', 'no-store').json(branding);
  }));

  router.put('/mcq-studio/academy-branding', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const data = parseBody(academyBrandingSchema, request);

    const upsertHiddenBrandingRow = async (key: '__academy_banner__' | '__academy_logo__', value: string) => {
      const existing = await database.query(
        `SELECT id FROM mcq_studio_mart_folders
          WHERE teacher_id = $1 AND icon_key = $2
          LIMIT 1`,
        [user.id, key],
      );
      if (existing.rows[0]) {
        await database.query(
          `UPDATE mcq_studio_mart_folders
              SET logo_url = $1, updated_at = NOW()
            WHERE id = $2 AND teacher_id = $3`,
          [value, String(existing.rows[0].id), user.id],
        );
      } else if (value) {
        const rowId = `mcqmf-${key === '__academy_banner__' ? 'bnr' : 'lgo'}-${randomUUID().slice(0, 10)}`;
        await database.query(
          `INSERT INTO mcq_studio_mart_folders (
             id, teacher_id, parent_folder_id, name, description, icon_key, logo_url,
             sell_b2c, b2c_price_paise, sell_b2b, b2b_price_paise, is_published
           ) VALUES ($1,$2,NULL,$3,'',$3,$4,false,0,false,0,false)`,
          [rowId, user.id, key, value],
        );
      }
    };

    if (data.bannerUrl !== undefined) {
      await upsertHiddenBrandingRow('__academy_banner__', data.bannerUrl);
    }

    if (data.logoUrl !== undefined) {
      await Promise.all([
        upsertHiddenBrandingRow('__academy_logo__', data.logoUrl),
        database.query(
          `UPDATE mcq_studio_channels SET logo_url = $1, updated_at = NOW() WHERE user_id = $2`,
          [data.logoUrl, user.id],
        ),
        database.query(
          `UPDATE mcq_studio_teachers SET logo_url = $1, updated_at = NOW() WHERE id = $2`,
          [data.logoUrl, user.id],
        ),
      ]);
    }

    const branding = await loadAcademyBranding(user.id);
    response.json({ ok: true, ...branding });
  }));

  router.get('/mcq-studio/mart-folders', requireMcqTeacher, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const folders = await loadTeacherMartFolders(user.id);
    response.set('Cache-Control', 'no-store').json({ folders });
  }));

  router.post('/mcq-studio/mart-folders', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const data = parseBody(martFolderCreateSchema, request);
    let parentId: string | null = data.parentFolderId || null;
    if (parentId) {
      const parentCheck = await database.query(
        'SELECT id FROM mcq_studio_mart_folders WHERE id = $1 AND teacher_id = $2 LIMIT 1',
        [parentId, user.id],
      );
      if (!parentCheck.rows[0]) throw new HttpError(404, 'Parent folder not found.', 'NOT_FOUND');
    }
    const id = `mcqmf-${randomUUID().slice(0, 12)}`;
    await database.query(
      `INSERT INTO mcq_studio_mart_folders (
         id, teacher_id, parent_folder_id, name, description, icon_key, logo_url,
         sell_b2c, b2c_price_paise, sell_b2b, b2b_price_paise, is_published
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        id,
        user.id,
        parentId,
        data.name,
        data.description,
        data.iconKey || 'folder',
        data.logoUrl || '',
        data.sellB2c,
        Math.round(data.b2cPriceInr * 100),
        data.sellB2b,
        Math.round(data.b2bPriceInr * 100),
        data.isPublished,
      ],
    );
    if (
      data.b2bSharePercent !== undefined ||
      data.b2bDemoTestIds !== undefined ||
      data.validityDays !== undefined ||
      data.freeDemoDays !== undefined
    ) {
      await upsertMartFolderB2bMeta(user.id, id, {
        b2bSharePercent: data.b2bSharePercent,
        b2bDemoTestIds: data.b2bDemoTestIds,
        validityDays: data.validityDays,
        freeDemoDays: data.freeDemoDays,
      });
    }
    const folders = await loadTeacherMartFolders(user.id);
    const folder = folders.find((f) => f.id === id) ?? null;
    response.status(201).json({ folder, folders });
  }));

  router.patch('/mcq-studio/mart-folders/:id', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Mart folder not found.', 'NOT_FOUND');
    const data = parseBody(martFolderUpdateSchema, request);
    const [existing, metaRes] = await Promise.all([
      database.query(
        'SELECT * FROM mcq_studio_mart_folders WHERE id = $1 AND teacher_id = $2 LIMIT 1',
        [id, user.id],
      ),
      database.query(
        `SELECT description FROM mcq_studio_mart_folders
          WHERE teacher_id = $1 AND icon_key = '__b2b_meta__' AND name = $2
          LIMIT 1`,
        [user.id, id],
      ),
    ]);
    const cur = existing.rows[0];
    if (!cur) throw new HttpError(404, 'Mart folder not found.', 'NOT_FOUND');
    const curMeta = metaRes.rows[0] ? parseB2bMetaRow(metaRes.rows[0].description) : { ...DEFAULT_B2B_META, b2bDemoTestIds: [] };

    const nextB2cPaise = data.b2cPriceInr !== undefined ? Math.round(data.b2cPriceInr * 100) : Number(cur.b2c_price_paise ?? 0);
    if (curMeta.isImportedB2b && curMeta.minFloorPricePaise > 0 && nextB2cPaise < curMeta.minFloorPricePaise) {
      throw new HttpError(
        400,
        `Minimum price locked at ₹${Math.round(curMeta.minFloorPricePaise / 100)} by original creator — you can increase it, not lower it.`,
        'FLOOR_PRICE_LOCKED',
      );
    }

    await database.query(
      `UPDATE mcq_studio_mart_folders
          SET name = $1,
              description = $2,
              icon_key = $3,
              logo_url = $4,
              sell_b2c = $5,
              b2c_price_paise = $6,
              sell_b2b = $7,
              b2b_price_paise = $8,
              is_published = $9,
              updated_at = now()
        WHERE id = $10 AND teacher_id = $11`,
      [
        data.name ?? cur.name,
        data.description ?? cur.description,
        data.iconKey ?? cur.icon_key,
        data.logoUrl !== undefined ? data.logoUrl : cur.logo_url,
        data.sellB2c !== undefined ? data.sellB2c : cur.sell_b2c,
        nextB2cPaise,
        curMeta.isImportedB2b ? false : (data.sellB2b !== undefined ? data.sellB2b : cur.sell_b2b),
        data.b2bPriceInr !== undefined ? Math.round(data.b2bPriceInr * 100) : Number(cur.b2b_price_paise ?? 0),
        data.isPublished !== undefined ? data.isPublished : cur.is_published,
        id,
        user.id,
      ],
    );
    if (
      !curMeta.isImportedB2b &&
      (
        data.b2bSharePercent !== undefined ||
        data.b2bDemoTestIds !== undefined ||
        data.validityDays !== undefined ||
        data.freeDemoDays !== undefined
      )
    ) {
      await upsertMartFolderB2bMeta(user.id, id, {
        b2bSharePercent: data.b2bSharePercent,
        b2bDemoTestIds: data.b2bDemoTestIds,
        validityDays: data.validityDays,
        freeDemoDays: data.freeDemoDays,
      });
    }
    const folders = await loadTeacherMartFolders(user.id);
    const folder = folders.find((f) => f.id === id) ?? null;
    response.json({ folder, folders });
  }));

  router.delete('/mcq-studio/mart-folders/:id', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Mart folder not found.', 'NOT_FOUND');
    const del = await database.query(
      'DELETE FROM mcq_studio_mart_folders WHERE id = $1 AND teacher_id = $2 RETURNING id',
      [id, user.id],
    );
    if (!del.rows[0]) throw new HttpError(404, 'Mart folder not found.', 'NOT_FOUND');
    const folders = await loadTeacherMartFolders(user.id);
    response.json({ ok: true, id, folders });
  }));

  router.post('/mcq-studio/mart-folders/:id/tests', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const id = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Mart folder not found.', 'NOT_FOUND');
    const data = parseBody(martFolderTestsSchema, request);
    const folderCheck = await database.query(
      'SELECT id, name, description, icon_key FROM mcq_studio_mart_folders WHERE id = $1 AND teacher_id = $2 LIMIT 1',
      [id, user.id],
    );
    const targetFolder = folderCheck.rows[0];
    if (!targetFolder) throw new HttpError(404, 'Mart folder not found.', 'NOT_FOUND');

    // Auto-sync ONLY when Interconnected mode (icon_key = 'folder:sync') is enabled on this folder
    let targetFolderIds: string[] = [id];
    if (String(targetFolder.icon_key ?? '') === 'folder:sync') {
      const matchingFoldersRes = await database.query(
        `SELECT id
           FROM mcq_studio_mart_folders
          WHERE teacher_id = $1
            AND LEFT(COALESCE(icon_key, ''), 2) <> '__'
            AND (
              id = $2
              OR (
                icon_key = 'folder:sync'
                AND LOWER(TRIM(name)) = LOWER(TRIM($3::text))
                AND (
                  COALESCE(TRIM(description), '') = ''
                  OR COALESCE(TRIM($4::text), '') = ''
                  OR LOWER(TRIM(description)) = LOWER(TRIM($4::text))
                )
              )
            )`,
        [user.id, id, String(targetFolder.name ?? ''), String(targetFolder.description ?? '')],
      );
      targetFolderIds = matchingFoldersRes.rows.map((r) => String(r.id));
    }

    const ownedTests = await database.query(
      'SELECT id FROM mcq_studio_question_folders WHERE teacher_id = $1 AND id = ANY($2::text[])',
      [user.id, data.testIds],
    );
    const ownedIds = ownedTests.rows.map((row) => String(row.id));
    for (const targetFid of targetFolderIds) {
      for (const testId of ownedIds) {
        const linkId = `mcqmft-${randomUUID().slice(0, 12)}`;
        await database.query(
          `INSERT INTO mcq_studio_mart_folder_tests (id, mart_folder_id, test_folder_id, teacher_id)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (mart_folder_id, test_folder_id) DO NOTHING`,
          [linkId, targetFid, testId, user.id],
        );
      }
    }
    // Automatically erase individual per-test price when imported into a folder — folder package price applies instead
    if (ownedIds.length > 0) {
      await database.query(
        `UPDATE mcq_studio_question_folders
            SET price_paise = 0,
                is_free = true,
                updated_at = NOW()
          WHERE teacher_id = $1 AND id = ANY($2::text[])`,
        [user.id, ownedIds],
      );
    }
    const folders = await loadTeacherMartFolders(user.id);
    response.status(201).json({ folders, erasedTestIds: ownedIds, syncedFolderCount: targetFolderIds.length });
  }));

  router.post('/mcq-studio/mart-folders/:id/import-folders', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const targetId = String(request.params.id ?? '');
    if (!UUID_OR_ID.test(targetId)) throw new HttpError(404, 'Target folder not found.', 'NOT_FOUND');

    const rawBody = (request.body ?? {}) as Record<string, unknown>;
    const rawIds = Array.isArray(rawBody.sourceFolderIds)
      ? rawBody.sourceFolderIds.map((x) => String(x ?? '').trim()).filter((x) => UUID_OR_ID.test(x))
      : [];
    const interconnected = rawBody.interconnected !== false;
    const sourceFolderIds = Array.from(new Set(rawIds)).slice(0, 25);
    if (sourceFolderIds.length === 0) {
      throw new HttpError(400, 'Please select at least one folder to import.', 'INVALID_INPUT');
    }

    const allFolders = await loadTeacherMartFolders(user.id);
    const folderMap = new Map(allFolders.map((f) => [f.id, f]));
    if (!folderMap.has(targetId)) {
      throw new HttpError(404, 'Target folder not found.', 'NOT_FOUND');
    }

    // Prevent circular imports (cannot import target folder itself or any of its ancestors)
    const ancestorIds = new Set<string>([targetId]);
    let cursor = folderMap.get(targetId)?.parentFolderId ?? null;
    while (cursor && !ancestorIds.has(cursor)) {
      ancestorIds.add(cursor);
      cursor = folderMap.get(cursor)?.parentFolderId ?? null;
    }

    const childrenByParent = new Map<string, typeof allFolders>();
    for (const f of allFolders) {
      if (f.parentFolderId) {
        const list = childrenByParent.get(f.parentFolderId) ?? [];
        list.push(f);
        childrenByParent.set(f.parentFolderId, list);
      }
    }

    let importedFolderCount = 0;
    let importedTestCount = 0;

    const cloneSubtree = async (srcId: string, newParentId: string, depth: number): Promise<void> => {
      if (depth > 8) return;
      const src = folderMap.get(srcId);
      if (!src) return;

      // Deduplication guard: if target parent already has a child with the same normalized name, merge into it
      const existingSibling = await database.query(
        `SELECT id FROM mcq_studio_mart_folders
          WHERE teacher_id = $1 AND parent_folder_id = $2 AND LOWER(TRIM(name)) = LOWER(TRIM($3::text))
          LIMIT 1`,
        [user.id, newParentId, String(src.name ?? '')],
      );

      const targetIconKey = interconnected ? 'folder:sync' : 'folder';
      if (interconnected && src.iconKey !== 'folder:sync') {
        await database.query(
          `UPDATE mcq_studio_mart_folders SET icon_key = 'folder:sync', updated_at = NOW() WHERE id = $1 AND teacher_id = $2`,
          [src.id, user.id],
        );
      }

      let newId: string;
      if (existingSibling.rows[0]) {
        newId = String(existingSibling.rows[0].id);
        await database.query(
          `UPDATE mcq_studio_mart_folders SET icon_key = $1, updated_at = NOW() WHERE id = $2 AND teacher_id = $3`,
          [targetIconKey, newId, user.id],
        );
      } else {
        newId = `mcqmf-${randomUUID().slice(0, 12)}`;
        await database.query(
          `INSERT INTO mcq_studio_mart_folders (
             id, teacher_id, parent_folder_id, name, description, icon_key, logo_url,
             sell_b2c, b2c_price_paise, sell_b2b, b2b_price_paise, is_published
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
          [
            newId,
            user.id,
            newParentId,
            src.name,
            src.description || '',
            targetIconKey,
            src.logoUrl || '',
            Boolean(src.sellB2c),
            Number(src.b2cPricePaise ?? 0),
            Boolean(src.sellB2b),
            Number(src.b2bPricePaise ?? 0),
            Boolean(src.isPublished),
          ],
        );
      }
      importedFolderCount += 1;

      for (const testId of src.testIds) {
        const linkId = `mcqmft-${randomUUID().slice(0, 12)}`;
        const ins = await database.query(
          `INSERT INTO mcq_studio_mart_folder_tests (id, mart_folder_id, test_folder_id, teacher_id)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (mart_folder_id, test_folder_id) DO NOTHING`,
          [linkId, newId, testId, user.id],
        );
        if ((ins.rowCount ?? 0) > 0) importedTestCount += 1;
      }

      const kids = childrenByParent.get(srcId) ?? [];
      for (const kid of kids) {
        await cloneSubtree(kid.id, newId, depth + 1);
      }
    };

    for (const srcId of sourceFolderIds) {
      if (!folderMap.has(srcId) || ancestorIds.has(srcId)) continue;
      await cloneSubtree(srcId, targetId, 0);
    }

    if (importedFolderCount === 0) {
      throw new HttpError(400, 'Selected folder(s) cannot be imported into this folder (circular or invalid).', 'INVALID_INPUT');
    }

    const folders = await loadTeacherMartFolders(user.id);
    response.status(201).json({ folders, importedFolderCount, importedTestCount });
  }));

  router.delete('/mcq-studio/mart-folders/:id/tests/:testId', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const id = String(request.params.id ?? '');
    const testId = String(request.params.testId ?? '');
    if (!UUID_OR_ID.test(id) || !UUID_OR_ID.test(testId)) {
      throw new HttpError(404, 'Link not found.', 'NOT_FOUND');
    }
    const folderCheck = await database.query(
      'SELECT id, name, description, icon_key FROM mcq_studio_mart_folders WHERE id = $1 AND teacher_id = $2 LIMIT 1',
      [id, user.id],
    );
    const targetFolder = folderCheck.rows[0];
    if (targetFolder && String(targetFolder.icon_key ?? '') === 'folder:sync') {
      const matchingFoldersRes = await database.query(
        `SELECT id
           FROM mcq_studio_mart_folders
          WHERE teacher_id = $1
            AND LEFT(COALESCE(icon_key, ''), 2) <> '__'
            AND (
              id = $2
              OR (
                icon_key = 'folder:sync'
                AND LOWER(TRIM(name)) = LOWER(TRIM($3::text))
                AND (
                  COALESCE(TRIM(description), '') = ''
                  OR COALESCE(TRIM($4::text), '') = ''
                  OR LOWER(TRIM(description)) = LOWER(TRIM($4::text))
                )
              )
            )`,
        [user.id, id, String(targetFolder.name ?? ''), String(targetFolder.description ?? '')],
      );
      const targetFolderIds = matchingFoldersRes.rows.map((r) => String(r.id));
      await database.query(
        'DELETE FROM mcq_studio_mart_folder_tests WHERE mart_folder_id = ANY($1::text[]) AND test_folder_id = $2 AND teacher_id = $3',
        [targetFolderIds, testId, user.id],
      );
      const folders = await loadTeacherMartFolders(user.id);
      response.json({ ok: true, folders, syncedFolderCount: targetFolderIds.length });
      return;
    }
    await database.query(
      'DELETE FROM mcq_studio_mart_folder_tests WHERE mart_folder_id = $1 AND test_folder_id = $2 AND teacher_id = $3',
      [id, testId, user.id],
    );
    const folders = await loadTeacherMartFolders(user.id);
    response.json({ ok: true, folders, syncedFolderCount: 1 });
  }));

  // ================= CREATE MCQ BY AI (CHATGPT / OPENAI + GEMINI) =================
  router.post('/mcq-studio/ai/generate-mcqs', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const body = (request.body ?? {}) as Record<string, unknown>;
    const rawSourceMode = String(body.sourceMode ?? 'topic').trim().toLowerCase();
    const sourceMode: 'topic' | 'image' | 'pdf' =
      rawSourceMode === 'image' ? 'image' : rawSourceMode === 'pdf' ? 'pdf' : 'topic';
    const topic = String(body.topic ?? '').trim().slice(0, 300);
    const subject = String(body.subject ?? 'General').trim().slice(0, 120);
    const course = String(body.course ?? 'Competitive Exam').trim().slice(0, 120);
    const language = String(body.language ?? 'English').trim().slice(0, 40);
    const difficulty = ['Easy', 'Medium', 'Hard', 'Mixed'].includes(String(body.difficulty))
      ? String(body.difficulty)
      : 'Medium';
    const ALLOWED_QUESTION_TYPES = [
      'Standard Conceptual MCQ',
      'Numerical / Problem Solving',
      'Assertion & Reason',
      'Statement-Based (I & II)',
      'Fill in the Blank',
      'Previous Year (PYQ) Style',
      'Mixed Exam Pattern',
    ] as const;
    const rawQuestionType = String(body.questionType ?? '').trim();
    const questionType = (ALLOWED_QUESTION_TYPES as readonly string[]).includes(rawQuestionType)
      ? rawQuestionType
      : 'Standard Conceptual MCQ';
    const notesText = String(body.notesText ?? '').trim().slice(0, 24000);
    const imageDataUrl = typeof body.imageDataUrl === 'string' ? body.imageDataUrl.trim() : '';
    const pdfDataUrl = typeof body.pdfDataUrl === 'string' ? body.pdfDataUrl.trim() : '';
    const pdfFileName = String(body.pdfFileName ?? 'study-material.pdf').trim().slice(0, 120) || 'study-material.pdf';
    const count = Math.max(1, Math.min(200, Math.floor(Number(body.count) || 10)));

    if (sourceMode === 'image') {
      if (!/^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(imageDataUrl)) {
        throw new HttpError(400, 'Please upload a valid question paper image (JPG/PNG/WebP).', 'VALIDATION_ERROR');
      }
    } else if (sourceMode === 'pdf') {
      if (!/^data:application\/pdf;base64,[A-Za-z0-9+/=]+$/i.test(pdfDataUrl)) {
        throw new HttpError(400, 'Please upload a valid PDF document.', 'VALIDATION_ERROR');
      }
    } else if (!topic && !notesText) {
      throw new HttpError(400, 'Please enter a topic/syllabus prompt or paste study notes.', 'VALIDATION_ERROR');
    }

    type AiMcqItem = {
      questionText: string;
      options: [string, string, string, string];
      correctIndex: number;
      explanation: string;
      difficulty: 'Easy' | 'Medium' | 'Hard';
    };

    const stripOptionPrefix = (value: string): string =>
      value.replace(/^\s*(?:option\s*)?(?:\(?[A-Da-d1-4]\)|[A-Da-d1-4][.):-])\s+/i, '').trim();

    const parseCorrectIndex = (r: Record<string, unknown>, opts: string[]): number => {
      const raw = r.correctIndex ?? r.correct_index ?? r.correctOption ?? r.answer;
      if (typeof raw === 'number' && Number.isInteger(raw)) {
        if (raw >= 0 && raw < 4) return raw;
        if (raw >= 1 && raw <= 4) return raw - 1;
      }
      if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (/^[0-3]$/.test(trimmed)) return Number(trimmed);
        if (/^[1-4]$/.test(trimmed)) return Number(trimmed) - 1;
        const letterMatch = trimmed.match(/^(?:option\s*)?\(?([A-Da-d])\)?[.)]?$/i);
        if (letterMatch) {
          return letterMatch[1].toUpperCase().charCodeAt(0) - 65;
        }
        const matchedOpt = opts.findIndex((o) => o.toLowerCase() === trimmed.toLowerCase());
        if (matchedOpt >= 0) return matchedOpt;
      }
      return 0;
    };

    const sanitizeItems = (raw: unknown, maxLimit: number): AiMcqItem[] => {
      if (!Array.isArray(raw)) return [];
      const out: AiMcqItem[] = [];
      for (const entry of raw) {
        if (!entry || typeof entry !== 'object') continue;
        const r = entry as Record<string, unknown>;
        const qText = String(r.questionText ?? r.question ?? '').trim();
        const optsRaw = Array.isArray(r.options)
          ? r.options.map((o) => stripOptionPrefix(String(o ?? '').trim())).filter(Boolean)
          : [];
        if (!qText || optsRaw.length < 4) continue;
        const fourOpts: [string, string, string, string] = [optsRaw[0], optsRaw[1], optsRaw[2], optsRaw[3]];
        const safeIdx = parseCorrectIndex(r, fourOpts);
        const diffRaw = String(r.difficulty ?? (difficulty === 'Mixed' ? 'Medium' : difficulty));
        const safeDiff: 'Easy' | 'Medium' | 'Hard' =
          difficulty === 'Easy' || difficulty === 'Medium' || difficulty === 'Hard'
            ? difficulty
            : diffRaw === 'Easy' || diffRaw === 'Hard'
              ? diffRaw
              : 'Medium';
        out.push({
          questionText: qText,
          options: fourOpts,
          correctIndex: safeIdx,
          explanation: String(r.explanation ?? '').trim(),
          difficulty: safeDiff,
        });
      }
      return out.slice(0, maxLimit);
    };

    const questionTypeRule: Record<string, string> = {
      'Standard Conceptual MCQ':
        'Create direct, authentic single-best-answer exam MCQs testing real concepts, facts, or applications with 4 plausible distractors.',
      'Numerical / Problem Solving':
        'Create real solvable numerical, formula-based, or logical calculation problems with concrete values and exact numerical/unit options. Show the step-by-step calculation in the explanation.',
      'Assertion & Reason':
        'Format every questionText as "Assertion (A): <statement>\\nReason (R): <statement>" with standard 4 Assertion-Reason options (both true & R explains A / both true & R does not explain A / A true & R false / A false & R true), written in the requested language.',
      'Statement-Based (I & II)':
        'Format every questionText with two numbered statements ("Statement I: ...\\nStatement II: ...\\nWhich of the above statements is/are correct?") and 4 options (Only I / Only II / Both I and II / Neither I nor II), written in the requested language.',
      'Fill in the Blank':
        'Format every questionText as a complete exam sentence, rule, or formula with a single "______" blank and 4 concise fill-in options.',
      'Previous Year (PYQ) Style':
        'Create authentic Indian competitive exam PYQ-style questions focusing on frequently tested articles, dates, formulas, exceptions, chronology, or tricky exam traps.',
      'Mixed Exam Pattern':
        'Create a realistic exam mix combining conceptual, factual, application/numerical, and statement-based MCQs appropriate for the subject and exam.',
    };

    const difficultyRule: Record<string, string> = {
      Easy: 'STRICTLY EASY difficulty: direct foundational concepts, definitions, and single-step recall suitable for beginners. Mark every question difficulty as "Easy".',
      Medium: 'STRICTLY MEDIUM difficulty: standard competitive-exam conceptual understanding and application questions. Mark every question difficulty as "Medium".',
      Hard: 'STRICTLY HARD difficulty: analytical, tricky, multi-step, exception-based, or high-order competitive-exam questions. Mark every question difficulty as "Hard".',
      Mixed: 'MIXED difficulty: balanced distribution of Easy, Medium, and Hard questions.',
    };

    const languageRule =
      language.toLowerCase() === 'hindi'
        ? 'Write questionText, all 4 options, and explanation strictly in natural, exam-grade Devanagari Hindi (numbers, chemical/math symbols, and standard abbreviations allowed).'
        : language.toLowerCase() === 'bilingual'
          ? 'Write each questionText and each option bilingually as "English text / हिंदी अनुवाद" so both English and Hindi medium students can read it clearly.'
          : 'Write questionText, all 4 options, and explanation in clear, standard Indian exam English.';

    const buildPrompt = (batchCount: number, batchIdx: number, totalBatches: number): string => {
      if (sourceMode === 'image') {
        return [
          'You are given an uploaded photo/photocopy/scan of a question paper or study sheet.',
          'TASK: Extract ONLY the exact questions that are actually visible inside the uploaded image.',
          'CRITICAL RULES:',
          '- Extract ONLY the questions present in the image — do NOT invent, fabricate, or add extra questions that are not printed/written in the image.',
          '- If the image contains 3 questions, return exactly 3. If it contains 15 questions, return exactly 15.',
          '- Preserve the exact question wording and 4 options from the image (if an option is slightly cut off or the image only shows short-answer questions, form 4 clean plausible options faithfully around the printed question).',
          '- Identify the factually correct option (correctIndex 0-3) and write a concise explanation.',
          `Course/Exam context: ${course} | Subject: ${subject}`,
          topic ? `Teacher hint / focus: ${topic}` : '',
          `Language Rule: ${languageRule}`,
          '- Do NOT prefix options with "A.", "B.", "(a)", or "1)" — return clean option text only.',
          '- Return ONLY a valid JSON object with key "questions":',
          '{"questions":[{"questionText":"...","options":["...","...","...","..."],"correctIndex":1,"explanation":"...","difficulty":"Easy|Medium|Hard"}]}',
        ]
          .filter(Boolean)
          .join('\n');
      }

      const batchNote =
        totalBatches > 1
          ? `Batch ${batchIdx + 1} of ${totalBatches}: Generate ${batchCount} completely UNIQUE, non-overlapping questions covering distinct sections/concepts (Part ${batchIdx + 1} of ${totalBatches}) so there is zero duplication with other batches.`
          : '';

      return [
        sourceMode === 'pdf'
          ? `Generate exactly ${batchCount} real, exam-ready Multiple Choice Questions (MCQs) strictly based on the attached PDF document ("${pdfFileName}").`
          : `Generate exactly ${batchCount} real, exam-ready Multiple Choice Questions (MCQs) for Indian competitive / academic exams.`,
        `Course/Exam: ${course}`,
        `Subject: ${subject}`,
        topic ? `Topic / Syllabus Prompt: ${topic}` : '',
        `Question Type / Pattern: ${questionType}`,
        `Pattern Rule: ${questionTypeRule[questionType] || questionTypeRule['Standard Conceptual MCQ']}`,
        `Difficulty: ${difficulty}`,
        `Difficulty Rule: ${difficultyRule[difficulty] || difficultyRule.Medium}`,
        `Language: ${language}`,
        `Language Rule: ${languageRule}`,
        batchNote,
        notesText ? `Reference Study Notes (base the questions strictly on these notes):\n${notesText}` : '',
        `Strict Quality Rules:`,
        `- Every question must test genuine subject knowledge (real facts, formulas, dates, grammar, calculations, or concepts from ${subject}${topic ? ` — ${topic}` : ''}).`,
        `- NEVER write generic meta/placeholder questions like "Which of the following statements best describes key concept #1..." or placeholder options like "Primary verified principle...".`,
        `- Do NOT prefix options with "A.", "B.", "(a)", or "1)" — return clean option text only.`,
        `- Distribute correctIndex evenly across 0, 1, 2, and 3 (do NOT make 0 the answer for every question).`,
        `- Return ONLY a valid JSON object with key "questions" containing an array of ${batchCount} objects:`,
        `{"questions":[{"questionText":"...","options":["...","...","...","..."],"correctIndex":2,"explanation":"...","difficulty":"Easy|Medium|Hard"}]}`,
      ]
        .filter(Boolean)
        .join('\n');
    };

    const egressSetting = (process.env.RESEND_EGRESS_ADDRESS ?? '').trim();
    const egress = egressSetting ? parseEgressAddress(egressSetting) : null;

    const postAiJson = async (
      url: URL,
      headers: Record<string, string>,
      payload: unknown,
      timeoutMs = 90_000,
    ): Promise<{ status: number; body: string }> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const bodyStr = JSON.stringify(payload);
      try {
        if (egress) {
          return await postThroughEgressWithResponse(egress, url, headers, bodyStr, controller.signal);
        }
        const res = await fetch(url, {
          method: 'POST',
          headers,
          body: bodyStr,
          signal: controller.signal,
        });
        return { status: res.status, body: await res.text().catch(() => '') };
      } finally {
        clearTimeout(timer);
      }
    };

    const extractBalancedJsonObjects = (text: string): unknown[] => {
      const results: unknown[] = [];
      let depth = 0;
      let start = -1;
      let inString = false;
      let escaped = false;
      for (let i = 0; i < text.length; i += 1) {
        const ch = text[i];
        if (inString) {
          if (escaped) {
            escaped = false;
          } else if (ch === '\\') {
            escaped = true;
          } else if (ch === '"') {
            inString = false;
          }
          continue;
        }
        if (ch === '"') {
          inString = true;
          continue;
        }
        if (ch === '{') {
          if (depth === 0) start = i;
          depth += 1;
        } else if (ch === '}') {
          if (depth > 0) {
            depth -= 1;
            if (depth === 0 && start >= 0) {
              const candidate = text.slice(start, i + 1);
              try {
                const obj = JSON.parse(candidate) as Record<string, unknown>;
                if (obj && typeof obj === 'object' && Array.isArray(obj.options)) {
                  results.push(obj);
                }
              } catch {
                // ignore malformed object fragment
              }
              start = -1;
            }
          }
        }
      }
      return results;
    };

    const parseAiJsonItems = (rawText: string, maxLimit: number): AiMcqItem[] => {
      const cleaned = rawText
        .replace(/^\uFEFF/, '')
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();
      if (!cleaned) return [];

      const tryExtractFromParsed = (parsed: unknown): AiMcqItem[] => {
        if (Array.isArray(parsed)) return sanitizeItems(parsed, maxLimit);
        if (parsed && typeof parsed === 'object') {
          const obj = parsed as Record<string, unknown>;
          if (Array.isArray(obj.questions)) return sanitizeItems(obj.questions, maxLimit);
          if (Array.isArray(obj.mcqs)) return sanitizeItems(obj.mcqs, maxLimit);
          if (Array.isArray(obj.items)) return sanitizeItems(obj.items, maxLimit);
        }
        return [];
      };

      try {
        const items = tryExtractFromParsed(JSON.parse(cleaned));
        if (items.length > 0) return items;
      } catch {
        // fall through to recovery parsers
      }

      // Recovery 1: extract outermost {...} or [...] block if model added surrounding prose
      const firstBrace = cleaned.indexOf('{');
      const lastBrace = cleaned.lastIndexOf('}');
      if (firstBrace >= 0 && lastBrace > firstBrace) {
        try {
          const items = tryExtractFromParsed(JSON.parse(cleaned.slice(firstBrace, lastBrace + 1)));
          if (items.length > 0) return items;
        } catch {
          // continue to truncated-array recovery
        }
      }
      const firstBracket = cleaned.indexOf('[');
      const lastBracket = cleaned.lastIndexOf(']');
      if (firstBracket >= 0 && lastBracket > firstBracket) {
        try {
          const items = tryExtractFromParsed(JSON.parse(cleaned.slice(firstBracket, lastBracket + 1)));
          if (items.length > 0) return items;
        } catch {
          // continue to truncated-array recovery
        }
      }

      // Recovery 2: salvage complete MCQ objects from truncated JSON output
      const arrayStart = cleaned.indexOf('[');
      if (arrayStart >= 0) {
        const salvaged = extractBalancedJsonObjects(cleaned.slice(arrayStart + 1));
        if (salvaged.length > 0) {
          return sanitizeItems(salvaged, maxLimit);
        }
      }

      return [];
    };

    const extractProviderError = (provider: string, status: number, bodyText: string): string => {
      try {
        const parsed = JSON.parse(bodyText) as { error?: { message?: string; code?: string } };
        const msg = parsed.error?.message || parsed.error?.code;
        if (msg) return `${provider} HTTP ${status}: ${msg.slice(0, 180)}`;
      } catch {
        // ignore non-JSON error body
      }
      return `${provider} HTTP ${status}`;
    };

    const parseDataUrlParts = (dataUrl: string): { mimeType: string; base64: string } | null => {
      const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/i);
      if (!match) return null;
      return { mimeType: match[1], base64: match[2] };
    };

    // Build batch plan: image mode = 1 extraction call; topic/pdf mode = chunks of max 15 MCQs for fast, reliable JSON
    const BATCH_SIZE = 15;
    const batchSizes: number[] = [];
    if (sourceMode === 'image') {
      batchSizes.push(200);
    } else {
      let remaining = count;
      while (remaining > 0) {
        const nextSize = Math.min(BATCH_SIZE, remaining);
        batchSizes.push(nextSize);
        remaining -= nextSize;
      }
    }

    const aiErrors: string[] = [];
    const openaiKey = (process.env.OPENAI_API_KEY || '').trim();
    const openaiModel = (process.env.OPENAI_MCQ_MODEL || 'gpt-4o-mini').trim();
    const geminiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
    const geminiModels = Array.from(
      new Set(
        [
          (process.env.GEMINI_MCQ_MODEL || '').trim(),
          (process.env.GEMINI_AI_MENTOR_MODEL || '').trim(),
          'gemini-3.5-flash-lite',
          'gemini-3.5-flash',
          'gemini-2.5-flash',
          'gemini-2.5-flash-lite',
        ].filter(Boolean),
      ),
    );
    let usedGeminiModel = geminiModels[0] || 'gemini-3.5-flash-lite';

    const runOpenAiBatch = async (batchCount: number, batchIdx: number, totalBatches: number): Promise<AiMcqItem[]> => {
      const batchPrompt = buildPrompt(batchCount, batchIdx, totalBatches);
      let userContent: unknown = batchPrompt;
      if (sourceMode === 'image') {
        userContent = [
          { type: 'text', text: batchPrompt },
          { type: 'image_url', image_url: { url: imageDataUrl, detail: 'high' } },
        ];
      } else if (sourceMode === 'pdf') {
        userContent = [
          { type: 'file', file: { filename: pdfFileName, file_data: pdfDataUrl } },
          { type: 'text', text: batchPrompt },
        ];
      }
      const isReasoningModel = /^(?:o1|o3|o4|gpt-5)/i.test(openaiModel);
      const openaiPayload: Record<string, unknown> = {
        model: openaiModel,
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content:
              'You are a senior Indian exam paper setter (SSC, UPSC, NEET, JEE, MPPSC, Banking, Board Exams) for MCQCast. Generate or extract authentic, factually accurate, exam-grade MCQs strictly following the requested Source, Question Type, Subject, Topic, Difficulty, and Language. Never output meta or placeholder questions. Always respond with valid JSON {"questions":[...]}.',
          },
          { role: 'user', content: userContent },
        ],
      };
      if (isReasoningModel) {
        openaiPayload.max_completion_tokens = 8192;
      } else {
        openaiPayload.temperature = sourceMode === 'image' ? 0.15 : 0.45;
        openaiPayload.max_tokens = 8192;
      }
      const openaiRes = await postAiJson(
        new URL('https://api.openai.com/v1/chat/completions'),
        {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${openaiKey}`,
        },
        openaiPayload,
      );
      if (openaiRes.status >= 200 && openaiRes.status <= 299) {
        try {
          const data = JSON.parse(openaiRes.body) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const rawText = data.choices?.[0]?.message?.content ?? '';
          return parseAiJsonItems(rawText, batchCount);
        } catch {
          aiErrors.push('OpenAI returned malformed JSON response');
          return [];
        }
      }
      const detail = extractProviderError('OpenAI', openaiRes.status, openaiRes.body);
      aiErrors.push(detail);
      console.error('[mcqcast:ai] OpenAI HTTP error:', openaiRes.status, openaiRes.body.slice(0, 300));
      return [];
    };

    const runGeminiBatch = async (batchCount: number, batchIdx: number, totalBatches: number): Promise<AiMcqItem[]> => {
      const batchPrompt = buildPrompt(batchCount, batchIdx, totalBatches);
      const parts: Array<Record<string, unknown>> = [];
      if (sourceMode === 'image') {
        const parsed = parseDataUrlParts(imageDataUrl);
        if (parsed) {
          parts.push({ inlineData: { mimeType: parsed.mimeType, data: parsed.base64 } });
        }
      } else if (sourceMode === 'pdf') {
        const parsed = parseDataUrlParts(pdfDataUrl);
        if (parsed) {
          parts.push({ inlineData: { mimeType: parsed.mimeType, data: parsed.base64 } });
        }
      }
      parts.push({ text: batchPrompt });

      for (const model of geminiModels) {
        const generationConfig: Record<string, unknown> = {
          temperature: sourceMode === 'image' ? 0.15 : 0.45,
          maxOutputTokens: 8192,
          responseMimeType: 'application/json',
        };
        if (/^gemini-2\.5/i.test(model)) {
          generationConfig.thinkingConfig = { thinkingBudget: 0 };
        }
        const geminiRes = await postAiJson(
          new URL(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`),
          {
            'Content-Type': 'application/json',
            'x-goog-api-key': geminiKey,
          },
          {
            contents: [{ role: 'user', parts }],
            generationConfig,
          },
        );
        if (geminiRes.status >= 200 && geminiRes.status <= 299) {
          try {
            const data = JSON.parse(geminiRes.body) as {
              candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }>;
            };
            const rawText = (data.candidates?.[0]?.content?.parts ?? [])
              .filter((p) => !p.thought && typeof p.text === 'string')
              .map((p) => p.text ?? '')
              .join('\n')
              .trim();
            const items = parseAiJsonItems(rawText, batchCount);
            if (items.length > 0) {
              usedGeminiModel = model;
              return items;
            }
            aiErrors.push(`Gemini(${model}) returned 0 parseable MCQs`);
          } catch {
            aiErrors.push(`Gemini(${model}) returned malformed JSON response`);
          }
          continue;
        }
        const detail = extractProviderError(`Gemini(${model})`, geminiRes.status, geminiRes.body);
        aiErrors.push(detail);
        console.error(`[mcqcast:ai] Gemini(${model}) HTTP error:`, geminiRes.status, geminiRes.body.slice(0, 300));
        // If API key itself is invalid (401/403), don't waste time trying other models
        if (geminiRes.status === 401 || geminiRes.status === 403) break;
      }
      return [];
    };

    const runBatchedProvider = async (
      runner: (batchCount: number, batchIdx: number, totalBatches: number) => Promise<AiMcqItem[]>,
      label: string,
    ): Promise<AiMcqItem[]> => {
      const collected: AiMcqItem[] = [];
      const seen = new Set<string>();
      const total = batchSizes.length;
      const concurrency = 2;
      for (let i = 0; i < total; i += concurrency) {
        const slice = batchSizes.slice(i, i + concurrency);
        const results = await Promise.all(
          slice.map(async (sz, offset) => {
            try {
              return await runner(sz, i + offset, total);
            } catch (err) {
              const msg = err instanceof Error ? err.message : String(err);
              aiErrors.push(`${label} error: ${msg}`);
              console.error(`[mcqcast:ai] ${label} batch failed:`, msg);
              return [];
            }
          }),
        );
        for (const batchItems of results) {
          for (const item of batchItems) {
            const key = item.questionText.toLowerCase().replace(/\s+/g, ' ').trim();
            if (!seen.has(key)) {
              seen.add(key);
              collected.push(item);
            }
          }
        }
        // If first wave completely failed, break early so fallback provider can run
        if (i === 0 && collected.length === 0) break;
      }
      return sourceMode === 'image' ? collected : collected.slice(0, count);
    };

    // 1. Primary: Gemini API (GEMINI_API_KEY — native topic, image & PDF support)
    if (geminiKey) {
      const items = await runBatchedProvider(runGeminiBatch, 'Gemini');
      if (items.length > 0) {
        response.json({ source: 'gemini', model: usedGeminiModel, sourceMode, questions: items });
        return;
      }
      if (aiErrors.length === 0) aiErrors.push('Gemini returned 0 valid MCQs');
    }

    // 2. Secondary: ChatGPT / OpenAI API (OPENAI_API_KEY)
    if (openaiKey) {
      const items = await runBatchedProvider(runOpenAiBatch, 'OpenAI');
      if (items.length > 0) {
        response.json({ source: 'openai', model: openaiModel, sourceMode, questions: items });
        return;
      }
      if (aiErrors.length === 0) aiErrors.push('OpenAI returned 0 valid MCQs');
    }

    // Never silently return fake placeholder MCQs when an AI key is configured and failed
    if (openaiKey || geminiKey) {
      throw new HttpError(
        502,
        `AI MCQ generation failed (${aiErrors.join(' | ') || 'provider error'}). Please verify OPENAI_API_KEY / GEMINI_API_KEY, billing/quota, and egress proxy on the server.`,
        'AI_GENERATION_FAILED',
      );
    }

    // Without any AI key configured, only allow Notes-to-MCQ extraction if real study notes were pasted
    const sentences = notesText
      .split(/(?<=[.!?।])\s+|\n+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 24 && s.length <= 260);

    if (sentences.length === 0) {
      throw new HttpError(
        503,
        'AI API key is not configured on the server yet. Add OPENAI_API_KEY or GEMINI_API_KEY in server env and restart the API container.',
        'AI_NOT_CONFIGURED',
      );
    }

    const fallback: AiMcqItem[] = [];
    const safeDiff: 'Easy' | 'Medium' | 'Hard' =
      difficulty === 'Easy' || difficulty === 'Hard' ? difficulty : 'Medium';

    const usableCount = Math.min(count, sentences.length);
    for (let i = 0; i < usableCount; i += 1) {
      const fact = sentences[i];
      const words = fact.split(/\s+/).filter((w) => w.length > 4);
      const keyTerm = (words[Math.floor(words.length / 2)] || subject).replace(/[^a-zA-Z0-9\u0900-\u097F-]/g, '');
      const blanked = keyTerm ? fact.replace(keyTerm, '______') : fact;
      fallback.push({
        questionText: `Based on ${subject}${topic ? ` (${topic})` : ''}, complete the statement: "${blanked}"`,
        options: [
          keyTerm || `${subject} Core Concept`,
          `Alternative ${subject} Factor`,
          `Secondary ${course} Rule`,
          'None of the above',
        ],
        correctIndex: 0,
        explanation: `Reference note: ${fact}`,
        difficulty: safeDiff,
      });
    }

    response.json({
      source: 'smart_local',
      sourceMode,
      questions: fallback,
    });
  }));

  // ================= MCQ UNIVERSE MELA (B2B CREATOR MARKETPLACE) =================
  router.get('/mcq-studio/universe-mela', requireMcqTeacher, asyncRoute(async (request, response) => {
    const user = userOf(request);

    // 1) Published B2B Course/Batch Folders
    const { rows: folderRows } = await database.query(
      `SELECT f.*,
              COALESCE(ch.channel_name, t.full_name, 'Creator Academy') AS academy_name,
              COALESCE(ch.logo_url, t.logo_url, '') AS academy_logo_url,
              COALESCE(ch.handle, '') AS channel_handle,
              COALESCE(t.full_name, 'Educator') AS teacher_name
         FROM mcq_studio_mart_folders f
         LEFT JOIN mcq_studio_channels ch ON ch.user_id = f.teacher_id
         LEFT JOIN mcq_studio_teachers t ON t.id = f.teacher_id
        WHERE f.is_published = true
          AND f.sell_b2b = true
          AND f.parent_folder_id IS NULL
        ORDER BY f.updated_at DESC, f.created_at DESC
        LIMIT 120`,
    );

    const folderIds = folderRows.map((r) => String(r.id));
    const folderTestsMap = new Map<string, Array<{ id: string; name: string; subject: string; examLevel: string; questionCount: number }>>();
    if (folderIds.length > 0) {
      // Collect tests in root folders and their direct/nested sub-folders
      const { rows: allSubRows } = await database.query(
        'SELECT id, parent_folder_id FROM mcq_studio_mart_folders WHERE teacher_id = ANY($1::text[])',
        [Array.from(new Set(folderRows.map((r) => String(r.teacher_id))))],
      );
      const childrenByParent = new Map<string, string[]>();
      for (const s of allSubRows) {
        if (s.parent_folder_id) {
          const p = String(s.parent_folder_id);
          const list = childrenByParent.get(p) ?? [];
          list.push(String(s.id));
          childrenByParent.set(p, list);
        }
      }
      const descendantToRoot = new Map<string, string>();
      const allRelevantIds: string[] = [];
      for (const rootId of folderIds) {
        const stack = [rootId];
        const visited = new Set<string>();
        while (stack.length > 0) {
          const cur = stack.pop()!;
          if (visited.has(cur)) continue;
          visited.add(cur);
          descendantToRoot.set(cur, rootId);
          allRelevantIds.push(cur);
          for (const ch of childrenByParent.get(cur) ?? []) stack.push(ch);
        }
      }
      const { rows: linkRows } = await database.query(
        `SELECT l.mart_folder_id, qf.id, qf.name, qf.subject, qf.exam_level,
                COALESCE(cnt.q_count, 0)::int AS question_count
           FROM mcq_studio_mart_folder_tests l
           JOIN mcq_studio_question_folders qf ON qf.id = l.test_folder_id
           LEFT JOIN (
             SELECT folder_id, COUNT(*)::int AS q_count
               FROM mcq_studio_bank_questions
              GROUP BY folder_id
           ) cnt ON cnt.folder_id = qf.id
          WHERE l.mart_folder_id = ANY($1::text[])`,
        [allRelevantIds],
      );
      for (const lr of linkRows) {
        const rootId = descendantToRoot.get(String(lr.mart_folder_id));
        if (!rootId) continue;
        const list = folderTestsMap.get(rootId) ?? [];
        if (!list.some((x) => x.id === String(lr.id))) {
          list.push({
            id: String(lr.id),
            name: String(lr.name),
            subject: String(lr.subject ?? 'General'),
            examLevel: String(lr.exam_level ?? ''),
            questionCount: Number(lr.question_count ?? 0),
          });
          folderTestsMap.set(rootId, list);
        }
      }
    }

    // Load B2B partnership metadata (share % + creator-marked demo tests) for published B2B folders
    const b2bMetaMap = new Map<string, MartFolderB2bMeta>();
    const subfolderCountByRoot = new Map<string, number>();
    if (folderIds.length > 0) {
      const sellerIds = Array.from(new Set(folderRows.map((r) => String(r.teacher_id))));
      const [metaRes, subCountRes] = await Promise.all([
        database.query(
          `SELECT name, description FROM mcq_studio_mart_folders
            WHERE teacher_id = ANY($1::text[]) AND icon_key = '__b2b_meta__'`,
          [sellerIds],
        ),
        database.query(
          `SELECT id, parent_folder_id FROM mcq_studio_mart_folders
            WHERE teacher_id = ANY($1::text[]) AND LEFT(COALESCE(icon_key, ''), 2) <> '__'`,
          [sellerIds],
        ),
      ]);
      for (const mr of metaRes.rows) {
        b2bMetaMap.set(String(mr.name), parseB2bMetaRow(mr.description));
      }
      const childrenMap = new Map<string, string[]>();
      for (const s of subCountRes.rows) {
        if (s.parent_folder_id) {
          const p = String(s.parent_folder_id);
          const arr = childrenMap.get(p) ?? [];
          arr.push(String(s.id));
          childrenMap.set(p, arr);
        }
      }
      for (const rootId of folderIds) {
        let count = 0;
        const stack = [...(childrenMap.get(rootId) ?? [])];
        const seen = new Set<string>();
        while (stack.length > 0) {
          const cur = stack.pop()!;
          if (seen.has(cur)) continue;
          seen.add(cur);
          count += 1;
          for (const ch of childrenMap.get(cur) ?? []) stack.push(ch);
        }
        subfolderCountByRoot.set(rootId, count);
      }
    }

    // 2) Published B2B Individual Tests / PYQs
    const { rows: testRows } = await database.query(
      `SELECT f.*,
              COALESCE(cnt.q_count, 0)::int AS question_count,
              COALESCE(ch.channel_name, t.full_name, 'Creator Academy') AS academy_name,
              COALESCE(ch.logo_url, t.logo_url, '') AS academy_logo_url,
              COALESCE(ch.handle, '') AS channel_handle,
              COALESCE(t.full_name, 'Educator') AS teacher_name
         FROM mcq_studio_question_folders f
         LEFT JOIN (
           SELECT folder_id, COUNT(*)::int AS q_count
             FROM mcq_studio_bank_questions
            GROUP BY folder_id
         ) cnt ON cnt.folder_id = f.id
         LEFT JOIN mcq_studio_channels ch ON ch.user_id = f.teacher_id
         LEFT JOIN mcq_studio_teachers t ON t.id = f.teacher_id
        WHERE f.is_published = true
          AND COALESCE(cnt.q_count, 0) > 0
          AND (f.distribution_mode = 'b2b' OR f.allow_pyq_purchase = true)
        ORDER BY f.updated_at DESC, f.created_at DESC
        LIMIT 120`,
    );

    const items = [
      ...folderRows
        .map((r) => {
          const id = String(r.id);
          const tests = folderTestsMap.get(id) ?? [];
          const totalQuestions = tests.reduce((sum, t) => sum + t.questionCount, 0);
          const meta = b2bMetaMap.get(id) ?? { ...DEFAULT_B2B_META, b2bDemoTestIds: [] };
          const demoIdSet = new Set(meta.b2bDemoTestIds);
          const demoTests = tests.filter((t) => demoIdSet.has(t.id));
          return {
            sourceType: 'folder' as const,
            id,
            title: String(r.name),
            description: String(r.description ?? ''),
            subject: tests[0]?.subject || 'Multi-Subject Pack',
            examLevel: tests[0]?.examLevel || 'Course Batch',
            b2cPricePaise: Number(r.b2c_price_paise ?? 0),
            minFloorPricePaise: Number(r.b2c_price_paise ?? 0),
            b2bPricePaise: Number(r.b2b_price_paise ?? 0),
            b2bSharePercent: meta.b2bSharePercent,
            validityDays: meta.validityDays,
            freeDemoDays: meta.freeDemoDays,
            subfolderCount: subfolderCountByRoot.get(id) ?? 0,
            demoTestIds: meta.b2bDemoTestIds,
            demoTestCount: demoTests.length,
            testCount: tests.length,
            questionCount: totalQuestions,
            sampleTests: tests.slice(0, 5).map((t) => ({ ...t, isDemo: demoIdSet.has(t.id) })),
            academyName: String(r.academy_name ?? 'Academy'),
            academyLogoUrl: String(r.academy_logo_url ?? ''),
            channelHandle: String(r.channel_handle ?? ''),
            teacherName: String(r.teacher_name ?? 'Educator'),
            isOwn: String(r.teacher_id) === user.id,
            updatedAt: iso(r.updated_at),
          };
        })
        .filter((it) => it.testCount > 0),
      ...testRows.map((r) => ({
        sourceType: 'test' as const,
        id: String(r.id),
        title: String(r.name),
        description: String(r.description ?? ''),
        subject: String(r.subject ?? 'General'),
        examLevel: String(r.exam_level ?? 'Competitive Exam'),
        b2cPricePaise: Number(r.price_paise ?? 0),
        minFloorPricePaise: Number(r.price_paise ?? 0),
        b2bPricePaise: Number(r.price_paise ?? 0),
        b2bSharePercent: Number(r.b2b_share_percent ?? 40),
        validityDays: 0,
        freeDemoDays: 0,
        subfolderCount: 0,
        demoTestIds: [String(r.id)],
        demoTestCount: 1,
        testCount: 1,
        questionCount: Number(r.question_count ?? 0),
        sampleTests: [
          {
            id: String(r.id),
            name: String(r.name),
            subject: String(r.subject ?? 'General'),
            examLevel: String(r.exam_level ?? ''),
            questionCount: Number(r.question_count ?? 0),
            isDemo: true,
          },
        ],
        academyName: String(r.academy_name ?? 'Academy'),
        academyLogoUrl: String(r.academy_logo_url ?? ''),
        channelHandle: String(r.channel_handle ?? ''),
        teacherName: String(r.teacher_name ?? 'Educator'),
        isOwn: String(r.teacher_id) === user.id,
        updatedAt: iso(r.updated_at),
      })),
    ];

    response.set('Cache-Control', 'no-store').json({ items });
  }));

  // View Test Series details (folder structure, test counts, and creator-marked B2B Demo Test preview)
  router.get('/mcq-studio/universe-mela/:sourceType/:sourceId/preview', requireMcqTeacher, asyncRoute(async (request, response) => {
    const sourceType = request.params.sourceType === 'folder' ? 'folder' : request.params.sourceType === 'test' ? 'test' : null;
    const sourceId = String(request.params.sourceId ?? '').trim();
    const requestedDemoTestId = typeof request.query.demoTestId === 'string' ? request.query.demoTestId.trim() : '';
    if (!sourceType || !UUID_OR_ID.test(sourceId)) {
      throw new HttpError(400, 'Invalid B2B test series preview request.', 'VALIDATION_ERROR');
    }

    if (sourceType === 'folder') {
      const { rows } = await database.query(
        `SELECT f.*,
                COALESCE(ch.channel_name, t.full_name, 'Creator Academy') AS academy_name,
                COALESCE(ch.logo_url, t.logo_url, '') AS academy_logo_url,
                COALESCE(t.full_name, 'Educator') AS teacher_name
           FROM mcq_studio_mart_folders f
           LEFT JOIN mcq_studio_channels ch ON ch.user_id = f.teacher_id
           LEFT JOIN mcq_studio_teachers t ON t.id = f.teacher_id
          WHERE f.id = $1 AND f.is_published = true AND f.sell_b2b = true
          LIMIT 1`,
        [sourceId],
      );
      const root = rows[0];
      if (!root) throw new HttpError(404, 'B2B test series not found.', 'NOT_FOUND');
      const sellerId = String(root.teacher_id);
      const [allFoldersRes, metaRes] = await Promise.all([
        database.query(
          `SELECT id, parent_folder_id, name, description, sort_order
             FROM mcq_studio_mart_folders
            WHERE teacher_id = $1 AND LEFT(COALESCE(icon_key, ''), 2) <> '__'
            ORDER BY sort_order ASC, created_at ASC`,
          [sellerId],
        ),
        database.query(
          `SELECT description FROM mcq_studio_mart_folders
            WHERE teacher_id = $1 AND icon_key = '__b2b_meta__' AND name = $2
            LIMIT 1`,
          [sellerId, sourceId],
        ),
      ]);
      const meta = metaRes.rows[0] ? parseB2bMetaRow(metaRes.rows[0].description) : { ...DEFAULT_B2B_META, b2bDemoTestIds: [] };
      const demoIdSet = new Set(meta.b2bDemoTestIds);
      const byParent = new Map<string, Array<{ id: string; parentFolderId: string | null; name: string; description: string }>>();
      const folderById = new Map<string, { id: string; parentFolderId: string | null; name: string; description: string }>();
      for (const r of allFoldersRes.rows) {
        const item = {
          id: String(r.id),
          parentFolderId: r.parent_folder_id ? String(r.parent_folder_id) : null,
          name: String(r.name),
          description: String(r.description ?? ''),
        };
        folderById.set(item.id, item);
        if (item.parentFolderId) {
          const list = byParent.get(item.parentFolderId) ?? [];
          list.push(item);
          byParent.set(item.parentFolderId, list);
        }
      }
      const treeIds: string[] = [];
      const orderedNodes: Array<{ id: string; parentFolderId: string | null; name: string; description: string; depth: number }> = [];
      const walk = (fid: string, depth: number, visited: Set<string>) => {
        if (visited.has(fid)) return;
        visited.add(fid);
        const node = folderById.get(fid);
        if (!node) return;
        treeIds.push(fid);
        orderedNodes.push({ ...node, depth });
        for (const ch of byParent.get(fid) ?? []) walk(ch.id, depth + 1, visited);
      };
      walk(sourceId, 0, new Set());

      const { rows: linkRows } = await database.query(
        `SELECT l.mart_folder_id, qf.id, qf.name, qf.subject, qf.exam_level, qf.duration_minutes, qf.language,
                COALESCE(cnt.q_count, 0)::int AS question_count
           FROM mcq_studio_mart_folder_tests l
           JOIN mcq_studio_question_folders qf ON qf.id = l.test_folder_id
           LEFT JOIN (
             SELECT folder_id, COUNT(*)::int AS q_count
               FROM mcq_studio_bank_questions
              GROUP BY folder_id
           ) cnt ON cnt.folder_id = qf.id
          WHERE l.mart_folder_id = ANY($1::text[])
          ORDER BY l.sort_order ASC, l.created_at ASC`,
        [treeIds],
      );
      const testsByFolder = new Map<string, Array<{ id: string; name: string; subject: string; examLevel: string; language: string; durationMinutes: number; questionCount: number; isDemo: boolean }>>();
      const validDemoTestIds = new Set<string>();
      for (const lr of linkRows) {
        const fid = String(lr.mart_folder_id);
        const tid = String(lr.id);
        const isDemo = demoIdSet.has(tid);
        if (isDemo) validDemoTestIds.add(tid);
        const list = testsByFolder.get(fid) ?? [];
        list.push({
          id: tid,
          name: String(lr.name),
          subject: String(lr.subject ?? 'General'),
          examLevel: String(lr.exam_level ?? ''),
          language: String(lr.language ?? 'English'),
          durationMinutes: Number(lr.duration_minutes ?? 30),
          questionCount: Number(lr.question_count ?? 0),
          isDemo,
        });
        testsByFolder.set(fid, list);
      }

      let demoPreview: { testId: string; testName: string; questions: Array<Record<string, unknown>> } | null = null;
      const targetDemoId = requestedDemoTestId && validDemoTestIds.has(requestedDemoTestId)
        ? requestedDemoTestId
        : Array.from(validDemoTestIds)[0] ?? '';
      if (targetDemoId) {
        const [tRes, qRes] = await Promise.all([
          database.query('SELECT id, name FROM mcq_studio_question_folders WHERE id = $1 LIMIT 1', [targetDemoId]),
          database.query(
            `SELECT id, question_text, question_image_url, options_json, correct_index, explanation, difficulty, section_name
               FROM mcq_studio_bank_questions
              WHERE folder_id = $1
              ORDER BY created_at ASC
              LIMIT 25`,
            [targetDemoId],
          ),
        ]);
        if (tRes.rows[0]) {
          demoPreview = {
            testId: String(tRes.rows[0].id),
            testName: String(tRes.rows[0].name),
            questions: qRes.rows.map((q) => ({
              id: String(q.id),
              questionText: String(q.question_text ?? ''),
              questionImageUrl: String(q.question_image_url ?? ''),
              options: Array.isArray(q.options_json) ? q.options_json.map(String) : [],
              correctIndex: Number(q.correct_index ?? 0),
              explanation: String(q.explanation ?? ''),
              difficulty: String(q.difficulty ?? 'Medium'),
              sectionName: String(q.section_name ?? 'Section A'),
            })),
          };
        }
      }

      response.set('Cache-Control', 'no-store').json({
        sourceType: 'folder',
        id: sourceId,
        title: String(root.name),
        description: String(root.description ?? ''),
        academyName: String(root.academy_name ?? 'Academy'),
        academyLogoUrl: String(root.academy_logo_url ?? ''),
        teacherName: String(root.teacher_name ?? 'Educator'),
        b2cPricePaise: Number(root.b2c_price_paise ?? 0),
        minFloorPricePaise: Number(root.b2c_price_paise ?? 0),
        b2bPricePaise: Number(root.b2b_price_paise ?? 0),
        b2bSharePercent: meta.b2bSharePercent,
        validityDays: meta.validityDays,
        freeDemoDays: meta.freeDemoDays,
        folders: orderedNodes.map((n) => ({
          ...n,
          tests: testsByFolder.get(n.id) ?? [],
        })),
        demoPreview,
      });
      return;
    }

    // Individual B2B Test preview (first 5 sample questions)
    const { rows: tRows } = await database.query(
      `SELECT f.*,
              COALESCE(cnt.q_count, 0)::int AS question_count,
              COALESCE(ch.channel_name, t.full_name, 'Creator Academy') AS academy_name,
              COALESCE(ch.logo_url, t.logo_url, '') AS academy_logo_url,
              COALESCE(t.full_name, 'Educator') AS teacher_name
         FROM mcq_studio_question_folders f
         LEFT JOIN (SELECT folder_id, COUNT(*)::int AS q_count FROM mcq_studio_bank_questions GROUP BY folder_id) cnt ON cnt.folder_id = f.id
         LEFT JOIN mcq_studio_channels ch ON ch.user_id = f.teacher_id
         LEFT JOIN mcq_studio_teachers t ON t.id = f.teacher_id
        WHERE f.id = $1 AND f.is_published = true AND (f.distribution_mode = 'b2b' OR f.allow_pyq_purchase = true)
        LIMIT 1`,
      [sourceId],
    );
    const testRow = tRows[0];
    if (!testRow) throw new HttpError(404, 'B2B test not found.', 'NOT_FOUND');
    const { rows: qRows } = await database.query(
      `SELECT id, question_text, question_image_url, options_json, correct_index, explanation, difficulty, section_name
         FROM mcq_studio_bank_questions
        WHERE folder_id = $1
        ORDER BY created_at ASC
        LIMIT 5`,
      [sourceId],
    );
    response.set('Cache-Control', 'no-store').json({
      sourceType: 'test',
      id: sourceId,
      title: String(testRow.name),
      description: String(testRow.description ?? ''),
      academyName: String(testRow.academy_name ?? 'Academy'),
      academyLogoUrl: String(testRow.academy_logo_url ?? ''),
      teacherName: String(testRow.teacher_name ?? 'Educator'),
      b2cPricePaise: Number(testRow.price_paise ?? 0),
      minFloorPricePaise: Number(testRow.price_paise ?? 0),
      b2bPricePaise: Number(testRow.price_paise ?? 0),
      b2bSharePercent: Number(testRow.b2b_share_percent ?? 40),
      validityDays: 0,
      freeDemoDays: 0,
      folders: [
        {
          id: sourceId,
          parentFolderId: null,
          name: String(testRow.name),
          description: String(testRow.description ?? ''),
          depth: 0,
          tests: [
            {
              id: sourceId,
              name: String(testRow.name),
              subject: String(testRow.subject ?? 'General'),
              examLevel: String(testRow.exam_level ?? ''),
              language: String(testRow.language ?? 'English'),
              durationMinutes: Number(testRow.duration_minutes ?? 30),
              questionCount: Number(testRow.question_count ?? 0),
              isDemo: true,
            },
          ],
        },
      ],
      demoPreview: {
        testId: sourceId,
        testName: String(testRow.name),
        questions: qRows.map((q) => ({
          id: String(q.id),
          questionText: String(q.question_text ?? ''),
          questionImageUrl: String(q.question_image_url ?? ''),
          options: Array.isArray(q.options_json) ? q.options_json.map(String) : [],
          correctIndex: Number(q.correct_index ?? 0),
          explanation: String(q.explanation ?? ''),
          difficulty: String(q.difficulty ?? 'Medium'),
          sectionName: String(q.section_name ?? 'Section A'),
        })),
      },
    });
  }));

  router.post('/mcq-studio/universe-mela/purchase-import', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const body = (request.body ?? {}) as Record<string, unknown>;
    const sourceType = body.sourceType === 'folder' ? 'folder' : body.sourceType === 'test' ? 'test' : null;
    const sourceId = String(body.sourceId ?? '').trim();
    const importMode = body.importMode === 'upfront' ? 'upfront' : 'partnership';
    const targetFolderId = typeof body.targetFolderId === 'string' && body.targetFolderId.trim()
      ? body.targetFolderId.trim()
      : null;

    if (!sourceType || !UUID_OR_ID.test(sourceId)) {
      throw new HttpError(400, 'Invalid B2B marketplace item.', 'VALIDATION_ERROR');
    }

    if (targetFolderId) {
      const ownFolder = await database.query(
        'SELECT id FROM mcq_studio_mart_folders WHERE id = $1 AND teacher_id = $2 LIMIT 1',
        [targetFolderId, user.id],
      );
      if (!ownFolder.rows[0]) {
        throw new HttpError(404, 'Selected destination folder not found.', 'NOT_FOUND');
      }
    }

    let sellerId = '';
    let pricePaise = 0;
    let sourceFloorPricePaise = 0;
    let sourceFolderRow: Record<string, unknown> | null = null;
    let sourceTestIds: string[] = [];

    if (sourceType === 'folder') {
      const { rows } = await database.query(
        'SELECT * FROM mcq_studio_mart_folders WHERE id = $1 AND is_published = true AND sell_b2b = true LIMIT 1',
        [sourceId],
      );
      const srcFolder = rows[0];
      if (!srcFolder) throw new HttpError(404, 'B2B folder not available.', 'NOT_FOUND');
      sourceFolderRow = srcFolder;
      sellerId = String(srcFolder.teacher_id);
      if (sellerId === user.id) throw new HttpError(400, 'You already own this folder.', 'VALIDATION_ERROR');
      pricePaise = Math.max(0, Number(srcFolder.b2b_price_paise ?? 0));
      sourceFloorPricePaise = Math.max(0, Number(srcFolder.b2c_price_paise ?? 0));

      // Collect all tests in folder + nested sub-folders
      const { rows: allSellerFolders } = await database.query(
        'SELECT id, parent_folder_id FROM mcq_studio_mart_folders WHERE teacher_id = $1',
        [sellerId],
      );
      const childMap = new Map<string, string[]>();
      for (const row of allSellerFolders) {
        if (row.parent_folder_id) {
          const p = String(row.parent_folder_id);
          const arr = childMap.get(p) ?? [];
          arr.push(String(row.id));
          childMap.set(p, arr);
        }
      }
      const treeIds: string[] = [];
      const stack = [sourceId];
      const seen = new Set<string>();
      while (stack.length > 0) {
        const cur = stack.pop()!;
        if (seen.has(cur)) continue;
        seen.add(cur);
        treeIds.push(cur);
        for (const ch of childMap.get(cur) ?? []) stack.push(ch);
      }
      const { rows: linkRows } = await database.query(
        'SELECT DISTINCT test_folder_id FROM mcq_studio_mart_folder_tests WHERE mart_folder_id = ANY($1::text[])',
        [treeIds],
      );
      sourceTestIds = linkRows.map((r) => String(r.test_folder_id));
    } else {
      const { rows } = await database.query(
        `SELECT * FROM mcq_studio_question_folders
          WHERE id = $1 AND is_published = true AND (distribution_mode = 'b2b' OR allow_pyq_purchase = true)
          LIMIT 1`,
        [sourceId],
      );
      const srcTest = rows[0];
      if (!srcTest) throw new HttpError(404, 'B2B test not available.', 'NOT_FOUND');
      sellerId = String(srcTest.teacher_id);
      if (sellerId === user.id) throw new HttpError(400, 'You already own this test.', 'VALIDATION_ERROR');
      pricePaise = Math.max(0, Number(srcTest.price_paise ?? 0));
      sourceTestIds = [sourceId];
    }

    if (sourceTestIds.length === 0) {
      throw new HttpError(400, 'No tests found inside this B2B pack.', 'VALIDATION_ERROR');
    }

    // Resolve creator's B2B Partnership Split %, Validity Days, and Free Demo Days
    let creatorSharePercent = 40;
    let sourceValidityDays = 0;
    let sourceFreeDemoDays = 0;
    if (sourceType === 'folder') {
      const metaRes = await database.query(
        `SELECT description FROM mcq_studio_mart_folders
          WHERE teacher_id = $1 AND icon_key = '__b2b_meta__' AND name = $2
          LIMIT 1`,
        [sellerId, sourceId],
      );
      if (metaRes.rows[0]) {
        const srcMeta = parseB2bMetaRow(metaRes.rows[0].description);
        creatorSharePercent = srcMeta.b2bSharePercent;
        sourceValidityDays = srcMeta.validityDays;
        sourceFreeDemoDays = srcMeta.freeDemoDays;
      }
    } else {
      const pctRes = await database.query(
        'SELECT b2b_share_percent, price_paise FROM mcq_studio_question_folders WHERE id = $1 LIMIT 1',
        [sourceId],
      );
      if (pctRes.rows[0]) {
        creatorSharePercent = Math.max(0, Math.min(90, Number(pctRes.rows[0].b2b_share_percent ?? 40)));
        sourceFloorPricePaise = Math.max(0, Number(pctRes.rows[0].price_paise ?? 0));
      }
    }

    // Ensure wallets exist before entering atomic transaction (avoids lock contention on INSERT)
    if (importMode === 'upfront' && pricePaise > 0) {
      await ensureWallet(user.id);
      await ensureWallet(sellerId);
    }

    const importedTests: Array<ReturnType<typeof mapBankFolder>> = [];
    const importedQuestions: Array<ReturnType<typeof mapBankQuestion>> = [];
    const importedTestIds: string[] = [];
    let destFolderId = targetFolderId;

    // Run upfront wallet settlement + test/question cloning atomically so any failure rolls back cleanly
    await withMcqTx(database, async (tx) => {
      if (importMode === 'upfront' && pricePaise > 0) {
        const { rows: debitRows } = await tx.query(
          `UPDATE mcq_studio_wallets
              SET wallet2_test_paise = wallet2_test_paise - $2,
                  updated_at = NOW()
            WHERE user_id = $1 AND wallet2_test_paise >= $2
            RETURNING *`,
          [user.id, pricePaise],
        );
        if (!debitRows[0]) {
          throw new HttpError(
            402,
            `Insufficient MCQ Wallet balance (need ₹${(pricePaise / 100).toFixed(0)}). Choose Partnership Split Import (₹0 upfront) or recharge wallet.`,
            'INSUFFICIENT_BALANCE',
          );
        }
        const sellerSharePaise = Math.round(pricePaise * 0.85);
        await tx.query(
          `UPDATE mcq_studio_wallets
              SET wallet2_test_paise = wallet2_test_paise + $2,
                  updated_at = NOW()
            WHERE user_id = $1`,
          [sellerId, sellerSharePaise],
        );
      }

      // Clone all source tests + questions into buyer's Test List
      for (const srcTid of sourceTestIds.slice(0, 30)) {
        const { rows: tRows } = await tx.query(
          'SELECT * FROM mcq_studio_question_folders WHERE id = $1 LIMIT 1',
          [srcTid],
        );
        const src = tRows[0];
        if (!src) continue;
        const { rows: qRows } = await tx.query(
          'SELECT * FROM mcq_studio_bank_questions WHERE folder_id = $1 ORDER BY created_at ASC LIMIT 300',
          [srcTid],
        );
        const newTid = `mcqf-${randomUUID().slice(0, 12)}`;
        const newSlug = `${String(src.name).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 28)}-${randomUUID().slice(0, 6)}`;
        const partnerLabel = importMode === 'partnership'
          ? `Partner ${100 - creatorSharePercent}/${creatorSharePercent}`
          : 'B2B';
        const { rows: insertedT } = await tx.query(
          `INSERT INTO mcq_studio_question_folders (
             id, teacher_id, name, subject, chapter_name, exam_level, language,
             visibility, is_free, price_paise, category, share_slug,
             shuffle_questions, shuffle_options, is_published, allow_pyq_purchase, description,
             target_question_count, duration_minutes, distribution_mode, b2b_share_percent
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,'private',true,0,$8,$9,true,true,false,false,$10,$11,$12,'private',$13)
           RETURNING *`,
          [
            newTid,
            user.id,
            `${String(src.name)} (${partnerLabel})`,
            String(src.subject ?? 'General'),
            String(src.chapter_name ?? ''),
            String(src.exam_level ?? 'Competitive Exam'),
            String(src.language ?? 'English'),
            src.category === 'mock_test' || src.category === 'pyq' ? String(src.category) : 'bank',
            newSlug,
            String(src.description ?? ''),
            Number(src.target_question_count ?? Math.max(1, qRows.length)),
            Number(src.duration_minutes ?? Math.max(1, qRows.length)),
            importMode === 'partnership' ? creatorSharePercent : 0,
          ],
        );
        let qCount = 0;
        for (const q of qRows) {
          const qId = `mcqb-${randomUUID().slice(0, 12)}`;
          const { rows: insQ } = await tx.query(
            `INSERT INTO mcq_studio_bank_questions (
               id, folder_id, teacher_id, question_text, question_image_url,
               options_json, option_images_json, correct_index, explanation, difficulty, points, negative_marks, section_name
             ) VALUES ($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb,$8,$9,$10,$11,$12,$13)
             RETURNING *`,
            [
              qId,
              newTid,
              user.id,
              String(q.question_text),
              String(q.question_image_url ?? ''),
              JSON.stringify(Array.isArray(q.options_json) ? q.options_json : []),
              JSON.stringify(Array.isArray(q.option_images_json) ? q.option_images_json : []),
              Number(q.correct_index ?? 0),
              String(q.explanation ?? ''),
              String(q.difficulty ?? 'Medium'),
              Number(q.points ?? 1),
              Number(q.negative_marks ?? 0),
              String(q.section_name ?? 'Section A'),
            ],
          );
          if (insQ[0]) {
            importedQuestions.push(mapBankQuestion(insQ[0]));
            qCount += 1;
          }
        }
        if (insertedT[0]) {
          importedTests.push(mapBankFolder({ ...insertedT[0], question_count: qCount }));
          importedTestIds.push(newTid);
        }
      }

      // Resolve or auto-create destination Course Folder so creator floor price, validity, demo days & split % stay locked
      if (!destFolderId && sourceType === 'folder' && sourceFolderRow && importedTestIds.length > 0) {
        destFolderId = `mcqmf-${randomUUID().slice(0, 12)}`;
        await tx.query(
          `INSERT INTO mcq_studio_mart_folders (
             id, teacher_id, parent_folder_id, name, description, icon_key, logo_url,
             sell_b2c, b2c_price_paise, sell_b2b, b2b_price_paise, is_published
           ) VALUES ($1,$2,NULL,$3,$4,$5,$6,true,$7,false,0,false)`,
          [
            destFolderId,
            user.id,
            String(sourceFolderRow.name ?? 'Partner Course Pack'),
            String(sourceFolderRow.description ?? ''),
            String(sourceFolderRow.icon_key ?? 'folder'),
            String(sourceFolderRow.logo_url ?? ''),
            sourceFloorPricePaise,
          ],
        );
      }

      // Attach imported tests to destination Course Folder + enforce floor price & creator-locked metadata
      if (destFolderId && importedTestIds.length > 0) {
        if (importMode === 'partnership' && sourceFloorPricePaise > 0) {
          await tx.query(
            `UPDATE mcq_studio_mart_folders
                SET b2c_price_paise = GREATEST(COALESCE(b2c_price_paise, 0), $1),
                    sell_b2b = false,
                    updated_at = now()
              WHERE id = $2 AND teacher_id = $3`,
            [sourceFloorPricePaise, destFolderId, user.id],
          );
        }
        const targetFolderRes = await tx.query(
          'SELECT id, name, description, icon_key FROM mcq_studio_mart_folders WHERE id = $1 AND teacher_id = $2 LIMIT 1',
          [destFolderId, user.id],
        );
        const tf = targetFolderRes.rows[0];
        let syncFolderIds: string[] = [destFolderId];
        if (tf && String(tf.icon_key ?? '') === 'folder:sync') {
          const matchingRes = await tx.query(
            `SELECT id
               FROM mcq_studio_mart_folders
              WHERE teacher_id = $1
                AND LEFT(COALESCE(icon_key, ''), 2) <> '__'
                AND (
                  id = $2
                  OR (
                    icon_key = 'folder:sync'
                    AND LOWER(TRIM(name)) = LOWER(TRIM($3::text))
                    AND (
                      COALESCE(TRIM(description), '') = ''
                      OR COALESCE(TRIM($4::text), '') = ''
                      OR LOWER(TRIM(description)) = LOWER(TRIM($4::text))
                    )
                  )
                )`,
            [user.id, destFolderId, String(tf.name ?? ''), String(tf.description ?? '')],
          );
          syncFolderIds = matchingRes.rows.map((r) => String(r.id));
        }
        for (const fid of syncFolderIds) {
          for (const tid of importedTestIds) {
            await tx.query(
              `INSERT INTO mcq_studio_mart_folder_tests (id, mart_folder_id, test_folder_id, teacher_id)
               VALUES ($1, $2, $3, $4)
               ON CONFLICT (mart_folder_id, test_folder_id) DO NOTHING`,
              [`mcqmft-${randomUUID().slice(0, 12)}`, fid, tid, user.id],
            );
          }
        }
      }
    });

    if (destFolderId && importedTestIds.length > 0 && importMode === 'partnership') {
      await upsertMartFolderB2bMeta(user.id, destFolderId, {
        b2bSharePercent: creatorSharePercent,
        validityDays: sourceValidityDays,
        freeDemoDays: sourceFreeDemoDays,
        minFloorPricePaise: sourceFloorPricePaise,
        isImportedB2b: true,
        sourceCreatorId: sellerId,
        sourceFolderId: sourceId,
      });
    }

    const folders = await loadTeacherMartFolders(user.id);
    const wallet = await ensureWallet(user.id);
    response.status(201).json({
      importedTestCount: importedTests.length,
      importedQuestionCount: importedQuestions.length,
      importedTests,
      importedQuestions,
      folders,
      wallet,
      targetFolderId: destFolderId,
    });
  }));

  // Helper to check private link expiry from internal metadata row
  const assertPrivateLinkNotExpired = async (folderId: string) => {
    const { rows: metaRows } = await database.query(
      `SELECT description FROM mcq_studio_mart_folders WHERE id = $1 AND icon_key = '__private_link_meta__' LIMIT 1`,
      [`plink-${folderId}`],
    );
    if (!metaRows[0]?.description) return null;
    try {
      const parsed = JSON.parse(String(metaRows[0].description));
      const mode: 'period' | 'days' | 'month' | 'lifetime' =
        parsed?.validityMode === 'period' || parsed?.validityMode === 'days' || parsed?.validityMode === 'month'
          ? parsed.validityMode
          : 'lifetime';
      const vDays = Number.isFinite(Number(parsed?.validityDays)) && Number(parsed?.validityDays) > 0 ? Math.round(Number(parsed.validityDays)) : (mode === 'month' ? 30 : null);
      const exp = typeof parsed?.expiresAt === 'string' && parsed.expiresAt ? parsed.expiresAt : null;
      const ser = Number.isFinite(Number(parsed?.serialNumber)) ? Number(parsed.serialNumber) : null;
      if (mode !== 'lifetime' && exp) {
        const expMs = Date.parse(exp);
        if (Number.isFinite(expMs) && Date.now() > expMs) {
          throw new HttpError(
            410,
            'This private test link has expired. Please contact your academy for a new link.',
            'LINK_EXPIRED',
          );
        }
      }
      return { validityMode: mode, validityDays: vDays, expiresAt: exp, serialNumber: ser };
    } catch (err) {
      if (err instanceof HttpError) throw err;
      return null;
    }
  };

  // Teacher: Create / Regenerate Private Link with globally unique strictly increasing serial number + validity
  const createPrivateLinkSchema = z.object({
    isFree: z.boolean().default(true),
    priceInr: z.number().min(0).max(50000).optional().default(0),
    validityMode: z.enum(['period', 'days', 'month', 'lifetime']).default('lifetime'),
    validityDays: z.coerce.number().int().min(1).max(3650).nullable().optional(),
    expiresAt: z.string().trim().max(80).nullable().optional(),
  });

  router.post('/mcq-studio/question-bank/folders/:id/private-link', requireMcqTeacher, writeLimiter, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const id = String(request.params.id ?? '').trim();
    if (!UUID_OR_ID.test(id)) throw new HttpError(404, 'Test not found.', 'NOT_FOUND');
    const data = parseBody(createPrivateLinkSchema, request);

    const { rows: existingRows } = await database.query(
      'SELECT * FROM mcq_studio_question_folders WHERE id = $1 AND teacher_id = $2 LIMIT 1',
      [id, user.id],
    );
    const cur = existingRows[0];
    if (!cur) throw new HttpError(404, 'Test not found.', 'NOT_FOUND');

    const nextIsFree = data.isFree !== false;
    const nextPricePaise = nextIsFree ? 0 : Math.round(Math.max(1, data.priceInr) * 100);

    let resolvedExpiresAt: string | null = null;
    let resolvedValidityDays: number | null = null;
    if (data.validityMode === 'days') {
      const rawDays = Number(data.validityDays);
      if (!Number.isFinite(rawDays) || rawDays < 1 || rawDays > 3650) {
        throw new HttpError(400, 'Please enter a valid number of days (1 to 3650).', 'VALIDATION_ERROR');
      }
      resolvedValidityDays = Math.round(rawDays);
      resolvedExpiresAt = new Date(Date.now() + resolvedValidityDays * 24 * 60 * 60 * 1000).toISOString();
    } else if (data.validityMode === 'month') {
      resolvedValidityDays = 30;
      resolvedExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    } else if (data.validityMode === 'period') {
      if (!data.expiresAt) {
        throw new HttpError(400, 'Please select a valid expiry date and time for this private link.', 'VALIDATION_ERROR');
      }
      const parsedMs = Date.parse(data.expiresAt);
      if (!Number.isFinite(parsedMs) || parsedMs <= Date.now() + 60_000) {
        throw new HttpError(400, 'Expiry date and time must be in the future.', 'VALIDATION_ERROR');
      }
      resolvedExpiresAt = new Date(parsedMs).toISOString();
    }

    // Atomically allocate a globally unique, strictly increasing serial number (pool-safe row lock, never reused)
    const maxSlugRes = await database.query(
      `SELECT COALESCE(MAX(CAST(substring(share_slug FROM '-([0-9]+)$') AS INTEGER)), 0)::int AS max_serial
         FROM mcq_studio_question_folders
        WHERE share_slug ~ '-[0-9]+$'`,
    );
    const maxExisting = Math.max(0, Number(maxSlugRes.rows[0]?.max_serial ?? 0));
    const seqUpsertRes = await database.query(
      `INSERT INTO mcq_studio_mart_folders (id, teacher_id, name, description, icon_key, is_published)
       VALUES ('sys-private-link-seq', '__system__', 'Private Link Serial Counter', ($1::int + 1)::text, '__private_link_seq__', false)
       ON CONFLICT (id) DO UPDATE
          SET description = (
                GREATEST(
                  CASE WHEN mcq_studio_mart_folders.description ~ '^[0-9]+$' THEN mcq_studio_mart_folders.description::int ELSE 0 END,
                  $1::int
                ) + 1
              )::text,
              updated_at = NOW()
       RETURNING description`,
      [maxExisting],
    );
    const nextSerial = Math.max(1, Number.parseInt(String(seqUpsertRes.rows[0]?.description ?? '1'), 10) || (maxExisting + 1));
    const newShareSlug = `t-${randomUUID().slice(0, 6)}-${nextSerial}`;

    await database.query(
      `UPDATE mcq_studio_question_folders
          SET visibility = 'private',
              distribution_mode = 'private',
              is_published = true,
              is_free = $1,
              price_paise = $2,
              share_slug = $3,
              updated_at = NOW()
        WHERE id = $4 AND teacher_id = $5`,
      [nextIsFree, nextPricePaise, newShareSlug, id, user.id],
    );

    const metaObj = {
      validityMode: data.validityMode,
      validityDays: resolvedValidityDays,
      expiresAt: resolvedExpiresAt,
      serialNumber: nextSerial,
      shareSlug: newShareSlug,
      createdAt: new Date().toISOString(),
    };
    await database.query(
      `INSERT INTO mcq_studio_mart_folders (id, teacher_id, name, description, icon_key, is_published)
       VALUES ($1, $2, $3, $4, '__private_link_meta__', false)
       ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, description = EXCLUDED.description, updated_at = NOW()`,
      [`plink-${id}`, user.id, String(cur.name || 'Private Link'), JSON.stringify(metaObj)],
    );

    const [updatedRes, cntRes] = await Promise.all([
      database.query('SELECT * FROM mcq_studio_question_folders WHERE id = $1 AND teacher_id = $2 LIMIT 1', [id, user.id]),
      database.query('SELECT COUNT(*)::int AS q_count FROM mcq_studio_bank_questions WHERE folder_id = $1 AND teacher_id = $2', [id, user.id]),
    ]);

    response.set('Cache-Control', 'no-store').json({
      folder: mapBankFolder({ ...updatedRes.rows[0], question_count: Number(cntRes.rows[0]?.q_count ?? 0) }),
      privateLinkMeta: metaObj,
    });
  }));

  // Public: Check if a student email has already attempted this private test (blocks re-opening)
  const checkEmailSchema = z.object({
    email: z.string().trim().email('Please enter a valid email address.').max(160),
  });

  router.post('/public/mcq-studio/mcq-mart/:id/check-email', publicLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '').trim();
    if (!id || id.length > 100) throw new HttpError(404, 'Test not found.', 'NOT_FOUND');
    const data = parseBody(checkEmailSchema, request);
    const normalizedEmail = data.email.toLowerCase();

    const { rows: folderRows } = await database.query(
      `SELECT f.id, f.launch_at
         FROM mcq_studio_question_folders f
        WHERE (LOWER(f.id) = LOWER($1) OR LOWER(f.id) = LOWER(regexp_replace($1, '^t-', '', 'i')) OR LOWER(f.share_slug) = LOWER($1) OR LOWER(f.share_slug) = LOWER(regexp_replace($1, '^t-', '', 'i')))
          AND (
            f.is_published = true
            OR f.visibility = 'private'
            OR f.distribution_mode = 'private'
            OR EXISTS (SELECT 1 FROM mcq_studio_mart_folder_tests l WHERE l.test_folder_id = f.id)
          )
        LIMIT 1`,
      [id],
    );
    const folder = folderRows[0];
    if (!folder) throw new HttpError(404, 'Test not found.', 'NOT_FOUND');
    await assertPrivateLinkNotExpired(String(folder.id));

    const { rows: existingAttempt } = await database.query(
      `SELECT id, student_name, created_at
         FROM mcq_studio_student_test_ledger
        WHERE test_series_id = $1 AND LOWER(student_id) = LOWER($2)
        ORDER BY created_at DESC
        LIMIT 1`,
      [String(folder.id), `email:${normalizedEmail}`],
    );

    response.set('Cache-Control', 'no-store').json({
      alreadyAttempted: Boolean(existingAttempt[0]),
      studentName: existingAttempt[0] ? String(existingAttempt[0].student_name || '') : null,
      attemptedAt: existingAttempt[0] ? iso(existingAttempt[0].created_at) : null,
    });
  }));

  // Public: ELTNOY Email OTP Verification for Private Test Student Registration
  const privateOtpSendSchema = z.object({
    email: z.string().trim().toLowerCase().email('Please enter a valid email address.').max(160),
    studentName: z.string().trim().max(120).optional().default(''),
  });

  const privateOtpVerifySchema = z.object({
    email: z.string().trim().toLowerCase().email('Please enter a valid email address.').max(160),
    otp: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit OTP sent to your email.'),
  });

  router.post('/public/mcq-studio/mcq-mart/:id/private-otp/send', writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '').trim();
    if (!id || id.length > 100) throw new HttpError(404, 'Test not found.', 'NOT_FOUND');
    const data = parseBody(privateOtpSendSchema, request);
    const normalizedEmail = data.email.toLowerCase();

    const { rows: folderRows } = await database.query(
      `SELECT f.id, f.name
         FROM mcq_studio_question_folders f
        WHERE (LOWER(f.id) = LOWER($1) OR LOWER(f.id) = LOWER(regexp_replace($1, '^t-', '', 'i')) OR LOWER(f.share_slug) = LOWER($1) OR LOWER(f.share_slug) = LOWER(regexp_replace($1, '^t-', '', 'i')))
          AND (
            f.is_published = true
            OR f.visibility = 'private'
            OR f.distribution_mode = 'private'
            OR EXISTS (SELECT 1 FROM mcq_studio_mart_folder_tests l WHERE l.test_folder_id = f.id)
          )
        LIMIT 1`,
      [id],
    );
    const folder = folderRows[0];
    if (!folder) throw new HttpError(404, 'Test not found.', 'NOT_FOUND');
    await assertPrivateLinkNotExpired(String(folder.id));

    const { rows: existingAttempt } = await database.query(
      `SELECT id, created_at
         FROM mcq_studio_student_test_ledger
        WHERE test_series_id = $1 AND LOWER(student_id) = LOWER($2)
        LIMIT 1`,
      [String(folder.id), `email:${normalizedEmail}`],
    );
    if (existingAttempt[0]) {
      throw new HttpError(
        409,
        'This test has already been submitted with this email ID. You cannot attempt it again.',
        'ALREADY_ATTEMPTED',
      );
    }

    const recent = await database.query(
      `SELECT created_at FROM mcq_studio_student_email_otps WHERE LOWER(email) = $1 ORDER BY created_at DESC LIMIT 1`,
      [normalizedEmail],
    );
    if (recent.rows[0]?.created_at) {
      const ageMs = Date.now() - new Date(String(recent.rows[0].created_at)).getTime();
      if (ageMs < 30_000) {
        throw new HttpError(429, 'Please wait 30 seconds before requesting another OTP.', 'OTP_COOLDOWN');
      }
    }

    const otp = String(randomInt(100000, 1000000));
    const otpHash = hashTeacherToken(`${normalizedEmail}:${otp}`);
    const otpId = `mcqpo-${randomUUID().slice(0, 12)}`;
    const expiresAt = new Date(Date.now() + MCQ_OTP_TTL_MS);

    const greetingName = data.studentName ? ` ${data.studentName}` : '';
    const testTitle = String(folder.name || 'Private Test');
    const mailRes = await sendMcqCastEmail({
      to: [normalizedEmail],
      subject: `${otp} is your ELTNOY Verification OTP for ${testTitle}`,
      text: `Hi${greetingName},\n\nYour 6-digit ELTNOY Email Verification OTP to start "${testTitle}" is: ${otp}\n\nThis OTP is valid for 10 minutes. Do not share it with anyone.\n\nMCQCast · Powered by ELTNOY Technology`,
      html: `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;color:#0f172a;padding:8px">
        <h2 style="margin:0 0 8px;color:#0b1942">ELTNOY Email Verification OTP</h2>
        <p style="margin:0 0 14px;color:#475569;font-size:14px">Hi${escapeHtml(greetingName)}, enter this 6-digit OTP to verify your email and begin <strong>${escapeHtml(testTitle)}</strong>:</p>
        <div style="background:#f5f3ff;border:1px solid #ddd6fe;border-radius:14px;padding:18px;text-align:center;font-size:30px;font-weight:900;letter-spacing:10px;color:#4f46e5;font-family:monospace">${otp}</div>
        <p style="margin:14px 0 0;color:#64748b;font-size:12px">Valid for 10 minutes. Never share this OTP with anyone.<br/>MCQCast &middot; Powered by ELTNOY Technology</p>
      </div>`,
    });
    if (!mailRes.sent) {
      console.error('[mcqcast:private-otp] email delivery failed:', mailRes.reason);
      throw new HttpError(
        503,
        `Could not deliver OTP email right now (${mailRes.reason || 'mail_error'}). Please check your email address or try again shortly.`,
        'OTP_DELIVERY_FAILED',
      );
    }
    await database.query(
      `INSERT INTO mcq_studio_student_email_otps (id, email, otp_hash, expires_at)
       VALUES ($1,$2,$3,$4)`,
      [otpId, normalizedEmail, otpHash, expiresAt],
    );
    response.json({
      ok: true,
      expiresInSeconds: Math.round(MCQ_OTP_TTL_MS / 1000),
      message: `6-digit ELTNOY OTP sent to ${normalizedEmail}. Check your inbox or spam folder.`,
    });
  }));

  router.post('/public/mcq-studio/mcq-mart/:id/private-otp/verify', writeLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '').trim();
    if (!id || id.length > 100) throw new HttpError(404, 'Test not found.', 'NOT_FOUND');
    const data = parseBody(privateOtpVerifySchema, request);
    const normalizedEmail = data.email.toLowerCase();

    const { rows } = await database.query(
      `SELECT * FROM mcq_studio_student_email_otps
        WHERE LOWER(email) = $1 AND verified_at IS NULL AND expires_at > NOW()
        ORDER BY created_at DESC LIMIT 1`,
      [normalizedEmail],
    );
    const otpRow = rows[0];
    if (!otpRow) {
      throw new HttpError(400, 'OTP expired or not found. Please request a new 6-digit OTP.', 'OTP_EXPIRED');
    }
    if (Number(otpRow.attempts ?? 0) >= 5) {
      throw new HttpError(429, 'Too many invalid attempts. Please request a fresh OTP.', 'OTP_MAX_ATTEMPTS');
    }
    const expectedHash = hashTeacherToken(`${normalizedEmail}:${data.otp}`);
    if (!safeHashEquals(expectedHash, String(otpRow.otp_hash))) {
      await database.query('UPDATE mcq_studio_student_email_otps SET attempts = attempts + 1 WHERE id = $1', [String(otpRow.id)]);
      throw new HttpError(400, 'Incorrect 6-digit OTP. Please check your email and try again.', 'OTP_INVALID');
    }
    await database.query('UPDATE mcq_studio_student_email_otps SET verified_at = NOW() WHERE id = $1', [String(otpRow.id)]);
    response.json({
      ok: true,
      verified: true,
      email: normalizedEmail,
      message: 'Email verified via ELTNOY OTP!',
    });
  }));

  // Public Private-Share-Link Attempt Submission (1 attempt per verified student email ID)
  const privateAttemptSchema = z.object({
    studentName: z.string().trim().min(1, 'Student name is required.').max(120),
    studentClass: z.string().trim().max(80).optional().default(''),
    studentEmail: z.string().trim().email('Valid student email ID is required.').max(160),
    studentRollOrPhone: z.string().trim().max(120).optional().default(''),
    answers: z.record(z.string(), z.number().int().min(0).max(10)).default({}),
    timeTakenSeconds: z.number().int().min(0).max(86400).optional().default(0),
  });

  router.post('/public/mcq-studio/mcq-mart/:id/private-attempt', publicLimiter, asyncRoute(async (request, response) => {
    const id = String(request.params.id ?? '').trim();
    if (!id || id.length > 100) throw new HttpError(404, 'Test not found.', 'NOT_FOUND');
    const data = parseBody(privateAttemptSchema, request);
    const normalizedEmail = data.studentEmail.toLowerCase();

    const { rows: folderRows } = await database.query(
      `SELECT f.id, f.teacher_id, f.name, f.is_free, f.price_paise, f.launch_at
         FROM mcq_studio_question_folders f
        WHERE (LOWER(f.id) = LOWER($1) OR LOWER(f.id) = LOWER(regexp_replace($1, '^t-', '', 'i')) OR LOWER(f.share_slug) = LOWER($1) OR LOWER(f.share_slug) = LOWER(regexp_replace($1, '^t-', '', 'i')))
          AND (
            f.is_published = true
            OR f.visibility = 'private'
            OR f.distribution_mode = 'private'
            OR EXISTS (
              SELECT 1 FROM mcq_studio_mart_folder_tests l WHERE l.test_folder_id = f.id
            )
          )
        LIMIT 1`,
      [id],
    );
    const folder = folderRows[0];
    if (!folder) throw new HttpError(404, 'Test not found.', 'NOT_FOUND');
    await assertPrivateLinkNotExpired(String(folder.id));
    if (folder.launch_at) {
      const launchMs = new Date(String(folder.launch_at)).getTime();
      if (Number.isFinite(launchMs) && launchMs > Date.now()) {
        throw new HttpError(403, 'This test has not launched yet.', 'TEST_NOT_LAUNCHED_YET');
      }
    }

    const resolvedTestId = String(folder.id);
    const teacherId = String(folder.teacher_id ?? '');
    const emailStudentId = `email:${normalizedEmail}`;

    // Enforce single attempt per student email ID
    const { rows: dupRows } = await database.query(
      `SELECT id FROM mcq_studio_student_test_ledger
        WHERE test_series_id = $1 AND LOWER(student_id) = LOWER($2)
        LIMIT 1`,
      [resolvedTestId, emailStudentId],
    );
    if (dupRows[0]) {
      throw new HttpError(
        409,
        'This test has already been submitted with this email ID. You cannot attempt it again.',
        'ALREADY_ATTEMPTED',
      );
    }

    // Require ELTNOY Email OTP verification within the last 6 hours
    const { rows: verifiedOtpRows } = await database.query(
      `SELECT id FROM mcq_studio_student_email_otps
        WHERE LOWER(email) = $1
          AND verified_at IS NOT NULL
          AND verified_at > NOW() - INTERVAL '6 hours'
        ORDER BY verified_at DESC
        LIMIT 1`,
      [normalizedEmail],
    );
    if (!verifiedOtpRows[0]) {
      throw new HttpError(
        403,
        'Please verify your Email ID with the 6-digit ELTNOY OTP before submitting the test.',
        'EMAIL_NOT_VERIFIED',
      );
    }

    const { rows: qRows } = await database.query(
      `SELECT id, correct_index, explanation, points, negative_marks
         FROM mcq_studio_bank_questions
        WHERE folder_id = $1
        ORDER BY created_at ASC
        LIMIT 500`,
      [resolvedTestId],
    );
    if (qRows.length === 0) {
      throw new HttpError(400, 'This test has no questions yet.', 'VALIDATION_ERROR');
    }

    let correctCount = 0;
    let wrongCount = 0;
    let skippedCount = 0;
    let rawMarksObtained = 0;
    let rawMaxMarks = 0;
    const breakdown = qRows.map((r) => {
      const qId = String(r.id);
      const correctIndex = Number(r.correct_index ?? 0);
      const qMarks = Number(r.points ?? 1);
      const qNeg = Number(r.negative_marks ?? 0);
      rawMaxMarks += qMarks;
      const selectedIndex = data.answers[qId] !== undefined ? Number(data.answers[qId]) : null;
      const isCorrect = selectedIndex !== null && selectedIndex === correctIndex;
      if (selectedIndex === null) {
        skippedCount += 1;
      } else if (isCorrect) {
        correctCount += 1;
        rawMarksObtained += qMarks;
      } else {
        wrongCount += 1;
        rawMarksObtained -= qNeg;
      }
      return {
        questionId: qId,
        selectedIndex,
        correctIndex,
        isCorrect,
        explanation: String(r.explanation ?? ''),
      };
    });

    const score = correctCount;
    const total = qRows.length;
    const marksObtained = Math.round(rawMarksObtained * 100) / 100;
    const maxMarks = Math.round(rawMaxMarks * 100) / 100;
    const percentage = maxMarks > 0 ? Math.max(0, Math.round((marksObtained / maxMarks) * 100)) : 0;
    const attemptedCount = correctCount + wrongCount;
    const accuracy = attemptedCount > 0 ? Math.round((correctCount / attemptedCount) * 100) : 0;
    const timeTakenSeconds = Number(data.timeTakenSeconds ?? 0);
    const studentMetaParts = [data.studentClass, data.studentRollOrPhone]
      .map((s) => s.trim())
      .filter(Boolean);
    const displayStudentName = studentMetaParts.length > 0
      ? `${data.studentName} (${studentMetaParts.join(' · ')})`
      : data.studentName;
    const isFreeTest = folder.is_free !== false;
    const revenuePaise = isFreeTest ? 0 : Math.max(0, Number(folder.price_paise ?? 0));
    const attemptId = `mcql-${randomUUID().slice(0, 12)}`;

    // Atomically lock (test_series_id, email) so concurrent auto/manual submits cannot create duplicate attempts
    await withMcqTx(database, async (tx) => {
      await tx.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`priv_attempt:${resolvedTestId}:${emailStudentId}`]);
      const { rows: lockedDup } = await tx.query(
        `SELECT id FROM mcq_studio_student_test_ledger
          WHERE test_series_id = $1 AND LOWER(student_id) = LOWER($2)
          LIMIT 1`,
        [resolvedTestId, emailStudentId],
      );
      if (lockedDup[0]) {
        throw new HttpError(
          409,
          'This test has already been submitted with this email ID. You cannot attempt it again.',
          'ALREADY_ATTEMPTED',
        );
      }
      await tx.query(
        `INSERT INTO mcq_studio_student_test_ledger (
           id, student_id, student_name, test_series_id, teacher_id,
           is_free_trial, academy_share_paise, score, total_questions, percentage, time_taken_seconds,
           marks_obtained, max_marks, correct_count, wrong_count, skipped_count
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)`,
        [
          attemptId,
          emailStudentId,
          displayStudentName,
          resolvedTestId,
          teacherId,
          isFreeTest,
          revenuePaise,
          score,
          total,
          percentage,
          timeTakenSeconds,
          marksObtained,
          maxMarks,
          correctCount,
          wrongCount,
          skippedCount,
        ],
      );
    });

    response.set('Cache-Control', 'no-store').json({
      attemptId,
      result: {
        score,
        total,
        marksObtained,
        maxMarks,
        percentage,
        correctCount,
        wrongCount,
        skippedCount,
        accuracy,
        timeTakenSeconds,
        breakdown,
      },
    });
  }));

  // Teacher Private Test History, Free vs Paid Breakdown, Day/Month Revenue & Student Report Cards
  router.get('/mcq-studio/private-test-history', requireMcqTeacher, asyncRoute(async (request, response) => {
    const user = userOf(request);
    const { rows: folderRows } = await database.query(
      `SELECT f.id, f.name, f.subject, f.exam_level, f.share_slug, f.is_free, f.price_paise,
              f.duration_minutes, f.visibility, f.distribution_mode, f.created_at, f.updated_at,
              COALESCE(qc.cnt, 0)::int AS question_count
         FROM mcq_studio_question_folders f
         LEFT JOIN (
           SELECT folder_id, COUNT(*)::int AS cnt
             FROM mcq_studio_bank_questions
            GROUP BY folder_id
         ) qc ON qc.folder_id = f.id
        WHERE f.teacher_id = $1
          AND (f.visibility = 'private' OR f.distribution_mode = 'private')
          AND (COALESCE(f.is_published, false) = true OR COALESCE(qc.cnt, 0) > 0)
        ORDER BY COALESCE(f.updated_at, f.created_at) DESC`,
      [user.id],
    );

    const testIds = folderRows.map((r) => String(r.id));
    const metaByTest = new Map<string, { validityMode: 'period' | 'days' | 'month' | 'lifetime'; validityDays: number | null; expiresAt: string | null; serialNumber: number | null }>();
    let ledgerRows: Array<Record<string, unknown>> = [];
    const [metaRowsRes, seqRowRes] = await Promise.all([
      database.query(
        `SELECT id, description FROM mcq_studio_mart_folders WHERE teacher_id = $1 AND icon_key = '__private_link_meta__'`,
        [user.id],
      ),
      database.query(
        `SELECT description FROM mcq_studio_mart_folders WHERE id = 'sys-private-link-seq' AND icon_key = '__private_link_seq__' LIMIT 1`,
      ),
    ]);
    const totalSystemGeneratedLinks = Math.max(0, Number.parseInt(String(seqRowRes.rows[0]?.description ?? '0'), 10) || 0);
    for (const mr of metaRowsRes.rows) {
      const rawId = String(mr.id || '');
      const tid = rawId.startsWith('plink-') ? rawId.slice(6) : rawId;
      try {
        const parsed = JSON.parse(String(mr.description || '{}'));
        const mode: 'period' | 'days' | 'month' | 'lifetime' =
          parsed?.validityMode === 'period' || parsed?.validityMode === 'days' || parsed?.validityMode === 'month'
            ? parsed.validityMode
            : 'lifetime';
        const vDays = Number.isFinite(Number(parsed?.validityDays)) && Number(parsed?.validityDays) > 0 ? Math.round(Number(parsed.validityDays)) : (mode === 'month' ? 30 : null);
        const exp = typeof parsed?.expiresAt === 'string' && parsed.expiresAt ? parsed.expiresAt : null;
        const ser = Number.isFinite(Number(parsed?.serialNumber)) ? Number(parsed.serialNumber) : null;
        metaByTest.set(tid, { validityMode: mode, validityDays: vDays, expiresAt: exp, serialNumber: ser });
      } catch {
        // ignore malformed metadata
      }
    }
    if (testIds.length > 0) {
      const ledgerRes = await database.query(
        `SELECT id, student_id, student_name, test_series_id, is_free_trial, academy_share_paise,
                score, total_questions, percentage, time_taken_seconds,
                marks_obtained, max_marks, correct_count, wrong_count, skipped_count, created_at
           FROM mcq_studio_student_test_ledger
          WHERE teacher_id = $1 AND test_series_id = ANY($2::text[])
          ORDER BY created_at DESC`,
        [user.id, testIds],
      );
      ledgerRows = ledgerRes.rows;
    }

    const attemptsByTest = new Map<string, Array<Record<string, unknown>>>();
    for (const row of ledgerRows) {
      const tid = String(row.test_series_id ?? '');
      const arr = attemptsByTest.get(tid) ?? [];
      arr.push(row);
      attemptsByTest.set(tid, arr);
    }

    const istDateFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' });
    const istDayLabelFormatter = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short' });
    const istMonthLabelFormatter = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', month: 'short', year: '2-digit' });

    // Initialize last 14 days & last 6 months buckets
    const now = new Date();
    const dailyMap = new Map<string, { date: string; label: string; attempts: number; paidAttempts: number; revenuePaise: number }>();
    for (let i = 13; i >= 0; i -= 1) {
      const d = new Date(now.getTime() - i * 86400000);
      const key = istDateFormatter.format(d);
      dailyMap.set(key, { date: key, label: istDayLabelFormatter.format(d), attempts: 0, paidAttempts: 0, revenuePaise: 0 });
    }
    const monthlyMap = new Map<string, { month: string; label: string; attempts: number; paidAttempts: number; revenuePaise: number }>();
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 15));
      const fullDate = istDateFormatter.format(d);
      const monthKey = fullDate.slice(0, 7);
      monthlyMap.set(monthKey, { month: monthKey, label: istMonthLabelFormatter.format(d), attempts: 0, paidAttempts: 0, revenuePaise: 0 });
    }

    let freeTestsCount = 0;
    let paidTestsCount = 0;
    let totalAttempts = 0;
    let totalPaidAttempts = 0;
    let totalRevenuePaise = 0;
    let totalPctSum = 0;

    const tests = folderRows.map((f) => {
      const tid = String(f.id);
      const isFree = f.is_free !== false;
      const pricePaise = isFree ? 0 : Math.max(0, Number(f.price_paise ?? 0));
      if (isFree) freeTestsCount += 1;
      else paidTestsCount += 1;

      const rawAttempts = attemptsByTest.get(tid) ?? [];
      let testPctSum = 0;
      let testHighest = 0;
      let testTimeSum = 0;
      let testRevenuePaise = 0;

      const attempts = rawAttempts.map((a) => {
        const pct = Number(a.percentage ?? 0);
        const timeSec = Number(a.time_taken_seconds ?? 0);
        const rev = !isFree ? (Number(a.academy_share_paise ?? 0) > 0 ? Number(a.academy_share_paise) : pricePaise) : 0;
        testPctSum += pct;
        if (pct > testHighest) testHighest = pct;
        testTimeSum += timeSec;
        testRevenuePaise += rev;

        totalAttempts += 1;
        totalPctSum += pct;
        if (!isFree) {
          totalPaidAttempts += 1;
          totalRevenuePaise += rev;
        }

        const createdAtDate = a.created_at ? new Date(String(a.created_at)) : null;
        if (createdAtDate && !Number.isNaN(createdAtDate.getTime())) {
          const dayKey = istDateFormatter.format(createdAtDate);
          const dayBucket = dailyMap.get(dayKey);
          if (dayBucket) {
            dayBucket.attempts += 1;
            if (!isFree) {
              dayBucket.paidAttempts += 1;
              dayBucket.revenuePaise += rev;
            }
          }
          const monthKey = dayKey.slice(0, 7);
          const monthBucket = monthlyMap.get(monthKey);
          if (monthBucket) {
            monthBucket.attempts += 1;
            if (!isFree) {
              monthBucket.paidAttempts += 1;
              monthBucket.revenuePaise += rev;
            }
          }
        }

        const rawSid = String(a.student_id || '');
        const studentEmail = rawSid.startsWith('email:') ? rawSid.slice(6) : '';
        return {
          id: String(a.id),
          studentName: String(a.student_name || 'Student'),
          studentEmail,
          score: Number(a.score ?? 0),
          totalQuestions: Number(a.total_questions ?? 0),
          marksObtained: Number(a.marks_obtained ?? a.score ?? 0),
          maxMarks: Number(a.max_marks ?? a.total_questions ?? 0),
          percentage: pct,
          correctCount: Number(a.correct_count ?? a.score ?? 0),
          wrongCount: Number(a.wrong_count ?? 0),
          skippedCount: Number(a.skipped_count ?? 0),
          timeTakenSeconds: timeSec,
          revenuePaise: rev,
          createdAt: iso(a.created_at) ?? '',
        };
      });

      const attemptCount = attempts.length;
      const pMeta = metaByTest.get(tid);
      const validityMode = pMeta?.validityMode ?? 'lifetime';
      const validityDays = pMeta?.validityDays ?? null;
      const expiresAt = pMeta?.expiresAt ?? null;
      const serialMatch = String(f.share_slug || '').match(/-([0-9]+)$/);
      const serialNumber = pMeta?.serialNumber ?? (serialMatch ? Number(serialMatch[1]) : null);
      const isExpired = Boolean(validityMode !== 'lifetime' && expiresAt && Date.now() > Date.parse(expiresAt));
      return {
        id: tid,
        name: String(f.name || 'Untitled Test'),
        subject: String(f.subject || 'General'),
        examLevel: String(f.exam_level || ''),
        shareSlug: String(f.share_slug || ''),
        serialNumber,
        validityMode,
        validityDays,
        expiresAt,
        isExpired,
        isFree,
        pricePaise,
        durationMinutes: Number(f.duration_minutes ?? 30),
        questionCount: Number(f.question_count ?? 0),
        sharedAt: iso(f.updated_at || f.created_at) ?? '',
        attemptCount,
        avgPercentage: attemptCount > 0 ? Math.round(testPctSum / attemptCount) : 0,
        highestPercentage: testHighest,
        avgTimeSeconds: attemptCount > 0 ? Math.round(testTimeSum / attemptCount) : 0,
        revenuePaise: testRevenuePaise,
        attempts,
      };
    });

    response.set('Cache-Control', 'no-store').json({
      overview: {
        totalPrivateTests: folderRows.length,
        freeTestsCount,
        paidTestsCount,
        totalAttempts,
        totalPaidAttempts,
        totalRevenuePaise,
        avgScorePercent: totalAttempts > 0 ? Math.round(totalPctSum / totalAttempts) : 0,
        totalSystemGeneratedLinks,
      },
      dailyRevenue: Array.from(dailyMap.values()),
      monthlyRevenue: Array.from(monthlyMap.values()),
      tests,
    });
  }));

  return router;
}
