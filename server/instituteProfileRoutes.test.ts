// My Institute profile requests (server/instituteProfile.ts): submission, validation, isolation, Super Admin decisions,
// stale approvals, notifications. Fake database only; synthetic data only.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { NextFunction, Request, Response } from 'express';

process.env.DATABASE_URL ??= 'postgresql://127.0.0.1:9/profile_unit_tests';

const [{ createInstituteProfileRouter, PROFILE_SQL, APPLY_SQL, applyApprovedChanges }, { AUDIT_INSERT_SQL }, rules] = await Promise.all([
  import('./instituteProfile.js'), import('./audit.js'), import('../src/utils/instituteProfile.js'),
]);

const A = 'synthetic-institute-a';
const B = 'synthetic-institute-b';
const ADMIN = 'synthetic-super-admin';
const REQ = '00000000-0000-4000-8000-0000000000a1';
type Rows = { rows: Record<string, unknown>[]; rowCount?: number };
type Handler = (text: string, values: unknown[]) => Rows | undefined;
interface Result { status: number; body: Record<string, unknown> | undefined; queries: Array<{ text: string; values: unknown[] }>; audits: Array<{ action: string; metadata: Record<string, unknown> }>; rolledBack: boolean }
type Route = { path: string; methods: Record<string, boolean>; stack: Array<{ name: string; handle: (req: Request, res: Response, next: NextFunction) => unknown }> };
const admin = { id: ADMIN, role: 'official', isSuperAdmin: true };

async function run(method: 'get' | 'post', path: string, o: { user?: { id: string; role: string; isSuperAdmin?: boolean }; params?: Record<string, string>; query?: Record<string, string>; body?: unknown; handler?: Handler } = {}): Promise<Result> {
  const result: Result = { status: 200, body: undefined, queries: [], audits: [], rolledBack: false };
  const answer = (text: string, values: unknown[]) => o.handler?.(text, values) ?? { rows: [], rowCount: 0 };
  const database = {
    query: async (text: string, values: unknown[] = []) => { result.queries.push({ text, values }); return answer(text, values); },
    connect: async () => {
      const pending: Result['audits'] = [];
      return {
        query: async (text: string, values: unknown[] = []) => {
          if (text === AUDIT_INSERT_SQL) { pending.push({ action: String(values[1]), metadata: JSON.parse(String(values[10])) }); return { rows: [], rowCount: 1 }; }
          if (text === 'COMMIT') result.audits.push(...pending.splice(0));
          if (text === 'ROLLBACK') result.rolledBack = true;
          if (/^(BEGIN|COMMIT|ROLLBACK)$/.test(text)) return { rows: [], rowCount: 0 };
          result.queries.push({ text, values });
          return answer(text, values);
        },
        release() {},
      };
    },
  };
  const layer = (createInstituteProfileRouter(database).stack as Array<{ route?: Route }>).find((item) => item.route?.path === path && item.route.methods[method]);
  assert.ok(layer, `${method} ${path} exists`);
  await new Promise<void>((resolve, reject) => {
    const res = { status(code: number) { result.status = code; return res; }, json(value: Record<string, unknown>) { result.body = value; resolve(); return res; }, set() { return res; }, setHeader() { return res; } } as unknown as Response;
    const req = { params: o.params ?? {}, query: o.query ?? {}, body: o.body ?? {}, headers: {}, user: o.user ?? { id: A, role: 'center', isSuperAdmin: false } } as unknown as Request;
    Promise.resolve(layer!.route!.stack.at(-1)!.handle(req, res, (error?: unknown) => (error ? reject(error) : resolve()))).catch(reject);
  });
  return result;
}

const approved = { id: A, login_id: 'ELT-INST-A', account_status: 'approved', display_name: 'Synthetic College', registration_number: 'REG/2021/1', registered_address: 'Synthetic Road, Bhopal',
  contact_email: 'office@synthetic.test', website: null, institutional_status: 'verified', suspended_at: null, institute_type: 'Govt.', state: 'Madhya Pradesh', official_phone: '' };
function world(o: { open?: Record<string, unknown> | null; change?: Record<string, unknown> | null; profile?: Record<string, unknown> } = {}): Handler {
  return (text, values) => {
    if (text === PROFILE_SQL.profile) return { rows: values[0] === A ? [{ ...approved, ...o.profile }] : [] };
    if (text === PROFILE_SQL.openRequest) return { rows: o.open ? [o.open] : [] };
    if (text === PROFILE_SQL.insert) return { rows: [{ id: values[0], request_number: values[2], status: 'pending', created_at: new Date() }] };
    if (text === PROFILE_SQL.lock || text === PROFILE_SQL.lockOwn) return { rows: o.change ? [o.change] : [] };
    if (text === PROFILE_SQL.setStatus) return { rows: o.change && o.change.status === values[1] ? [{ id: values[0], status: values[2] }] : [] };
    return undefined;
  };
}
const pendingChange = (status = 'pending', extra: Record<string, unknown> = {}) => ({
  id: REQ, institute_id: A, request_number: 'PRQ-2026-ABCDEF12', status, fields: ['instituteName', 'officialPhone'],
  current_values: { instituteName: 'Synthetic College', officialPhone: '' }, requested_values: { instituteName: 'Synthetic Post Graduate College', officialPhone: '+91 98765 00000' }, ...extra,
});

test('rules: field validation, unknown fields, unchanged values and titles', () => {
  const current = { instituteName: 'Synthetic College', pinCode: '' };
  assert.deepEqual(rules.validateChanges({ instituteName: 'Synthetic PG College', pinCode: '462001' }, current), { ok: true, values: { instituteName: 'Synthetic PG College', pinCode: '462001' } });
  const bad = rules.validateChanges({ instituteName: 'synthetic college', pinCode: '0123', accountStatus: 'approved', website: 'ftp://x' }, current);
  assert.equal(bad.ok, false);
  assert.deepEqual((bad as { issues: Array<{ field: string }> }).issues.map((i) => i.field).sort(), ['accountStatus', 'instituteName', 'pinCode', 'website']);
  assert.equal(rules.validateChanges({}, current).ok, false);
  assert.equal(rules.requestTitle(['instituteName', 'registrationNumber']), 'Update Organisation Details');
  assert.equal(rules.requestTitle(['instituteName', 'pinCode']), 'Update 2 profile sections');
});

test('submit: strict body, validated fields, snapshot of approved values, one open request, audited and notified, profile untouched', async () => {
  for (const body of [{ changes: { instituteName: 'Synthetic PG College' } }, { changes: { instituteName: 'Synthetic PG College' }, reason: 'short' },
    { changes: { instituteName: 'Synthetic PG College' }, reason: 'Synthetic: renamed by notification', instituteId: B }]) {
    assert.equal((await run('post', '/center/profile/requests', { body, handler: world() })).status, 400, JSON.stringify(body));
  }
  const invalid = await run('post', '/center/profile/requests', { body: { changes: { accountStatus: 'approved' }, reason: 'Synthetic: trying a protected field' }, handler: world() });
  assert.deepEqual([invalid.status, invalid.body?.code, invalid.rolledBack], [400, 'INVALID_CHANGES', true]);
  const open = await run('post', '/center/profile/requests', { body: { changes: { instituteName: 'Synthetic PG College' }, reason: 'Synthetic: renamed by notification' }, handler: world({ open: { id: REQ, status: 'under_review' } }) });
  assert.deepEqual([open.status, open.body?.code], [409, 'OPEN_REQUEST_EXISTS']);

  const ok = await run('post', '/center/profile/requests', { body: { changes: { instituteName: 'Synthetic PG College', officialPhone: '+91 98765 00000' }, reason: 'Synthetic: renamed by notification' }, handler: world() });
  assert.equal(ok.status, 201);
  const insert = ok.queries.find((q) => q.text === PROFILE_SQL.insert)!;
  assert.equal(insert.values[1], A, 'the Institute comes from the session');
  assert.deepEqual(insert.values[3], ['instituteName', 'officialPhone']);
  assert.deepEqual(JSON.parse(String(insert.values[4])), { instituteName: 'Synthetic College', officialPhone: '' });
  assert.match(String(insert.values[2]), rules.PROFILE_REQUEST_NUMBER);
  assert.ok(!ok.queries.some((q) => q.text === APPLY_SQL.users || q.text === APPLY_SQL.identity || /UPDATE users/.test(q.text)), 'a pending request never changes the approved profile');
  assert.deepEqual(ok.audits.map((a) => a.action), ['institution.profile_change_requested']);
  assert.ok(!JSON.stringify(ok.audits).includes('Synthetic PG College'), 'values never enter the audit log');
  assert.ok(ok.queries.some((q) => q.text === PROFILE_SQL.notifySuperAdmins) && ok.queries.some((q) => q.text === PROFILE_SQL.notifyUser && q.values[1] === A));
});

test('isolation: an Institute reads, withdraws and answers only its own requests', async () => {
  const other = await run('get', '/center/profile/requests/:requestId', { params: { requestId: REQ }, user: { id: B, role: 'center' } });
  assert.deepEqual([other.status, other.queries[0].values], [404, [REQ, B]]);
  const list = await run('get', '/center/profile/requests', { user: { id: B, role: 'center' } });
  assert.deepEqual(list.queries[0].values, [B]);
  const withdraw = await run('post', '/center/profile/requests/:requestId/withdraw', { params: { requestId: REQ }, user: { id: B, role: 'center' }, handler: world() });
  assert.deepEqual([withdraw.status, withdraw.queries.find((q) => q.text === PROFILE_SQL.lockOwn)!.values], [404, [REQ, B]]);
  assert.equal((await run('get', '/center/profile/documents/:documentId/content', { params: { documentId: REQ }, user: { id: B, role: 'center' } })).queries[0].values[1], B);
  assert.equal((await run('get', '/center/profile/requests/:requestId', { params: { requestId: 'not-a-uuid' } })).status, 404);
});

test('approve: Super Admin only from pending / under review, refuses stale requests, applies only requested fields, records and notifies', async () => {
  const done = await run('post', '/admin/profile-requests/:requestId/approve', { user: admin, params: { requestId: REQ }, handler: world({ change: pendingChange('approved') }) });
  assert.deepEqual([done.status, done.body?.code, done.audits.length], [409, 'INVALID_TRANSITION', 0], 'cannot approve twice');
  const stale = await run('post', '/admin/profile-requests/:requestId/approve', { user: admin, params: { requestId: REQ }, handler: world({ change: pendingChange(), profile: { display_name: 'Changed Elsewhere' } }) });
  assert.deepEqual([stale.status, stale.body?.code, stale.rolledBack], [409, 'STALE_REQUEST', true]);
  assert.ok(!stale.queries.some((q) => q.text === APPLY_SQL.users));
  assert.equal((await run('post', '/admin/profile-requests/:requestId/approve', { user: admin, params: { requestId: REQ }, body: { force: true }, handler: world({ change: pendingChange() }) })).status, 400);

  const ok = await run('post', '/admin/profile-requests/:requestId/approve', { user: admin, params: { requestId: REQ }, handler: world({ change: pendingChange('under_review') }) });
  assert.deepEqual([ok.status, ok.body?.status], [200, 'approved']);
  const users = ok.queries.find((q) => q.text === APPLY_SQL.users)!;
  assert.deepEqual(users.values, [A, 'Synthetic Post Graduate College', null, null, null, null], 'only the requested user field');
  const identity = ok.queries.find((q) => q.text === APPLY_SQL.identity)!;
  assert.equal(identity.values.filter((v) => v !== null).length, 3, 'institute, request and the one identity field');
  const order = ok.queries.map((q) => q.text);
  assert.ok(order.indexOf(PROFILE_SQL.lockUser) < order.indexOf(APPLY_SQL.users), 'the profile is locked before it is changed');
  assert.deepEqual(ok.audits.map((a) => [a.action, a.metadata.decision]), [['institution.profile_change_decided', 'approved']]);
  assert.ok(ok.queries.some((q) => q.text === PROFILE_SQL.notifyUser && q.values[1] === A && q.values[2] === 'profile_request.approved'));
});

test('reject needs a reason and leaves the profile unchanged; clarification round trip; withdraw rules', async () => {
  assert.equal((await run('post', '/admin/profile-requests/:requestId/reject', { user: admin, params: { requestId: REQ }, body: {}, handler: world({ change: pendingChange() }) })).status, 400);
  const rejected = await run('post', '/admin/profile-requests/:requestId/reject', { user: admin, params: { requestId: REQ }, body: { reason: 'Synthetic: notification not attached' }, handler: world({ change: pendingChange() }) });
  assert.deepEqual([rejected.status, rejected.body?.status], [200, 'rejected']);
  assert.ok(!rejected.queries.some((q) => q.text === APPLY_SQL.users || q.text === APPLY_SQL.identity));
  assert.equal(rejected.queries.find((q) => q.text === PROFILE_SQL.setStatus)!.values[4], 'Synthetic: notification not attached');

  const clarify = await run('post', '/admin/profile-requests/:requestId/clarify', { user: admin, params: { requestId: REQ }, body: { message: 'Synthetic: please attach the notification' }, handler: world({ change: pendingChange('under_review') }) });
  assert.deepEqual([clarify.status, clarify.body?.status], [200, 'clarification_required']);
  const respondWrong = await run('post', '/center/profile/requests/:requestId/respond', { params: { requestId: REQ }, body: { message: 'Synthetic: attached now' }, handler: world({ change: pendingChange('pending') }) });
  assert.deepEqual([respondWrong.status, respondWrong.body?.code], [409, 'INVALID_TRANSITION']);
  const respond = await run('post', '/center/profile/requests/:requestId/respond', { params: { requestId: REQ }, body: { message: 'Synthetic: notification attached now' },
    handler: (text, values) => (text === PROFILE_SQL.respond ? { rows: [{ id: REQ, status: 'pending' }] } : text.startsWith('SELECT reason') ? { rows: [{ reason: 'Synthetic: renamed by notification' }] } : world({ change: pendingChange('clarification_required') })(text, values)) });
  assert.deepEqual([respond.status, respond.body?.status], [200, 'pending']);
  assert.equal((await run('post', '/center/profile/requests/:requestId/withdraw', { params: { requestId: REQ }, handler: world({ change: pendingChange('under_review') }) })).body?.code, 'INVALID_TRANSITION');
  assert.equal((await run('post', '/center/profile/requests/:requestId/withdraw', { params: { requestId: REQ }, handler: world({ change: pendingChange('pending') }) })).body?.status, 'withdrawn');
});

test('applyApprovedChanges writes only the requested columns (others keep their values)', async () => {
  const calls: Array<{ text: string; values: unknown[] }> = [];
  const client = { query: async (text: string, values: unknown[] = []) => { calls.push({ text, values }); return { rows: [] }; } };
  await applyApprovedChanges(client, A, REQ, { pinCode: '462001' });
  assert.deepEqual(calls.map((c) => c.text), [APPLY_SQL.identity]);
  assert.equal(calls[0].values.filter((v) => v !== null).length, 3);
  calls.length = 0;
  await applyApprovedChanges(client, A, REQ, { website: '' });
  assert.deepEqual([calls.map((c) => c.text), calls[0].values.at(-1)], [[APPLY_SQL.users], ''], 'an empty website clears it (NULLIF)');
});

test('guards and notifications: Super Admin on every admin route; notifications read only the caller\'s own', async () => {
  const router = createInstituteProfileRouter({ query: async () => ({ rows: [] }), connect: async () => ({ query: async () => ({ rows: [] }), release() {} }) });
  for (const layer of router.stack as Array<{ route?: Route }>) {
    const names = layer.route!.stack.map((s) => s.name);
    assert.equal(names[0], 'requireAuth', layer.route!.path);
    if (layer.route!.path.startsWith('/admin/')) assert.ok(names.includes('requireSuperAdmin'), layer.route!.path);
  }
  const mine = await run('get', '/notifications', { user: { id: B, role: 'center' } });
  assert.ok(mine.queries.every((q) => q.values[0] === B));
  const read = await run('post', '/notifications/read', { user: { id: B, role: 'center' }, body: { ids: ['n1'] } });
  assert.deepEqual(read.queries[0].values, [B, ['n1']]);
  assert.equal((await run('post', '/notifications/read', { body: { recipient: A } })).status, 400);
});
