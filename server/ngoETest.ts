// Phase 5: NGO E-Test Portal (CBT Exams, Question Bank, Timer, Merit List & E-Certificate).
// Zero-migration persistence inside website_content.draft_json -> 'ngoETestPortal'.
import { randomInt, randomUUID } from 'node:crypto';
import express, { type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { auditActor, recordAuditEvent, runAuditedTransaction } from './audit.js';
import { type AuthenticatedRequest, requireAuth, requireRoles } from './auth.js';
import { pool } from './db.js';
import {
  NGO_ETEST_STARTER_TEMPLATES,
  buildNgoETestMeritList,
  normalizeExamCode,
  normalizeNgoETestState,
  scoreNgoETest,
  type NgoETestAttempt,
  type NgoETestExam,
  type NgoETestOptionKey,
  type NgoETestPortalState,
  type NgoETestQuestion,
} from '../src/utils/ngoETest.js';

const CENTER = [requireAuth, requireRoles('center')] as const;

const publicETestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many E-Test requests. Please try again in a few minutes.' },
});

function asyncRoute(handler: (request: Request, response: Response) => Promise<void>): RequestHandler {
  return (request, response, next: NextFunction) => {
    handler(request, response).catch(next);
  };
}

function getUser(request: Request) {
  return (request as AuthenticatedRequest).user!;
}

function sendValidationError(response: Response, error: z.ZodError): void {
  response.status(400).json({
    error: error.issues[0]?.message || 'Invalid request.',
    details: error.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
  });
}

async function readETestState(
  client: { query: (sql: string, values?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }> },
  instituteId: string,
  options?: { forUpdate?: boolean },
): Promise<NgoETestPortalState> {
  const { rows } = await client.query(
    `SELECT draft_json -> 'ngoETestPortal' AS raw FROM website_content WHERE institute_id = $1 LIMIT 1${options?.forUpdate ? ' FOR UPDATE' : ''}`,
    [instituteId],
  );
  return normalizeNgoETestState(rows[0]?.raw);
}

async function writeETestState(
  client: { query: (sql: string, values?: unknown[]) => Promise<unknown> },
  instituteId: string,
  state: NgoETestPortalState,
): Promise<void> {
  await client.query(
    `INSERT INTO website_content (institute_id, draft_json, updated_at)
     VALUES ($1, jsonb_build_object('ngoETestPortal', $2::jsonb), now())
     ON CONFLICT (institute_id) DO UPDATE
       SET draft_json = jsonb_set(
             COALESCE(website_content.draft_json, '{}'::jsonb),
             '{ngoETestPortal}',
             $2::jsonb,
             true
           ),
           updated_at = now()`,
    [instituteId, JSON.stringify(state)],
  );
}

async function resolvePublicNgoByUsername(username: string): Promise<{
  instituteId: string;
  instituteName: string;
  slug: string;
} | null> {
  const clean = username.trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{1,40}[a-z0-9]$/.test(clean)) return null;
  const { rows } = await pool.query(
    `SELECT w.institute_id, COALESCE(NULLIF(w.title, ''), u.display_name) AS institute_name, w.slug
       FROM institute_websites w
       JOIN users u ON u.id = w.institute_id
      WHERE lower(w.slug) = $1
        AND w.status = 'active'
        AND u.account_status = 'approved'
      LIMIT 1`,
    [clean],
  );
  if (!rows[0]) return null;
  return {
    instituteId: String(rows[0].institute_id),
    instituteName: String(rows[0].institute_name || 'NGO Partner'),
    slug: String(rows[0].slug),
  };
}

function csvCell(value: unknown): string {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

const questionSchema = z.object({
  id: z.string().trim().min(1).max(64).optional(),
  section: z.string().trim().min(1).max(60).default('General'),
  questionText: z.string().trim().min(3, 'Question text must be at least 3 characters.').max(1200),
  options: z.object({
    A: z.string().trim().min(1).max(400),
    B: z.string().trim().min(1).max(400),
    C: z.string().trim().min(1).max(400),
    D: z.string().trim().min(1).max(400),
  }),
  correctOption: z.enum(['A', 'B', 'C', 'D']),
  marks: z.coerce.number().min(1).max(20).default(4),
  negativeMarks: z.coerce.number().min(0).max(10).default(0),
  explanation: z.string().trim().max(600).default(''),
});

const createExamSchema = z.object({
  templateId: z.string().trim().max(64).optional(),
  examCode: z.string().trim().max(28).optional(),
  title: z.string().trim().min(3).max(160).optional(),
  category: z.enum(['scholarship', 'job_screening', 'volunteer', 'free_education', 'skill_test']).optional(),
  description: z.string().trim().max(600).optional(),
  durationMinutes: z.coerce.number().int().min(5).max(180).optional(),
  passPercent: z.coerce.number().int().min(1).max(100).optional(),
  maxAttempts: z.coerce.number().int().min(0).max(100_000).optional(),
  showInstantResult: z.boolean().optional(),
  issueCertificate: z.boolean().optional(),
});

const updateExamSchema = z.object({
  title: z.string().trim().min(3).max(160).optional(),
  category: z.enum(['scholarship', 'job_screening', 'volunteer', 'free_education', 'skill_test']).optional(),
  description: z.string().trim().max(600).optional(),
  durationMinutes: z.coerce.number().int().min(5).max(180).optional(),
  passPercent: z.coerce.number().int().min(1).max(100).optional(),
  maxAttempts: z.coerce.number().int().min(0).max(100_000).optional(),
  status: z.enum(['draft', 'live', 'closed']).optional(),
  showInstantResult: z.boolean().optional(),
  issueCertificate: z.boolean().optional(),
  questions: z.array(questionSchema).max(150).optional(),
});

const candidateStartSchema = z.object({
  candidateName: z.string().trim().min(2, 'Enter your full name.').max(120),
  candidateEmail: z.string().trim().email('Enter a valid email address.').max(180),
  candidatePhone: z.string().trim().min(7, 'Enter a valid mobile number.').max(20),
});

const candidateSubmitSchema = z.object({
  candidateName: z.string().trim().min(2).max(120),
  candidateEmail: z.string().trim().email().max(180),
  candidatePhone: z.string().trim().min(7).max(20),
  startedAt: z.string().trim().min(10).max(64),
  responses: z.record(z.string(), z.enum(['A', 'B', 'C', 'D'])),
});

export function createNgoETestRouter(): express.Router {
  const router = express.Router();

  // ---------------------------------------------------------------------------
  // NGO Admin E-Test Portal Routes (institution surface, center role)
  // ---------------------------------------------------------------------------

  router.get('/ngo/admin/etests', ...CENTER, asyncRoute(async (request, response) => {
    const user = getUser(request);
    const [state, siteRes] = await Promise.all([
      readETestState(pool, user.id),
      pool.query(
        `SELECT slug, title FROM institute_websites WHERE institute_id = $1 LIMIT 1`,
        [user.id],
      ),
    ]);
    const siteSlug = siteRes.rows[0]?.slug ? String(siteRes.rows[0].slug) : '';
    const ngoName = String(siteRes.rows[0]?.title || user.name || 'NGO Partner');
    const totalAttempts = state.attempts.length;
    const passedAttempts = state.attempts.filter((a) => a.passed).length;

    response.json({
      ngo: { instituteId: user.id, name: ngoName, slug: siteSlug },
      exams: state.exams,
      attempts: buildNgoETestMeritList(state.attempts),
      summary: {
        totalExams: state.exams.length,
        liveExams: state.exams.filter((e) => e.status === 'live').length,
        totalQuestions: state.exams.reduce((sum, e) => sum + e.questions.length, 0),
        totalAttempts,
        passedAttempts,
        passRatePercent: totalAttempts > 0 ? Math.round((passedAttempts / totalAttempts) * 100) : 0,
      },
    });
  }));

  router.post('/ngo/admin/etests', ...CENTER, asyncRoute(async (request, response) => {
    const parsed = createExamSchema.safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const user = getUser(request);
    const input = parsed.data;
    const starter = input.templateId
      ? NGO_ETEST_STARTER_TEMPLATES.find((t) => t.id === input.templateId)
      : undefined;

    const title = input.title || starter?.title;
    if (!title || title.length < 3) {
      response.status(400).json({ error: 'Enter an E-Test title (min 3 characters) or pick a starter template.' });
      return;
    }

    const created = await runAuditedTransaction(pool, async (client) => {
      const state = await readETestState(client, user.id, { forUpdate: true });
      if (state.exams.length >= 60) {
        throw Object.assign(new Error('Maximum 60 E-Tests per NGO reached.'), { status: 400 });
      }
      const baseCode = normalizeExamCode(
        input.examCode || `ETEST-${String(state.exams.length + 1).padStart(2, '0')}-${randomInt(100, 999)}`,
      );
      const duplicate = state.exams.some((e) => e.examCode.toUpperCase() === baseCode.toUpperCase());
      const examCode = duplicate ? `${baseCode.slice(0, 22)}-${randomInt(100, 999)}` : baseCode;
      const nowIso = new Date().toISOString();

      const questions: NgoETestQuestion[] = (starter?.questions ?? []).map((q) => ({
        ...q,
        id: `q-${randomUUID().slice(0, 8)}`,
      }));

      const exam: NgoETestExam = {
        id: `etest-${randomUUID().slice(0, 10)}`,
        examCode,
        title,
        category: input.category ?? starter?.category ?? 'scholarship',
        description: input.description ?? starter?.description ?? '',
        durationMinutes: input.durationMinutes ?? starter?.durationMinutes ?? 30,
        passPercent: input.passPercent ?? starter?.passPercent ?? 40,
        maxAttempts: input.maxAttempts ?? 0,
        status: questions.length > 0 ? 'live' : 'draft',
        showInstantResult: input.showInstantResult ?? true,
        issueCertificate: input.issueCertificate ?? true,
        questions,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      state.exams.unshift(exam);
      await writeETestState(client, user.id, state);
      await recordAuditEvent(client, {
        action: 'ngo_etest.exam_created',
        actor: auditActor(request),
        organizationId: user.id,
        resourceId: exam.id,
        metadata: {
          exam_code: exam.examCode,
          category: exam.category,
          status: exam.status,
          question_count: exam.questions.length,
        },
      });
      return exam;
    });

    response.status(201).json({ exam: created });
  }));

  router.patch('/ngo/admin/etests/:examId', ...CENTER, asyncRoute(async (request, response) => {
    const parsed = updateExamSchema.safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const user = getUser(request);
    const examId = String(request.params.examId);
    const patch = parsed.data;

    const updated = await runAuditedTransaction(pool, async (client) => {
      const state = await readETestState(client, user.id, { forUpdate: true });
      const idx = state.exams.findIndex((e) => e.id === examId);
      if (idx === -1) return null;
      const current = state.exams[idx];

      const nextQuestions: NgoETestQuestion[] = patch.questions
        ? patch.questions.map((q) => ({
          id: q.id || `q-${randomUUID().slice(0, 8)}`,
          section: q.section,
          questionText: q.questionText,
          options: q.options,
          correctOption: q.correctOption,
          marks: q.marks,
          negativeMarks: q.negativeMarks,
          explanation: q.explanation,
        }))
        : current.questions;

      if (patch.status === 'live' && nextQuestions.length === 0) {
        throw Object.assign(new Error('Add at least 1 question before making an E-Test LIVE.'), { status: 400 });
      }

      const nextExam: NgoETestExam = {
        ...current,
        title: patch.title ?? current.title,
        category: patch.category ?? current.category,
        description: patch.description !== undefined ? patch.description : current.description,
        durationMinutes: patch.durationMinutes ?? current.durationMinutes,
        passPercent: patch.passPercent ?? current.passPercent,
        maxAttempts: patch.maxAttempts ?? current.maxAttempts,
        status: patch.status ?? current.status,
        showInstantResult: patch.showInstantResult ?? current.showInstantResult,
        issueCertificate: patch.issueCertificate ?? current.issueCertificate,
        questions: nextQuestions,
        updatedAt: new Date().toISOString(),
      };

      state.exams[idx] = nextExam;
      await writeETestState(client, user.id, state);
      await recordAuditEvent(client, {
        action: 'ngo_etest.exam_updated',
        actor: auditActor(request),
        organizationId: user.id,
        resourceId: nextExam.id,
        metadata: {
          exam_code: nextExam.examCode,
          status: nextExam.status,
          question_count: nextExam.questions.length,
        },
      });
      return nextExam;
    }).catch((err: unknown) => {
      if (err && typeof err === 'object' && 'status' in err && (err as { status: number }).status === 400) {
        response.status(400).json({ error: err instanceof Error ? err.message : 'Invalid request.' });
        return undefined;
      }
      throw err;
    });

    if (updated === undefined) return;
    if (!updated) {
      response.status(404).json({ error: 'E-Test not found.' });
      return;
    }
    response.json({ exam: updated });
  }));

  router.delete('/ngo/admin/etests/:examId', ...CENTER, asyncRoute(async (request, response) => {
    const user = getUser(request);
    const examId = String(request.params.examId);

    const deleted = await runAuditedTransaction(pool, async (client) => {
      const state = await readETestState(client, user.id, { forUpdate: true });
      const idx = state.exams.findIndex((e) => e.id === examId);
      if (idx === -1) return null;
      const [removed] = state.exams.splice(idx, 1);
      await writeETestState(client, user.id, state);
      await recordAuditEvent(client, {
        action: 'ngo_etest.exam_deleted',
        actor: auditActor(request),
        organizationId: user.id,
        resourceId: removed.id,
        metadata: { exam_code: removed.examCode, removed: true },
      });
      return removed;
    });

    if (!deleted) {
      response.status(404).json({ error: 'E-Test not found.' });
      return;
    }
    response.json({ deleted: true, examId: deleted.id });
  }));

  router.get('/ngo/admin/etests/:examId/merit-csv', ...CENTER, asyncRoute(async (request, response) => {
    const user = getUser(request);
    const examId = String(request.params.examId);
    const state = await readETestState(pool, user.id);
    const exam = state.exams.find((e) => e.id === examId);
    if (!exam) {
      response.status(404).json({ error: 'E-Test not found.' });
      return;
    }
    const merit = buildNgoETestMeritList(state.attempts.filter((a) => a.examId === exam.id || a.examCode === exam.examCode));
    const headers = [
      'Rank', 'Roll Number', 'Candidate Name', 'Email', 'Mobile',
      'Attempted', 'Correct', 'Incorrect', 'Score', 'Max Score', 'Percentage',
      'Status', 'Certificate Code', 'Duration (sec)', 'Submitted At',
    ];
    const lines = [
      headers.map(csvCell).join(','),
      ...merit.map((row) => [
        row.rank, row.rollNumber, row.candidateName, row.candidateEmail, row.candidatePhone,
        row.attempted, row.correct, row.incorrect, row.score, row.maxScore, `${row.percentage}%`,
        row.passed ? 'QUALIFIED' : 'NOT_QUALIFIED', row.certificateCode || '-', row.durationSeconds, row.submittedAt,
      ].map(csvCell).join(',')),
    ];
    const safeCode = exam.examCode.replace(/[^A-Za-z0-9_-]/g, '_');
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader('Content-Disposition', `attachment; filename="Merit-List-${safeCode}.csv"`);
    response.send(lines.join('\n'));
  }));

  // ---------------------------------------------------------------------------
  // Public Candidate E-Test Portal Routes (marketing + exam surfaces)
  // ---------------------------------------------------------------------------

  router.get('/public/sites/:username/etests', asyncRoute(async (request, response) => {
    const ngo = await resolvePublicNgoByUsername(String(request.params.username || ''));
    if (!ngo) {
      response.status(404).json({ error: 'NGO E-Test portal not found.' });
      return;
    }
    const state = await readETestState(pool, ngo.instituteId);
    const liveExams = state.exams
      .filter((e) => e.status === 'live' && e.questions.length > 0)
      .map((e) => {
        const attemptsForExam = state.attempts.filter((a) => a.examId === e.id || a.examCode === e.examCode);
        return {
          id: e.id,
          examCode: e.examCode,
          title: e.title,
          category: e.category,
          description: e.description,
          durationMinutes: e.durationMinutes,
          passPercent: e.passPercent,
          maxAttempts: e.maxAttempts,
          currentAttempts: attemptsForExam.length,
          questionCount: e.questions.length,
          maxScore: e.questions.reduce((sum, q) => sum + q.marks, 0),
          showInstantResult: e.showInstantResult,
          issueCertificate: e.issueCertificate,
        };
      });

    response.json({ ngo, exams: liveExams });
  }));

  const activeETestSessions = new Map<string, { startedAtMs: number; startedAtIso: string; expiresAtMs: number; phoneDigits: string }>();
  const normalizePhone10 = (v: string) => v.replace(/\D/g, '').slice(-10);

  router.post('/public/sites/:username/etests/:examCode/start', publicETestLimiter, asyncRoute(async (request, response) => {
    const parsed = candidateStartSchema.safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const ngo = await resolvePublicNgoByUsername(String(request.params.username || ''));
    if (!ngo) {
      response.status(404).json({ error: 'NGO E-Test portal not found.' });
      return;
    }
    const code = normalizeExamCode(String(request.params.examCode || ''));
    const state = await readETestState(pool, ngo.instituteId);
    const exam = state.exams.find((e) => e.examCode.toUpperCase() === code.toUpperCase() && e.status === 'live');
    if (!exam || exam.questions.length === 0) {
      response.status(404).json({ error: 'This E-Test is not currently live.' });
      return;
    }
    const examAttempts = state.attempts.filter((a) => a.examId === exam.id || a.examCode === exam.examCode);
    if (exam.maxAttempts > 0 && examAttempts.length >= exam.maxAttempts) {
      response.status(409).json({ error: `Attempt limit (${exam.maxAttempts}) has been reached for this E-Test.` });
      return;
    }
    const emailLower = parsed.data.candidateEmail.trim().toLowerCase();
    const phoneDigits = normalizePhone10(parsed.data.candidatePhone || '');
    const alreadySubmitted = examAttempts.find(
      (a) => a.candidateEmail.toLowerCase() === emailLower
        || (phoneDigits.length === 10 && normalizePhone10(a.candidatePhone || '') === phoneDigits),
    );
    if (alreadySubmitted) {
      response.status(409).json({
        error: `You have already completed this E-Test (Roll No: ${alreadySubmitted.rollNumber}, Score: ${alreadySubmitted.score}/${alreadySubmitted.maxScore}).`,
        existingAttempt: {
          rollNumber: alreadySubmitted.rollNumber,
          score: alreadySubmitted.score,
          maxScore: alreadySubmitted.maxScore,
          percentage: alreadySubmitted.percentage,
          passed: alreadySubmitted.passed,
          certificateCode: alreadySubmitted.certificateCode,
        },
      });
      return;
    }

    const nowMs = Date.now();
    const startedAt = new Date(nowMs).toISOString();
    const sessionKey = `${ngo.instituteId}:${exam.id}:${emailLower}`;
    // Prune expired sessions opportunistically
    for (const [k, s] of activeETestSessions.entries()) {
      if (s.expiresAtMs < nowMs - 10 * 60_000) activeETestSessions.delete(k);
    }
    if (!activeETestSessions.has(sessionKey)) {
      activeETestSessions.set(sessionKey, {
        startedAtMs: nowMs,
        startedAtIso: startedAt,
        expiresAtMs: nowMs + (exam.durationMinutes * 60 + 120) * 1000,
        phoneDigits,
      });
    }
    const serverStartedAt = activeETestSessions.get(sessionKey)!.startedAtIso;
    // Sanitize questions: NEVER send correctOption or explanation before submission!
    const safeQuestions = exam.questions.map((q, idx) => ({
      id: q.id,
      number: idx + 1,
      section: q.section,
      questionText: q.questionText,
      options: q.options,
      marks: q.marks,
      negativeMarks: q.negativeMarks,
    }));

    response.json({
      ngo,
      exam: {
        id: exam.id,
        examCode: exam.examCode,
        title: exam.title,
        category: exam.category,
        durationMinutes: exam.durationMinutes,
        passPercent: exam.passPercent,
        showInstantResult: exam.showInstantResult,
        issueCertificate: exam.issueCertificate,
      },
      startedAt: serverStartedAt,
      questions: safeQuestions,
    });
  }));

  router.post('/public/sites/:username/etests/:examCode/submit', publicETestLimiter, asyncRoute(async (request, response) => {
    const parsed = candidateSubmitSchema.safeParse(request.body);
    if (!parsed.success) {
      sendValidationError(response, parsed.error);
      return;
    }
    const ngo = await resolvePublicNgoByUsername(String(request.params.username || ''));
    if (!ngo) {
      response.status(404).json({ error: 'NGO E-Test portal not found.' });
      return;
    }
    const code = normalizeExamCode(String(request.params.examCode || ''));
    const input = parsed.data;
    const emailLower = input.candidateEmail.trim().toLowerCase();

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const state = await readETestState(client, ngo.instituteId, { forUpdate: true });
      const exam = state.exams.find((e) => e.examCode.toUpperCase() === code.toUpperCase() && e.status === 'live');
      if (!exam || exam.questions.length === 0) {
        await client.query('ROLLBACK');
        response.status(404).json({ error: 'This E-Test is no longer accepting submissions.' });
        return;
      }
      const examAttempts = state.attempts.filter((a) => a.examId === exam.id || a.examCode === exam.examCode);
      if (exam.maxAttempts > 0 && examAttempts.length >= exam.maxAttempts) {
        await client.query('ROLLBACK');
        response.status(409).json({ error: 'Maximum attempts reached for this E-Test.' });
        return;
      }
      const submitPhoneDigits = normalizePhone10(input.candidatePhone || '');
      if (
        examAttempts.some(
          (a) => a.candidateEmail.toLowerCase() === emailLower
            || (submitPhoneDigits.length === 10 && normalizePhone10(a.candidatePhone || '') === submitPhoneDigits),
        )
      ) {
        await client.query('ROLLBACK');
        response.status(409).json({ error: 'An attempt for this email or mobile number has already been submitted.' });
        return;
      }

      const sessionKey = `${ngo.instituteId}:${exam.id}:${emailLower}`;
      const serverSession = activeETestSessions.get(sessionKey);
      const nowMs = Date.now();
      if (serverSession && nowMs > serverSession.expiresAtMs) {
        activeETestSessions.delete(sessionKey);
        await client.query('ROLLBACK');
        response.status(410).json({ error: 'Your E-Test time window has expired and can no longer be submitted.' });
        return;
      }
      activeETestSessions.delete(sessionKey);

      const scored = scoreNgoETest(exam, input.responses as Record<string, NgoETestOptionKey>);
      const nowIso = new Date(nowMs).toISOString();
      const effectiveStartMs = serverSession ? serverSession.startedAtMs : Date.parse(input.startedAt);
      const durationSeconds = Number.isFinite(effectiveStartMs)
        ? Math.max(1, Math.min(exam.durationMinutes * 60 + 60, Math.round((nowMs - effectiveStartMs) / 1000)))
        : exam.durationMinutes * 60;

      const year = new Date().getFullYear();
      const rollNumber = `ET-${year}-${randomInt(10000, 99999)}`;
      const certificateCode = scored.passed && exam.issueCertificate
        ? `NGO-CERT-${year}-${randomUUID().slice(0, 6).toUpperCase()}`
        : '';

      const attempt: NgoETestAttempt = {
        id: `att-${randomUUID().slice(0, 10)}`,
        examId: exam.id,
        examCode: exam.examCode,
        examTitle: exam.title,
        rollNumber,
        candidateName: input.candidateName.trim(),
        candidateEmail: emailLower,
        candidatePhone: input.candidatePhone.trim(),
        startedAt: serverSession
          ? serverSession.startedAtIso
          : (Number.isFinite(Date.parse(input.startedAt)) ? new Date(Date.parse(input.startedAt)).toISOString() : nowIso),
        submittedAt: nowIso,
        durationSeconds,
        totalQuestions: scored.totalQuestions,
        attempted: scored.attempted,
        correct: scored.correct,
        incorrect: scored.incorrect,
        unattempted: scored.unattempted,
        score: scored.score,
        maxScore: scored.maxScore,
        percentage: scored.percentage,
        passed: scored.passed,
        certificateCode,
        responses: input.responses as Record<string, NgoETestOptionKey>,
      };

      state.attempts.unshift(attempt);
      if (state.attempts.length > 1500) state.attempts = state.attempts.slice(0, 1500);
      await writeETestState(client, ngo.instituteId, state);
      await client.query('COMMIT');

      const merit = buildNgoETestMeritList(
        state.attempts.filter((a) => a.examId === exam.id || a.examCode === exam.examCode),
      );
      const myRank = merit.find((m) => m.id === attempt.id)?.rank ?? 1;

      response.status(201).json({
        ngo,
        attempt: {
          id: attempt.id,
          rollNumber: attempt.rollNumber,
          examCode: attempt.examCode,
          examTitle: attempt.examTitle,
          candidateName: attempt.candidateName,
          submittedAt: attempt.submittedAt,
          durationSeconds: attempt.durationSeconds,
          totalQuestions: attempt.totalQuestions,
          attempted: attempt.attempted,
          correct: attempt.correct,
          incorrect: attempt.incorrect,
          unattempted: attempt.unattempted,
          score: attempt.score,
          maxScore: attempt.maxScore,
          percentage: attempt.percentage,
          passed: attempt.passed,
          certificateCode: attempt.certificateCode,
          rank: myRank,
          totalCandidates: merit.length,
        },
        answerReview: exam.showInstantResult
          ? exam.questions.map((q, idx) => ({
            number: idx + 1,
            questionText: q.questionText,
            chosen: input.responses[q.id] ?? null,
            correctOption: q.correctOption,
            correctText: q.options[q.correctOption],
            explanation: q.explanation,
          }))
          : [],
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }));

  router.get('/public/sites/:username/etests/:examCode/merit', asyncRoute(async (request, response) => {
    const ngo = await resolvePublicNgoByUsername(String(request.params.username || ''));
    if (!ngo) {
      response.status(404).json({ error: 'NGO E-Test portal not found.' });
      return;
    }
    const code = normalizeExamCode(String(request.params.examCode || ''));
    const state = await readETestState(pool, ngo.instituteId);
    const exam = state.exams.find((e) => e.examCode.toUpperCase() === code.toUpperCase());
    if (!exam) {
      response.status(404).json({ error: 'E-Test not found.' });
      return;
    }
    const merit = buildNgoETestMeritList(
      state.attempts.filter((a) => a.examId === exam.id || a.examCode === exam.examCode),
    ).slice(0, 100).map((row) => ({
      rank: row.rank,
      rollNumber: row.rollNumber,
      candidateName: row.candidateName,
      score: row.score,
      maxScore: row.maxScore,
      percentage: row.percentage,
      passed: row.passed,
      certificateCode: row.certificateCode,
      submittedAt: row.submittedAt,
    }));

    response.json({
      ngo,
      exam: { examCode: exam.examCode, title: exam.title, passPercent: exam.passPercent },
      merit,
    });
  }));

  return router;
}
