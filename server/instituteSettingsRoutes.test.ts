// Institute Settings & Support routes (server/instituteSettings.ts): overview assembly, tenant isolation, compliance,
// certificates (authorization, public check), support tickets (creation, replies, status, isolation), support
// settings. Fake database only; synthetic data only.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { NextFunction, Request, Response } from 'express';

process.env.DATABASE_URL ??= 'postgresql://127.0.0.1:9/settings_unit_tests';

const [{ createInstituteSettingsRouter, SETTINGS_SQL, loadSettingsOverview, newCertificateCode, newTicketCode }, { AUDIT_INSERT_SQL }, rules] = await Promise.all([
  import('./instituteSettings.js'), import('./audit.js'), import('../src/utils/instituteSettings.js'),
]);

const A = 'synthetic-institute-a';
const B = 'synthetic-institute-b';
const ADMIN = 'synthetic-super-admin';
const TICKET = '00000000-0000-4000-8000-00000000a001';
const CERT = '00000000-0000-4000-8000-00000000c001';
const NOW = new Date('2026-11-29T06:00:00Z');
type Rows = { rows: Record<string, unknown>[]; rowCount?: number };
type Handler = (text: string, values: unknown[]) => Rows | undefined;
interface Result { status: number; body: Record<string, unknown> | undefined; queries: Array<{ text: string; values: unknown[] }>; audits: Array<{ action: string; org: unknown; metadata: Record<string, unknown> }>; rolledBack: boolean }
type Route = { path: string; methods: Record<string, boolean>; stack: Array<{ name: string; handle: (req: Request, res: Response, next: NextFunction) => unknown }> };

async function run(method: 'get' | 'post' | 'put', path: string, o: { user?: { id: string; role: string; isSuperAdmin?: boolean }; params?: Record<string, string>; query?: Record<string, string>; body?: unknown; handler?: Handler } = {}): Promise<Result> {
  const result: Result = { status: 200, body: undefined, queries: [], audits: [], rolledBack: false };
  const answer = (text: string, values: unknown[]) => o.handler?.(text, values) ?? { rows: [], rowCount: 0 };
  const database = {
    query: async (text: string, values: unknown[] = []) => { result.queries.push({ text, values }); return answer(text, values); },
    connect: async () => {
      const pending: Result['audits'] = [];
      return {
        query: async (text: string, values: unknown[] = []) => {
          if (text === AUDIT_INSERT_SQL) { pending.push({ action: String(values[1]), org: values[7], metadata: JSON.parse(String(values[10])) }); return { rows: [], rowCount: 1 }; }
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
  const router = createInstituteSettingsRouter(database, { now: () => NOW });
  const layer = (router.stack as Array<{ route?: Route }>).find((item) => item.route?.path === path && item.route.methods[method]);
  assert.ok(layer, `${method} ${path} exists`);
  await new Promise<void>((resolve, reject) => {
    const res = { status(code: number) { result.status = code; return res; }, json(value: Record<string, unknown>) { result.body = value; resolve(); return res; }, set() { return res; }, setHeader() { return res; } } as unknown as Response;
    const req = { params: o.params ?? {}, query: o.query ?? {}, body: o.body ?? {}, headers: {}, user: o.user ?? { id: A, role: 'center', isSuperAdmin: false } } as unknown as Request;
    Promise.resolve(layer!.route!.stack.at(-1)!.handle(req, res, (error?: unknown) => (error ? reject(error) : resolve()))).catch(reject);
  });
  return result;
}
const admin = { id: ADMIN, role: 'official', isSuperAdmin: true };
const guardNames = (path: string, method: string) => {
  const router = createInstituteSettingsRouter({ query: async () => ({ rows: [] }), connect: async () => ({ query: async () => ({ rows: [] }), release() {} }) });
  const layer = (router.stack as Array<{ route?: Route }>).find((item) => item.route?.path === path && item.route.methods[method]);
  return layer!.route!.stack.map((s) => s.name);
};

function overviewWorld(o: { institutional?: string; suspended?: boolean; docs?: Record<string, unknown>[]; certs?: Record<string, unknown>[]; compliance?: Record<string, unknown>[] } = {}): Handler {
  return (text, values) => {
    if (text === SETTINGS_SQL.institute) return { rows: values[0] === A ? [{ id: A, login_id: 'ELT-INST-A', display_name: 'Synthetic Institute A', created_at: new Date('2026-01-10T05:00:00Z'), account_status: 'approved', institutional_status: o.institutional ?? 'pending', institutional_decided_at: o.institutional ? new Date('2026-11-20T06:00:00Z') : null, suspended_at: o.suspended ? new Date() : null, mobile_destination: '9876543210', mobile_verified_at: new Date(), email_destination: 'principal@synthetic.test', email_verified_at: null, registration_number: 'REG/1', institute_type: null }] : [] };
    if (text === SETTINGS_SQL.documents) return { rows: values[0] === A ? o.docs ?? [] : [] };
    if (text === SETTINGS_SQL.certificates) return { rows: o.certs ?? [] };
    if (text === SETTINGS_SQL.compliance) return { rows: o.compliance ?? [] };
    if (text === SETTINGS_SQL.firstDecision) return { rows: [{ first_decided_at: null }] };
    return undefined;
  };
}
const version = (category: string, n: number, decision: string | null, extra: Record<string, unknown> = {}) => ({
  document_id: `doc-${category}`, category, version_id: `v-${category}-${n}`, version_number: n, detected_media_type: 'application/pdf', file_size_bytes: 2048,
  uploaded_at: new Date('2026-11-10T06:00:00Z'), decision, valid_till: null, decision_reason: decision === 'rejected' ? 'Synthetic reason: blurred scan' : 'ok', decided_at: decision ? new Date('2026-11-15T06:00:00Z') : null, ...extra,
});

test('rules: document, compliance and certificate statuses derive from records only', () => {
  const today = '2026-11-29';
  assert.equal(rules.documentStatus(false, null, today), 'not_uploaded');
  assert.equal(rules.documentStatus(true, null, today), 'submitted');
  assert.equal(rules.documentStatus(true, { decision: 'under_review' }, today), 'under_review');
  assert.equal(rules.documentStatus(true, { decision: 'verified', validTill: '2026-11-28' }, today), 'expired');
  assert.equal(rules.documentStatus(true, { decision: 'verified', validTill: '2026-11-29' }, today), 'verified');
  assert.equal(rules.documentStatus(true, { decision: 'rejected' }, today), 'rejected');
  assert.deepEqual(rules.allowedDocumentDecisions(null), ['under_review', 'verified', 'rejected']);
  assert.deepEqual(rules.allowedDocumentDecisions('under_review'), ['verified', 'rejected']);
  assert.deepEqual(rules.allowedDocumentDecisions('verified'), []);
  assert.deepEqual(rules.allowedDocumentDecisions('rejected'), []);
  assert.equal(rules.complianceStatus(null, today), 'not_assessed');
  assert.equal(rules.complianceStatus({ status: 'approved', validTill: '2026-01-01' }, today), 'expired');
  assert.equal(rules.overallCompliance(['not_assessed', 'not_assessed']), 'not_assessed');
  assert.equal(rules.overallCompliance(['compliant', 'approved']), 'compliant');
  assert.equal(rules.overallCompliance(['compliant', 'pending']), 'in_progress');
  assert.equal(rules.overallCompliance(['compliant', 'expired']), 'action_required');
  assert.equal(rules.certificateStatus({ status: 'valid', validTill: '2026-11-28' }, today), 'expired');
  assert.equal(rules.certificateStatus({ status: 'revoked', validTill: '2030-01-01' }, today), 'revoked');
  assert.equal(rules.statusAfterInstituteReply('waiting_for_institute'), 'open');
  assert.equal(rules.statusAfterInstituteReply('resolved'), 'open');
  assert.equal(rules.statusAfterInstituteReply('in_progress'), 'in_progress');
  assert.equal(rules.istToday(new Date('2026-03-31T18:45:00Z')), '2026-04-01');
  assert.match(newCertificateCode(NOW), rules.CERTIFICATE_CODE_PATTERN);
  assert.match(newTicketCode(NOW), /^SUP-2611-[0-9A-F]{8}$/);
});

test('overview: six documents and three identity images from real versions; nothing verified or certified without records', async () => {
  const empty = await run('get', '/center/settings/overview', { handler: overviewWorld() });
  assert.equal(empty.status, 200);
  const docs = empty.body!.documents as Array<{ category: string; status: string }>;
  assert.deepEqual(docs.map((d) => d.category), [...rules.WORKSPACE_DOCUMENT_CATEGORIES]);
  assert.ok(docs.every((d) => d.status === 'not_uploaded'));
  assert.equal((empty.body!.identityAssets as unknown[]).length, 3);
  assert.deepEqual(empty.body!.certificates, []);
  const verification = empty.body!.verification as { status: string; verificationId: string | null; timeline: Array<{ key: string; done: boolean }> };
  assert.deepEqual([verification.status, verification.verificationId], ['pending', null]);
  assert.deepEqual(verification.timeline.map((s) => s.done), [true, false, false, false, false]);
  assert.equal((empty.body!.compliance as { overall: string }).overall, 'not_assessed');
  const contacts = empty.body!.contacts as { mobile: { destination: string }; email: { destination: string } };
  assert.ok(!contacts.mobile.destination.includes('98765432'), 'mobile masked');
  assert.ok(!contacts.email.destination.startsWith('principal@'), 'email masked');
  assert.ok(empty.queries.every((q) => q.values.length === 0 || q.values[0] === A), 'every query is scoped to the signed-in institute');

  const full = await run('get', '/center/settings/overview', {
    handler: overviewWorld({
      institutional: 'verified',
      docs: [version('PAN Card', 2, 'rejected'), version('PAN Card', 1, 'verified'), version('Address Proof', 1, 'verified', { valid_till: '2026-10-01' }), version('Registration Certificate', 1, null)],
      certs: [{ id: CERT, certificate_code: 'ELT-CERT-2026-ABCDEF0123', status: 'valid', issued_at: new Date('2026-11-21T06:00:00Z'), valid_till: '2027-11-20' }],
      compliance: [{ category: 'data_privacy', status: 'compliant', valid_till: '2027-01-01', reason: 'Synthetic review', decided_at: new Date() }],
    }),
  });
  const cards = new Map((full.body!.documents as Array<{ category: string; status: string; versionCount: number; rejectionReason: string | null }>).map((d) => [d.category, d]));
  assert.deepEqual([cards.get('PAN Card')!.status, cards.get('PAN Card')!.versionCount, cards.get('PAN Card')!.rejectionReason], ['rejected', 2, 'Synthetic reason: blurred scan'], 'latest version decides; history kept');
  assert.equal(cards.get('Address Proof')!.status, 'expired');
  assert.equal(cards.get('Registration Certificate')!.status, 'submitted');
  const v = full.body!.verification as { status: string; verificationId: string };
  assert.deepEqual([v.status, v.verificationId], ['verified', 'ELT-CERT-2026-ABCDEF0123']);
  assert.equal((full.body!.compliance as { overall: string }).overall, 'in_progress');

  const suspended = await run('get', '/center/settings/overview', { handler: overviewWorld({ institutional: 'verified', suspended: true }) });
  assert.equal((suspended.body!.verification as { status: string }).status, 'suspended');
  await assert.rejects(loadSettingsOverview({ query: async () => ({ rows: [] }) }, B, NOW), /Institute not found/);
});

test('isolation: document history, compliance history, certificates and tickets are looked up with the session institute', async () => {
  const history = await run('get', '/center/settings/documents/:documentId/history', { params: { documentId: TICKET }, user: { id: B, role: 'center' } });
  assert.deepEqual([history.status, history.queries[0].values], [404, [TICKET, B]]);
  assert.equal((await run('get', '/center/settings/documents/:documentId/history', { params: { documentId: '../x' } })).status, 404);
  const compliance = await run('get', '/center/settings/compliance/:category', { params: { category: 'data_privacy' }, user: { id: B, role: 'center' } });
  assert.deepEqual(compliance.queries[0].values, [B, 'data_privacy']);
  assert.equal((await run('get', '/center/settings/compliance/:category', { params: { category: 'made_up' } })).status, 404);
  const cert = await run('get', '/center/settings/certificates/:certificateId', { params: { certificateId: CERT }, user: { id: B, role: 'center' } });
  assert.deepEqual([cert.status, cert.queries[0].values], [404, [CERT, B]]);
  const ticket = await run('get', '/center/support/tickets/:ticketId', { params: { ticketId: TICKET }, user: { id: B, role: 'center' } });
  assert.deepEqual([ticket.status, ticket.queries[0].text, ticket.queries[0].values], [404, SETTINGS_SQL.ticketForInstitute, [TICKET, B]]);
  const reply = await run('post', '/center/support/tickets/:ticketId/messages', { params: { ticketId: TICKET }, body: { body: 'Synthetic reply' }, user: { id: B, role: 'center' } });
  assert.deepEqual([reply.status, reply.queries[0].values, reply.audits.length], [404, [TICKET, B], 0]);
  const attachment = await run('get', '/center/support/attachments/:attachmentId/content', { params: { attachmentId: TICKET }, user: { id: B, role: 'center' } });
  assert.deepEqual([attachment.status, attachment.queries[0].values], [404, [TICKET, B]]);
  const list = await run('get', '/center/support/tickets', { query: { status: 'open' }, user: { id: B, role: 'center' } });
  assert.deepEqual(list.queries.map((q) => q.values[0]), [B, B]);
});

test('certificates: only a currently valid certificate downloads; issuing needs real verification; revocation is final and audited', async () => {
  const cert = (status: string, validTill: string) => (text: string) => (text === SETTINGS_SQL.certificateForInstitute ? { rows: [{ id: CERT, certificate_code: 'ELT-CERT-2026-ABCDEF0123', institute_name: 'Synthetic Institute A', institute_login_id: 'ELT-INST-A', issued_at: NOW, valid_till: validTill, status }] } : undefined);
  assert.equal((await run('get', '/center/settings/certificates/:certificateId', { params: { certificateId: CERT }, handler: cert('valid', '2027-01-01') })).status, 200);
  assert.deepEqual((await run('get', '/center/settings/certificates/:certificateId', { params: { certificateId: CERT }, handler: cert('revoked', '2027-01-01') })).body?.code, 'CERTIFICATE_NOT_VALID');
  assert.deepEqual((await run('get', '/center/settings/certificates/:certificateId', { params: { certificateId: CERT }, handler: cert('valid', '2026-11-01') })).body?.code, 'CERTIFICATE_NOT_VALID');

  const institute = (state: Record<string, unknown>, existing = false): Handler => (text, values) => {
    if (text === SETTINGS_SQL.lockInstitute) return { rows: [{ id: A, login_id: 'ELT-INST-A', display_name: 'Synthetic Institute A', account_status: 'approved', institutional_status: 'verified', suspended_at: null, ...state }] };
    if (text === SETTINGS_SQL.validCertificate) return { rows: existing ? [{ id: CERT }] : [] };
    if (text === SETTINGS_SQL.insertCertificate) return { rows: [{ id: values[0], certificate_code: values[1], issued_at: NOW, valid_till: values[6], status: 'valid' }] };
    return undefined;
  };
  const issue = (handler: Handler, body: unknown = { validTill: '2027-11-29' }) => run('post', '/admin/institute-settings/:institutionId/certificates', { user: admin, params: { institutionId: A }, body, handler });
  for (const [state, code] of [[{ institutional_status: 'pending' }, 'NOT_VERIFIED'], [{ institutional_status: 'rejected' }, 'NOT_VERIFIED'], [{ suspended_at: NOW }, 'SUSPENDED'], [{ account_status: 'pending' }, 'NOT_APPROVED']] as const) {
    const refused = await issue(institute(state));
    assert.deepEqual([refused.status, refused.body?.code, refused.audits.length], [409, code, 0], code);
    assert.ok(!refused.queries.some((q) => q.text === SETTINGS_SQL.insertCertificate));
  }
  assert.equal((await issue(institute({}, true))).body?.code, 'CERTIFICATE_EXISTS');
  for (const body of [{ validTill: '2026-11-29' }, { validTill: '2040-01-01' }, { validTill: '2027-02-30x' }, { validTill: '2027-11-29', status: 'valid' }, {}]) {
    assert.equal((await issue(institute({}), body)).status, 400, JSON.stringify(body));
  }
  const issued = await issue(institute({}));
  assert.equal(issued.status, 201);
  assert.match(String((issued.body!.certificate as { code: string }).code), rules.CERTIFICATE_CODE_PATTERN);
  assert.deepEqual(issued.audits.map((a) => [a.action, a.org]), [['institute_certificate.issued', A]]);
  assert.equal(issued.queries.find((q) => q.text === SETTINGS_SQL.insertCertificate)!.values[5], ADMIN);

  const revokeWorld = (status: string): Handler => (text) => {
    if (text === SETTINGS_SQL.lockCertificate) return { rows: [{ id: CERT, certificate_code: 'ELT-CERT-2026-ABCDEF0123', institute_id: A, status }] };
    if (text === SETTINGS_SQL.revokeCertificate) return { rows: [{ id: CERT, certificate_code: 'ELT-CERT-2026-ABCDEF0123', revoked_at: NOW }] };
    return undefined;
  };
  assert.equal((await run('post', '/admin/institute-certificates/:certificateId/revoke', { user: admin, params: { certificateId: CERT }, body: { reason: 'short' }, handler: revokeWorld('valid') })).status, 400);
  assert.equal((await run('post', '/admin/institute-certificates/:certificateId/revoke', { user: admin, params: { certificateId: CERT }, body: { reason: 'Synthetic: registration withdrawn' }, handler: revokeWorld('revoked') })).body?.code, 'ALREADY_REVOKED');
  const revoked = await run('post', '/admin/institute-certificates/:certificateId/revoke', { user: admin, params: { certificateId: CERT }, body: { reason: 'Synthetic: registration withdrawn' }, handler: revokeWorld('valid') });
  assert.deepEqual([revoked.status, revoked.audits[0]?.action], [200, 'institute_certificate.revoked']);
  assert.ok(!JSON.stringify(revoked.audits).includes('registration withdrawn'), 'the reason stays in the certificate row, not the audit metadata');
});

test('public certificate check: name, status and dates only; malformed or unknown codes are not found', async () => {
  const world: Handler = (text, values) => (text === SETTINGS_SQL.publicCertificate && values[0] === 'ELT-CERT-2026-ABCDEF0123'
    ? { rows: [{ certificate_code: values[0], institute_name: 'Synthetic Institute A', issued_at: NOW, valid_till: '2027-11-20', status: 'valid', revoked_at: null }] } : undefined);
  const found = await run('get', '/public/certificates/:code', { params: { code: 'elt-cert-2026-abcdef0123' }, handler: world });
  assert.equal(found.status, 200);
  assert.deepEqual(Object.keys(found.body!.certificate as object).sort(), ['code', 'instituteName', 'issuedOn', 'revokedOn', 'status', 'validTill']);
  assert.equal((found.body!.certificate as { status: string }).status, 'valid');
  for (const code of ['ELT-CERT-2026-ABCDEF012', "ELT-CERT-2026-ABCDEF0123' OR 1=1", 'ELT-CERT-2026-FFFFFFFFFF']) {
    const missing = await run('get', '/public/certificates/:code', { params: { code }, handler: world });
    assert.deepEqual([missing.status, missing.body], [404, { status: 'not_found' }], code);
  }
  assert.equal(guardNames('/public/certificates/:code', 'get').length, 2, 'a rate limiter, then the handler; no session needed');
});

test('compliance: Super Admin records with a reason; strict body; valid-till only for compliant / approved; append-only insert, audited', async () => {
  const world: Handler = (text, values) => {
    if (text === SETTINGS_SQL.instituteExists) return { rows: values[0] === A ? [{ id: A }] : [] };
    if (text === SETTINGS_SQL.insertCompliance) return { rows: [{ id: values[0], category: values[2], status: values[3], valid_till: values[4], reason: values[5], decided_at: NOW }] };
    return undefined;
  };
  const post = (body: unknown, institutionId = A) => run('post', '/admin/institute-settings/:institutionId/compliance', { user: admin, params: { institutionId }, body, handler: world });
  for (const body of [{ category: 'made_up', status: 'compliant', reason: 'Synthetic evidence ok' }, { category: 'data_privacy', status: 'great', reason: 'Synthetic evidence ok' },
    { category: 'data_privacy', status: 'compliant', reason: 'short' }, { category: 'data_privacy', status: 'pending', validTill: '2027-01-01', reason: 'Synthetic evidence ok' },
    { category: 'data_privacy', status: 'compliant', reason: 'Synthetic evidence ok', decidedBy: 'x' }]) {
    assert.equal((await post(body)).status, 400, JSON.stringify(body));
  }
  assert.equal((await post({ category: 'data_privacy', status: 'compliant', reason: 'Synthetic evidence ok' }, B)).status, 404);
  const saved = await post({ category: 'examination_conduct', status: 'approved', validTill: '2027-12-31', reason: 'Synthetic: conduct approval reviewed' });
  assert.equal(saved.status, 201);
  assert.deepEqual(saved.audits.map((a) => [a.action, a.metadata.compliance_category, a.metadata.status]), [['institute_compliance.recorded', 'examination_conduct', 'approved']]);
  assert.ok(!saved.queries.some((q) => /UPDATE|DELETE/.test(q.text)), 'records are only inserted');
});

test('support: create (strict, institute priorities only), reply reopens, closed is final, ELTNOY status changes audited', async () => {
  const created = (text: string, values: unknown[]) => (text === SETTINGS_SQL.insertTicket ? { rows: [{ id: values[0], ticket_code: values[2], category: values[3], subject: values[4], priority: values[6], status: 'open', created_at: NOW, updated_at: NOW }] } : undefined);
  const good = { category: 'Verification', subject: 'Synthetic verification update', description: 'Synthetic description of the request.' };
  for (const body of [{ ...good, priority: 'critical' }, { ...good, category: 'Gossip' }, { ...good, subject: 'x' }, { ...good, description: 'short' }, { ...good, status: 'resolved' }, { ...good, instituteId: B }]) {
    const refused = await run('post', '/center/support/tickets', { body, handler: created });
    assert.deepEqual([refused.status, refused.queries.length], [400, 0], JSON.stringify(body));
  }
  const ok = await run('post', '/center/support/tickets', { body: good, handler: created });
  assert.equal(ok.status, 201);
  const insert = ok.queries.find((q) => q.text === SETTINGS_SQL.insertTicket)!;
  assert.deepEqual([insert.values[1], insert.values[6]], [A, 'medium']);
  assert.deepEqual(ok.audits.map((a) => [a.action, a.org]), [['support_ticket.created', A]]);
  assert.ok(!JSON.stringify(ok.audits).includes('Synthetic description'), 'ticket text never enters the audit log');

  const ticketWorld = (status: string): Handler => (text, values) => {
    if (text === SETTINGS_SQL.lockTicketForInstitute || text === SETTINGS_SQL.lockTicket) return { rows: [{ id: TICKET, ticket_code: 'SUP-2611-ABCD1234', institute_id: A, status, priority: 'medium' }] };
    if (text === SETTINGS_SQL.insertMessage) return { rows: [{ id: values[0], kind: values[3], author_side: values[4], body: values[6], status_after: values[7], created_at: NOW }] };
    if (text === SETTINGS_SQL.setTicketStatus) return { rows: [{ id: TICKET, status: values[1], priority: values[2], updated_at: NOW }] };
    return undefined;
  };
  const reply = await run('post', '/center/support/tickets/:ticketId/messages', { params: { ticketId: TICKET }, body: { body: 'Synthetic institute reply' }, handler: ticketWorld('waiting_for_institute') });
  assert.deepEqual([reply.status, reply.body?.status], [201, 'open']);
  assert.equal(reply.queries.find((q) => q.text === SETTINGS_SQL.insertMessage)!.values[4], 'institute');
  const closed = await run('post', '/center/support/tickets/:ticketId/messages', { params: { ticketId: TICKET }, body: { body: 'Synthetic institute reply' }, handler: ticketWorld('closed') });
  assert.deepEqual([closed.status, closed.body?.code, closed.audits.length], [409, 'TICKET_CLOSED', 0]);
  assert.equal((await run('post', '/center/support/tickets/:ticketId/messages', { params: { ticketId: TICKET }, body: { body: 'Synthetic', status: 'resolved' }, handler: ticketWorld('open') })).status, 400, 'an institute cannot set a status');

  const support = await run('post', '/admin/institute-support/tickets/:ticketId/messages', { user: admin, params: { ticketId: TICKET }, body: { body: 'Synthetic support answer' }, handler: ticketWorld('open') });
  assert.deepEqual([support.status, support.body?.status], [201, 'in_progress']);
  assert.equal(support.queries.find((q) => q.text === SETTINGS_SQL.insertMessage)!.values[4], 'support');
  const status = await run('post', '/admin/institute-support/tickets/:ticketId/status', { user: admin, params: { ticketId: TICKET }, body: { status: 'resolved', note: 'Synthetic note' }, handler: ticketWorld('in_progress') });
  assert.deepEqual([status.status, status.body?.status], [200, 'resolved']);
  assert.deepEqual(status.audits.map((a) => [a.action, a.metadata.previous_status, a.metadata.new_status]), [['support_ticket.status_changed', 'in_progress', 'resolved']]);
  assert.equal((await run('post', '/admin/institute-support/tickets/:ticketId/status', { user: admin, params: { ticketId: TICKET }, body: { status: 'open' }, handler: ticketWorld('closed') })).body?.code, 'TICKET_CLOSED');
  assert.equal((await run('post', '/admin/institute-support/tickets/:ticketId/status', { user: admin, params: { ticketId: TICKET }, body: { status: 'in_progress' }, handler: ticketWorld('in_progress') })).body?.code, 'NO_CHANGE');
});

test('attachments are refused while the upload switch is off, before any file or ticket is touched', async () => {
  const previous = process.env.INSTITUTION_DOCUMENT_UPLOADS;
  delete process.env.INSTITUTION_DOCUMENT_UPLOADS;
  try {
    const refused = await run('post', '/center/support/tickets/:ticketId/attachments', { params: { ticketId: TICKET } });
    assert.deepEqual([refused.status, refused.body?.code, refused.queries.length], [503, 'UPLOADS_DISABLED', 0]);
  } finally {
    if (previous === undefined) delete process.env.INSTITUTION_DOCUMENT_UPLOADS; else process.env.INSTITUTION_DOCUMENT_UPLOADS = previous;
  }
});

test('support settings: strict, https links only, changed fields audited, unchanged refused', async () => {
  const current = { support_email: 'support@eltnoy.com', support_phone: '', faq_url: '', guides_url: '', videos_url: '', updated_at: NOW };
  const world: Handler = (text, values) => {
    if (text === SETTINGS_SQL.supportSettings || text === SETTINGS_SQL.lockSupportSettings) return { rows: [current] };
    if (text === SETTINGS_SQL.upsertSupportSettings) return { rows: [{ support_email: values[0], support_phone: values[1], faq_url: values[2], guides_url: values[3], videos_url: values[4], updated_at: NOW }] };
    return undefined;
  };
  const base = { supportEmail: 'support@eltnoy.com', supportPhone: '', faqUrl: '', guidesUrl: '', videosUrl: '' };
  for (const body of [{ ...base, faqUrl: 'http://example.test/faq' }, { ...base, faqUrl: 'javascript:alert(1)' }, { ...base, supportPhone: 'call me' }, { ...base, extra: 1 }]) {
    assert.equal((await run('put', '/admin/support-settings', { user: admin, body, handler: world })).status, 400, JSON.stringify(body));
  }
  assert.equal((await run('put', '/admin/support-settings', { user: admin, body: base, handler: world })).body?.code, 'NO_CHANGE');
  const saved = await run('put', '/admin/support-settings', { user: admin, body: { ...base, supportPhone: '+91 98765 00000', faqUrl: 'https://help.example.test/faq' }, handler: world });
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.audits[0].metadata.changed_fields, ['support_phone', 'faq_url']);
  const shown = await run('get', '/center/support/resources', { handler: world });
  assert.equal((shown.body!.resources as { supportEmail: string }).supportEmail, 'support@eltnoy.com');
});

test('guards: Institute routes need a center session; admin routes need a Super Admin before the handler', () => {
  const router = createInstituteSettingsRouter({ query: async () => ({ rows: [] }), connect: async () => ({ query: async () => ({ rows: [] }), release() {} }) });
  for (const layer of router.stack as Array<{ route?: Route }>) {
    const route = layer.route!;
    const names = route.stack.map((s) => s.name);
    if (route.path.startsWith('/center/')) assert.equal(names[0], 'requireAuth', route.path);
    if (route.path.startsWith('/admin/')) { assert.equal(names[0], 'requireAuth', route.path); assert.ok(names.indexOf('requireSuperAdmin') > 0 && names.indexOf('requireSuperAdmin') < names.length - 1, route.path); }
    if (route.path.startsWith('/public/')) assert.ok(!names.includes('requireAuth'), route.path);
  }
});
