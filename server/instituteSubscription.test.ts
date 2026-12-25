import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  buildUpiUri,
  calculateSubscriptionTotals,
  formatInrFromPaise,
  isValidUtr,
  normalizeUtr,
  resolveEffectiveSubscriptionStatus,
} from '../src/utils/subscription.js';
import { generateQrMatrix, generateQrSvgMarkup } from '../src/utils/qrCode.js';
import { validateAuditEvent } from './audit.js';
import { checkInstituteActiveSubscription } from './instituteSubscription.js';
import { MIGRATION_FILES } from './migrate.js';
import { decideRequest } from './surface.js';

const EXPECTED_TABLES = [
  'subscription_packages',
  'subscription_settings',
  'service_pricing',
  'institute_subscriptions',
  'subscription_payments',
  'payment_receipts',
  'payment_verifications',
  'payment_transactions',
  'payment_audit_logs',
  'subscription_renewals',
  'domain_renewals',
  'institute_homepage_listings',
] as const;

test('calculateSubscriptionTotals matches ELTNOY packages with 18% GST and custom GST', () => {
  const twoYear = calculateSubscriptionTotals(300_000, 1800);
  assert.equal(twoYear.baseFeeInr, 3000);
  assert.equal(twoYear.gstAmountInr, 540);
  assert.equal(twoYear.totalPayableInr, 3540);
  assert.equal(formatInrFromPaise(twoYear.totalPayablePaise), '₹3,540');

  const fiveYear = calculateSubscriptionTotals(500_000, 1800);
  assert.equal(fiveYear.baseFeeInr, 5000);
  assert.equal(fiveYear.gstAmountInr, 900);
  assert.equal(fiveYear.totalPayableInr, 5900);

  const fifteenYear = calculateSubscriptionTotals(1_000_000, 1800);
  assert.equal(fifteenYear.baseFeeInr, 10000);
  assert.equal(fifteenYear.gstAmountInr, 1800);
  assert.equal(fifteenYear.totalPayableInr, 11800);
  assert.equal(formatInrFromPaise(fifteenYear.totalPayablePaise), '₹11,800');

  const customGst = calculateSubscriptionTotals(1_000_000, 1200);
  assert.equal(customGst.gstRatePercent, 12);
  assert.equal(customGst.totalPayableInr, 11200);
});

test('UPI URI builder and pure-TS QR encoder generate a real scannable SVG QR matrix', () => {
  const uri = buildUpiUri({
    upiId: '8816876007@jio',
    payeeName: 'ELTNOY',
    amountPaise: 1_180_000,
    note: 'ELTNOY 15 Year Registration',
  });
  assert.ok(uri.startsWith('upi://pay?'));
  assert.ok(uri.includes('pa=8816876007%40jio'));
  assert.ok(uri.includes('pn=ELTNOY'));
  assert.ok(uri.includes('am=11800.00'));
  assert.ok(uri.includes('cu=INR'));

  const matrix = generateQrMatrix(uri);
  assert.ok(matrix.size >= 29 && matrix.size <= 57);
  assert.equal(matrix.modules.length, matrix.size * matrix.size);
  // Top-left finder pattern corner must be dark (1)
  assert.equal(matrix.modules[0], 1);

  const svg = generateQrSvgMarkup(uri);
  assert.ok(svg.startsWith('<svg '));
  assert.ok(svg.includes('<path d="M'));
  assert.ok(svg.endsWith('</svg>'));
});

test('UTR validation and normalization prevent malformed and case/punctuation duplicates', () => {
  assert.equal(isValidUtr('432198765432'), true);
  assert.equal(isValidUtr('UPI-2026-998877'), true);
  assert.equal(isValidUtr('12345'), false);
  assert.equal(isValidUtr('bad utr with spaces'), false);
  assert.equal(normalizeUtr('upi-2026-ab12'), normalizeUtr('UPI2026AB12'));
});

test('resolveEffectiveSubscriptionStatus enforces active expiry cleanly', () => {
  const now = new Date('2026-12-08T00:00:00.000Z');
  const active = resolveEffectiveSubscriptionStatus('active', '2028-12-08T00:00:00.000Z', now);
  assert.equal(active.isActive, true);
  assert.equal(active.effectiveStatus, 'active');
  assert.ok((active.daysRemaining ?? 0) > 700);

  const expired = resolveEffectiveSubscriptionStatus('active', '2026-12-07T23:59:59.000Z', now);
  assert.equal(expired.isActive, false);
  assert.equal(expired.effectiveStatus, 'expired');
  assert.equal(expired.daysRemaining, 0);

  const pending = resolveEffectiveSubscriptionStatus('pending_verification', null, now);
  assert.equal(pending.isActive, false);
  assert.equal(pending.effectiveStatus, 'pending_verification');
});

test('checkInstituteActiveSubscription blocks inactive/expired institutes and allows verified active ones', async () => {
  const emptyDb = { query: async () => ({ rows: [] }) };
  const none = await checkInstituteActiveSubscription(emptyDb, 'inst-1');
  assert.equal(none.active, false);
  assert.equal(none.status, 'not_submitted');

  const pendingDb = {
    query: async () => ({ rows: [{ status: 'pending_verification', expires_at: null, package_name: '15 Year Registration' }] }),
  };
  const pending = await checkInstituteActiveSubscription(pendingDb, 'inst-1');
  assert.equal(pending.active, false);
  assert.equal(pending.status, 'pending_verification');

  const activeDb = {
    query: async () => ({
      rows: [{ status: 'active', expires_at: '2041-12-08T00:00:00.000Z', package_name: '15 Year Registration' }],
    }),
  };
  const ok = await checkInstituteActiveSubscription(activeDb, 'inst-1', new Date('2026-12-08T00:00:00.000Z'));
  assert.equal(ok.active, true);
  assert.equal(ok.status, 'active');
});

test('subscriptionMigration.sql defines all 12 tables and is registered before databaseGrantsMigration.sql', async () => {
  const subIdx = MIGRATION_FILES.indexOf('subscriptionMigration.sql');
  const grantsIdx = MIGRATION_FILES.indexOf('databaseGrantsMigration.sql');
  assert.ok(subIdx !== -1, 'subscriptionMigration.sql must be in MIGRATION_FILES');
  assert.ok(subIdx < grantsIdx, 'subscriptionMigration.sql must run before databaseGrantsMigration.sql');

  const [migrationSql, grantsSql] = await Promise.all([
    readFile(new URL('./subscriptionMigration.sql', import.meta.url), 'utf8'),
    readFile(new URL('./databaseGrantsMigration.sql', import.meta.url), 'utf8'),
  ]);

  for (const table of EXPECTED_TABLES) {
    assert.match(migrationSql, new RegExp(`CREATE TABLE IF NOT EXISTS ${table}\\b`), `missing DDL for ${table}`);
    assert.match(grantsSql, new RegExp(`'${table}'`), `missing grant manifest entry for ${table}`);
  }
});

test('surface policy isolates public, institute, and Super Admin subscription routes', () => {
  assert.equal(decideRequest('marketing', 'GET', '/api/public/homepage-institutes').outcome, 'allow');
  assert.equal(decideRequest('admin', 'GET', '/api/public/homepage-institutes').outcome, 'deny');

  assert.equal(decideRequest('institution', 'GET', '/api/public/subscription-packages').outcome, 'allow');
  assert.equal(decideRequest('marketing', 'GET', '/api/public/subscription-packages').outcome, 'allow');

  const centerOverview = decideRequest('institution', 'GET', '/api/center/subscription/overview');
  assert.equal(centerOverview.outcome, 'allow');
  if (centerOverview.outcome === 'allow') assert.equal(centerOverview.auth, 'center');
  assert.equal(decideRequest('marketing', 'GET', '/api/center/subscription/overview').outcome, 'deny');

  const adminVerify = decideRequest('admin', 'POST', '/api/admin/subscriptions/payments/11111111-1111-4111-8111-111111111111/verify');
  assert.equal(adminVerify.outcome, 'allow');
  if (adminVerify.outcome === 'allow') assert.equal(adminVerify.auth, 'super_admin');
  assert.equal(decideRequest('institution', 'POST', '/api/admin/subscriptions/payments/11111111-1111-4111-8111-111111111111/verify').outcome, 'deny');
});

test('subscription audit contracts validate cleanly', () => {
  const submitted = validateAuditEvent({
    action: 'subscription.payment_submitted',
    actor: { type: 'user', userId: 'inst-1', role: 'center' },
    organizationId: 'inst-1',
    resourceId: 'pay-1',
    metadata: { payment_ref: 'SUB-PAY-2026-ABCDEF12', package_code: '15_year', amount_paise: 1_180_000, payment_type: 'initial' },
  });
  assert.equal(submitted.category, 'payment');

  const verified = validateAuditEvent({
    action: 'subscription.payment_verified',
    actor: { type: 'user', userId: 'admin-1', role: 'super_admin' },
    organizationId: 'inst-1',
    resourceId: 'pay-1',
    metadata: { payment_ref: 'SUB-PAY-2026-ABCDEF12', package_code: '15_year', amount_paise: 1_180_000, validity_years: 15 },
  });
  assert.equal(verified.retentionClass, 'financial');
});
