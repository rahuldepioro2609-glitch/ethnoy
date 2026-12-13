import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import type { NextFunction, Request, Response } from 'express';
import type { PoolClient } from 'pg';
import {
  assertInstituteOwnership,
  attachVerifiedOrgStaff,
  createDelegatedOrgStaffBridge,
  getVerifiedOrgStaff,
  hasCenterPermission,
  hasDelegatedStaffPermission,
  requireCenterOwnerOnly,
  requireCenterPermission,
  resolveCenterInstituteId,
} from './centerRbac.js';
import type { AuditActor } from './audit.js';
import type { OrgStaffSessionView } from './organizationStaff.js';
import {
  decideStorageOrderBySuperAdmin,
  findStorageAddonPlan,
  initiateStoragePurchase,
  processRazorpayStorageWebhook,
  StoragePaymentError,
  verifyAndFulfillRazorpayStorageOrder,
  type StoragePaymentGatewayAdapter,
  type StoragePaymentRuntimeConfig,
  type TransactionalPool,
} from './lmsStoragePayments.js';
import type { AuthenticatedRequest } from './auth.js';

// ---------------------------------------------------------------------------
// In-memory transactional PostgreSQL stub with row-level FOR UPDATE locking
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

class InMemoryStoragePaymentDb implements TransactionalPool {
  readonly orders = new Map<string, StoredOrderRow>();
  readonly webhookEvents = new Map<string, Record<string, unknown>>();
  readonly hubState = new Map<string, Record<string, unknown>>();
  readonly auditEvents: Array<Record<string, unknown>> = [];
  private txChain: Promise<void> = Promise.resolve();

  private async runQuery(sql: string, params: unknown[] = []): Promise<{ rows: Record<string, unknown>[]; rowCount: number }> {
    const normalized = sql.replace(/\s+/g, ' ').trim();

    if (/^(BEGIN|COMMIT|ROLLBACK)$/i.test(normalized)) {
      return { rows: [], rowCount: 0 };
    }

    // audit_events insert: (category, action, outcome, reason_code, actor_type, actor_user_id, actor_role, organization_id, resource_type, resource_id, metadata, retention_class)
    if (/INSERT INTO audit_events/i.test(normalized)) {
      this.auditEvents.push({
        category: params[0],
        action: params[1],
        outcome: params[2],
        actor_type: params[4],
        actor_user_id: params[5],
        organization_id: params[7],
        resource_id: params[9],
        metadata: params[10],
      });
      return { rows: [{ id: `audit-${this.auditEvents.length}` }], rowCount: 1 };
    }

    // SELECT order by institute_id + idempotency_key
    if (/SELECT \* FROM institute_lms_storage_orders WHERE institute_id = \$1 AND idempotency_key = \$2/i.test(normalized)) {
      const [instituteId, idempotencyKey] = params as [string, string];
      const match = [...this.orders.values()].find(
        (r) => r.institute_id === instituteId && r.idempotency_key === idempotencyKey,
      );
      return { rows: match ? [{ ...match }] : [], rowCount: match ? 1 : 0 };
    }

    // INSERT order
    if (/INSERT INTO institute_lms_storage_orders/i.test(normalized)) {
      const [
        id,
        instituteId,
        planId,
        planLabel,
        addedGb,
        addedBytes,
        expectedAmountPaise,
        currency,
        gateway,
        idempotencyKey,
        gatewayOrderId,
        utrNumber,
        payerName,
        createdBy,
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

    // SELECT order FOR UPDATE by id
    if (/SELECT \* FROM institute_lms_storage_orders WHERE id = \$1 FOR UPDATE/i.test(normalized)) {
      const row = this.orders.get(String(params[0]));
      return { rows: row ? [{ ...row }] : [], rowCount: row ? 1 : 0 };
    }

    // SELECT order FOR UPDATE by gateway_order_id
    if (/SELECT \* FROM institute_lms_storage_orders WHERE gateway_order_id = \$1 FOR UPDATE/i.test(normalized)) {
      const target = String(params[0]);
      const row = [...this.orders.values()].find((r) => r.gateway_order_id === target);
      return { rows: row ? [{ ...row }] : [], rowCount: row ? 1 : 0 };
    }

    // SELECT order FOR UPDATE by gateway_payment_id
    if (/SELECT \* FROM institute_lms_storage_orders WHERE gateway_payment_id = \$1 FOR UPDATE/i.test(normalized)) {
      const target = String(params[0]);
      const row = [...this.orders.values()].find((r) => r.gateway_payment_id === target);
      return { rows: row ? [{ ...row }] : [], rowCount: row ? 1 : 0 };
    }

    // Duplicate gateway_payment_id check
    if (/SELECT id FROM institute_lms_storage_orders WHERE gateway_payment_id = \$1 AND id <> \$2/i.test(normalized)) {
      const [payId, orderId] = params as [string, string];
      const dup = [...this.orders.values()].find((r) => r.gateway_payment_id === payId && r.id !== orderId);
      return { rows: dup ? [{ id: dup.id }] : [], rowCount: dup ? 1 : 0 };
    }

    // UPDATE status = 'payment_verified' (razorpay_verify)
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

    // UPDATE status = 'payment_verified' (razorpay_webhook)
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

    // UPDATE status = 'payment_verified' (super_admin_utr)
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

    // UPDATE status = 'fulfilled'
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

    // UPDATE status = 'failed'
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

    // UPDATE status = 'refunded'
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

    // Webhook event dedup insert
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

    // SELECT / UPSERT institute_lms_hub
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

    throw new Error(`Unhandled SQL in InMemoryStoragePaymentDb: ${normalized}`);
  }

  async query(text: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }> {
    return this.runQuery(text, values);
  }

  async connect(): Promise<PoolClient> {
    // Serialize transactions just like PostgreSQL row locks (`SELECT ... FOR UPDATE`)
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

// ---------------------------------------------------------------------------
// Helpers for Express middleware unit testing
// ---------------------------------------------------------------------------

function makeMockRes(): {
  res: Response;
  statusCode: number;
  body: unknown;
} {
  const holder = {
    statusCode: 200,
    body: undefined as unknown,
  };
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

function signRazorpayPayment(orderId: string, paymentId: string, secret: string): string {
  return createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
}

function signRazorpayWebhook(rawBody: string, secret: string): string {
  return createHmac('sha256', secret).update(rawBody).digest('hex');
}

const TEST_CONFIG: StoragePaymentRuntimeConfig = {
  razorpayKeyId: 'rzp_test_key_123',
  razorpayKeySecret: 'rzp_test_secret_456',
  razorpayWebhookSecret: 'rzp_webhook_secret_789',
};

const DIRECTOR_ACTOR: AuditActor = { type: 'user', userId: 'inst-1', role: 'center' };
const SUPER_ADMIN_ACTOR: AuditActor = { type: 'user', userId: 'admin-1', role: 'super_admin' };

// ===========================================================================
// PART A: STORAGE PURCHASE PAYMENT SECURITY TESTS
// ===========================================================================

test('Payment: Razorpay gateway unconfigured fails closed with 503 and grants 0 bytes', async () => {
  const db = new InMemoryStoragePaymentDb();
  await assert.rejects(
    () =>
      initiateStoragePurchase(
        db,
        { instituteId: 'inst-1', actor: DIRECTOR_ACTOR, planId: 'add-50gb', gateway: 'razorpay' },
        { config: {} },
      ),
    (err: unknown) => err instanceof StoragePaymentError && err.status === 503 && err.code === 'STORAGE_PAYMENT_GATEWAY_NOT_CONFIGURED',
  );
  assert.equal(db.hubState.get('inst-1')?.purchasedBytes ?? 0, 0);
});

test('Payment: Razorpay initiation creates pending_payment order without granting bytes and enforces idempotencyKey', async () => {
  const db = new InMemoryStoragePaymentDb();
  let createCalls = 0;
  const adapter: StoragePaymentGatewayAdapter = {
    async createOrder({ amountPaise, currency }) {
      createCalls++;
      return { gatewayOrderId: `order_rzp_${createCalls}`, amountPaise, currency };
    },
    async fetchPayment() {
      throw new Error('not called');
    },
  };

  const first = await initiateStoragePurchase(
    db,
    { instituteId: 'inst-1', actor: DIRECTOR_ACTOR, planId: 'add-50gb', gateway: 'razorpay', idempotencyKey: 'idem-1' },
    { config: TEST_CONFIG, gatewayAdapter: adapter },
  );
  assert.equal(first.order.status, 'pending_payment');
  assert.equal(first.idempotentReplay, false);
  assert.equal(db.hubState.get('inst-1')?.purchasedBytes ?? 0, 0);
  assert.equal(db.auditEvents.some((e) => e.action === 'lms_storage.purchase_initiated'), true);

  // Replay with same idempotencyKey returns existing order without calling gateway again
  const replay = await initiateStoragePurchase(
    db,
    { instituteId: 'inst-1', actor: DIRECTOR_ACTOR, planId: 'add-50gb', gateway: 'razorpay', idempotencyKey: 'idem-1' },
    { config: TEST_CONFIG, gatewayAdapter: adapter },
  );
  assert.equal(replay.idempotentReplay, true);
  assert.equal(replay.order.id, first.order.id);
  assert.equal(createCalls, 1);

  // Conflicting plan on same idempotencyKey fails with 409
  await assert.rejects(
    () =>
      initiateStoragePurchase(
        db,
        { instituteId: 'inst-1', actor: DIRECTOR_ACTOR, planId: 'add-100gb', gateway: 'razorpay', idempotencyKey: 'idem-1' },
        { config: TEST_CONFIG, gatewayAdapter: adapter },
      ),
    (err: unknown) => err instanceof StoragePaymentError && err.status === 409 && err.code === 'IDEMPOTENCY_KEY_CONFLICT',
  );
});

test('Payment: invalid signature, pending/failed payment, wrong amount/currency, and cross-institute verification are all rejected with 0 bytes granted', async () => {
  const db = new InMemoryStoragePaymentDb();
  const plan = findStorageAddonPlan('add-50gb')!;
  let mockedPayment = {
    paymentId: 'pay_1',
    orderId: 'order_rzp_sec',
    amountPaise: plan.amountPaise,
    currency: 'INR',
    status: 'captured',
  };
  const adapter: StoragePaymentGatewayAdapter = {
    async createOrder({ amountPaise, currency }) {
      return { gatewayOrderId: 'order_rzp_sec', amountPaise, currency };
    },
    async fetchPayment() {
      return mockedPayment;
    },
  };

  const { order } = await initiateStoragePurchase(
    db,
    { instituteId: 'inst-1', actor: DIRECTOR_ACTOR, planId: 'add-50gb', gateway: 'razorpay' },
    { config: TEST_CONFIG, gatewayAdapter: adapter },
  );

  // 1. Invalid Razorpay signature
  await assert.rejects(
    () =>
      verifyAndFulfillRazorpayStorageOrder(
        db,
        {
          instituteId: 'inst-1',
          actor: DIRECTOR_ACTOR,
          orderId: order.id,
          razorpayOrderId: 'order_rzp_sec',
          razorpayPaymentId: 'pay_1',
          razorpaySignature: 'forged_sig',
        },
        { config: TEST_CONFIG, gatewayAdapter: adapter },
      ),
    (err: unknown) => err instanceof StoragePaymentError && err.status === 400 && err.code === 'INVALID_PAYMENT_SIGNATURE',
  );

  const validSig = signRazorpayPayment('order_rzp_sec', 'pay_1', TEST_CONFIG.razorpayKeySecret!);

  // 2. Cross-institute order verification
  await assert.rejects(
    () =>
      verifyAndFulfillRazorpayStorageOrder(
        db,
        {
          instituteId: 'inst-2',
          actor: { type: 'user', userId: 'inst-2', role: 'center' },
          orderId: order.id,
          razorpayOrderId: 'order_rzp_sec',
          razorpayPaymentId: 'pay_1',
          razorpaySignature: validSig,
        },
        { config: TEST_CONFIG, gatewayAdapter: adapter },
      ),
    (err: unknown) => err instanceof StoragePaymentError && err.status === 403 && err.code === 'CROSS_INSTITUTE_ORDER_FORBIDDEN',
  );

  // 3. Pending (authorized) payment never grants storage
  mockedPayment = { ...mockedPayment, status: 'authorized' };
  await assert.rejects(
    () =>
      verifyAndFulfillRazorpayStorageOrder(
        db,
        {
          instituteId: 'inst-1',
          actor: DIRECTOR_ACTOR,
          orderId: order.id,
          razorpayOrderId: 'order_rzp_sec',
          razorpayPaymentId: 'pay_1',
          razorpaySignature: validSig,
        },
        { config: TEST_CONFIG, gatewayAdapter: adapter },
      ),
    (err: unknown) => err instanceof StoragePaymentError && err.status === 409 && err.code === 'PAYMENT_NOT_CAPTURED',
  );
  assert.equal(db.hubState.get('inst-1')?.purchasedBytes ?? 0, 0);

  // 4. Amount mismatch rejected and marks order failed
  mockedPayment = { ...mockedPayment, status: 'captured', amountPaise: 100 };
  await assert.rejects(
    () =>
      verifyAndFulfillRazorpayStorageOrder(
        db,
        {
          instituteId: 'inst-1',
          actor: DIRECTOR_ACTOR,
          orderId: order.id,
          razorpayOrderId: 'order_rzp_sec',
          razorpayPaymentId: 'pay_1',
          razorpaySignature: validSig,
        },
        { config: TEST_CONFIG, gatewayAdapter: adapter },
      ),
    (err: unknown) => err instanceof StoragePaymentError && err.status === 400 && err.code === 'PAYMENT_AMOUNT_OR_CURRENCY_MISMATCH',
  );
  assert.equal(db.orders.get(order.id)?.status, 'failed');
  assert.equal(db.hubState.get('inst-1')?.purchasedBytes ?? 0, 0);

  // 5. Currency mismatch on a fresh order rejected with 0 bytes granted
  const order2 = (
    await initiateStoragePurchase(
      db,
      { instituteId: 'inst-1', actor: DIRECTOR_ACTOR, planId: 'add-50gb', gateway: 'razorpay' },
      {
        config: TEST_CONFIG,
        gatewayAdapter: {
          async createOrder({ amountPaise, currency }) {
            return { gatewayOrderId: 'order_rzp_usd', amountPaise, currency };
          },
          async fetchPayment() {
            return { paymentId: 'pay_usd', orderId: 'order_rzp_usd', amountPaise: plan.amountPaise, currency: 'USD', status: 'captured' };
          },
        },
      },
    )
  ).order;
  await assert.rejects(
    () =>
      verifyAndFulfillRazorpayStorageOrder(
        db,
        {
          instituteId: 'inst-1',
          actor: DIRECTOR_ACTOR,
          orderId: order2.id,
          razorpayOrderId: 'order_rzp_usd',
          razorpayPaymentId: 'pay_usd',
          razorpaySignature: signRazorpayPayment('order_rzp_usd', 'pay_usd', TEST_CONFIG.razorpayKeySecret!),
        },
        {
          config: TEST_CONFIG,
          gatewayAdapter: {
            async createOrder({ amountPaise, currency }) {
              return { gatewayOrderId: 'order_rzp_usd', amountPaise, currency };
            },
            async fetchPayment() {
              return { paymentId: 'pay_usd', orderId: 'order_rzp_usd', amountPaise: plan.amountPaise, currency: 'USD', status: 'captured' };
            },
          },
        },
      ),
    (err: unknown) => err instanceof StoragePaymentError && err.status === 400 && err.code === 'PAYMENT_AMOUNT_OR_CURRENCY_MISMATCH',
  );
  assert.equal(db.hubState.get('inst-1')?.purchasedBytes ?? 0, 0);
});

test('Payment: concurrent Razorpay verification grants storage exactly once and records audit trail', async () => {
  const db = new InMemoryStoragePaymentDb();
  const plan = findStorageAddonPlan('add-100gb')!;
  const adapter: StoragePaymentGatewayAdapter = {
    async createOrder({ amountPaise, currency }) {
      return { gatewayOrderId: 'order_rzp_race', amountPaise, currency };
    },
    async fetchPayment() {
      return {
        paymentId: 'pay_race_1',
        orderId: 'order_rzp_race',
        amountPaise: plan.amountPaise,
        currency: 'INR',
        status: 'captured',
      };
    },
  };

  const { order } = await initiateStoragePurchase(
    db,
    { instituteId: 'inst-1', actor: DIRECTOR_ACTOR, planId: 'add-100gb', gateway: 'razorpay' },
    { config: TEST_CONFIG, gatewayAdapter: adapter },
  );
  const sig = signRazorpayPayment('order_rzp_race', 'pay_race_1', TEST_CONFIG.razorpayKeySecret!);

  const results = await Promise.all(
    Array.from({ length: 5 }, () =>
      verifyAndFulfillRazorpayStorageOrder(
        db,
        {
          instituteId: 'inst-1',
          actor: DIRECTOR_ACTOR,
          orderId: order.id,
          razorpayOrderId: 'order_rzp_race',
          razorpayPaymentId: 'pay_race_1',
          razorpaySignature: sig,
        },
        { config: TEST_CONFIG, gatewayAdapter: adapter },
      ),
    ),
  );

  const newlyFulfilledCount = results.filter((r) => !r.alreadyFulfilled).length;
  assert.equal(newlyFulfilledCount, 1);
  assert.equal(db.hubState.get('inst-1')?.purchasedBytes, plan.addedBytes);
  assert.equal(db.auditEvents.filter((e) => e.action === 'lms_storage.purchase_fulfilled').length, 1);
});

test('Payment: Razorpay webhook verifies signature, deduplicates replays, and safely reverses refunded credits', async () => {
  const db = new InMemoryStoragePaymentDb();
  const plan = findStorageAddonPlan('add-50gb')!;
  const adapter: StoragePaymentGatewayAdapter = {
    async createOrder({ amountPaise, currency }) {
      return { gatewayOrderId: 'order_rzp_wh', amountPaise, currency };
    },
    async fetchPayment() {
      throw new Error('not called');
    },
  };
  await initiateStoragePurchase(
    db,
    { instituteId: 'inst-1', actor: DIRECTOR_ACTOR, planId: 'add-50gb', gateway: 'razorpay' },
    { config: TEST_CONFIG, gatewayAdapter: adapter },
  );

  const capturedBody = JSON.stringify({
    event: 'payment.captured',
    payload: {
      payment: {
        entity: {
          id: 'pay_wh_1',
          order_id: 'order_rzp_wh',
          amount: plan.amountPaise,
          currency: 'INR',
          status: 'captured',
        },
      },
    },
  });

  // Invalid webhook signature rejected
  await assert.rejects(
    () =>
      processRazorpayStorageWebhook(
        db,
        { rawBody: capturedBody, signature: 'bad_sig', eventIdHeader: 'evt-1' },
        { config: TEST_CONFIG },
      ),
    (err: unknown) => err instanceof StoragePaymentError && err.status === 400 && err.code === 'INVALID_WEBHOOK_SIGNATURE',
  );

  const validWhSig = signRazorpayWebhook(capturedBody, TEST_CONFIG.razorpayWebhookSecret!);
  const firstWh = await processRazorpayStorageWebhook(
    db,
    { rawBody: capturedBody, signature: validWhSig, eventIdHeader: 'evt-1' },
    { config: TEST_CONFIG },
  );
  assert.equal(firstWh.action, 'fulfilled');
  assert.equal(firstWh.duplicate, false);
  assert.equal(db.hubState.get('inst-1')?.purchasedBytes, plan.addedBytes);

  // Repeated webhook delivery (same event ID) does not grant duplicate credits
  const dupWh = await processRazorpayStorageWebhook(
    db,
    { rawBody: capturedBody, signature: validWhSig, eventIdHeader: 'evt-1' },
    { config: TEST_CONFIG },
  );
  assert.equal(dupWh.duplicate, true);
  assert.equal(db.hubState.get('inst-1')?.purchasedBytes, plan.addedBytes);

  // Repeated webhook delivery (different event ID, same order) also does not grant duplicate credits
  const dupWh2 = await processRazorpayStorageWebhook(
    db,
    { rawBody: capturedBody, signature: validWhSig, eventIdHeader: 'evt-2' },
    { config: TEST_CONFIG },
  );
  assert.equal(dupWh2.duplicate, true);
  assert.equal(db.hubState.get('inst-1')?.purchasedBytes, plan.addedBytes);

  // Refund webhook reverses purchasedBytes safely to 0
  const refundBody = JSON.stringify({
    event: 'refund.processed',
    payload: {
      refund: { entity: { payment_id: 'pay_wh_1' } },
    },
  });
  const refundRes = await processRazorpayStorageWebhook(
    db,
    {
      rawBody: refundBody,
      signature: signRazorpayWebhook(refundBody, TEST_CONFIG.razorpayWebhookSecret!),
      eventIdHeader: 'evt-refund-1',
    },
    { config: TEST_CONFIG },
  );
  assert.equal(refundRes.action, 'refunded');
  assert.equal(db.hubState.get('inst-1')?.purchasedBytes, 0);
});

test('Payment: Super Admin UTR approval lifecycle enforces unique UTR, idempotent approval, rejection, and safe refund reversal', async () => {
  const db = new InMemoryStoragePaymentDb();
  const plan = findStorageAddonPlan('add-250gb')!;

  // Short UTR rejected
  await assert.rejects(
    () =>
      initiateStoragePurchase(db, {
        instituteId: 'inst-1',
        actor: DIRECTOR_ACTOR,
        planId: 'add-250gb',
        gateway: 'super_admin_utr',
        utrNumber: '123',
      }),
    (err: unknown) => err instanceof StoragePaymentError && err.status === 400 && err.code === 'INVALID_UTR',
  );

  // Valid UTR creates pending order with 0 bytes granted
  const { order } = await initiateStoragePurchase(db, {
    instituteId: 'inst-1',
    actor: DIRECTOR_ACTOR,
    planId: 'add-250gb',
    gateway: 'super_admin_utr',
    utrNumber: 'UTR202612130001',
    payerName: 'Test School Trust',
  });
  assert.equal(order.status, 'pending_payment');
  assert.equal(db.hubState.get('inst-1')?.purchasedBytes ?? 0, 0);

  // Duplicate UTR rejected
  await assert.rejects(
    () =>
      initiateStoragePurchase(db, {
        instituteId: 'inst-1',
        actor: DIRECTOR_ACTOR,
        planId: 'add-250gb',
        gateway: 'super_admin_utr',
        utrNumber: 'UTR202612130001',
      }),
    (err: unknown) => err instanceof StoragePaymentError && err.status === 409 && err.code === 'DUPLICATE_PAYMENT_REFERENCE',
  );

  // Super Admin approves -> grants exact bytes once
  const approved1 = await decideStorageOrderBySuperAdmin(db, {
    orderId: order.id,
    decision: 'approve',
    reason: 'Verified in bank statement',
    actor: SUPER_ADMIN_ACTOR,
  });
  assert.equal(approved1.order.status, 'fulfilled');
  assert.equal(approved1.alreadyApplied, false);
  assert.equal(approved1.purchasedBytes, plan.addedBytes);

  // Replay approval is idempotent
  const approved2 = await decideStorageOrderBySuperAdmin(db, {
    orderId: order.id,
    decision: 'approve',
    reason: 'Duplicate click',
    actor: SUPER_ADMIN_ACTOR,
  });
  assert.equal(approved2.alreadyApplied, true);
  assert.equal(approved2.purchasedBytes, plan.addedBytes);

  // Refund reverses bytes safely
  const refunded = await decideStorageOrderBySuperAdmin(db, {
    orderId: order.id,
    decision: 'refund',
    reason: 'Requested cancellation',
    actor: SUPER_ADMIN_ACTOR,
  });
  assert.equal(refunded.order.status, 'refunded');
  assert.equal(refunded.purchasedBytes, 0);
});

// ===========================================================================
// PART B & C: RBAC, DELEGATED STAFF BRIDGE & CROSS-INSTITUTE ISOLATION TESTS
// ===========================================================================

test('RBAC: role permission matrix enforces least privilege across Director, Administrator, Teacher, and Examination Staff', () => {
  // Director has full permissions
  assert.equal(hasCenterPermission('director', 'storage:purchase'), true);
  assert.equal(hasCenterPermission('director', 'staff:write'), true);
  assert.equal(hasCenterPermission('director', 'subscription:write'), true);

  // Administrator cannot purchase storage or mutate subscriptions
  assert.equal(hasCenterPermission('administrator', 'erp:write'), true);
  assert.equal(hasCenterPermission('administrator', 'exams:write'), true);
  assert.equal(hasCenterPermission('administrator', 'storage:purchase'), false);
  assert.equal(hasCenterPermission('administrator', 'subscription:write'), false);

  // Teacher can manage LMS/ERP read but cannot purchase storage, edit exams, or review applications
  assert.equal(hasCenterPermission('teacher', 'lms:write'), true);
  assert.equal(hasCenterPermission('teacher', 'erp:read'), true);
  assert.equal(hasCenterPermission('teacher', 'storage:purchase'), false);
  assert.equal(hasCenterPermission('teacher', 'exams:write'), false);
  assert.equal(hasCenterPermission('teacher', 'applications:review'), false);
  assert.equal(hasCenterPermission('teacher', 'finance:read'), false);

  // Examination Staff can manage exams/CBT/admit cards/results but not ERP writes, finance, or storage purchase
  assert.equal(hasCenterPermission('examination_staff', 'exams:write'), true);
  assert.equal(hasCenterPermission('examination_staff', 'cbt:write'), true);
  assert.equal(hasCenterPermission('examination_staff', 'admit_cards:write'), true);
  assert.equal(hasCenterPermission('examination_staff', 'results:write'), true);
  assert.equal(hasCenterPermission('examination_staff', 'erp:write'), false);
  assert.equal(hasCenterPermission('examination_staff', 'finance:read'), false);
  assert.equal(hasCenterPermission('examination_staff', 'storage:purchase'), false);
});

test('RBAC: all 6 delegated org_staff roles follow narrow deny-by-default permissions and are blocked on owner-only actions', () => {
  const delegatedRoles = [
    'viewer',
    'finance_viewer',
    'reviewer',
    'verifier',
    'application_manager',
    'invigilator',
  ] as const;

  // None of the 6 delegated roles may purchase storage, mutate staff, or mutate subscription
  for (const role of delegatedRoles) {
    assert.equal(hasDelegatedStaffPermission([role], 'storage:purchase'), false, `${role} must not purchase storage`);
    assert.equal(hasDelegatedStaffPermission([role], 'staff:write'), false, `${role} must not mutate staff`);
    assert.equal(hasDelegatedStaffPermission([role], 'subscription:write'), false, `${role} must not mutate subscription`);
  }

  // Spot-check role-specific grants & denials
  assert.equal(hasDelegatedStaffPermission(['viewer'], 'dashboard:read'), true);
  assert.equal(hasDelegatedStaffPermission(['viewer'], 'exams:write'), false);
  assert.equal(hasDelegatedStaffPermission(['finance_viewer'], 'finance:read'), true);
  assert.equal(hasDelegatedStaffPermission(['finance_viewer'], 'applications:review'), false);
  assert.equal(hasDelegatedStaffPermission(['reviewer'], 'applications:review'), true);
  assert.equal(hasDelegatedStaffPermission(['reviewer'], 'finance:read'), false);
  assert.equal(hasDelegatedStaffPermission(['invigilator'], 'attendance:write'), true);
  assert.equal(hasDelegatedStaffPermission(['invigilator'], 'results:write'), false);

  // Middleware enforcement on requireCenterOwnerOnly blocks delegated staff with 403 OWNER_ONLY_ACTION
  const req = {
    user: { id: 'inst-1', role: 'center', name: 'Org', email: 'org@example.com' },
    params: {},
    query: {},
    body: {},
  } as unknown as AuthenticatedRequest;
  const staffSession: OrgStaffSessionView = {
    memberId: 'mem-1',
    organizationId: 'inst-1',
    organizationName: 'Demo School',
    staffId: 'STF-001',
    displayName: 'Delegated Staff',
    roles: ['application_manager'],
  };
  attachVerifiedOrgStaff(req, staffSession);

  const ownerCheck = runMiddleware(requireCenterOwnerOnly, req);
  assert.equal(ownerCheck.nextCalled, false);
  assert.equal(ownerCheck.statusCode, 403);
  assert.equal((ownerCheck.body as { code?: string }).code, 'OWNER_ONLY_ACTION');

  // Delegated application_manager IS allowed on applications:review
  const allowedCheck = runMiddleware(requireCenterPermission('applications:review'), req);
  assert.equal(allowedCheck.nextCalled, true);

  // Delegated application_manager IS denied on storage:purchase
  const deniedCheck = runMiddleware(requireCenterPermission('storage:purchase'), req);
  assert.equal(deniedCheck.nextCalled, false);
  assert.equal(deniedCheck.statusCode, 403);
});

test('RBAC: delegated staff bridge verifies DB session, rejects forged req.orgStaff, rejects expired/revoked sessions, and blocks cross-institute override', async () => {
  // 1. Forged req.orgStaff without unforgeable symbol is ignored
  const forgedReq = {
    orgStaff: { staffId: 'fake', organizationId: 'inst-1', roleKey: 'application_manager' },
    params: {},
    query: {},
    body: {},
  } as unknown as AuthenticatedRequest;
  assert.equal(getVerifiedOrgStaff(forgedReq), null);
  const forgedResult = runMiddleware(requireCenterPermission('dashboard:read'), forgedReq);
  assert.equal(forgedResult.nextCalled, false);
  assert.equal(forgedResult.statusCode, 401);

  // 2. Valid DB-backed delegated session bridges onto center institute context via private Symbol
  const validSession: OrgStaffSessionView = {
    memberId: 'mem-42',
    organizationId: 'inst-owner-99',
    organizationName: 'Demo School',
    staffId: 'STF-042',
    displayName: 'Exam Invigilator',
    roles: ['invigilator'],
  };
  const plausibleToken = 'a'.repeat(48);

  const bridge = createDelegatedOrgStaffBridge(async (tokenHash) => {
    return tokenHash.length === 64 ? validSession : null;
  });

  const bridgedReq = {
    headers: { cookie: `elt_org_staff=${plausibleToken}` },
    params: {},
    query: {},
    body: {},
  } as unknown as AuthenticatedRequest;

  await new Promise<void>((resolve) => {
    bridge(bridgedReq, makeMockRes().res, () => resolve());
  });
  assert.equal(resolveCenterInstituteId(bridgedReq), 'inst-owner-99');
  assert.deepEqual(getVerifiedOrgStaff(bridgedReq)?.roles, ['invigilator']);

  // Allowed on invigilator permission (attendance:write)
  const allowedInvig = runMiddleware(requireCenterPermission('attendance:write'), bridgedReq);
  assert.equal(allowedInvig.nextCalled, true);

  // 3. Cross-institute override in params/query/body is blocked with 403 CROSS_INSTITUTE_FORBIDDEN
  const idorReq = {
    headers: bridgedReq.headers,
    params: {},
    query: { instituteId: 'inst-victim-777' },
    body: {},
  } as unknown as AuthenticatedRequest;
  attachVerifiedOrgStaff(idorReq, validSession);
  const idorRes = runMiddleware(requireCenterPermission('attendance:write'), idorReq);
  assert.equal(idorRes.nextCalled, false);
  assert.equal(idorRes.statusCode, 403);
  assert.equal((idorRes.body as { code?: string }).code, 'CROSS_INSTITUTE_FORBIDDEN');

  // 4. Revoked/expired session (loader returns null) does NOT attach delegated staff
  const revokedBridge = createDelegatedOrgStaffBridge(async () => null);
  const revokedReq = {
    headers: { cookie: `elt_org_staff=${plausibleToken}` },
    params: {},
    query: {},
    body: {},
  } as unknown as AuthenticatedRequest;
  await new Promise<void>((resolve) => {
    revokedBridge(revokedReq, makeMockRes().res, () => resolve());
  });
  assert.equal(getVerifiedOrgStaff(revokedReq), null);
  const revokedCheck = runMiddleware(requireCenterPermission('dashboard:read'), revokedReq);
  assert.equal(revokedCheck.nextCalled, false);
  assert.equal(revokedCheck.statusCode, 401);
});

test('Isolation: assertInstituteOwnership denies cross-institute access', () => {
  assert.equal(assertInstituteOwnership('inst-1', 'inst-1'), true);
  assert.equal(assertInstituteOwnership('inst-1', 'inst-2'), false);
  assert.equal(assertInstituteOwnership(null, 'inst-1'), false);
});

test('Route Coverage Regression Guard: 100% of private /api/center/* routes have explicit RBAC or owner-only guards', () => {
  const serverDir = path.resolve(process.cwd(), 'server');
  const routeFiles = fs
    .readdirSync(serverDir)
    .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'));

  const intentionalPublic = new Set(['POST /center/register', 'POST /center/resubmit']);
  const unprotected: string[] = [];
  let protectedCount = 0;

  for (const file of routeFiles) {
    const src = fs.readFileSync(path.join(serverDir, file), 'utf8');
    const re = /(?:app|router|ownerRouter)\.(get|post|put|patch|delete)\(\s*['"](?:\/api)?(\/center(?:\/[^'"]*)?)['"]/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(src)) !== null) {
      const key = `${m[1].toUpperCase()} ${m[2]}`;
      if (intentionalPublic.has(key)) continue;
      const windowSlice = src.slice(m.index, m.index + 420);
      if (
        windowSlice.includes('requireCenterPermission(') ||
        windowSlice.includes('requireCenterOwnerOnly')
      ) {
        protectedCount++;
      } else {
        unprotected.push(`${file}: ${key}`);
      }
    }
  }

  assert.deepEqual(unprotected, [], `Unprotected private /api/center/* routes found: ${unprotected.join(', ')}`);
  assert.ok(protectedCount >= 230, `Expected at least 230 protected /api/center/* routes, found ${protectedCount}`);
});
