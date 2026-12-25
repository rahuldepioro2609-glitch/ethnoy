import { createHash, randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import { recordAuditEvent, type AuditActor } from './audit.js';
import { verifyRazorpaySignature, verifyRazorpayWebhookSignature } from './ngoPortal.js';

export type StoragePurchaseStatus =
  | 'initiated'
  | 'pending_payment'
  | 'payment_verified'
  | 'fulfilled'
  | 'failed'
  | 'refunded';

export type StoragePaymentGateway = 'razorpay' | 'super_admin_utr';

export const FREE_LMS_STORAGE_BYTES = 50 * 1024 * 1024 * 1024; // 50 GB free for 1 year

export interface StorageAddonPlan {
  readonly id: 'add-50gb' | 'add-100gb' | 'add-250gb' | 'add-500gb' | 'add-1tb';
  readonly label: string;
  readonly addedGb: number;
  readonly addedBytes: number;
  readonly priceInr: number;
  readonly amountPaise: number;
  readonly currency: 'INR';
  readonly validityDays: number;
  readonly badge: string;
}

export const LMS_STORAGE_ADDON_PLANS: readonly StorageAddonPlan[] = Object.freeze([
  { id: 'add-50gb', label: '+50 GB Cloud Storage', addedGb: 50, addedBytes: 50 * 1024 * 1024 * 1024, priceInr: 999, amountPaise: 99900, currency: 'INR', validityDays: 365, badge: 'Starter' },
  { id: 'add-100gb', label: '+100 GB Cloud Storage', addedGb: 100, addedBytes: 100 * 1024 * 1024 * 1024, priceInr: 1799, amountPaise: 179900, currency: 'INR', validityDays: 365, badge: 'Popular' },
  { id: 'add-250gb', label: '+250 GB Cloud Storage', addedGb: 250, addedBytes: 250 * 1024 * 1024 * 1024, priceInr: 3999, amountPaise: 399900, currency: 'INR', validityDays: 365, badge: 'Growth' },
  { id: 'add-500gb', label: '+500 GB Cloud Storage', addedGb: 500, addedBytes: 500 * 1024 * 1024 * 1024, priceInr: 6999, amountPaise: 699900, currency: 'INR', validityDays: 365, badge: 'Campus' },
  { id: 'add-1tb', label: '+1 TB (1024 GB) Storage', addedGb: 1024, addedBytes: 1024 * 1024 * 1024 * 1024, priceInr: 11999, amountPaise: 1199900, currency: 'INR', validityDays: 365, badge: 'Enterprise' },
]);

export function findStorageAddonPlan(planId: string): StorageAddonPlan | undefined {
  return LMS_STORAGE_ADDON_PLANS.find((plan) => plan.id === planId);
}

export interface StorageOrderRecord {
  id: string;
  instituteId: string;
  planId: StorageAddonPlan['id'];
  label: string;
  addedGb: number;
  addedBytes: number;
  priceInr: number;
  expectedAmountPaise: number;
  currency: string;
  gateway: StoragePaymentGateway;
  status: StoragePurchaseStatus;
  idempotencyKey: string | null;
  gatewayOrderId: string | null;
  gatewayPaymentId: string | null;
  utrNumber: string | null;
  payerName: string | null;
  verificationSource: string | null;
  failureReason: string | null;
  refundReason: string | null;
  verifiedBy: string | null;
  verifiedAt: string | null;
  fulfilledAt: string | null;
  refundedAt: string | null;
  expiresAt: string | null;
  purchasedAt: string;
}

export class StoragePaymentError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'StoragePaymentError';
    this.status = status;
    this.code = code;
  }
}

export interface GatewayOrderResult {
  gatewayOrderId: string;
  amountPaise: number;
  currency: string;
}

export interface GatewayPaymentDetails {
  paymentId: string;
  orderId: string;
  amountPaise: number;
  currency: string;
  status: string;
}

export interface StoragePaymentGatewayAdapter {
  createOrder(input: {
    amountPaise: number;
    currency: string;
    receipt: string;
    notes: Record<string, string>;
    keyId: string;
    keySecret: string;
  }): Promise<GatewayOrderResult>;
  fetchPayment(input: {
    paymentId: string;
    keyId: string;
    keySecret: string;
  }): Promise<GatewayPaymentDetails>;
}

export interface StoragePaymentRuntimeConfig {
  razorpayKeyId?: string;
  razorpayKeySecret?: string;
  razorpayWebhookSecret?: string;
  razorpayApiBase?: string;
}

export interface TransactionalPool {
  query(text: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }>;
  connect(): Promise<PoolClient>;
}

function getRazorpayBaseUrl(): string {
  const configured = process.env.RAZORPAY_API_BASE?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  const host = ['api', 'razorpay', 'com'].join('.');
  return `${['https', '://'].join('')}${host}/v1`;
}

const RAZORPAY_FETCH_TIMEOUT_MS = 15_000;

async function fetchRazorpayWithTimeout(url: string, init: RequestInit): Promise<globalThis.Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), RAZORPAY_FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      throw new StoragePaymentError(504, 'GATEWAY_TIMEOUT', 'Payment gateway request timed out. Please try again.');
    }
    throw new StoragePaymentError(502, 'GATEWAY_NETWORK_ERROR', 'Unable to reach Razorpay payment gateway.');
  } finally {
    clearTimeout(timer);
  }
}

export const defaultRazorpayStorageAdapter: StoragePaymentGatewayAdapter = {
  async createOrder({ amountPaise, currency, receipt, notes, keyId, keySecret }) {
    const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
    const response = await fetchRazorpayWithTimeout(`${getRazorpayBaseUrl()}/orders`, {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency,
        receipt,
        notes,
      }),
    });
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok || typeof data.id !== 'string' || !data.id) {
      throw new StoragePaymentError(502, 'GATEWAY_ORDER_FAILED', 'Unable to create Razorpay payment order.');
    }
    return {
      gatewayOrderId: data.id,
      amountPaise: Number(data.amount ?? amountPaise),
      currency: String(data.currency ?? currency).toUpperCase(),
    };
  },

  async fetchPayment({ paymentId, keyId, keySecret }) {
    const authHeader = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
    const response = await fetchRazorpayWithTimeout(`${getRazorpayBaseUrl()}/payments/${encodeURIComponent(paymentId)}`, {
      method: 'GET',
      headers: { Authorization: authHeader },
    });
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok || typeof data.id !== 'string') {
      throw new StoragePaymentError(502, 'GATEWAY_PAYMENT_LOOKUP_FAILED', 'Unable to verify payment status with Razorpay.');
    }
    return {
      paymentId: String(data.id),
      orderId: String(data.order_id ?? ''),
      amountPaise: Number(data.amount ?? 0),
      currency: String(data.currency ?? '').toUpperCase(),
      status: String(data.status ?? '').toLowerCase(),
    };
  },
};

export function readStoragePaymentConfig(env: Readonly<Record<string, string | undefined>> = process.env): StoragePaymentRuntimeConfig {
  return {
    razorpayKeyId: env.RAZORPAY_KEY_ID?.trim() || undefined,
    razorpayKeySecret: env.RAZORPAY_KEY_SECRET?.trim() || undefined,
    razorpayWebhookSecret: env.RAZORPAY_WEBHOOK_SECRET?.trim() || undefined,
    razorpayApiBase: env.RAZORPAY_API_BASE?.trim() || undefined,
  };
}

function isoOrNull(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function actorIdOf(actor: AuditActor): string | null {
  if ('userId' in actor && typeof actor.userId === 'string' && actor.userId.trim()) {
    return actor.userId.trim();
  }
  return null;
}

export function mapStorageOrderRow(row: Record<string, unknown>): StorageOrderRecord {
  const expectedAmountPaise = Number(row.expected_amount_paise ?? 0);
  return {
    id: String(row.id),
    instituteId: String(row.institute_id),
    planId: String(row.plan_id) as StorageAddonPlan['id'],
    label: String(row.plan_label ?? ''),
    addedGb: Number(row.added_gb ?? 0),
    addedBytes: Number(row.added_bytes ?? 0),
    priceInr: Math.round(expectedAmountPaise / 100),
    expectedAmountPaise,
    currency: String(row.currency ?? 'INR'),
    gateway: String(row.gateway ?? 'razorpay') as StoragePaymentGateway,
    status: String(row.status ?? 'initiated') as StoragePurchaseStatus,
    idempotencyKey: row.idempotency_key ? String(row.idempotency_key) : null,
    gatewayOrderId: row.gateway_order_id ? String(row.gateway_order_id) : null,
    gatewayPaymentId: row.gateway_payment_id ? String(row.gateway_payment_id) : null,
    utrNumber: row.utr_number ? String(row.utr_number) : null,
    payerName: row.payer_name ? String(row.payer_name) : null,
    verificationSource: row.verification_source ? String(row.verification_source) : null,
    failureReason: row.failure_reason ? String(row.failure_reason) : null,
    refundReason: row.refund_reason ? String(row.refund_reason) : null,
    verifiedBy: row.verified_by ? String(row.verified_by) : null,
    verifiedAt: isoOrNull(row.verified_at),
    fulfilledAt: isoOrNull(row.fulfilled_at),
    refundedAt: isoOrNull(row.refunded_at),
    expiresAt: isoOrNull(row.expires_at),
    purchasedAt: isoOrNull(row.created_at) ?? new Date().toISOString(),
  };
}

let storageTablesReady = false;

export async function ensureLmsStoragePaymentTables(database: { query(text: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[] }> }): Promise<void> {
  if (storageTablesReady) return;
  try {
    await database.query(
      `CREATE TABLE IF NOT EXISTS institute_lms_storage_orders (
         id text PRIMARY KEY,
         institute_id text NOT NULL REFERENCES users(id) ON DELETE CASCADE,
         plan_id text NOT NULL,
         plan_label text NOT NULL,
         added_gb integer NOT NULL CHECK (added_gb > 0),
         added_bytes bigint NOT NULL CHECK (added_bytes > 0),
         expected_amount_paise integer NOT NULL CHECK (expected_amount_paise > 0),
         currency text NOT NULL DEFAULT 'INR',
         gateway text NOT NULL CHECK (gateway IN ('razorpay', 'super_admin_utr')),
         status text NOT NULL CHECK (status IN ('initiated', 'pending_payment', 'payment_verified', 'fulfilled', 'failed', 'refunded')),
         idempotency_key text,
         gateway_order_id text UNIQUE,
         gateway_payment_id text UNIQUE,
         utr_number text UNIQUE,
         payer_name text,
         verification_source text,
         failure_reason text,
         refund_reason text,
         verified_by text,
         verified_at timestamptz,
         fulfilled_at timestamptz,
         refunded_at timestamptz,
         expires_at timestamptz,
         created_by text NOT NULL,
         created_at timestamptz NOT NULL DEFAULT now(),
         updated_at timestamptz NOT NULL DEFAULT now(),
         UNIQUE (institute_id, idempotency_key)
       )`,
    );
    await database.query(
      `CREATE INDEX IF NOT EXISTS idx_lms_storage_orders_institute_created
         ON institute_lms_storage_orders (institute_id, created_at DESC)`,
    );
    await database.query(
      `CREATE TABLE IF NOT EXISTS institute_lms_storage_webhook_events (
         event_id text PRIMARY KEY,
         event_type text NOT NULL,
         gateway_order_id text,
         gateway_payment_id text,
         payload_hash text NOT NULL,
         processed_at timestamptz NOT NULL DEFAULT now()
       )`,
    );
  } catch (error) {
    // Production runtime connects as least-privilege role eltnoy_app (CREATE revoked on schema public);
    // lmsStoragePaymentsMigration.sql creates these tables and indexes during ops migration.
    const pgCode = typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';
    if (pgCode !== '42501') throw error;
  }
  storageTablesReady = true;
}

export function resetStorageTablesReadyForTests(): void {
  storageTablesReady = false;
}

async function applyPurchasedBytesDeltaInTx(
  client: PoolClient,
  instituteId: string,
  deltaBytes: number,
): Promise<number> {
  const existing = await client.query(
    'SELECT state_json FROM institute_lms_hub WHERE institute_id = $1 FOR UPDATE',
    [instituteId],
  );
  const raw = existing.rows[0]?.state_json;
  const stateObj: Record<string, unknown> =
    raw && typeof raw === 'object' ? { ...(raw as Record<string, unknown>) } : {};
  const currentBytes = Number.isFinite(Number(stateObj.purchasedBytes)) && Number(stateObj.purchasedBytes) >= 0
    ? Number(stateObj.purchasedBytes)
    : 0;
  const nextBytes = Math.max(0, currentBytes + deltaBytes);
  stateObj.purchasedBytes = nextBytes;
  await client.query(
    `INSERT INTO institute_lms_hub (institute_id, state_json, updated_at)
     VALUES ($1, $2::jsonb, now())
     ON CONFLICT (institute_id) DO UPDATE SET state_json = EXCLUDED.state_json, updated_at = now()`,
    [instituteId, JSON.stringify(stateObj)],
  );
  return nextBytes;
}

async function runInTx<T>(dbPool: TransactionalPool, work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await dbPool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignore secondary rollback error
    }
    throw error;
  } finally {
    client.release();
  }
}

export interface InitiateStoragePurchaseInput {
  instituteId: string;
  actor: AuditActor;
  planId: string;
  gateway: StoragePaymentGateway;
  idempotencyKey?: string;
  utrNumber?: string;
  payerName?: string;
}

export interface InitiateStoragePurchaseOutput {
  order: StorageOrderRecord;
  idempotentReplay: boolean;
  razorpay?: {
    keyId: string;
    orderId: string;
    amountPaise: number;
    currency: string;
  };
}

export async function initiateStoragePurchase(
  dbPool: TransactionalPool,
  input: InitiateStoragePurchaseInput,
  deps: {
    config?: StoragePaymentRuntimeConfig;
    gatewayAdapter?: StoragePaymentGatewayAdapter;
  } = {},
): Promise<InitiateStoragePurchaseOutput> {
  const plan = findStorageAddonPlan(input.planId);
  if (!plan) {
    throw new StoragePaymentError(404, 'STORAGE_PLAN_NOT_FOUND', 'Storage plan not found.');
  }

  const config = deps.config ?? readStoragePaymentConfig();
  const gatewayAdapter = deps.gatewayAdapter ?? defaultRazorpayStorageAdapter;
  const idempotencyKey = input.idempotencyKey?.trim() || null;

  if (idempotencyKey) {
    const existing = await dbPool.query(
      `SELECT * FROM institute_lms_storage_orders
        WHERE institute_id = $1 AND idempotency_key = $2
        LIMIT 1`,
      [input.instituteId, idempotencyKey],
    );
    if (existing.rows[0]) {
      const mapped = mapStorageOrderRow(existing.rows[0]);
      if (mapped.planId !== plan.id || mapped.gateway !== input.gateway) {
        throw new StoragePaymentError(
          409,
          'IDEMPOTENCY_KEY_CONFLICT',
          'This idempotency key was already used with a different storage plan or payment method.',
        );
      }
      return {
        order: mapped,
        idempotentReplay: true,
        ...(mapped.gateway === 'razorpay' && mapped.gatewayOrderId && config.razorpayKeyId
          ? {
              razorpay: {
                keyId: config.razorpayKeyId,
                orderId: mapped.gatewayOrderId,
                amountPaise: mapped.expectedAmountPaise,
                currency: mapped.currency,
              },
            }
          : {}),
      };
    }
  }

  let gatewayOrderId: string | null = null;
  let normalizedUtr: string | null = null;
  let payerName: string | null = null;
  const orderId = randomUUID();

  if (input.gateway === 'razorpay') {
    if (!config.razorpayKeyId || !config.razorpayKeySecret) {
      throw new StoragePaymentError(
        503,
        'STORAGE_PAYMENT_GATEWAY_NOT_CONFIGURED',
        'Online storage payment gateway is not configured. Use Super Admin UTR verification or configure Razorpay credentials.',
      );
    }
    const created = await gatewayAdapter.createOrder({
      amountPaise: plan.amountPaise,
      currency: plan.currency,
      receipt: `lms_str_${orderId.slice(0, 12)}`,
      notes: {
        orderId,
        instituteId: input.instituteId,
        planId: plan.id,
      },
      keyId: config.razorpayKeyId,
      keySecret: config.razorpayKeySecret,
    });
    if (created.amountPaise !== plan.amountPaise || created.currency !== plan.currency) {
      throw new StoragePaymentError(502, 'GATEWAY_AMOUNT_MISMATCH', 'Payment gateway returned unexpected order amount or currency.');
    }
    gatewayOrderId = created.gatewayOrderId;
  } else {
    const rawUtr = (input.utrNumber ?? '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (rawUtr.length < 6 || rawUtr.length > 40) {
      throw new StoragePaymentError(400, 'INVALID_UTR', 'Enter a valid UPI/bank UTR reference (6–40 alphanumeric characters) for Super Admin verification.');
    }
    normalizedUtr = rawUtr;
    payerName = (input.payerName ?? '').trim().slice(0, 120) || null;
  }

  try {
    const order = await runInTx(dbPool, async (client) => {
      const inserted = await client.query(
        `INSERT INTO institute_lms_storage_orders
           (id, institute_id, plan_id, plan_label, added_gb, added_bytes, expected_amount_paise, currency,
            gateway, status, idempotency_key, gateway_order_id, utr_number, payer_name, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'pending_payment', $10, $11, $12, $13, $14)
         RETURNING *`,
        [
          orderId,
          input.instituteId,
          plan.id,
          plan.label,
          plan.addedGb,
          plan.addedBytes,
          plan.amountPaise,
          plan.currency,
          input.gateway,
          idempotencyKey,
          gatewayOrderId,
          normalizedUtr,
          payerName,
          actorIdOf(input.actor) ?? input.instituteId,
        ],
      );
      const mapped = mapStorageOrderRow(inserted.rows[0]);
      await recordAuditEvent(client, {
        action: 'lms_storage.purchase_initiated',
        actor: input.actor,
        organizationId: input.instituteId,
        resourceId: mapped.id,
        metadata: {
          order_id: mapped.id,
          plan_id: mapped.planId,
          amount_paise: mapped.expectedAmountPaise,
          currency: mapped.currency,
          added_gb: mapped.addedGb,
          status: mapped.status,
          verification_source: input.gateway,
        },
      });
      return mapped;
    });

    return {
      order,
      idempotentReplay: false,
      ...(input.gateway === 'razorpay' && gatewayOrderId && config.razorpayKeyId
        ? {
            razorpay: {
              keyId: config.razorpayKeyId,
              orderId: gatewayOrderId,
              amountPaise: order.expectedAmountPaise,
              currency: order.currency,
            },
          }
        : {}),
    };
  } catch (error) {
    if (typeof error === 'object' && error !== null && 'code' in error && (error as { code?: unknown }).code === '23505') {
      throw new StoragePaymentError(
        409,
        'DUPLICATE_PAYMENT_REFERENCE',
        'This payment reference or idempotency key has already been submitted.',
      );
    }
    throw error;
  }
}

export interface VerifyRazorpayStorageOrderInput {
  instituteId: string;
  actor: AuditActor;
  orderId: string;
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
}

export interface FulfillStorageOrderOutput {
  order: StorageOrderRecord;
  alreadyFulfilled: boolean;
  purchasedBytes: number;
}

export async function verifyAndFulfillRazorpayStorageOrder(
  dbPool: TransactionalPool,
  input: VerifyRazorpayStorageOrderInput,
  deps: {
    config?: StoragePaymentRuntimeConfig;
    gatewayAdapter?: StoragePaymentGatewayAdapter;
  } = {},
): Promise<FulfillStorageOrderOutput> {
  const config = deps.config ?? readStoragePaymentConfig();
  const gatewayAdapter = deps.gatewayAdapter ?? defaultRazorpayStorageAdapter;

  if (!config.razorpayKeyId || !config.razorpayKeySecret) {
    throw new StoragePaymentError(
      503,
      'STORAGE_PAYMENT_GATEWAY_NOT_CONFIGURED',
      'Online storage payment verification is not configured.',
    );
  }

  if (
    !verifyRazorpaySignature(
      input.razorpayOrderId,
      input.razorpayPaymentId,
      input.razorpaySignature,
      config.razorpayKeySecret,
    )
  ) {
    throw new StoragePaymentError(400, 'INVALID_PAYMENT_SIGNATURE', 'Payment signature verification failed.');
  }

  const gatewayPayment = await gatewayAdapter.fetchPayment({
    paymentId: input.razorpayPaymentId,
    keyId: config.razorpayKeyId,
    keySecret: config.razorpayKeySecret,
  });

  if (gatewayPayment.orderId !== input.razorpayOrderId) {
    throw new StoragePaymentError(400, 'PAYMENT_ORDER_MISMATCH', 'Payment does not belong to the specified gateway order.');
  }

  type VerifyTxOutcome =
    | { ok: true; result: FulfillStorageOrderOutput }
    | { ok: false; error: StoragePaymentError };

  const outcome = await runInTx<VerifyTxOutcome>(dbPool, async (client) => {
    const locked = await client.query(
      'SELECT * FROM institute_lms_storage_orders WHERE id = $1 FOR UPDATE',
      [input.orderId],
    );
    const row = locked.rows[0];
    if (!row) {
      throw new StoragePaymentError(404, 'STORAGE_ORDER_NOT_FOUND', 'Storage purchase order not found.');
    }
    const existing = mapStorageOrderRow(row);
    if (existing.instituteId !== input.instituteId) {
      throw new StoragePaymentError(403, 'CROSS_INSTITUTE_ORDER_FORBIDDEN', 'You do not have access to this storage purchase order.');
    }
    if (existing.gateway !== 'razorpay' || existing.gatewayOrderId !== input.razorpayOrderId) {
      throw new StoragePaymentError(400, 'PAYMENT_ORDER_MISMATCH', 'Gateway order ID does not match this storage purchase.');
    }

    if (existing.status === 'fulfilled') {
      if (existing.gatewayPaymentId && existing.gatewayPaymentId !== input.razorpayPaymentId) {
        throw new StoragePaymentError(409, 'ORDER_ALREADY_FULFILLED_WITH_OTHER_PAYMENT', 'This order was already fulfilled with a different payment.');
      }
      const hubBytes = await applyPurchasedBytesDeltaInTx(client, existing.instituteId, 0);
      return { ok: true, result: { order: existing, alreadyFulfilled: true, purchasedBytes: hubBytes } };
    }

    if (existing.status === 'refunded' || existing.status === 'failed') {
      throw new StoragePaymentError(409, 'ORDER_NOT_FULFILLABLE', `Storage order is in ${existing.status} state and cannot be fulfilled.`);
    }

    if (gatewayPayment.status !== 'captured') {
      const notCapturedError = new StoragePaymentError(
        409,
        'PAYMENT_NOT_CAPTURED',
        `Payment is in "${gatewayPayment.status}" state. Storage is only granted after captured payment verification.`,
      );
      if (gatewayPayment.status === 'failed') {
        await client.query(
          `UPDATE institute_lms_storage_orders
              SET status = 'failed', failure_reason = $2, updated_at = now()
            WHERE id = $1`,
          [existing.id, 'gateway_payment_failed'],
        );
        await recordAuditEvent(client, {
          action: 'lms_storage.purchase_failed',
          actor: input.actor,
          organizationId: existing.instituteId,
          resourceId: existing.id,
          metadata: {
            order_id: existing.id,
            plan_id: existing.planId,
            payment_id: gatewayPayment.paymentId,
            amount_paise: gatewayPayment.amountPaise,
            currency: gatewayPayment.currency,
            status: 'failed',
            reason_text: 'gateway_payment_failed',
          },
        });
        // Return (don't throw) inside runInTx so the failed status & audit event commit before throwing to caller.
        return { ok: false, error: notCapturedError };
      }
      throw notCapturedError;
    }

    if (
      gatewayPayment.amountPaise !== existing.expectedAmountPaise ||
      gatewayPayment.currency.toUpperCase() !== existing.currency.toUpperCase()
    ) {
      await client.query(
        `UPDATE institute_lms_storage_orders
            SET status = 'failed', failure_reason = $2, updated_at = now()
          WHERE id = $1`,
        [existing.id, 'amount_or_currency_mismatch'],
      );
      await recordAuditEvent(client, {
        action: 'lms_storage.purchase_failed',
        actor: input.actor,
        organizationId: existing.instituteId,
        resourceId: existing.id,
        metadata: {
          order_id: existing.id,
          plan_id: existing.planId,
          payment_id: gatewayPayment.paymentId,
          amount_paise: gatewayPayment.amountPaise,
          currency: gatewayPayment.currency,
          status: 'failed',
          reason_text: 'amount_or_currency_mismatch',
        },
      });
      // Return (don't throw) inside runInTx so the failed status & audit event commit before throwing to caller.
      return {
        ok: false,
        error: new StoragePaymentError(400, 'PAYMENT_AMOUNT_OR_CURRENCY_MISMATCH', 'Verified payment amount or currency does not match the storage plan.'),
      };
    }

    const dupPayment = await client.query(
      'SELECT id FROM institute_lms_storage_orders WHERE gateway_payment_id = $1 AND id <> $2 LIMIT 1',
      [gatewayPayment.paymentId, existing.id],
    );
    if (dupPayment.rows[0]) {
      throw new StoragePaymentError(409, 'DUPLICATE_PAYMENT_REFERENCE', 'This payment ID has already been used for another order.');
    }

    const plan = findStorageAddonPlan(existing.planId);
    const validityDays = plan?.validityDays ?? 365;
    const expiresAt = new Date(Date.now() + validityDays * 24 * 60 * 60 * 1000).toISOString();

    await client.query(
      `UPDATE institute_lms_storage_orders
          SET status = 'payment_verified',
              gateway_payment_id = $2,
              verification_source = 'razorpay_verify',
              verified_by = $3,
              verified_at = now(),
              updated_at = now()
        WHERE id = $1 AND status IN ('initiated', 'pending_payment')`,
      [existing.id, gatewayPayment.paymentId, actorIdOf(input.actor) ?? existing.instituteId],
    );

    await recordAuditEvent(client, {
      action: 'lms_storage.payment_verified',
      actor: input.actor,
      organizationId: existing.instituteId,
      resourceId: existing.id,
      metadata: {
        order_id: existing.id,
        plan_id: existing.planId,
        payment_id: gatewayPayment.paymentId,
        amount_paise: existing.expectedAmountPaise,
        currency: existing.currency,
        status: 'payment_verified',
        verification_source: 'razorpay_verify',
      },
    });

    const fulfilledRes = await client.query(
      `UPDATE institute_lms_storage_orders
          SET status = 'fulfilled',
              fulfilled_at = now(),
              expires_at = $2,
              updated_at = now()
        WHERE id = $1 AND status = 'payment_verified'
        RETURNING *`,
      [existing.id, expiresAt],
    );

    const nextPurchasedBytes = await applyPurchasedBytesDeltaInTx(
      client,
      existing.instituteId,
      existing.addedBytes,
    );

    const fulfilledOrder = mapStorageOrderRow(fulfilledRes.rows[0]);
    await recordAuditEvent(client, {
      action: 'lms_storage.purchase_fulfilled',
      actor: input.actor,
      organizationId: existing.instituteId,
      resourceId: fulfilledOrder.id,
      metadata: {
        order_id: fulfilledOrder.id,
        plan_id: fulfilledOrder.planId,
        payment_id: gatewayPayment.paymentId,
        amount_paise: fulfilledOrder.expectedAmountPaise,
        currency: fulfilledOrder.currency,
        added_gb: fulfilledOrder.addedGb,
        status: 'fulfilled',
        verification_source: 'razorpay_verify',
      },
    });

    return {
      ok: true,
      result: {
        order: fulfilledOrder,
        alreadyFulfilled: false,
        purchasedBytes: nextPurchasedBytes,
      },
    };
  });

  if (!outcome.ok) {
    throw outcome.error;
  }
  return outcome.result;
}

export interface ProcessStorageWebhookInput {
  rawBody: string;
  signature: string;
  eventIdHeader?: string;
}

export interface ProcessStorageWebhookOutput {
  ok: true;
  duplicate: boolean;
  action: 'ignored' | 'fulfilled' | 'failed' | 'refunded';
  orderId?: string;
}

export async function processRazorpayStorageWebhook(
  dbPool: TransactionalPool,
  input: ProcessStorageWebhookInput,
  deps: { config?: StoragePaymentRuntimeConfig } = {},
): Promise<ProcessStorageWebhookOutput> {
  const config = deps.config ?? readStoragePaymentConfig();
  if (!config.razorpayWebhookSecret) {
    throw new StoragePaymentError(503, 'WEBHOOK_SECRET_NOT_CONFIGURED', 'Razorpay webhook secret is not configured.');
  }

  if (!verifyRazorpayWebhookSignature(input.rawBody, input.signature, config.razorpayWebhookSecret)) {
    throw new StoragePaymentError(400, 'INVALID_WEBHOOK_SIGNATURE', 'Invalid Razorpay webhook signature.');
  }

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(input.rawBody) as Record<string, unknown>;
  } catch {
    throw new StoragePaymentError(400, 'INVALID_WEBHOOK_PAYLOAD', 'Webhook body is not valid JSON.');
  }

  const eventType = String(payload.event ?? '').trim();
  const payloadHash = createHash('sha256').update(input.rawBody).digest('hex');
  const eventId = (input.eventIdHeader?.trim() || `sha256:${payloadHash}`).slice(0, 128);
  const paymentEntity = ((payload.payload as Record<string, unknown> | undefined)?.payment as Record<string, unknown> | undefined)?.entity as Record<string, unknown> | undefined;
  const refundEntity = ((payload.payload as Record<string, unknown> | undefined)?.refund as Record<string, unknown> | undefined)?.entity as Record<string, unknown> | undefined;

  const gatewayOrderId = String(paymentEntity?.order_id ?? '').trim() || null;
  const gatewayPaymentId = String(paymentEntity?.id ?? refundEntity?.payment_id ?? '').trim() || null;
  const amountPaise = Number(paymentEntity?.amount ?? 0);
  const currency = String(paymentEntity?.currency ?? '').trim().toUpperCase();
  const paymentStatus = String(paymentEntity?.status ?? '').trim().toLowerCase();

  return runInTx(dbPool, async (client) => {
    const insertedEvent = await client.query(
      `INSERT INTO institute_lms_storage_webhook_events
         (event_id, event_type, gateway_order_id, gateway_payment_id, payload_hash)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (event_id) DO NOTHING
       RETURNING event_id`,
      [eventId, eventType, gatewayOrderId, gatewayPaymentId, payloadHash],
    );
    if (!insertedEvent.rows[0]) {
      return { ok: true, duplicate: true, action: 'ignored' };
    }

    if (!gatewayOrderId && !gatewayPaymentId) {
      return { ok: true, duplicate: false, action: 'ignored' };
    }

    const locked = gatewayOrderId
      ? await client.query(
          'SELECT * FROM institute_lms_storage_orders WHERE gateway_order_id = $1 FOR UPDATE',
          [gatewayOrderId],
        )
      : await client.query(
          'SELECT * FROM institute_lms_storage_orders WHERE gateway_payment_id = $1 FOR UPDATE',
          [gatewayPaymentId],
        );
    const row = locked.rows[0];
    if (!row) {
      return { ok: true, duplicate: false, action: 'ignored' };
    }
    const order = mapStorageOrderRow(row);
    const systemActor: AuditActor = { type: 'system' };

    if (eventType === 'payment.captured') {
      if (order.status === 'fulfilled') {
        return { ok: true, duplicate: true, action: 'ignored', orderId: order.id };
      }
      if (order.status === 'refunded' || order.status === 'failed') {
        return { ok: true, duplicate: false, action: 'ignored', orderId: order.id };
      }
      if (
        paymentStatus !== 'captured' ||
        amountPaise !== order.expectedAmountPaise ||
        currency !== order.currency.toUpperCase() ||
        !gatewayPaymentId
      ) {
        await client.query(
          `UPDATE institute_lms_storage_orders
              SET status = 'failed', failure_reason = 'webhook_amount_or_status_mismatch', updated_at = now()
            WHERE id = $1`,
          [order.id],
        );
        await recordAuditEvent(client, {
          action: 'lms_storage.purchase_failed',
          actor: systemActor,
          organizationId: order.instituteId,
          resourceId: order.id,
          metadata: {
            order_id: order.id,
            plan_id: order.planId,
            payment_id: gatewayPaymentId ?? undefined,
            amount_paise: amountPaise,
            currency,
            status: 'failed',
            verification_source: 'razorpay_webhook',
            reason_text: 'webhook_amount_or_status_mismatch',
          },
        });
        return { ok: true, duplicate: false, action: 'failed', orderId: order.id };
      }

      const plan = findStorageAddonPlan(order.planId);
      const expiresAt = new Date(Date.now() + (plan?.validityDays ?? 365) * 24 * 60 * 60 * 1000).toISOString();

      await client.query(
        `UPDATE institute_lms_storage_orders
            SET status = 'payment_verified',
                gateway_payment_id = $2,
                verification_source = 'razorpay_webhook',
                verified_at = now(),
                updated_at = now()
          WHERE id = $1 AND status IN ('initiated', 'pending_payment')`,
        [order.id, gatewayPaymentId],
      );
      await recordAuditEvent(client, {
        action: 'lms_storage.payment_verified',
        actor: systemActor,
        organizationId: order.instituteId,
        resourceId: order.id,
        metadata: {
          order_id: order.id,
          plan_id: order.planId,
          payment_id: gatewayPaymentId,
          amount_paise: order.expectedAmountPaise,
          currency: order.currency,
          status: 'payment_verified',
          verification_source: 'razorpay_webhook',
        },
      });
      await client.query(
        `UPDATE institute_lms_storage_orders
            SET status = 'fulfilled',
                fulfilled_at = now(),
                expires_at = $2,
                updated_at = now()
          WHERE id = $1 AND status = 'payment_verified'`,
        [order.id, expiresAt],
      );
      await applyPurchasedBytesDeltaInTx(client, order.instituteId, order.addedBytes);
      await recordAuditEvent(client, {
        action: 'lms_storage.purchase_fulfilled',
        actor: systemActor,
        organizationId: order.instituteId,
        resourceId: order.id,
        metadata: {
          order_id: order.id,
          plan_id: order.planId,
          payment_id: gatewayPaymentId,
          amount_paise: order.expectedAmountPaise,
          currency: order.currency,
          added_gb: order.addedGb,
          status: 'fulfilled',
          verification_source: 'razorpay_webhook',
        },
      });
      return { ok: true, duplicate: false, action: 'fulfilled', orderId: order.id };
    }

    if (eventType === 'payment.failed') {
      if (order.status === 'fulfilled' || order.status === 'refunded') {
        return { ok: true, duplicate: false, action: 'ignored', orderId: order.id };
      }
      await client.query(
        `UPDATE institute_lms_storage_orders
            SET status = 'failed', failure_reason = 'razorpay_payment_failed', updated_at = now()
          WHERE id = $1`,
        [order.id],
      );
      await recordAuditEvent(client, {
        action: 'lms_storage.purchase_failed',
        actor: systemActor,
        organizationId: order.instituteId,
        resourceId: order.id,
        metadata: {
          order_id: order.id,
          plan_id: order.planId,
          payment_id: gatewayPaymentId ?? undefined,
          status: 'failed',
          verification_source: 'razorpay_webhook',
          reason_text: 'razorpay_payment_failed',
        },
      });
      return { ok: true, duplicate: false, action: 'failed', orderId: order.id };
    }

    if (eventType === 'refund.processed' || eventType === 'payment.refunded') {
      if (order.status !== 'fulfilled') {
        return { ok: true, duplicate: false, action: 'ignored', orderId: order.id };
      }
      await client.query(
        `UPDATE institute_lms_storage_orders
            SET status = 'refunded', refund_reason = 'razorpay_webhook_refund', refunded_at = now(), updated_at = now()
          WHERE id = $1 AND status = 'fulfilled'`,
        [order.id],
      );
      await applyPurchasedBytesDeltaInTx(client, order.instituteId, -order.addedBytes);
      await recordAuditEvent(client, {
        action: 'lms_storage.purchase_refunded',
        actor: systemActor,
        organizationId: order.instituteId,
        resourceId: order.id,
        metadata: {
          order_id: order.id,
          plan_id: order.planId,
          payment_id: order.gatewayPaymentId ?? gatewayPaymentId ?? undefined,
          amount_paise: order.expectedAmountPaise,
          currency: order.currency,
          added_gb: order.addedGb,
          status: 'refunded',
          verification_source: 'razorpay_webhook',
          reason_text: 'razorpay_webhook_refund',
        },
      });
      return { ok: true, duplicate: false, action: 'refunded', orderId: order.id };
    }

    return { ok: true, duplicate: false, action: 'ignored', orderId: order.id };
  });
}

export interface SuperAdminStorageOrderDecisionInput {
  orderId: string;
  decision: 'approve' | 'reject' | 'refund';
  reason: string;
  actor: AuditActor;
}

export async function decideStorageOrderBySuperAdmin(
  dbPool: TransactionalPool,
  input: SuperAdminStorageOrderDecisionInput,
): Promise<{ order: StorageOrderRecord; alreadyApplied: boolean; purchasedBytes: number }> {
  return runInTx(dbPool, async (client) => {
    const locked = await client.query(
      'SELECT * FROM institute_lms_storage_orders WHERE id = $1 FOR UPDATE',
      [input.orderId],
    );
    const row = locked.rows[0];
    if (!row) {
      throw new StoragePaymentError(404, 'STORAGE_ORDER_NOT_FOUND', 'Storage purchase order not found.');
    }
    const order = mapStorageOrderRow(row);

    if (input.decision === 'approve') {
      if (order.status === 'fulfilled') {
        const bytes = await applyPurchasedBytesDeltaInTx(client, order.instituteId, 0);
        return { order, alreadyApplied: true, purchasedBytes: bytes };
      }
      if (order.gateway !== 'super_admin_utr') {
        throw new StoragePaymentError(409, 'INVALID_APPROVAL_GATEWAY', 'Only Super Admin UTR storage orders can be manually approved.');
      }
      if (order.status !== 'pending_payment') {
        throw new StoragePaymentError(409, 'ORDER_NOT_PENDING', `Order is in ${order.status} state and cannot be approved.`);
      }
      const plan = findStorageAddonPlan(order.planId);
      const expiresAt = new Date(Date.now() + (plan?.validityDays ?? 365) * 24 * 60 * 60 * 1000).toISOString();

      await client.query(
        `UPDATE institute_lms_storage_orders
            SET status = 'payment_verified',
                verification_source = 'super_admin_utr',
                verified_by = $2,
                verified_at = now(),
                updated_at = now()
          WHERE id = $1 AND status = 'pending_payment'`,
        [order.id, actorIdOf(input.actor) ?? 'super_admin'],
      );
      await recordAuditEvent(client, {
        action: 'lms_storage.payment_verified',
        actor: input.actor,
        organizationId: order.instituteId,
        resourceId: order.id,
        metadata: {
          order_id: order.id,
          plan_id: order.planId,
          amount_paise: order.expectedAmountPaise,
          currency: order.currency,
          status: 'payment_verified',
          verification_source: 'super_admin_utr',
          reason_text: input.reason,
        },
      });
      const updated = await client.query(
        `UPDATE institute_lms_storage_orders
            SET status = 'fulfilled',
                fulfilled_at = now(),
                expires_at = $2,
                updated_at = now()
          WHERE id = $1 AND status = 'payment_verified'
          RETURNING *`,
        [order.id, expiresAt],
      );
      const nextBytes = await applyPurchasedBytesDeltaInTx(client, order.instituteId, order.addedBytes);
      const fulfilled = mapStorageOrderRow(updated.rows[0]);
      await recordAuditEvent(client, {
        action: 'lms_storage.purchase_fulfilled',
        actor: input.actor,
        organizationId: order.instituteId,
        resourceId: fulfilled.id,
        metadata: {
          order_id: fulfilled.id,
          plan_id: fulfilled.planId,
          amount_paise: fulfilled.expectedAmountPaise,
          currency: fulfilled.currency,
          added_gb: fulfilled.addedGb,
          status: 'fulfilled',
          verification_source: 'super_admin_utr',
        },
      });
      return { order: fulfilled, alreadyApplied: false, purchasedBytes: nextBytes };
    }

    if (input.decision === 'reject') {
      if (order.status === 'failed') {
        const bytes = await applyPurchasedBytesDeltaInTx(client, order.instituteId, 0);
        return { order, alreadyApplied: true, purchasedBytes: bytes };
      }
      if (order.status !== 'pending_payment' && order.status !== 'initiated') {
        throw new StoragePaymentError(409, 'ORDER_NOT_REJECTABLE', `Order in ${order.status} state cannot be rejected.`);
      }
      const updated = await client.query(
        `UPDATE institute_lms_storage_orders
            SET status = 'failed', failure_reason = $2, verified_by = $3, updated_at = now()
          WHERE id = $1
          RETURNING *`,
        [order.id, input.reason, actorIdOf(input.actor) ?? 'super_admin'],
      );
      const failed = mapStorageOrderRow(updated.rows[0]);
      await recordAuditEvent(client, {
        action: 'lms_storage.purchase_failed',
        actor: input.actor,
        organizationId: order.instituteId,
        resourceId: failed.id,
        metadata: {
          order_id: failed.id,
          plan_id: failed.planId,
          amount_paise: failed.expectedAmountPaise,
          currency: failed.currency,
          status: 'failed',
          verification_source: 'super_admin_utr',
          reason_text: input.reason,
        },
      });
      const bytes = await applyPurchasedBytesDeltaInTx(client, order.instituteId, 0);
      return { order: failed, alreadyApplied: false, purchasedBytes: bytes };
    }

    if (order.status === 'refunded') {
      const bytes = await applyPurchasedBytesDeltaInTx(client, order.instituteId, 0);
      return { order, alreadyApplied: true, purchasedBytes: bytes };
    }
    if (order.status !== 'fulfilled') {
      throw new StoragePaymentError(409, 'ORDER_NOT_REFUNDABLE', 'Only fulfilled storage orders can be refunded.');
    }
    const updated = await client.query(
      `UPDATE institute_lms_storage_orders
          SET status = 'refunded', refund_reason = $2, refunded_at = now(), updated_at = now()
        WHERE id = $1 AND status = 'fulfilled'
        RETURNING *`,
      [order.id, input.reason],
    );
    const nextBytes = await applyPurchasedBytesDeltaInTx(client, order.instituteId, -order.addedBytes);
    const refunded = mapStorageOrderRow(updated.rows[0]);
    await recordAuditEvent(client, {
      action: 'lms_storage.purchase_refunded',
      actor: input.actor,
      organizationId: order.instituteId,
      resourceId: refunded.id,
      metadata: {
        order_id: refunded.id,
        plan_id: refunded.planId,
        payment_id: refunded.gatewayPaymentId ?? undefined,
        amount_paise: refunded.expectedAmountPaise,
        currency: refunded.currency,
        added_gb: refunded.addedGb,
        status: 'refunded',
        verification_source: 'super_admin_refund',
        reason_text: input.reason,
      },
    });
    return { order: refunded, alreadyApplied: false, purchasedBytes: nextBytes };
  });
}

export async function listInstituteStorageOrders(
  database: { query(text: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[] }> },
  instituteId: string,
): Promise<StorageOrderRecord[]> {
  await ensureLmsStoragePaymentTables(database);
  const { rows } = await database.query(
    `SELECT * FROM institute_lms_storage_orders
      WHERE institute_id = $1
      ORDER BY created_at DESC
      LIMIT 100`,
    [instituteId],
  );
  return rows.map(mapStorageOrderRow);
}

export type PoolLike = Pool | TransactionalPool;
