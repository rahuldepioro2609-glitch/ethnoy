// Settings & Support: response types and browser-side file helpers. Files go to the existing private document
// store (/api/center/documents) and support attachment routes; nothing is kept in the browser.
import type { DocumentStatus } from '../../../utils/instituteSettings';

export interface DocumentCardData {
  category: string; documentId: string | null; status: DocumentStatus; versionCount: number;
  current: { versionId: string; version: number; mediaType: string; sizeBytes: number; uploadedAt: string | null } | null;
  validTill: string | null; decidedAt: string | null; rejectionReason: string | null;
}
export interface CertificateRow { id: string; code: string; status: 'valid' | 'revoked' | 'expired'; issuedAt: string | null; validTill: string | null; revokedAt: string | null; revokeReason: string | null }
export interface ComplianceItem { category: string; status: string; validTill: string | null; lastVerified: string | null; reason: string | null }
export interface SettingsOverview {
  today: string;
  institute: {
    id: string; loginId: string; name: string; accountStatus: string; registrationNumber: string; registeredAddress: string; website: string; contactEmail: string;
    registeredAt: string | null; instituteType: string; recognitionAuthority: string; registrationDate: string | null; authorizedPersonName: string;
    authorizedPersonDesignation: string; identityUpdatedAt: string | null;
  };
  contacts: { mobile: { destination: string | null; verified: boolean }; email: { destination: string | null; verified: boolean } };
  verification: { status: string; decidedAt: string | null; verifiedAt: string | null; verificationId: string | null; timeline: Array<{ key: string; label: string; at: string | null; done: boolean }> };
  documents: DocumentCardData[]; identityAssets: DocumentCardData[]; certificates: CertificateRow[];
  compliance: { overall: 'compliant' | 'action_required' | 'in_progress' | 'not_assessed'; items: ComplianceItem[] };
  latestChange: { id: string; status: string; createdAt: string | null; reviewedAt: string | null; fields: Record<string, unknown> } | null;
  uploads: { enabled: boolean; replacementEnabled: boolean; maxBytes: number | null; allowedMediaTypes: string[]; attachmentsEnabled: boolean };
}
export interface TicketRow { id: string; code: string; category: string; subject: string; priority: string; status: string; createdAt: string | null; updatedAt: string | null; replyCount?: number; lastReplySide?: string | null; description?: string; instituteName?: string; instituteId?: string; instituteLoginId?: string }
export interface TicketMessage { id: string; kind: string; side: string; body: string; statusAfter: string | null; createdAt: string | null }
export interface TicketAttachment { id: string; side: string; mediaType: string; sizeBytes: number; createdAt: string | null }
export interface TicketDetail { ticket: TicketRow; messages: TicketMessage[]; attachments: TicketAttachment[] }
export interface SupportResources { supportEmail: string; supportPhone: string; faqUrl: string; guidesUrl: string; videosUrl: string; updatedAt: string | null }

/** Sends a file as application/octet-stream (the server checks its real type and size). */
export function uploadFile(endpoint: string, method: 'POST' | 'PUT', file: File, onProgress?: (percent: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open(method, endpoint);
    request.withCredentials = true;
    request.setRequestHeader('Content-Type', 'application/octet-stream');
    request.upload.onprogress = (event) => { if (event.lengthComputable && onProgress) onProgress(Math.round((event.loaded / event.total) * 100)); };
    request.onerror = () => reject(new Error('The file could not reach the server.'));
    request.onload = () => {
      if (request.status >= 200 && request.status < 300) { resolve(); return; }
      let message = `Upload failed (${request.status}).`;
      try { const reply = JSON.parse(request.responseText) as { error?: string }; if (reply.error) message = reply.error; } catch { /* keep the status message */ }
      reject(new Error(message));
    };
    request.send(file);
  });
}

/** Fetches a private file and opens it in a new tab (view) or saves it (download). */
export async function openStoredFile(endpoint: string, expectedType: string, fileName: string, mode: 'view' | 'download'): Promise<void> {
  const response = await fetch(endpoint, { credentials: 'same-origin' });
  if (!response.ok) {
    let message = `The file could not be opened (${response.status}).`;
    try { const reply = await response.json() as { error?: string }; if (reply.error) message = reply.error; } catch { /* keep the status message */ }
    throw new Error(message);
  }
  const blob = await response.blob();
  if (blob.type !== expectedType) throw new Error('The file type did not match its record.');
  const url = URL.createObjectURL(blob);
  if (mode === 'view') {
    window.open(url, '_blank', 'noopener,noreferrer');
  } else {
    const link = document.createElement('a');
    link.href = url; link.download = fileName; document.body.appendChild(link); link.click(); link.remove();
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export const ACCEPT_DOCUMENTS = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';
export const ACCEPT_IMAGES = '.jpg,.jpeg,.png,image/jpeg,image/png';
