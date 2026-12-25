// Question Bank stages 2 to 4 routes: import (check and save), template, history; question sets; section papers. No real database: the shared pool
// is replaced with a scripted fake. Synthetic data only.
import assert from 'node:assert/strict';
import test from 'node:test';
import ExcelJS from 'exceljs';
import type { NextFunction, Request, Response } from 'express';

process.env.DATABASE_URL ??= 'postgresql://127.0.0.1:9/workspace_unit_tests';

const [{ createInstituteWorkspaceRouter, IMPORT_SQL, QUESTION_EVENT_SQL, SET_SQL, QUESTION_SQL, PAPER_SQL, selectSectionQuestions, sectionPaperSchema }, { pool }, { AUDIT_INSERT_SQL }, { WORKBOOK_MIME_TYPE }] = await Promise.all([
  import('./instituteWorkspace.js'), import('./db.js'), import('./audit.js'), import('./adminWorkbook.js'),
]);

const INSTITUTE = 'synthetic-institute-a';
type Handler = (text: string, values: unknown[]) => { rows: Record<string, unknown>[]; rowCount?: number } | undefined;
const mutable = pool as unknown as { query: (text: string, values?: unknown[]) => Promise<unknown>; connect: () => Promise<unknown> };
const original = { query: mutable.query, connect: mutable.connect };

type Route = { path: string; methods: Record<string, boolean>; stack: Array<{ name: string; handle: (req: Request, res: Response, next: NextFunction) => unknown }> };
const routeOf = (method: string, path: string) => {
  const layer = (createInstituteWorkspaceRouter().stack as Array<{ route?: Route }>).find((item) => item.route?.path === path && item.route.methods[method]);
  assert.ok(layer, `${method} ${path} exists`);
  return layer.route!;
};

interface Result { status: number; body: Record<string, unknown> | undefined; sent?: Buffer; headers: Record<string, string>; queries: Array<{ text: string; values: unknown[] }>; audits: Array<{ action: string; resourceId: unknown; metadata: Record<string, unknown> }>; transactions: number }

async function run(method: 'get' | 'post' | 'patch', path: string, options: { query?: Record<string, string>; params?: Record<string, string>; body?: unknown; contentType?: string; handler?: Handler } = {}): Promise<Result> {
  const result: Result = { status: 200, body: undefined, headers: {}, queries: [], audits: [], transactions: 0 };
  const answer = (text: string, values: unknown[]) => options.handler?.(text, values) ?? { rows: [], rowCount: 0 };
  mutable.query = async (text: string, values: unknown[] = []) => { result.queries.push({ text, values }); return answer(text, values); };
  mutable.connect = async () => {
    result.transactions += 1;
    const pending: Result['audits'] = [];
    return {
      query: async (text: string, values: unknown[] = []) => {
        if (text === AUDIT_INSERT_SQL) { pending.push({ action: String(values[1]), resourceId: values[9], metadata: JSON.parse(String(values[10])) }); return { rows: [], rowCount: 1 }; }
        if (text === 'COMMIT') result.audits.push(...pending.splice(0));
        if (text === 'ROLLBACK') pending.length = 0;
        if (/^(BEGIN|COMMIT|ROLLBACK)$/.test(text)) return { rows: [], rowCount: 0 };
        result.queries.push({ text, values });
        return answer(text, values);
      },
      release() {},
    };
  };
  try {
    const handle = routeOf(method, path).stack.at(-1)!.handle;
    await new Promise<void>((resolve, reject) => {
      const res = {
        status(code: number) { result.status = code; return res; },
        json(value: Record<string, unknown>) { result.body = value; resolve(); return res; },
        type(value: string) { result.headers['content-type'] = value; return res; },
        setHeader(name: string, value: string) { result.headers[name.toLowerCase()] = value; return res; },
        send(value: Buffer) { result.sent = value; resolve(); return res; },
        set() { return res; },
      } as unknown as Response;
      const contentType = options.contentType ?? '';
      const req = {
        params: options.params ?? {}, query: options.query ?? {}, body: options.body ?? {},
        is: (type: string) => (contentType === type ? type : false),
        user: { id: INSTITUTE, role: 'center', isSuperAdmin: false },
      } as unknown as Request;
      Promise.resolve(handle(req, res, (error?: unknown) => (error ? reject(error) : resolve()))).catch(reject);
    });
    return result;
  } finally {
    mutable.query = original.query;
    mutable.connect = original.connect;
  }
}

const HEAD = 'subject,question_type,question_text,option_a,option_b,correct_answer,marks';
const csv = (...lines: string[]) => Buffer.from([HEAD, ...lines].join('\n'), 'utf8');
const GOOD = ['Biology,mcq,Synthetic question one?,One,Two,A,2', 'Physics,mcq,Synthetic question two?,One,Two,B,1'];
const importCall = (query: Record<string, string>, body: unknown, handler?: Handler, contentType = 'text/csv') => run('post', '/center/questions/import', { query, body, contentType, handler });
const writes = (result: Result) => result.queries.filter((query) => /^\s*(INSERT|UPDATE|DELETE)/i.test(query.text));
const recordHandler = (duplicates: string[] = [], recheck: string[] = duplicates): Handler => {
  let duplicateReads = 0;
  return (text, values) => {
    if (text === IMPORT_SQL.duplicates) {
      duplicateReads += 1;
      const list = duplicateReads === 1 ? duplicates : recheck;
      return { rows: list.filter((norm) => (values[1] as string[]).includes(norm)).map((norm) => ({ norm })) };
    }
    if (text === IMPORT_SQL.record) return { rows: [{ id: values[0], status: values[4], total_rows: values[5], imported_rows: values[6], error_count: values[7], submitted: values[9], created_at: '2026-11-29T05:00:00.000Z' }], rowCount: 1 };
    if (text === IMPORT_SQL.insertQuestion) return { rows: [{ id: values[0] }], rowCount: 1 };
    return undefined;
  };
};

test('import: the route parses its own body (CSV or XLSX, 5 MB) and is registered before /center/questions/:id', () => {
  const route = routeOf('post', '/center/questions/import');
  assert.ok(route.stack.some((layer) => layer.name === 'rawParser'), 'a raw body parser runs on this route only');
  const paths = (createInstituteWorkspaceRouter().stack as Array<{ route?: Route }>).flatMap((layer) => (layer.route ? [`${Object.keys(layer.route.methods)[0]} ${layer.route.path}`] : []));
  for (const path of ['get /center/questions/import-template', 'get /center/questions/imports', 'get /center/questions/imports/:id']) {
    assert.ok(paths.indexOf(path) < paths.indexOf('get /center/questions/:id'), `${path} is matched before the question detail route`);
  }
});

test('import: strict query, matching file type, readable text; file-level problems stop before any database work', async () => {
  for (const query of <Array<Record<string, string>>>[{ mode: 'check' }, { mode: 'go', source: 'csv' }, { mode: 'check', source: 'csv', extra: '1' }, { mode: 'check', source: 'csv', fileName: '../x.csv' }, { mode: 'check', source: 'csv', submit: 'yes' }]) {
    const result = await importCall(query, csv(...GOOD));
    assert.equal(result.status, 400, JSON.stringify(query));
    assert.equal(result.queries.length, 0);
  }
  assert.equal((await importCall({ mode: 'check', source: 'xlsx' }, csv(...GOOD))).status, 400, 'a CSV body is not accepted as Excel');
  assert.equal((await importCall({ mode: 'check', source: 'csv' }, Buffer.alloc(0))).status, 400);
  assert.equal((await importCall({ mode: 'check', source: 'csv' }, {})).status, 400, 'no raw body');
  const latin1 = await importCall({ mode: 'check', source: 'csv' }, Buffer.concat([csv(...GOOD), Buffer.from([0xe9])]));
  assert.match(String(latin1.body?.error), /UTF-8/);
  const unknown = await importCall({ mode: 'check', source: 'csv' }, Buffer.from('subject,question_type,question_text,answer\nBio,mcq,Synthetic?,A'));
  assert.equal(unknown.status, 400);
  assert.match(String(unknown.body?.error), /Unknown column: answer/);
  assert.equal(unknown.queries.length, 0);
});

test('import check: never writes; reports row problems and questions already in the bank (scoped to the Institute)', async () => {
  const result = await importCall({ mode: 'check', source: 'csv' }, csv(...GOOD, 'Chemistry,mcq,Synthetic bad?,One,Two,C,1'), recordHandler(['synthetic question two?']));
  assert.equal(result.status, 200);
  assert.equal(result.transactions, 0);
  assert.deepEqual(writes(result), []);
  assert.deepEqual([result.body?.total, result.body?.valid, result.body?.issueCount], [3, 1, 2]);
  assert.deepEqual((result.body?.issues as Array<{ row: number; column: string }>).map((issue) => [issue.row, issue.column]), [[3, 'question_text'], [4, 'correct_answer']]);
  const lookup = result.queries.find((query) => query.text === IMPORT_SQL.duplicates)!;
  assert.equal(lookup.values[0], INSTITUTE);
  assert.match(IMPORT_SQL.duplicates, /institute_id = \$1 AND moderation_status <> 'archived'/);
  assert.equal((result.body?.preview as unknown[]).length, 1);
  assert.equal(JSON.stringify(result.body).includes('"correctAnswer"'), false, 'the check reply does not echo answers');
});

test('import save with problems: nothing imported; the refused attempt is recorded and audited with counts only', async () => {
  const result = await importCall({ mode: 'save', source: 'csv', fileName: 'Synthetic bank.csv', submit: '1' }, csv(GOOD[0], 'Chemistry,mcq,Synthetic bad?,One,Two,C,1'), recordHandler());
  assert.equal(result.status, 422);
  assert.equal(result.body?.code, 'IMPORT_HAS_ERRORS');
  assert.deepEqual(writes(result).map((query) => query.text), [IMPORT_SQL.record]);
  const record = writes(result)[0].values;
  assert.deepEqual([record[1], record[2], record[3], record[4], record[5], record[6], record[7], record[9]], [INSTITUTE, 'csv', 'Synthetic bank.csv', 'failed', 2, 0, 1, false]);
  assert.deepEqual(JSON.parse(String(record[8])), [{ row: 3, column: 'correct_answer', message: 'The answer must name one of the options.' }]);
  assert.deepEqual(result.audits.map((audit) => [audit.action, audit.metadata]), [['workspace_question.imported', { source: 'csv', status: 'failed', row_count: 2, error_count: 1 }]]);
});

test('import save: every row in one transaction, under the Institute lock, with history events and one audit event', async () => {
  const result = await importCall({ mode: 'save', source: 'bulk_add', submit: '1' }, csv(...GOOD), recordHandler());
  assert.equal(result.status, 201);
  assert.equal(result.transactions, 1);
  assert.deepEqual([result.body?.imported, result.body?.status], [2, 'in_review']);
  const texts = result.queries.map((query) => query.text);
  assert.ok(texts.indexOf(IMPORT_SQL.lock) < texts.lastIndexOf(IMPORT_SQL.duplicates), 'the bank is checked again after the lock');
  assert.equal(result.queries.find((query) => query.text === IMPORT_SQL.lock)!.values[0], INSTITUTE);
  const record = result.queries.find((query) => query.text === IMPORT_SQL.record)!.values;
  assert.deepEqual([record[2], record[4], record[5], record[6], record[7], record[9]], ['bulk_add', 'imported', 2, 2, 0, true]);
  const inserts = result.queries.filter((query) => query.text === IMPORT_SQL.insertQuestion);
  assert.equal(inserts.length, 2);
  for (const insert of inserts) {
    assert.equal(insert.values[1], INSTITUTE);
    assert.equal(insert.values[13], 'in_review');
    assert.equal(insert.values[14], record[0], 'each question points at its import');
  }
  assert.deepEqual(JSON.parse(String(inserts[0].values[7])), { A: 'One', B: 'Two' });
  const events = result.queries.filter((query) => query.text === QUESTION_EVENT_SQL).map((query) => query.values[3]);
  assert.deepEqual(events, ['created', 'submitted', 'created', 'submitted']);
  assert.deepEqual(result.audits.map((audit) => [audit.action, audit.resourceId, audit.metadata]), [['workspace_question.imported', record[0], { source: 'bulk_add', status: 'imported', row_count: 2, error_count: 0, new_status: 'in_review' }]]);
  const drafts = await importCall({ mode: 'save', source: 'csv' }, csv(...GOOD), recordHandler());
  assert.ok(drafts.queries.filter((query) => query.text === IMPORT_SQL.insertQuestion).every((insert) => insert.values[13] === 'draft'));
  assert.equal(drafts.queries.filter((query) => query.text === QUESTION_EVENT_SQL).length, 2);
});

test('import save: a question added to the bank meanwhile stops the whole import (409, nothing written)', async () => {
  const result = await importCall({ mode: 'save', source: 'csv' }, csv(...GOOD), recordHandler([], ['synthetic question one?']));
  assert.equal(result.status, 409);
  assert.equal(result.body?.code, 'IMPORT_CHANGED');
  assert.deepEqual(writes(result), []);
  assert.deepEqual(result.audits, []);
});

test('import: Excel files are read from the Questions sheet with their own row numbers', async () => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Questions');
  sheet.addRow(['subject', 'question_type', 'question_text', 'option_a', 'option_b', 'correct_answer', 'marks']);
  sheet.addRow(['Biology', 'mcq', 'Synthetic question one?', 'One', 'Two', 'A', 2]);
  sheet.getRow(4).values = ['Physics', 'true_false', 'Synthetic statement.', '', '', true, 1];
  sheet.getRow(5).values = ['Physics', 'mcq', { richText: [{ text: 'Synthetic ' }, { text: 'rich?' }] }, 'One', 'Two', 'C', 1];
  const body = Buffer.from(await workbook.xlsx.writeBuffer());
  const result = await importCall({ mode: 'check', source: 'xlsx', fileName: 'bank.xlsx' }, body, recordHandler(), WORKBOOK_MIME_TYPE);
  assert.equal(result.status, 200, JSON.stringify(result.body));
  assert.deepEqual([result.body?.total, result.body?.valid], [3, 2]);
  assert.deepEqual((result.body?.issues as Array<{ row: number }>).map((issue) => issue.row), [5]);
  assert.equal((result.body?.preview as Array<{ text: string }>)[1].text, 'Synthetic statement.');
  const other = new ExcelJS.Workbook();
  other.addWorksheet('Sheet1').addRow(['subject']);
  const wrong = await importCall({ mode: 'check', source: 'xlsx' }, Buffer.from(await other.xlsx.writeBuffer()), recordHandler(), WORKBOOK_MIME_TYPE);
  assert.match(String(wrong.body?.error), /"Questions" worksheet/);
  const junk = await importCall({ mode: 'check', source: 'xlsx' }, Buffer.from('not a zip'), recordHandler(), WORKBOOK_MIME_TYPE);
  assert.equal(junk.status, 400);
});

test('template: an Excel file with the column names and instructions, no questions', async () => {
  const result = await run('get', '/center/questions/import-template');
  assert.equal(result.headers['content-type'], WORKBOOK_MIME_TYPE);
  assert.match(result.headers['content-disposition'], /eltnoy-question-import-template\.xlsx/);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(result.sent! as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  const questions = workbook.getWorksheet('Questions')!;
  assert.equal(questions.actualRowCount, 1, 'column names only');
  assert.equal(questions.getRow(1).getCell(1).value, 'subject');
  assert.ok(workbook.getWorksheet('Instructions')!.actualRowCount > 5);
  assert.equal(result.queries.length, 0);
});

test('import history: own Institute only, paged; details refuse other ids', async () => {
  const list = await run('get', '/center/questions/imports', { query: { page: '3' }, handler: (text) => (text === IMPORT_SQL.total ? { rows: [{ total: 25 }] } : undefined) });
  assert.equal(list.status, 200);
  assert.deepEqual(list.queries.find((query) => query.text === IMPORT_SQL.page)!.values, [INSTITUTE, 10, 20]);
  assert.deepEqual([list.body?.total, list.body?.page, list.body?.pageSize], [25, 3, 10]);
  assert.equal((await run('get', '/center/questions/imports', { query: { page: '0' } })).status, 400);
  assert.equal((await run('get', '/center/questions/imports', { query: { limit: '5' } })).status, 400);
  assert.equal((await run('get', '/center/questions/imports/:id', { params: { id: 'nope' } })).status, 400);
  const missing = await run('get', '/center/questions/imports/:id', { params: { id: '00000000-0000-4000-8000-00000000a001' } });
  assert.equal(missing.status, 404);
  assert.deepEqual(missing.queries[0].values, ['00000000-0000-4000-8000-00000000a001', INSTITUTE]);
});

// ---------------------------------------------------------------------------------------------------------------
// Stage 3: question sets
const SET = '00000000-0000-4000-8000-0000000005e1';
const Q1 = '00000000-0000-4000-8000-0000000000a1';
const Q2 = '00000000-0000-4000-8000-0000000000a2';
const Q3 = '00000000-0000-4000-8000-0000000000a3';
const setRow = (status = 'active', version = 3) => ({ id: SET, set_code: 'QS-00000000', name: 'Synthetic set', description: '', status, version });
function setHandler(o: { set?: Record<string, unknown> | null; found?: Array<{ id: string; status: string }>; members?: string[] } = {}): Handler {
  const set = o.set === undefined ? setRow() : o.set;
  return (text, values) => {
    if (text === SET_SQL.lock || text === SET_SQL.one) return { rows: set ? [set] : [] };
    if (text === SET_SQL.candidates) return { rows: (o.found ?? []).filter((row) => (values[1] as string[]).includes(row.id)).map((row) => ({ id: row.id, question_number: `QN-${row.id.slice(-2).toUpperCase()}`, moderation_status: row.status })) };
    if (text === SET_SQL.members) return { rows: (o.members ?? []).map((question_id) => ({ question_id })) };
    if (text === SET_SQL.nextPosition) return { rows: [{ last: 7 }] };
    if (text === SET_SQL.add) return { rows: (values[3] as string[]).map((question_id) => ({ question_id })) };
    if (text === SET_SQL.remove) return { rows: (values[2] as string[]).filter((id) => (o.members ?? []).includes(id)).map((question_id) => ({ question_id })) };
    if (text === SET_SQL.bump || text === SET_SQL.update || text === SET_SQL.status) return { rows: set ? [{ ...set, version: Number(set.version) + 1 }] : [] };
    if (text === SET_SQL.insert) return { rows: [{ id: values[0], name: values[2] }] };
    return undefined;
  };
}
const addToSet = (questionIds: unknown, handler: Handler) => run('post', '/center/question-sets/:id/questions', { params: { id: SET }, body: { questionIds }, handler });

test('question sets: list is the Institute\'s own, filtered and paged; detail and changes refuse other ids', async () => {
  const list = await run('get', '/center/question-sets', { query: { search: '50%_bio', status: 'all', page: '2' } });
  assert.equal(list.status, 200);
  assert.deepEqual(list.queries.find((query) => query.text === SET_SQL.page)!.values, [INSTITUTE, '%50\\%\\_bio%', 'all', 10, 10]);
  for (const query of <Array<Record<string, string>>>[{ status: 'deleted' }, { page: '0' }, { sort: 'name' }, { pageSize: '500' }]) assert.equal((await run('get', '/center/question-sets', { query })).status, 400, JSON.stringify(query));
  const missing = await run('get', '/center/question-sets/:id', { params: { id: SET }, handler: setHandler({ set: null }) });
  assert.equal(missing.status, 404);
  assert.deepEqual(missing.queries[0].values, [SET, INSTITUTE]);
  assert.equal((await run('get', '/center/question-sets/:id', { params: { id: 'nope' } })).status, 404);
  const detail = await run('get', '/center/question-sets/:id', { params: { id: SET }, handler: setHandler() });
  assert.deepEqual(detail.queries.map((query) => query.values), [[SET, INSTITUTE], [SET, INSTITUTE]]);
  assert.doesNotMatch(SET_SQL.items, /correct_answer|options_json|explanation/, 'the set view never reads answers');
});

test('question sets: create, rename (compare-and-set) and archive are audited; duplicate names are refused', async () => {
  const created = await run('post', '/center/question-sets', { body: { name: '  Synthetic cells set  ', description: '' }, handler: setHandler() });
  assert.equal(created.status, 201);
  assert.deepEqual(created.queries[0].values.slice(1), [INSTITUTE, 'Synthetic cells set', '']);
  assert.deepEqual(created.audits.map((audit) => audit.action), ['workspace_question_set.created']);
  for (const body of [{ name: 'ab' }, { name: 'Synthetic', extra: 1 }, { name: 'Synthetic', description: 'x'.repeat(501) }]) assert.equal((await run('post', '/center/question-sets', { body })).status, 400);
  const duplicate = await run('post', '/center/question-sets', { body: { name: 'Synthetic' }, handler: (text) => { if (text === SET_SQL.insert) throw Object.assign(new Error('dup'), { code: '23505' }); return undefined; } });
  assert.equal(duplicate.body?.code, 'DUPLICATE_SET_NAME');
  assert.deepEqual(duplicate.audits, []);

  const renamed = await run('patch', '/center/question-sets/:id', { params: { id: SET }, body: { name: 'Synthetic renamed', description: 'For paper A', expectedVersion: 3 }, handler: setHandler() });
  assert.equal(renamed.status, 200);
  assert.deepEqual(renamed.queries[0].values, [SET, INSTITUTE, 3, 'Synthetic renamed', 'For paper A']);
  assert.match(SET_SQL.update, /s\.version = \$3 AND s\.status = 'active'/);
  assert.equal((await run('patch', '/center/question-sets/:id', { params: { id: SET }, body: { name: 'Synthetic renamed' }, handler: setHandler() })).status, 400, 'the version is required');
  const stale = await run('patch', '/center/question-sets/:id', { params: { id: SET }, body: { name: 'Synthetic renamed', expectedVersion: 2 }, handler: () => ({ rows: [] }) });
  assert.equal(stale.body?.code, 'SET_CHANGED');
  assert.deepEqual(stale.audits, []);

  const archived = await run('post', '/center/question-sets/:id/status', { params: { id: SET }, body: { status: 'archived', expectedVersion: 3 }, handler: setHandler() });
  assert.deepEqual(archived.queries[0].values, [SET, INSTITUTE, 3, 'archived', 'active']);
  assert.deepEqual(archived.audits.map((audit) => audit.metadata), [{ previous_status: 'active', new_status: 'archived' }]);
  assert.equal((await run('post', '/center/question-sets/:id/status', { params: { id: SET }, body: { status: 'deleted', expectedVersion: 3 } })).status, 400);
});

test('question sets: only ELTNOY-approved questions of this Institute are added, all or nothing, under the set lock', async () => {
  const found = [{ id: Q1, status: 'approved' }, { id: Q2, status: 'approved' }, { id: Q3, status: 'in_review' }];
  const refused = await addToSet([Q1, Q3], setHandler({ found }));
  assert.equal(refused.status, 409);
  assert.equal(refused.body?.code, 'QUESTION_NOT_APPROVED');
  assert.match(String(refused.body?.error), /QN-A3/);
  assert.deepEqual(writes(refused), []);
  assert.deepEqual(refused.audits, []);
  const foreign = await addToSet([Q1, '00000000-0000-4000-8000-0000000000f9'], setHandler({ found }));
  assert.equal(foreign.status, 404, 'another Institute\'s question is simply not found');
  assert.equal(foreign.queries.find((query) => query.text === SET_SQL.candidates)!.values[0], INSTITUTE);
  assert.match(SET_SQL.candidates, /FOR SHARE/);
  assert.equal((await addToSet([Q1, Q1], setHandler({ found }))).status, 400, 'a question listed twice');
  assert.equal((await addToSet([], setHandler({ found }))).status, 400);
  assert.equal((await addToSet([Q1], setHandler({ found, set: setRow('archived') }))).body?.code, 'SET_ARCHIVED');
  assert.equal((await addToSet([Q1], setHandler({ found, set: null }))).status, 404);

  const ok = await addToSet([Q1, Q2], setHandler({ found, members: [Q2] }));
  assert.equal(ok.status, 200);
  assert.deepEqual([ok.body?.added, ok.body?.alreadyInSet], [1, 1]);
  const texts = ok.queries.map((query) => query.text);
  assert.equal(texts[0], SET_SQL.lock, 'the set row is locked first');
  assert.deepEqual(ok.queries.find((query) => query.text === SET_SQL.add)!.values, [SET, INSTITUTE, 7, [Q1]]);
  assert.deepEqual(ok.audits.map((audit) => [audit.action, audit.metadata]), [['workspace_question_set.questions_changed', { change: 'added', row_count: 1, question_count: 2 }]]);
  const nothingNew = await addToSet([Q2], setHandler({ found, members: [Q2] }));
  assert.deepEqual([nothingNew.status, nothingNew.body?.added], [200, 0]);
  assert.deepEqual(writes(nothingNew), []);
  const full = await addToSet([Q1], setHandler({ found, members: Array.from({ length: 500 }, (_, i) => `m${i}`) }));
  assert.equal(full.body?.code, 'SET_FULL');
});

test('question sets: removing stamps removed_at (no DELETE); archived sets cannot change', async () => {
  const removed = await run('post', '/center/question-sets/:id/questions/remove', { params: { id: SET }, body: { questionIds: [Q1, Q2] }, handler: setHandler({ members: [Q1] }) });
  assert.equal(removed.status, 200);
  assert.equal(removed.body?.removed, 1);
  assert.match(SET_SQL.remove, /^UPDATE institute_question_set_items SET removed_at = now\(\)/);
  assert.equal(removed.audits[0].metadata.change, 'removed');
  const none = await run('post', '/center/question-sets/:id/questions/remove', { params: { id: SET }, body: { questionIds: [Q3] }, handler: setHandler({ members: [Q1] }) });
  assert.equal(none.body?.code, 'SET_CHANGED');
  const archived = await run('post', '/center/question-sets/:id/questions/remove', { params: { id: SET }, body: { questionIds: [Q1] }, handler: setHandler({ set: setRow('archived'), members: [Q1] }) });
  assert.equal(archived.body?.code, 'SET_ARCHIVED');
  assert.deepEqual(writes(archived), []);
  assert.ok(Object.values(SET_SQL).every((sql) => !/DELETE/i.test(sql)));
});

test('question detail lists the sets that hold the question; counts include active sets', () => {
  assert.match(QUESTION_SQL.inSets, /i\.institute_id = \$1 AND i\.question_id = \$2 AND i\.removed_at IS NULL/);
  assert.match(QUESTION_SQL.counts, /institute_question_sets st WHERE st\.institute_id = \$1 AND st\.status = 'active'/);
});

// ---------------------------------------------------------------------------------------------------------------
// Stage 4: section-based papers
const PAPER = '00000000-0000-4000-8000-0000000009a1';
const BUILD = '00000000-0000-4000-8000-0000000009b1';
const SET_B = '00000000-0000-4000-8000-0000000005e2';
const sectionA = { name: 'Section A', setId: SET, mode: 'random' as const, count: 2, difficulty: 'any' as const };
const sectionB = { name: 'Section B', setId: SET_B, mode: 'all' as const, difficulty: 'hard' as const, marksEach: 4, negativeEach: 1 };
const plan = { title: 'Synthetic paper', durationMinutes: 60, sections: [sectionA, sectionB] };
const poolRow = (id: string, setId: string, difficulty: string, marks = '2') => ({ set_id: setId, id, difficulty, topic: '', question_type: 'mcq', question_text: `Synthetic ${id}?`, options_json: { A: 'x', B: 'y' }, correct_answer: 'A', explanation: '', marks, negative_marks: '0', language: '', version: 1 });
const POOL = [poolRow(Q1, SET, 'easy'), poolRow(Q2, SET, 'medium'), poolRow(Q3, SET, 'hard'), poolRow(Q3, SET_B, 'hard'), poolRow('00000000-0000-4000-8000-0000000000a4', SET_B, 'hard'), poolRow('00000000-0000-4000-8000-0000000000a5', SET_B, 'easy')];
function paperHandler(o: { paper?: Record<string, unknown> | null; sets?: Array<{ id: string; status: string }>; pool?: unknown[] } = {}): Handler {
  const paper = o.paper === undefined ? { id: PAPER, title: 'Synthetic paper', instructions: '', duration_minutes: 60, status: 'draft', version: 4, sections_json: plan.sections } : o.paper;
  const sets = o.sets ?? [{ id: SET, status: 'active' }, { id: SET_B, status: 'active' }];
  return (text, values) => {
    if (text === PAPER_SQL.lock || text === PAPER_SQL.one) return { rows: paper ? [paper] : [] };
    if (text === PAPER_SQL.ownSets) return { rows: sets.filter((set) => (values[1] as string[]).includes(set.id)).map((set) => ({ ...set, name: `Set ${set.id.slice(-2)}` })) };
    if (text === PAPER_SQL.pool) return { rows: (o.pool ?? POOL) as Record<string, unknown>[] };
    if (text === PAPER_SQL.nextBuild) return { rows: [{ next: 3 }] };
    if (text === PAPER_SQL.insertBuild) return { rows: [{ id: values[0], build_number: values[3], seed: values[5], question_count: values[9] }] };
    if (text === PAPER_SQL.insert || text === PAPER_SQL.update || text === PAPER_SQL.finalizePaper) return { rows: paper || text === PAPER_SQL.insert ? [{ id: PAPER, version: 5 }] : [] };
    if (text === PAPER_SQL.finalizeBuild) return { rows: [{ id: BUILD, build_number: 2 }] };
    if (text === PAPER_SQL.answerKey) return { rows: [{ build_number: 2, answer_key_json: [{ number: 1, correctAnswer: 'A' }] }] };
    if (/FROM institute_exams/.test(text)) return { rows: [{ id: values[0] }] };
    return undefined;
  };
}
const build = (body: Record<string, unknown>, handler: Handler) => run('post', '/center/papers/:id/builds', { params: { id: PAPER }, body, handler });

test('section selection: each section from its own set, reproducible for a seed, never the same question twice', () => {
  const pool = POOL.map((row) => ({ id: row.id, setId: row.set_id, difficulty: row.difficulty }));
  const parse = (sections: unknown[]) => sectionPaperSchema.parse({ ...plan, sections }).sections;
  const first = selectSectionQuestions(pool, parse([sectionA, sectionB]), 'SEED-1');
  const again = selectSectionQuestions(pool, parse([sectionA, sectionB]), 'SEED-1');
  assert.ok(first.ok && again.ok);
  assert.deepEqual(first.picks, again.picks, 'same seed, same paper');
  const ids = first.picks.map((pick) => pick.id);
  assert.equal(new Set(ids).size, ids.length, 'no question twice');
  assert.ok(first.picks.filter((pick) => pick.section === 0).every((pick) => [Q1, Q2, Q3].includes(pick.id)));
  const hardOnly = first.picks.filter((pick) => pick.section === 1).map((pick) => pick.id);
  assert.ok(hardOnly.every((id) => pool.find((q) => q.id === id && q.setId === SET_B)!.difficulty === 'hard'));
  // Q3 sits in both sets: if section A took it, section B (all hard) has one question fewer.
  assert.equal(hardOnly.length, ids.slice(0, 2).includes(Q3) ? 1 : 2);
  const short = selectSectionQuestions(pool, parse([{ ...sectionA, count: 4 }]), 'S');
  assert.ok(!short.ok && /needs 4 approved questions from its set; 3 are available/.test(short.error));
  const none = selectSectionQuestions(pool, parse([{ ...sectionB, difficulty: 'medium' }]), 'S');
  assert.ok(!none.ok && /at least 1 medium/.test(none.error));
});

test('paper plan: strict sections (count only for random, negative needs marks, quarter marks, unique names, own exam and active sets)', async () => {
  const bad = [
    { ...plan, sections: [{ ...sectionA, count: undefined }] },
    { ...plan, sections: [{ ...sectionB, count: 3 }] },
    { ...plan, sections: [{ ...sectionA, negativeEach: 1 }] },
    { ...plan, sections: [{ ...sectionA, marksEach: 1.1 }] },
    { ...plan, sections: [sectionA, { ...sectionB, name: 'section a' }] },
    { ...plan, sections: [] },
    { ...plan, durationMinutes: 5 },
    { ...plan, extra: 1 },
  ];
  for (const body of bad) assert.equal((await run('post', '/center/papers', { body, handler: paperHandler() })).status, 400, JSON.stringify(body));
  const archived = await run('post', '/center/papers', { body: plan, handler: paperHandler({ sets: [{ id: SET, status: 'active' }, { id: SET_B, status: 'archived' }] }) });
  assert.equal(archived.body?.code, 'SET_UNAVAILABLE');
  assert.deepEqual(writes(archived), []);
  const foreign = await run('post', '/center/papers', { body: plan, handler: paperHandler({ sets: [{ id: SET, status: 'active' }] }) });
  assert.equal(foreign.body?.code, 'SET_UNAVAILABLE');
  assert.equal(foreign.queries.find((query) => query.text === PAPER_SQL.ownSets)!.values[0], INSTITUTE);
  const created = await run('post', '/center/papers', { body: plan, handler: paperHandler() });
  assert.equal(created.status, 201);
  const insert = created.queries.find((query) => query.text === PAPER_SQL.insert)!.values;
  assert.deepEqual([insert[1], insert[2], insert[3], insert[4]], [INSTITUTE, null, 'Synthetic paper', 60]);
  assert.deepEqual(created.audits.map((audit) => [audit.action, audit.metadata]), [['workspace_section_paper.created', { section_count: 2 }]]);
  const edited = await run('patch', '/center/papers/:id', { params: { id: PAPER }, body: { ...plan, expectedVersion: 4 }, handler: paperHandler() });
  assert.equal(edited.status, 200);
  assert.match(PAPER_SQL.update, /p\.version = \$3 AND p\.status = 'draft'/);
  const stale = await run('patch', '/center/papers/:id', { params: { id: PAPER }, body: { ...plan, expectedVersion: 4 }, handler: paperHandler({ paper: null }) });
  assert.equal(stale.body?.code, 'PAPER_CHANGED');
});

test('paper build: locked plan, current version, approved questions only, immutable snapshot without answers, one audit event', async () => {
  const ok = await build({ seed: 'SEED-1', expectedVersion: 4 }, paperHandler());
  assert.equal(ok.status, 201, JSON.stringify(ok.body));
  assert.equal(ok.queries[0].text, PAPER_SQL.lock);
  assert.match(PAPER_SQL.pool, /q\.moderation_status = 'approved'/);
  assert.match(PAPER_SQL.pool, /s\.status = 'active'/);
  assert.match(PAPER_SQL.pool, /i\.removed_at IS NULL/);
  const insert = ok.queries.find((query) => query.text === PAPER_SQL.insertBuild)!.values;
  assert.deepEqual([insert[1], insert[2], insert[3], insert[4], insert[5]], [INSTITUTE, PAPER, 3, 4, 'SEED-1']);
  const questions = JSON.parse(String(insert[7])) as Array<Record<string, unknown>>;
  const answers = JSON.parse(String(insert[8])) as Array<Record<string, unknown>>;
  assert.equal(questions.length, answers.length);
  assert.ok(questions.every((question) => !('correctAnswer' in question) && !('explanation' in question)), 'answers live only in the answer key');
  assert.deepEqual(questions.map((question) => question.number), questions.map((_, index) => index + 1));
  const sectionB_ = questions.filter((question) => question.section === 'Section B');
  assert.ok(sectionB_.every((question) => question.marks === 4 && question.negativeMarks === 1), 'section marks override the question marks');
  assert.equal(Number(insert[10]), questions.reduce((sum, question) => sum + Number(question.marks), 0));
  const rules = JSON.parse(String(insert[6]));
  assert.deepEqual(rules.sectionTotals.map((total: { name: string }) => total.name), ['Section A', 'Section B']);
  assert.deepEqual(ok.audits.map((audit) => [audit.action, audit.metadata]), [['workspace_section_paper.build_generated', { build_number: 3, question_count: questions.length }]]);

  const final = await build({ expectedVersion: 4 }, paperHandler({ paper: { id: PAPER, status: 'final', version: 4, sections_json: plan.sections } }));
  assert.equal(final.body?.code, 'PAPER_FINAL');
  assert.equal((await build({ expectedVersion: 3 }, paperHandler())).body?.code, 'PAPER_CHANGED');
  assert.equal((await build({}, paperHandler())).status, 400, 'the plan version is required');
  assert.equal((await build({ expectedVersion: 4, seed: 'bad seed' }, paperHandler())).status, 400);
  const mismatch = await build({ expectedVersion: 4, seed: 'SEED-1', expectedTotalMarks: 999 }, paperHandler());
  assert.equal(mismatch.body?.code, 'MARKS_MISMATCH');
  assert.deepEqual(writes(mismatch), []);
  const short = await build({ expectedVersion: 4 }, paperHandler({ pool: POOL.slice(0, 1) }));
  assert.equal(short.body?.code, 'NOT_ENOUGH_QUESTIONS');
  assert.deepEqual(short.audits, []);
  const gone = await build({ expectedVersion: 4 }, paperHandler({ sets: [{ id: SET, status: 'active' }, { id: SET_B, status: 'archived' }] }));
  assert.equal(gone.body?.code, 'SET_UNAVAILABLE');
});

test('paper build view has no answers; the answer key is its own audited read; finalize freezes build and paper together', async () => {
  assert.doesNotMatch(PAPER_SQL.build, /answer_key_json/);
  assert.doesNotMatch(PAPER_SQL.builds, /answer_key_json|questions_json/);
  const view = await run('get', '/center/papers/:id/builds/:buildId', { params: { id: PAPER, buildId: BUILD } });
  assert.deepEqual(view.queries[0].values, [BUILD, PAPER, INSTITUTE]);
  assert.equal(view.status, 404);
  const key = await run('get', '/center/papers/:id/builds/:buildId/answer-key', { params: { id: PAPER, buildId: BUILD }, handler: paperHandler() });
  assert.equal(key.status, 200);
  assert.deepEqual(key.audits.map((audit) => [audit.action, audit.metadata]), [['workspace_section_paper.answer_key_viewed', { build_number: 2 }]]);
  const finalized = await run('post', '/center/papers/:id/builds/:buildId/finalize', { params: { id: PAPER, buildId: BUILD }, handler: paperHandler() });
  assert.equal(finalized.status, 200);
  assert.deepEqual(finalized.queries.map((query) => query.text), [PAPER_SQL.lock, PAPER_SQL.finalizeBuild, PAPER_SQL.finalizePaper]);
  assert.deepEqual(finalized.audits.map((audit) => audit.action), ['workspace_section_paper.build_finalized']);
  const twice = await run('post', '/center/papers/:id/builds/:buildId/finalize', { params: { id: PAPER, buildId: BUILD }, handler: paperHandler({ paper: { id: PAPER, status: 'final', version: 5, sections_json: plan.sections } }) });
  assert.equal(twice.body?.code, 'PAPER_FINAL');
  assert.deepEqual(writes(twice), []);
  const race = await run('post', '/center/papers/:id/builds/:buildId/finalize', { params: { id: PAPER, buildId: BUILD }, handler: (text, values) => { if (text === PAPER_SQL.finalizeBuild) throw Object.assign(new Error('dup'), { code: '23505' }); return paperHandler()(text, values); } });
  assert.equal(race.body?.code, 'PAPER_FINAL');
  assert.deepEqual(race.audits, []);
});

test('papers list is scoped and paged; question detail lists section builds that use it', async () => {
  const list = await run('get', '/center/papers', { query: { status: 'final', page: '2' } });
  assert.deepEqual(list.queries.find((query) => query.text === PAPER_SQL.page)!.values, [INSTITUTE, null, 'final', 10, 10]);
  assert.equal((await run('get', '/center/papers', { query: { status: 'locked' } })).status, 400);
  assert.match(QUESTION_SQL.inSectionBuilds, /b\.institute_id = \$1 AND b\.questions_json @> /);
  assert.match(QUESTION_SQL.counts, /institute_section_papers sp WHERE sp\.institute_id = \$1/);
});
