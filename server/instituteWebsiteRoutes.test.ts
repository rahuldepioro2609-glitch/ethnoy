// My Website (server/instituteWebsite.ts): usernames, activation and approval, content, public resolution and tenant
// isolation. Fake database only; synthetic data only.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { NextFunction, Request, Response } from 'express';

process.env.DATABASE_URL ??= 'postgresql://127.0.0.1:9/website_unit_tests';

const [{ createInstituteWebsiteRouter, videoSignatureIsValid, WEBSITE_SQL }, { PROFILE_SQL }, { AUDIT_INSERT_SQL }, rules] = await Promise.all([
  import('./instituteWebsite.js'), import('./instituteProfile.js'), import('./audit.js'), import('../src/utils/instituteWebsite.js'),
]);

const A = 'synthetic-institute-a';
const B = 'synthetic-institute-b';
const ADMIN = 'synthetic-super-admin';
const admin = { id: ADMIN, role: 'official', isSuperAdmin: true };
type Rows = { rows: Record<string, unknown>[]; rowCount?: number };
type Handler = (text: string, values: unknown[]) => Rows | undefined;
interface Result { status: number; body: Record<string, unknown> | undefined; headers: Record<string, string>; queries: Array<{ text: string; values: unknown[] }>; audits: string[] }
type Route = { path: string; methods: Record<string, boolean>; stack: Array<{ name: string; handle: (req: Request, res: Response, next: NextFunction) => unknown }> };

async function run(method: 'get' | 'post' | 'put', path: string, o: {
  user?: { id: string; role: string; isSuperAdmin?: boolean } | null;
  params?: Record<string, string>;
  query?: Record<string, string>;
  headers?: Record<string, string>;
  body?: unknown;
  handler?: Handler;
  streamObject?: (response: Response, key: string, mediaType: string) => Promise<void>;
} = {}): Promise<Result> {
  const result: Result = { status: 200, body: undefined, headers: {}, queries: [], audits: [] };
  const answer = (text: string, values: unknown[]) => o.handler?.(text, values) ?? { rows: [], rowCount: 0 };
  const database = {
    query: async (text: string, values: unknown[] = []) => { result.queries.push({ text, values }); return answer(text, values); },
    connect: async () => {
      const pending: string[] = [];
      return {
        query: async (text: string, values: unknown[] = []) => {
          if (text === AUDIT_INSERT_SQL) { pending.push(String(values[1])); return { rows: [], rowCount: 1 }; }
          if (text === 'COMMIT') result.audits.push(...pending.splice(0));
          if (/^(BEGIN|COMMIT|ROLLBACK)$/.test(text)) return { rows: [], rowCount: 0 };
          result.queries.push({ text, values });
          return answer(text, values);
        },
        release() {},
      };
    },
  };
  const streamObject = o.streamObject ?? (async (response: Response) => { response.end(); });
  const layer = (createInstituteWebsiteRouter(database, streamObject).stack as Array<{ route?: Route }>).find((item) => item.route?.path === path && item.route.methods[method]);
  assert.ok(layer, `${method} ${path} exists`);
  await new Promise<void>((resolve, reject) => {
    const res = {
      status(code: number) { result.status = code; return res; },
      json(value: Record<string, unknown>) { result.body = value; resolve(); return res; },
      set() { return res; },
      setHeader(name: string, value: string) { result.headers[name.toLowerCase()] = value; return res; },
      end() { resolve(); return res; },
    } as unknown as Response;
    const req = { params: o.params ?? {}, query: o.query ?? {}, body: o.body ?? {}, headers: o.headers ?? {}, user: o.user === null ? undefined : o.user ?? { id: A, role: 'center', isSuperAdmin: false } } as unknown as Request;
    Promise.resolve(layer!.route!.stack.at(-1)!.handle(req, res, (error?: unknown) => (error ? reject(error) : resolve()))).catch(reject);
  });
  return result;
}

const site = (extra: Record<string, unknown> = {}) => ({ institute_id: A, slug: null, requested_slug: null, status: 'draft', title: '', tagline: '', about: '', social_links: {}, important_links: [], show_sections: {}, status_reason: '', version: 3, ...extra });
function world(o: { site?: Record<string, unknown>; taken?: boolean } = {}): Handler {
  const current = site(o.site);
  return (text, values) => {
    if (text === WEBSITE_SQL.own || text === WEBSITE_SQL.lockOwn) return { rows: values[0] === A ? [current] : [] };
    if (text === WEBSITE_SQL.usernameTaken) return { rows: o.taken ? [{ '?column?': 1 }] : [] };
    if (text === WEBSITE_SQL.requestUsername) return { rows: [{ ...current, requested_slug: values[1] }] };
    if (text === WEBSITE_SQL.setStatus) return { rows: current.status === values[1] ? [{ ...current, status: values[2] }] : [] };
    if (text === WEBSITE_SQL.approve) return { rows: [{ ...current, slug: current.requested_slug ?? current.slug, requested_slug: null, status: 'active' }] };
    if (text === WEBSITE_SQL.dropRequest) return { rows: [{ ...current, requested_slug: null }] };
    if (text === WEBSITE_SQL.updateContent) return { rows: values[1] === current.version ? [{ ...current, title: values[2] }] : [] };
    return undefined;
  };
}

test('username rules: format, length, reserved names, normalisation', () => {
  assert.deepEqual(rules.checkUsername('  RoseValley '), { ok: true, username: 'rosevalley' });
  for (const bad of ['ab', 'a'.repeat(31), '-rose', 'rose-', 'rose--valley', 'rose valley', 'rosé', 'admin', 'www', 'api', 'eltnoy']) {
    assert.equal(rules.checkUsername(bad).ok, false, bad);
  }
  assert.equal(rules.siteUrl('rosevalley'), 'https://eltnoy.com/i/rosevalley');
  assert.equal(rules.siteUrl('rosevalley', 'evil.test/x?'), 'https://eltnoy.com/i/rosevalley');
});

test('username check and request: availability across institutes; a live site keeps its address until approval', async () => {
  const free = await run('get', '/center/website/username-check', { query: { username: 'RoseValley' }, handler: world() });
  assert.deepEqual(free.body, { available: true, username: 'rosevalley' });
  assert.deepEqual(free.queries.find((q) => q.text === WEBSITE_SQL.usernameTaken)!.values, [A, 'rosevalley']);
  assert.equal((await run('get', '/center/website/username-check', { query: { username: 'rosevalley' }, handler: world({ taken: true }) })).body?.available, false);
  assert.equal((await run('get', '/center/website/username-check', { query: { username: 'admin' }, handler: world() })).body?.available, false);

  const taken = await run('post', '/center/website/username', { body: { username: 'rosevalley' }, handler: world({ taken: true }) });
  assert.deepEqual([taken.status, taken.body?.code], [409, 'USERNAME_TAKEN']);
  assert.equal((await run('post', '/center/website/username', { body: { username: 'rosevalley', instituteId: B }, handler: world() })).status, 400);
  const requested = await run('post', '/center/website/username', { body: { username: 'RoseValley' }, handler: world() });
  assert.equal((requested.body!.website as { requestedUsername: string }).requestedUsername, 'rosevalley');
  const live = await run('post', '/center/website/username', { body: { username: 'rosevalley2' }, handler: world({ site: { status: 'active', slug: 'rosevalley' } }) });
  assert.equal(live.status, 200);
  assert.ok(live.queries.some((q) => q.text.includes('INSERT INTO portal_notifications') && q.values[0] === 'website.username_requested'), 'ELTNOY is told about a live username change');
  assert.ok(!live.queries.some((q) => q.text === WEBSITE_SQL.approve), 'the live address does not change on request');
});

test('activation: needs a username; goes to ELTNOY; approval publishes; rejection and suspension need a reason', async () => {
  assert.equal((await run('post', '/center/website/activate', { handler: world() })).body?.code, 'USERNAME_REQUIRED');
  const asked = await run('post', '/center/website/activate', { handler: world({ site: { requested_slug: 'rosevalley' } }) });
  assert.deepEqual([asked.status, (asked.body!.website as { status: string }).status, asked.audits], [200, 'pending_approval', ['institute_website.status_changed']]);

  const nothing = await run('post', '/admin/websites/:institutionId/approve', { user: admin, params: { institutionId: A }, handler: world() });
  assert.deepEqual([nothing.status, nothing.body?.code], [409, 'INVALID_TRANSITION']);
  const approved = await run('post', '/admin/websites/:institutionId/approve', { user: admin, params: { institutionId: A }, handler: world({ site: { status: 'pending_approval', requested_slug: 'rosevalley' } }) });
  assert.deepEqual([approved.status, (approved.body!.website as { status: string; username: string }).username], [200, 'rosevalley']);
  assert.ok(approved.queries.some((q) => q.text.includes('INSERT INTO portal_notifications') && q.values[1] === A));
  const clash = await run('post', '/admin/websites/:institutionId/approve', { user: admin, params: { institutionId: A }, handler: world({ site: { status: 'pending_approval', requested_slug: 'rosevalley' }, taken: true }) });
  assert.equal(clash.body?.code, 'USERNAME_TAKEN');

  assert.equal((await run('post', '/admin/websites/:institutionId/reject', { user: admin, params: { institutionId: A }, body: {}, handler: world({ site: { status: 'pending_approval' } }) })).status, 400);
  const rejected = await run('post', '/admin/websites/:institutionId/reject', { user: admin, params: { institutionId: A }, body: { reason: 'Synthetic: banner is not the institute\'s' }, handler: world({ site: { status: 'pending_approval', requested_slug: 'rosevalley' } }) });
  assert.equal((rejected.body!.website as { status: string }).status, 'rejected');
  const usernameRejected = await run('post', '/admin/websites/:institutionId/reject', { user: admin, params: { institutionId: A }, body: { reason: 'Synthetic: misleading username' }, handler: world({ site: { status: 'active', slug: 'rosevalley', requested_slug: 'gov-college' } }) });
  assert.ok(usernameRejected.queries.some((q) => q.text === WEBSITE_SQL.dropRequest), 'a rejected username change keeps the live site');
  const suspended = await run('post', '/admin/websites/:institutionId/suspend', { user: admin, params: { institutionId: A }, body: { reason: 'Synthetic: misleading notices' }, handler: world({ site: { status: 'active', slug: 'rosevalley' } }) });
  assert.equal((suspended.body!.website as { status: string }).status, 'suspended');
  assert.equal((await run('post', '/center/website/username', { body: { username: 'another' }, handler: world({ site: { status: 'suspended', slug: 'rosevalley' } }) })).body?.code, 'SUSPENDED');
});

test('content: strict, https links only, compare-and-set on version, audited', async () => {
  const base = { title: 'Synthetic College', tagline: 'Learning', about: 'Synthetic about', socialLinks: {}, importantLinks: [], showSections: {}, version: 3 };
  for (const body of [{ ...base, socialLinks: { facebook: 'http://x.test' } }, { ...base, importantLinks: [{ label: 'X', url: 'javascript:alert(1)' }] }, { ...base, status: 'active' }, { ...base, version: undefined }]) {
    assert.equal((await run('put', '/center/website/content', { body, handler: world() })).status, 400, JSON.stringify(body));
  }
  assert.equal((await run('put', '/center/website/content', { body: { ...base, version: 2 }, handler: world() })).body?.code, 'VERSION_CONFLICT');
  const ok = await run('put', '/center/website/content', { body: base, handler: world({ site: { title: 'Verified Official Name' } }) });
  assert.deepEqual([ok.status, ok.audits], [200, ['institute_website.updated']]);
  assert.equal((ok.body!.website as { title: string }).title, 'Verified Official Name', 'client cannot overwrite verified website title');
  const logoLocked = await run('post', '/center/website/media', { query: { kind: 'logo' } });
  assert.deepEqual([logoLocked.status, logoLocked.body?.code], [403, 'LOGO_LOCKED']);
  const off = await run('post', '/center/website/media', { query: { kind: 'banner' } });
  assert.deepEqual([off.status, off.body?.code], [503, 'UPLOADS_DISABLED']);
});

test('builder draft: locks instituteName and publishes immediately to published_json on live sites', async () => {
  let savedPublishedJson: string | null = null;
  const handler: Handler = (text, values) => {
    if (text === WEBSITE_SQL.own || text === WEBSITE_SQL.lockOwn) {
      return { rows: [site({ status: 'active', slug: 'rosevalley', title: 'Verified NGO Trust', tagline: 'Old', about: 'Old about' })] };
    }
    if (text.includes('SELECT organization_type_code, publish_status FROM institute_websites')) {
      return { rows: [{ organization_type_code: 'ET-002', publish_status: 'published' }] };
    }
    if (text === PROFILE_SQL.profile) {
      return { rows: [{ id: A, display_name: 'Verified NGO Trust', contact_email: 'ngo@synthetic.test' }] };
    }
    if (text.includes('INSERT INTO website_content') && text.includes('published_json')) {
      savedPublishedJson = String(values[1] ?? '');
      return { rows: [] };
    }
    if (text.includes('SELECT draft_json, published_json, updated_at FROM website_content')) {
      const parsed = savedPublishedJson ? JSON.parse(savedPublishedJson) : null;
      return { rows: [{ draft_json: parsed, published_json: parsed, updated_at: new Date() }] };
    }
    return undefined;
  };
  const res = await run('put', '/center/website-builder/draft', {
    body: {
      organizationTypeCode: 'ET-002',
      templateFamily: 'premium_modern',
      instituteName: 'Hacked Renamed NGO',
      tagline: 'Updated Tagline',
      about: 'Updated about section with more than twenty characters.',
      portalControls: {
        forms: { scholarship: false, freeEducation: true, membership: true, volunteer: true, job: true, internship: true, partnership: true, donation: true },
        fees: { membershipFeeInr: 750, scholarshipFeeInr: 250 },
        closedNotice: 'Scholarship form closed for this cycle.',
      },
    },
    handler,
  });
  assert.equal(res.status, 200);
  assert.ok(savedPublishedJson, 'live site self-service update writes directly to published_json');
  const saved = JSON.parse(savedPublishedJson!);
  assert.equal(saved.instituteName, 'Verified NGO Trust', 'instituteName stays locked to verified identity');
  assert.equal(saved.portalControls.forms.scholarship, false);
  assert.equal(saved.portalControls.fees.membershipFeeInr, 750);
});

test('video upload signatures accept MP4/WebM magic bytes and reject invalid payloads', () => {
  const mp4 = Buffer.from([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
  const webm = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x93, 0x42, 0x82, 0x88]);
  const invalid = Buffer.from('<html>not a video</html>');
  assert.equal(videoSignatureIsValid('video/mp4', mp4), true);
  assert.equal(videoSignatureIsValid('video/webm', webm), true);
  assert.equal(videoSignatureIsValid('video/mp4', invalid), false);
  assert.equal(videoSignatureIsValid('video/webm', mp4), false);
});

test('video media routes return byte-range headers and stream the requested video', async () => {
  const mediaId = '00000000-0000-4000-8000-0000000000c1';
  const rangeHeaders: Record<string, string>[] = [];
  const streamObject = async (response: Response, key: string, mediaType: string) => {
    assert.equal(key, 'synthetic-video-object');
    assert.equal(mediaType, 'video/mp4');
    response.end();
  };
  const cases: Array<{ path: string; user: { id: string; role: string } | null; params: Record<string, string> }> = [
    { path: '/center/website/media/:mediaId/content', user: { id: A, role: 'center' }, params: { mediaId } },
    { path: '/public/sites/:username/media/:mediaId', user: null, params: { username: 'rosevalley', mediaId } },
  ];
  for (const item of cases) {
    const result = await run('get', item.path, {
      user: item.user,
      params: item.params,
      headers: { range: 'bytes=2-5' },
      handler: (text) => text === WEBSITE_SQL.ownMedia || text === WEBSITE_SQL.publicMedia
        ? { rows: [{ storage_key: 'synthetic-video-object', detected_media_type: 'video/mp4', file_size_bytes: 10 }] }
        : undefined,
      streamObject,
    });
    assert.equal(result.status, 206);
    assert.equal(result.headers['accept-ranges'], 'bytes');
    assert.equal(result.headers['content-range'], 'bytes 2-5/10');
    assert.equal(result.headers['content-length'], '4');
    rangeHeaders.push(result.headers);
  }
  assert.equal(rangeHeaders.length, 2);
});

test('public site: one template resolved by username; only that institute\'s approved facts and published content', async () => {
  const handler: Handler = (text, values) => {
    if (text === WEBSITE_SQL.publicSite) return { rows: values[0] === 'rosevalley' ? [{ institute_id: A, slug: 'rosevalley', title: '', tagline: 'Synthetic', about: '', social_links: {}, important_links: [], show_sections: { gallery: false }, updated_at: new Date() }] : [] };
    if (text === PROFILE_SQL.profile) return { rows: [{ id: values[0], display_name: values[0] === A ? 'Rose Valley Synthetic School' : 'Other', contact_email: 'office@synthetic.test' }] };
    if (text === WEBSITE_SQL.publicExams) return { rows: [{ id: 'x1', exam_code: 'RV-2027', title: 'Synthetic Admission Test', category: 'Admission', mode: 'Offline', app_open_date: '2027-01-01', app_close_date: '2027-01-31', exam_date: '2027-02-15', fee_paise: 50000, lifecycle_status: 'registration_open' }] };
    if (text === WEBSITE_SQL.publicMediaList) return { rows: [{ id: 'video-1', kind: 'video' }] };
    return undefined;
  };
  const found = await run('get', '/public/sites/:username', { user: null, params: { username: 'RoseValley' }, handler });
  assert.equal(found.status, 200);
  const scoped = found.queries.filter((q) => q.text !== WEBSITE_SQL.publicSite && !q.text.includes('subscription_settings'));
  assert.ok(scoped.length >= 5 && scoped.every((q) => q.values[0] === A), 'every content query is scoped to the resolved institute');
  assert.equal((found.body!.institute as { name: string }).name, 'Rose Valley Synthetic School');
  assert.deepEqual((found.body!.examinations as Array<{ section: string; feeRupees: number }>).map((e) => [e.section, e.feeRupees]), [['admissions', 500]]);
  assert.equal((found.body!.site as { showSections: Record<string, boolean> }).showSections.gallery, false);
  assert.deepEqual((found.body!.media as { videos: string[] }).videos, ['video-1']);
  for (const username of ['shivam', 'admin', 'ro', "rose' OR '1'='1"]) {
    const missing = await run('get', '/public/sites/:username', { user: null, params: { username }, handler });
    assert.deepEqual([missing.status, missing.body], [404, { status: 'not_found' }], username);
  }
  assert.match(WEBSITE_SQL.publicSite, /status = 'active'/);
  assert.match(WEBSITE_SQL.publicSite, /account_status = 'approved'/);
  assert.match(WEBSITE_SQL.publicSite, /suspended_at IS NULL/);
  assert.match(WEBSITE_SQL.publicExams, /lifecycle_status IN \('published', 'registration_open', 'closed'\)/, 'only ELTNOY-published examinations');
  assert.match(WEBSITE_SQL.publicNotices, /is_published AND removed_at IS NULL/);
  assert.match(WEBSITE_SQL.publicMedia, /w\.status = 'active'/);
});

test('isolation and guards: own site only; Super Admin on admin routes; public routes need no session', async () => {
  const other = await run('get', '/center/website', { user: { id: B, role: 'center' }, handler: world() });
  assert.ok(other.queries.filter((q) => q.text !== WEBSITE_SQL.ensure).every((q) => q.values[0] === B));
  const notice = await run('put', '/center/website/notices/:noticeId', { user: { id: B, role: 'center' }, params: { noticeId: '00000000-0000-4000-8000-0000000000c1' }, body: { title: 'Synthetic notice', body: '', linkUrl: '', publish: true } });
  assert.deepEqual([notice.status, notice.queries.find((q) => q.text === WEBSITE_SQL.updateNotice)!.values[1]], [404, B]);
  const router = createInstituteWebsiteRouter({ query: async () => ({ rows: [] }), connect: async () => ({ query: async () => ({ rows: [] }), release() {} }) });
  for (const layer of router.stack as Array<{ route?: Route }>) {
    const names = layer.route!.stack.map((s) => s.name);
    if (layer.route!.path.startsWith('/public/')) assert.ok(!names.includes('requireAuth'), layer.route!.path);
    else assert.equal(names[0], 'requireAuth', layer.route!.path);
    if (layer.route!.path.startsWith('/admin/')) assert.ok(names.includes('requireSuperAdmin'), layer.route!.path);
  }
});
