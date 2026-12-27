import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import {
  evaluateMediaMtxAuthRequest,
  getActiveViewerCount,
  isDeviceStillActive,
  registerActiveViewer,
  registerMcqLiveLmsRoutes,
  signLiveStreamToken,
  verifyLiveStreamToken,
  type McqLiveLmsQueryClient,
} from './mcqLiveLms.js';
import { HttpError } from './pdfMart.js';

process.env.ELTNOY_LIVE_STREAM_SECRET = 'test-live-lms-hmac-secret-2026';

test('signLiveStreamToken & verifyLiveStreamToken round-trip and reject tampering/expiry', () => {
  const payload = {
    role: 'publish' as const,
    path: 'live/mcq-unit-01',
    sessionId: 'mcq-unit-01',
    actorId: 'teacher-1',
    deviceId: 'dev-t1',
    exp: Date.now() + 60_000,
  };

  const token = signLiveStreamToken(payload);
  const verified = verifyLiveStreamToken(token);
  assert.deepEqual(verified, payload);

  const [encoded, sig] = token.split('.');
  const badSig = sig.slice(0, -2) + (sig.endsWith('aa') ? 'bb' : 'aa');
  assert.equal(verifyLiveStreamToken(`${encoded}.${badSig}`), null);

  const expired = signLiveStreamToken({ ...payload, exp: Date.now() - 1_000 });
  assert.equal(verifyLiveStreamToken(expired), null);
});

test('evaluateMediaMtxAuthRequest enforces role, path, and single-device stream lock', () => {
  const sessionId = 'mcq-mtx-01';
  const streamPath = `live/${sessionId}`;

  const pubToken = signLiveStreamToken({
    role: 'publish',
    path: streamPath,
    sessionId,
    actorId: 'teacher-1',
    deviceId: 'teacher-dev-1',
    exp: Date.now() + 60_000,
  });

  assert.deepEqual(
    evaluateMediaMtxAuthRequest({ action: 'publish', path: streamPath, query: `token=${pubToken}` }),
    { allowed: true, reason: 'publish_ok' },
  );
  assert.deepEqual(
    evaluateMediaMtxAuthRequest({ action: 'publish', path: streamPath, password: pubToken }),
    { allowed: true, reason: 'publish_ok' },
  );

  assert.deepEqual(
    evaluateMediaMtxAuthRequest({ action: 'publish', path: 'live/mcq-other', query: `token=${pubToken}` }),
    { allowed: false, reason: 'path_mismatch' },
  );

  const dev1Token = signLiveStreamToken({
    role: 'read',
    path: streamPath,
    sessionId,
    actorId: 'student-42',
    deviceId: 'dev-phone',
    exp: Date.now() + 60_000,
  });
  assert.deepEqual(
    evaluateMediaMtxAuthRequest({ action: 'publish', path: streamPath, query: `token=${dev1Token}` }),
    { allowed: false, reason: 'publish_forbidden' },
  );

  assert.deepEqual(
    evaluateMediaMtxAuthRequest({ action: 'read', path: streamPath, query: `token=${dev1Token}` }),
    { allowed: true, reason: 'student_read_ok' },
  );
  assert.equal(getActiveViewerCount(sessionId), 1);

  registerActiveViewer(sessionId, 'student-42', 'dev-laptop');
  assert.equal(isDeviceStillActive(sessionId, 'student-42', 'dev-phone'), false);
  assert.equal(isDeviceStillActive(sessionId, 'student-42', 'dev-laptop'), true);

  assert.deepEqual(
    evaluateMediaMtxAuthRequest({ action: 'read', path: streamPath, query: `token=${dev1Token}` }),
    { allowed: false, reason: 'superseded_by_another_device' },
  );
});

interface MockDispatchResponse {
  status: number;
  body: Record<string, unknown>;
}

function createInMemoryLmsDispatcher(
  queryHandler: McqLiveLmsQueryClient['query'],
  actor: { id: string; loginId: string; name: string; role: string; isSuperAdmin: boolean },
) {
  const router = express.Router();

  registerMcqLiveLmsRoutes({
    router,
    database: { query: queryHandler },
    publicLimiter: (_req, _res, next) => next(),
    writeLimiter: (_req, _res, next) => next(),
    requireMcqAuth: (_req, _res, next) => next(),
    requireMcqTeacher: (_req, res, next) => {
      if (actor.role !== 'teacher' && !actor.isSuperAdmin) {
        res.status(403).json({ error: 'Teacher role required.' });
        return;
      }
      next();
    },
    asyncRoute: (handler) => (req, res, next) => {
      Promise.resolve(handler(req, res)).catch(next);
    },
    userOf: () => actor,
    resolveActorFromCookies: async () => ({
      id: actor.id,
      name: actor.name,
      email: actor.loginId,
      isTeacher: actor.role === 'teacher',
    }),
    broadcastSessionEvent: () => {},
  });

  return function dispatch(
    method: 'GET' | 'POST' | 'PATCH',
    url: string,
    body: Record<string, unknown> = {},
  ): Promise<MockDispatchResponse> {
    return new Promise((resolve, reject) => {
      let statusCode = 200;
      const req = {
        method,
        url,
        originalUrl: `/api${url}`,
        headers: { 'content-type': 'application/json' },
        body,
        query: {},
        params: {},
      } as unknown as express.Request;

      const res = {
        status(code: number) {
          statusCode = code;
          return this;
        },
        json(payload: Record<string, unknown>) {
          resolve({ status: statusCode, body: payload });
          return this;
        },
        send(payload: unknown) {
          resolve({ status: statusCode, body: typeof payload === 'object' && payload ? (payload as Record<string, unknown>) : { raw: payload } });
          return this;
        },
      } as unknown as express.Response;

      router(req, res, (err?: unknown) => {
        if (err instanceof HttpError) {
          resolve({ status: err.status, body: { error: err.message, code: err.code } });
          return;
        }
        if (err) {
          reject(err);
          return;
        }
        resolve({ status: 404, body: { error: 'Not found' } });
      });
    });
  };
}

test('self-hosted live session rejects public_youtube open mode to protect VPS bandwidth', async () => {
  const dispatch = createInMemoryLmsDispatcher(
    async () => ({ rows: [] }),
    { id: 'teacher-1', loginId: 't@eltnoy.in', name: 'Teacher One', role: 'teacher', isSuperAdmin: false },
  );
  const res = await dispatch('POST', '/mcq-studio/live-lms/sessions', {
    title: 'Open Bandwidth Test',
    subject: 'Polity',
    streamMode: 'eltnoy_live',
    accessMode: 'public_youtube',
  });
  assert.equal(res.status, 400);
  assert.equal(res.body.code, 'SELF_HOSTED_MUST_BE_GATED');
});

test('student is blocked from creating teacher LMS batches', async () => {
  const dispatch = createInMemoryLmsDispatcher(
    async () => ({ rows: [] }),
    { id: 'student-1', loginId: 's1@eltnoy.in', name: 'Student One', role: 'student', isSuperAdmin: false },
  );
  const res = await dispatch('POST', '/mcq-studio/live-lms/batches', {
    title: 'Unauthorized Batch',
    subject: 'Maths',
  });
  assert.equal(res.status, 403);
});

test('batch-gated watch-token blocks unenrolled student and issues signed token to approved student', async () => {
  let enrollmentStatus: 'none' | 'pending' | 'approved' = 'none';
  let attendanceUpserted = false;

  const mockQuery: McqLiveLmsQueryClient['query'] = async (sql) => {
    if (sql.includes('FROM mcq_studio_sessions WHERE id = $1')) {
      return {
        rows: [
          {
            id: 'mcq-live-99',
            teacher_id: 'teacher-1',
            batch_id: 'batch-upsc-01',
            stream_mode: 'eltnoy_live',
            access_mode: 'batch_only',
            stream_path: 'live/mcq-live-99',
            status: 'live',
            max_concurrent_viewers: 60,
            allow_chat: true,
            allow_polls: true,
          },
        ],
      };
    }
    if (sql.includes('FROM mcq_studio_lms_enrollments')) {
      if (enrollmentStatus === 'none') return { rows: [] };
      return {
        rows: [
          {
            id: 'enr-1',
            status: enrollmentStatus,
            expires_at: new Date(Date.now() + 86_400_000).toISOString(),
          },
        ],
      };
    }
    if (sql.includes('INSERT INTO mcq_studio_live_attendance')) {
      attendanceUpserted = true;
      return { rows: [] };
    }
    return { rows: [] };
  };

  const dispatch = createInMemoryLmsDispatcher(mockQuery, {
    id: 'student-7',
    loginId: 's7@eltnoy.in',
    name: 'Student Seven',
    role: 'student',
    isSuperAdmin: false,
  });

  const r1 = await dispatch('POST', '/mcq-studio/live-lms/sessions/mcq-live-99/watch-token', {});
  assert.equal(r1.status, 403);

  enrollmentStatus = 'pending';
  const r2 = await dispatch('POST', '/mcq-studio/live-lms/sessions/mcq-live-99/watch-token', {});
  assert.equal(r2.status, 403);

  enrollmentStatus = 'approved';
  const r3 = await dispatch('POST', '/mcq-studio/live-lms/sessions/mcq-live-99/watch-token', {
    deviceSessionId: 'dev-s7-1',
  });
  assert.equal(r3.status, 200);
  const watchToken = String(r3.body.watchToken ?? '');
  const whepUrl = String(r3.body.whepUrl ?? '');
  const hlsUrl = String(r3.body.hlsUrl ?? '');
  assert.ok(watchToken);
  assert.ok(whepUrl.includes('/live-stream/webrtc/live/mcq-live-99/whep?token='));
  assert.ok(hlsUrl.includes('/live-stream/hls/live/mcq-live-99/index.m3u8?token='));
  assert.equal(attendanceUpserted, true);

  const mtxCheck = evaluateMediaMtxAuthRequest({
    action: 'read',
    path: 'live/mcq-live-99',
    query: `token=${watchToken}`,
  });
  assert.deepEqual(mtxCheck, { allowed: true, reason: 'student_read_ok' });
});

test('paid batch enrollment rejects duplicate UTR across payment tables', async () => {
  const mockQuery: McqLiveLmsQueryClient['query'] = async (sql) => {
    if (sql.includes('FROM mcq_studio_lms_batches b')) {
      return {
        rows: [
          {
            id: 'batch-paid-01',
            teacher_id: 'teacher-1',
            price_paise: 49900,
            validity_days: 90,
            max_students: 100,
            enrolled_count: 10,
            auto_approve_free: false,
            status: 'active',
          },
        ],
      };
    }
    if (sql.includes('UNION ALL')) {
      return { rows: [{ '?column?': 1 }] };
    }
    return { rows: [] };
  };

  const dispatch = createInMemoryLmsDispatcher(mockQuery, {
    id: 'student-8',
    loginId: 's8@eltnoy.in',
    name: 'Student Eight',
    role: 'student',
    isSuperAdmin: false,
  });
  const res = await dispatch('POST', '/mcq-studio/live-lms/batches/batch-paid-01/enroll', {
    utrNumber: '436219847512',
  });
  assert.equal(res.status, 409);
  assert.equal(res.body.code, 'DUPLICATE_UTR');
});

test('MediaMTX overlay config and surface.ts route registry are consistent', () => {
  const repoRoot = path.resolve(import.meta.dirname, '..');
  const mtxYml = fs.readFileSync(path.join(repoRoot, 'deploy/mediamtx/mediamtx.yml'), 'utf8');
  assert.ok(mtxYml.includes('api_public:4000/api/internal/mediamtx/auth'));
  assert.ok(mtxYml.includes('maxReaders:'));

  const surfaceTs = fs.readFileSync(path.join(repoRoot, 'server/surface.ts'), 'utf8');
  for (const route of [
    '/api/mcq-studio/live-lms/batches',
    '/api/public/mcq-studio/live-lms/batches',
    '/api/mcq-studio/live-lms/sessions/:id/broadcast-token',
    '/api/mcq-studio/live-lms/sessions/:id/watch-token',
  ]) {
    assert.ok(surfaceTs.includes(route), `Missing route in server/surface.ts: ${route}`);
  }
});
