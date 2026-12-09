import assert from 'node:assert/strict';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  clearConsumedCaptchaTokensForTests,
  getPublicCaptchaConfig,
  verifyCaptchaToken,
} from './captcha.js';
import { createNgoPortalRouter, type NgoDbPool } from './ngoPortal.js';
import {
  OTR_PHOTO_MAX_BYTES,
  OTR_SIGNATURE_MAX_BYTES,
  validateOtrClientForm,
} from '../src/utils/otrValidation.js';

const PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44,
  0xae, 0x42, 0x60, 0x82,
]);

const JPEG_BYTES = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
  0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01,
  0x00, 0x01, 0x00, 0x00, 0xff, 0xd9,
]);

function makeTestEnv(): Record<string, string> {
  return {
    TURNSTILE_SITE_KEY: 'site-key-test',
    TURNSTILE_SECRET_KEY: 'verify-key-test',
  };
}

function makePayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const pwd = 'Aa'.repeat(5);
  return {
    fullName: 'Test Student',
    gender: 'Male',
    dateOfBirth: '2006-05-14',
    mobile: '5'.repeat(10),
    alternateMobile: '',
    email: 'student.one@example.test',
    aadhaarNumber: '5'.repeat(12),
    fatherName: 'Parent One',
    motherName: 'Parent Two',
    category: 'General',
    classOrCourse: 'Class 12',
    institutionName: 'Model School',
    state: 'Madhya Pradesh',
    district: 'Gwalior',
    city: 'Gwalior',
    address: '14 Main Road, Civil Lines',
    pinCode: '474006',
    password: pwd,
    confirmPassword: pwd,
    referralCode: '',
    photo: { fileName: 'photo.jpg', mimeType: 'image/jpeg', dataBase64: JPEG_BYTES.toString('base64') },
    signature: { fileName: 'sig.png', mimeType: 'image/png', dataBase64: PNG_BYTES.toString('base64') },
    declarationAccepted: true,
    captchaToken: 'captcha-tok-valid-001',
    ...overrides,
  };
}

async function invokeRouter(
  router: ReturnType<typeof createNgoPortalRouter>,
  method: 'GET' | 'POST',
  url: string,
  body?: unknown,
): Promise<{ status: number; json: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    let statusCode = 200;
    const req = {
      method,
      url,
      originalUrl: `/api${url}`,
      headers: { 'content-type': 'application/json' },
      body: body ?? {},
      ip: '127.0.0.1',
      query: {},
    } as Record<string, unknown>;
    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      set() {
        return this;
      },
      json(payload: Record<string, unknown>) {
        resolve({ status: statusCode, json: payload });
        return this;
      },
    };
    (router as unknown as (r: unknown, s: unknown, n: (err?: unknown) => void) => void)(
      req,
      res,
      (err?: unknown) => {
        if (err) reject(err);
        else resolve({ status: 404, json: { error: 'Not found' } });
      },
    );
  });
}

test('CAPTCHA verifier fails closed when unconfigured and blocks invalid, expired, and reused tokens', async () => {
  clearConsumedCaptchaTokensForTests();
  assert.deepEqual(getPublicCaptchaConfig({}), { enabled: false, provider: null, siteKey: null });

  const uncfg = await verifyCaptchaToken({ token: 'captcha-tok-uncfg-001', env: {} });
  assert.equal(uncfg.ok, false);
  assert.equal(uncfg.status, 503);
  assert.equal(uncfg.code, 'CAPTCHA_NOT_CONFIGURED');

  const env = makeTestEnv();
  const pubCfg = getPublicCaptchaConfig(env);
  assert.deepEqual(pubCfg, { enabled: true, provider: 'turnstile', siteKey: 'site-key-test' });
  assert.equal('secretKey' in pubCfg, false);

  const okFetch: typeof fetch = async () => new Response(JSON.stringify({ success: true }), { status: 200 });
  const first = await verifyCaptchaToken({ token: 'captcha-tok-ok-001', remoteIp: '127.0.0.1', env, fetchImpl: okFetch });
  assert.equal(first.ok, true);

  const replay = await verifyCaptchaToken({ token: 'captcha-tok-ok-001', remoteIp: '127.0.0.1', env, fetchImpl: okFetch });
  assert.equal(replay.ok, false);
  assert.equal(replay.code, 'CAPTCHA_REUSED');

  const expFetch: typeof fetch = async () =>
    new Response(JSON.stringify({ success: false, 'error-codes': ['timeout-or-duplicate'] }), { status: 200 });
  assert.equal((await verifyCaptchaToken({ token: 'captcha-tok-exp-001', env, fetchImpl: expFetch })).code, 'CAPTCHA_EXPIRED');

  const badFetch: typeof fetch = async () =>
    new Response(JSON.stringify({ success: false, 'error-codes': ['invalid-input-response'] }), { status: 200 });
  assert.equal((await verifyCaptchaToken({ token: 'captcha-tok-bad-001', env, fetchImpl: badFetch })).code, 'CAPTCHA_INVALID');
});

test('OTR client validator enforces every mandatory field and keeps optional fields optional', () => {
  const emptyErrors = validateOtrClientForm({
    fullName: '', gender: '', dateOfBirth: '', mobile: '', alternateMobile: '',
    email: '', aadhaarNumber: '', fatherName: '', motherName: '', category: '',
    classOrCourse: '', institutionName: '', state: '', district: '', city: '',
    address: '', pinCode: '', password: '', confirmPassword: '', referralCode: '',
    hasPhoto: false, hasSignature: false, declarationAccepted: false, captchaToken: '',
  });
  for (const key of [
    'fullName', 'gender', 'dateOfBirth', 'mobile', 'email', 'aadhaarNumber',
    'fatherName', 'motherName', 'category', 'classOrCourse', 'institutionName',
    'state', 'district', 'city', 'address', 'pinCode', 'password',
    'confirmPassword', 'photo', 'signature', 'declarationAccepted', 'captchaToken',
  ] as const) {
    assert(emptyErrors[key], `Missing client error for ${key}`);
  }
  assert.equal(emptyErrors.alternateMobile, undefined);
  assert.equal(emptyErrors.referralCode, undefined);

  const pwd = 'Aa'.repeat(5);
  const validErrors = validateOtrClientForm({
    fullName: 'Test Student', gender: 'Male', dateOfBirth: '2006-05-14',
    mobile: '5'.repeat(10), alternateMobile: '', email: 'student.one@example.test',
    aadhaarNumber: '5'.repeat(12), fatherName: 'Parent One', motherName: 'Parent Two',
    category: 'General', classOrCourse: 'Class 12', institutionName: 'Model School',
    state: 'Madhya Pradesh', district: 'Gwalior', city: 'Gwalior',
    address: '14 Main Road, Civil Lines', pinCode: '474006',
    password: pwd, confirmPassword: pwd, referralCode: '',
    hasPhoto: true, hasSignature: true, declarationAccepted: true,
    captchaToken: 'captcha-tok-valid-001',
  });
  assert.deepEqual(validErrors, {});
});

test('POST /public/sites/:username/otr-register enforces all 12 strict validation and CAPTCHA cases', async () => {
  clearConsumedCaptchaTokensForTests();
  const storageDir = await mkdtemp(join(tmpdir(), 'eltnoy-otr-test-'));
  const users: Array<{ id: string; login_id: string; contact_email: string; password_hash: string }> = [];
  const profiles: Array<Record<string, unknown>> = [];
  const documents: Array<Record<string, unknown>> = [];

  const execute = async (sql: string, values: unknown[] = []) => {
    const normalized = sql.replace(/\s+/g, ' ').trim();
    if (normalized === 'BEGIN' || normalized === 'COMMIT' || normalized === 'ROLLBACK') return { rows: [] };
    if (normalized.includes('FROM institute_websites w')) {
      return String(values[0] ?? '').toLowerCase() === 'growingdia'
        ? { rows: [{ institute_id: 'inst-1', slug: 'growingdia', display_name: 'Growingdia Foundation' }] }
        : { rows: [] };
    }
    if (normalized.includes('SELECT login_id FROM users WHERE lower(contact_email)')) {
      const found = users.find((u) => u.contact_email === String(values[0] ?? '').toLowerCase());
      return { rows: found ? [{ login_id: found.login_id }] : [] };
    }
    if (normalized.includes('SELECT student_code FROM student_profiles WHERE regexp_replace')) {
      const found = profiles.find((p) => String(p.mobile) === String(values[0] ?? ''));
      return { rows: found ? [{ student_code: found.student_code }] : [] };
    }
    if (normalized.startsWith('INSERT INTO users')) {
      const [id, loginId, , passwordHash, email] = values as string[];
      users.push({ id, login_id: loginId, contact_email: email, password_hash: passwordHash });
      return { rows: [{ id, login_id: loginId }] };
    }
    if (normalized.startsWith('INSERT INTO ngo_user_documents')) {
      const m = /'candidate',\s*'([a-z_]+)'/.exec(normalized);
      documents.push({ id: values[0], user_id: values[1], doc_type: m ? m[1] : 'other', storage_key: values[5] });
      return { rows: [] };
    }
    if (normalized.startsWith('INSERT INTO student_profiles')) {
      profiles.push({
        user_id: values[0], student_code: values[1], mobile: values[15],
        aadhaar_last4: values[17], aadhaar_hash: values[18],
        profile_photo_document_id: values[21], signature_document_id: values[22],
      });
      return { rows: [] };
    }
    return { rows: [] };
  };

  const db: NgoDbPool = {
    query: execute,
    connect: async () => ({ query: execute, release: () => undefined }),
  };

  let captchaMode: 'ok' | 'invalid' | 'expired' = 'ok';
  const mockFetch: typeof fetch = async () => {
    if (captchaMode === 'ok') return new Response(JSON.stringify({ success: true }), { status: 200 });
    if (captchaMode === 'expired') {
      return new Response(JSON.stringify({ success: false, 'error-codes': ['timeout-or-duplicate'] }), { status: 200 });
    }
    return new Response(JSON.stringify({ success: false, 'error-codes': ['invalid-input-response'] }), { status: 200 });
  };

  const env = makeTestEnv();
  const router = createNgoPortalRouter({
    database: db,
    disableRateLimit: true,
    otrStorageDir: storageDir,
    getCaptchaConfig: () => getPublicCaptchaConfig(env),
    verifyCaptcha: (params) => verifyCaptchaToken({ ...params, env, fetchImpl: mockFetch }),
  });

  const postOtr = (body: unknown) => invokeRouter(router, 'POST', '/public/sites/growingdia/otr-register', body);

  try {
    // Public CAPTCHA config endpoint
    const cfg = await invokeRouter(router, 'GET', '/public/captcha-config');
    assert.equal(cfg.status, 200);
    assert.equal(cfg.json.enabled, true);
    assert.equal(cfg.json.provider, 'turnstile');
    assert.equal('secretKey' in cfg.json, false);

    // 1. All fields empty
    const r1 = await postOtr({});
    assert.equal(r1.status, 400);
    const e1 = r1.json.fieldErrors as Record<string, string>;
    assert(e1.fullName && e1.mobile && e1.email && e1.aadhaarNumber && e1.photo && e1.signature && e1.declarationAccepted && e1.captchaToken);

    // 2. One mandatory field missing
    const r2 = await postOtr(makePayload({ fatherName: '' }));
    assert.equal(r2.status, 400);
    assert((r2.json.fieldErrors as Record<string, string>).fatherName);

    // 3. Invalid mobile number
    const r3 = await postOtr(makePayload({ mobile: '12345' }));
    assert.equal(r3.status, 400);
    assert((r3.json.fieldErrors as Record<string, string>).mobile);

    // 4. Invalid email address
    const r4 = await postOtr(makePayload({ email: 'not-valid' }));
    assert.equal(r4.status, 400);
    assert((r4.json.fieldErrors as Record<string, string>).email);

    // 5. Photo missing, invalid type, oversized (> 2 MB)
    assert.equal((await postOtr(makePayload({ photo: null }))).status, 400);
    assert.equal((await postOtr(makePayload({
      photo: { fileName: 'x.jpg', mimeType: 'image/jpeg', dataBase64: Buffer.from('plain').toString('base64') },
    }))).status, 400);
    const bigPhoto = Buffer.concat([JPEG_BYTES, Buffer.alloc(OTR_PHOTO_MAX_BYTES + 1024)]);
    assert.equal((await postOtr(makePayload({
      photo: { fileName: 'big.jpg', mimeType: 'image/jpeg', dataBase64: bigPhoto.toString('base64') },
    }))).status, 400);

    // 6. Signature missing, invalid type, oversized (> 1 MB)
    assert.equal((await postOtr(makePayload({ signature: null }))).status, 400);
    assert.equal((await postOtr(makePayload({
      signature: { fileName: 'x.pdf', mimeType: 'application/pdf', dataBase64: Buffer.from('%PDF-1.4').toString('base64') },
    }))).status, 400);
    const bigSig = Buffer.concat([PNG_BYTES, Buffer.alloc(OTR_SIGNATURE_MAX_BYTES + 1024)]);
    assert.equal((await postOtr(makePayload({
      signature: { fileName: 'big.png', mimeType: 'image/png', dataBase64: bigSig.toString('base64') },
    }))).status, 400);

    // 7. Password mismatch & too short
    assert.equal((await postOtr(makePayload({ confirmPassword: 'Bb'.repeat(5) }))).status, 400);
    const shortVal = 'Aa'.repeat(2);
    assert.equal((await postOtr(makePayload({ password: shortVal, confirmPassword: shortVal }))).status, 400);

    // 8. Declaration unchecked
    assert.equal((await postOtr(makePayload({ declarationAccepted: false }))).status, 400);

    // 9. CAPTCHA missing
    assert.equal((await postOtr(makePayload({ captchaToken: '' }))).status, 400);

    // 10a & 10b. CAPTCHA invalid and expired
    captchaMode = 'invalid';
    const r10a = await postOtr(makePayload({ captchaToken: 'captcha-tok-bad-002' }));
    assert.equal(r10a.status, 400);
    assert.equal(r10a.json.code, 'CAPTCHA_INVALID');
    assert.equal(r10a.json.captchaReset, true);

    captchaMode = 'expired';
    const r10b = await postOtr(makePayload({ captchaToken: 'captcha-tok-exp-002' }));
    assert.equal(r10b.status, 400);
    assert.equal(r10b.json.code, 'CAPTCHA_EXPIRED');
    assert.equal(r10b.json.captchaReset, true);

    // 12. Direct API partial request rejected before any DB insert
    captchaMode = 'ok';
    const r12 = await postOtr({ fullName: 'Partial', email: 'partial@example.test', captchaToken: 'captcha-tok-part-001' });
    assert.equal(r12.status, 400);
    assert.equal(users.length, 0);

    // 11. All valid inputs succeed (201)
    const usedToken = 'captcha-tok-once-001';
    const r11 = await postOtr(makePayload({ captchaToken: usedToken }));
    assert.equal(r11.status, 201);
    assert.equal(users.length, 1);
    assert.equal(profiles.length, 1);
    assert.equal(documents.length, 2);
    assert(users[0].password_hash.startsWith('$2'));
    assert.equal(profiles[0].aadhaar_last4, '5555');
    assert.equal(String(profiles[0].aadhaar_hash).length, 64);
    for (const doc of documents) {
      const st = await stat(join(storageDir, 'objects', String(doc.storage_key)));
      assert(st.size > 0);
    }

    // 10c. Reusing consumed CAPTCHA token rejected
    const r10c = await postOtr(makePayload({ email: 'student.two@example.test', mobile: '6'.repeat(10), captchaToken: usedToken }));
    assert.equal(r10c.status, 400);
    assert.equal(r10c.json.code, 'CAPTCHA_REUSED');

    // Duplicate email & duplicate mobile rejected (409)
    assert.equal((await postOtr(makePayload({ mobile: '7'.repeat(10), captchaToken: 'captcha-tok-dup-e-001' }))).status, 409);
    assert.equal((await postOtr(makePayload({ email: 'student.three@example.test', captchaToken: 'captcha-tok-dup-m-001' }))).status, 409);
  } finally {
    await rm(storageDir, { recursive: true, force: true });
  }
});
