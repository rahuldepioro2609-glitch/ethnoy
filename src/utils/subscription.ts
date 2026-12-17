// Shared pure-TypeScript subscription pricing, UPI URI, validation, and formatting helpers.
// Used by both the Express backend (authoritative server-side math) and React frontend.

export type SubscriptionStatus =
  | 'not_submitted'
  | 'pending_verification'
  | 'active'
  | 'rejected'
  | 'resubmission_required'
  | 'expired';

export type PaymentVerificationStatus =
  | 'pending_verification'
  | 'verified'
  | 'rejected'
  | 'resubmission_required';

export type DomainRenewalStatus =
  | 'first_year_included'
  | 'renewal_due'
  | 'renewed'
  | 'overdue'
  | 'waived';

export interface SubscriptionPackage {
  id: string;
  code: string;
  name: string;
  validityYears: number;
  validityMonths?: number | null;
  audience?: string;
  baseFeePaise: number;
  setupFeePaise?: number;
  badgeText: string | null;
  benefitHighlight: string | null;
  futureServiceDiscountPercent: number;
  isHighlighted: boolean;
  isActive: boolean;
  displayOrder: number;
}

export interface SubscriptionSettings {
  upiId: string;
  upiPayeeName: string;
  gstRateBps: number;
  domainRenewalFeePaise: number;
  maxReceiptBytes: number;
  paymentInstructions?: string;
  isActive?: boolean;
  qrImageUrl?: string | null;
  updatedAt?: string;
}

export interface ServicePricingItem {
  id: string;
  serviceCode: string;
  serviceName: string;
  category: 'form_filling' | 'conduct';
  pricingMode: 'percentage_plus_gst' | 'flat_inr' | 'free';
  percentageBps: number | null;
  flatAmountPaise: number | null;
  gstApplicable: boolean;
  displayLabel: string;
  displayOrder: number;
  isActive: boolean;
}

export interface SubscriptionTotals {
  baseFeePaise: number;
  setupFeePaise: number;
  gstRateBps: number;
  gstRatePercent: number;
  gstAmountPaise: number;
  totalPayablePaise: number;
  baseFeeInr: number;
  setupFeeInr: number;
  gstAmountInr: number;
  totalPayableInr: number;
}

export interface InstituteSubscriptionSummary {
  id: string;
  instituteId: string;
  packageId: string;
  packageCode: string;
  packageName: string;
  validityYears: number;
  status: SubscriptionStatus;
  effectiveStatus: SubscriptionStatus;
  isActive: boolean;
  startsAt: string | null;
  expiresAt: string | null;
  daysRemaining: number | null;
  latestPaymentId: string | null;
  verifiedAt: string | null;
  futureServiceDiscountPercent: number;
}

export interface DomainRenewalSummary {
  id: string;
  instituteId: string;
  domainLabel: string | null;
  firstYearFreeUntil: string;
  nextRenewalDueAt: string;
  annualFeePaise: number;
  status: DomainRenewalStatus;
  lastRenewedAt: string | null;
  notes: string | null;
}

export interface SubscriptionPaymentRecord {
  id: string;
  paymentReference: string;
  invoiceNumber: string;
  instituteId: string;
  instituteName?: string;
  instituteCode?: string;
  instituteEmail?: string;
  packageId: string;
  packageCode: string;
  packageName: string;
  validityYears: number;
  baseFeePaise: number;
  gstRateBps: number;
  gstAmountPaise: number;
  expectedTotalPaise: number;
  submittedAmountPaise: number;
  utrNumber: string;
  paymentDate: string;
  payerName: string;
  upiIdUsed: string;
  paymentType: 'initial' | 'renewal' | 'resubmission';
  status: PaymentVerificationStatus;
  adminNote: string | null;
  rejectionReason: string | null;
  verifiedBy: string | null;
  verifiedByName?: string | null;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
  receipt: {
    id: string;
    originalFilename: string;
    mediaType: string;
    sizeBytes: number;
    createdAt: string;
  } | null;
}

export interface HomepageVerifiedInstitute {
  instituteId: string;
  name: string;
  slug: string;
  tagline: string | null;
  logoUrl: string | null;
  portalPath: string;
  packageName: string;
  displayOrder: number;
  organizationTypeCode?: string | null;
  siteTemplate?: string | null;
}

export const INCLUDED_INSTITUTE_FEATURES: readonly string[] = Object.freeze([
  'Online / Offline Exams',
  'Results and Merit Lists',
  'Admit Cards and Centre Management',
  'Online Interviews and Training',
  'Attendance and Live Monitoring',
  'Organisation Mini Website / Subdomain',
]);

/**
 * Authoritative integer-paise calculation for Registration Fee + GST.
 * `gstRateBps` is basis points (1800 = 18.00%).
 */
export function calculateSubscriptionTotals(
  baseFeePaise: number,
  gstRateBps: number,
  setupFeePaise: number = 0,
): SubscriptionTotals {
  const safeBase = Math.max(0, Math.round(baseFeePaise));
  const safeSetup = Math.max(0, Math.round(setupFeePaise));
  const safeBps = Math.max(0, Math.min(10000, Math.round(gstRateBps)));
  const taxablePaise = safeBase + safeSetup;
  const gstAmountPaise = Math.round((taxablePaise * safeBps) / 10000);
  const totalPayablePaise = taxablePaise + gstAmountPaise;
  return {
    baseFeePaise: safeBase,
    setupFeePaise: safeSetup,
    gstRateBps: safeBps,
    gstRatePercent: Number((safeBps / 100).toFixed(2)),
    gstAmountPaise,
    totalPayablePaise,
    baseFeeInr: Number((safeBase / 100).toFixed(2)),
    setupFeeInr: Number((safeSetup / 100).toFixed(2)),
    gstAmountInr: Number((gstAmountPaise / 100).toFixed(2)),
    totalPayableInr: Number((totalPayablePaise / 100).toFixed(2)),
  };
}

export const FORM_PLATFORM_FEE_BPS = 500; // 5.00% ELTNOY platform fee on top of form fee
export const NGO_SCHOLARSHIP_FORM_FEE_PAISE = 40_000; // ₹400 default NGO scholarship form fee
export const ELTNOY_SCHOLARSHIP_COMMISSION_BPS = 700; // 7.00% commission (₹28 on ₹400)
export const ELTNOY_EXAM_CONDUCT_FEE_PAISE = 10_000; // ₹100 fixed exam conduct fee

export interface FormFeeBreakdown {
  baseFeePaise: number;
  platformFeeBps: number;
  platformFeePercent: number;
  platformFeePaise: number;
  totalPayablePaise: number;
}

export interface NgoScholarshipFeeSplit {
  grossFeePaise: number;
  commissionBps: number;
  commissionPercent: number;
  commissionPaise: number;
  examConductFeePaise: number;
  totalEltnoyFeePaise: number;
  clientNetPaise: number;
}

/**
 * Authoritative integer-paise calculation for NGO Scholarship Form Fee split:
 * On ₹400 (40,000 paise): 7% commission = ₹28 (2,800 paise) + ₹100 exam conduct fee (10,000 paise)
 * = ₹128 (12,800 paise) credited to ELTNOY Platform Wallet; remaining ₹272 (27,200 paise) to Client/NGO Wallet.
 */
export function calculateNgoScholarshipFeeSplit(
  grossFeePaise: number = NGO_SCHOLARSHIP_FORM_FEE_PAISE,
  commissionBps: number = ELTNOY_SCHOLARSHIP_COMMISSION_BPS,
  examConductFeePaise: number = ELTNOY_EXAM_CONDUCT_FEE_PAISE,
): NgoScholarshipFeeSplit {
  const safeGross = Math.max(0, Math.round(grossFeePaise));
  const safeBps = Math.max(0, Math.min(5000, Math.round(commissionBps)));
  const commissionPaise = safeGross > 0 ? Math.round((safeGross * safeBps) / 10000) : 0;
  const safeConduct = safeGross > 0 ? Math.min(Math.max(0, Math.round(examConductFeePaise)), Math.max(0, safeGross - commissionPaise)) : 0;
  const totalEltnoyFeePaise = Math.min(safeGross, commissionPaise + safeConduct);
  const clientNetPaise = Math.max(0, safeGross - totalEltnoyFeePaise);
  return {
    grossFeePaise: safeGross,
    commissionBps: safeBps,
    commissionPercent: Number((safeBps / 100).toFixed(2)),
    commissionPaise,
    examConductFeePaise: safeConduct,
    totalEltnoyFeePaise,
    clientNetPaise,
  };
}

/**
 * Authoritative integer-paise calculation for Exam/Form Fee + 5% ELTNOY Platform Fee.
 * Institute wallet receives `baseFeePaise`; candidate pays `totalPayablePaise` via UPI QR.
 */
export function calculateFormFeeWithPlatformFee(
  baseFeePaise: number,
  platformFeeBps: number = FORM_PLATFORM_FEE_BPS,
): FormFeeBreakdown {
  const safeBase = Math.max(0, Math.round(baseFeePaise));
  const safeBps = Math.max(0, Math.min(5000, Math.round(platformFeeBps)));
  const platformFeePaise = safeBase > 0 ? Math.round((safeBase * safeBps) / 10000) : 0;
  return {
    baseFeePaise: safeBase,
    platformFeeBps: safeBps,
    platformFeePercent: Number((safeBps / 100).toFixed(2)),
    platformFeePaise,
    totalPayablePaise: safeBase + platformFeePaise,
  };
}

/**
 * Formats paise as Indian Rupees (e.g. `₹11,800` or `₹11,800.50`).
 */
export function formatInrFromPaise(paise: number): string {
  const rupees = paise / 100;
  const hasFraction = Math.abs(paise % 100) !== 0;
  return `₹${rupees.toLocaleString('en-IN', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Normalizes UTR / UPI Transaction ID for duplicate detection (uppercase alphanumeric).
 */
export function normalizeUtr(raw: string): string {
  return raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Validates a UTR / UPI Transaction ID (6 to 35 alphanumeric/hyphen/underscore chars, min 6 alnum).
 */
export function isValidUtr(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed.length < 6 || trimmed.length > 40) return false;
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{5,39}$/.test(trimmed)) return false;
  return normalizeUtr(trimmed).length >= 6;
}

/**
 * Builds an NPCI-compliant UPI payment deep-link URI for real scannable QR codes.
 */
export function buildUpiUri(params: {
  upiId: string;
  payeeName: string;
  amountPaise: number;
  note?: string;
}): string {
  const amount = (Math.max(0, params.amountPaise) / 100).toFixed(2);
  const query = new URLSearchParams({
    pa: params.upiId.trim(),
    pn: (params.payeeName.trim() || 'ELTNOY').slice(0, 40),
    am: amount,
    cu: 'INR',
  });
  if (params.note && params.note.trim()) {
    query.set('tn', params.note.trim().slice(0, 60));
  }
  return `upi://pay?${query.toString()}`;
}

/**
 * Computes effective subscription status against current time (handles expiry cleanly).
 */
export function resolveEffectiveSubscriptionStatus(
  status: SubscriptionStatus | null | undefined,
  expiresAt: string | Date | null | undefined,
  now: Date = new Date(),
): { effectiveStatus: SubscriptionStatus; isActive: boolean; daysRemaining: number | null } {
  if (!status || status === 'not_submitted') {
    return { effectiveStatus: 'not_submitted', isActive: false, daysRemaining: null };
  }
  if (status === 'active') {
    if (expiresAt) {
      const exp = expiresAt instanceof Date ? expiresAt : new Date(expiresAt);
      if (!Number.isNaN(exp.getTime())) {
        const diffMs = exp.getTime() - now.getTime();
        if (diffMs <= 0) {
          return { effectiveStatus: 'expired', isActive: false, daysRemaining: 0 };
        }
        return {
          effectiveStatus: 'active',
          isActive: true,
          daysRemaining: Math.ceil(diffMs / 86_400_000),
        };
      }
    }
    return { effectiveStatus: 'active', isActive: true, daysRemaining: null };
  }
  return { effectiveStatus: status, isActive: false, daysRemaining: null };
}

export function subscriptionStatusMeta(status: SubscriptionStatus): {
  label: string;
  tone: 'neutral' | 'warning' | 'success' | 'danger';
  description: string;
} {
  switch (status) {
    case 'active':
      return {
        label: 'Active',
        tone: 'success',
        description: 'Your ELTNOY organisation subscription is verified and active.',
      };
    case 'pending_verification':
      return {
        label: 'Pending Verification',
        tone: 'warning',
        description: 'Payment proof received. Subscription activates after ELTNOY Super Admin verifies your UTR and receipt.',
      };
    case 'rejected':
      return {
        label: 'Payment Rejected',
        tone: 'danger',
        description: 'Your previous payment proof was rejected. Review the remark and submit a corrected payment proof.',
      };
    case 'resubmission_required':
      return {
        label: 'Resubmission Required',
        tone: 'warning',
        description: 'ELTNOY admin requested a clearer receipt or corrected UTR/amount details.',
      };
    case 'expired':
      return {
        label: 'Expired',
        tone: 'danger',
        description: 'Your subscription validity has ended. Renew now to continue creating examinations.',
      };
    default:
      return {
        label: 'Not submitted',
        tone: 'danger',
        description: 'Choose a registration package, pay via UPI, and submit your payment proof for verification.',
      };
  }
}

export function formatServicePricingLabel(item: {
  pricingMode: 'percentage_plus_gst' | 'flat_inr' | 'free';
  percentageBps: number | null;
  flatAmountPaise: number | null;
  gstApplicable: boolean;
  serviceCode?: string;
}): string {
  if (item.pricingMode === 'free') return 'Currently Free';
  if (item.pricingMode === 'percentage_plus_gst') {
    const pct = Number(((item.percentageBps ?? 0) / 100).toFixed(2));
    return item.gstApplicable ? `${pct}% + GST` : `${pct}%`;
  }
  const amount = formatInrFromPaise(item.flatAmountPaise ?? 0);
  if (item.serviceCode === 'webinar_conduct') return `${amount} per webinar`;
  return item.gstApplicable ? `${amount} + GST` : amount;
}
