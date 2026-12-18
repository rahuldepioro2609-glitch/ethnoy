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
import {
  createSchoolMobileAppRouter,
  type SchoolAppRole,
  type SchoolMobileQueryClient,
  type SchoolMobileRequest,
  type SchoolMobileSessionPrincipal,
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
        return { rows: [{ id: STUDENT_1, class_or_batch: 'Class 8-A' }] };
      }
      return { rows: [] };
    },
  };
  const teacherA = makePrincipal({ role: 'teacher', accountId: TEACHER_1, instituteId: SCHOOL_A, classOrBatch: 'Class 8-A' });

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
    makePrincipal({ role: 'teacher', accountId: TEACHER_1, classOrBatch: 'Class 8-A' }),
    async (sql) => {
      if (sql.includes('FROM school_homework_submissions s')) {
        return { rows: [{ id: SUB_1, class_or_batch: 'Class 8-A', batch_name: 'Class 8-A', created_by_account_id: TEACHER_1 }] };
      }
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

test('timetable GET enforces tenant isolation, student authorization, class scoping, and date-to-dayOfWeek mapping', async () => {
  let capturedSql = '';
  let capturedParams: unknown[] = [];

  const studentApp = createTestApp(
    makePrincipal({ role: 'student', accountId: STUDENT_1, instituteId: SCHOOL_A, classOrBatch: 'Class 8-A' }),
    async (sql, params) => {
      capturedSql = sql;
      capturedParams = params ?? [];
      return {
        rows: [
          {
            id: 'tt-1',
            class_section_id: null,
            class_label: 'Class 8-A',
            subject_id: null,
            subject_name: 'Mathematics',
            teacher_name: 'Mr. Verma',
            day_of_week: 3,
            start_time: '09:00',
            end_time: '09:45',
            room_label: 'Room 204',
            entry_type: 'class',
            change_notice: '',
          },
        ],
      };
    },
  );

  // Student cannot query another student's timetable
  const forbidden = await invoke(
    studentApp,
    'GET',
    `/api/mobile/v1/school/timetable?studentId=${STUDENT_2}&date=2026-12-16`,
  );
  assert.equal(forbidden.status, 403);

  // Invalid date format rejected with 400
  const badDate = await invoke(studentApp, 'GET', '/api/mobile/v1/school/timetable?date=16-12-2026');
  assert.equal(badDate.status, 400);

  // Valid ISO date (2026-12-16 is Wednesday -> dayOfWeek 3); client-supplied instituteId is ignored
  const valid = await invoke(
    studentApp,
    'GET',
    `/api/mobile/v1/school/timetable?date=2026-12-16&instituteId=${SCHOOL_B}`,
  );
  assert.equal(valid.status, 200);
  assert.equal(valid.json.date, '2026-12-16');
  assert.equal(valid.json.dayOfWeek, 3);
  assert.equal(capturedParams[0], SCHOOL_A);
  assert.equal(capturedParams[1], 3);
  assert.equal(capturedParams[2], 'Class 8-A');
  assert.match(capturedSql, /institute_id = \$1/);
  assert.match(capturedSql, /class_label/);

  // Student cannot create timetable entries
  const blockedCreate = await invoke(studentApp, 'POST', '/api/mobile/v1/school/timetable', {
    subjectName: 'Physics',
    dayOfWeek: 2,
    startTime: '10:00',
    endTime: '10:45',
  });
  assert.equal(blockedCreate.status, 403);
});

test('timetable frontend helpers map dates, skip Sundays, detect next period, validate join URLs, and compute weekly progress', async () => {
  const utils = await import('../school-mobile-app/src/utils/timetableUtils.ts');

  // Dec 15, 2026 is Tuesday (ISO weekday 2)
  const tue = new Date(2026, 11, 15);
  assert.equal(utils.getIsoWeekday(tue), 2);
  assert.equal(utils.toLocalIsoDate(tue), '2026-12-15');

  // Selecting Thu (4) in the same week moves to Dec 17, 2026
  const thu = utils.getDateForWeekdayInWeek(tue, 4);
  assert.equal(utils.toLocalIsoDate(thu), '2026-12-17');

  // Stepping forward from Saturday Dec 19, 2026 skips Sunday to Monday Dec 21, 2026
  const sat = new Date(2026, 11, 19);
  const nextSchoolDay = utils.shiftSchoolDate(sat, 1);
  assert.equal(utils.toLocalIsoDate(nextSchoolDay), '2026-12-21');

  // Next period detection at 08:50 picks 09:00 period ("Starts in 10 min")
  const nowMorning = new Date(2026, 11, 15, 8, 50);
  const next = utils.findNextPeriod(
    [
      {
        id: 'p1',
        classSectionId: null,
        classLabel: 'Class 8-A',
        subjectId: null,
        subjectName: 'Mathematics',
        teacherName: 'Mr. Verma',
        dayOfWeek: 2,
        startTime: '09:00',
        endTime: '09:45',
        roomLabel: 'Room 204',
        entryType: 'class',
        changeNotice: '',
      },
      {
        id: 'b1',
        classSectionId: null,
        classLabel: 'Class 8-A',
        subjectId: null,
        subjectName: 'Short Break',
        teacherName: '',
        dayOfWeek: 2,
        startTime: '09:45',
        endTime: '10:00',
        roomLabel: '',
        entryType: 'break',
        changeNotice: '',
      },
    ],
    nowMorning,
    true,
  );
  assert.equal(next?.entry.id, 'p1');
  assert.equal(next?.statusLabel, 'Starts in 10 min');

  // Reject javascript: or invalid URLs; allow https:// join links
  assert.equal(
    utils.extractValidJoinUrl({
      id: 'l1',
      title: 'Math Live',
      subject: 'Mathematics',
      batchName: 'Class 8-A',
      zoomJoinUrl: 'javascript:alert(1)',
    }),
    null,
  );
  assert.equal(
    utils.extractValidJoinUrl({
      id: 'l2',
      title: 'Math Live',
      subject: 'Mathematics',
      batchName: 'Class 8-A',
      zoomJoinUrl: 'https://zoom.us/j/123456',
    }),
    'https://zoom.us/j/123456',
  );

  // Weekly task completion calculation
  const summary = utils.computeWeeklyTaskSummary(
    [
      { id: 'h1', batchName: 'Class 8-A', subject: 'Math', title: 'Ex 4.2', dueDate: '2026-12-18', createdByName: 'T1', createdAt: null },
      { id: 'h2', batchName: 'Class 8-A', subject: 'Sci', title: 'Lab', dueDate: '2026-12-19', createdByName: 'T2', createdAt: null },
      { id: 'h3', batchName: 'Class 8-A', subject: 'Eng', title: 'Essay', dueDate: '2026-12-20', createdByName: 'T3', createdAt: null },
      { id: 'h4', batchName: 'Class 8-A', subject: 'SST', title: 'Map', dueDate: '2026-12-21', createdByName: 'T4', createdAt: null },
      { id: 'h5', batchName: 'Class 8-A', subject: 'CS', title: 'Flowchart', dueDate: '2026-12-22', createdByName: 'T5', createdAt: null },
    ],
    [
      { id: 's1', homeworkId: 'h1', homeworkTitle: 'Ex 4.2', subject: 'Math', studentAccountId: STUDENT_1, studentName: 'Aarav', classOrBatch: 'Class 8-A', submissionText: 'Done', attachmentUrl: '', status: 'submitted', marksAwarded: null, teacherFeedback: '', submittedAt: null, reviewedAt: null },
      { id: 's2', homeworkId: 'h2', homeworkTitle: 'Lab', subject: 'Sci', studentAccountId: STUDENT_1, studentName: 'Aarav', classOrBatch: 'Class 8-A', submissionText: 'Done', attachmentUrl: '', status: 'reviewed', marksAwarded: 10, teacherFeedback: 'Good', submittedAt: null, reviewedAt: null },
      { id: 's3', homeworkId: 'h3', homeworkTitle: 'Essay', subject: 'Eng', studentAccountId: STUDENT_1, studentName: 'Aarav', classOrBatch: 'Class 8-A', submissionText: 'Done', attachmentUrl: '', status: 'submitted', marksAwarded: null, teacherFeedback: '', submittedAt: null, reviewedAt: null },
      { id: 's4', homeworkId: 'h4', homeworkTitle: 'Map', subject: 'SST', studentAccountId: STUDENT_1, studentName: 'Aarav', classOrBatch: 'Class 8-A', submissionText: 'Done', attachmentUrl: '', status: 'submitted', marksAwarded: null, teacherFeedback: '', submittedAt: null, reviewedAt: null },
    ],
  );
  assert.deepEqual(summary, { total: 5, completed: 4, percent: 80 });
});

// ---------------------------------------------------------------------------
// Teacher workflow & security boundary tests
// ---------------------------------------------------------------------------

function createFullSchoolRouterWithSession(
  principal: SchoolMobileSessionPrincipal,
  queryImpl: (sql: string, params?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>,
) {
  const db: SchoolMobileQueryClient = {
    query: async (sql, params) => {
      if (sql.includes('FROM school_app_sessions')) {
        return {
          rows: [
            {
              id: principal.sessionId,
              account_id: principal.accountId,
              account_source: principal.accountSource,
              institute_id: principal.instituteId,
              role: principal.role,
              expires_at: new Date(Date.now() + 3600_000).toISOString(),
            },
          ],
        };
      }
      if (sql.includes('FROM school_app_accounts') && sql.includes('WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL')) {
        return {
          rows: [
            {
              id: principal.accountId,
              institute_id: principal.instituteId,
              role: principal.role,
              full_name: principal.fullName,
              login_id: principal.loginId,
              class_or_batch: principal.classOrBatch,
              roll_or_emp_code: principal.rollOrEmpCode,
              linked_student_account_id: principal.linkedStudentAccountId,
              status: 'active',
            },
          ],
        };
      }
      return queryImpl(sql, params);
    },
  };
  return createSchoolMobileAppRouter(db);
}

async function invokeWithAuth(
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
      headers: {
        'content-type': 'application/json',
        authorization: 'Bearer test_teacher_token_abcdefghijklmnopqrstuvwxyz123456',
      },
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

test('teacher class assignment boundaries block unauthorized student, attendance, homework, and submission access', async () => {
  const teacherPrincipal = makePrincipal({
    role: 'teacher',
    accountId: TEACHER_1,
    instituteId: SCHOOL_A,
    fullName: 'Ms. Kavita Sharma',
    classOrBatch: 'Class 8-A',
  });

  const router = createFullSchoolRouterWithSession(teacherPrincipal, async (sql, params) => {
    if (sql.includes('FROM school_class_sections')) {
      return { rows: [{ id: 'cls-8a', grade_name: 'Class 8', section_name: 'A' }] };
    }
    if (sql.includes('FROM school_app_accounts') && sql.includes('id = ANY($2::uuid[])')) {
      const ids = (params?.[1] as string[]) ?? [];
      const rows: Record<string, unknown>[] = [];
      if (ids.includes(STUDENT_1)) rows.push({ id: STUDENT_1, class_or_batch: 'Class 8-A' });
      if (ids.includes(STUDENT_2)) rows.push({ id: STUDENT_2, class_or_batch: 'Class 9-B' });
      return { rows };
    }
    if (sql.includes('FROM school_homework_submissions s')) {
      return {
        rows: [{
          id: SUB_1,
          class_or_batch: 'Class 9-B',
          batch_name: 'Class 9-B',
          created_by_account_id: ADMIN_1,
        }],
      };
    }
    if (sql.includes('INSERT INTO school_app_attendance')) {
      return { rows: [] };
    }
    if (sql.includes('INSERT INTO school_audit_events')) {
      return { rows: [] };
    }
    return { rows: [] };
  });

  // 1. Attendance GET for unassigned class 9-B returns 403
  const attBlocked = await invokeWithAuth(
    router,
    'GET',
    '/api/mobile/v1/school/attendance?date=2026-12-16&classLabel=Class%209-B',
  );
  assert.equal(attBlocked.status, 403);

  // 2. Attendance mark for unassigned student (Class 9-B) returns 403
  const markBlocked = await invokeWithAuth(router, 'POST', '/api/mobile/v1/school/attendance/mark', {
    attendanceDate: '2026-12-16',
    batchName: 'Class 8-A',
    entries: [{ studentAccountId: STUDENT_2, status: 'present' }],
  });
  assert.equal(markBlocked.status, 403);

  // 3. Attendance mark with invalid calendar date returns 400
  const badDate = await invokeWithAuth(router, 'POST', '/api/mobile/v1/school/attendance/mark', {
    attendanceDate: '2026-02-31',
    batchName: 'Class 8-A',
    entries: [{ studentAccountId: STUDENT_1, status: 'present' }],
  });
  assert.equal(badDate.status, 400);

  // 4. Attendance mark for assigned student (Class 8-A) succeeds
  const markOk = await invokeWithAuth(router, 'POST', '/api/mobile/v1/school/attendance/mark', {
    attendanceDate: '2026-12-16',
    batchName: 'Class 8-A',
    entries: [{ studentAccountId: STUDENT_1, status: 'late', remarks: 'Bus delayed' }],
  });
  assert.equal(markOk.status, 200);
  assert.equal(markOk.json.saved, true);
  assert.equal(markOk.json.count, 1);

  // 5. Homework create for unassigned class returns 403
  const hwBlocked = await invokeWithAuth(router, 'POST', '/api/mobile/v1/school/homework', {
    batchName: 'Class 9-B',
    subject: 'Mathematics',
    title: 'Quadratic Equations',
    status: 'draft',
  });
  assert.equal(hwBlocked.status, 403);

  // 6. Homework review for unassigned class submission returns 403
  const reviewBlocked = await invokeWithAuth(
    router,
    'PATCH',
    `/api/mobile/v1/school/homework/submissions/${SUB_1}/review`,
    { status: 'reviewed', marksAwarded: 8, teacherFeedback: 'Checked' },
  );
  assert.equal(reviewBlocked.status, 403);
});

test('teacher directory minimizes student PII and hides parents/admins and unassigned classes', async () => {
  const teacherPrincipal = makePrincipal({
    role: 'teacher',
    accountId: TEACHER_1,
    instituteId: SCHOOL_A,
    classOrBatch: 'Class 8-A',
  });
  const router = createFullSchoolRouterWithSession(teacherPrincipal, async (sql) => {
    if (sql.includes("role = 'student' AND status = 'active'")) {
      return {
        rows: [
          {
            id: STUDENT_1,
            institute_id: SCHOOL_A,
            role: 'student',
            full_name: 'Aarav Sharma',
            class_or_batch: 'Class 8-A',
            roll_or_emp_code: '08',
            status: 'active',
            mobile: '9876543210',
            email: 'aarav@private.example',
            login_id: 'aarav08',
          },
          {
            id: STUDENT_2,
            institute_id: SCHOOL_A,
            role: 'student',
            full_name: 'Riya Verma',
            class_or_batch: 'Class 9-B',
            roll_or_emp_code: '12',
            status: 'active',
          },
        ],
      };
    }
    return { rows: [] };
  });

  const res = await invokeWithAuth(router, 'GET', '/api/mobile/v1/school/directory');
  assert.equal(res.status, 200);
  const accounts = res.json.accounts as Array<Record<string, unknown>>;
  assert.equal(accounts.length, 1);
  assert.equal(accounts[0].id, STUDENT_1);
  assert.equal(accounts[0].mobile, '');
  assert.equal(accounts[0].email, '');
  assert.equal(accounts[0].loginId, '');
});

test('teacher assessment creation defaults to private draft, enforces class scope, and requires explicit publish', async () => {
  let hubState: Record<string, unknown> = { tests: [] };
  const teacherPrincipal = makePrincipal({
    role: 'teacher',
    accountId: TEACHER_1,
    instituteId: SCHOOL_A,
    fullName: 'Ms. Kavita Sharma',
    classOrBatch: 'Class 8-A',
  });
  const router = createFullSchoolRouterWithSession(teacherPrincipal, async (sql, params) => {
    if (sql.includes('SELECT state_json FROM institute_lms_hub')) {
      return { rows: [{ state_json: hubState }] };
    }
    if (sql.includes('INSERT INTO institute_lms_hub')) {
      hubState = JSON.parse(String(params?.[1] ?? '{}')) as Record<string, unknown>;
      return { rows: [] };
    }
    return { rows: [] };
  });

  // Unassigned class blocked with 403
  const blocked = await invokeWithAuth(router, 'POST', '/api/mobile/v1/school/lms/tests', {
    title: 'Unit 4 Quiz',
    subject: 'Mathematics',
    classBatch: 'Class 9-B',
    totalMarks: 20,
    passingMarks: 8,
  });
  assert.equal(blocked.status, 403);

  // Create assessment for assigned class -> defaults to draft (private)
  const created = await invokeWithAuth(router, 'POST', '/api/mobile/v1/school/lms/tests', {
    title: 'Unit 4 Algebra Quiz',
    subject: 'Mathematics',
    classBatch: 'Class 8-A',
    totalMarks: 20,
    passingMarks: 8,
  });
  assert.equal(created.status, 201);
  const createdTest = created.json.test as Record<string, unknown>;
  assert.equal(createdTest.status, 'draft');
  assert.equal(createdTest.publishedAt, null);

  // Explicitly publish assessment
  const published = await invokeWithAuth(
    router,
    'PATCH',
    `/api/mobile/v1/school/lms/tests/${String(createdTest.id)}/status`,
    { status: 'published' },
  );
  assert.equal(published.status, 200);
  const pubTest = published.json.test as Record<string, unknown>;
  assert.equal(pubTest.status, 'published');
  assert.ok(pubTest.publishedAt);
});

test('Phase 10 security: LMS strips correctOption for students, fees blocks teachers, org switch requires password, test retakes & invalid dates rejected', async () => {
  const sampleHub = {
    tests: [
      {
        id: 'test-p10',
        title: 'Algebra Midterm',
        subject: 'Math',
        classBatch: 'Class 8-A',
        status: 'published',
        totalMarks: 4,
        passingMarks: 2,
        negativeMarking: 0.5,
        questions: [
          { id: 'q1', prompt: '2+2?', optionA: '3', optionB: '4', optionC: '5', optionD: '6', correctOption: 'B', marks: 2 },
        ],
      },
    ],
  };

  // 1. Student LMS response must NOT leak correctOption
  const studentRouter = createFullSchoolRouterWithSession(
    makePrincipal({ role: 'student', accountId: STUDENT_1, instituteId: SCHOOL_A, classOrBatch: 'Class 8-A' }),
    async (sql) => {
      if (sql.includes('FROM institute_lms_hub')) return { rows: [{ state_json: sampleHub }] };
      if (sql.includes('FROM school_test_attempts')) return { rows: [{ id: 'existing-attempt' }] };
      return { rows: [] };
    },
  );
  const studentLms = await invokeWithAuth(studentRouter, 'GET', '/api/mobile/v1/school/lms');
  assert.equal(studentLms.status, 200);
  const studentTests = studentLms.json.tests as Array<{ questions: Array<Record<string, unknown>> }>;
  assert.equal('correctOption' in studentTests[0].questions[0], false);

  // 2. Duplicate online test retake returns 409
  const retakeRes = await invokeWithAuth(studentRouter, 'POST', '/api/mobile/v1/school/tests/test-p10/attempts', {
    answers: { q1: 'B' },
  });
  assert.equal(retakeRes.status, 409);

  // 3. Cross-class student attempting Class 8-A test returns 403
  const otherClassStudent = createFullSchoolRouterWithSession(
    makePrincipal({ role: 'student', accountId: STUDENT_2, instituteId: SCHOOL_A, classOrBatch: 'Class 9-B' }),
    async (sql) => {
      if (sql.includes('FROM institute_lms_hub')) return { rows: [{ state_json: sampleHub }] };
      return { rows: [] };
    },
  );
  const crossClassRes = await invokeWithAuth(otherClassStudent, 'POST', '/api/mobile/v1/school/tests/test-p10/attempts', {
    answers: { q1: 'B' },
  });
  assert.equal(crossClassRes.status, 403);

  // 4. Teacher is blocked from GET /fees (403) but still receives correctOption on GET /lms
  const teacherRouter = createFullSchoolRouterWithSession(
    makePrincipal({ role: 'teacher', accountId: TEACHER_1, instituteId: SCHOOL_A, classOrBatch: 'Class 8-A' }),
    async (sql) => {
      if (sql.includes('FROM institute_lms_hub')) return { rows: [{ state_json: sampleHub }] };
      return { rows: [] };
    },
  );
  const teacherFees = await invokeWithAuth(teacherRouter, 'GET', '/api/mobile/v1/school/fees');
  assert.equal(teacherFees.status, 403);
  const teacherLms = await invokeWithAuth(teacherRouter, 'GET', '/api/mobile/v1/school/lms');
  assert.equal(teacherLms.status, 200);
  const teacherTests = teacherLms.json.tests as Array<{ questions: Array<Record<string, unknown>> }>;
  assert.equal(teacherTests[0].questions[0].correctOption, 'B');

  // 5. Organization switch to another account without password returns 401
  const switchApp = createTestApp(
    makePrincipal({ role: 'student', accountId: STUDENT_1, instituteId: SCHOOL_A }),
    async (sql) => {
      if (sql.includes('SELECT login_id, mobile, email FROM school_app_accounts')) {
        return { rows: [{ login_id: 'shared-id', mobile: '', email: '' }] };
      }
      if (sql.includes('FROM school_app_accounts a')) {
        return {
          rows: [
            {
              id: ADMIN_1,
              institute_id: SCHOOL_B,
              role: 'school_admin',
              full_name: 'School B Admin',
              login_id: 'shared-id',
              password_hash: '$2a$10$invalidhashplaceholder0000000000000000000000000000000',
              institute_code: 'SCHB',
              institute_name: 'School B',
              tagline: '',
            },
          ],
        };
      }
      return { rows: [] };
    },
  );
  const switchNoPw = await invoke(switchApp, 'POST', '/api/mobile/v1/school/organizations/switch', {
    instituteId: SCHOOL_B,
  });
  assert.equal(switchNoPw.status, 401);

  // 6. Academic year creation rejects invalid calendar date (2026-02-31) with 400
  const adminApp = createTestApp(
    makePrincipal({ role: 'school_admin', accountId: ADMIN_1, instituteId: SCHOOL_A }),
    async () => ({ rows: [] }),
  );
  const badAy = await invoke(adminApp, 'POST', '/api/mobile/v1/school/academic-years', {
    label: '2026-27',
    startDate: '2026-02-31',
    endDate: '2027-03-31',
  });
  assert.equal(badAy.status, 400);
});
