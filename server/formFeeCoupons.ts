/**
 * Single-Use Form-Fee Coupons (Cash / Offline Paytm -> Fee NIL).
 * Completely separate from Institute Subscriptions.
 *
 * Security & atomicity:
 * - Every coupon is single-use: redemption locks the coupon row with SELECT ... FOR UPDATE inside
 *   the application submission transaction and transitions status from 'active' -> 'redeemed'.
 * - Once redeemed, any further validation or submission attempt is refused with 409 COUPON_ALREADY_USED.
 */
import { randomBytes, randomUUID } from 'node:crypto';
import express, { type NextFunction, type Request, type RequestHandler, type Response, type Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { requireAuth, requireRoles, requireSuperAdmin, type AuthenticatedRequest } from './auth.js';
import { auditActor, recordAuditEvent } from './audit.js';
import { pool } from './db.js';

type Row = Record<string, unknown>;
interface QueryClient {
  query(text: string, values?: unknown[]): Promise<{ rows: Row[]; rowCount?: number | null }>;
}
export interface CouponPool extends QueryClient {
  connect(): Promise<QueryClient & { release(): void }>;
}

export const COUPON_PAYMENT_CHANNELS = ['cash', 'paytm_offline', 'upi_offline', 'bank_transfer', 'other'] as const;
export type CouponPaymentChannel = typeof COUPON_PAYMENT_CHANNELS[number];

export class CouponError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = 'CouponError';
  }
}

export function normalizeCouponCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '');
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function generateCouponCode(prefix = 'ELT'): string {
  const cleanPrefix = prefix.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'ELT';
  const bytes = randomBytes(8);
  let part1 = '';
  let part2 = '';
  for (let i = 0; i < 4; i += 1) {
    part1 += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    part2 += CODE_ALPHABET[bytes[i + 4] % CODE_ALPHABET.length];
  }
  return `${cleanPrefix}-${part1}-${part2}`;
}

export const COUPON_SQL = Object.freeze({
  findByCode: `SELECT id, code, discount_type, payment_channel, exam_code, issued_to_name, issued_to_email,
                      note, status, expires_at, redeemed_at, redeemed_by_user_id, redeemed_application_id,
                      created_at, updated_at
                 FROM form_fee_coupons WHERE code = $1`,
  lockByCode: `SELECT id, code, discount_type, payment_channel, exam_code, status, expires_at
                 FROM form_fee_coupons WHERE code = $1 FOR UPDATE`,
  markRedeemed: `UPDATE form_fee_coupons
                    SET status = 'redeemed',
                        redeemed_at = now(),
                        redeemed_by_user_id = $2,
                        redeemed_application_id = $3,
                        updated_at = now()
                  WHERE id = $1 AND status = 'active'
              RETURNING id, code, payment_channel, redeemed_at`,
  insertCoupon: `INSERT INTO form_fee_coupons
                   (id, code, discount_type, payment_channel, exam_code, issued_to_name, issued_to_email,
                    note, status, expires_at, created_by)
                 VALUES ($1, $2, 'full_waiver', $3, NULLIF($4, ''), NULLIF($5, ''), NULLIF($6, ''),
                         NULLIF($7, ''), 'active', $8, $9)
              RETURNING id, code, discount_type, payment_channel, exam_code, issued_to_name, issued_to_email,
                        note, status, expires_at, redeemed_at, redeemed_application_id, created_at`,
  listAdmin: `SELECT c.id, c.code, c.discount_type, c.payment_channel, c.exam_code,
                     c.issued_to_name, c.issued_to_email, c.note, c.status, c.expires_at,
                     c.redeemed_at, c.redeemed_application_id, c.created_at,
                     a.application_number AS redeemed_application_number
                FROM form_fee_coupons c
                LEFT JOIN applications a ON a.id = c.redeemed_application_id
               WHERE COALESCE(c.exam_code, '') NOT LIKE 'SUB:%'
                 AND ($1::text IS NULL OR c.status = $1)
                 AND ($2::text IS NULL OR c.code ILIKE $2 OR c.exam_code ILIKE $2 OR c.issued_to_name ILIKE $2 OR c.issued_to_email ILIKE $2)
               ORDER BY c.created_at DESC
               LIMIT 300`,
  countsAdmin: `SELECT status, count(*)::int AS n FROM form_fee_coupons WHERE COALESCE(exam_code, '') NOT LIKE 'SUB:%' GROUP BY status`,
  revoke: `UPDATE form_fee_coupons
              SET status = 'revoked', updated_at = now()
            WHERE id = $1 AND status = 'active' AND COALESCE(exam_code, '') NOT LIKE 'SUB:%'
        RETURNING id, code, status`,
});

function checkCouponEligibility(row: Row | undefined, examCode: string, now = new Date()): void {
  if (!row) {
    throw new CouponError(404, 'Invalid coupon code. Check the code and try again.', 'COUPON_NOT_FOUND');
  }
  const status = String(row.status);
  if (status === 'redeemed') {
    throw new CouponError(409, 'This single-use coupon has already been redeemed and cannot be used again.', 'COUPON_ALREADY_USED');
  }
  if (status === 'revoked') {
    throw new CouponError(409, 'This coupon has been revoked by ELTNOY.', 'COUPON_REVOKED');
  }
  if (status !== 'active') {
    throw new CouponError(409, 'This coupon is no longer active.', 'COUPON_INACTIVE');
  }
  if (row.expires_at && new Date(String(row.expires_at)).getTime() <= now.getTime()) {
    throw new CouponError(409, 'This coupon has expired.', 'COUPON_EXPIRED');
  }
  const scopedExam = row.exam_code ? String(row.exam_code).toUpperCase() : null;
  if (scopedExam && scopedExam.startsWith('SUB:')) {
    throw new CouponError(400, 'This coupon is for Institute Subscriptions, not exam form fees.', 'COUPON_EXAM_MISMATCH');
  }
  if (scopedExam && scopedExam !== examCode.toUpperCase()) {
    throw new CouponError(400, `This coupon is valid only for exam ${scopedExam}.`, 'COUPON_EXAM_MISMATCH');
  }
}

/**
 * Atomically locks, validates, and redeems a single-use form-fee coupon inside the caller's
 * application-submission transaction. Throws CouponError on any failure.
 */
export async function redeemFormFeeCoupon(
  client: QueryClient,
  input: { code: string; examCode: string; userId: string; applicationId: string },
): Promise<{ id: string; code: string; paymentChannel: CouponPaymentChannel }> {
  const normalized = normalizeCouponCode(input.code);
  if (normalized.length < 6 || normalized.length > 40) {
    throw new CouponError(400, 'Enter a valid coupon code.', 'INVALID_COUPON_CODE');
  }
  const { rows } = await client.query(COUPON_SQL.lockByCode, [normalized]);
  checkCouponEligibility(rows[0], input.examCode);
  const coupon = rows[0];
  const updated = await client.query(COUPON_SQL.markRedeemed, [
    String(coupon.id),
    input.userId,
    input.applicationId,
  ]);
  if (!updated.rows[0]) {
    throw new CouponError(409, 'This single-use coupon has already been redeemed and cannot be used again.', 'COUPON_ALREADY_USED');
  }
  return {
    id: String(updated.rows[0].id),
    code: String(updated.rows[0].code),
    paymentChannel: String(updated.rows[0].payment_channel) as CouponPaymentChannel,
  };
}

function couponView(row: Row) {
  return {
    id: String(row.id),
    code: String(row.code),
    discountType: String(row.discount_type ?? 'full_waiver'),
    paymentChannel: String(row.payment_channel) as CouponPaymentChannel,
    examCode: row.exam_code ? String(row.exam_code) : null,
    issuedToName: row.issued_to_name ? String(row.issued_to_name) : null,
    issuedToEmail: row.issued_to_email ? String(row.issued_to_email) : null,
    note: row.note ? String(row.note) : null,
    status: String(row.status),
    expiresAt: row.expires_at ? new Date(String(row.expires_at)).toISOString() : null,
    redeemedAt: row.redeemed_at ? new Date(String(row.redeemed_at)).toISOString() : null,
    redeemedApplicationId: row.redeemed_application_id ? String(row.redeemed_application_id) : null,
    redeemedApplicationNumber: row.redeemed_application_number ? String(row.redeemed_application_number) : null,
    createdAt: row.created_at ? new Date(String(row.created_at)).toISOString() : null,
  };
}

function route(handler: (request: Request, response: Response) => Promise<void>): RequestHandler {
  return (request, response, next: NextFunction) => {
    handler(request, response).catch((error: unknown) => {
      if (error instanceof CouponError) {
        response.status(error.status).json({ error: error.message, code: error.code });
        return;
      }
      next(error);
    });
  };
}

const validateSchema = z.object({
  code: z.string().trim().min(4).max(40),
  examCode: z.string().trim().min(2).max(30),
}).strict();

const createCouponSchema = z.object({
  paymentChannel: z.enum(COUPON_PAYMENT_CHANNELS).default('cash'),
  examCode: z.string().trim().max(30).optional().or(z.literal('')),
  prefix: z.string().trim().max(8).optional().or(z.literal('')),
  customCode: z.string().trim().regex(/^[A-Za-z0-9-]+$/).min(6).max(32).optional().or(z.literal('')),
  quantity: z.coerce.number().int().min(1).max(50).default(1),
  issuedToName: z.string().trim().max(120).optional().or(z.literal('')),
  issuedToEmail: z.string().trim().email().max(254).optional().or(z.literal('')),
  note: z.string().trim().max(300).optional().or(z.literal('')),
  expiresInDays: z.coerce.number().int().min(1).max(365).optional(),
}).strict();

const validateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many coupon checks. Please wait a few minutes.' },
});

const SUPER_ADMIN = [requireAuth, requireRoles('official'), requireSuperAdmin] as const;

export function createFormFeeCouponsRouter(database: CouponPool = pool as unknown as CouponPool): Router {
  const router = express.Router();

  // Candidate live coupon validation (read-only; actual single-use lock happens on final submit).
  router.post('/coupons/validate', requireAuth, requireRoles('candidate'), validateLimiter, route(async (request, response) => {
    const parsed = validateSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: 'Enter a valid coupon code and exam code.', code: 'INVALID_REQUEST' });
      return;
    }
    const normalized = normalizeCouponCode(parsed.data.code);
    const { rows } = await database.query(COUPON_SQL.findByCode, [normalized]);
    checkCouponEligibility(rows[0], parsed.data.examCode);
    const coupon = rows[0];
    response.json({
      valid: true,
      coupon: {
        code: String(coupon.code),
        paymentChannel: String(coupon.payment_channel),
        examCode: coupon.exam_code ? String(coupon.exam_code) : null,
        feePayablePaise: 0,
        feeLabel: '₹0 (NIL)',
        message: 'Single-use coupon applied. Form fee is now NIL (₹0).',
      },
    });
  }));

  // Super Admin: list coupons & summary counts
  router.get('/admin/coupons', ...SUPER_ADMIN, route(async (request, response) => {
    const status = typeof request.query.status === 'string' && ['active', 'redeemed', 'revoked'].includes(request.query.status)
      ? request.query.status
      : null;
    const rawSearch = typeof request.query.search === 'string' ? request.query.search.trim().slice(0, 80) : '';
    const search = rawSearch ? `%${rawSearch.replace(/[\\%_]/g, (m) => `\\${m}`)}%` : null;
    const [list, counts] = await Promise.all([
      database.query(COUPON_SQL.listAdmin, [status, search]),
      database.query(COUPON_SQL.countsAdmin),
    ]);
    const byStatus = { active: 0, redeemed: 0, revoked: 0 };
    for (const row of counts.rows) {
      const key = String(row.status);
      if (key in byStatus) byStatus[key as keyof typeof byStatus] = Number(row.n ?? 0);
    }
    response.set('Cache-Control', 'no-store').json({
      counts: byStatus,
      coupons: list.rows.map(couponView),
    });
  }));

  // Super Admin: create 1..50 single-use form-fee coupons
  router.post('/admin/coupons', ...SUPER_ADMIN, route(async (request, response) => {
    const parsed = createCouponSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid coupon request.', code: 'INVALID_REQUEST' });
      return;
    }
    const data = parsed.data;
    const user = (request as AuthenticatedRequest).user!;
    const quantity = data.customCode ? 1 : data.quantity;
    const expiresAt = data.expiresInDays
      ? new Date(Date.now() + data.expiresInDays * 24 * 60 * 60 * 1000).toISOString()
      : null;
    const examCode = data.examCode ? data.examCode.toUpperCase() : '';
    if (examCode.startsWith('SUB:')) {
      response.status(400).json({
        error: 'The SUB: prefix is reserved for Institute Subscription coupons and cannot be used for exam form-fee coupons.',
        code: 'RESERVED_EXAM_CODE_PREFIX',
      });
      return;
    }

    const client = await database.connect();
    try {
      await client.query('BEGIN');
      const created: Row[] = [];
      for (let i = 0; i < quantity; i += 1) {
        const code = data.customCode
          ? normalizeCouponCode(data.customCode)
          : generateCouponCode(data.prefix || (data.paymentChannel === 'paytm_offline' ? 'PYTM' : 'CASH'));
        const { rows } = await client.query(COUPON_SQL.insertCoupon, [
          randomUUID(),
          code,
          data.paymentChannel,
          examCode,
          data.issuedToName || '',
          data.issuedToEmail ? data.issuedToEmail.toLowerCase() : '',
          data.note || '',
          expiresAt,
          user.id,
        ]);
        created.push(rows[0]);
      }
      await recordAuditEvent(client as Parameters<typeof recordAuditEvent>[0], {
        action: 'form_coupon.created',
        actor: auditActor(request),
        resourceId: String(created[0].id),
        metadata: {
          quantity: created.length,
          payment_channel: data.paymentChannel,
          exam_code: examCode || 'ANY',
        },
      });
      await client.query('COMMIT');
      response.status(201).json({ coupons: created.map(couponView) });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      if (typeof error === 'object' && error !== null && (error as { code?: string }).code === '23505') {
        response.status(409).json({ error: 'That coupon code already exists. Choose another code.', code: 'COUPON_CODE_EXISTS' });
        return;
      }
      throw error;
    } finally {
      client.release();
    }
  }));

  // Super Admin: revoke an active unused coupon
  router.post('/admin/coupons/:id/revoke', ...SUPER_ADMIN, route(async (request, response) => {
    const id = String(request.params.id ?? '');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      response.status(404).json({ error: 'Coupon not found.', code: 'NOT_FOUND' });
      return;
    }
    const client = await database.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(COUPON_SQL.revoke, [id]);
      if (!rows[0]) {
        await client.query('ROLLBACK');
        response.status(409).json({ error: 'Only an active, unused coupon can be revoked.', code: 'CANNOT_REVOKE' });
        return;
      }
      await recordAuditEvent(client as Parameters<typeof recordAuditEvent>[0], {
        action: 'form_coupon.revoked',
        actor: auditActor(request),
        resourceId: id,
        metadata: { coupon_code: String(rows[0].code) },
      });
      await client.query('COMMIT');
      response.json({ coupon: { id: String(rows[0].id), code: String(rows[0].code), status: String(rows[0].status) } });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }));

  return router;
}
