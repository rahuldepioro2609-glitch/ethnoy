// Institute Settings & Support: pure screen helpers (no React). Rules live in src/utils/instituteSettings.ts
// and on the server (server/instituteSettings.ts).
import type { DocumentStatus } from './instituteSettings';

export type Tone = 'green' | 'amber' | 'red' | 'slate' | 'blue';
export const DOCUMENT_TONE: Readonly<Record<DocumentStatus, Tone>> = Object.freeze({
  not_uploaded: 'slate', submitted: 'blue', under_review: 'amber', verified: 'green', rejected: 'red', expired: 'red',
});
export const COMPLIANCE_TONE: Readonly<Record<string, Tone>> = Object.freeze({
  compliant: 'green', approved: 'green', pending: 'amber', under_review: 'amber', rejected: 'red', expired: 'red', not_assessed: 'slate',
});
export const TICKET_TONE: Readonly<Record<string, Tone>> = Object.freeze({
  open: 'blue', in_progress: 'amber', waiting_for_institute: 'red', resolved: 'green', closed: 'slate',
});
export const VERIFICATION_LABEL: Readonly<Record<string, string>> = Object.freeze({
  verified: 'Verified', pending: 'Pending verification', rejected: 'Verification rejected', suspended: 'Suspended',
});
export const VERIFICATION_TONE: Readonly<Record<string, Tone>> = Object.freeze({ verified: 'green', pending: 'amber', rejected: 'red', suspended: 'red' });

export function formatBytes(value: number): string {
  if (value < 1024) return `${value} bytes`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1)} MB`;
}
export const MEDIA_LABEL: Readonly<Record<string, string>> = Object.freeze({ 'application/pdf': 'PDF', 'image/jpeg': 'JPG', 'image/png': 'PNG' });
export const extensionFor = (mediaType: string) => (mediaType === 'application/pdf' ? 'pdf' : mediaType === 'image/png' ? 'png' : 'jpg');

/** "20 Nov 2026" for a date or timestamp, in India time; "—" when absent. */
export function dateText(value: string | null | undefined): string {
  if (!value) return '—';
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00+05:30`) : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
}
export function dateTimeText(value: string | null | undefined): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' });
}

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export interface CertificateData { code: string; instituteName: string; instituteLoginId: string; issuedAt: string | null; validTill: string | null }
/** A self-contained printable certificate (no scripts, no external resources). Every value is escaped. */
export function certificateHtml(c: CertificateData, verifyUrl: string): string {
  const e = escapeHtml;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>ELTNOY Verification Certificate ${e(c.code)}</title>
<style>body{font-family:Georgia,serif;background:#f4f7f2;margin:0;padding:24px;color:#0b2e59}.c{max-width:760px;margin:auto;background:#fff;border:6px double #1f7a3a;padding:40px;text-align:center}
h1{font-size:30px;margin:8px 0}h2{font-size:24px;margin:24px 0 4px}.m{color:#334155;font-family:Arial,sans-serif;font-size:14px;line-height:1.7}.k{font-family:Arial,sans-serif;font-weight:bold;letter-spacing:.04em}
@media print{body{background:#fff;padding:0}}</style></head><body><div class="c">
<p class="k">ELTNOY EXAMINATION PORTAL</p><h1>Verification Certificate</h1>
<p class="m">This is to certify that</p><h2>${e(c.instituteName)}</h2><p class="m">Institute ID ${e(c.instituteLoginId)}</p>
<p class="m">has been verified by ELTNOY after review of its registration and supporting documents.</p>
<p class="m"><span class="k">Certificate ID:</span> ${e(c.code)}<br><span class="k">Issued on:</span> ${e(dateText(c.issuedAt))}<br><span class="k">Valid till:</span> ${e(dateText(c.validTill))}</p>
<p class="m">The current status of this certificate (valid, revoked or expired) can be checked at<br><span class="k">${e(verifyUrl)}</span></p>
</div></body></html>`;
}

export function verifyUrlFor(marketingHost: string | undefined, code: string): string {
  const host = marketingHost && /^[a-z0-9.-]+(:\d+)?$/i.test(marketingHost) ? marketingHost : 'eltnoy.com';
  return `https://${host}/verify-certificate?code=${encodeURIComponent(code)}`;
}

export interface IdentityForm {
  displayName: string; contactEmail: string; registrationNumber: string; registeredAddress: string; website: string;
  instituteType: string; recognitionAuthority: string; registrationDate: string; authorizedPersonName: string; authorizedPersonDesignation: string;
}
export function identityIssues(f: IdentityForm, today: string): string[] {
  const issues: string[] = [];
  const len = (v: string, min: number, max: number) => v.trim().length >= min && v.trim().length <= max;
  if (!len(f.displayName, 2, 150)) issues.push('Institute name: 2 to 150 characters.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.contactEmail.trim())) issues.push('Give a valid contact e-mail.');
  if (!len(f.registrationNumber, 3, 100)) issues.push('Registration number: 3 to 100 characters.');
  if (!len(f.registeredAddress, 10, 500)) issues.push('Registered address: 10 to 500 characters.');
  if (f.website.trim() && !/^https?:\/\/\S+$/.test(f.website.trim())) issues.push('Website must start with http:// or https://.');
  if (f.instituteType.trim() && !len(f.instituteType, 2, 80)) issues.push('Institute type: 2 to 80 characters.');
  if (f.recognitionAuthority.trim() && !len(f.recognitionAuthority, 2, 150)) issues.push('Recognition authority: 2 to 150 characters.');
  if (f.registrationDate && (!/^\d{4}-\d{2}-\d{2}$/.test(f.registrationDate) || f.registrationDate > today)) issues.push('Registration date must be a past date.');
  if (f.authorizedPersonName.trim() && !len(f.authorizedPersonName, 2, 120)) issues.push('Authorized person: 2 to 120 characters.');
  if (f.authorizedPersonDesignation.trim() && !len(f.authorizedPersonDesignation, 2, 120)) issues.push('Designation: 2 to 120 characters.');
  return issues;
}
/** Request body for POST /api/center/profile-changes: optional identity fields are sent only when filled. */
export function identityBody(f: IdentityForm): Record<string, string> {
  const out: Record<string, string> = {
    displayName: f.displayName.trim(), contactEmail: f.contactEmail.trim(), registrationNumber: f.registrationNumber.trim(),
    registeredAddress: f.registeredAddress.trim(), website: f.website.trim(),
  };
  for (const key of ['instituteType', 'recognitionAuthority', 'registrationDate', 'authorizedPersonName', 'authorizedPersonDesignation'] as const) {
    if (f[key].trim()) out[key] = f[key].trim();
  }
  return out;
}

export interface TicketForm { category: string; subject: string; description: string; priority: string }
export function ticketIssues(f: TicketForm): string[] {
  const issues: string[] = [];
  if (!f.category) issues.push('Choose a category.');
  if (f.subject.trim().length < 4 || f.subject.trim().length > 180) issues.push('Subject: 4 to 180 characters.');
  if (f.description.trim().length < 10 || f.description.trim().length > 4000) issues.push('Description: 10 to 4,000 characters.');
  return issues;
}
