// Exam Attendance Management routes: marks (validation, isolation, admit cards, centres, duplicates), overview,
// current / history records, candidate lookup and export. No real database. Synthetic data only.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { NextFunction, Request, Response } from 'express';

process.env.DATABASE_URL ??= 'postgresql://127.0.0.1:9/workspace_unit_tests';

const [{ createInstituteWorkspaceRouter, ATTENDANCE_SQL, academicYearRange, MAIN_CENTRE }, { pool }, { AUDIT_INSERT_SQL }] = await Promise.all([
  import('./instituteWorkspace.js'), import('./db.js'), import('./audit.js'),
]);

const INSTITUTE = 'synthetic-institute-a';
const EXAM = '00000000-0000-4000-8000-0000000000e1';
const FOREIGN = '00000000-0000-4000-8000-0000000000f9';
type Handler = (text: string, values: unknown[]) => { rows: Record<string, unknown>[]; rowCount?: number } | undefined;
const mutable = pool as unknown as { query: (text: string, values?: unknown[]) => Promise<unknown>; connect: () => Promise<unknown> };
const original = { query: mutable.query, connect: mutable.connect };
type Route = { path: string; methods: Record<string, boolean>; stack: Array<{ handle: (req: Request, res: Response, next: NextFunction) => unknown }> };
interface Result { status: number; body: Record<string, unknown> | undefined; sent?: string; queries: Array<{ text: string; values: unknown[] }>; audits: Array<{ action: string; metadata: Record<string, unknown> }> }

async function run(method: 'get' | 'post', path: string, o: { query?: Record<string, string>; body?: unknown; handler?: Handler } = {}): Promise<Result> {
  const result: Result = { status: 200, body: undefined, queries: [], audits: [] };
  const answer = (text: string, values: unknown[]) => o.handler?.(text, values) ?? { rows: [], rowCount: 0 };
  mutable.query = async (text: string, values: unknown[] = []) => { result.queries.push({ text, values }); return answer(text, values); };
  mutable.connect = async () => {
    const pending: Result['audits'] = [];
    return {
      query: async (text: string, values: unknown[] = []) => {
        if (text === AUDIT_INSERT_SQL) { pending.push({ action: String(values[1]), metadata: JSON.parse(String(values[10])) }); return { rows: [], rowCount: 1 }; }
        if (text === 'COMMIT') result.audits.push(...pending.splice(0));
        if (/^(BEGIN|COMMIT|ROLLBACK)$/.test(text)) return { rows: [], rowCount: 0 };
        result.queries.push({ text, values });
        return answer(text, values);
      },
      release() {},
    };
  };
  try {
    const layer = (createInstituteWorkspaceRouter().stack as Array<{ route?: Route }>).find((item) => item.route?.path === path && item.route.methods[method]);
    assert.ok(layer, `${method} ${path} exists`);
    await new Promise<void>((resolve, reject) => {
      const res = { status(code: number) { result.status = code; return res; }, json(value: Record<string, unknown>) { result.body = value; resolve(); return res; }, set() { return res; }, setHeader() { return res; }, send(value: string) { result.sent = String(value); resolve(); return res; } } as unknown as Response;
      const req = { params: {}, query: o.query ?? {}, body: o.body ?? {}, user: { id: INSTITUTE, role: 'center', isSuperAdmin: false } } as unknown as Request;
      Promise.resolve(layer!.route!.stack.at(-1)!.handle(req, res, (error?: unknown) => (error ? reject(error) : resolve()))).catch(reject);
    });
    return result;
  } finally {
    mutable.query = original.query;
    mutable.connect = original.connect;
  }
}
const inserts = (r: Result) => r.queries.filter((q) => q.text === ATTENDANCE_SQL.insert);
const mark = { examId: EXAM, rollNumber: 'nur-0018', candidateName: 'Typed Name', centerName: MAIN_CENTRE, sessionName: 'Morning', status: 'present', reason: 'Seen at gate' };
function world(o: { exam?: Record<string, unknown> | null; tickets?: Array<{ roll_number: string; candidate_name: string }>; current?: Record<string, unknown> | null; branches?: string[] } = {}): Handler {
  const exam = o.exam === undefined ? { id: EXAM, exam_code: 'NUR-2027', lifecycle_status: 'approved' } : o.exam;
  const tickets = o.tickets ?? [];
  return (text, values) => {
    if (text === ATTENDANCE_SQL.exam) return { rows: exam && values[0] === EXAM && values[1] === INSTITUTE ? [exam] : [] };
    if (text === ATTENDANCE_SQL.centres) return { rows: (o.branches ?? []).map((name) => ({ name, code: name.slice(0, 3).toUpperCase(), city: 'Synthetic City' })) };
    if (text === ATTENDANCE_SQL.ticketCount) return { rows: [{ n: tickets.length }] };
    if (text === ATTENDANCE_SQL.ticket) return { rows: tickets.filter((t) => t.roll_number === values[2]).map((t) => ({ ...t, center_name: '', release_status: 'released' })) };
    if (text === ATTENDANCE_SQL.current) return { rows: o.current ? [o.current] : [] };
    if (text === ATTENDANCE_SQL.insert) return { rows: [{ id: values[0], roll_number: values[3], candidate_name: values[4], status: values[7] }] };
    return undefined;
  };
}

test('mark: exam required and must be this Institute\'s; strict fields; sessions and statuses from fixed lists; reason required', async () => {
  for (const body of [{ ...mark, examId: undefined }, { ...mark, examId: 'nope' }, { ...mark, sessionName: 'Night' }, { ...mark, status: 'excused' }, { ...mark, rollNumber: 'NUR 18;' }, { ...mark, centerName: '' }, { ...mark, source: 'qr_scan' }, { ...mark, instituteId: 'other' }]) {
    const refused = await run('post', '/center/attendance/mark', { body, handler: world() });
    assert.equal(refused.status, 400, JSON.stringify(body));
    assert.equal(refused.queries.length, 0);
  }
  assert.equal((await run('post', '/center/attendance/mark', { body: { ...mark, reason: 'ok' }, handler: world() })).body?.error, 'A reason is required for manual attendance marking.');
  const foreign = await run('post', '/center/attendance/mark', { body: { ...mark, examId: FOREIGN }, handler: world() });
  assert.deepEqual([foreign.status, foreign.body?.error], [404, 'Examination not found.']);
  assert.deepEqual(foreign.queries[0].values, [FOREIGN, INSTITUTE], 'checked against the session Institute');
  assert.deepEqual(inserts(foreign), []);
  const closed = await run('post', '/center/attendance/mark', { body: mark, handler: world({ exam: { id: EXAM, exam_code: 'NUR-2027', lifecycle_status: 'cancelled' } }) });
  assert.equal(closed.body?.code, 'EXAM_CLOSED');
});

test('mark: centre must be the main centre or an active branch; with admit cards the roll must exist and its name is used', async () => {
  const badCentre = await run('post', '/center/attendance/mark', { body: { ...mark, centerName: 'Somewhere Else' }, handler: world({ branches: ['Centre A'] }) });
  assert.equal(badCentre.body?.code, 'UNKNOWN_CENTRE');
  assert.equal((await run('post', '/center/attendance/mark', { body: { ...mark, centerName: 'Centre A' }, handler: world({ branches: ['Centre A'] }) })).status, 201);
  const tickets = [{ roll_number: 'NUR-0018', candidate_name: 'Synthetic Komal' }];
  const unknown = await run('post', '/center/attendance/mark', { body: { ...mark, rollNumber: 'NUR-9999' }, handler: world({ tickets }) });
  assert.deepEqual([unknown.status, unknown.body?.code], [404, 'UNKNOWN_ROLL']);
  assert.deepEqual(inserts(unknown), []);
  const ok = await run('post', '/center/attendance/mark', { body: mark, handler: world({ tickets }) });
  assert.equal(ok.status, 201);
  const values = inserts(ok)[0].values;
  assert.deepEqual([values[1], values[2], values[3], values[4], values[5], values[6], values[7], values[8]], [INSTITUTE, EXAM, 'NUR-0018', 'Synthetic Komal', MAIN_CENTRE, 'Morning', 'present', 'Seen at gate']);
  assert.ok(ok.queries.findIndex((q) => q.text === ATTENDANCE_SQL.lock) < ok.queries.findIndex((q) => q.text === ATTENDANCE_SQL.current), 'checked under a per-candidate lock');
  assert.deepEqual(ok.audits.map((a) => [a.action, a.metadata]), [['workspace_attendance.marked', { exam_code: 'NUR-2027', status: 'present', reason_text: 'Seen at gate' }]]);
  assert.equal(JSON.stringify(ok.audits).includes('Komal'), false, 'no candidate name in the audit trail');
});

test('mark: a new mark adds a row and replaces the current status, but repeating the identical current status is refused', async () => {
  const same = await run('post', '/center/attendance/mark', { body: mark, handler: world({ current: { id: 'old', status: 'present', center_name: MAIN_CENTRE, session_name: 'Morning' } }) });
  assert.deepEqual([same.status, same.body?.code], [409, 'ALREADY_CURRENT']);
  assert.deepEqual(inserts(same), []);
  const changed = await run('post', '/center/attendance/mark', { body: { ...mark, status: 'late', reason: 'Arrived 20 minutes late' }, handler: world({ current: { id: 'old', status: 'present', center_name: MAIN_CENTRE, session_name: 'Morning' } }) });
  assert.deepEqual([changed.status, changed.body?.replaced], [201, 'present']);
  assert.ok(!changed.queries.some((q) => /^\s*(UPDATE|DELETE)/i.test(q.text)), 'the earlier mark is kept');
});

test('overview and records: scoped to the Institute, filtered by exam and academic year; current versus full history', async () => {
  assert.deepEqual(academicYearRange('2025-26'), ['2025-04-01', '2026-04-01']);
  assert.equal(academicYearRange('2025-27'), null);
  const overview = await run('get', '/center/attendance/overview', { query: { examId: EXAM, academicYear: '2025-26' } });
  assert.equal(overview.status, 200);
  for (const sql of [ATTENDANCE_SQL.totals, ATTENDANCE_SQL.trend, ATTENDANCE_SQL.byCentre, ATTENDANCE_SQL.bySession, ATTENDANCE_SQL.byExam]) {
    assert.deepEqual(overview.queries.find((q) => q.text === sql)!.values, [INSTITUTE, EXAM, '2025-04-01', '2026-04-01']);
  }
  assert.deepEqual((overview.body?.centres as Array<{ name: string }>)[0].name, MAIN_CENTRE);
  for (const query of <Array<Record<string, string>>>[{ academicYear: '2025' }, { examId: 'x' }, { instituteId: 'other' }]) assert.equal((await run('get', '/center/attendance/overview', { query })).status, 400, JSON.stringify(query));
  const history = await run('get', '/center/attendance/records', { query: { view: 'history', search: '50%', status: 'late', session: 'Evening', page: '2', pageSize: '25' } });
  assert.deepEqual(history.queries[0].values, [INSTITUTE, null, null, null, 'history', '%50\\%%', 'late', null, 'Evening', 25, 25]);
  assert.match(ATTENDANCE_SQL.records, /first_value\(a\.id\) OVER \(PARTITION BY a\.exam_id, a\.roll_number ORDER BY a\.created_at DESC, a\.id DESC\)\) AS is_current/);
  assert.match(ATTENDANCE_SQL.records, /\(\$5 = 'history' OR m\.is_current\)/);
  assert.equal((await run('get', '/center/attendance/records', { query: { view: 'everything' } })).status, 400);
  assert.match(ATTENDANCE_SQL.totals, /'present', 'late'/, 'attended = present + late');
});

test('candidate lookup and export: own exam only; export is recorded first and formula-safe', async () => {
  const lookup = await run('get', '/center/attendance/candidate', { query: { examId: EXAM, rollNumber: 'nur-0018' }, handler: world({ tickets: [{ roll_number: 'NUR-0018', candidate_name: 'Synthetic Komal' }] }) });
  assert.deepEqual([lookup.body?.examHasAdmitCards, (lookup.body?.admitCard as { candidate_name: string }).candidate_name], [true, 'Synthetic Komal']);
  assert.equal((await run('get', '/center/attendance/candidate', { query: { examId: FOREIGN, rollNumber: 'NUR-1' }, handler: world() })).status, 404);
  const exported = await run('get', '/center/attendance/export', { query: { examId: EXAM }, handler: (text) => (text === ATTENDANCE_SQL.export ? { rows: [{ roll_number: 'NUR-1', candidate_name: '=1+1', exam_code: 'NUR-2027', center_name: MAIN_CENTRE, session_name: 'Morning', status: 'present', reason: 'x', created_at: '2026-11-20T05:00:00Z' }] } : undefined) });
  assert.match(String(exported.sent), /'=1\+1/);
  assert.deepEqual(exported.audits.map((a) => [a.action, a.metadata.row_count]), [['workspace_attendance.exported', 1]]);
});
