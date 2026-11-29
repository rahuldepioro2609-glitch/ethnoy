// Results & Records routes: Institute record lists, records, import, merit order, submission; ELTNOY review.
// No real database: the shared pool is replaced with a scripted fake. Synthetic data only.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { NextFunction, Request, Response } from 'express';

process.env.DATABASE_URL ??= 'postgresql://127.0.0.1:9/workspace_unit_tests';

const [{ createInstituteWorkspaceRouter, RECORD_SQL, recordSearchSchema, recordSearchValues }, { createInstituteWorkspaceAdminRouter, RECORD_REVIEW_SQL }, { pool }, { AUDIT_INSERT_SQL }] = await Promise.all([
  import('./instituteWorkspace.js'), import('./instituteWorkspaceAdmin.js'), import('./db.js'), import('./audit.js'),
]);

const INSTITUTE = 'synthetic-institute-a';
const LIST = '00000000-0000-4000-8000-00000000c001';
const REC1 = '00000000-0000-4000-8000-00000000d001';
const REC2 = '00000000-0000-4000-8000-00000000d002';
const MERIT = '00000000-0000-4000-8000-00000000e001';
type Handler = (text: string, values: unknown[]) => { rows: Record<string, unknown>[]; rowCount?: number } | undefined;
const mutable = pool as unknown as { query: (text: string, values?: unknown[]) => Promise<unknown>; connect: () => Promise<unknown> };
const original = { query: mutable.query, connect: mutable.connect };
type Route = { path: string; methods: Record<string, boolean>; stack: Array<{ name: string; handle: (req: Request, res: Response, next: NextFunction) => unknown }> };
interface Result { status: number; body: Record<string, unknown> | undefined; sent?: string; queries: Array<{ text: string; values: unknown[] }>; audits: Array<{ action: string; outcome: string; metadata: Record<string, unknown> }>; transactions: number }

async function run(admin: boolean, method: 'get' | 'post' | 'patch', path: string, o: { query?: Record<string, string>; params?: Record<string, string>; body?: unknown; contentType?: string; handler?: Handler } = {}): Promise<Result> {
  const result: Result = { status: 200, body: undefined, queries: [], audits: [], transactions: 0 };
  const answer = (text: string, values: unknown[]) => {
    if (text === AUDIT_INSERT_SQL) { result.audits.push({ action: String(values[1]), outcome: String(values[2]), metadata: JSON.parse(String(values[10])) }); return { rows: [], rowCount: 1 }; }
    return o.handler?.(text, values) ?? { rows: [], rowCount: 0 };
  };
  mutable.query = async (text: string, values: unknown[] = []) => { if (text !== AUDIT_INSERT_SQL) result.queries.push({ text, values }); return answer(text, values); };
  mutable.connect = async () => {
    result.transactions += 1;
    const pending: Result['audits'] = [];
    return {
      query: async (text: string, values: unknown[] = []) => {
        if (text === AUDIT_INSERT_SQL) { pending.push({ action: String(values[1]), outcome: String(values[2]), metadata: JSON.parse(String(values[10])) }); return { rows: [], rowCount: 1 }; }
        if (text === 'COMMIT') result.audits.push(...pending.splice(0));
        if (text === 'ROLLBACK') pending.length = 0;
        if (/^(BEGIN|COMMIT|ROLLBACK)$/.test(text)) return { rows: [], rowCount: 0 };
        result.queries.push({ text, values });
        return o.handler?.(text, values) ?? { rows: [], rowCount: 0 };
      },
      release() {},
    };
  };
  try {
    const router = admin ? createInstituteWorkspaceAdminRouter() : createInstituteWorkspaceRouter();
    const layer = (router.stack as Array<{ route?: Route }>).find((item) => item.route?.path === path && item.route.methods[method]);
    assert.ok(layer, `${method} ${path} exists`);
    await new Promise<void>((resolve, reject) => {
      const res = {
        status(code: number) { result.status = code; return res; }, json(value: Record<string, unknown>) { result.body = value; resolve(); return res; },
        type() { return res; }, setHeader() { return res; }, set() { return res; }, send(value: string) { result.sent = String(value); resolve(); return res; },
      } as unknown as Response;
      const req = {
        params: o.params ?? {}, query: o.query ?? {}, body: o.body ?? {}, is: (type: string) => (o.contentType === type ? type : false),
        user: admin ? { id: 'synthetic-super-admin', role: 'official', isSuperAdmin: true } : { id: INSTITUTE, role: 'center', isSuperAdmin: false },
      } as unknown as Request;
      Promise.resolve(layer!.route!.stack.at(-1)!.handle(req, res, (error?: unknown) => (error ? reject(error) : resolve()))).catch(reject);
    });
    return result;
  } finally {
    mutable.query = original.query;
    mutable.connect = original.connect;
  }
}
const inst = (method: 'get' | 'post' | 'patch', path: string, o: Parameters<typeof run>[3] = {}) => run(false, method, path, o);
const writes = (r: Result) => r.queries.filter((q) => /^\s*(INSERT|UPDATE|DELETE)/i.test(q.text));

const listRow = (o: Record<string, unknown> = {}) => ({ id: LIST, list_code: 'RL-00000000', record_type: 'scholarship_result', title: 'Synthetic scholarship 2026', status: 'draft', version: 5, ...o });
function listHandler(o: { list?: Record<string, unknown> | null; identities?: Array<Record<string, string>>; source?: Array<Record<string, unknown>>; merit?: Record<string, unknown> | null; removed?: string[] } = {}): Handler {
  const list = o.list === undefined ? listRow() : o.list;
  return (text, values) => {
    if (text === RECORD_SQL.lock || text === RECORD_SQL.list) return { rows: list ? [list] : [] };
    if (text === RECORD_SQL.identities) return { rows: o.identities ?? [] };
    if (text === RECORD_SQL.insertRecord) return { rows: [{ id: values[0] }], rowCount: 1 };
    if (text === RECORD_SQL.bump || text === RECORD_SQL.submit || text === RECORD_SQL.withdraw || text === RECORD_SQL.updateList) return { rows: list ? [{ ...list, version: Number(list.version) + 1, status: text === RECORD_SQL.submit ? 'submitted' : text === RECORD_SQL.withdraw ? 'draft' : list.status }] : [] };
    if (text === RECORD_SQL.updateRecord) return { rows: values[3] === 2 ? [{ id: values[0], version: 3 }] : [] };
    if (text === RECORD_SQL.removeRecords) return { rows: (values[2] as string[]).filter((id) => (o.removed ?? [REC1, REC2]).includes(id)).map((id) => ({ id })) };
    if (text === RECORD_SQL.meritSource) return { rows: o.source ?? [] };
    if (text === RECORD_SQL.nextMerit) return { rows: [{ next: 2 }] };
    if (text === RECORD_SQL.insertMerit) return { rows: [{ id: values[0], version: values[3], ranked_count: values[9], tie_groups: values[10] }] };
    if (text === RECORD_SQL.merit) return { rows: o.merit ? [o.merit] : [] };
    if (text === RECORD_SQL.insertList) return { rows: [{ id: values[0], record_type: values[2], status: 'draft', version: 1 }] };
    if (/FROM institute_exams/.test(text)) return { rows: [{ id: values[0] }] };
    return undefined;
  };
}

test('record search: scoped to the Institute, record code search, outcome groups, strict query', () => {
  const values = recordSearchValues(INSTITUTE, recordSearchSchema.parse({ search: 'REC-00ABCD12', outcome: 'positive', recordType: 'scholarship_result', listStatus: 'published' }));
  assert.deepEqual([values[0], values[1], values[2], values[3], values[9]], [INSTITUTE, null, '00abcd12%', 'scholarship_result', 'published']);
  assert.ok((values[8] as string[]).includes('selected') && (values[8] as string[]).includes('pass'));
  assert.equal(recordSearchValues(INSTITUTE, recordSearchSchema.parse({ search: '50%_x' }))[1], '%50\\%\\_x%');
  assert.throws(() => recordSearchSchema.parse({ sort: 'name' }));
  assert.match(RECORD_SQL.page, /r\.institute_id = \$1 AND r\.removed_at IS NULL/);
  assert.match(RECORD_SQL.page, /JOIN institute_record_lists l ON l\.id = r\.list_id AND l\.institute_id = r\.institute_id/);
});

test('record list: create per type with a normalised session; examination link only for exam results; duplicates refused', async () => {
  const created = await inst('post', '/center/record-lists', { body: { recordType: 'scholarship_result', title: 'Synthetic scholarship 2026', session: '2025-2026' }, handler: listHandler() });
  assert.equal(created.status, 201);
  const insert = created.queries.find((q) => q.text === RECORD_SQL.insertList)!.values;
  assert.deepEqual([insert[1], insert[2], insert[4]], [INSTITUTE, 'scholarship_result', '2025-26']);
  assert.deepEqual(created.audits.map((a) => [a.action, a.metadata]), [['workspace_record_list.created', { record_type: 'scholarship_result' }]]);
  for (const body of [{ recordType: 'marks_only', title: 'Synthetic', session: '2025-26' }, { recordType: 'award', title: 'Synthetic', session: '2025' }, { recordType: 'award', title: 'Synthetic', session: '2025-26', extra: 1 }]) {
    assert.equal((await inst('post', '/center/record-lists', { body, handler: listHandler() })).status, 400, JSON.stringify(body));
  }
  const linked = await inst('post', '/center/record-lists', { body: { recordType: 'award', title: 'Synthetic', session: '2025-26', examId: '00000000-0000-4000-8000-0000000000e1' }, handler: listHandler() });
  assert.equal(linked.status, 400);
  const dup = await inst('post', '/center/record-lists', { body: { recordType: 'award', title: 'Synthetic', session: '2025-26' }, handler: (text, values) => { if (text === RECORD_SQL.insertList) throw Object.assign(new Error('dup'), { code: '23505', constraint: 'institute_record_lists_name_uidx' }); return listHandler()(text, values); } });
  assert.equal(dup.body?.code, 'DUPLICATE_LIST');
  assert.deepEqual(dup.audits, []);
});

test('records: type rules on entry, locked lists refuse changes, edits are compare-and-set, duplicates are named', async () => {
  const ok = await inst('post', '/center/record-lists/:id/records', { params: { id: LIST }, body: { candidateName: 'Synthetic Student', outcome: 'selected', amount: 12000 }, handler: listHandler() });
  assert.equal(ok.status, 201, JSON.stringify(ok.body));
  assert.deepEqual(ok.queries.map((q) => q.text).slice(0, 3), [RECORD_SQL.lock, RECORD_SQL.insertRecord, RECORD_SQL.bump]);
  const values = ok.queries.find((q) => q.text === RECORD_SQL.insertRecord)!.values;
  assert.deepEqual([values[1], values[2], values[3], values[9], values[18]], [INSTITUTE, LIST, 'Synthetic Student', 'selected', 12000]);
  assert.deepEqual(ok.audits.map((a) => a.metadata), [{ change: 'added', row_count: 1 }]);
  const wrongField = await inst('post', '/center/record-lists/:id/records', { params: { id: LIST }, body: { candidateName: 'Synthetic', outcome: 'selected', rollNumber: 'R1' }, handler: listHandler() });
  assert.equal(wrongField.status, 400);
  assert.deepEqual(writes(wrongField), []);
  assert.equal((await inst('post', '/center/record-lists/:id/records', { params: { id: LIST }, body: { candidateName: 'Synthetic', outcome: 'selected', hack: 1 }, handler: listHandler() })).status, 400);
  for (const status of ['submitted', 'approved', 'published']) {
    const locked = await inst('post', '/center/record-lists/:id/records', { params: { id: LIST }, body: { candidateName: 'Synthetic', outcome: 'selected' }, handler: listHandler({ list: listRow({ status }) }) });
    assert.equal(locked.body?.code, 'LIST_LOCKED', status);
    assert.deepEqual(writes(locked), []);
  }
  assert.equal((await inst('post', '/center/record-lists/:id/records', { params: { id: LIST }, body: { candidateName: 'Synthetic', outcome: 'selected' }, handler: listHandler({ list: null }) })).status, 404, 'another Institute\'s list is not found');
  const dup = await inst('post', '/center/record-lists/:id/records', { params: { id: LIST }, body: { candidateName: 'Synthetic', outcome: 'selected', studentId: 'S1' }, handler: (text, v) => { if (text === RECORD_SQL.insertRecord) throw Object.assign(new Error('dup'), { code: '23505', constraint: 'institute_records_student_uidx' }); return listHandler()(text, v); } });
  assert.deepEqual([dup.body?.code, dup.body?.error], ['DUPLICATE_RECORD', 'Another record in this list has the same Student ID.']);
  const edited = await inst('patch', '/center/record-lists/:id/records/:recordId', { params: { id: LIST, recordId: REC1 }, body: { candidateName: 'Synthetic', outcome: 'not_selected', expectedVersion: 2 }, handler: listHandler() });
  assert.equal(edited.status, 200);
  const stale = await inst('patch', '/center/record-lists/:id/records/:recordId', { params: { id: LIST, recordId: REC1 }, body: { candidateName: 'Synthetic', outcome: 'not_selected', expectedVersion: 1 }, handler: listHandler() });
  assert.equal(stale.body?.code, 'RECORD_CHANGED');
  assert.deepEqual(stale.audits, []);
  const removed = await inst('post', '/center/record-lists/:id/records/remove', { params: { id: LIST }, body: { recordIds: [REC1] }, handler: listHandler() });
  assert.equal(removed.body?.removed, 1);
  assert.match(RECORD_SQL.removeRecords, /^UPDATE institute_records SET removed_at = now\(\)/);
  const gone = await inst('post', '/center/record-lists/:id/records/remove', { params: { id: LIST }, body: { recordIds: [REC1, REC2] }, handler: listHandler({ removed: [REC1] }) });
  assert.equal(gone.body?.code, 'RECORDS_CHANGED');
  assert.deepEqual(gone.audits, [], 'all or nothing');
});

const csv = (...lines: string[]) => Buffer.from(['candidate_name,student_id,outcome,amount', ...lines].join('\n'));
const imp = (query: Record<string, string>, body: Buffer, handler = listHandler()) => inst('post', '/center/record-lists/:id/import', { params: { id: LIST }, query: { source: 'csv', ...query }, body, contentType: 'text/csv', handler });

test('import: check writes nothing; invalid rows are never imported silently; valid-only needs explicit confirmation', async () => {
  const body = csv('Synthetic A,S1,selected,5000', 'Synthetic B,S2,maybe,', 'Synthetic C,S3,eligible,', 'Synthetic D,S9,selected,');
  const existing = listHandler({ identities: [{ student_id: 's9', application_id: '', roll_number: '' }] });
  const check = await imp({ mode: 'check' }, body, existing);
  assert.deepEqual([check.body?.total, check.body?.valid, check.body?.invalidRows], [4, 2, 2]);
  assert.deepEqual(writes(check), []);
  assert.equal(check.transactions, 0);
  const refused = await imp({ mode: 'save' }, body, existing);
  assert.equal(refused.status, 422);
  assert.match(String(refused.body?.error), /confirm importing only the 2 valid rows/);
  assert.deepEqual(writes(refused), []);
  const partial = await imp({ mode: 'save', validOnly: '1', fileName: 'Synthetic.csv' }, body, existing);
  assert.equal(partial.status, 201, JSON.stringify(partial.body));
  assert.deepEqual([partial.body?.imported, partial.body?.skipped], [2, 2]);
  assert.equal(partial.queries.filter((q) => q.text === RECORD_SQL.insertRecord).length, 2);
  assert.match(String(partial.queries.find((q) => q.text === RECORD_SQL.event)!.values[8]), /2 imported, 2 skipped/);
  assert.deepEqual(partial.audits.map((a) => a.metadata), [{ change: 'imported', row_count: 2, skipped_count: 2 }]);
  const locked = await imp({ mode: 'save' }, csv('Synthetic A,S1,selected,'), listHandler({ list: listRow({ status: 'approved' }) }));
  assert.equal(locked.body?.code, 'LIST_LOCKED');
  assert.equal((await imp({ mode: 'save', validOnly: 'yes' }, body)).status, 400);
  assert.equal((await imp({ mode: 'check' }, Buffer.from('candidate_name,outcome,roll_number\nA,selected,R1'))).status, 400, 'a column the type does not use');
  const raced = await imp({ mode: 'save' }, csv('Synthetic A,S1,selected,'), (() => { let reads = 0; return (text: string, values: unknown[]) => (text === RECORD_SQL.identities ? { rows: ++reads > 1 ? [{ student_id: 's1', application_id: '', roll_number: '' }] : [] } : listHandler()(text, values)); })());
  assert.equal(raced.body?.code, 'IMPORT_CHANGED');
  assert.equal(raced.queries.filter((q) => q.text === RECORD_SQL.insertRecord).length, 0);
});

test('merit order: criterion the type records, ties unresolved, versioned against the list; not after submission', async () => {
  const source = [
    { id: REC1, candidate_name: 'Synthetic A', student_id: 'S1', application_id: '', category: 'OBC', marks: 480, percentage: 80, score: null, selection_priority: null },
    { id: REC2, candidate_name: 'Synthetic B', student_id: 'S2', application_id: '', category: 'OBC', marks: 480, percentage: 80, score: null, selection_priority: null },
    { id: 'r3', candidate_name: 'Synthetic C', student_id: 'S3', application_id: '', category: 'GEN', marks: null, percentage: null, score: null, selection_priority: null },
  ];
  const ok = await inst('post', '/center/record-lists/:id/merit', { params: { id: LIST }, body: { criterion: 'percentage', expectedVersion: 5 }, handler: listHandler({ source }) });
  assert.equal(ok.status, 201, JSON.stringify(ok.body));
  const insert = ok.queries.find((q) => q.text === RECORD_SQL.insertMerit)!.values;
  const entries = JSON.parse(String(insert[7]));
  assert.deepEqual(entries.map((e: { from: number; to: number; tie: boolean }) => [e.from, e.to, e.tie]), [[1, 2, true], [1, 2, true]]);
  assert.deepEqual(JSON.parse(String(insert[8])), ['r3']);
  assert.deepEqual([insert[3], insert[6], insert[10]], [2, 5, 1], 'version 2, made from list version 5, one tie group');
  assert.equal((await inst('post', '/center/record-lists/:id/merit', { params: { id: LIST }, body: { criterion: 'score', expectedVersion: 5 }, handler: listHandler({ source }) })).body?.code, 'CRITERION_NOT_RECORDED');
  assert.equal((await inst('post', '/center/record-lists/:id/merit', { params: { id: LIST }, body: { criterion: 'marks', expectedVersion: 4 }, handler: listHandler({ source }) })).body?.code, 'LIST_CHANGED');
  assert.equal((await inst('post', '/center/record-lists/:id/merit', { params: { id: LIST }, body: { criterion: 'marks', expectedVersion: 5 }, handler: listHandler({ source: [source[2]] }) })).body?.code, 'NOTHING_TO_RANK');
  assert.equal((await inst('post', '/center/record-lists/:id/merit', { params: { id: LIST }, body: { criterion: 'marks', expectedVersion: 5 }, handler: listHandler({ list: listRow({ status: 'submitted' }), source }) })).body?.code, 'LIST_LOCKED');
  const category = await inst('post', '/center/record-lists/:id/merit', { params: { id: LIST }, body: { criterion: 'marks', category: 'OBC', expectedVersion: 5 }, handler: listHandler({ source }) });
  assert.equal(category.queries.find((q) => q.text === RECORD_SQL.meritSource)!.values[2], 'OBC');
});

test('status: the Institute submits or withdraws; approving, returning and publishing are refused and recorded (D-02)', async () => {
  for (const status of ['approved', 'published', 'returned']) {
    const refused = await inst('post', '/center/record-lists/:id/status', { params: { id: LIST }, body: { status, expectedVersion: 5 }, handler: listHandler() });
    assert.equal(refused.status, 403, status);
    assert.equal(refused.body?.code, 'PUBLICATION_REQUIRES_SUPER_ADMIN');
    assert.deepEqual(writes(refused), []);
    assert.deepEqual(refused.audits.map((a) => [a.action, a.outcome, a.metadata.target]), [['workspace_publication.refused', 'denied', 'record_list']]);
  }
  const empty = await inst('post', '/center/record-lists/:id/status', { params: { id: LIST }, body: { status: 'submitted', expectedVersion: 5 }, handler: listHandler() });
  assert.equal(empty.body?.code, 'NO_RECORDS');
  const withRecords = listHandler({ identities: [{ student_id: 's1', application_id: '', roll_number: '' }], merit: { id: MERIT, list_version: 4 } });
  const stale = await inst('post', '/center/record-lists/:id/status', { params: { id: LIST }, body: { status: 'submitted', expectedVersion: 5, meritId: MERIT }, handler: withRecords });
  assert.equal(stale.body?.code, 'MERIT_STALE');
  const fresh = listHandler({ identities: [{ student_id: 's1', application_id: '', roll_number: '' }], merit: { id: MERIT, list_version: 5 } });
  const submitted = await inst('post', '/center/record-lists/:id/status', { params: { id: LIST }, body: { status: 'submitted', expectedVersion: 5, meritId: MERIT }, handler: fresh });
  assert.equal(submitted.status, 200);
  assert.deepEqual(submitted.queries.find((q) => q.text === RECORD_SQL.submit)!.values, [LIST, INSTITUTE, 5, MERIT]);
  assert.deepEqual(submitted.audits.map((a) => a.metadata), [{ previous_status: 'draft', new_status: 'submitted', row_count: 1 }]);
  assert.equal((await inst('post', '/center/record-lists/:id/status', { params: { id: LIST }, body: { status: 'submitted', expectedVersion: 4 }, handler: fresh })).body?.code, 'LIST_CHANGED');
  const withdrawn = await inst('post', '/center/record-lists/:id/status', { params: { id: LIST }, body: { status: 'draft', expectedVersion: 5 }, handler: listHandler({ list: listRow({ status: 'submitted' }) }) });
  assert.equal(withdrawn.status, 200);
  assert.equal((await inst('post', '/center/record-lists/:id/status', { params: { id: LIST }, body: { status: 'draft', expectedVersion: 5 }, handler: listHandler({ list: listRow({ status: 'approved' }) }) })).body?.code, 'LIST_LOCKED', 'an approved list cannot be pulled back by the Institute');
});

test('export: only a published list, recorded before the data is sent; formula-safe CSV', async () => {
  const draft = await inst('get', '/center/record-lists/:id/export', { params: { id: LIST }, handler: listHandler() });
  assert.equal(draft.body?.code, 'NOT_PUBLISHED');
  assert.deepEqual(draft.audits, []);
  const published = await inst('get', '/center/record-lists/:id/export', { params: { id: LIST }, handler: (text, v) => (text === RECORD_SQL.records ? { rows: [{ record_code: 'REC-1', candidate_name: '=1+1', outcome: 'selected' }] } : listHandler({ list: listRow({ status: 'published' }) })(text, v)) });
  assert.match(String(published.sent), /'=1\+1/);
  assert.deepEqual(published.audits.map((a) => [a.action, a.metadata]), [['workspace_record_list.exported', { row_count: 1 }]]);
  assert.equal((await inst('get', '/center/record-lists/:id/export', { params: { id: LIST }, query: { all: '1' } })).status, 400);
});

test('ELTNOY review: approve the reviewed version, return needs a reason, publish only approved; all audited', async () => {
  const lockHandler = (status: string, ok = true): Handler => (text, values) => {
    if (text === RECORD_REVIEW_SQL.lock) return { rows: [{ id: LIST, institute_id: INSTITUTE, status, version: 7 }] };
    if (text === RECORD_REVIEW_SQL.approve || text === RECORD_REVIEW_SQL.publish || text === RECORD_REVIEW_SQL.returnList) return { rows: ok ? [{ id: LIST, institute_id: INSTITUTE, status: text === RECORD_REVIEW_SQL.approve ? 'approved' : text === RECORD_REVIEW_SQL.publish ? 'published' : 'returned', version: 8 }] : [] };
    if (/SELECT count\(\*\)::int AS n/.test(text)) return { rows: [{ n: 12 }] };
    return undefined;
  };
  const decide = (body: unknown, handler: Handler) => run(true, 'post', '/admin/institute-workspace/record-lists/:id/decision', { params: { id: LIST }, body, handler });
  const approved = await decide({ decision: 'approve', expectedVersion: 7 }, lockHandler('submitted'));
  assert.equal(approved.status, 200);
  assert.deepEqual(approved.queries.find((q) => q.text === RECORD_REVIEW_SQL.approve)!.values, [LIST, 7, 'synthetic-super-admin']);
  assert.deepEqual(approved.audits.map((a) => [a.action, a.metadata]), [['record_review.decided', { previous_status: 'submitted', new_status: 'approved', row_count: 12 }]]);
  assert.equal(approved.queries.find((q) => q.text === RECORD_SQL.event)!.values[4], 'eltnoy');
  const noReason = await decide({ decision: 'return', expectedVersion: 7, reason: 'no' }, lockHandler('submitted'));
  assert.equal(noReason.body?.code, 'REASON_REQUIRED');
  const returned = await decide({ decision: 'return', expectedVersion: 7, reason: 'Amounts are missing for two rows.' }, lockHandler('submitted'));
  assert.equal(returned.queries.find((q) => q.text === RECORD_REVIEW_SQL.returnList)!.values[3], 'Amounts are missing for two rows.');
  assert.equal(returned.audits[0].metadata.reason_text, 'Amounts are missing for two rows.');
  const stale = await decide({ decision: 'publish', expectedVersion: 6 }, lockHandler('approved', false));
  assert.equal(stale.body?.code, 'LIST_CHANGED');
  assert.deepEqual(stale.audits, []);
  assert.match(RECORD_REVIEW_SQL.publish, /l\.version = \$2 AND l\.status = 'approved'/);
  assert.match(RECORD_REVIEW_SQL.approve, /l\.status = 'submitted'/);
  assert.equal((await decide({ decision: 'delete', expectedVersion: 7 }, lockHandler('submitted'))).status, 400);
  const queue = await run(true, 'get', '/admin/institute-workspace/record-lists', { query: { status: 'approved' } });
  assert.equal(queue.queries.find((q) => q.text === RECORD_REVIEW_SQL.queue)!.values[0], 'approved');
});
