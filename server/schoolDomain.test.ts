import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';
import express from 'express';
import {
  registerSchoolDomainV2Routes,
  resolveAuthorizedStudentId,
} from './schoolDomainV2.js';
import type {
  SchoolAppRole,
  SchoolMobileQueryClient,
  SchoolMobileRequest,
  SchoolMobileSessionPrincipal,
} from './schoolMobileApp.js';

const SCHOOL_A = '11111111-1111-4111-8111-111111111111';
const SCHOOL_B = '22222222-2222-4222-8222-222222222222';
const STUDENT_1 = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const STUDENT_2 = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const PARENT_1 = 'cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const TEACHER_1 = 'dddddddd-dddd-4ddd-8ddd-dddddddddddd';
const ADMIN_1 = 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
const HW_1 = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
const SUB_1 = '99999999-9999-4999-8999-999999999999';
const LINK_1 = '88888888-8888-4888-8888-888888888888';

function makePrincipal(overrides: Partial<SchoolMobileSessionPrincipal>): SchoolMobileSessionPrincipal {
  return {
    sessionId: '77777777-7777-4777-8777-777777777777',
    accountId: STUDENT_1,
    accountSource: 'school_app',
    instituteId: SCHOOL_A,
    role: 'student',
    fullName: 'Test User',
    loginId: 'test-user',
    classOrBatch: 'Class 8-A',
    rollOrEmpCode: '08',
    linkedStudentAccountId: null,
    ...overrides,
  };
}

function createTestApp(
  principal: SchoolMobileSessionPrincipal,
  queryImpl: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>,
) {
  const router = express.Router();
  const fakeDb: SchoolMobileQueryClient = {
    query: queryImpl,
  };

  const requireAuth: express.RequestHandler = (req, _res, next) => {
    (req as SchoolMobileRequest).schoolMobile = principal;
    next();
  };
  const requireRoles = (...allowed: SchoolAppRole[]): express.RequestHandler => (req, res, next) => {
    const p = (req as SchoolMobileRequest).schoolMobile;
    if (!p || !allowed.includes(p.role)) {
      res.status(403).json({ error: 'Forbidden for this role.' });
      return;
    }
    next();
  };

  registerSchoolDomainV2Routes(router, fakeDb, requireAuth, requireRoles);
  return router;
}

async function invoke(
  router: express.Router,
  method: 'GET' | 'POST' | 'PATCH',
  path: string,
  body?: unknown,
): Promise<{ status: number; json: Record<string, unknown> }> {
  const cleanPath = path.startsWith('/api') ? path.slice(4) : path;
  const [urlPath, queryString] = cleanPath.split('?');
  const query: Record<string, string> = {};
  if (queryString) {
    for (const [k, v] of new URLSearchParams(queryString).entries()) {
      query[k] = v;
    }
  }

  return new Promise((resolveReq, rejectReq) => {
    let statusCode = 200;
    const req = Object.assign(new EventEmitter(), {
      method,
      url: cleanPath,
      originalUrl: path,
      path: urlPath,
      query,
      body: body ?? {},
      headers: { 'content-type': 'application/json' },
      params: {},
    }) as unknown as express.Request;

    const res = Object.assign(new EventEmitter(), {
      status(code: number) {
        statusCode = code;
        return res;
      },
      json(payload: unknown) {
        resolveReq({
          status: statusCode,
          json: (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>,
        });
        return res;
      },
      send(payload: unknown) {
        resolveReq({
          status: statusCode,
          json: (payload && typeof payload === 'object' ? payload : {}) as Record<string, unknown>,
        });
        return res;
      },
      setHeader() {
        return res;
      },
    }) as unknown as express.Response;

    (router as unknown as (req: express.Request, res: express.Response, next: (err?: unknown) => void) => void)(
      req,
      res,
      (err?: unknown) => {
        if (err) rejectReq(err);
        else resolveReq({ status: 404, json: { error: 'Not found' } });
      },
    );
  });
}

test('resolveAuthorizedStudentId enforces student self-access and rejects other students with 403', async () => {
  const db: SchoolMobileQueryClient = {
    query: async () => ({ rows: [] }),
  };
  const student = makePrincipal({ role: 'student', accountId: STUDENT_1 });

  const own = await resolveAuthorizedStudentId(db, student, STUDENT_1);
  assert.deepEqual(own, { ok: true, studentId: STUDENT_1 });

  const other = await resolveAuthorizedStudentId(db, student, STUDENT_2);
  assert.equal(other.ok, false);
  if (!other.ok) assert.equal(other.status, 403);
});

test('resolveAuthorizedStudentId restricts parents strictly to explicitly approved children', async () => {
  const db: SchoolMobileQueryClient = {
    query: async (sql) => {
      if (sql.includes('FROM school_parent_links')) {
        return {
          rows: [
            {
              student_account_id: STUDENT_1,
              relationship: 'Mother',
              full_name: 'Aarav Sharma',
              class_or_batch: 'Class 8-A',
              roll_or_emp_code: '08',
            },
          ],
        };
      }
      return { rows: [] };
    },
  };
  const parent = makePrincipal({ role: 'parent', accountId: PARENT_1 });

  const approved = await resolveAuthorizedStudentId(db, parent, STUDENT_1);
  assert.deepEqual(approved, { ok: true, studentId: STUDENT_1 });

  const unlinked = await resolveAuthorizedStudentId(db, parent, STUDENT_2);
  assert.equal(unlinked.ok, false);
  if (!unlinked.ok) assert.equal(unlinked.status, 403);
});

test('resolveAuthorizedStudentId enforces tenant boundary for staff lookups', async () => {
  const db: SchoolMobileQueryClient = {
    query: async (_sql, params) => {
      const [sid, instId] = params ?? [];
      if (sid === STUDENT_1 && instId === SCHOOL_A) {
        return { rows: [{ id: STUDENT_1 }] };
      }
      return { rows: [] };
    },
  };
  const teacherA = makePrincipal({ role: 'teacher', accountId: TEACHER_1, instituteId: SCHOOL_A });

  const sameSchool = await resolveAuthorizedStudentId(db, teacherA, STUDENT_1);
  assert.deepEqual(sameSchool, { ok: true, studentId: STUDENT_1 });

  const otherSchoolStudent = await resolveAuthorizedStudentId(db, teacherA, STUDENT_2);
  assert.equal(otherSchoolStudent.ok, false);
  if (!otherSchoolStudent.ok) assert.equal(otherSchoolStudent.status, 404);
});

test('organization switch rejects unauthorized school with 403', async () => {
  const app = createTestApp(
    makePrincipal({ role: 'student', accountId: STUDENT_1, instituteId: SCHOOL_A }),
    async (sql) => {
      if (sql.includes('SELECT login_id, mobile, email FROM school_app_accounts')) {
        return { rows: [{ login_id: 'aarav08', mobile: '9999999999', email: 'aarav@example.com' }] };
      }
      return { rows: [] };
    },
  );

  const res = await invoke(app, 'POST', '/api/mobile/v1/school/organizations/switch', {
    instituteId: SCHOOL_B,
  });
  assert.equal(res.status, 403);
});

test('parent-child link request by parent defaults to pending and parent cannot self-approve', async () => {
  let insertedStatus = '';
  const parentApp = createTestApp(
    makePrincipal({ role: 'parent', accountId: PARENT_1, instituteId: SCHOOL_A }),
    async (sql, params) => {
      if (sql.includes("role = 'parent'")) return { rows: [{ id: PARENT_1 }] };
      if (sql.includes("role = 'student'")) return { rows: [{ id: STUDENT_1 }] };
      if (sql.includes('INSERT INTO school_parent_links')) {
        insertedStatus = String(params?.[5] ?? '');
        return { rows: [{ id: LINK_1, status: insertedStatus }] };
      }
      return { rows: [] };
    },
  );

  const reqRes = await invoke(parentApp, 'POST', '/api/mobile/v1/school/parent-links', {
    studentAccountId: STUDENT_1,
    relationship: 'Mother',
  });
  assert.equal(reqRes.status, 201);
  assert.equal(insertedStatus, 'pending');

  const patchByParent = await invoke(parentApp, 'PATCH', `/api/mobile/v1/school/parent-links/${LINK_1}`, {
    status: 'approved',
  });
  assert.equal(patchByParent.status, 403);

  const adminApp = createTestApp(
    makePrincipal({ role: 'school_admin', accountId: ADMIN_1, instituteId: SCHOOL_A }),
    async (sql) => {
      if (sql.includes('UPDATE school_parent_links')) {
        return { rows: [{ id: LINK_1, status: 'approved' }] };
      }
      return { rows: [] };
    },
  );
  const patchByAdmin = await invoke(adminApp, 'PATCH', `/api/mobile/v1/school/parent-links/${LINK_1}`, {
    status: 'approved',
  });
  assert.equal(patchByAdmin.status, 200);
});

test('homework submission is student-only and review is teacher/admin-only', async () => {
  const parentApp = createTestApp(
    makePrincipal({ role: 'parent', accountId: PARENT_1 }),
    async () => ({ rows: [] }),
  );
  const blockedSubmit = await invoke(parentApp, 'POST', `/api/mobile/v1/school/homework/${HW_1}/submissions`, {
    submissionText: 'Attempt by parent',
  });
  assert.equal(blockedSubmit.status, 403);

  const studentApp = createTestApp(
    makePrincipal({ role: 'student', accountId: STUDENT_1 }),
    async (sql) => {
      if (sql.includes('FROM school_app_homework')) return { rows: [{ id: HW_1 }] };
      if (sql.includes('INSERT INTO school_homework_submissions')) {
        return { rows: [{ id: SUB_1, status: 'submitted' }] };
      }
      return { rows: [] };
    },
  );
  const okSubmit = await invoke(studentApp, 'POST', `/api/mobile/v1/school/homework/${HW_1}/submissions`, {
    submissionText: 'Completed exercise 4.2 Q1-Q5',
  });
  assert.equal(okSubmit.status, 201);

  const blockedReview = await invoke(
    studentApp,
    'PATCH',
    `/api/mobile/v1/school/homework/submissions/${SUB_1}/review`,
    { status: 'reviewed', marksAwarded: 10 },
  );
  assert.equal(blockedReview.status, 403);

  const teacherApp = createTestApp(
    makePrincipal({ role: 'teacher', accountId: TEACHER_1 }),
    async (sql) => {
      if (sql.includes('UPDATE school_homework_submissions')) {
        return { rows: [{ id: SUB_1, status: 'reviewed', marks_awarded: 9 }] };
      }
      return { rows: [] };
    },
  );
  const okReview = await invoke(
    teacherApp,
    'PATCH',
    `/api/mobile/v1/school/homework/submissions/${SUB_1}/review`,
    { status: 'reviewed', marksAwarded: 9, teacherFeedback: 'Great work!' },
  );
  assert.equal(okReview.status, 200);
});

test('online test attempt computes authoritative server-side score with negative marking and rejects extra client fields', async () => {
  const studentApp = createTestApp(
    makePrincipal({ role: 'student', accountId: STUDENT_1, instituteId: SCHOOL_A }),
    async (sql, params) => {
      if (sql.includes('FROM institute_lms_hub')) {
        return {
          rows: [
            {
              state_json: {
                tests: [
                  {
                    id: 'test-sci-1',
                    title: 'Science Chapter 5',
                    subject: 'Science',
                    status: 'published',
                    totalMarks: 6,
                    passingMarks: 3,
                    negativeMarking: 0.5,
                    questions: [
                      { id: 'q1', marks: 2, correctOption: 'A' },
                      { id: 'q2', marks: 2, correctOption: 'B' },
                      { id: 'q3', marks: 2, correctOption: 'C' },
                    ],
                  },
                ],
              },
            },
          ],
        };
      }
      if (sql.includes('INSERT INTO school_test_attempts')) {
        return {
          rows: [
            {
              id: 'attempt-1',
              score: params?.[7],
              max_score: params?.[8],
              percentage: params?.[9],
              passed: params?.[10],
              submitted_at: new Date().toISOString(),
            },
          ],
        };
      }
      return { rows: [] };
    },
  );

  // Reject client attempting to inject forged score
  const forged = await invoke(studentApp, 'POST', '/api/mobile/v1/school/tests/test-sci-1/attempts', {
    answers: { q1: 'A' },
    score: 100,
  });
  assert.equal(forged.status, 400);

  // 2 correct (4 pts), 1 wrong (-0.5 pts) => 3.5 / 6 = 58.33%, passed >= 3
  const valid = await invoke(studentApp, 'POST', '/api/mobile/v1/school/tests/test-sci-1/attempts', {
    answers: { q1: 'A', q2: 'B', q3: 'A' },
  });
  assert.equal(valid.status, 201);
  const attempt = valid.json.attempt as Record<string, unknown>;
  assert.equal(attempt.score, 3.5);
  assert.equal(attempt.maxScore, 6);
  assert.equal(attempt.correctCount, 2);
  assert.equal(attempt.wrongCount, 1);
  assert.equal(attempt.unansweredCount, 0);
  assert.equal(attempt.passed, true);
});

test('schoolDomainV2Migration.sql and databaseGrantsMigration.sql define and protect all 11 normalized V2 tables', () => {
  const migrationSql = readFileSync(resolve(process.cwd(), 'server/schoolDomainV2Migration.sql'), 'utf8');
  const grantsSql = readFileSync(resolve(process.cwd(), 'server/databaseGrantsMigration.sql'), 'utf8');

  const expectedTables = [
    'school_academic_years',
    'school_class_sections',
    'school_subjects',
    'school_enrollments',
    'school_parent_links',
    'school_timetable_entries',
    'school_lessons',
    'school_lesson_progress',
    'school_homework_submissions',
    'school_test_attempts',
    'school_audit_events',
  ];

  for (const table of expectedTables) {
    assert.match(migrationSql, new RegExp(`CREATE TABLE IF NOT EXISTS ${table}\\b`), `Missing CREATE TABLE for ${table}`);
    assert.match(grantsSql, new RegExp(`'${table}'`), `Missing least-privilege grant entry for ${table}`);
  }
});
