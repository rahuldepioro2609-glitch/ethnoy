export const DOC_UTILITY_ANNUAL_FEE_INR = 300;
export const DOC_UTILITY_ANNUAL_FEE_PAISE = 30_000;
export const DOC_UTILITY_VALIDITY_DAYS = 365;
export const DOC_UTILITY_HALF_YEAR_FEE_INR = 199;
export const DOC_UTILITY_HALF_YEAR_FEE_PAISE = 19_900;
export const DOC_UTILITY_HALF_YEAR_DAYS = 180;
export const DOC_UTILITY_MAX_FILE_BYTES = 12 * 1024 * 1024;
export const DOC_UTILITY_MAX_BATCH_FILES = 15;

// Credit & GST monetization constants
export const DOC_UTILITY_FREE_FILES = 5;
export const DOC_UTILITY_CREDIT_PRICE_INR = 1;
export const DOC_UTILITY_CREDITS_PER_FILE = 1.5;
export const DOC_UTILITY_GST_RATE = 0.18;
export const DOC_UTILITY_YEARLY_UNLIMITED_INR = 2000;

export type DocUtilityPlanId =
  | 'credits_300'
  | 'credits_600'
  | 'credits_900'
  | 'unlimited_yearly'
  | '6_months'
  | '1_year';

export type DocUtilityPlanKind = 'credits' | 'unlimited';

export interface DocUtilityGstBreakdown {
  subtotalInr: number;
  gstRate: number;
  gstInr: number;
  totalInr: number;
  totalPaise: number;
}

export function computeDocUtilityGstBreakdown(subtotalInr: number): DocUtilityGstBreakdown {
  const safeSubtotal = Math.max(0, Math.round(subtotalInr));
  const gstInr = Math.round(safeSubtotal * DOC_UTILITY_GST_RATE);
  const totalInr = safeSubtotal + gstInr;
  return {
    subtotalInr: safeSubtotal,
    gstRate: DOC_UTILITY_GST_RATE,
    gstInr,
    totalInr,
    totalPaise: totalInr * 100,
  };
}

export interface DocUtilityPlanSpec {
  id: DocUtilityPlanId;
  kind: DocUtilityPlanKind;
  label: string;
  shortLabel: string;
  credits: number;
  subtotalInr: number;
  gstInr: number;
  totalInr: number;
  totalPaise: number;
  /** Legacy alias for totalInr (GST-inclusive payable amount). */
  feeInr: number;
  /** Legacy alias for totalPaise (GST-inclusive payable amount in paise). */
  feePaise: number;
  validityDays: number;
  badge?: string;
}

function makePlan(
  id: DocUtilityPlanId,
  kind: DocUtilityPlanKind,
  label: string,
  shortLabel: string,
  credits: number,
  subtotalInr: number,
  validityDays: number,
  options?: { badge?: string; applyGst?: boolean },
): DocUtilityPlanSpec {
  const applyGst = options?.applyGst ?? true;
  const gst = applyGst
    ? computeDocUtilityGstBreakdown(subtotalInr)
    : {
        subtotalInr,
        gstRate: 0,
        gstInr: 0,
        totalInr: subtotalInr,
        totalPaise: subtotalInr * 100,
      };
  return {
    id,
    kind,
    label,
    shortLabel,
    credits,
    subtotalInr: gst.subtotalInr,
    gstInr: gst.gstInr,
    totalInr: gst.totalInr,
    totalPaise: gst.totalPaise,
    feeInr: gst.totalInr,
    feePaise: gst.totalPaise,
    validityDays,
    ...(options?.badge ? { badge: options.badge } : {}),
  };
}

export const DOC_UTILITY_PLANS: Record<DocUtilityPlanId, DocUtilityPlanSpec> = {
  credits_300: makePlan(
    'credits_300',
    'credits',
    '300 Credits Pack (200 Files)',
    '300 Credits',
    300,
    300,
    0,
  ),
  credits_600: makePlan(
    'credits_600',
    'credits',
    '600 Credits Pack (400 Files)',
    '600 Credits',
    600,
    600,
    0,
    { badge: 'Popular' },
  ),
  credits_900: makePlan(
    'credits_900',
    'credits',
    '900 Credits Pack (600 Files)',
    '900 Credits',
    900,
    900,
    0,
  ),
  unlimited_yearly: makePlan(
    'unlimited_yearly',
    'unlimited',
    '1 Year Unlimited Access',
    'Yearly Unlimited',
    0,
    DOC_UTILITY_YEARLY_UNLIMITED_INR,
    DOC_UTILITY_VALIDITY_DAYS,
    { badge: 'Best Value' },
  ),
  // Legacy plans preserved for backward compatibility with existing DB records
  '6_months': makePlan(
    '6_months',
    'unlimited',
    '6 Months One-Time Pack (Legacy)',
    '6 Months',
    0,
    DOC_UTILITY_HALF_YEAR_FEE_INR,
    DOC_UTILITY_HALF_YEAR_DAYS,
    { applyGst: false },
  ),
  '1_year': makePlan(
    '1_year',
    'unlimited',
    '1 Year One-Time Pack (Legacy)',
    '1 Year',
    0,
    DOC_UTILITY_ANNUAL_FEE_INR,
    DOC_UTILITY_VALIDITY_DAYS,
    { applyGst: false },
  ),
};

export const DOC_UTILITY_PURCHASE_PLAN_IDS: DocUtilityPlanId[] = [
  'credits_300',
  'credits_600',
  'credits_900',
  'unlimited_yearly',
];

export type DocUtilityPackStatus =
  | 'inactive'
  | 'pending_verification'
  | 'active'
  | 'expired'
  | 'rejected';

export type DocUtilityConversionKind =
  | 'images_to_pdf'
  | 'pdf_to_jpg'
  | 'docx_to_pdf'
  | 'pdf_to_docx'
  | 'merge_pdf'
  | 'image_convert'
  | 'text_to_pdf'
  | 'text_to_docx';

export interface DocUtilityHistoryItem {
  id: string;
  kind: DocUtilityConversionKind;
  inputName: string;
  outputName: string;
  outputBytes: number;
  at: string;
}

export interface DocUtilityPendingPurchase {
  planId: DocUtilityPlanId;
  subtotalInr: number;
  gstInr: number;
  totalInr: number;
  totalPaise: number;
  credits: number;
  validityDays: number;
  utrNumber: string;
  payerName: string;
  paymentDate: string;
  submittedAt: string;
  requisitionFormUrl?: string | null;
}

export interface DocUtilityPackRecord {
  status: DocUtilityPackStatus;
  planId?: DocUtilityPlanId;
  validityDays?: number;
  feePaise: number;
  utrNumber: string | null;
  payerName: string | null;
  paymentDate: string | null;
  submittedAt: string | null;
  activatedAt: string | null;
  expiresAt: string | null;
  decisionNote: string;
  totalConversions: number;
  recentHistory: DocUtilityHistoryItem[];
  trialActivated?: boolean;
  freeFilesUsed?: number;
  creditsBalance?: number;
  unlimitedExpiresAt?: string | null;
  pendingPurchase?: DocUtilityPendingPurchase | null;
  requisitionFormUrl?: string | null;
}

export interface ResolvedDocUtilityPack extends DocUtilityPackRecord {
  planId: DocUtilityPlanId;
  validityDays: number;
  feeInr: number;
  isActive: boolean;
  daysRemaining: number;
  trialActivated: boolean;
  freeFilesTotal: number;
  freeFilesUsed: number;
  freeFilesRemaining: number;
  creditsBalance: number;
  creditPriceInr: number;
  creditsPerFile: number;
  gstRate: number;
  isUnlimitedActive: boolean;
  unlimitedExpiresAt: string | null;
  canConvert: boolean;
  needsCreditPurchase: boolean;
  pendingPurchase: DocUtilityPendingPurchase | null;
  requisitionFormUrl: string | null;
}

export const DOC_UTILITY_TOOL_META: Array<{
  kind: DocUtilityConversionKind;
  label: string;
  shortLabel: string;
  description: string;
  accept: string;
  multiple: boolean;
  outputExt: '.pdf' | '.docx' | '.jpg' | '.png';
}> = [
  {
    kind: 'images_to_pdf',
    label: 'JPG / PNG to PDF',
    shortLabel: 'JPG → PDF',
    description: 'Combine up to 15 JPG or PNG photos, IDs, or scanned pages into one neat A4 PDF.',
    accept: 'image/jpeg,image/png,.jpg,.jpeg,.png',
    multiple: true,
    outputExt: '.pdf',
  },
  {
    kind: 'pdf_to_jpg',
    label: 'PDF to JPG',
    shortLabel: 'PDF → JPG',
    description: 'Convert PDF pages or embedded scans into crisp, downloadable JPG images.',
    accept: '.pdf,application/pdf',
    multiple: false,
    outputExt: '.jpg',
  },
  {
    kind: 'docx_to_pdf',
    label: 'Word to PDF',
    shortLabel: 'Word → PDF',
    description: 'Convert Microsoft Word (.docx) letters, notices, and reports into clean A4 PDF files.',
    accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    multiple: false,
    outputExt: '.pdf',
  },
  {
    kind: 'pdf_to_docx',
    label: 'PDF to Word',
    shortLabel: 'PDF → Word',
    description: 'Extract editable text and paragraphs from a PDF into a standard Word (.docx) document.',
    accept: '.pdf,application/pdf',
    multiple: false,
    outputExt: '.docx',
  },
  {
    kind: 'merge_pdf',
    label: 'Merge PDFs',
    shortLabel: 'Merge PDF',
    description: 'Combine multiple PDF documents into a single merged PDF bundle.',
    accept: '.pdf,application/pdf',
    multiple: true,
    outputExt: '.pdf',
  },
  {
    kind: 'image_convert',
    label: 'Image Converter & Compressor',
    shortLabel: 'JPG ↔ PNG',
    description: 'Convert between JPG, PNG, and WebP and compress photo size for forms & portals.',
    accept: 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp',
    multiple: false,
    outputExt: '.jpg',
  },
  {
    kind: 'text_to_pdf',
    label: 'Text / Notice to PDF',
    shortLabel: 'Text → PDF',
    description: 'Turn typed circulars, official letters, or CSR notes into a formatted A4 PDF.',
    accept: '',
    multiple: false,
    outputExt: '.pdf',
  },
  {
    kind: 'text_to_docx',
    label: 'Text / Notice to Word',
    shortLabel: 'Text → Word',
    description: 'Turn typed circulars, official letters, or notes into an editable Word (.docx) file.',
    accept: '',
    multiple: false,
    outputExt: '.docx',
  },
];

const VALID_STATUSES = new Set<DocUtilityPackStatus>([
  'inactive',
  'pending_verification',
  'active',
  'expired',
  'rejected',
]);

const VALID_PLAN_IDS = new Set<DocUtilityPlanId>([
  'credits_300',
  'credits_600',
  'credits_900',
  'unlimited_yearly',
  '6_months',
  '1_year',
]);

const VALID_KINDS = new Set<DocUtilityConversionKind>([
  'images_to_pdf',
  'pdf_to_jpg',
  'docx_to_pdf',
  'pdf_to_docx',
  'merge_pdf',
  'image_convert',
  'text_to_pdf',
  'text_to_docx',
]);

export function isValidDocUtilityKind(value: unknown): value is DocUtilityConversionKind {
  return typeof value === 'string' && VALID_KINDS.has(value as DocUtilityConversionKind);
}

function strOrNull(value: unknown, maxLen = 160): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
}

function roundCredits(value: number): number {
  return Math.max(0, Math.round(value * 100) / 100);
}

function parsePendingPurchase(raw: unknown): DocUtilityPendingPurchase | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const p = raw as Record<string, unknown>;
  const planId: DocUtilityPlanId = VALID_PLAN_IDS.has(p.planId as DocUtilityPlanId)
    ? (p.planId as DocUtilityPlanId)
    : 'credits_300';
  const plan = DOC_UTILITY_PLANS[planId];
  const utrNumber = strOrNull(p.utrNumber, 64);
  const payerName = strOrNull(p.payerName, 120);
  const paymentDate = strOrNull(p.paymentDate, 32);
  const submittedAt = strOrNull(p.submittedAt, 64);
  if (!utrNumber || !payerName || !paymentDate || !submittedAt) return null;
  const subtotalInr = typeof p.subtotalInr === 'number' && Number.isFinite(p.subtotalInr) && p.subtotalInr >= 0
    ? Math.round(p.subtotalInr)
    : plan.subtotalInr;
  const gstInr = typeof p.gstInr === 'number' && Number.isFinite(p.gstInr) && p.gstInr >= 0
    ? Math.round(p.gstInr)
    : plan.gstInr;
  const totalInr = typeof p.totalInr === 'number' && Number.isFinite(p.totalInr) && p.totalInr >= 0
    ? Math.round(p.totalInr)
    : subtotalInr + gstInr;
  const totalPaise = typeof p.totalPaise === 'number' && Number.isFinite(p.totalPaise) && p.totalPaise >= 0
    ? Math.round(p.totalPaise)
    : totalInr * 100;
  return {
    planId,
    subtotalInr,
    gstInr,
    totalInr,
    totalPaise,
    credits: typeof p.credits === 'number' && Number.isFinite(p.credits) && p.credits >= 0
      ? Math.round(p.credits)
      : plan.credits,
    validityDays: typeof p.validityDays === 'number' && Number.isFinite(p.validityDays) && p.validityDays >= 0
      ? Math.round(p.validityDays)
      : plan.validityDays,
    utrNumber,
    payerName,
    paymentDate,
    submittedAt,
    requisitionFormUrl: strOrNull(p.requisitionFormUrl, 300),
  };
}

export function resolveDocUtilityPack(
  raw: unknown,
  now: Date = new Date(),
): ResolvedDocUtilityPack {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};

  let status: DocUtilityPackStatus = VALID_STATUSES.has(obj.status as DocUtilityPackStatus)
    ? (obj.status as DocUtilityPackStatus)
    : 'inactive';

  const planId: DocUtilityPlanId = VALID_PLAN_IDS.has(obj.planId as DocUtilityPlanId)
    ? (obj.planId as DocUtilityPlanId)
    : 'credits_300';
  const planSpec = DOC_UTILITY_PLANS[planId];

  const feePaise = typeof obj.feePaise === 'number' && Number.isFinite(obj.feePaise) && obj.feePaise >= 0
    ? Math.round(obj.feePaise)
    : planSpec.totalPaise;

  const validityDays = typeof obj.validityDays === 'number' && Number.isFinite(obj.validityDays) && obj.validityDays >= 0
    ? Math.round(obj.validityDays)
    : planSpec.validityDays;

  const activatedAt = strOrNull(obj.activatedAt, 64);
  const expiresAt = strOrNull(obj.expiresAt, 64);
  const rawUnlimitedExpiresAt = strOrNull(obj.unlimitedExpiresAt, 64);
  const effectiveUnlimitedExpiry = rawUnlimitedExpiresAt ?? (status === 'active' && expiresAt ? expiresAt : null);

  const nowMs = now.getTime();
  let daysRemaining = 0;
  let isUnlimitedActive = false;

  if (effectiveUnlimitedExpiry) {
    const expMs = Date.parse(effectiveUnlimitedExpiry);
    if (Number.isFinite(expMs)) {
      if (expMs > nowMs && status !== 'inactive' && status !== 'rejected') {
        isUnlimitedActive = true;
        daysRemaining = Math.max(1, Math.ceil((expMs - nowMs) / 86_400_000));
      } else if (status === 'active' && !obj.trialActivated && !(typeof obj.creditsBalance === 'number' && obj.creditsBalance >= DOC_UTILITY_CREDITS_PER_FILE)) {
        status = 'expired';
        daysRemaining = 0;
      }
    }
  }

  const rawHistory = Array.isArray(obj.recentHistory) ? obj.recentHistory : [];
  const recentHistory: DocUtilityHistoryItem[] = rawHistory
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      id: strOrNull(item.id, 64) ?? '',
      kind: VALID_KINDS.has(item.kind as DocUtilityConversionKind)
        ? (item.kind as DocUtilityConversionKind)
        : 'docx_to_pdf',
      inputName: strOrNull(item.inputName, 160) ?? 'document',
      outputName: strOrNull(item.outputName, 160) ?? 'converted',
      outputBytes: typeof item.outputBytes === 'number' && Number.isFinite(item.outputBytes) && item.outputBytes >= 0
        ? Math.round(item.outputBytes)
        : 0,
      at: strOrNull(item.at, 64) ?? '',
    }))
    .filter((item) => item.id && item.at)
    .slice(0, 20);

  const totalConversions = typeof obj.totalConversions === 'number' && Number.isFinite(obj.totalConversions) && obj.totalConversions >= 0
    ? Math.floor(obj.totalConversions)
    : recentHistory.length;

  const creditsBalance = typeof obj.creditsBalance === 'number' && Number.isFinite(obj.creditsBalance) && obj.creditsBalance >= 0
    ? roundCredits(obj.creditsBalance)
    : 0;

  const freeFilesUsed = typeof obj.freeFilesUsed === 'number' && Number.isFinite(obj.freeFilesUsed) && obj.freeFilesUsed >= 0
    ? Math.min(DOC_UTILITY_FREE_FILES, Math.floor(obj.freeFilesUsed))
    : 0;

  // Legacy active records automatically count as trialActivated
  const trialActivated = Boolean(obj.trialActivated) || isUnlimitedActive || (status === 'active' && creditsBalance > 0);
  const freeFilesRemaining = Math.max(0, DOC_UTILITY_FREE_FILES - freeFilesUsed);
  const pendingPurchase = parsePendingPurchase(obj.pendingPurchase);

  const canConvert = isUnlimitedActive
    || (trialActivated && freeFilesRemaining > 0)
    || creditsBalance >= DOC_UTILITY_CREDITS_PER_FILE;

  const needsCreditPurchase = trialActivated
    && !isUnlimitedActive
    && freeFilesRemaining === 0
    && creditsBalance < DOC_UTILITY_CREDITS_PER_FILE;

  const isActive = isUnlimitedActive || trialActivated || creditsBalance >= DOC_UTILITY_CREDITS_PER_FILE;

  if (isActive && status === 'inactive') {
    status = 'active';
  }

  return {
    status,
    planId,
    validityDays,
    feePaise,
    feeInr: Math.round(feePaise / 100),
    utrNumber: strOrNull(obj.utrNumber, 64),
    payerName: strOrNull(obj.payerName, 120),
    paymentDate: strOrNull(obj.paymentDate, 32),
    submittedAt: strOrNull(obj.submittedAt, 64),
    activatedAt,
    expiresAt: effectiveUnlimitedExpiry ?? expiresAt,
    decisionNote: typeof obj.decisionNote === 'string' ? obj.decisionNote.trim().slice(0, 300) : '',
    totalConversions,
    recentHistory,
    isActive,
    daysRemaining,
    trialActivated,
    freeFilesTotal: DOC_UTILITY_FREE_FILES,
    freeFilesUsed,
    freeFilesRemaining,
    creditsBalance,
    creditPriceInr: DOC_UTILITY_CREDIT_PRICE_INR,
    creditsPerFile: DOC_UTILITY_CREDITS_PER_FILE,
    gstRate: DOC_UTILITY_GST_RATE,
    isUnlimitedActive,
    unlimitedExpiresAt: isUnlimitedActive ? effectiveUnlimitedExpiry : null,
    canConvert,
    needsCreditPurchase,
    pendingPurchase,
    requisitionFormUrl: strOrNull(obj.requisitionFormUrl, 300),
  };
}

export function computeDocUtilityExpiryIso(
  from: Date = new Date(),
  validityDays: number = DOC_UTILITY_VALIDITY_DAYS,
): string {
  return new Date(from.getTime() + validityDays * 86_400_000).toISOString();
}
