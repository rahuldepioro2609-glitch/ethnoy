// Institute Settings & Support: shared rules (no React), used by the server and the screens.
import { IDENTITY_ASSET_CATEGORIES, WORKSPACE_DOCUMENT_CATEGORIES } from './institutionDocuments.js';

export const DOCUMENT_HINTS: Readonly<Record<string, string>> = Object.freeze({
  'Registration Certificate': 'Organisation registration or incorporation certificate.',
  'Institution Recognition Certificate': 'Recognition of the organisation by the competent authority.',
  'Address Proof': 'Organisation address proof (electricity bill, rent agreement, etc.).',
  'Authorized Person’s ID Proof': 'ID proof of the authorized signatory or head of the organisation.',
  'Affiliation / Recognition Certificate': 'Affiliation or recognition from the competent authority.',
  'PAN Card': 'Permanent Account Number (PAN) of the organisation.',
  'Institute Logo': 'Square logo, PNG or JPG.',
  'Seal / Stamp': 'Official seal or stamp, PNG or JPG.',
  'Digital Signature': 'Signature of the authorized person, PNG or JPG.',
});
export { IDENTITY_ASSET_CATEGORIES, WORKSPACE_DOCUMENT_CATEGORIES };

export const DOCUMENT_STATUSES = ['not_uploaded', 'submitted', 'under_review', 'verified', 'rejected', 'expired'] as const;
export type DocumentStatus = typeof DOCUMENT_STATUSES[number];
export const DOCUMENT_STATUS_LABEL: Readonly<Record<DocumentStatus, string>> = Object.freeze({
  not_uploaded: 'Not Uploaded', submitted: 'Submitted', under_review: 'Under Review', verified: 'Verified', rejected: 'Rejected', expired: 'Expired',
});
export const DOCUMENT_DECISIONS = ['under_review', 'verified', 'rejected'] as const;
export type DocumentDecision = typeof DOCUMENT_DECISIONS[number];

/** Today's date in India (YYYY-MM-DD); validity dates are calendar dates in IST. */
export function istToday(now: Date = new Date()): string {
  return new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}
const dateOnly = (value: unknown): string | null => {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return new Date(value.getTime() + 330 * 60_000).toISOString().slice(0, 10);
  return String(value).slice(0, 10);
};

/** Status of one document from its latest version's latest decision. */
export function documentStatus(hasVersion: boolean, decision: { decision: unknown; validTill?: unknown } | null, today: string): DocumentStatus {
  if (!hasVersion) return 'not_uploaded';
  if (!decision || !decision.decision) return 'submitted';
  if (decision.decision === 'verified') {
    const till = dateOnly(decision.validTill);
    return till && till < today ? 'expired' : 'verified';
  }
  return decision.decision === 'rejected' ? 'rejected' : 'under_review';
}

/** Which decisions a Super Admin may record on a version, given its current decision (null = none yet). */
export function allowedDocumentDecisions(current: string | null): DocumentDecision[] {
  if (!current) return ['under_review', 'verified', 'rejected'];
  if (current === 'under_review') return ['verified', 'rejected'];
  return [];
}

export const COMPLIANCE_CATEGORIES = [
  { key: 'institute_registration', label: 'Organisation Registration Compliance' },
  { key: 'affiliation_recognition', label: 'Affiliation / Recognition Approval' },
  { key: 'examination_conduct', label: 'Examination Conduct Approval' },
  { key: 'data_privacy', label: 'Data & Privacy Compliance' },
  { key: 'security_access', label: 'Security & Access Compliance' },
  { key: 'financial_payment', label: 'Financial / Payment Compliance' },
] as const;
export type ComplianceCategory = typeof COMPLIANCE_CATEGORIES[number]['key'];
export const COMPLIANCE_CATEGORY_KEYS = COMPLIANCE_CATEGORIES.map((c) => c.key) as ComplianceCategory[];
export const COMPLIANCE_STATUSES = ['compliant', 'pending', 'under_review', 'approved', 'rejected', 'expired'] as const;
export type ComplianceStatus = typeof COMPLIANCE_STATUSES[number];
export const COMPLIANCE_STATUS_LABEL: Readonly<Record<string, string>> = Object.freeze({
  compliant: 'Compliant', pending: 'Pending', under_review: 'Under Review', approved: 'Approved', rejected: 'Rejected', expired: 'Expired', not_assessed: 'Not assessed',
});

/** Current status of a compliance record: a compliant / approved record past its valid-till date is expired. */
export function complianceStatus(record: { status: unknown; validTill?: unknown } | null, today: string): ComplianceStatus | 'not_assessed' {
  if (!record) return 'not_assessed';
  const status = String(record.status) as ComplianceStatus;
  const till = dateOnly(record.validTill);
  if ((status === 'compliant' || status === 'approved') && till && till < today) return 'expired';
  return status;
}

export type OverallCompliance = 'compliant' | 'action_required' | 'in_progress' | 'not_assessed';
export const OVERALL_COMPLIANCE_LABEL: Readonly<Record<OverallCompliance, string>> = Object.freeze({
  compliant: 'Compliant', action_required: 'Action required', in_progress: 'In progress', not_assessed: 'Not assessed',
});
/** Overall: compliant only when every category is compliant or approved; any rejected or expired needs action. */
export function overallCompliance(statuses: ReadonlyArray<ComplianceStatus | 'not_assessed'>): OverallCompliance {
  if (statuses.every((s) => s === 'not_assessed')) return 'not_assessed';
  if (statuses.some((s) => s === 'rejected' || s === 'expired')) return 'action_required';
  if (statuses.every((s) => s === 'compliant' || s === 'approved')) return 'compliant';
  return 'in_progress';
}

export type CertificateStatus = 'valid' | 'revoked' | 'expired';
export function certificateStatus(row: { status: unknown; validTill: unknown }, today: string): CertificateStatus {
  if (row.status === 'revoked') return 'revoked';
  const till = dateOnly(row.validTill);
  return till && till < today ? 'expired' : 'valid';
}
export const CERTIFICATE_CODE_PATTERN = /^ELT-CERT-[0-9]{4}-[0-9A-F]{10}$/;

export const TICKET_STATUSES = ['open', 'in_progress', 'waiting_for_institute', 'resolved', 'closed'] as const;
export type TicketStatus = typeof TICKET_STATUSES[number];
export const TICKET_STATUS_LABEL: Readonly<Record<TicketStatus, string>> = Object.freeze({
  open: 'Open', in_progress: 'In Progress', waiting_for_institute: 'Waiting for Organisation', resolved: 'Resolved', closed: 'Closed',
});
export const TICKET_CATEGORIES = ['Verification', 'Documents', 'Certificates', 'Payment', 'Access', 'Examination', 'Technical', 'Compliance', 'Other'] as const;
/** Institutes choose low, medium or high; "critical" is set only by ELTNOY support. */
export const INSTITUTE_TICKET_PRIORITIES = ['low', 'medium', 'high'] as const;
export const TICKET_PRIORITIES = ['low', 'medium', 'high', 'critical'] as const;
/** Status after an Institute reply: a waiting or resolved ticket reopens; others keep their status. */
export function statusAfterInstituteReply(current: TicketStatus): TicketStatus {
  return current === 'waiting_for_institute' || current === 'resolved' ? 'open' : current;
}
export const MAX_TICKET_ATTACHMENTS = 5;
export const SUPPORT_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;
