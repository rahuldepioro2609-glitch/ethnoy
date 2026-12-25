// Staff & Roles owner routes (server/organizationStaffOwner.ts). No real database: the shared pool is replaced with
// a scripted fake. Synthetic data only.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { NextFunction, Request, Response } from 'express';

process.env.DATABASE_URL ??= 'postgresql://127.0.0.1:9/workspace_unit_tests';

const [{ createOrgStaffOwnerRouter, STAFF_OWNER_SQL, MANAGEMENT_ACTIONS }, { pool }, { requireAuth, requireRoles }, { hashInvitationCode }] = await Promise.all([
  import('./organizationStaffOwner.js'), import('./db.js'), import('./auth.js'), import('./organizationStaff.js'),
]);

const ORG = 'synthetic-institute-a';
const MEMBER = '00000000-0000-4000-8000-00000000f001';
const DEPT = '00000000-0000-4000-8000-00000000f101';
const DEPT2 = '00000000-0000-4000-8000-00000000f102';
const ROLE = '00000000-0000-4000-8000-00000000f201';
type Handler = (text: string, values: unknown[]) => { rows: Record<string, unknown>[]; rowCount?: number } | undefined;
const mutable = pool as unknown as { query: (text: string, values?: unknown[]) => Promise<unknown>; connect: () => Promise<unknown> };
const original = { query: mutable.query, connect: mutable.connect };
type Route = { path: string; methods: Record<string, boolean>; stack: Array<{ handle: (req: Request, res: Response, next: NextFunction) => unknown }> };
interface Result { status: number; body: Record<string, unknown> | undefined; sent?: string; queries: Array<{ text: string; values: unknown[] }>; audits: Array<{ action: string; target: unknown; details: Record<string, unknown> }> }

async function run(method: 'get' | 'post' | 'patch', path: string, o: { query?: Record<string, string>; params?: Record<string, string>; body?: unknown; handler?: Handler } = {}): Promise<Result> {
  const result: Result = { status: 200, body: undefined, queries: [], audits: [] };
  const answer = (text: string, values: unknown[]) => o.handler?.(text, values) ?? { rows: [], rowCount: 0 };
  mutable.query = async (text: string, values: unknown[] = []) => { result.queries.push({ text, values }); return answer(text, values); };
  mutable.connect = async () => {
    const pending: Result['audits'] = [];
    return {
      query: async (text: string, values: unknown[] = []) => {
        if (text === STAFF_OWNER_SQL.audit) { pending.push({ action: String(values[2]), target: values[3], details: JSON.parse(String(values[4])) }); return { rows: [], rowCount: 1 }; }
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
    const layer = (createOrgStaffOwnerRouter().stack as Array<{ route?: Route }>).find((item) => item.route?.path === path && item.route.methods[method]);
    assert.ok(layer, `${method} ${path} exists`);
    await new Promise<void>((resolve, reject) => {
      const res = {
        status(code: number) { result.status = code; return res; }, json(value: Record<string, unknown>) { result.body = value; resolve(); return res; },
        set() { return res; }, setHeader() { return res; }, send(value: string) { result.sent = String(value); resolve(); return res; },
      } as unknown as Response;
      const req = { params: o.params ?? {}, query: o.query ?? {}, body: o.body ?? {}, user: { id: ORG, role: 'center', isSuperAdmin: false } } as unknown as Request;
      Promise.resolve(layer!.route!.stack.at(-1)!.handle(req, res, (error?: unknown) => (error ? reject(error) : resolve()))).catch(reject);
    });
    return result;
  } finally {
    mutable.query = original.query;
    mutable.connect = original.connect;
  }
}
const writes = (r: Result) => r.queries.filter((q) => /^\s*(INSERT|UPDATE|DELETE)/i.test(q.text));
const member = (o: Record<string, unknown> = {}): Handler => (text, values) => {
  if (text === STAFF_OWNER_SQL.lockMember) return { rows: [{ id: MEMBER, status: 'active', version: 4, accepted: true, staff_id: 'STF-001', ...o }] };
  if (text === STAFF_OWNER_SQL.member) return { rows: [{ id: MEMBER, email: 'old@example.invalid', mobile: '9826012345', department_id: null, designation: '', status: 'active', roles: [], custom_roles: [], ...o }] };
  if (([STAFF_OWNER_SQL.suspend, STAFF_OWNER_SQL.reactivate, STAFF_OWNER_SQL.remove, STAFF_OWNER_SQL.editMember] as string[]).includes(text)) return { rows: values[2] === 4 ? [{ id: MEMBER, version: 5 }] : [] };
  if (text === STAFF_OWNER_SQL.activeDepartment) return { rows: values[0] === DEPT ? [{ id: DEPT }] : [] };
  if (text === STAFF_OWNER_SQL.revokeOpen) return { rows: (o.open as number) ? [{ id: 'old' }] : [] };
  if (text === STAFF_OWNER_SQL.insertInvitation) return { rows: [{ id: values[0], expires_at: values[4] }] };
  return undefined;
};

test('every owner route needs the Institute (center) account; staff sessions and other roles never reach them', () => {
  const routes = (createOrgStaffOwnerRouter().stack as Array<{ route?: Route }>).filter((item) => item.route);
  assert.equal(routes.length, 17);
  for (const { route } of routes) {
    assert.match(route!.path, /^\/center\/staff\//);
    assert.equal(route!.stack[0].handle, requireAuth, route!.path);
    assert.equal(String(route!.stack[1].handle), String(requireRoles('center')), route!.path);
  }
  assert.ok(MANAGEMENT_ACTIONS.every((action) => !action.startsWith('auth.')), 'sign-in events stay out of the owner view');
});

test('directory: scoped to the owner organization, searchable by Staff ID, name, email and mobile; mobile masked', async () => {
  const handler: Handler = (text) => (text === STAFF_OWNER_SQL.directory ? { rows: [{ id: MEMBER, staff_id: 'STF-001', mobile: '9826012345', email: 'a@example.invalid', roles: ['viewer'], custom_roles: [] }] } : text === STAFF_OWNER_SQL.directoryTotal ? { rows: [{ total: 1 }] } : undefined);
  const list = await run('get', '/center/staff/directory', { query: { search: '98260 12345', status: 'active', role: 'viewer', departmentId: DEPT, page: '2', pageSize: '25' }, handler });
  assert.deepEqual(list.queries.find((q) => q.text === STAFF_OWNER_SQL.directory)!.values, [ORG, '%9826012345%', DEPT, 'viewer', null, 'active', 25, 25]);
  assert.equal((list.body?.members as Array<{ mobile: string }>)[0].mobile, '98260*****');
  const custom = await run('get', '/center/staff/directory', { query: { role: `custom:${ROLE}`, search: '50%_x' }, handler });
  assert.deepEqual(custom.queries[0].values.slice(1, 6), ['%50\\%\\_x%', null, null, ROLE, 'current']);
  for (const query of <Array<Record<string, string>>>[{ status: 'deleted' }, { pageSize: '500' }, { role: 'super_admin' }, { orgId: 'other' }]) assert.equal((await run('get', '/center/staff/directory', { query })).status, 400, JSON.stringify(query));
  assert.match(STAFF_OWNER_SQL.directory, /WHERE m\.organization_id = \$1/);
});

test('suspend, reactivate and remove: owner only, reason required, compare-and-set, sessions ended, audited', async () => {
  const suspended = await run('post', '/center/staff/members/:id/status', { params: { id: MEMBER }, body: { action: 'suspend', reason: 'On leave pending inquiry', expectedVersion: 4 }, handler: member() });
  assert.equal(suspended.status, 200);
  assert.deepEqual(suspended.queries.map((q) => q.text), [STAFF_OWNER_SQL.lockMember, STAFF_OWNER_SQL.suspend, STAFF_OWNER_SQL.endSessions]);
  assert.deepEqual(suspended.queries[1].values, [MEMBER, ORG, 4, 'On leave pending inquiry']);
  assert.deepEqual(suspended.audits.map((a) => [a.action, a.details.from]), [['member.suspended', 'active']]);
  assert.equal((await run('post', '/center/staff/members/:id/status', { params: { id: MEMBER }, body: { action: 'suspend', reason: 'no', expectedVersion: 4 }, handler: member() })).body?.code, 'REASON_REQUIRED');
  const stale = await run('post', '/center/staff/members/:id/status', { params: { id: MEMBER }, body: { action: 'suspend', reason: 'Synthetic reason', expectedVersion: 3 }, handler: member() });
  assert.deepEqual([stale.status, stale.body?.code], [409, 'STATUS_CONFLICT']);
  assert.deepEqual(stale.audits, []);
  const back = await run('post', '/center/staff/members/:id/status', { params: { id: MEMBER }, body: { action: 'reactivate', expectedVersion: 4 }, handler: member({ status: 'suspended' }) });
  assert.equal(back.status, 200);
  assert.match(STAFF_OWNER_SQL.reactivate, /activated_at IS NOT NULL AND verified_at IS NOT NULL/, 'reactivation never skips Q115 activation');
  const removed = await run('post', '/center/staff/members/:id/status', { params: { id: MEMBER }, body: { action: 'remove', reason: 'Left the institute', expectedVersion: 4 }, handler: member() });
  assert.deepEqual(removed.queries.map((q) => q.text).slice(1), [STAFF_OWNER_SQL.remove, STAFF_OWNER_SQL.endSessions, STAFF_OWNER_SQL.revokeOpen, STAFF_OWNER_SQL.clearDepartmentHead]);
  assert.equal((await run('post', '/center/staff/members/:id/status', { params: { id: MEMBER }, body: { action: 'activate', expectedVersion: 4 } })).status, 400, 'first activation is not an owner action (Q115)');
  assert.equal((await run('post', '/center/staff/members/:id/status', { params: { id: MEMBER }, body: { action: 'suspend', reason: 'Synthetic reason', expectedVersion: 4 }, handler: () => ({ rows: [] }) })).status, 404, "another organization's member is not found");
});

test('edit details: own active department only, compare-and-set, changed field names audited (no values)', async () => {
  const ok = await run('patch', '/center/staff/members/:id', { params: { id: MEMBER }, body: { email: 'New@Example.invalid', mobile: '+91 98260 99999', departmentId: DEPT, designation: 'Exam Coordinator', expectedVersion: 4 }, handler: member() });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  assert.deepEqual(ok.queries.find((q) => q.text === STAFF_OWNER_SQL.editMember)!.values, [MEMBER, ORG, 4, 'new@example.invalid', '9826099999', DEPT, 'Exam Coordinator']);
  assert.deepEqual(ok.audits[0].details.fields, ['email', 'mobile', 'department_id', 'designation']);
  assert.equal(JSON.stringify(ok.audits).includes('9826099999'), false, 'no contact values in the audit details');
  assert.equal((await run('patch', '/center/staff/members/:id', { params: { id: MEMBER }, body: { email: '', mobile: '', departmentId: DEPT2, designation: '', expectedVersion: 4 }, handler: member() })).status, 404);
  for (const body of [{ email: 'bad', mobile: '', departmentId: null, designation: '', expectedVersion: 4 }, { email: '', mobile: '12345', departmentId: null, designation: '', expectedVersion: 4 }, { email: '', mobile: '', departmentId: null, designation: '', expectedVersion: 4, displayName: 'x' }]) {
    assert.equal((await run('patch', '/center/staff/members/:id', { params: { id: MEMBER }, body, handler: member() })).status, 400, JSON.stringify(body));
  }
  const dup = await run('patch', '/center/staff/members/:id', { params: { id: MEMBER }, body: { email: 'x@example.invalid', mobile: '', departmentId: null, designation: '', expectedVersion: 4 }, handler: (text, v) => { if (text === STAFF_OWNER_SQL.editMember) throw Object.assign(new Error('dup'), { code: '23505', constraint: 'org_staff_members_email_idx' }); return member()(text, v); } });
  assert.deepEqual([dup.status, dup.body?.error], [409, 'A staff member with this email already exists in your organization.']);
});

test('invitations: resend replaces the open code with a new hashed one shown once; revoke needs an open one; only before acceptance', async () => {
  const resent = await run('post', '/center/staff/members/:id/invitation/:action', { params: { id: MEMBER, action: 'resend' }, handler: member({ status: 'invited', accepted: false, open: 1 }) });
  assert.equal(resent.status, 201);
  const code = String(resent.body?.invitationCode);
  assert.match(code, /^[A-Za-z0-9_-]{43}$/);
  const insert = resent.queries.find((q) => q.text === STAFF_OWNER_SQL.insertInvitation)!.values;
  assert.equal(insert[3], hashInvitationCode(code), 'only the hash is stored');
  assert.ok(Math.abs(new Date(String(insert[4])).getTime() - Date.now() - 72 * 3_600_000) < 60_000, '72-hour expiry');
  assert.deepEqual(resent.body?.delivery, { sent: false, method: 'manual', reason: 'No email or SMS service is approved for staff invitations. Give this code to the staff member yourself.' });
  assert.equal(JSON.stringify(resent.audits).includes(code), false, 'the code is never written to the audit log');
  assert.deepEqual(resent.audits.map((a) => [a.action, a.details.replaced]), [['invitation.resent', 1]]);
  const revoked = await run('post', '/center/staff/members/:id/invitation/:action', { params: { id: MEMBER, action: 'revoke' }, handler: member({ status: 'invited', accepted: false, open: 1 }) });
  assert.deepEqual([revoked.status, revoked.audits[0].action], [200, 'invitation.revoked']);
  assert.equal((await run('post', '/center/staff/members/:id/invitation/:action', { params: { id: MEMBER, action: 'revoke' }, handler: member({ status: 'invited', accepted: false, open: 0 }) })).body?.code, 'NO_OPEN_INVITATION');
  const accepted = await run('post', '/center/staff/members/:id/invitation/:action', { params: { id: MEMBER, action: 'resend' }, handler: member({ status: 'invited', accepted: true }) });
  assert.equal(accepted.body?.code, 'NOT_AWAITING_ACCEPTANCE');
  assert.deepEqual(writes(accepted), []);
  assert.equal((await run('post', '/center/staff/members/:id/invitation/:action', { params: { id: MEMBER, action: 'extend' } })).status, 404);
});

test('custom roles: catalogue permissions only (no Super Admin, money or staff-management powers), names unique, archive refused while held', async () => {
  for (const permissions of [[], ['staff.manage'], ['payments.credit'], ['results.publish'], ['questions.view', 'questions.view'], ['super_admin.all']]) {
    const refused = await run('post', '/center/staff/roles', { body: { name: 'Synthetic role', permissions } });
    assert.equal(refused.status, 400, permissions.join());
    assert.deepEqual(writes(refused), []);
  }
  const created = await run('post', '/center/staff/roles', { body: { name: 'Exam desk', description: 'Synthetic', permissions: ['exams.view', 'exams.manage', 'admit_cards.view'] }, handler: (text, values) => (text === STAFF_OWNER_SQL.insertRole ? { rows: [{ id: values[0], name: values[2] }] } : undefined) });
  assert.equal(created.status, 201);
  assert.deepEqual(created.queries[0].values.slice(1), [ORG, 'Exam desk', 'Synthetic', ['exams.view', 'exams.manage', 'admit_cards.view']]);
  assert.equal((await run('post', '/center/staff/roles', { body: { name: 'Finance viewer', permissions: ['payments.view'] } })).body?.code, 'DUPLICATE', 'built-in names are taken');
  const roleHandler = (assigned: number): Handler => (text, values) => (text === STAFF_OWNER_SQL.lockRole ? { rows: [{ id: ROLE, permissions: ['exams.view'], status: 'active', version: 2 }] } : text === STAFF_OWNER_SQL.roleAssignments ? { rows: [{ n: assigned }] } : text === STAFF_OWNER_SQL.editRole || text === STAFF_OWNER_SQL.roleStatus ? { rows: values[2] === 2 ? [{ id: ROLE }] : [] } : undefined);
  const edited = await run('patch', '/center/staff/roles/:id', { params: { id: ROLE }, body: { name: 'Exam desk', permissions: ['exams.view', 'reports.view'], expectedVersion: 2 }, handler: roleHandler(0) });
  assert.deepEqual([edited.audits[0].details.added, edited.audits[0].details.removed], [['reports.view'], []]);
  assert.equal((await run('patch', '/center/staff/roles/:id', { params: { id: ROLE }, body: { name: 'Exam desk', permissions: ['exams.view'], expectedVersion: 1 }, handler: roleHandler(0) })).body?.code, 'ROLE_CHANGED');
  const inUse = await run('post', '/center/staff/roles/:id/status', { params: { id: ROLE }, body: { status: 'archived', expectedVersion: 2 }, handler: roleHandler(3) });
  assert.deepEqual([inUse.body?.code, inUse.body?.members], ['ROLE_IN_USE', 3]);
  assert.equal((await run('post', '/center/staff/roles/:id/status', { params: { id: ROLE }, body: { status: 'archived', expectedVersion: 2 }, handler: roleHandler(0) })).status, 200);
});

test('departments: own heads only; deactivating one with staff needs a reassignment, which moves them in the same transaction', async () => {
  const deptHandler = (members: number): Handler => (text, values) => {
    if (text === STAFF_OWNER_SQL.lockDepartment) return { rows: [{ id: DEPT, status: 'active', version: 1 }] };
    if (text === STAFF_OWNER_SQL.departmentMembers) return { rows: [{ n: members }] };
    if (text === STAFF_OWNER_SQL.activeDepartment) return { rows: values[0] === DEPT2 ? [{ id: DEPT2 }] : [] };
    if (text === STAFF_OWNER_SQL.moveDepartment) return { rows: Array.from({ length: members }, (_, i) => ({ id: `m${i}` })) };
    if (text === STAFF_OWNER_SQL.departmentStatus) return { rows: [{ id: DEPT, status: values[3] }] };
    if (text === STAFF_OWNER_SQL.headCandidate) return { rows: values[0] === MEMBER ? [{ id: MEMBER }] : [] };
    if (text === STAFF_OWNER_SQL.insertDepartment) return { rows: [{ id: values[0] }] };
    return undefined;
  };
  const inUse = await run('post', '/center/staff/departments/:id/status', { params: { id: DEPT }, body: { status: 'inactive', expectedVersion: 1 }, handler: deptHandler(2) });
  assert.deepEqual([inUse.status, inUse.body?.code, inUse.body?.members], [409, 'DEPARTMENT_IN_USE', 2]);
  assert.deepEqual(writes(inUse), []);
  const moved = await run('post', '/center/staff/departments/:id/status', { params: { id: DEPT }, body: { status: 'inactive', expectedVersion: 1, reassignTo: DEPT2 }, handler: deptHandler(2) });
  assert.equal(moved.body?.moved, 2);
  assert.deepEqual(moved.queries.find((q) => q.text === STAFF_OWNER_SQL.moveDepartment)!.values, [DEPT, ORG, DEPT2]);
  const unassigned = await run('post', '/center/staff/departments/:id/status', { params: { id: DEPT }, body: { status: 'inactive', expectedVersion: 1, reassignTo: null }, handler: deptHandler(1) });
  assert.equal(unassigned.queries.find((q) => q.text === STAFF_OWNER_SQL.moveDepartment)!.values[2], null);
  assert.equal((await run('post', '/center/staff/departments/:id/status', { params: { id: DEPT }, body: { status: 'inactive', expectedVersion: 1, reassignTo: DEPT }, handler: deptHandler(1) })).status, 400);
  assert.equal((await run('post', '/center/staff/departments', { body: { name: 'Examination', headMemberId: '00000000-0000-4000-8000-00000000ffff' }, handler: deptHandler(0) })).status, 404, 'a head from another organization is refused');
  const created = await run('post', '/center/staff/departments', { body: { name: 'Examination', headMemberId: MEMBER }, handler: deptHandler(0) });
  assert.equal(created.status, 201);
  assert.deepEqual(created.audits.map((a) => a.action), ['department.created']);
});

test('activity and export: own organization only, management events only; the export is recorded first and formula-safe with masked mobiles', async () => {
  const activity = await run('get', '/center/staff/activity', { query: { memberId: MEMBER } });
  assert.deepEqual(activity.queries[0].values.slice(0, 3), [ORG, [...MANAGEMENT_ACTIONS], MEMBER]);
  assert.equal((await run('get', '/center/staff/activity', { query: { organizationId: 'x' } })).status, 400);
  const exported = await run('get', '/center/staff/export', { handler: (text) => (text === STAFF_OWNER_SQL.exportRows ? { rows: [{ staff_id: 'STF-1', display_name: '=HYPERLINK("x")', email: '', mobile: '9826012345', department_name: null, designation: '', roles: ['viewer'], custom_roles: [{ name: 'Exam desk' }], status: 'invited', activated_at: null }] } : undefined) });
  assert.match(String(exported.sent), /"'=HYPERLINK\(""x""\)"/);
  assert.match(String(exported.sent), /98260\*\*\*\*\*/);
  assert.doesNotMatch(String(exported.sent), /9826012345/);
  assert.deepEqual(exported.audits.map((a) => [a.action, a.details]), [['members.exported', { rowCount: 1 }]]);
});
