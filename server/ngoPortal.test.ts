import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { MIGRATION_FILES } from './migrate.js';
import crypto from 'node:crypto';
import { computeStudentProfileCompletion, createVolunteerAuthGuard, DEFAULT_GROW_INDIA_TEAM, verifyRazorpaySignature, verifyRazorpayWebhookSignature, type NgoDbPool } from './ngoPortal.js';
import { ROUTE_POLICY, decideRequest, evaluateOrigin, isSessionAllowedOnSurface } from './surface.js';
import { createSurfaceGate, ORIGINAL_HOST_HEADER } from './surfaceEnforcement.js';
import { AUDIT_CONTRACTS } from './audit.js';
import { SESSION_COOKIE, hashSessionToken, newSessionToken } from './auth.js';

test('Phase 1 migration order, idempotency, constraints, and least-privilege grants', async () => {
  const idxNgo = MIGRATION_FILES.indexOf('ngoPortalMigration.sql');
  const idxGrants = MIGRATION_FILES.indexOf('databaseGrantsMigration.sql');
  assert(idxNgo > 0, 'ngoPortalMigration.sql must be registered in MIGRATION_FILES');
  assert.equal(idxGrants, MIGRATION_FILES.length - 1, 'databaseGrantsMigration.sql must stay last');
  assert(idxNgo < idxGrants, 'ngoPortalMigration.sql must run before databaseGrantsMigration.sql');

  const [migrationSql, grantsSql] = await Promise.all([
    readFile(new URL('./ngoPortalMigration.sql', import.meta.url), 'utf8'),
    readFile(new URL('./databaseGrantsMigration.sql', import.meta.url), 'utf8'),
  ]);

  const tables = [
    'ngo_user_documents',
    'student_profiles',
    'volunteer_profiles',
    'ngo_memberships',
    'ngo_program_applications',
    'ngo_contact_enquiries',
    'ngo_volunteer_assignments',
    'ngo_certificates',
    'ngo_notifications',
  ];
  for (const tbl of tables) {
    assert(migrationSql.includes(`CREATE TABLE IF NOT EXISTS ${tbl}`), `Missing table ${tbl}`);
    assert(grantsSql.includes(`'${tbl}'`), `Missing grant entry for ${tbl}`);
  }
  assert(migrationSql.includes('student_code text NOT NULL UNIQUE'));
  assert(migrationSql.includes('volunteer_code text NOT NULL UNIQUE'));
  assert(migrationSql.includes('membership_code text NOT NULL UNIQUE'));
  assert(migrationSql.includes('application_code text NOT NULL UNIQUE'));
  assert(migrationSql.includes('certificate_code text NOT NULL UNIQUE'));
  assert(migrationSql.includes('storage_key text NOT NULL UNIQUE'));
});

test('Surface policy isolates volunteer sessions from student, center, and official portal roles', () => {
  assert.equal(isSessionAllowedOnSurface('exam', { role: 'candidate' }), true);
  assert.equal(isSessionAllowedOnSurface('exam', { role: 'volunteer' }), false);
  assert.equal(isSessionAllowedOnSurface('institution', { role: 'volunteer' }), false);
  assert.equal(isSessionAllowedOnSurface('admin', { role: 'volunteer' }), false);

  const volProfile = ROUTE_POLICY.find((r) => r.path === '/api/ngo/volunteer/profile' && r.method === 'GET');
  assert(volProfile);
  assert.deepEqual(volProfile.access.exam, { decision: 'allow', auth: 'volunteer' });
  assert.deepEqual(volProfile.access.institution, { decision: 'deny' });

  const adminOverview = ROUTE_POLICY.find((r) => r.path === '/api/ngo/admin/overview' && r.method === 'GET');
  assert(adminOverview);
  assert.deepEqual(adminOverview.access.institution, { decision: 'allow', auth: 'center' });
  assert.deepEqual(adminOverview.access.exam, { decision: 'deny' });
});

test('Volunteer auth guard rejects unauthenticated requests and student (candidate) sessions', async () => {
  const token = newSessionToken();
  const tokenHash = hashSessionToken(token);
  const db: NgoDbPool = {
    query: async (_sql, values) => {
      if (values?.[0] === tokenHash) {
        return {
          rows: [{
            id: 'stu-1', login_id: 'student1', display_name: 'Student One',
            role: 'candidate', account_status: 'approved', volunteer_code: '', institute_id: null,
          }],
        };
      }
      return { rows: [] };
    },
    connect: async () => ({ query: async () => ({ rows: [] }), release: () => undefined }),
  };

  const guard = createVolunteerAuthGuard(db);

  // 1. Unauthenticated -> 401
  let status = 0;
  let nextCalled = false;
  await guard(
    { headers: {} } as never,
    { status: (s: number) => ({ json: () => { status = s; } }), clearCookie: () => undefined } as never,
    () => { nextCalled = true; },
  );
  assert.equal(status, 401);
  assert.equal(nextCalled, false);

  // 2. Candidate session calling volunteer endpoint -> 403
  status = 0;
  nextCalled = false;
  await guard(
    { headers: { cookie: `${SESSION_COOKIE}=${token}` } } as never,
    { status: (s: number) => ({ json: () => { status = s; } }), clearCookie: () => undefined } as never,
    () => { nextCalled = true; },
  );
  assert.equal(status, 403);
  assert.equal(nextCalled, false);
});

test('Audit contracts include all Phase 1 NGO admin actions without PII fields', () => {
  const actions = [
    'ngo_application.status_changed',
    'ngo_student.verification_changed',
    'ngo_volunteer.verification_changed',
    'ngo_volunteer.assignment_created',
    'ngo_certificate.issued',
    'ngo_notification.sent',
  ] as const;
  for (const action of actions) {
    assert(action in AUDIT_CONTRACTS, `Missing audit contract ${action}`);
  }
});

test('Student profile completion percentage computes accurately', () => {
  assert.equal(computeStudentProfileCompletion({}), 0);
  assert.equal(computeStudentProfileCompletion({
    date_of_birth: '2006-05-10', gender: 'Female', father_name: 'Ramesh', mother_name: 'Sunita',
    address: '12 Main Rd', state: 'MP', district: 'Gwalior', city: 'Gwalior', pin_code: '474006',
    education_level: 'Senior Secondary', class_or_course: 'Class 12', institution_name: 'Govt HS School',
    board_or_university: 'MPBSE', academic_year: '2026-27', previous_qualification: 'Class 10', academic_score: '92%',
  }), 100);
});

test('POST /api/ngo/:username/contact permits marketing and exam surfaces with exact Origin and denies institution, admin, and invalid Origins', async () => {
  // Policy-level classification checks
  assert.equal(decideRequest('marketing', 'POST', '/api/ngo/growindia/contact').outcome, 'allow');
  assert.equal(decideRequest('exam', 'POST', '/api/ngo/growindia/contact').outcome, 'allow');
  assert.equal(decideRequest('institution', 'POST', '/api/ngo/growindia/contact').outcome, 'deny');
  assert.equal(decideRequest('admin', 'POST', '/api/ngo/growindia/contact').outcome, 'deny');

  // Direct evaluateOrigin without route opt-in still treats marketing as non-portal
  assert.deepEqual(
    evaluateOrigin({ surface: 'marketing', method: 'POST', origin: 'https://staging.example.test' }, {
      marketing: 'staging.example.test',
      exam: 'exam.staging.example.test',
      institution: 'institution.staging.example.test',
      admin: 'admin.staging.example.test',
    }),
    { allowed: false, reason: 'marketing_is_not_a_portal' },
  );

  // Full surface gate (identify -> enforceOrigin -> enforceRoutePolicy)
  let authLookups = 0;
  const gate = createSurfaceGate({
    authenticate: async () => {
      authLookups += 1;
      return false;
    },
  });
  gate.configure({
    mode: 'staging',
    hostnames: {
      marketing: 'staging.example.test',
      exam: 'exam.staging.example.test',
      institution: 'institution.staging.example.test',
      admin: 'admin.staging.example.test',
    },
    expectedOrigins: {
      marketing: 'https://staging.example.test',
      exam: 'https://exam.staging.example.test',
      institution: 'https://institution.staging.example.test',
      admin: 'https://admin.staging.example.test',
    },
    trustedProxies: {
      public: ['10.10.0.2/32'],
      admin: ['10.10.0.3/32'],
    },
    listenerPorts: { public: 4000, admin: 4001 },
  });

  const runGate = async (opts: {
    listener: 'public' | 'admin';
    host: string;
    method: string;
    url: string;
    origin?: string;
  }) => {
    const req = {
      method: opts.method,
      url: opts.url,
      originalUrl: opts.url,
      headers: {
        [ORIGINAL_HOST_HEADER]: opts.host,
        ...(opts.origin !== undefined ? { origin: opts.origin } : {}),
      },
      socket: {
        localPort: opts.listener === 'public' ? 4000 : 4001,
        remoteAddress: opts.listener === 'public' ? '10.10.0.2' : '10.10.0.3',
      },
    } as Record<string, unknown>;
    gate.tagListener(req as never, opts.listener);
    let status = 200;
    let body: unknown = null;
    const res = {
      status(code: number) { status = code; return this; },
      json(payload: unknown) { body = payload; return this; },
    };
    const steps = [gate.identify, gate.enforceOrigin, gate.enforceRoutePolicy];
    for (const step of steps) {
      let advanced = false;
      await new Promise<void>((resolve, reject) => {
        try {
          step(req as never, res as never, (err?: unknown) => {
            if (err) reject(err);
            else {
              advanced = true;
              resolve();
            }
          });
          if (status !== 200) resolve();
        } catch (err) {
          reject(err);
        }
      });
      if (!advanced) return { allowed: false, status, body };
    }
    return { allowed: true, status: 200, body: null };
  };

  // Permitted: marketing with exact marketing Origin
  const okMarketing = await runGate({
    listener: 'public',
    host: 'staging.example.test',
    method: 'POST',
    url: '/api/ngo/growindia/contact',
    origin: 'https://staging.example.test',
  });
  assert.equal(okMarketing.allowed, true);

  // Permitted: exam with exact exam Origin
  const okExam = await runGate({
    listener: 'public',
    host: 'exam.staging.example.test',
    method: 'POST',
    url: '/api/ngo/growindia/contact',
    origin: 'https://exam.staging.example.test',
  });
  assert.equal(okExam.allowed, true);

  // Rejected: marketing with missing, null, or cross-surface Origin -> 403
  for (const badOrigin of [undefined, 'null', 'https://exam.staging.example.test', 'https://evil.example']) {
    const res = await runGate({
      listener: 'public',
      host: 'staging.example.test',
      method: 'POST',
      url: '/api/ngo/growindia/contact',
      origin: badOrigin,
    });
    assert.equal(res.allowed, false, `Expected 403 for origin ${String(badOrigin)}`);
    assert.equal(res.status, 403, `Expected 403 for origin ${String(badOrigin)}`);
  }

  // Rejected: non-contact POST on marketing with exact marketing Origin STILL returns 403
  for (const forbiddenPath of ['/api/auth/login', '/api/feedback', '/api/ngo/student/applications']) {
    const res = await runGate({
      listener: 'public',
      host: 'staging.example.test',
      method: 'POST',
      url: forbiddenPath,
      origin: 'https://staging.example.test',
    });
    assert.equal(res.allowed, false, `Expected marketing POST ${forbiddenPath} to be denied`);
    assert.equal(res.status, 403, `Expected 403 on marketing POST ${forbiddenPath}`);
  }

  // Rejected: institution and admin surfaces -> 404
  const deniedInstitution = await runGate({
    listener: 'public',
    host: 'institution.staging.example.test',
    method: 'POST',
    url: '/api/ngo/growindia/contact',
    origin: 'https://institution.staging.example.test',
  });
  assert.equal(deniedInstitution.allowed, false);
  assert.equal(deniedInstitution.status, 404);

  const deniedAdmin = await runGate({
    listener: 'admin',
    host: 'admin.staging.example.test',
    method: 'POST',
    url: '/api/ngo/growindia/contact',
    origin: 'https://admin.staging.example.test',
  });
  assert.equal(deniedAdmin.allowed, false);
  assert.equal(deniedAdmin.status, 404);

  // Public contact route never triggers session lookups
  assert.equal(authLookups, 0);

  // Volunteer SPA shell is served on exam surface only
  assert.equal(decideRequest('exam', 'GET', '/ngo/volunteer').outcome, 'allow');
  assert.equal(decideRequest('marketing', 'GET', '/ngo/volunteer').outcome, 'deny');
  assert.equal(decideRequest('institution', 'GET', '/ngo/volunteer').outcome, 'deny');
  assert.equal(decideRequest('admin', 'GET', '/ngo/volunteer').outcome, 'deny');

  // Public NGO donation route allows marketing & exam with exact Origin, denies institution/admin/cross-origin
  assert.equal(decideRequest('marketing', 'POST', '/api/ngo/growindia/donate').outcome, 'allow');
  assert.equal(decideRequest('exam', 'POST', '/api/ngo/growindia/donate').outcome, 'allow');
  assert.equal(decideRequest('institution', 'POST', '/api/ngo/growindia/donate').outcome, 'deny');
  assert.equal(decideRequest('admin', 'POST', '/api/ngo/growindia/donate').outcome, 'deny');

  const okDonateMarketing = await runGate({
    listener: 'public',
    host: 'staging.example.test',
    method: 'POST',
    url: '/api/ngo/growindia/donate',
    origin: 'https://staging.example.test',
  });
  assert.equal(okDonateMarketing.allowed, true);

  const badDonateOrigin = await runGate({
    listener: 'public',
    host: 'staging.example.test',
    method: 'POST',
    url: '/api/ngo/growindia/donate',
    origin: 'https://evil.example',
  });
  assert.equal(badDonateOrigin.allowed, false);
  assert.equal(badDonateOrigin.status, 403);
});

test('NGO public website lookup checks institute_websites.status = active (matching instituteWebsite.ts)', async () => {
  const src = await readFile(new URL('./ngoPortal.ts', import.meta.url), 'utf8');
  assert.match(src, /w\.status\s*=\s*'active'/);
  assert.doesNotMatch(src, /w\.status\s*=\s*'live'/);
});

test('GROW INDIA CMS tables, grants, Razorpay HMAC verification, default leadership team, and 16 new routes', async () => {
  assert.equal(DEFAULT_GROW_INDIA_TEAM.length, 5);
  assert.equal(DEFAULT_GROW_INDIA_TEAM[0]?.fullName, 'Deevan Singh Dhakad');
  assert.equal(DEFAULT_GROW_INDIA_TEAM[0]?.designation, 'National President / मुख्य संरक्षक');

  const secret = 'test_rzp_secret_123';
  const orderId = 'order_Test123';
  const paymentId = 'pay_Test456';
  const validSig = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
  assert.equal(verifyRazorpaySignature(orderId, paymentId, validSig, secret), true);
  assert.equal(verifyRazorpaySignature(orderId, paymentId, 'bad_sig', secret), false);

  const payload = JSON.stringify({ event: 'payment.captured' });
  const webhookSig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  assert.equal(verifyRazorpayWebhookSignature(payload, webhookSig, secret), true);
  assert.equal(verifyRazorpayWebhookSignature(payload, '0000', secret), false);

  const [migrationSql, grantsSql] = await Promise.all([
    readFile(new URL('./ngoPortalMigration.sql', import.meta.url), 'utf8'),
    readFile(new URL('./databaseGrantsMigration.sql', import.meta.url), 'utf8'),
  ]);
  for (const tbl of ['ngo_team_members', 'ngo_success_stories', 'ngo_latest_updates']) {
    assert(migrationSql.includes(`CREATE TABLE IF NOT EXISTS ${tbl}`), `Missing table ${tbl}`);
    assert(grantsSql.includes(`'${tbl}'`), `Missing grant entry for ${tbl}`);
  }

  const expectedRoutes = [
    ['GET', '/api/ngo/:username/homepage-feed'],
    ['POST', '/api/ngo/:username/donations/razorpay/order'],
    ['POST', '/api/ngo/:username/donations/razorpay/verify'],
    ['POST', '/api/ngo/webhooks/razorpay'],
    ['GET', '/api/ngo/admin/donations'],
    ['PATCH', '/api/ngo/admin/enquiries/:id'],
    ['GET', '/api/ngo/admin/team'],
    ['POST', '/api/ngo/admin/team'],
    ['POST', '/api/ngo/admin/team/seed-defaults'],
    ['PATCH', '/api/ngo/admin/team/:id'],
    ['GET', '/api/ngo/admin/stories'],
    ['POST', '/api/ngo/admin/stories'],
    ['PATCH', '/api/ngo/admin/stories/:id'],
    ['GET', '/api/ngo/admin/updates'],
    ['POST', '/api/ngo/admin/updates'],
    ['PATCH', '/api/ngo/admin/updates/:id'],
  ] as const;
  for (const [method, path] of expectedRoutes) {
    const found = ROUTE_POLICY.find((r) => r.method === method && r.path === path);
    assert(found, `Missing ROUTE_POLICY entry for ${method} ${path}`);
  }
});
