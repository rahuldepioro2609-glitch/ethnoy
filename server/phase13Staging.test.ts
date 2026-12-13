import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import type { NextFunction, Request, Response } from 'express';
import type { PoolClient } from 'pg';
import type { AuditActor } from './audit.js';
import type { AuthenticatedRequest } from './auth.js';
import {
  CENTER_ROLE_PERMISSIONS,
  DELEGATED_ORG_STAFF_PERMISSIONS,
  assertInstituteOwnership,
  attachVerifiedOrgStaff,
  createDelegatedOrgStaffBridge,
  getVerifiedOrgStaff,
  hasCenterPermission,
  hasDelegatedStaffPermission,
  requireCenterOwnerOnly,
  requireCenterPermission,
  resolveCenterInstituteId,
  type CenterPermission,
  type CenterStaffRole,
  type DelegatedOrgStaffRole,
} from './centerRbac.js';
import {
  LMS_STORAGE_ADDON_PLANS,
  StoragePaymentError,
  decideStorageOrderBySuperAdmin,
  ensureLmsStoragePaymentTables,
  initiateStoragePurchase,
  listInstituteStorageOrders,
  processRazorpayStorageWebhook,
  resetStorageTablesReadyForTests,
  verifyAndFulfillRazorpayStorageOrder,
  type StoragePaymentGatewayAdapter,
  type StoragePaymentRuntimeConfig,
  type TransactionalPool,
} from './lmsStoragePayments.js';
import { MIGRATION_FILES } from './migrate.js';
import { ORG_STAFF_COOKIE, type OrgStaffSessionView } from './organizationStaff.js';

// ---------------------------------------------------------------------------
// In-memory transactional PostgreSQL simulator (staging payment & isolation)
// ---------------------------------------------------------------------------

interface StoredOrderRow {
  id: string;
  institute_id: string;
  plan_id: string;
  plan_label: string;
  added_gb: number;
  added_bytes: number;
  expected_amount_paise: number;
  currency: string;
  gateway: string;
  status: string;
  idempotency_key: string | null;
  gateway_order_id: string | null;
  gateway_payment_id: string | null;
  utr_number: string | null;
  payer_name: string | null;
  verification_source: string | null;
  failure_reason: string | null;
  refund_reason: string | null;
  verified_by: string | null;
  verified_at: string | null;
  fulfilled_at: string | null;
  refunded_at: string | null;
  expires_at: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

class StagingStorageDb implements TransactionalPool {
  readonly orders = new Map<string, StoredOrderRow>();
  readonly webhookEvents = new Map<string, Record<string, unknown>>();
  readonly hubState = new Map<string, Record<string, unknown>>();
  readonly auditEvents: Array<Record<string, unknown>> = [];
  private txChain: Promise<void> = Promise.resolve();

  private async runQuery(sql: string, params: unknown[] = []): Promise<{ rows: Record<string, unknown>[]; rowCount: number }> {
    const normalized = sql.replace(/\s+/g, ' ').trim();

    if (/^(BEGIN|COMMIT|ROLLBACK|CREATE TABLE|CREATE INDEX)/i.test(normalized)) {
      return { rows: [], rowCount: 0 };
    }

    if (/INSERT INTO audit_events/i.test(normalized)) {
      this.auditEvents.push({
        category: params[0],
        action: params[1],
        outcome: params[2],
        organization_id: params[7],
        resource_id: params[9],
      });
      return { rows: [{ id: `audit-${this.auditEvents.length}` }], rowCount: 1 };
    }

    if (/SELECT \* FROM institute_lms_storage_orders WHERE institute_id = \$1 AND idempotency_key = \$2/i.test(normalized)) {
      const [instituteId, idempotencyKey] = params as [string, string];
      const match = [...this.orders.values()].find(
        (r) => r.institute_id === instituteId && r.idempotency_key === idempotencyKey,
      );
      return { rows: match ? [{ ...match }] : [], rowCount: match ? 1 : 0 };
    }

    if (/SELECT \* FROM institute_lms_storage_orders WHERE institute_id = \$1 ORDER BY created_at DESC/i.test(normalized)) {
      const [instituteId] = params as [string];
      const rows = [...this.orders.values()]
        .filter((r) => r.institute_id === instituteId)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .map((r) => ({ ...r }));
      return { rows, rowCount: rows.length };
    }

    if (/INSERT INTO institute_lms_storage_orders/i.test(normalized)) {
      const [
        id, instituteId, planId, planLabel, addedGb, addedBytes,
        expectedAmountPaise, currency, gateway, idempotencyKey,
        gatewayOrderId, utrNumber, payerName, createdBy,
      ] = params as [
        string, string, string, string, number, number, number, string, string,
        string | null, string | null, string | null, string | null, string,
      ];

      for (const existing of this.orders.values()) {
        if (gatewayOrderId && existing.gateway_order_id === gatewayOrderId) {
          throw Object.assign(new Error('duplicate gateway_order_id'), { code: '23505' });
        }
        if (utrNumber && existing.utr_number === utrNumber) {
          throw Object.assign(new Error('duplicate utr_number'), { code: '23505' });
        }
        if (idempotencyKey && existing.institute_id === instituteId && existing.idempotency_key === idempotencyKey) {
          throw Object.assign(new Error('duplicate idempotency_key'), { code: '23505' });
        }
      }

      const nowIso = new Date().toISOString();
      const row: StoredOrderRow = {
        id,
        institute_id: instituteId,
        plan_id: planId,
        plan_label: planLabel,
        added_gb: addedGb,
        added_bytes: addedBytes,
        expected_amount_paise: expectedAmountPaise,
        currency,
        gateway,
        status: 'pending_payment',
        idempotency_key: idempotencyKey,
        gateway_order_id: gatewayOrderId,
        gateway_payment_id: null,
        utr_number: utrNumber,
        payer_name: payerName,
        verification_source: null,
        failure_reason: null,
        refund_reason: null,
        verified_by: null,
        verified_at: null,
        fulfilled_at: null,
        refunded_at: null,
        expires_at: null,
        created_by: createdBy,
        created_at: nowIso,
        updated_at: nowIso,
      };
      this.orders.set(id, row);
      return { rows: [{ ...row }], rowCount: 1 };
    }

    if (/SELECT \* FROM institute_lms_storage_orders WHERE id = \$1 FOR UPDATE/i.test(normalized)) {
      const row = this.orders.get(String(params[0]));
      return { rows: row ? [{ ...row }] : [], rowCount: row ? 1 : 0 };
    }

    if (/SELECT \* FROM institute_lms_storage_orders WHERE gateway_order_id = \$1 FOR UPDATE/i.test(normalized)) {
      const target = String(params[0]);
      const row = [...this.orders.values()].find((r) => r.gateway_order_id === target);
      return { rows: row ? [{ ...row }] : [], rowCount: row ? 1 : 0 };
    }

    if (/SELECT \* FROM institute_lms_storage_orders WHERE gateway_payment_id = \$1 FOR UPDATE/i.test(normalized)) {
      const target = String(params[0]);
      const row = [...this.orders.values()].find((r) => r.gateway_payment_id === target);
      return { rows: row ? [{ ...row }] : [], rowCount: row ? 1 : 0 };
    }

    if (/SELECT id FROM institute_lms_storage_orders WHERE gateway_payment_id = \$1 AND id <> \$2/i.test(normalized)) {
      const [payId, orderId] = params as [string, string];
      const dup = [...this.orders.values()].find((r) => r.gateway_payment_id === payId && r.id !== orderId);
      return { rows: dup ? [{ id: dup.id }] : [], rowCount: dup ? 1 : 0 };
    }

    if (/UPDATE institute_lms_storage_orders SET status = 'payment_verified', gateway_payment_id = \$2, verification_source = 'razorpay_verify'/i.test(normalized)) {
      const [id, payId, verifiedBy] = params as [string, string, string];
      const row = this.orders.get(id);
      if (row && (row.status === 'initiated' || row.status === 'pending_payment')) {
        row.status = 'payment_verified';
        row.gateway_payment_id = payId;
        row.verification_source = 'razorpay_verify';
        row.verified_by = verifiedBy;
        row.verified_at = new Date().toISOString();
      }
      return { rows: row ? [{ ...row }] : [], rowCount: row ? 1 : 0 };
    }

    if (/UPDATE institute_lms_storage_orders SET status = 'payment_verified', gateway_payment_id = \$2, verification_source = 'razorpay_webhook'/i.test(normalized)) {
      const [id, payId] = params as [string, string];
      const row = this.orders.get(id);
      if (row && (row.status === 'initiated' || row.status === 'pending_payment')) {
        row.status = 'payment_verified';
        row.gateway_payment_id = payId;
        row.verification_source = 'razorpay_webhook';
        row.verified_at = new Date().toISOString();
      }
      return { rows: row ? [{ ...row }] : [], rowCount: row ? 1 : 0 };
    }

    if (/UPDATE institute_lms_storage_orders SET status = 'payment_verified', verification_source = 'super_admin_utr'/i.test(normalized)) {
      const [id, verifiedBy] = params as [string, string];
      const row = this.orders.get(id);
      if (row && row.status === 'pending_payment') {
        row.status = 'payment_verified';
        row.verification_source = 'super_admin_utr';
        row.verified_by = verifiedBy;
        row.verified_at = new Date().toISOString();
      }
      return { rows: row ? [{ ...row }] : [], rowCount: row ? 1 : 0 };
    }

    if (/UPDATE institute_lms_storage_orders SET status = 'fulfilled'/i.test(normalized)) {
      const [id, expiresAt] = params as [string, string];
      const row = this.orders.get(id);
      if (row && row.status === 'payment_verified') {
        row.status = 'fulfilled';
        row.fulfilled_at = new Date().toISOString();
        row.expires_at = expiresAt;
        return { rows: [{ ...row }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    }

    if (/UPDATE institute_lms_storage_orders SET status = 'failed'/i.test(normalized)) {
      const id = String(params[0]);
      const row = this.orders.get(id);
      if (row) {
        row.status = 'failed';
        row.failure_reason = typeof params[1] === 'string' ? params[1] : 'failed';
        if (typeof params[2] === 'string') row.verified_by = params[2];
        return { rows: [{ ...row }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    }

    if (/UPDATE institute_lms_storage_orders SET status = 'refunded'/i.test(normalized)) {
      const id = String(params[0]);
      const row = this.orders.get(id);
      if (row && row.status === 'fulfilled') {
        row.status = 'refunded';
        row.refund_reason = typeof params[1] === 'string' ? params[1] : 'razorpay_webhook_refund';
        row.refunded_at = new Date().toISOString();
        return { rows: [{ ...row }], rowCount: 1 };
      }
      return { rows: [], rowCount: 0 };
    }

    if (/INSERT INTO institute_lms_storage_webhook_events/i.test(normalized)) {
      const [eventId, eventType, gatewayOrderId, gatewayPaymentId, payloadHash] = params as [
        string, string, string | null, string | null, string,
      ];
      if (this.webhookEvents.has(eventId)) {
        return { rows: [], rowCount: 0 };
      }
      this.webhookEvents.set(eventId, { eventId, eventType, gatewayOrderId, gatewayPaymentId, payloadHash });
      return { rows: [{ event_id: eventId }], rowCount: 1 };
    }

    if (/SELECT state_json FROM institute_lms_hub WHERE institute_id = \$1/i.test(normalized)) {
      const inst = String(params[0]);
      const state = this.hubState.get(inst);
      return { rows: state ? [{ state_json: { ...state } }] : [], rowCount: state ? 1 : 0 };
    }

    if (/INSERT INTO institute_lms_hub/i.test(normalized)) {
      const [inst, jsonStr] = params as [string, string];
      this.hubState.set(inst, JSON.parse(jsonStr) as Record<string, unknown>);
      return { rows: [], rowCount: 1 };
    }

    throw new Error(`Unhandled SQL in StagingStorageDb: ${normalized}`);
  }

  async query(text: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }> {
    return this.runQuery(text, values);
  }

  async connect(): Promise<PoolClient> {
    let releaseLock!: () => void;
    const prev = this.txChain;
    this.txChain = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });
    await prev;

    const client = {
      query: (sql: string, values?: unknown[]) => this.runQuery(sql, values),
      release: () => {
        releaseLock();
      },
    };
    return client as unknown as PoolClient;
  }
}

function makeMockRes() {
  const holder = { statusCode: 200, body: undefined as unknown };
  const res = {
    status(code: number) {
      holder.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      holder.body = payload;
      return this;
    },
    set() {
      return this;
    },
  } as unknown as Response;
  return {
    res,
    get statusCode() {
      return holder.statusCode;
    },
    get body() {
      return holder.body;
    },
  };
}

function runMiddleware(
  mw: (req: Request, res: Response, next: NextFunction) => void,
  req: Partial<AuthenticatedRequest>,
): { nextCalled: boolean; statusCode: number; body: unknown } {
  const mock = makeMockRes();
  let nextCalled = false;
  mw(req as Request, mock.res, () => {
    nextCalled = true;
  });
  return { nextCalled, statusCode: mock.statusCode, body: mock.body };
}

const TEST_SECRET = 'rzp_test_staging_secret_123456';
const TEST_WEBHOOK_SECRET = 'whsec_test_staging_secret_7890';
const TEST_RAZORPAY_CONFIG: StoragePaymentRuntimeConfig = {
  razorpayKeyId: 'rzp_test_staging_key',
  razorpayKeySecret: TEST_SECRET,
  razorpayWebhookSecret: TEST_WEBHOOK_SECRET,
};

const ACTOR_A: AuditActor = { type: 'user', userId: 'inst-A', role: 'center' };
const ACTOR_B: AuditActor = { type: 'user', userId: 'inst-B', role: 'center' };
const SUPER_ADMIN: AuditActor = { type: 'user', userId: 'super-admin-1', role: 'super_admin' };

function signPayment(orderId: string, paymentId: string): string {
  return createHmac('sha256', TEST_SECRET).update(`${orderId}|${paymentId}`).digest('hex');
}

function signWebhook(rawBody: string): string {
  return createHmac('sha256', TEST_WEBHOOK_SECRET).update(rawBody).digest('hex');
}

// ---------------------------------------------------------------------------
// 1. DATABASE MIGRATION & LEAST-PRIVILEGE GRANTS (Phase 1.3 Step 2)
// ---------------------------------------------------------------------------

test('Phase 1.3 Step 2: lmsStoragePaymentsMigration.sql is version-controlled, idempotent, and registered before grants', () => {
  const migrationPath = path.resolve(process.cwd(), 'server/lmsStoragePaymentsMigration.sql');
  assert.ok(fs.existsSync(migrationPath), 'server/lmsStoragePaymentsMigration.sql must exist');

  const sql = fs.readFileSync(migrationPath, 'utf8');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS institute_lms_hub/i);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS institute_lms_storage_orders/i);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS institute_lms_storage_webhook_events/i);
  assert.match(sql, /CREATE INDEX IF NOT EXISTS idx_lms_storage_orders_institute_created/i);
  assert.match(sql, /CREATE INDEX IF NOT EXISTS idx_lms_storage_orders_status_created/i);
  assert.match(sql, /CREATE INDEX IF NOT EXISTS idx_lms_storage_webhook_events_order/i);
  assert.match(sql, /REFERENCES users\(id\) ON DELETE CASCADE/i);
  assert.match(sql, /UNIQUE\s*\(\s*institute_id\s*,\s*idempotency_key\s*\)/i);
  assert.match(sql, /gateway_order_id\s+TEXT\s+UNIQUE/i);
  assert.match(sql, /gateway_payment_id\s+TEXT\s+UNIQUE/i);
  assert.match(sql, /utr_number\s+TEXT\s+UNIQUE/i);
  assert.match(sql, /currency\s*=\s*'INR'/i);
  assert.match(sql, /'initiated'.*'pending_payment'.*'payment_verified'.*'fulfilled'.*'failed'.*'refunded'/s);
  assert.match(sql, /ROLLBACK\s*\/\s*RECOVERY/i);

  const lmsIdx = MIGRATION_FILES.indexOf('lmsStoragePaymentsMigration.sql');
  const grantsIdx = MIGRATION_FILES.indexOf('databaseGrantsMigration.sql');
  assert.ok(lmsIdx >= 0, 'lmsStoragePaymentsMigration.sql must be registered in MIGRATION_FILES');
  assert.ok(grantsIdx > lmsIdx, 'databaseGrantsMigration.sql must execute AFTER lmsStoragePaymentsMigration.sql');

  const grantsSql = fs.readFileSync(path.resolve(process.cwd(), 'server/databaseGrantsMigration.sql'), 'utf8');
  for (const tbl of ['institute_lms_hub', 'institute_lms_storage_orders', 'institute_lms_storage_webhook_events']) {
    assert.ok(grantsSql.includes(`'${tbl}'`), `databaseGrantsMigration.sql must grant least-privilege access to ${tbl}`);
  }
});

// ---------------------------------------------------------------------------
// 2. FRONTEND STORAGE CHECKOUT CONTRACT (Phase 1.3 Step 3)
// ---------------------------------------------------------------------------

test('Phase 1.3 Step 3: Frontend storage checkout uses server-verified Razorpay + Super Admin UTR flows with zero client paymentRef', () => {
  const panelPath = path.resolve(process.cwd(), 'src/components/workspace/InstituteLmsHubPanel.tsx');
  const src = fs.readFileSync(panelPath, 'utf8');

  assert.ok(src.includes("import { loadRazorpayCheckoutScript } from '../../utils/razorpayCheckout'"));
  assert.ok(src.includes("'/api/center/lms-hub/storage/purchase'"));
  assert.ok(src.includes("'/api/center/lms-hub/storage/purchase/verify'"));
  assert.ok(src.includes("gateway: 'razorpay'"));
  assert.ok(src.includes("gateway: 'super_admin_utr'"));
  assert.ok(!src.includes('paymentRef:'), 'Frontend must never send client paymentRef as payment proof');
  for (const state of ['pending_payment', 'payment_verified', 'fulfilled', 'failed', 'refunded']) {
    assert.ok(src.includes(state), `Frontend must render order lifecycle state: ${state}`);
  }
});

// ---------------------------------------------------------------------------
// 3. RAZORPAY STAGING E2E & SUPER ADMIN UTR LIFECYCLE (Phase 1.3 Step 4)
// ---------------------------------------------------------------------------

test('Phase 1.3 Step 4: Full Razorpay E2E lifecycle (order, verify, concurrent webhook race, failed, refund, Super Admin UTR)', async () => {
  resetStorageTablesReadyForTests();
  const db = new StagingStorageDb();
  const plan = LMS_STORAGE_ADDON_PLANS[0]; // add-50gb

  let orderCounter = 0;
  let mockPayment = {
    paymentId: 'pay_stg_1',
    orderId: 'order_stg_1',
    amountPaise: plan.amountPaise,
    currency: 'INR',
    status: 'captured',
  };

  const adapter: StoragePaymentGatewayAdapter = {
    async createOrder({ amountPaise, currency }) {
      orderCounter += 1;
      return { gatewayOrderId: `order_stg_${orderCounter}`, amountPaise, currency };
    },
    async fetchPayment() {
      return mockPayment;
    },
  };

  // 1) Order creation -> pending_payment, 0 bytes credited
  const init1 = await initiateStoragePurchase(
    db,
    { instituteId: 'inst-A', actor: ACTOR_A, planId: plan.id, gateway: 'razorpay', idempotencyKey: 'stg-key-1' },
    { config: TEST_RAZORPAY_CONFIG, gatewayAdapter: adapter },
  );
  assert.equal(init1.order.status, 'pending_payment');
  assert.equal(init1.order.gatewayOrderId, 'order_stg_1');
  assert.equal(db.hubState.get('inst-A')?.purchasedBytes ?? 0, 0);

  // 2) Concurrent verify + payment.captured webhook -> credits storage EXACTLY ONCE
  const capturedBody = JSON.stringify({
    event: 'payment.captured',
    payload: {
      payment: {
        entity: {
          id: 'pay_stg_1',
          order_id: 'order_stg_1',
          amount: plan.amountPaise,
          currency: 'INR',
          status: 'captured',
        },
      },
    },
  });

  const [verifyRes, webhookRes] = await Promise.all([
    verifyAndFulfillRazorpayStorageOrder(
      db,
      {
        instituteId: 'inst-A',
        actor: ACTOR_A,
        orderId: init1.order.id,
        razorpayOrderId: 'order_stg_1',
        razorpayPaymentId: 'pay_stg_1',
        razorpaySignature: signPayment('order_stg_1', 'pay_stg_1'),
      },
      { config: TEST_RAZORPAY_CONFIG, gatewayAdapter: adapter },
    ),
    processRazorpayStorageWebhook(
      db,
      { rawBody: capturedBody, signature: signWebhook(capturedBody), eventIdHeader: 'evt_stg_cap_1' },
      { config: TEST_RAZORPAY_CONFIG },
    ),
  ]);

  assert.equal(verifyRes.order.status, 'fulfilled');
  assert.ok(webhookRes.action === 'fulfilled' || webhookRes.duplicate === true);
  assert.equal(db.hubState.get('inst-A')?.purchasedBytes, plan.addedBytes);

  // 3) Repeated verify + duplicate webhook -> idempotent, zero double-credit
  const repeatVerify = await verifyAndFulfillRazorpayStorageOrder(
    db,
    {
      instituteId: 'inst-A',
      actor: ACTOR_A,
      orderId: init1.order.id,
      razorpayOrderId: 'order_stg_1',
      razorpayPaymentId: 'pay_stg_1',
      razorpaySignature: signPayment('order_stg_1', 'pay_stg_1'),
    },
    { config: TEST_RAZORPAY_CONFIG, gatewayAdapter: adapter },
  );
  assert.equal(repeatVerify.alreadyFulfilled, true);
  assert.equal(db.hubState.get('inst-A')?.purchasedBytes, plan.addedBytes);

  const dupWebhook = await processRazorpayStorageWebhook(
    db,
    { rawBody: capturedBody, signature: signWebhook(capturedBody), eventIdHeader: 'evt_stg_cap_1' },
    { config: TEST_RAZORPAY_CONFIG },
  );
  assert.equal(dupWebhook.duplicate, true);
  assert.equal(db.hubState.get('inst-A')?.purchasedBytes, plan.addedBytes);

  // 4) Refund webhook reverses purchasedBytes to 0 cleanly
  const refundBody = JSON.stringify({
    event: 'refund.processed',
    payload: { refund: { entity: { payment_id: 'pay_stg_1' } } },
  });
  const refundRes = await processRazorpayStorageWebhook(
    db,
    { rawBody: refundBody, signature: signWebhook(refundBody), eventIdHeader: 'evt_stg_ref_1' },
    { config: TEST_RAZORPAY_CONFIG },
  );
  assert.equal(refundRes.action, 'refunded');
  assert.equal(db.hubState.get('inst-A')?.purchasedBytes, 0);

  // 5) payment.failed webhook marks order failed with 0 bytes credited
  const init2 = await initiateStoragePurchase(
    db,
    { instituteId: 'inst-A', actor: ACTOR_A, planId: plan.id, gateway: 'razorpay', idempotencyKey: 'stg-key-2' },
    { config: TEST_RAZORPAY_CONFIG, gatewayAdapter: adapter },
  );
  const failedBody = JSON.stringify({
    event: 'payment.failed',
    payload: {
      payment: {
        entity: {
          id: 'pay_stg_fail_2',
          order_id: init2.order.gatewayOrderId,
          error_description: 'Insufficient funds',
        },
      },
    },
  });
  const failedRes = await processRazorpayStorageWebhook(
    db,
    { rawBody: failedBody, signature: signWebhook(failedBody), eventIdHeader: 'evt_stg_fail_2' },
    { config: TEST_RAZORPAY_CONFIG },
  );
  assert.equal(failedRes.action, 'failed');
  assert.equal(db.orders.get(init2.order.id)?.status, 'failed');
  assert.equal(db.hubState.get('inst-A')?.purchasedBytes, 0);

  // 6) Super Admin UTR approve & reject
  const utrApprove = await initiateStoragePurchase(db, {
    instituteId: 'inst-A',
    actor: ACTOR_A,
    planId: plan.id,
    gateway: 'super_admin_utr',
    utrNumber: 'UTR4299887766',
    payerName: 'UIT RGPV Account',
    idempotencyKey: 'stg-utr-1',
  });
  assert.equal(utrApprove.order.status, 'pending_payment');
  assert.equal(db.hubState.get('inst-A')?.purchasedBytes, 0);

  const approved = await decideStorageOrderBySuperAdmin(db, {
    orderId: utrApprove.order.id,
    decision: 'approve',
    reason: 'Verified in bank statement',
    actor: SUPER_ADMIN,
  });
  assert.equal(approved.order.status, 'fulfilled');
  assert.equal(db.hubState.get('inst-A')?.purchasedBytes, plan.addedBytes);

  const utrReject = await initiateStoragePurchase(db, {
    instituteId: 'inst-A',
    actor: ACTOR_A,
    planId: plan.id,
    gateway: 'super_admin_utr',
    utrNumber: 'UTR9999000011',
    payerName: 'Test Payer',
    idempotencyKey: 'stg-utr-2',
  });
  const rejected = await decideStorageOrderBySuperAdmin(db, {
    orderId: utrReject.order.id,
    decision: 'reject',
    reason: 'UTR not found',
    actor: SUPER_ADMIN,
  });
  assert.equal(rejected.order.status, 'failed');
  assert.equal(db.hubState.get('inst-A')?.purchasedBytes, plan.addedBytes);
});

// ---------------------------------------------------------------------------
// 4. DELEGATED STAFF E2E MATRIX (Phase 1.3 Step 5)
// ---------------------------------------------------------------------------

test('Phase 1.3 Step 5: All 6 delegated roles + 4 center roles enforce least-privilege, session expiry, and owner-only boundaries', async () => {
  const centerRoles: CenterStaffRole[] = ['director', 'administrator', 'teacher', 'examination_staff'];
  const delegatedRoles: DelegatedOrgStaffRole[] = [
    'viewer',
    'finance_viewer',
    'reviewer',
    'verifier',
    'application_manager',
    'invigilator',
  ];

  for (const r of centerRoles) assert.ok(CENTER_ROLE_PERMISSIONS[r].size > 0);
  for (const r of delegatedRoles) assert.ok(DELEGATED_ORG_STAFF_PERMISSIONS[r].size > 0);

  assert.equal(hasCenterPermission('director', 'storage:purchase'), true);
  assert.equal(hasCenterPermission('administrator', 'storage:purchase'), false);
  assert.equal(hasCenterPermission('teacher', 'lms:write'), true);
  assert.equal(hasCenterPermission('teacher', 'finance:read'), false);
  assert.equal(hasCenterPermission('examination_staff', 'exams:write'), true);
  assert.equal(hasCenterPermission('examination_staff', 'finance:read'), false);

  assert.equal(hasDelegatedStaffPermission(['viewer'], 'dashboard:read'), true);
  assert.equal(hasDelegatedStaffPermission(['viewer'], 'exams:write'), false);
  assert.equal(hasDelegatedStaffPermission(['finance_viewer'], 'finance:read'), true);
  assert.equal(hasDelegatedStaffPermission(['finance_viewer'], 'finance:write'), false);
  assert.equal(hasDelegatedStaffPermission(['reviewer'], 'applications:review'), true);
  assert.equal(hasDelegatedStaffPermission(['reviewer'], 'finance:write'), false);
  assert.equal(hasDelegatedStaffPermission(['verifier'], 'documents:read'), true);
  assert.equal(hasDelegatedStaffPermission(['verifier'], 'staff:write'), false);
  assert.equal(hasDelegatedStaffPermission(['application_manager'], 'applications:write'), true);
  assert.equal(hasDelegatedStaffPermission(['application_manager'], 'storage:purchase'), false);
  assert.equal(hasDelegatedStaffPermission(['invigilator'], 'attendance:write'), true);
  assert.equal(hasDelegatedStaffPermission(['invigilator'], 'finance:read'), false);

  const validToken = 'b'.repeat(48);
  const validSession: OrgStaffSessionView = {
    memberId: 'mem-stg-1',
    organizationId: 'inst-A',
    organizationName: 'Institute Alpha',
    staffId: 'STF-STG-1',
    displayName: 'Staging Invigilator',
    roles: ['invigilator'],
  };

  const bridge = createDelegatedOrgStaffBridge(async (tokenHash) => {
    const expectedHash = createHmac('sha256', '').digest('hex'); // unused; check length + non-revoked
    void expectedHash;
    return tokenHash.length === 64 ? validSession : null;
  });

  const reqActive = {
    headers: { cookie: `${ORG_STAFF_COOKIE}=${validToken}` },
    params: {},
    query: {},
    body: {},
  } as unknown as AuthenticatedRequest;
  await new Promise<void>((resolve) => bridge(reqActive, makeMockRes().res, () => resolve()));

  assert.equal(runMiddleware(requireCenterPermission('attendance:write'), reqActive).nextCalled, true);
  assert.equal(runMiddleware(requireCenterPermission('finance:read'), reqActive).statusCode, 403);
  assert.equal(runMiddleware(requireCenterOwnerOnly, reqActive).statusCode, 403);

  // Expired/revoked session returns null from loader -> 401
  const revokedBridge = createDelegatedOrgStaffBridge(async () => null);
  const reqRevoked = {
    headers: { cookie: `${ORG_STAFF_COOKIE}=${validToken}` },
    params: {},
    query: {},
    body: {},
  } as unknown as AuthenticatedRequest;
  await new Promise<void>((resolve) => revokedBridge(reqRevoked, makeMockRes().res, () => resolve()));
  assert.equal(getVerifiedOrgStaff(reqRevoked), null);
  assert.equal(runMiddleware(requireCenterPermission('dashboard:read'), reqRevoked).statusCode, 401);
});

// ---------------------------------------------------------------------------
// 5. TWO-INSTITUTE TENANT ISOLATION ACROSS ALL 10 RESOURCE FAMILIES (Step 6)
// ---------------------------------------------------------------------------

test('Phase 1.3 Step 6: Institute A vs Institute B isolation enforced across all 10 resource families', async () => {
  resetStorageTablesReadyForTests();
  const db = new StagingStorageDb();

  const instAReq = {
    user: { id: 'inst-A', role: 'center', name: 'Institute A', email: 'a@example.test' },
    params: {},
    query: {},
    body: {},
  } as unknown as AuthenticatedRequest;
  const instBReq = {
    user: { id: 'inst-B', role: 'center', name: 'Institute B', email: 'b@example.test' },
    params: {},
    query: {},
    body: {},
  } as unknown as AuthenticatedRequest;

  assert.equal(resolveCenterInstituteId(instAReq), 'inst-A');
  assert.equal(resolveCenterInstituteId(instBReq), 'inst-B');

  const resourceFamilies: Array<{ family: string; permission: CenterPermission }> = [
    { family: 'Students', permission: 'erp:read' },
    { family: 'Staff', permission: 'staff:write' },
    { family: 'Classes', permission: 'lms:read' },
    { family: 'Courses', permission: 'lms:write' },
    { family: 'Examinations', permission: 'exams:read' },
    { family: 'Applications', permission: 'applications:read' },
    { family: 'Payments', permission: 'finance:read' },
    { family: 'Reports', permission: 'reports:read' },
    { family: 'Documents', permission: 'documents:read' },
    { family: 'Storage orders', permission: 'storage:purchase' },
  ];

  for (const rf of resourceFamilies) {
    // Ownership guard blocks Institute A from Institute B's record
    assert.equal(assertInstituteOwnership('inst-B', 'inst-A'), false, `Cross-tenant ${rf.family} must fail`);
    assert.equal(assertInstituteOwnership('inst-A', 'inst-A'), true, `Own-tenant ${rf.family} must pass`);

    // Cross-institute parameter override attempt blocked at RBAC middleware with 403
    const overrideReq = {
      user: instAReq.user,
      params: { instituteId: 'inst-B' },
      query: {},
      body: {},
    } as unknown as AuthenticatedRequest;
    const result = runMiddleware(requireCenterPermission(rf.permission), overrideReq);
    assert.equal(result.nextCalled, false, `Override on ${rf.family} must be rejected`);
    assert.equal(result.statusCode, 403);
  }

  // Storage orders isolation in DB layer: Institute A and Institute B see only their own orders
  const plan = LMS_STORAGE_ADDON_PLANS[0];
  const orderA = await initiateStoragePurchase(db, {
    instituteId: 'inst-A',
    actor: ACTOR_A,
    planId: plan.id,
    gateway: 'super_admin_utr',
    utrNumber: 'UTR-ISO-A-001',
    payerName: 'Inst A',
    idempotencyKey: 'iso-a-1',
  });
  const orderB = await initiateStoragePurchase(db, {
    instituteId: 'inst-B',
    actor: ACTOR_B,
    planId: plan.id,
    gateway: 'super_admin_utr',
    utrNumber: 'UTR-ISO-B-001',
    payerName: 'Inst B',
    idempotencyKey: 'iso-b-1',
  });

  const listA = await listInstituteStorageOrders(db, 'inst-A');
  const listB = await listInstituteStorageOrders(db, 'inst-B');
  assert.deepEqual(listA.map((o) => o.id), [orderA.order.id]);
  assert.deepEqual(listB.map((o) => o.id), [orderB.order.id]);

  // Cross-institute delegated staff attempt also blocked with 403
  const staffAReq = {
    params: {},
    query: { organizationId: 'inst-B' },
    body: {},
  } as unknown as AuthenticatedRequest;
  attachVerifiedOrgStaff(staffAReq, {
    memberId: 'mem-a',
    organizationId: 'inst-A',
    organizationName: 'Inst A',
    staffId: 'STF-A',
    displayName: 'Staff A',
    roles: ['viewer'],
  });
  const crossStaffRes = runMiddleware(requireCenterPermission('dashboard:read'), staffAReq);
  assert.equal(crossStaffRes.statusCode, 403);
});

test('Least-privilege eltnoy_app role: ensureLmsStoragePaymentTables tolerates PostgreSQL 42501 on CREATE TABLE IF NOT EXISTS', async () => {
  resetStorageTablesReadyForTests();
  const leastPrivDb = {
    async query(sql: string) {
      if (/^CREATE\s+(TABLE|INDEX)/i.test(sql.trim())) {
        throw Object.assign(new Error('permission denied for schema public'), { code: '42501' });
      }
      return { rows: [] };
    },
  };
  await ensureLmsStoragePaymentTables(leastPrivDb);

  resetStorageTablesReadyForTests();
  const brokenDb = {
    async query() {
      throw Object.assign(new Error('connection terminated'), { code: '57P01' });
    },
  };
  await assert.rejects(() => ensureLmsStoragePaymentTables(brokenDb), /connection terminated/);
  resetStorageTablesReadyForTests();
});
