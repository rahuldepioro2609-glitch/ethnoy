// ELTNOY Subscription & Payments Module (server/instituteSubscription.ts)
//
// - Public routes: active package catalog (marketing + institution for registration) and verified
//   institutes strip (marketing homepage).
// - Institute routes (/api/center/subscription/*): own subscription overview, submit UPI payment
//   proof (with magic-byte validated receipt upload), view own receipt, and fetch invoice data.
// - Super Admin routes (/api/admin/subscriptions/*): KPI overview, payment verification queue,
//   receipt inspection, atomic Verify / Reject / Request Resubmission actions, dynamic configuration
//   of packages, GST %, UPI ID, service charges, homepage showcase approvals, domain renewals, and
//   payment audit logs.
//
// Hard security rules:
// - Never activate a subscription automatically on payment submission; only Super Admin verification
//   inside a database transaction activates or extends validity.
// - Always calculate Registration Fee + GST + Total Payable server-side from database records.
// - Prevent duplicate UTR numbers via both application checks and partial unique DB index.
// - Enforce strict tenant isolation (center sees only its own institute_id; admin routes require
//   requireSuperAdmin).

import { randomUUID } from 'node:crypto';
import express, { type NextFunction, type Request, type RequestHandler, type Response, type Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { requireAuth, requireRoles, requireSuperAdmin, type AuthenticatedRequest } from './auth.js';
import { auditActor, recordAuditEvent, recordRefusedAuditEvent, type AuditActor } from './audit.js';
import { pool } from './db.js';
import { COUPON_PAYMENT_CHANNELS, generateCouponCode, normalizeCouponCode } from './formFeeCoupons.js';
import {
  DocumentHttpError,
  cleanupUpload,
  finalizeStagedFile,
  getInstitutionDocumentPolicy,
  stageUpload,
  streamStoredObject,
} from './institutionDocuments.js';
import { notify } from './instituteProfile.js';
import {
  INCLUDED_INSTITUTE_FEATURES,
  buildUpiUri,
  calculateSubscriptionTotals,
  formatServicePricingLabel,
  isValidUtr,
  normalizeUtr,
  resolveEffectiveSubscriptionStatus,
  type DomainRenewalSummary,
  type HomepageVerifiedInstitute,
  type InstituteSubscriptionSummary,
  type ServicePricingItem,
  type SubscriptionPackage,
  type SubscriptionPaymentRecord,
  type SubscriptionSettings,
  type SubscriptionStatus,
} from '../src/utils/subscription.js';
import { requireCenterOwnerOnly, requireCenterPermission } from './centerRbac.js';

type Row = Record<string, unknown>;
export interface SubscriptionQueryClient {
  query(text: string, values?: unknown[]): Promise<{ rows: Row[]; rowCount?: number | null }>;
}
export interface SubscriptionPool extends SubscriptionQueryClient {
  connect(): Promise<SubscriptionQueryClient & { release(): void }>;
}

const CENTER = [requireAuth, requireRoles('center')] as const;
const SUPER_ADMIN = [requireAuth, requireRoles('official'), requireSuperAdmin] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INSTITUTE_ID = z.string().min(1).max(64).regex(/^[A-Za-z0-9_.:-]+$/);
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const UPI_ID_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,64}$/;
const MAX_RECEIPT_BYTES_CAP = 5 * 1024 * 1024;

function isValidCalendarDate(isoDate: string): boolean {
  if (!ISO_DATE.test(isoDate)) return false;
  const [year, month, day] = isoDate.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day;
}

function todayIstDateString(now: Date = new Date()): string {
  // India Standard Time is fixed UTC+05:30
  return new Date(now.getTime() + 330 * 60 * 1000).toISOString().slice(0, 10);
}

async function isInstituteNgo(client: SubscriptionQueryClient, instituteId: string): Promise<boolean> {
  const [websiteRes, identRes] = await Promise.all([
    client.query('SELECT site_template, organization_type_code FROM institute_websites WHERE institute_id = $1 LIMIT 1', [instituteId]).catch(() => ({ rows: [] as Row[] })),
    client.query('SELECT organization_type_code FROM institute_identifiers WHERE institute_id = $1 LIMIT 1', [instituteId]).catch(() => ({ rows: [] as Row[] })),
  ]);
  const orgTypeCode = String(websiteRes.rows[0]?.organization_type_code || identRes.rows[0]?.organization_type_code || 'ET-001');
  return orgTypeCode === 'ET-002' || String(websiteRes.rows[0]?.site_template || '') === 'ngo';
}

export const isSubscriptionSchemaMissing = (error: unknown): boolean =>
  typeof error === 'object' && error !== null && ['42P01', '42703'].includes(String((error as { code?: string }).code));

class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code: string,
    public readonly extra: Row = {},
  ) {
    super(message);
  }
}

function route(handler: (request: Request, response: Response) => Promise<void>): RequestHandler {
  return (request, response, next: NextFunction) => {
    handler(request, response).catch((error: unknown) => {
      if (error instanceof HttpError) {
        response.status(error.status).json({ error: error.message, code: error.code, ...error.extra });
        return;
      }
      if (error instanceof DocumentHttpError) {
        response.status(error.status).json({ error: error.message, code: 'RECEIPT_UPLOAD_ERROR' });
        return;
      }
      if (typeof error === 'object' && error !== null && (error as { code?: string }).code === '23505') {
        const constraint = String((error as { constraint?: string }).constraint ?? '');
        if (constraint.includes('utr')) {
          response.status(409).json({
            error: 'This UTR / UPI Transaction ID has already been submitted. Duplicate UTRs are not allowed.',
            code: 'DUPLICATE_UTR',
          });
          return;
        }
        response.status(409).json({ error: 'A duplicate subscription record already exists.', code: 'CONFLICT' });
        return;
      }
      if (isSubscriptionSchemaMissing(error)) {
        console.error('Subscription module: database schema is missing; run npm run db:migrate.', (error as { message?: string }).message);
        response.status(503).json({
          error: 'Subscription & Payments is not available yet: database migration has not been applied on this server.',
          code: 'SCHEMA_NOT_INSTALLED',
        });
        return;
      }
      next(error);
    });
  };
}

const userOf = (request: Request) => (request as AuthenticatedRequest).user!;

function parseBody<T extends z.ZodTypeAny>(schema: T, request: Request): z.infer<T> {
  const parsed = schema.safeParse(request.body ?? {});
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new HttpError(
      400,
      issue?.code === 'unrecognized_keys'
        ? 'The request contains fields that are not allowed.'
        : `${issue?.path.join('.') || 'request'}: ${issue?.message ?? 'invalid'}`,
      'INVALID_REQUEST',
    );
  }
  return parsed.data;
}

function uuidParam(request: Request, name: string): string {
  const value = String(request.params[name] ?? '');
  if (!UUID.test(value)) throw new HttpError(404, 'Record not found.', 'NOT_FOUND');
  return value;
}

async function inTransaction<T>(
  database: SubscriptionPool,
  work: (client: SubscriptionQueryClient) => Promise<T>,
): Promise<T> {
  const client = await database.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

const audit = (client: SubscriptionQueryClient, input: Parameters<typeof recordAuditEvent>[1]) =>
  recordAuditEvent(client as Parameters<typeof recordAuditEvent>[0], input);

const iso = (value: unknown): string | null =>
  value instanceof Date ? value.toISOString() : value === null || value === undefined ? null : String(value);

const isoDateOnly = (value: unknown): string => {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value ?? '').slice(0, 10);
};

function addYearsUtc(base: Date, years: number): Date {
  const d = new Date(base.getTime());
  d.setUTCFullYear(d.getUTCFullYear() + years);
  return d;
}

function addMonthsUtc(base: Date, months: number): Date {
  const d = new Date(base.getTime());
  d.setUTCMonth(d.getUTCMonth() + months);
  return d;
}

function addPackageValidityUtc(base: Date, pkg: { validityYears: number; validityMonths?: number | null }): Date {
  if (pkg.validityMonths && pkg.validityMonths > 0) {
    return addMonthsUtc(base, pkg.validityMonths);
  }
  return addYearsUtc(base, pkg.validityYears);
}

function makePaymentReference(): string {
  const year = new Date().getUTCFullYear();
  return `SUB-PAY-${year}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

function makeInvoiceNumber(): string {
  const year = new Date().getUTCFullYear();
  return `ELT-INV-${year}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

// ---------------------------------------------------------------------------
// Mappers
// ---------------------------------------------------------------------------

function mapPackage(row: Row): SubscriptionPackage {
  return {
    id: String(row.id),
    code: String(row.code),
    name: String(row.name),
    validityYears: Number(row.validity_years),
    validityMonths: row.validity_months ? Number(row.validity_months) : null,
    audience: row.audience ? String(row.audience) : 'institute',
    baseFeePaise: Number(row.base_fee_paise),
    setupFeePaise: Number(row.setup_fee_paise ?? 0),
    badgeText: row.badge_text ? String(row.badge_text) : null,
    benefitHighlight: row.benefit_highlight ? String(row.benefit_highlight) : null,
    futureServiceDiscountPercent: Number(row.future_service_discount_percent ?? 0),
    isHighlighted: Boolean(row.is_highlighted),
    isActive: Boolean(row.is_active),
    displayOrder: Number(row.display_order ?? 0),
  };
}

function mapSettings(row: Row | undefined): SubscriptionSettings {
  return {
    upiId: String(row?.upi_id ?? '8816876007@jio'),
    upiPayeeName: String(row?.upi_payee_name ?? 'ELTNOY'),
    gstRateBps: Number(row?.gst_rate_bps ?? 1800),
    domainRenewalFeePaise: Number(row?.domain_renewal_fee_paise ?? 90000),
    maxReceiptBytes: Math.min(Number(row?.max_receipt_bytes ?? 2_097_152), MAX_RECEIPT_BYTES_CAP),
    paymentInstructions: typeof row?.payment_instructions === 'string' ? row.payment_instructions : '',
    isActive: row?.is_active === undefined || row?.is_active === null ? true : Boolean(row.is_active),
    qrImageUrl: row?.qr_image_url ? String(row.qr_image_url) : null,
    updatedAt: iso(row?.updated_at) ?? undefined,
  };
}

function mapServicePricing(row: Row): ServicePricingItem {
  return {
    id: String(row.id),
    serviceCode: String(row.service_code),
    serviceName: String(row.service_name),
    category: String(row.category) === 'conduct' ? 'conduct' : 'form_filling',
    pricingMode: String(row.pricing_mode) as ServicePricingItem['pricingMode'],
    percentageBps: row.percentage_bps === null || row.percentage_bps === undefined ? null : Number(row.percentage_bps),
    flatAmountPaise: row.flat_amount_paise === null || row.flat_amount_paise === undefined ? null : Number(row.flat_amount_paise),
    gstApplicable: Boolean(row.gst_applicable),
    displayLabel: String(row.display_label),
    displayOrder: Number(row.display_order ?? 0),
    isActive: Boolean(row.is_active),
  };
}

function mapSubscription(row: Row | undefined, now: Date = new Date()): InstituteSubscriptionSummary | null {
  if (!row) return null;
  const status = String(row.status) as SubscriptionStatus;
  const startsAt = iso(row.starts_at);
  const expiresAt = iso(row.expires_at);
  const resolved = resolveEffectiveSubscriptionStatus(status, expiresAt, now);
  return {
    id: String(row.id),
    instituteId: String(row.institute_id),
    packageId: String(row.package_id),
    packageCode: String(row.package_code),
    packageName: String(row.package_name),
    validityYears: Number(row.validity_years),
    status,
    effectiveStatus: resolved.effectiveStatus,
    isActive: resolved.isActive,
    startsAt,
    expiresAt,
    daysRemaining: resolved.daysRemaining,
    latestPaymentId: row.latest_payment_id ? String(row.latest_payment_id) : null,
    verifiedAt: iso(row.verified_at),
    futureServiceDiscountPercent: Number(row.future_service_discount_percent ?? 0),
  };
}

function mapDomainRenewal(row: Row | undefined): DomainRenewalSummary | null {
  if (!row) return null;
  return {
    id: String(row.id),
    instituteId: String(row.institute_id),
    domainLabel: row.domain_label ? String(row.domain_label) : null,
    firstYearFreeUntil: iso(row.first_year_free_until) ?? '',
    nextRenewalDueAt: iso(row.next_renewal_due_at) ?? '',
    annualFeePaise: Number(row.annual_fee_paise ?? 90000),
    status: String(row.status) as DomainRenewalSummary['status'],
    lastRenewedAt: iso(row.last_renewed_at),
    notes: row.notes ? String(row.notes) : null,
  };
}

function mapPayment(row: Row): SubscriptionPaymentRecord {
  return {
    id: String(row.id),
    paymentReference: String(row.payment_reference),
    invoiceNumber: String(row.invoice_number),
    instituteId: String(row.institute_id),
    instituteName: row.institute_name ? String(row.institute_name) : undefined,
    instituteCode: row.institute_code ? String(row.institute_code) : undefined,
    instituteEmail: row.institute_email ? String(row.institute_email) : undefined,
    packageId: String(row.package_id),
    packageCode: String(row.package_code),
    packageName: String(row.package_name),
    validityYears: Number(row.validity_years),
    baseFeePaise: Number(row.base_fee_paise),
    gstRateBps: Number(row.gst_rate_bps),
    gstAmountPaise: Number(row.gst_amount_paise),
    expectedTotalPaise: Number(row.expected_total_paise),
    submittedAmountPaise: Number(row.submitted_amount_paise),
    utrNumber: String(row.utr_number),
    paymentDate: isoDateOnly(row.payment_date),
    payerName: String(row.payer_name),
    upiIdUsed: String(row.upi_id_used),
    paymentType: String(row.payment_type) as SubscriptionPaymentRecord['paymentType'],
    status: String(row.status) as SubscriptionPaymentRecord['status'],
    adminNote: row.admin_note ? String(row.admin_note) : null,
    rejectionReason: row.rejection_reason ? String(row.rejection_reason) : null,
    verifiedBy: row.verified_by ? String(row.verified_by) : null,
    verifiedByName: row.verified_by_name ? String(row.verified_by_name) : null,
    verifiedAt: iso(row.verified_at),
    createdAt: iso(row.created_at) ?? '',
    updatedAt: iso(row.updated_at) ?? '',
    receipt: row.receipt_id
      ? {
          id: String(row.receipt_id),
          originalFilename: String(row.receipt_filename ?? 'receipt'),
          mediaType: String(row.receipt_media_type ?? 'application/octet-stream'),
          sizeBytes: Number(row.receipt_size_bytes ?? 0),
          createdAt: iso(row.receipt_created_at) ?? '',
        }
      : null,
  };
}

// ---------------------------------------------------------------------------
// Exported helper for backend exam-creation enforcement
// ---------------------------------------------------------------------------

export interface ActiveSubscriptionCheck {
  active: boolean;
  status: SubscriptionStatus;
  expiresAt: string | null;
  packageName: string | null;
}

/**
 * Checks whether an institute currently has a verified, non-expired subscription.
 * Used by POST /api/center/exams to enforce backend gating.
 */
export async function checkInstituteActiveSubscription(
  database: SubscriptionQueryClient,
  instituteId: string,
  now: Date = new Date(),
): Promise<ActiveSubscriptionCheck> {
  const { rows } = await database.query(
    `SELECT status, expires_at, package_name
       FROM institute_subscriptions
      WHERE institute_id = $1
      LIMIT 1`,
    [instituteId],
  );
  const row = rows[0];
  if (!row) {
    return { active: false, status: 'not_submitted', expiresAt: null, packageName: null };
  }
  const resolved = resolveEffectiveSubscriptionStatus(
    String(row.status) as SubscriptionStatus,
    row.expires_at ? String(row.expires_at) : null,
    now,
  );
  return {
    active: resolved.isActive,
    status: resolved.effectiveStatus,
    expiresAt: iso(row.expires_at),
    packageName: row.package_name ? String(row.package_name) : null,
  };
}

/**
 * Records an initial pending payment during Institute Registration (POST /api/center/register)
 * inside the caller's existing transaction. Never activates the subscription.
 */
export async function recordRegistrationSubscriptionPayment(
  client: SubscriptionQueryClient,
  params: {
    instituteId: string;
    packageCode: string;
    utrNumber: string;
    amountPaidInr: number;
    paymentDate: string;
    payerName: string;
  },
): Promise<{ paymentReference: string; invoiceNumber: string; status: 'pending_verification' }> {
  if (!isValidUtr(params.utrNumber)) {
    throw new HttpError(400, 'Enter a valid UTR / UPI Transaction ID (at least 6 alphanumeric characters).', 'INVALID_UTR');
  }
  if (!isValidCalendarDate(params.paymentDate)) {
    throw new HttpError(400, 'Enter a valid payment date (YYYY-MM-DD).', 'INVALID_DATE');
  }
  if (params.paymentDate > todayIstDateString()) {
    throw new HttpError(400, 'Payment date cannot be in the future.', 'INVALID_DATE');
  }
  const utrNorm = normalizeUtr(params.utrNumber);
  const submittedPaise = Math.round(params.amountPaidInr * 100);
  if (!Number.isSafeInteger(submittedPaise) || submittedPaise <= 0) {
    throw new HttpError(400, 'Enter a valid amount paid in INR.', 'INVALID_AMOUNT');
  }

  const [pkgRes, settingsRes, dupRes] = await Promise.all([
    client.query('SELECT * FROM subscription_packages WHERE (code = $1 OR id = $1) AND is_active = TRUE LIMIT 1', [params.packageCode]),
    client.query("SELECT * FROM subscription_settings WHERE id = 'default' LIMIT 1"),
    client.query(
      "SELECT id FROM subscription_payments WHERE utr_normalized = $1 AND status IN ('pending_verification', 'verified') LIMIT 1",
      [utrNorm],
    ),
  ]);
  if (!pkgRes.rows[0]) {
    throw new HttpError(400, 'Selected subscription package is not available.', 'INVALID_PACKAGE');
  }
  if (dupRes.rows[0]) {
    throw new HttpError(409, 'This UTR / UPI Transaction ID has already been submitted.', 'DUPLICATE_UTR');
  }
  const pkg = mapPackage(pkgRes.rows[0]);
  const settings = mapSettings(settingsRes.rows[0]);
  const totals = calculateSubscriptionTotals(pkg.baseFeePaise, settings.gstRateBps, pkg.setupFeePaise ?? 0);

  const paymentId = randomUUID();
  const paymentReference = makePaymentReference();
  const invoiceNumber = makeInvoiceNumber();

  await client.query(
    `INSERT INTO subscription_payments (
       id, payment_reference, invoice_number, institute_id, package_id, package_code, package_name,
       validity_years, base_fee_paise, gst_rate_bps, gst_amount_paise, expected_total_paise,
       submitted_amount_paise, utr_number, utr_normalized, payment_date, payer_name, upi_id_used,
       payment_type, status, submitted_by
     ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,'initial','pending_verification',$4)`,
    [
      paymentId,
      paymentReference,
      invoiceNumber,
      params.instituteId,
      pkg.id,
      pkg.code,
      pkg.name,
      pkg.validityYears,
      totals.baseFeePaise + totals.setupFeePaise,
      totals.gstRateBps,
      totals.gstAmountPaise,
      totals.totalPayablePaise,
      submittedPaise,
      params.utrNumber.trim(),
      utrNorm,
      params.paymentDate,
      params.payerName.trim(),
      settings.upiId,
    ],
  );

  await client.query(
    `INSERT INTO institute_subscriptions (
       id, institute_id, package_id, package_code, package_name, validity_years,
       status, latest_payment_id, future_service_discount_percent
     ) VALUES ($1,$2,$3,$4,$5,$6,'pending_verification',$7,$8)
     ON CONFLICT (institute_id) DO UPDATE SET
       package_id = EXCLUDED.package_id,
       package_code = EXCLUDED.package_code,
       package_name = EXCLUDED.package_name,
       validity_years = EXCLUDED.validity_years,
       status = 'pending_verification',
       latest_payment_id = EXCLUDED.latest_payment_id,
       future_service_discount_percent = EXCLUDED.future_service_discount_percent,
       updated_at = NOW()`,
    [
      randomUUID(),
      params.instituteId,
      pkg.id,
      pkg.code,
      pkg.name,
      pkg.validityYears,
      paymentId,
      pkg.futureServiceDiscountPercent,
    ],
  );

  await client.query(
    `INSERT INTO payment_audit_logs (id, payment_id, institute_id, action, actor_id, actor_role, details)
     VALUES ($1,$2,$3,'payment_submitted_at_registration',$3,'center',$4::jsonb)`,
    [
      randomUUID(),
      paymentId,
      params.instituteId,
      JSON.stringify({
        paymentReference,
        packageCode: pkg.code,
        expectedTotalPaise: totals.totalPayablePaise,
        submittedAmountPaise: submittedPaise,
      }),
    ],
  );

  await notify.superAdmins(
    client as Parameters<typeof notify.superAdmins>[0],
    'subscription.payment_submitted',
    `New institute subscription payment (${paymentReference})`,
    `Submitted during registration for ${pkg.name}. Manual UTR verification required.`,
    paymentId,
    'subscription-payments',
  );

  return { paymentReference, invoiceNumber, status: 'pending_verification' };
}

// ---------------------------------------------------------------------------
// Subscription Payment Coupons (Zero-Migration — stored in form_fee_coupons
// with exam_code = 'SUB:ALL' or 'SUB:<PACKAGE_CODE>')
// ---------------------------------------------------------------------------

const SUB_COUPON_PREFIX = 'SUB:';

function parseSubscriptionCouponScope(examCode: unknown): { isSubCoupon: boolean; packageCode: string | null } {
  const raw = typeof examCode === 'string' ? examCode.trim().toUpperCase() : '';
  if (!raw.startsWith(SUB_COUPON_PREFIX)) return { isSubCoupon: false, packageCode: null };
  const rest = raw.slice(SUB_COUPON_PREFIX.length).trim();
  if (!rest || rest === 'ALL') return { isSubCoupon: true, packageCode: null };
  return { isSubCoupon: true, packageCode: rest.toLowerCase() };
}

function checkSubscriptionCouponRow(row: Row | undefined, packageCode?: string | null, now = new Date()): { scopedPackageCode: string | null } {
  if (!row) {
    throw new HttpError(404, 'Invalid coupon code. Please check the code and try again.', 'COUPON_NOT_FOUND');
  }
  const scope = parseSubscriptionCouponScope(row.exam_code);
  if (!scope.isSubCoupon) {
    throw new HttpError(400, 'This coupon is not valid for Institute Subscriptions.', 'COUPON_WRONG_TYPE');
  }
  const status = String(row.status);
  if (status === 'redeemed') {
    throw new HttpError(409, 'This subscription coupon has already been used.', 'COUPON_ALREADY_USED');
  }
  if (status === 'revoked') {
    throw new HttpError(409, 'This subscription coupon has been revoked by Super Admin.', 'COUPON_REVOKED');
  }
  if (status !== 'active') {
    throw new HttpError(409, 'This subscription coupon is no longer active.', 'COUPON_INACTIVE');
  }
  if (row.expires_at && new Date(String(row.expires_at)).getTime() <= now.getTime()) {
    throw new HttpError(409, 'This subscription coupon has expired.', 'COUPON_EXPIRED');
  }
  if (scope.packageCode && packageCode && scope.packageCode.toLowerCase() !== packageCode.toLowerCase()) {
    throw new HttpError(
      400,
      `This coupon is valid only for the ${scope.packageCode.replace(/_/g, ' ')} package.`,
      'COUPON_PACKAGE_MISMATCH',
    );
  }
  return { scopedPackageCode: scope.packageCode };
}

/**
 * Atomically locks, validates, and redeems a Super Admin subscription coupon inside the caller's
 * transaction, setting registration fee = ₹0, GST = ₹0, Total = ₹0 and immediately activating
 * (or extending) the institute's subscription.
 */
export async function activateSubscriptionWithCoupon(
  client: SubscriptionQueryClient,
  params: {
    instituteId: string;
    instituteName: string;
    packageIdOrCode: string;
    couponCode: string;
    actor: AuditActor;
  },
): Promise<{
  couponCode: string;
  packageCode: string;
  packageName: string;
  validityYears: number;
  startsAt: string;
  expiresAt: string;
  subscription: InstituteSubscriptionSummary | null;
}> {
  const normalizedCode = normalizeCouponCode(params.couponCode);
  if (normalizedCode.length < 4 || normalizedCode.length > 40) {
    throw new HttpError(400, 'Enter a valid subscription coupon code.', 'INVALID_COUPON_CODE');
  }

  const [pkgRes, couponRes, settingsRes, existingSubRes] = await Promise.all([
    client.query('SELECT * FROM subscription_packages WHERE (id = $1 OR code = $1) AND is_active = TRUE LIMIT 1', [params.packageIdOrCode]),
    client.query(
      `SELECT id, code, payment_channel, exam_code, status, expires_at, created_by
         FROM form_fee_coupons
        WHERE code = $1
        FOR UPDATE`,
      [normalizedCode],
    ),
    client.query("SELECT domain_renewal_fee_paise FROM subscription_settings WHERE id = 'default' LIMIT 1"),
    client.query('SELECT * FROM institute_subscriptions WHERE institute_id = $1 FOR UPDATE', [params.instituteId]),
  ]);

  if (!pkgRes.rows[0]) {
    throw new HttpError(400, 'Selected subscription package is not active.', 'INVALID_PACKAGE');
  }
  const pkg = mapPackage(pkgRes.rows[0]);
  const callerIsNgo = await isInstituteNgo(client, params.instituteId);
  if (callerIsNgo ? pkg.audience !== 'ngo' : pkg.audience === 'ngo') {
    throw new HttpError(
      400,
      callerIsNgo
        ? 'Please select an NGO subscription package for your organization.'
        : 'NGO-only subscription packages cannot be used for non-NGO institutes.',
      'PACKAGE_AUDIENCE_MISMATCH',
    );
  }
  const couponRow = couponRes.rows[0];
  checkSubscriptionCouponRow(couponRow, pkg.code);

  const redeemed = await client.query(
    `UPDATE form_fee_coupons
        SET status = 'redeemed',
            redeemed_at = NOW(),
            redeemed_by_user_id = $2,
            updated_at = NOW()
      WHERE id = $1 AND status = 'active'
      RETURNING id, code, created_by`,
    [String(couponRow.id), params.instituteId],
  );
  if (!redeemed.rows[0]) {
    throw new HttpError(409, 'This subscription coupon has already been used.', 'COUPON_ALREADY_USED');
  }

  const couponCreatorId = String(redeemed.rows[0].created_by);
  const domainFeePaise = Number(settingsRes.rows[0]?.domain_renewal_fee_paise ?? 90000);
  const existingSub = existingSubRes.rows[0];

  const now = new Date();
  const previousExpires = existingSub?.expires_at ? new Date(String(existingSub.expires_at)) : null;
  const baseStart = previousExpires && previousExpires.getTime() > now.getTime() && String(existingSub.status) === 'active'
    ? previousExpires
    : now;
  const newStartsAt = existingSub?.starts_at && String(existingSub.status) === 'active' && previousExpires && previousExpires.getTime() > now.getTime()
    ? new Date(String(existingSub.starts_at))
    : now;
  const newExpiresAt = addPackageValidityUtc(baseStart, pkg);
  const subscriptionId = existingSub ? String(existingSub.id) : randomUUID();

  await client.query(
    `INSERT INTO institute_subscriptions (
       id, institute_id, package_id, package_code, package_name, validity_years,
       status, starts_at, expires_at, latest_payment_id, verified_by, verified_at,
       future_service_discount_percent
     ) VALUES ($1,$2,$3,$4,$5,$6,'active',$7,$8,NULL,$9,NOW(),$10)
     ON CONFLICT (institute_id) DO UPDATE SET
       package_id = EXCLUDED.package_id,
       package_code = EXCLUDED.package_code,
       package_name = EXCLUDED.package_name,
       validity_years = EXCLUDED.validity_years,
       status = 'active',
       starts_at = EXCLUDED.starts_at,
       expires_at = EXCLUDED.expires_at,
       verified_by = EXCLUDED.verified_by,
       verified_at = NOW(),
       future_service_discount_percent = EXCLUDED.future_service_discount_percent,
       updated_at = NOW()`,
    [
      subscriptionId,
      params.instituteId,
      pkg.id,
      pkg.code,
      pkg.name,
      pkg.validityYears,
      newStartsAt.toISOString(),
      newExpiresAt.toISOString(),
      couponCreatorId,
      pkg.futureServiceDiscountPercent,
    ],
  );

  if (pkg.audience !== 'ngo') {
    const firstYearEnd = addYearsUtc(now, 1);
    await client.query(
      `INSERT INTO domain_renewals (
         id, institute_id, first_year_free_until, next_renewal_due_at, annual_fee_paise, status, updated_by
       ) VALUES ($1,$2,$3,$3,$4,'first_year_included',$5)
       ON CONFLICT (institute_id) DO NOTHING`,
      [randomUUID(), params.instituteId, firstYearEnd.toISOString(), domainFeePaise, couponCreatorId],
    );
  }

  await client.query(
    `INSERT INTO institute_homepage_listings (
       id, institute_id, is_eligible, is_approved, is_visible, approved_by, approved_at, updated_by
     ) VALUES ($1,$2,TRUE,TRUE,TRUE,$3,NOW(),$3)
     ON CONFLICT (institute_id) DO UPDATE SET
       is_eligible = TRUE,
       updated_by = EXCLUDED.updated_by,
       updated_at = NOW()`,
    [randomUUID(), params.instituteId, couponCreatorId],
  );

  await client.query(
    `INSERT INTO payment_audit_logs (id, payment_id, institute_id, action, actor_id, actor_role, details)
     VALUES ($1,NULL,$2,'subscription_activated_via_coupon',$2,'center',$3::jsonb)`,
    [
      randomUUID(),
      params.instituteId,
      JSON.stringify({
        couponCode: normalizedCode,
        packageCode: pkg.code,
        packageName: pkg.name,
        baseFeePaise: 0,
        gstAmountPaise: 0,
        totalPayablePaise: 0,
        validityYears: pkg.validityYears,
        expiresAt: newExpiresAt.toISOString(),
      }),
    ],
  );

  await audit(client, {
    action: 'subscription.payment_verified',
    actor: params.actor,
    organizationId: params.instituteId,
    resourceId: subscriptionId,
    metadata: {
      payment_ref: `COUPON-${normalizedCode}`,
      package_code: pkg.code,
      amount_paise: 0,
      validity_years: pkg.validityYears,
    },
  });

  await notify.superAdmins(
    client as Parameters<typeof notify.superAdmins>[0],
    'subscription.verified',
    `Subscription activated via coupon (${normalizedCode})`,
    `${params.instituteName} activated ${pkg.name} (₹0 · GST ₹0) using coupon ${normalizedCode}.`,
    subscriptionId,
    'subscription-payments',
  );

  await notify.user(
    client as Parameters<typeof notify.user>[0],
    params.instituteId,
    'subscription.verified',
    'Subscription activated via coupon',
    `Your ${pkg.name} subscription is now active (₹0 payable, GST ₹0) via coupon ${normalizedCode}. Valid until ${newExpiresAt.toISOString().slice(0, 10)}.`,
    subscriptionId,
    'institute-subscription',
  );

  const { rows: subRows } = await client.query('SELECT * FROM institute_subscriptions WHERE institute_id = $1', [params.instituteId]);
  return {
    couponCode: normalizedCode,
    packageCode: pkg.code,
    packageName: pkg.name,
    validityYears: pkg.validityYears,
    startsAt: newStartsAt.toISOString(),
    expiresAt: newExpiresAt.toISOString(),
    subscription: mapSubscription(subRows[0]),
  };
}

// ---------------------------------------------------------------------------
// Zod Schemas
// ---------------------------------------------------------------------------

const paymentMetaSchema = z.object({
  packageId: z.string().trim().min(1).max(64),
  utrNumber: z.string().trim().min(6).max(40),
  amountPaidInr: z.coerce.number().positive().max(10_000_000),
  paymentDate: z.string().trim().regex(ISO_DATE, 'Payment date must be YYYY-MM-DD.'),
  payerName: z.string().trim().min(2, 'Enter payer name.').max(120),
  filename: z.string().trim().max(180).optional(),
}).strict();

const verifyBodySchema = z.object({
  adminNote: z.string().trim().max(500).optional().default(''),
  confirmAmountMismatch: z.boolean().optional().default(false),
}).strict();

const rejectBodySchema = z.object({
  reason: z.string().trim().min(5, 'Enter a rejection reason (at least 5 characters).').max(500),
  adminNote: z.string().trim().max(500).optional().default(''),
}).strict();

const qrUrlSchema = z.string().trim().max(500_000).refine(
  (v) => v === '' || v.startsWith('data:image/png;base64,') || v.startsWith('data:image/jpeg;base64,') || v.startsWith('https://'),
  'QR image must be a valid HTTPS URL or PNG/JPEG data URI.',
).nullable().optional();

const updateSettingsSchema = z.object({
  upiId: z.string().trim().regex(UPI_ID_REGEX, 'Enter a valid UPI ID (e.g. 8816876007@jio).'),
  upiPayeeName: z.string().trim().min(2).max(60),
  gstRatePercent: z.coerce.number().min(0).max(50),
  domainRenewalFeeInr: z.coerce.number().min(0).max(100_000),
  paymentInstructions: z.string().trim().max(2000).optional(),
  isActive: z.boolean().optional(),
  qrImageUrl: qrUrlSchema,
}).strict();

const adminPaymentSettingsSchema = z.object({
  upiId: z.string().trim().regex(UPI_ID_REGEX, 'Enter a valid UPI ID (e.g. 8816876007@jio).'),
  upiPayeeName: z.string().trim().min(2).max(60),
  paymentInstructions: z.string().trim().max(2000).optional().default(''),
  isActive: z.boolean().optional().default(true),
  qrImageUrl: qrUrlSchema,
}).strict();

const adminPaymentStatusSchema = z.object({
  isActive: z.boolean(),
}).strict();

const updatePackageSchema = z.object({
  name: z.string().trim().min(2).max(100),
  validityYears: z.coerce.number().int().min(1).max(50),
  baseFeeInr: z.coerce.number().min(0).max(10_000_000),
  badgeText: z.string().trim().max(80).nullable().optional(),
  benefitHighlight: z.string().trim().max(140).nullable().optional(),
  futureServiceDiscountPercent: z.coerce.number().int().min(0).max(100),
  isHighlighted: z.boolean(),
  isActive: z.boolean(),
}).strict();

const updateServicePricingSchema = z.object({
  serviceName: z.string().trim().min(2).max(100),
  pricingMode: z.enum(['percentage_plus_gst', 'flat_inr', 'free']),
  percentagePercent: z.coerce.number().min(0).max(100).nullable().optional(),
  flatAmountInr: z.coerce.number().min(0).max(1_000_000).nullable().optional(),
  gstApplicable: z.boolean(),
  displayLabel: z.string().trim().max(100).optional(),
  isActive: z.boolean(),
}).strict();

const updateHomepageListingSchema = z.object({
  isApproved: z.boolean().optional(),
  isVisible: z.boolean().optional(),
  displayOrder: z.coerce.number().int().min(0).max(9999).optional(),
  taglineOverride: z.string().trim().max(160).nullable().optional(),
}).strict();

const updateDomainRenewalSchema = z.object({
  domainLabel: z.string().trim().max(160).nullable().optional(),
  status: z.enum(['first_year_included', 'renewal_due', 'renewed', 'overdue', 'waived']).optional(),
  nextRenewalDueAt: z.string().trim().regex(ISO_DATE).optional(),
  annualFeeInr: z.coerce.number().min(0).max(100_000).optional(),
  notes: z.string().trim().max(500).nullable().optional(),
}).strict();

const PAYMENT_SELECT_SQL = `
  SELECT
    p.*,
    u.display_name AS institute_name,
    u.login_id AS institute_code,
    u.contact_email AS institute_email,
    v.display_name AS verified_by_name,
    r.id AS receipt_id,
    r.original_filename AS receipt_filename,
    r.media_type AS receipt_media_type,
    r.size_bytes AS receipt_size_bytes,
    r.created_at AS receipt_created_at
  FROM subscription_payments p
  JOIN users u ON u.id = p.institute_id
  LEFT JOIN users v ON v.id = p.verified_by
  LEFT JOIN LATERAL (
    SELECT id, original_filename, media_type, size_bytes, created_at
    FROM payment_receipts
    WHERE payment_id = p.id
    ORDER BY created_at DESC
    LIMIT 1
  ) r ON TRUE
`;

const publicLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 120,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many requests. Try again in a minute.' },
});

const submitLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many payment proof submissions. Try again later.' },
});

type StoredObjectStreamer = (response: Response, storageKey: string, mediaType: string) => Promise<void>;

export function createInstituteSubscriptionRouter(
  database: SubscriptionPool = pool as unknown as SubscriptionPool,
  streamObject: StoredObjectStreamer = streamStoredObject,
): Router {
  const router = express.Router();

  async function loadCatalog(client: SubscriptionQueryClient) {
    const [packagesRes, settingsRes, servicesRes] = await Promise.all([
      client.query('SELECT * FROM subscription_packages ORDER BY display_order ASC, validity_years ASC'),
      client.query("SELECT * FROM subscription_settings WHERE id = 'default' LIMIT 1"),
      client.query('SELECT * FROM service_pricing ORDER BY display_order ASC, service_name ASC'),
    ]);
    return {
      packages: packagesRes.rows.map(mapPackage),
      settings: mapSettings(settingsRes.rows[0]),
      servicePricing: servicesRes.rows.map(mapServicePricing),
    };
  }

  // -------------------------------------------------------------------------
  // PUBLIC / REGISTRATION ROUTES
  // -------------------------------------------------------------------------

  router.get('/public/subscription-packages', publicLimiter, route(async (request, response) => {
    const catalog = await loadCatalog(database);
    const orgType = String(request.query.orgType ?? '').trim().toUpperCase();
    const audienceQuery = String(request.query.audience ?? '').trim().toLowerCase();
    const wantNgo = orgType === 'ET-002' || audienceQuery === 'ngo';
    const filtered = catalog.packages.filter((p) =>
      p.isActive && (wantNgo ? p.audience === 'ngo' : p.audience !== 'ngo'),
    );
    response.set('Cache-Control', 'no-store').json({
      packages: filtered,
      settings: catalog.settings,
      servicePricing: catalog.servicePricing.filter((s) => s.isActive),
      includedFeatures: INCLUDED_INSTITUTE_FEATURES,
    });
  }));

  router.get('/public/homepage-institutes', publicLimiter, route(async (_request, response) => {
    const { rows } = await database.query(
      `SELECT
         u.id AS institute_id,
         COALESCE(
           l.display_order,
           CASE WHEN w.site_template = 'ngo' OR w.organization_type_code = 'ET-002' THEN 10 ELSE 100 END
         ) AS display_order,
         l.tagline_override,
         u.display_name AS institute_name,
         w.slug,
         w.tagline AS website_tagline,
         COALESCE(w.organization_type_code, ident.organization_type_code) AS organization_type_code,
         w.site_template,
         COALESCE(s.package_name, '') AS package_name,
         (
           SELECT m.id
           FROM institute_website_media m
           WHERE m.institute_id = u.id AND m.kind = 'logo' AND m.removed_at IS NULL
           ORDER BY m.created_at DESC
           LIMIT 1
         ) AS logo_media_id
       FROM institute_websites w
       JOIN users u ON u.id = w.institute_id AND u.role = 'center' AND u.account_status = 'approved'
       LEFT JOIN institute_homepage_listings l ON l.institute_id = u.id
       LEFT JOIN institute_subscriptions s
         ON s.institute_id = u.id
        AND s.status = 'active'
        AND (s.expires_at IS NULL OR s.expires_at > NOW())
       LEFT JOIN institute_identifiers ident ON ident.institute_id = u.id
       LEFT JOIN institute_verifications iv ON iv.institution_id = u.id
       WHERE w.status = 'active'
         AND w.slug IS NOT NULL
         AND TRIM(w.slug) <> ''
         AND iv.suspended_at IS NULL
         AND COALESCE(l.is_approved, TRUE) = TRUE
         AND COALESCE(l.is_visible, TRUE) = TRUE
       ORDER BY
         COALESCE(
           l.display_order,
           CASE WHEN w.site_template = 'ngo' OR w.organization_type_code = 'ET-002' THEN 10 ELSE 100 END
         ) ASC,
         u.display_name ASC
       LIMIT 40`,
    );
    const institutes: HomepageVerifiedInstitute[] = rows.map((row) => {
      const slug = String(row.slug);
      const logoId = row.logo_media_id ? String(row.logo_media_id) : null;
      return {
        instituteId: String(row.institute_id),
        name: String(row.institute_name),
        slug,
        tagline: row.tagline_override ? String(row.tagline_override) : row.website_tagline ? String(row.website_tagline) : null,
        logoUrl: logoId ? `/api/public/sites/${encodeURIComponent(slug)}/media/${encodeURIComponent(logoId)}` : null,
        portalPath: `/i/${encodeURIComponent(slug)}`,
        packageName: String(row.package_name ?? ''),
        displayOrder: Number(row.display_order ?? 100),
        organizationTypeCode: row.organization_type_code ? String(row.organization_type_code) : null,
        siteTemplate: row.site_template ? String(row.site_template) : null,
      };
    });
    response.set('Cache-Control', 'no-store').json({ institutes });
  }));

  // -------------------------------------------------------------------------
  // INSTITUTE ROUTES (/api/center/subscription/*)
  // -------------------------------------------------------------------------

  // Validate a Super Admin subscription coupon (available during registration & inside institute dashboard).
  const couponValidateLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 40,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many coupon checks. Please wait a few minutes.' },
  });

  const validateSubCouponSchema = z.object({
    code: z.string().trim().min(4).max(40),
    packageId: z.string().trim().max(64).optional(),
    packageCode: z.string().trim().max(64).optional(),
  }).strict();

  router.post('/public/subscription-coupons/validate', couponValidateLimiter, route(async (request, response) => {
    const data = parseBody(validateSubCouponSchema, request);
    const normalized = normalizeCouponCode(data.code);
    let targetPackageCode: string | null = data.packageCode?.trim() || null;
    if (!targetPackageCode && data.packageId) {
      const { rows: pkgRows } = await database.query(
        'SELECT code FROM subscription_packages WHERE (id = $1 OR code = $1) AND is_active = TRUE LIMIT 1',
        [data.packageId],
      );
      targetPackageCode = pkgRows[0]?.code ? String(pkgRows[0].code) : null;
    }
    const { rows } = await database.query(
      `SELECT id, code, payment_channel, exam_code, status, expires_at, note
         FROM form_fee_coupons WHERE code = $1 LIMIT 1`,
      [normalized],
    );
    const { scopedPackageCode } = checkSubscriptionCouponRow(rows[0], targetPackageCode);
    response.set('Cache-Control', 'no-store').json({
      valid: true,
      coupon: {
        code: String(rows[0].code),
        packageCode: scopedPackageCode,
        paymentChannel: String(rows[0].payment_channel),
        baseFeePaise: 0,
        gstRateBps: 0,
        gstAmountPaise: 0,
        totalPayablePaise: 0,
        feeLabel: '₹0 (GST ₹0 — Waived by Coupon)',
        message: 'Coupon applied! Registration fee and GST are now ₹0. Activate your subscription immediately.',
      },
    });
  }));

  router.get('/center/subscription/overview', ...CENTER, requireCenterPermission('finance:read'), route(async (request, response) => {
    const instituteId = userOf(request).id;
    const [catalog, subRes, domainRes, paymentsRes, websiteRes, identRes, couponRes] = await Promise.all([
      loadCatalog(database),
      database.query('SELECT * FROM institute_subscriptions WHERE institute_id = $1 LIMIT 1', [instituteId]),
      database.query('SELECT * FROM domain_renewals WHERE institute_id = $1 LIMIT 1', [instituteId]),
      database.query(`${PAYMENT_SELECT_SQL} WHERE p.institute_id = $1 ORDER BY p.created_at DESC LIMIT 50`, [instituteId]),
      database.query('SELECT slug, status, site_template, organization_type_code FROM institute_websites WHERE institute_id = $1 LIMIT 1', [instituteId]),
      database.query('SELECT organization_type_code FROM institute_identifiers WHERE institute_id = $1 LIMIT 1', [instituteId]).catch(() => ({ rows: [] as Row[] })),
      database.query(
        `SELECT id, code, payment_channel, exam_code, note, redeemed_at
           FROM form_fee_coupons
          WHERE redeemed_by_user_id = $1 AND exam_code LIKE 'SUB:%'
          ORDER BY redeemed_at DESC
          LIMIT 20`,
        [instituteId],
      ).catch(() => ({ rows: [] as Row[] })),
    ]);
    const policy = getInstitutionDocumentPolicy();
    const subscription = mapSubscription(subRes.rows[0]);
    const orgTypeCode = String(websiteRes.rows[0]?.organization_type_code || identRes.rows[0]?.organization_type_code || 'ET-001');
    const isNgo = orgTypeCode === 'ET-002' || String(websiteRes.rows[0]?.site_template || '') === 'ngo';
    response.set('Cache-Control', 'no-store').json({
      isNgo,
      packages: catalog.packages.filter((p) => p.isActive && (isNgo ? p.audience === 'ngo' : p.audience !== 'ngo')),
      settings: catalog.settings,
      servicePricing: catalog.servicePricing.filter((s) => s.isActive),
      includedFeatures: INCLUDED_INSTITUTE_FEATURES,
      subscription,
      effectiveStatus: subscription?.effectiveStatus ?? 'not_submitted',
      isActive: subscription?.isActive ?? false,
      domainRenewal: mapDomainRenewal(domainRes.rows[0]),
      payments: paymentsRes.rows.map(mapPayment),
      couponActivations: couponRes.rows.map((r) => ({
        id: String(r.id),
        code: String(r.code),
        paymentChannel: String(r.payment_channel),
        packageCode: parseSubscriptionCouponScope(r.exam_code).packageCode,
        note: r.note ? String(r.note) : null,
        redeemedAt: iso(r.redeemed_at),
      })),
      website: websiteRes.rows[0]
        ? { slug: websiteRes.rows[0].slug ? String(websiteRes.rows[0].slug) : null, status: String(websiteRes.rows[0].status) }
        : null,
      uploads: {
        enabled: policy.uploadEnabled,
        maxBytes: Math.min(policy.maxBytes ?? catalog.settings.maxReceiptBytes, catalog.settings.maxReceiptBytes),
        acceptedTypes: ['image/jpeg', 'image/png', 'application/pdf'],
      },
    });
  }));

  const redeemSubCouponSchema = z.object({
    packageId: z.string().trim().min(1).max(64),
    couponCode: z.string().trim().min(4).max(40),
  }).strict();

  router.post('/center/subscription/redeem-coupon', ...CENTER, requireCenterOwnerOnly, submitLimiter, route(async (request, response) => {
    const data = parseBody(redeemSubCouponSchema, request);
    const user = userOf(request);
    const activated = await inTransaction(database, (client) =>
      activateSubscriptionWithCoupon(client, {
        instituteId: user.id,
        instituteName: user.name,
        packageIdOrCode: data.packageId,
        couponCode: data.couponCode,
        actor: auditActor(request),
      }),
    );
    response.status(201).json({
      ...activated,
      message: `Subscription activated immediately via coupon ${activated.couponCode}! Payable amount ₹0 (GST ₹0). Valid until ${activated.expiresAt.slice(0, 10)}.`,
    });
  }));

  router.post('/center/subscription/payments', ...CENTER, requireCenterOwnerOnly, submitLimiter, route(async (request, response) => {
    const user = userOf(request);
    const policy = getInstitutionDocumentPolicy();
    const contentType = String(request.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase();
    const isBinaryUpload = contentType === 'application/octet-stream';

    // Read metadata from query params when uploading receipt binary, or from JSON body when storage is off.
    const rawMeta = isBinaryUpload
      ? {
          packageId: request.query.packageId,
          utrNumber: request.query.utrNumber,
          amountPaidInr: request.query.amountPaidInr,
          paymentDate: request.query.paymentDate,
          payerName: request.query.payerName,
          filename: typeof request.query.filename === 'string' ? request.query.filename : undefined,
        }
      : request.body ?? {};

    const parsed = paymentMetaSchema.safeParse(rawMeta);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new HttpError(400, `${issue?.path.join('.') || 'request'}: ${issue?.message ?? 'invalid'}`, 'INVALID_REQUEST');
    }
    const data = parsed.data;
    if (!isValidUtr(data.utrNumber)) {
      throw new HttpError(400, 'Enter a valid UTR / UPI Transaction ID (6–40 alphanumeric characters).', 'INVALID_UTR');
    }
    if (!isValidCalendarDate(data.paymentDate)) {
      throw new HttpError(400, 'Enter a valid payment date (YYYY-MM-DD).', 'INVALID_DATE');
    }
    if (data.paymentDate > todayIstDateString()) {
      throw new HttpError(400, 'Payment date cannot be in the future.', 'INVALID_DATE');
    }

    if (policy.uploadEnabled && !isBinaryUpload) {
      throw new HttpError(400, 'Please upload your UPI payment receipt / screenshot (JPG, PNG, or PDF).', 'RECEIPT_REQUIRED');
    }

    const catalog = await loadCatalog(database);
    const maxReceiptBytes = Math.min(policy.maxBytes ?? catalog.settings.maxReceiptBytes, catalog.settings.maxReceiptBytes);

    let staged: Awaited<ReturnType<typeof stageUpload>> | undefined;
    let finalPath: string | undefined;
    let committed = false;

    if (isBinaryUpload) {
      if (!policy.uploadEnabled) {
        throw new HttpError(503, 'Receipt file storage is currently disabled on this server.', 'UPLOADS_DISABLED');
      }
      staged = await stageUpload(request, {
        maxBytes: maxReceiptBytes,
        allowedMediaTypes: ['image/jpeg', 'image/png', 'application/pdf'],
      });
    }

    try {
      const utrNormalized = normalizeUtr(data.utrNumber);
      const submittedAmountPaise = Math.round(data.amountPaidInr * 100);
      if (!Number.isSafeInteger(submittedAmountPaise) || submittedAmountPaise <= 0) {
        throw new HttpError(400, 'Enter a valid amount paid in INR (at least ₹0.01).', 'INVALID_AMOUNT');
      }

      const created = await inTransaction(database, async (client) => {
        const [pkgRes, settingsRes, existingSubRes, dupRes] = await Promise.all([
          client.query('SELECT * FROM subscription_packages WHERE (id = $1 OR code = $1) AND is_active = TRUE LIMIT 1', [data.packageId]),
          client.query("SELECT * FROM subscription_settings WHERE id = 'default' LIMIT 1"),
          client.query('SELECT * FROM institute_subscriptions WHERE institute_id = $1 FOR UPDATE', [user.id]),
          client.query(
            "SELECT id FROM subscription_payments WHERE utr_normalized = $1 AND status IN ('pending_verification', 'verified') LIMIT 1",
            [utrNormalized],
          ),
        ]);

        if (!pkgRes.rows[0]) {
          throw new HttpError(400, 'Selected subscription package is not active.', 'INVALID_PACKAGE');
        }
        if (dupRes.rows[0]) {
          throw new HttpError(
            409,
            'This UTR / UPI Transaction ID has already been submitted. Duplicate UTRs are not allowed.',
            'DUPLICATE_UTR',
          );
        }

        const pkg = mapPackage(pkgRes.rows[0]);
        const callerIsNgo = await isInstituteNgo(client, user.id);
        if (callerIsNgo ? pkg.audience !== 'ngo' : pkg.audience === 'ngo') {
          throw new HttpError(
            400,
            callerIsNgo
              ? 'Please select an NGO subscription package for your organization.'
              : 'NGO-only subscription packages cannot be used for non-NGO institutes.',
            'PACKAGE_AUDIENCE_MISMATCH',
          );
        }
        const settings = mapSettings(settingsRes.rows[0]);

        const existingSub = existingSubRes.rows[0];
        const existingEffective = existingSub
          ? resolveEffectiveSubscriptionStatus(String(existingSub.status) as SubscriptionStatus, iso(existingSub.expires_at))
          : null;

        const paymentType: 'initial' | 'renewal' | 'resubmission' = !existingSub
          ? 'initial'
          : existingEffective?.isActive || existingEffective?.effectiveStatus === 'expired'
            ? 'renewal'
            : 'resubmission';

        const applicableSetupPaise = paymentType === 'renewal' ? 0 : (pkg.setupFeePaise ?? 0);
        const totals = calculateSubscriptionTotals(pkg.baseFeePaise, settings.gstRateBps, applicableSetupPaise);

        const paymentId = randomUUID();
        const paymentReference = makePaymentReference();
        const invoiceNumber = makeInvoiceNumber();

        await client.query(
          `INSERT INTO subscription_payments (
             id, payment_reference, invoice_number, institute_id, package_id, package_code, package_name,
             validity_years, base_fee_paise, gst_rate_bps, gst_amount_paise, expected_total_paise,
             submitted_amount_paise, utr_number, utr_normalized, payment_date, payer_name, upi_id_used,
             payment_type, status, submitted_by
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,'pending_verification',$4)`,
          [
            paymentId,
            paymentReference,
            invoiceNumber,
            user.id,
            pkg.id,
            pkg.code,
            pkg.name,
            pkg.validityYears,
            totals.baseFeePaise + totals.setupFeePaise,
            totals.gstRateBps,
            totals.gstAmountPaise,
            totals.totalPayablePaise,
            submittedAmountPaise,
            data.utrNumber.trim(),
            utrNormalized,
            data.paymentDate,
            data.payerName.trim(),
            settings.upiId,
            paymentType,
          ],
        );

        if (staged) {
          const storageKey = randomUUID();
          finalPath = await finalizeStagedFile(staged.quarantinePath, storageKey);
          const safeFilename = (data.filename || 'payment-receipt').replace(/[^A-Za-z0-9._ -]/g, '_').slice(0, 140);
          await client.query(
            `INSERT INTO payment_receipts (
               id, payment_id, institute_id, storage_key, original_filename, media_type, size_bytes, sha256, uploaded_by
             ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$3)`,
            [
              randomUUID(),
              paymentId,
              user.id,
              storageKey,
              safeFilename,
              staged.detectedMediaType,
              staged.fileSizeBytes,
              staged.contentSha256,
            ],
          );
        }

        // Preserve an already-active subscription during renewal; otherwise move to pending_verification.
        if (existingSub && existingEffective?.isActive) {
          await client.query(
            `UPDATE institute_subscriptions
               SET latest_payment_id = $2, updated_at = NOW()
             WHERE institute_id = $1`,
            [user.id, paymentId],
          );
        } else {
          await client.query(
            `INSERT INTO institute_subscriptions (
               id, institute_id, package_id, package_code, package_name, validity_years,
               status, latest_payment_id, future_service_discount_percent
             ) VALUES ($1,$2,$3,$4,$5,$6,'pending_verification',$7,$8)
             ON CONFLICT (institute_id) DO UPDATE SET
               package_id = EXCLUDED.package_id,
               package_code = EXCLUDED.package_code,
               package_name = EXCLUDED.package_name,
               validity_years = EXCLUDED.validity_years,
               status = 'pending_verification',
               latest_payment_id = EXCLUDED.latest_payment_id,
               future_service_discount_percent = EXCLUDED.future_service_discount_percent,
               updated_at = NOW()`,
            [
              randomUUID(),
              user.id,
              pkg.id,
              pkg.code,
              pkg.name,
              pkg.validityYears,
              paymentId,
              pkg.futureServiceDiscountPercent,
            ],
          );
        }

        await client.query(
          `INSERT INTO payment_audit_logs (id, payment_id, institute_id, action, actor_id, actor_role, details)
           VALUES ($1,$2,$3,'payment_submitted',$3,'center',$4::jsonb)`,
          [
            randomUUID(),
            paymentId,
            user.id,
            JSON.stringify({
              paymentReference,
              packageCode: pkg.code,
              paymentType,
              expectedTotalPaise: totals.totalPayablePaise,
              submittedAmountPaise,
              hasReceipt: Boolean(staged),
            }),
          ],
        );

        await audit(client, {
          action: 'subscription.payment_submitted',
          actor: auditActor(request),
          organizationId: user.id,
          resourceId: paymentId,
          metadata: {
            payment_ref: paymentReference,
            package_code: pkg.code,
            amount_paise: submittedAmountPaise,
            payment_type: paymentType,
          },
        });

        await notify.superAdmins(
          client as Parameters<typeof notify.superAdmins>[0],
          'subscription.payment_submitted',
          `Subscription payment submitted (${paymentReference})`,
          `${user.name} submitted UPI proof for ${pkg.name}. Verify UTR and receipt to activate.`,
          paymentId,
          'subscription-payments',
        );

        const { rows: fullRows } = await client.query(`${PAYMENT_SELECT_SQL} WHERE p.id = $1`, [paymentId]);
        return mapPayment(fullRows[0]);
      });

      committed = true;
      response.status(201).json({
        payment: created,
        message: 'Payment proof submitted. Your subscription will activate once ELTNOY Super Admin verifies the payment.',
      });
    } finally {
      await cleanupUpload(staged, committed ? undefined : finalPath);
    }
  }));

  router.get('/center/subscription/payments/:paymentId/receipt', ...CENTER, requireCenterPermission('finance:read'), route(async (request, response) => {
    const paymentId = uuidParam(request, 'paymentId');
    const instituteId = userOf(request).id;
    const { rows } = await database.query(
      `SELECT storage_key, media_type
         FROM payment_receipts
        WHERE payment_id = $1 AND institute_id = $2
        ORDER BY created_at DESC
        LIMIT 1`,
      [paymentId, instituteId],
    );
    if (!rows[0]) throw new HttpError(404, 'Payment receipt not found.', 'NOT_FOUND');
    await streamObject(response, String(rows[0].storage_key), String(rows[0].media_type));
  }));

  router.get('/center/subscription/payments/:paymentId/invoice', ...CENTER, requireCenterPermission('finance:read'), route(async (request, response) => {
    const paymentId = uuidParam(request, 'paymentId');
    const instituteId = userOf(request).id;
    const { rows } = await database.query(
      `${PAYMENT_SELECT_SQL} WHERE p.id = $1 AND p.institute_id = $2 LIMIT 1`,
      [paymentId, instituteId],
    );
    if (!rows[0]) throw new HttpError(404, 'Invoice not found.', 'NOT_FOUND');
    const payment = mapPayment(rows[0]);
    const [instRes, settingsRes] = await Promise.all([
      database.query(
        'SELECT display_name, login_id, contact_email, registration_number, registered_address FROM users WHERE id = $1',
        [instituteId],
      ),
      database.query("SELECT * FROM subscription_settings WHERE id = 'default' LIMIT 1"),
    ]);
    response.set('Cache-Control', 'no-store').json({
      invoice: {
        invoiceNumber: payment.invoiceNumber,
        paymentReference: payment.paymentReference,
        issuedAt: payment.verifiedAt ?? payment.createdAt,
        status: payment.status,
        seller: {
          name: 'ELTNOY Examination Portal',
          upiId: payment.upiIdUsed || mapSettings(settingsRes.rows[0]).upiId,
        },
        buyer: {
          name: String(instRes.rows[0]?.display_name ?? payment.instituteName ?? ''),
          centerCode: String(instRes.rows[0]?.login_id ?? payment.instituteCode ?? ''),
          email: String(instRes.rows[0]?.contact_email ?? ''),
          registrationNumber: String(instRes.rows[0]?.registration_number ?? ''),
          address: String(instRes.rows[0]?.registered_address ?? ''),
        },
        lineItem: {
          description: `${payment.packageName} (${payment.validityYears} Years Institute Registration)`,
          baseFeePaise: payment.baseFeePaise,
          gstRateBps: payment.gstRateBps,
          gstAmountPaise: payment.gstAmountPaise,
          expectedTotalPaise: payment.expectedTotalPaise,
          submittedAmountPaise: payment.submittedAmountPaise,
        },
        paymentDetails: {
          method: 'UPI',
          utrNumber: payment.utrNumber,
          paymentDate: payment.paymentDate,
          payerName: payment.payerName,
          verifiedAt: payment.verifiedAt,
        },
      },
    });
  }));

  // -------------------------------------------------------------------------
  // SUPER ADMIN ROUTES (/api/admin/subscriptions/*)
  // -------------------------------------------------------------------------

  router.get('/admin/subscriptions/overview', ...SUPER_ADMIN, route(async (_request, response) => {
    const [catalog, kpiRes, activeSubsRes] = await Promise.all([
      loadCatalog(database),
      database.query(
        `SELECT
           count(*)::int AS total_payments,
           count(*) FILTER (WHERE status = 'pending_verification')::int AS pending_verification,
           count(*) FILTER (WHERE status = 'verified')::int AS verified_payments,
           count(*) FILTER (WHERE status = 'rejected')::int AS rejected_payments,
           count(*) FILTER (WHERE status = 'resubmission_required')::int AS resubmission_required,
           COALESCE(SUM(submitted_amount_paise) FILTER (WHERE status = 'verified'), 0)::bigint AS total_collection_paise,
           COALESCE(SUM(submitted_amount_paise) FILTER (WHERE status = 'pending_verification'), 0)::bigint AS pending_collection_paise
         FROM subscription_payments`,
      ),
      database.query(
        `SELECT
           count(*) FILTER (WHERE status = 'active' AND (expires_at IS NULL OR expires_at > NOW()))::int AS active_subscriptions,
           count(*) FILTER (WHERE status = 'active' AND expires_at IS NOT NULL AND expires_at <= NOW())::int AS expired_subscriptions
         FROM institute_subscriptions`,
      ),
    ]);
    const k = kpiRes.rows[0] ?? {};
    const a = activeSubsRes.rows[0] ?? {};
    response.set('Cache-Control', 'no-store').json({
      kpis: {
        totalPayments: Number(k.total_payments ?? 0),
        pendingVerification: Number(k.pending_verification ?? 0),
        verifiedPayments: Number(k.verified_payments ?? 0),
        rejectedPayments: Number(k.rejected_payments ?? 0),
        resubmissionRequired: Number(k.resubmission_required ?? 0),
        totalCollectionPaise: Number(k.total_collection_paise ?? 0),
        pendingCollectionPaise: Number(k.pending_collection_paise ?? 0),
        activeSubscriptions: Number(a.active_subscriptions ?? 0),
        expiredSubscriptions: Number(a.expired_subscriptions ?? 0),
      },
      packages: catalog.packages,
      settings: catalog.settings,
      servicePricing: catalog.servicePricing,
    });
  }));

  router.get('/admin/subscriptions/payments', ...SUPER_ADMIN, route(async (request, response) => {
    const status = typeof request.query.status === 'string' && request.query.status !== 'all'
      ? request.query.status.trim()
      : null;
    const packageCode = typeof request.query.packageCode === 'string' && request.query.packageCode !== 'all'
      ? request.query.packageCode.trim()
      : null;
    const search = typeof request.query.search === 'string' && request.query.search.trim()
      ? `%${request.query.search.trim().replace(/[\\%_]/g, (m) => `\\${m}`)}%`
      : null;

    const { rows } = await database.query(
      `${PAYMENT_SELECT_SQL}
       WHERE ($1::text IS NULL OR p.status = $1)
         AND ($2::text IS NULL OR p.package_code = $2)
         AND (
           $3::text IS NULL
           OR u.display_name ILIKE $3
           OR u.login_id ILIKE $3
           OR p.utr_number ILIKE $3
           OR p.payment_reference ILIKE $3
           OR p.payer_name ILIKE $3
         )
       ORDER BY
         CASE WHEN p.status = 'pending_verification' THEN 0 ELSE 1 END,
         p.created_at DESC
       LIMIT 200`,
      [status, packageCode, search],
    );
    response.set('Cache-Control', 'no-store').json({
      payments: rows.map(mapPayment),
    });
  }));

  router.get('/admin/subscriptions/payments/:paymentId', ...SUPER_ADMIN, route(async (request, response) => {
    const paymentId = uuidParam(request, 'paymentId');
    const [payRes, verRes] = await Promise.all([
      database.query(`${PAYMENT_SELECT_SQL} WHERE p.id = $1 LIMIT 1`, [paymentId]),
      database.query(
        `SELECT pv.*, u.display_name AS decided_by_name
           FROM payment_verifications pv
           LEFT JOIN users u ON u.id = pv.decided_by
          WHERE pv.payment_id = $1
          ORDER BY pv.created_at DESC`,
        [paymentId],
      ),
    ]);
    if (!payRes.rows[0]) throw new HttpError(404, 'Payment record not found.', 'NOT_FOUND');
    response.set('Cache-Control', 'no-store').json({
      payment: mapPayment(payRes.rows[0]),
      verifications: verRes.rows.map((row) => ({
        id: String(row.id),
        decision: String(row.decision),
        reason: row.reason ? String(row.reason) : null,
        adminNote: row.admin_note ? String(row.admin_note) : null,
        utrChecked: String(row.utr_checked),
        amountVerifiedPaise: Number(row.amount_verified_paise),
        decidedBy: String(row.decided_by),
        decidedByName: row.decided_by_name ? String(row.decided_by_name) : null,
        createdAt: iso(row.created_at),
      })),
    });
  }));

  router.get('/admin/subscriptions/payments/:paymentId/receipt', ...SUPER_ADMIN, route(async (request, response) => {
    const paymentId = uuidParam(request, 'paymentId');
    const { rows } = await database.query(
      `SELECT storage_key, media_type
         FROM payment_receipts
        WHERE payment_id = $1
        ORDER BY created_at DESC
        LIMIT 1`,
      [paymentId],
    );
    if (!rows[0]) throw new HttpError(404, 'No receipt file uploaded for this payment.', 'NOT_FOUND');
    await streamObject(response, String(rows[0].storage_key), String(rows[0].media_type));
  }));

  // Atomic manual verification -> activates subscription + records ledger + domain renewal + homepage eligibility
  router.post('/admin/subscriptions/payments/:paymentId/verify', ...SUPER_ADMIN, route(async (request, response) => {
    const paymentId = uuidParam(request, 'paymentId');
    const data = parseBody(verifyBodySchema, request);
    const admin = userOf(request);

    const result = await inTransaction(database, async (client) => {
      const { rows: payRows } = await client.query(
        'SELECT * FROM subscription_payments WHERE id = $1 FOR UPDATE',
        [paymentId],
      );
      const payment = payRows[0];
      if (!payment) throw new HttpError(404, 'Payment record not found.', 'NOT_FOUND');
      if (String(payment.status) !== 'pending_verification') {
        throw new HttpError(409, `Payment is already ${String(payment.status).replace(/_/g, ' ')}.`, 'INVALID_TRANSITION');
      }

      // Check duplicate verified UTR safety guard
      const { rows: dupUtr } = await client.query(
        "SELECT id FROM subscription_payments WHERE utr_normalized = $1 AND status = 'verified' AND id <> $2 LIMIT 1",
        [payment.utr_normalized, paymentId],
      );
      if (dupUtr[0]) {
        throw new HttpError(409, 'This UTR has already been verified on another payment.', 'DUPLICATE_UTR');
      }

      const expectedTotalPaise = Number(payment.expected_total_paise);
      const submittedAmountPaise = Number(payment.submitted_amount_paise);
      if (submittedAmountPaise !== expectedTotalPaise && !data.confirmAmountMismatch) {
        throw new HttpError(
          409,
          `Submitted amount (${submittedAmountPaise / 100}) differs from expected package + GST total (${expectedTotalPaise / 100}). Pass confirmAmountMismatch=true only if intentionally approving a variance.`,
          'AMOUNT_MISMATCH',
        );
      }

      const instituteId = String(payment.institute_id);
      const validityYears = Number(payment.validity_years);
      const [pkgRes, settingsRes, existingSubRes] = await Promise.all([
        client.query('SELECT future_service_discount_percent, validity_months, audience FROM subscription_packages WHERE id = $1 LIMIT 1', [payment.package_id]),
        client.query("SELECT domain_renewal_fee_paise FROM subscription_settings WHERE id = 'default' LIMIT 1"),
        client.query('SELECT * FROM institute_subscriptions WHERE institute_id = $1 FOR UPDATE', [instituteId]),
      ]);
      const discountPct = Number(pkgRes.rows[0]?.future_service_discount_percent ?? 0);
      const validityMonths = pkgRes.rows[0]?.validity_months ? Number(pkgRes.rows[0].validity_months) : null;
      const domainFeePaise = Number(settingsRes.rows[0]?.domain_renewal_fee_paise ?? 90000);
      const existingSub = existingSubRes.rows[0];

      const now = new Date();
      const previousExpires = existingSub?.expires_at ? new Date(String(existingSub.expires_at)) : null;
      const baseStart = previousExpires && previousExpires.getTime() > now.getTime() && String(existingSub.status) === 'active'
        ? previousExpires
        : now;
      const newStartsAt = existingSub?.starts_at && String(existingSub.status) === 'active' && previousExpires && previousExpires.getTime() > now.getTime()
        ? new Date(String(existingSub.starts_at))
        : now;
      const newExpiresAt = addPackageValidityUtc(baseStart, { validityYears, validityMonths });

      await client.query(
        `UPDATE subscription_payments
            SET status = 'verified',
                admin_note = $2,
                rejection_reason = NULL,
                verified_by = $3,
                verified_at = NOW(),
                updated_at = NOW()
          WHERE id = $1`,
        [paymentId, data.adminNote || null, admin.id],
      );

      const subscriptionId = existingSub ? String(existingSub.id) : randomUUID();
      await client.query(
        `INSERT INTO institute_subscriptions (
           id, institute_id, package_id, package_code, package_name, validity_years,
           status, starts_at, expires_at, latest_payment_id, verified_by, verified_at,
           future_service_discount_percent
         ) VALUES ($1,$2,$3,$4,$5,$6,'active',$7,$8,$9,$10,NOW(),$11)
         ON CONFLICT (institute_id) DO UPDATE SET
           package_id = EXCLUDED.package_id,
           package_code = EXCLUDED.package_code,
           package_name = EXCLUDED.package_name,
           validity_years = EXCLUDED.validity_years,
           status = 'active',
           starts_at = EXCLUDED.starts_at,
           expires_at = EXCLUDED.expires_at,
           latest_payment_id = EXCLUDED.latest_payment_id,
           verified_by = EXCLUDED.verified_by,
           verified_at = NOW(),
           future_service_discount_percent = EXCLUDED.future_service_discount_percent,
           updated_at = NOW()`,
        [
          subscriptionId,
          instituteId,
          payment.package_id,
          payment.package_code,
          payment.package_name,
          validityYears,
          newStartsAt.toISOString(),
          newExpiresAt.toISOString(),
          paymentId,
          admin.id,
          discountPct,
        ],
      );

      await client.query(
        `INSERT INTO payment_verifications (
           id, payment_id, institute_id, decision, reason, admin_note, utr_checked, amount_verified_paise, decided_by
         ) VALUES ($1,$2,$3,'verified',NULL,$4,$5,$6,$7)`,
        [randomUUID(), paymentId, instituteId, data.adminNote || null, payment.utr_number, submittedAmountPaise, admin.id],
      );

      await client.query(
        `INSERT INTO payment_transactions (
           id, payment_id, institute_id, transaction_ref, utr_number,
           base_fee_paise, gst_amount_paise, total_paise, currency, payment_method, recorded_by
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'INR','UPI',$9)`,
        [
          randomUUID(),
          paymentId,
          instituteId,
          `TXN-${String(payment.payment_reference)}`,
          payment.utr_number,
          payment.base_fee_paise,
          payment.gst_amount_paise,
          submittedAmountPaise,
          admin.id,
        ],
      );

      await client.query(
        `INSERT INTO subscription_renewals (
           id, subscription_id, institute_id, payment_id, package_id,
           previous_expires_at, new_starts_at, new_expires_at, approved_by
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          randomUUID(),
          subscriptionId,
          instituteId,
          paymentId,
          payment.package_id,
          previousExpires ? previousExpires.toISOString() : null,
          newStartsAt.toISOString(),
          newExpiresAt.toISOString(),
          admin.id,
        ],
      );

      // Initialize independent domain renewal tracking for institutes (NGOs purchase their own domain).
      if (String(pkgRes.rows[0]?.audience ?? 'institute') !== 'ngo') {
        const firstYearEnd = addYearsUtc(now, 1);
        await client.query(
          `INSERT INTO domain_renewals (
             id, institute_id, first_year_free_until, next_renewal_due_at, annual_fee_paise, status, updated_by
           ) VALUES ($1,$2,$3,$3,$4,'first_year_included',$5)
           ON CONFLICT (institute_id) DO NOTHING`,
          [randomUUID(), instituteId, firstYearEnd.toISOString(), domainFeePaise, admin.id],
        );
      }

      // Mark institute eligible for public homepage showcase (Super Admin can still toggle visibility).
      await client.query(
        `INSERT INTO institute_homepage_listings (
           id, institute_id, is_eligible, is_approved, is_visible, approved_by, approved_at, updated_by
         ) VALUES ($1,$2,TRUE,TRUE,TRUE,$3,NOW(),$3)
         ON CONFLICT (institute_id) DO UPDATE SET
           is_eligible = TRUE,
           updated_by = EXCLUDED.updated_by,
           updated_at = NOW()`,
        [randomUUID(), instituteId, admin.id],
      );

      await client.query(
        `INSERT INTO payment_audit_logs (id, payment_id, institute_id, action, actor_id, actor_role, details)
         VALUES ($1,$2,$3,'payment_verified',$4,'super_admin',$5::jsonb)`,
        [
          randomUUID(),
          paymentId,
          instituteId,
          admin.id,
          JSON.stringify({
            paymentReference: payment.payment_reference,
            packageCode: payment.package_code,
            validityYears,
            expiresAt: newExpiresAt.toISOString(),
          }),
        ],
      );

      await audit(client, {
        action: 'subscription.payment_verified',
        actor: auditActor(request),
        organizationId: instituteId,
        resourceId: paymentId,
        metadata: {
          payment_ref: String(payment.payment_reference),
          package_code: String(payment.package_code),
          amount_paise: submittedAmountPaise,
          validity_years: validityYears,
        },
      });

      await notify.user(
        client as Parameters<typeof notify.user>[0],
        instituteId,
        'subscription.verified',
        'Subscription activated',
        `Your ${String(payment.package_name)} payment (${String(payment.payment_reference)}) has been verified. Valid until ${newExpiresAt.toISOString().slice(0, 10)}.`,
        paymentId,
        'institute-subscription',
      );

      const { rows: fullRows } = await client.query(`${PAYMENT_SELECT_SQL} WHERE p.id = $1`, [paymentId]);
      const { rows: subRows } = await client.query('SELECT * FROM institute_subscriptions WHERE institute_id = $1', [instituteId]);
      return { payment: mapPayment(fullRows[0]), subscription: mapSubscription(subRows[0]) };
    });

    response.json(result);
  }));

  const decideNegative = (targetStatus: 'rejected' | 'resubmission_required') =>
    route(async (request, response) => {
      const paymentId = uuidParam(request, 'paymentId');
      const data = parseBody(rejectBodySchema, request);
      const admin = userOf(request);

      const updated = await inTransaction(database, async (client) => {
        const { rows: payRows } = await client.query(
          'SELECT * FROM subscription_payments WHERE id = $1 FOR UPDATE',
          [paymentId],
        );
        const payment = payRows[0];
        if (!payment) throw new HttpError(404, 'Payment record not found.', 'NOT_FOUND');
        if (String(payment.status) !== 'pending_verification') {
          throw new HttpError(409, `Payment is already ${String(payment.status).replace(/_/g, ' ')}.`, 'INVALID_TRANSITION');
        }

        const instituteId = String(payment.institute_id);

        await client.query(
          `UPDATE subscription_payments
              SET status = $2,
                  rejection_reason = $3,
                  admin_note = $4,
                  verified_by = $5,
                  verified_at = NOW(),
                  updated_at = NOW()
            WHERE id = $1`,
          [paymentId, targetStatus, data.reason, data.adminNote || null, admin.id],
        );

        // Only update institute_subscriptions status if it is NOT already active (e.g. a renewal attempt failed).
        const { rows: subRows } = await client.query(
          'SELECT status, expires_at FROM institute_subscriptions WHERE institute_id = $1 FOR UPDATE',
          [instituteId],
        );
        const sub = subRows[0];
        const subEffective = sub
          ? resolveEffectiveSubscriptionStatus(String(sub.status) as SubscriptionStatus, iso(sub.expires_at))
          : null;
        if (sub && !subEffective?.isActive) {
          await client.query(
            `UPDATE institute_subscriptions
                SET status = $2, updated_at = NOW()
              WHERE institute_id = $1`,
            [instituteId, targetStatus],
          );
        }

        await client.query(
          `INSERT INTO payment_verifications (
             id, payment_id, institute_id, decision, reason, admin_note, utr_checked, amount_verified_paise, decided_by
           ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
          [
            randomUUID(),
            paymentId,
            instituteId,
            targetStatus,
            data.reason,
            data.adminNote || null,
            payment.utr_number,
            payment.submitted_amount_paise,
            admin.id,
          ],
        );

        await client.query(
          `INSERT INTO payment_audit_logs (id, payment_id, institute_id, action, actor_id, actor_role, details)
           VALUES ($1,$2,$3,$4,$5,'super_admin',$6::jsonb)`,
          [
            randomUUID(),
            paymentId,
            instituteId,
            targetStatus === 'rejected' ? 'payment_rejected' : 'resubmission_requested',
            admin.id,
            JSON.stringify({ paymentReference: payment.payment_reference, reason: data.reason }),
          ],
        );

        await audit(client, {
          action: targetStatus === 'rejected' ? 'subscription.payment_rejected' : 'subscription.resubmission_requested',
          actor: auditActor(request),
          organizationId: instituteId,
          resourceId: paymentId,
          metadata: {
            payment_ref: String(payment.payment_reference),
            reason_text: data.reason,
          },
        });

        await notify.user(
          client as Parameters<typeof notify.user>[0],
          instituteId,
          targetStatus === 'rejected' ? 'subscription.rejected' : 'subscription.resubmission_required',
          targetStatus === 'rejected' ? 'Subscription payment rejected' : 'Payment proof resubmission requested',
          `${String(payment.payment_reference)}: ${data.reason}`.slice(0, 500),
          paymentId,
          'institute-subscription',
        );

        const { rows: fullRows } = await client.query(`${PAYMENT_SELECT_SQL} WHERE p.id = $1`, [paymentId]);
        return mapPayment(fullRows[0]);
      });

      response.json({ payment: updated });
    });

  router.post('/admin/subscriptions/payments/:paymentId/reject', ...SUPER_ADMIN, decideNegative('rejected'));
  router.post('/admin/subscriptions/payments/:paymentId/request-resubmission', ...SUPER_ADMIN, decideNegative('resubmission_required'));

  // -------------------------------------------------------------------------
  // Verification-Dependent Institute Payment Config (/api/center/payment-config)
  // -------------------------------------------------------------------------
  router.get('/center/payment-config', ...CENTER, requireCenterPermission('finance:read'), route(async (request, response) => {
    const instituteId = userOf(request).id;
    const [instRes, settingsRes] = await Promise.all([
      database.query(
        `SELECT u.account_status,
                u.name AS institute_name,
                w.slug AS site_slug,
                iv.institutional_status,
                iv.suspended_at,
                rr.review_status,
                rr.admin_remarks,
                rr.requested_changes,
                rr.reviewed_at,
                s.status AS subscription_status,
                s.expires_at AS subscription_expires_at
           FROM users u
           LEFT JOIN institute_websites w ON w.institute_id = u.id
           LEFT JOIN institute_verifications iv ON iv.institution_id = u.id
           LEFT JOIN institute_registration_reviews rr ON rr.institution_id = u.id
           LEFT JOIN institute_subscriptions s ON s.institute_id = u.id
          WHERE u.id = $1 AND u.role = 'center'
          LIMIT 1`,
        [instituteId],
      ),
      database.query("SELECT * FROM subscription_settings WHERE id = 'default' LIMIT 1"),
    ]);
    const row = instRes.rows[0];
    if (!row) throw new HttpError(404, 'Institute not found.', 'NOT_FOUND');

    const accountStatus = String(row.account_status ?? 'pending');
    const institutionalStatus = row.institutional_status ? String(row.institutional_status) : (accountStatus === 'approved' ? 'verified' : accountStatus === 'rejected' ? 'rejected' : 'pending');
    const reviewStatus = row.review_status ? String(row.review_status) : (accountStatus === 'approved' ? 'approved' : accountStatus === 'rejected' ? 'rejected' : 'pending_verification');
    const suspended = Boolean(row.suspended_at);
    const adminRemarks = row.admin_remarks ? String(row.admin_remarks) : null;

    const isRejected = accountStatus === 'rejected' || institutionalStatus === 'rejected' || reviewStatus === 'rejected';
    const isApproved = !suspended && !isRejected && accountStatus === 'approved' && (institutionalStatus === 'verified' || reviewStatus === 'approved');

    if (isRejected) {
      response.set('Cache-Control', 'no-store').json({
        verificationStatus: 'rejected',
        paymentConfigAvailable: false,
        paymentConfig: null,
        rejectionReason: adminRemarks || 'Your institute verification was rejected by Super Admin. Please correct your documents and resubmit.',
        canResubmit: true,
        message: 'Payment configuration is hidden because institute verification was rejected. Please correct your documents and resubmit for verification.',
      });
      return;
    }

    if (!isApproved) {
      response.set('Cache-Control', 'no-store').json({
        verificationStatus: reviewStatus === 'changes_requested' ? 'changes_requested' : 'pending',
        paymentConfigAvailable: false,
        paymentConfig: null,
        rejectionReason: reviewStatus === 'changes_requested' ? adminRemarks : null,
        canResubmit: reviewStatus === 'changes_requested',
        message: 'Payment configuration will be available after Super Admin verification.',
      });
      return;
    }

    const razorpayKeyId = (process.env.RAZORPAY_KEY_ID || '').trim();
    const razorpayKeySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
    const siteSlug = String(row.site_slug ?? '').trim().toLowerCase();
    const rawAllowedSlugs = (process.env.RAZORPAY_ALLOWED_SLUGS || 'growindiango,growindia').trim();
    const allowedSlugs = rawAllowedSlugs
      .split(',')
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean);
    const isRazorpayEnabled = Boolean(razorpayKeyId && razorpayKeySecret) && allowedSlugs.includes(siteSlug);

    if (isRazorpayEnabled) {
      const merchantName = String(row.institute_name || '').trim() || 'Growindia Education and Social Welfare Foundation';
      const mode: 'live' | 'test' = razorpayKeyId.startsWith('rzp_live_') ? 'live' : 'test';
      response.set('Cache-Control', 'no-store').json({
        verificationStatus: 'approved',
        paymentConfigAvailable: true,
        paymentConfig: {
          paymentProvider: 'razorpay',
          razorpay: {
            enabled: true,
            keyId: razorpayKeyId,
            mode,
            merchantName,
          },
          upiId: '',
          upiPayeeName: merchantName,
          paymentInstructions: 'Online payments (Donations, Membership Fees, Volunteer & Application Fees) are processed directly via your configured Razorpay Checkout account.',
          isActive: true,
          qrImageUrl: null,
          upiUri: '',
          updatedAt: null,
        },
        rejectionReason: null,
        canResubmit: false,
        message: 'Direct Razorpay payment gateway is active for this organisation.',
      });
      return;
    }

    const settings = mapSettings(settingsRes.rows[0]);
    if (settings.isActive === false) {
      response.set('Cache-Control', 'no-store').json({
        verificationStatus: 'approved',
        paymentConfigAvailable: false,
        paymentConfig: null,
        rejectionReason: null,
        canResubmit: false,
        message: 'Super Admin payment configuration is currently inactive. Contact ELTNOY Super Admin.',
      });
      return;
    }

    const upiUri = buildUpiUri({
      upiId: settings.upiId,
      payeeName: settings.upiPayeeName,
      amountPaise: 0,
      note: 'ELTNOY Examination Fee',
    });
    response.set('Cache-Control', 'no-store').json({
      verificationStatus: 'approved',
      paymentConfigAvailable: true,
      paymentConfig: {
        paymentProvider: 'super_admin_upi',
        razorpay: {
          enabled: false,
          keyId: null,
          mode: null,
          merchantName: null,
        },
        upiId: settings.upiId,
        upiPayeeName: settings.upiPayeeName,
        paymentInstructions: settings.paymentInstructions ?? '',
        isActive: true,
        qrImageUrl: settings.qrImageUrl ?? null,
        upiUri,
        updatedAt: settings.updatedAt ?? null,
      },
      rejectionReason: null,
      canResubmit: false,
      message: 'Authorized Super Admin payment configuration is active.',
    });
  }));

  // Hard RBAC guard: institutes must NEVER modify Super Admin UPI ID or QR configuration.
  router.put('/center/payment-config', ...CENTER, requireCenterOwnerOnly, route(async (request, response) => {
    await recordRefusedAuditEvent(database, {
      action: 'subscription.settings_updated',
      actor: auditActor(request),
      outcome: 'denied',
      reasonCode: 'super_admin_only',
      organizationId: userOf(request).id,
      resourceId: 'default',
      metadata: { changed_fields: ['upi_id'] },
    }).catch(() => undefined);
    response.status(403).json({
      error: 'Only ELTNOY Super Admin can create or modify the official UPI ID and payment configuration.',
      code: 'SUPER_ADMIN_ONLY',
    });
  }));

  // -------------------------------------------------------------------------
  // Super Admin Payment Settings Routes (/api/admin/payment-settings & settings)
  // -------------------------------------------------------------------------
  async function recordPaymentSettingsHistory(
    client: SubscriptionQueryClient,
    row: Row,
    action: 'updated' | 'activated' | 'deactivated',
    adminId: string,
  ): Promise<void> {
    try {
      await client.query(
        `INSERT INTO superadmin_payment_settings_history (
           id, settings_id, upi_id, upi_payee_name, payment_instructions, is_active,
           gst_rate_bps, domain_renewal_fee_paise, qr_image_url, action, updated_by
         ) VALUES ($1,'default',$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [
          randomUUID(),
          String(row.upi_id),
          String(row.upi_payee_name ?? 'ELTNOY'),
          typeof row.payment_instructions === 'string' ? row.payment_instructions : '',
          row.is_active === undefined || row.is_active === null ? true : Boolean(row.is_active),
          Number(row.gst_rate_bps ?? 1800),
          Number(row.domain_renewal_fee_paise ?? 90000),
          row.qr_image_url ? String(row.qr_image_url) : null,
          action,
          adminId,
        ],
      );
    } catch (error) {
      if (!isSubscriptionSchemaMissing(error)) throw error;
    }
  }

  router.get('/admin/payment-settings', ...SUPER_ADMIN, route(async (_request, response) => {
    const [settingsRes, historyRes] = await Promise.all([
      database.query("SELECT * FROM subscription_settings WHERE id = 'default' LIMIT 1"),
      database.query(
        `SELECT h.*, u.display_name AS updated_by_name
           FROM superadmin_payment_settings_history h
           LEFT JOIN users u ON u.id = h.updated_by
          ORDER BY h.created_at DESC
          LIMIT 50`,
      ).catch(() => ({ rows: [] as Row[] })),
    ]);
    const settings = mapSettings(settingsRes.rows[0]);
    response.set('Cache-Control', 'no-store').json({
      settings,
      upiUri: buildUpiUri({ upiId: settings.upiId, payeeName: settings.upiPayeeName, amountPaise: 0, note: 'ELTNOY Official Payment' }),
      history: historyRes.rows.map((r) => ({
        id: String(r.id),
        upiId: String(r.upi_id),
        upiPayeeName: String(r.upi_payee_name),
        paymentInstructions: typeof r.payment_instructions === 'string' ? r.payment_instructions : '',
        isActive: Boolean(r.is_active),
        qrImageUrl: r.qr_image_url ? String(r.qr_image_url) : null,
        action: String(r.action),
        updatedBy: r.updated_by ? String(r.updated_by) : null,
        updatedByName: r.updated_by_name ? String(r.updated_by_name) : null,
        createdAt: iso(r.created_at),
      })),
    });
  }));

  router.get('/admin/payment-settings/history', ...SUPER_ADMIN, route(async (_request, response) => {
    const { rows } = await database.query(
      `SELECT h.*, u.display_name AS updated_by_name
         FROM superadmin_payment_settings_history h
         LEFT JOIN users u ON u.id = h.updated_by
        ORDER BY h.created_at DESC
        LIMIT 100`,
    ).catch(() => ({ rows: [] as Row[] }));
    response.set('Cache-Control', 'no-store').json({
      history: rows.map((r) => ({
        id: String(r.id),
        upiId: String(r.upi_id),
        upiPayeeName: String(r.upi_payee_name),
        paymentInstructions: typeof r.payment_instructions === 'string' ? r.payment_instructions : '',
        isActive: Boolean(r.is_active),
        qrImageUrl: r.qr_image_url ? String(r.qr_image_url) : null,
        action: String(r.action),
        updatedBy: r.updated_by ? String(r.updated_by) : null,
        updatedByName: r.updated_by_name ? String(r.updated_by_name) : null,
        createdAt: iso(r.created_at),
      })),
    });
  }));

  router.put('/admin/payment-settings', ...SUPER_ADMIN, route(async (request, response) => {
    const data = parseBody(adminPaymentSettingsSchema, request);
    const admin = userOf(request);
    const updated = await inTransaction(database, async (client) => {
      const { rows } = await client.query(
        `UPDATE subscription_settings
            SET upi_id = $1,
                upi_payee_name = $2,
                payment_instructions = $3,
                is_active = $4,
                qr_image_url = $5,
                updated_by = $6,
                updated_at = NOW()
          WHERE id = 'default'
          RETURNING *`,
        [data.upiId, data.upiPayeeName, data.paymentInstructions ?? '', data.isActive, data.qrImageUrl || null, admin.id],
      );
      if (!rows[0]) throw new HttpError(404, 'Payment settings row not found.', 'NOT_FOUND');
      await recordPaymentSettingsHistory(client, rows[0], 'updated', admin.id);
      await client.query(
        `INSERT INTO payment_audit_logs (id, payment_id, institute_id, action, actor_id, actor_role, details)
         VALUES ($1,NULL,NULL,'payment_settings_updated',$2,'super_admin',$3::jsonb)`,
        [randomUUID(), admin.id, JSON.stringify({ upiId: data.upiId, upiPayeeName: data.upiPayeeName, isActive: data.isActive })],
      );
      await audit(client, {
        action: 'subscription.settings_updated',
        actor: auditActor(request),
        resourceId: 'default',
        metadata: { changed_fields: ['upi_id', 'upi_payee_name', 'payment_instructions', 'is_active'] },
      });
      return mapSettings(rows[0]);
    });
    response.json({ settings: updated });
  }));

  router.post('/admin/payment-settings/status', ...SUPER_ADMIN, route(async (request, response) => {
    const data = parseBody(adminPaymentStatusSchema, request);
    const admin = userOf(request);
    const updated = await inTransaction(database, async (client) => {
      const { rows } = await client.query(
        `UPDATE subscription_settings
            SET is_active = $1,
                updated_by = $2,
                updated_at = NOW()
          WHERE id = 'default'
          RETURNING *`,
        [data.isActive, admin.id],
      );
      if (!rows[0]) throw new HttpError(404, 'Payment settings row not found.', 'NOT_FOUND');
      const action = data.isActive ? 'activated' : 'deactivated';
      await recordPaymentSettingsHistory(client, rows[0], action, admin.id);
      await client.query(
        `INSERT INTO payment_audit_logs (id, payment_id, institute_id, action, actor_id, actor_role, details)
         VALUES ($1,NULL,NULL,$2,$3,'super_admin',$4::jsonb)`,
        [randomUUID(), `payment_settings_${action}`, admin.id, JSON.stringify({ isActive: data.isActive, upiId: String(rows[0].upi_id) })],
      );
      await audit(client, {
        action: 'subscription.settings_updated',
        actor: auditActor(request),
        resourceId: 'default',
        metadata: { changed_fields: ['is_active'] },
      });
      return mapSettings(rows[0]);
    });
    response.json({ settings: updated });
  }));

  // Super Admin Configuration Routes
  router.put('/admin/subscriptions/settings', ...SUPER_ADMIN, route(async (request, response) => {
    const data = parseBody(updateSettingsSchema, request);
    const admin = userOf(request);
    const gstRateBps = Math.round(data.gstRatePercent * 100);
    const domainRenewalFeePaise = Math.round(data.domainRenewalFeeInr * 100);

    const updated = await inTransaction(database, async (client) => {
      const { rows } = await client.query(
        `UPDATE subscription_settings
            SET upi_id = $1,
                upi_payee_name = $2,
                gst_rate_bps = $3,
                domain_renewal_fee_paise = $4,
                payment_instructions = COALESCE($5, payment_instructions),
                is_active = COALESCE($6, is_active),
                qr_image_url = CASE WHEN $7::boolean THEN $8 ELSE qr_image_url END,
                updated_by = $9,
                updated_at = NOW()
          WHERE id = 'default'
          RETURNING *`,
        [
          data.upiId,
          data.upiPayeeName,
          gstRateBps,
          domainRenewalFeePaise,
          data.paymentInstructions ?? null,
          data.isActive ?? null,
          data.qrImageUrl !== undefined,
          data.qrImageUrl || null,
          admin.id,
        ],
      );
      if (!rows[0]) throw new HttpError(404, 'Payment settings row not found.', 'NOT_FOUND');
      await recordPaymentSettingsHistory(client, rows[0], 'updated', admin.id);
      await client.query(
        `INSERT INTO payment_audit_logs (id, payment_id, institute_id, action, actor_id, actor_role, details)
         VALUES ($1,NULL,NULL,'settings_updated',$2,'super_admin',$3::jsonb)`,
        [randomUUID(), admin.id, JSON.stringify({ upiId: data.upiId, gstRateBps, domainRenewalFeePaise })],
      );
      await audit(client, {
        action: 'subscription.settings_updated',
        actor: auditActor(request),
        resourceId: 'default',
        metadata: { changed_fields: ['upi_id', 'upi_payee_name', 'gst_rate_bps', 'domain_renewal_fee_paise'], gst_rate_bps: gstRateBps },
      });
      return mapSettings(rows[0]);
    });

    response.json({ settings: updated });
  }));

  router.put('/admin/subscriptions/packages/:packageId', ...SUPER_ADMIN, route(async (request, response) => {
    const packageId = String(request.params.packageId ?? '').trim();
    if (!packageId || packageId.length > 64) throw new HttpError(404, 'Package not found.', 'NOT_FOUND');
    const data = parseBody(updatePackageSchema, request);
    const admin = userOf(request);
    const baseFeePaise = Math.round(data.baseFeeInr * 100);

    const updated = await inTransaction(database, async (client) => {
      const { rows } = await client.query(
        `UPDATE subscription_packages
            SET name = $2,
                validity_years = $3,
                base_fee_paise = $4,
                badge_text = $5,
                benefit_highlight = $6,
                future_service_discount_percent = $7,
                is_highlighted = $8,
                is_active = $9,
                updated_by = $10,
                updated_at = NOW()
          WHERE id = $1
          RETURNING *`,
        [
          packageId,
          data.name,
          data.validityYears,
          baseFeePaise,
          data.badgeText ?? null,
          data.benefitHighlight ?? null,
          data.futureServiceDiscountPercent,
          data.isHighlighted,
          data.isActive,
          admin.id,
        ],
      );
      if (!rows[0]) throw new HttpError(404, 'Subscription package not found.', 'NOT_FOUND');
      const pkg = mapPackage(rows[0]);
      await client.query(
        `INSERT INTO payment_audit_logs (id, payment_id, institute_id, action, actor_id, actor_role, details)
         VALUES ($1,NULL,NULL,'package_updated',$2,'super_admin',$3::jsonb)`,
        [randomUUID(), admin.id, JSON.stringify({ packageCode: pkg.code, baseFeePaise, validityYears: pkg.validityYears })],
      );
      await audit(client, {
        action: 'subscription.package_updated',
        actor: auditActor(request),
        resourceId: pkg.id,
        metadata: { package_code: pkg.code, base_fee_paise: baseFeePaise, validity_years: pkg.validityYears },
      });
      return pkg;
    });

    response.json({ package: updated });
  }));

  router.put('/admin/subscriptions/service-pricing/:serviceId', ...SUPER_ADMIN, route(async (request, response) => {
    const serviceId = String(request.params.serviceId ?? '').trim();
    if (!serviceId || serviceId.length > 64) throw new HttpError(404, 'Service pricing item not found.', 'NOT_FOUND');
    const data = parseBody(updateServicePricingSchema, request);
    const admin = userOf(request);

    const percentageBps = data.pricingMode === 'percentage_plus_gst' && data.percentagePercent !== null && data.percentagePercent !== undefined
      ? Math.round(data.percentagePercent * 100)
      : null;
    const flatAmountPaise = data.pricingMode === 'flat_inr' && data.flatAmountInr !== null && data.flatAmountInr !== undefined
      ? Math.round(data.flatAmountInr * 100)
      : data.pricingMode === 'free'
        ? 0
        : null;

    const updated = await inTransaction(database, async (client) => {
      const { rows: existing } = await client.query('SELECT service_code FROM service_pricing WHERE id = $1 LIMIT 1', [serviceId]);
      if (!existing[0]) throw new HttpError(404, 'Service pricing item not found.', 'NOT_FOUND');
      const serviceCode = String(existing[0].service_code);
      const computedLabel = data.displayLabel?.trim() || formatServicePricingLabel({
        pricingMode: data.pricingMode,
        percentageBps,
        flatAmountPaise,
        gstApplicable: data.gstApplicable,
        serviceCode,
      });

      const { rows } = await client.query(
        `UPDATE service_pricing
            SET service_name = $2,
                pricing_mode = $3,
                percentage_bps = $4,
                flat_amount_paise = $5,
                gst_applicable = $6,
                display_label = $7,
                is_active = $8,
                updated_by = $9,
                updated_at = NOW()
          WHERE id = $1
          RETURNING *`,
        [
          serviceId,
          data.serviceName,
          data.pricingMode,
          percentageBps,
          flatAmountPaise,
          data.gstApplicable,
          computedLabel,
          data.isActive,
          admin.id,
        ],
      );
      const item = mapServicePricing(rows[0]);
      await audit(client, {
        action: 'subscription.service_pricing_updated',
        actor: auditActor(request),
        resourceId: item.id,
        metadata: { service_code: item.serviceCode, display_label: item.displayLabel },
      });
      return item;
    });

    response.json({ servicePricing: updated });
  }));

  // Homepage Listings & Domain Renewals Management
  router.get('/admin/subscriptions/homepage-listings', ...SUPER_ADMIN, route(async (_request, response) => {
    const { rows } = await database.query(
      `SELECT
         u.id AS institute_id,
         u.display_name AS institute_name,
         u.login_id AS institute_code,
         s.package_name,
         s.status AS subscription_status,
         s.expires_at AS subscription_expires_at,
         w.slug AS website_slug,
         w.status AS website_status,
         l.is_eligible,
         l.is_approved,
         l.is_visible,
         l.display_order,
         l.tagline_override,
         dr.domain_label,
         dr.first_year_free_until,
         dr.next_renewal_due_at,
         dr.annual_fee_paise,
         dr.status AS domain_status,
         dr.notes AS domain_notes
       FROM institute_subscriptions s
       JOIN users u ON u.id = s.institute_id
       LEFT JOIN institute_websites w ON w.institute_id = u.id
       LEFT JOIN institute_homepage_listings l ON l.institute_id = u.id
       LEFT JOIN domain_renewals dr ON dr.institute_id = u.id
       ORDER BY COALESCE(l.display_order, 100) ASC, u.display_name ASC
       LIMIT 200`,
    );
    response.set('Cache-Control', 'no-store').json({
      listings: rows.map((row) => ({
        instituteId: String(row.institute_id),
        instituteName: String(row.institute_name),
        instituteCode: String(row.institute_code),
        packageName: String(row.package_name),
        subscriptionStatus: String(row.subscription_status),
        subscriptionExpiresAt: iso(row.subscription_expires_at),
        websiteSlug: row.website_slug ? String(row.website_slug) : null,
        websiteStatus: row.website_status ? String(row.website_status) : null,
        isEligible: Boolean(row.is_eligible),
        isApproved: row.is_approved === null || row.is_approved === undefined ? true : Boolean(row.is_approved),
        isVisible: row.is_visible === null || row.is_visible === undefined ? true : Boolean(row.is_visible),
        displayOrder: Number(row.display_order ?? 100),
        taglineOverride: row.tagline_override ? String(row.tagline_override) : null,
        domainRenewal: row.next_renewal_due_at
          ? {
              domainLabel: row.domain_label ? String(row.domain_label) : null,
              firstYearFreeUntil: iso(row.first_year_free_until),
              nextRenewalDueAt: iso(row.next_renewal_due_at),
              annualFeePaise: Number(row.annual_fee_paise ?? 90000),
              status: String(row.domain_status ?? 'first_year_included'),
              notes: row.domain_notes ? String(row.domain_notes) : null,
            }
          : null,
      })),
    });
  }));

  router.patch('/admin/subscriptions/homepage-listings/:instituteId', ...SUPER_ADMIN, route(async (request, response) => {
    const id = INSTITUTE_ID.safeParse(request.params.instituteId);
    if (!id.success) throw new HttpError(404, 'Institute not found.', 'NOT_FOUND');
    const data = parseBody(updateHomepageListingSchema, request);
    const admin = userOf(request);

    const updated = await inTransaction(database, async (client) => {
      const { rows: instRows } = await client.query(`SELECT id FROM users WHERE id = $1 AND role = 'center' LIMIT 1`, [id.data]);
      if (!instRows[0]) throw new HttpError(404, 'Institute not found.', 'NOT_FOUND');
      const { rows } = await client.query(
        `INSERT INTO institute_homepage_listings (
           id, institute_id, is_eligible, is_approved, is_visible, display_order, tagline_override, approved_by, approved_at, updated_by
         ) VALUES ($1,$2,TRUE,$3,$4,$5,$6,$7,NOW(),$7)
         ON CONFLICT (institute_id) DO UPDATE SET
           is_approved = COALESCE($8, institute_homepage_listings.is_approved),
           is_visible = COALESCE($9, institute_homepage_listings.is_visible),
           display_order = COALESCE($10, institute_homepage_listings.display_order),
           tagline_override = CASE WHEN $11::boolean THEN $6 ELSE institute_homepage_listings.tagline_override END,
           approved_by = $7,
           approved_at = NOW(),
           updated_by = $7,
           updated_at = NOW()
         RETURNING *`,
        [
          randomUUID(),
          id.data,
          data.isApproved ?? true,
          data.isVisible ?? true,
          data.displayOrder ?? 100,
          data.taglineOverride ?? null,
          admin.id,
          data.isApproved ?? null,
          data.isVisible ?? null,
          data.displayOrder ?? null,
          data.taglineOverride !== undefined,
        ],
      );
      await audit(client, {
        action: 'subscription.homepage_listing_updated',
        actor: auditActor(request),
        organizationId: id.data,
        resourceId: String(rows[0].id),
        metadata: {
          is_approved: Boolean(rows[0].is_approved),
          is_visible: Boolean(rows[0].is_visible),
          display_order: Number(rows[0].display_order),
        },
      });
      return rows[0];
    });

    response.json({ listing: updated });
  }));

  router.patch('/admin/subscriptions/domain-renewals/:instituteId', ...SUPER_ADMIN, route(async (request, response) => {
    const id = INSTITUTE_ID.safeParse(request.params.instituteId);
    if (!id.success) throw new HttpError(404, 'Institute not found.', 'NOT_FOUND');
    const data = parseBody(updateDomainRenewalSchema, request);
    if (data.nextRenewalDueAt && !isValidCalendarDate(data.nextRenewalDueAt)) {
      throw new HttpError(400, 'Enter a valid nextRenewalDueAt date (YYYY-MM-DD).', 'INVALID_DATE');
    }
    const admin = userOf(request);

    const updated = await inTransaction(database, async (client) => {
      const { rows: instRows } = await client.query(`SELECT id FROM users WHERE id = $1 AND role = 'center' LIMIT 1`, [id.data]);
      if (!instRows[0]) throw new HttpError(404, 'Institute not found.', 'NOT_FOUND');
      const now = new Date();
      const defaultDue = addYearsUtc(now, 1).toISOString();
      const feePaise = data.annualFeeInr !== undefined ? Math.round(data.annualFeeInr * 100) : null;
      const nextDueIso = data.nextRenewalDueAt ? `${data.nextRenewalDueAt}T00:00:00.000Z` : null;

      const { rows } = await client.query(
        `INSERT INTO domain_renewals (
           id, institute_id, domain_label, first_year_free_until, next_renewal_due_at, annual_fee_paise, status, notes, updated_by
         ) VALUES ($1,$2,$3,$4,COALESCE($5::timestamptz,$4),COALESCE($6,90000),COALESCE($7,'first_year_included'),$8,$9)
         ON CONFLICT (institute_id) DO UPDATE SET
           domain_label = CASE WHEN $10::boolean THEN $3 ELSE domain_renewals.domain_label END,
           next_renewal_due_at = COALESCE($5::timestamptz, domain_renewals.next_renewal_due_at),
           annual_fee_paise = COALESCE($6, domain_renewals.annual_fee_paise),
           status = COALESCE($7, domain_renewals.status),
           last_renewed_at = CASE WHEN $7 = 'renewed' THEN NOW() ELSE domain_renewals.last_renewed_at END,
           notes = CASE WHEN $11::boolean THEN $8 ELSE domain_renewals.notes END,
           updated_by = $9,
           updated_at = NOW()
         RETURNING *`,
        [
          randomUUID(),
          id.data,
          data.domainLabel ?? null,
          defaultDue,
          nextDueIso,
          feePaise,
          data.status ?? null,
          data.notes ?? null,
          admin.id,
          data.domainLabel !== undefined,
          data.notes !== undefined,
        ],
      );
      await audit(client, {
        action: 'subscription.domain_renewal_updated',
        actor: auditActor(request),
        organizationId: id.data,
        resourceId: String(rows[0].id),
        metadata: {
          new_status: String(rows[0].status),
          annual_fee_paise: Number(rows[0].annual_fee_paise),
        },
      });
      return mapDomainRenewal(rows[0]);
    });

    response.json({ domainRenewal: updated });
  }));

  // Super Admin: Subscription Payment Coupons (create / list / revoke)
  const createSubCouponSchema = z.object({
    paymentChannel: z.enum(COUPON_PAYMENT_CHANNELS).default('cash'),
    packageCode: z.string().trim().max(40).optional().or(z.literal('')),
    prefix: z.string().trim().max(8).optional().or(z.literal('')),
    customCode: z.string().trim().regex(/^[A-Za-z0-9-]+$/).min(4).max(32).optional().or(z.literal('')),
    quantity: z.coerce.number().int().min(1).max(50).default(1),
    issuedToName: z.string().trim().max(120).optional().or(z.literal('')),
    issuedToEmail: z.string().trim().email().max(254).optional().or(z.literal('')),
    note: z.string().trim().max(300).optional().or(z.literal('')),
    expiresInDays: z.coerce.number().int().min(1).max(365).optional(),
  }).strict();

  const mapSubCoupon = (row: Row) => ({
    id: String(row.id),
    code: String(row.code),
    paymentChannel: String(row.payment_channel),
    packageCode: parseSubscriptionCouponScope(row.exam_code).packageCode,
    issuedToName: row.issued_to_name ? String(row.issued_to_name) : null,
    issuedToEmail: row.issued_to_email ? String(row.issued_to_email) : null,
    note: row.note ? String(row.note) : null,
    status: String(row.status),
    expiresAt: iso(row.expires_at),
    redeemedAt: iso(row.redeemed_at),
    redeemedByInstituteId: row.redeemed_by_user_id ? String(row.redeemed_by_user_id) : null,
    redeemedByInstituteName: row.redeemed_institute_name ? String(row.redeemed_institute_name) : null,
    redeemedByInstituteCode: row.redeemed_institute_code ? String(row.redeemed_institute_code) : null,
    createdAt: iso(row.created_at),
  });

  router.get('/admin/subscriptions/coupons', ...SUPER_ADMIN, route(async (request, response) => {
    const status = typeof request.query.status === 'string' && ['active', 'redeemed', 'revoked'].includes(request.query.status)
      ? request.query.status
      : null;
    const rawSearch = typeof request.query.search === 'string' ? request.query.search.trim().slice(0, 80) : '';
    const search = rawSearch ? `%${rawSearch.replace(/[\\%_]/g, (m) => `\\${m}`)}%` : null;
    const [listRes, countsRes] = await Promise.all([
      database.query(
        `SELECT c.id, c.code, c.payment_channel, c.exam_code, c.issued_to_name, c.issued_to_email,
                c.note, c.status, c.expires_at, c.redeemed_at, c.redeemed_by_user_id, c.created_at,
                u.display_name AS redeemed_institute_name, u.login_id AS redeemed_institute_code
           FROM form_fee_coupons c
           LEFT JOIN users u ON u.id = c.redeemed_by_user_id
          WHERE c.exam_code LIKE 'SUB:%'
            AND ($1::text IS NULL OR c.status = $1)
            AND ($2::text IS NULL OR c.code ILIKE $2 OR c.exam_code ILIKE $2 OR c.issued_to_name ILIKE $2 OR c.issued_to_email ILIKE $2 OR u.display_name ILIKE $2)
          ORDER BY c.created_at DESC
          LIMIT 300`,
        [status, search],
      ),
      database.query(
        `SELECT status, count(*)::int AS n FROM form_fee_coupons WHERE exam_code LIKE 'SUB:%' GROUP BY status`,
      ),
    ]);
    const byStatus = { active: 0, redeemed: 0, revoked: 0 };
    for (const r of countsRes.rows) {
      const key = String(r.status);
      if (key in byStatus) byStatus[key as keyof typeof byStatus] = Number(r.n ?? 0);
    }
    response.set('Cache-Control', 'no-store').json({
      counts: byStatus,
      coupons: listRes.rows.map(mapSubCoupon),
    });
  }));

  router.post('/admin/subscriptions/coupons', ...SUPER_ADMIN, route(async (request, response) => {
    const data = parseBody(createSubCouponSchema, request);
    const admin = userOf(request);
    const quantity = data.customCode ? 1 : data.quantity;
    const expiresAt = data.expiresInDays
      ? new Date(Date.now() + data.expiresInDays * 24 * 60 * 60 * 1000).toISOString()
      : null;
    const rawPkg = (data.packageCode || '').trim();
    const scopeTag = rawPkg ? `${SUB_COUPON_PREFIX}${rawPkg.toUpperCase()}` : `${SUB_COUPON_PREFIX}ALL`;

    const created = await inTransaction(database, async (client) => {
      if (rawPkg && rawPkg.toUpperCase() !== 'ALL') {
        const { rows: pkgCheck } = await client.query(
          'SELECT code FROM subscription_packages WHERE LOWER(code) = LOWER($1) LIMIT 1',
          [rawPkg],
        );
        if (!pkgCheck[0]) {
          throw new HttpError(400, 'Selected packageCode does not match any subscription package.', 'INVALID_PACKAGE');
        }
      }
      const rowsOut: Row[] = [];
      for (let i = 0; i < quantity; i += 1) {
        const code = data.customCode
          ? normalizeCouponCode(data.customCode)
          : generateCouponCode(data.prefix || 'SUB');
        const { rows } = await client.query(
          `INSERT INTO form_fee_coupons
             (id, code, discount_type, payment_channel, exam_code, issued_to_name, issued_to_email,
              note, status, expires_at, created_by)
           VALUES ($1, $2, 'full_waiver', $3, $4, NULLIF($5, ''), NULLIF($6, ''), NULLIF($7, ''), 'active', $8, $9)
           RETURNING id, code, payment_channel, exam_code, issued_to_name, issued_to_email,
                     note, status, expires_at, redeemed_at, redeemed_by_user_id, created_at`,
          [
            randomUUID(),
            code,
            data.paymentChannel,
            scopeTag,
            data.issuedToName || '',
            data.issuedToEmail ? data.issuedToEmail.toLowerCase() : '',
            data.note || '',
            expiresAt,
            admin.id,
          ],
        );
        rowsOut.push(rows[0]);
      }
      await audit(client, {
        action: 'form_coupon.created',
        actor: auditActor(request),
        resourceId: String(rowsOut[0].id),
        metadata: {
          quantity: rowsOut.length,
          payment_channel: data.paymentChannel,
          exam_code: scopeTag,
        },
      });
      return rowsOut;
    });
    response.status(201).json({ coupons: created.map(mapSubCoupon) });
  }));

  router.post('/admin/subscriptions/coupons/:id/revoke', ...SUPER_ADMIN, route(async (request, response) => {
    const id = uuidParam(request, 'id');
    const revoked = await inTransaction(database, async (client) => {
      const { rows } = await client.query(
        `UPDATE form_fee_coupons
            SET status = 'revoked', updated_at = NOW()
          WHERE id = $1 AND status = 'active' AND exam_code LIKE 'SUB:%'
          RETURNING id, code, status`,
        [id],
      );
      if (!rows[0]) {
        throw new HttpError(409, 'Only an active, unused subscription coupon can be revoked.', 'CANNOT_REVOKE');
      }
      await audit(client, {
        action: 'form_coupon.revoked',
        actor: auditActor(request),
        resourceId: id,
        metadata: { coupon_code: String(rows[0].code) },
      });
      return rows[0];
    });
    response.json({ coupon: { id: String(revoked.id), code: String(revoked.code), status: String(revoked.status) } });
  }));

  router.get('/admin/subscriptions/audit-logs', ...SUPER_ADMIN, route(async (_request, response) => {
    const { rows } = await database.query(
      `SELECT l.*, u.display_name AS actor_name, i.display_name AS institute_name
         FROM payment_audit_logs l
         LEFT JOIN users u ON u.id = l.actor_id
         LEFT JOIN users i ON i.id = l.institute_id
        ORDER BY l.created_at DESC
        LIMIT 100`,
    );
    response.set('Cache-Control', 'no-store').json({
      logs: rows.map((row) => ({
        id: String(row.id),
        paymentId: row.payment_id ? String(row.payment_id) : null,
        instituteId: row.institute_id ? String(row.institute_id) : null,
        instituteName: row.institute_name ? String(row.institute_name) : null,
        action: String(row.action),
        actorRole: String(row.actor_role),
        actorName: row.actor_name ? String(row.actor_name) : null,
        details: (row.details ?? {}) as Record<string, unknown>,
        createdAt: iso(row.created_at),
      })),
    });
  }));

  return router;
}
