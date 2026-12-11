export const DOC_UTILITY_ANNUAL_FEE_INR = 300;
export const DOC_UTILITY_ANNUAL_FEE_PAISE = 30_000;
export const DOC_UTILITY_VALIDITY_DAYS = 365;
export const DOC_UTILITY_MAX_FILE_BYTES = 12 * 1024 * 1024;
export const DOC_UTILITY_MAX_BATCH_FILES = 15;

export type DocUtilityPackStatus =
  | 'inactive'
  | 'pending_verification'
  | 'active'
  | 'expired'
  | 'rejected';

export type DocUtilityConversionKind =
  | 'docx_to_pdf'
  | 'pdf_to_docx'
  | 'images_to_pdf'
  | 'merge_pdf'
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

export interface DocUtilityPackRecord {
  status: DocUtilityPackStatus;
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
}

export interface ResolvedDocUtilityPack extends DocUtilityPackRecord {
  feeInr: number;
  isActive: boolean;
  daysRemaining: number;
}

export const DOC_UTILITY_TOOL_META: Array<{
  kind: DocUtilityConversionKind;
  label: string;
  shortLabel: string;
  description: string;
  accept: string;
  multiple: boolean;
  outputExt: '.pdf' | '.docx';
}> = [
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
    kind: 'images_to_pdf',
    label: 'Images to PDF',
    shortLabel: 'JPG/PNG → PDF',
    description: 'Combine up to 15 JPG or PNG photos, IDs, or scanned pages into one neat A4 PDF.',
    accept: 'image/jpeg,image/png,.jpg,.jpeg,.png',
    multiple: true,
    outputExt: '.pdf',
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

const VALID_KINDS = new Set<DocUtilityConversionKind>([
  'docx_to_pdf',
  'pdf_to_docx',
  'images_to_pdf',
  'merge_pdf',
  'text_to_pdf',
  'text_to_docx',
]);

function strOrNull(value: unknown, maxLen = 160): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : null;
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

  const feePaise = typeof obj.feePaise === 'number' && Number.isFinite(obj.feePaise) && obj.feePaise >= 0
    ? Math.round(obj.feePaise)
    : DOC_UTILITY_ANNUAL_FEE_PAISE;

  const activatedAt = strOrNull(obj.activatedAt, 64);
  const expiresAt = strOrNull(obj.expiresAt, 64);
  const nowMs = now.getTime();
  let daysRemaining = 0;

  if (status === 'active' && expiresAt) {
    const expMs = Date.parse(expiresAt);
    if (Number.isFinite(expMs)) {
      if (expMs <= nowMs) {
        status = 'expired';
        daysRemaining = 0;
      } else {
        daysRemaining = Math.max(1, Math.ceil((expMs - nowMs) / 86_400_000));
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

  return {
    status,
    feePaise,
    feeInr: Math.round(feePaise / 100),
    utrNumber: strOrNull(obj.utrNumber, 64),
    payerName: strOrNull(obj.payerName, 120),
    paymentDate: strOrNull(obj.paymentDate, 32),
    submittedAt: strOrNull(obj.submittedAt, 64),
    activatedAt,
    expiresAt,
    decisionNote: typeof obj.decisionNote === 'string' ? obj.decisionNote.trim().slice(0, 300) : '',
    totalConversions,
    recentHistory,
    isActive: status === 'active',
    daysRemaining,
  };
}

export function computeDocUtilityExpiryIso(from: Date = new Date()): string {
  return new Date(from.getTime() + DOC_UTILITY_VALIDITY_DAYS * 86_400_000).toISOString();
}
