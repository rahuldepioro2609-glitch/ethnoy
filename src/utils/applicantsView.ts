// Applicants & Verification screen: pure helpers (no React). The server (server/instituteWorkspace.ts,
// GET /api/center/applications/search) filters, pages and counts; these only build requests and format values.
import { normalizeIndianMobile } from './examConfig';

export type ReviewStatus = 'pending' | 'verified' | 'correction_requested' | 'flagged' | 'rejected';
export type StatusFilter = 'all' | ReviewStatus;
export type PaymentFilter = 'all' | 'unpaid' | 'waived';

export const REVIEW_STATUS_LABEL: Readonly<Record<ReviewStatus, string>> = Object.freeze({
  pending: 'Pending', verified: 'Verified', correction_requested: 'Returned for correction', flagged: 'Flagged', rejected: 'Rejected',
});
export const REVIEW_STATUS_TONE: Readonly<Record<ReviewStatus, string>> = Object.freeze({
  pending: 'bg-amber-50 text-amber-800 ring-amber-200',
  verified: 'bg-emerald-50 text-emerald-800 ring-emerald-200',
  correction_requested: 'bg-sky-50 text-sky-800 ring-sky-200',
  flagged: 'bg-orange-50 text-orange-800 ring-orange-200',
  rejected: 'bg-rose-50 text-rose-800 ring-rose-200',
});
/** Fee status as recorded. "Paid" never comes from an Institute; payments (F-6) are not connected. */
export const PAYMENT_LABEL: Readonly<Record<string, string>> = Object.freeze({ unpaid: 'Unpaid', waived: 'Fee waived', paid: 'Paid' });

export function reviewLabel(status: string): string {
  return status in REVIEW_STATUS_LABEL ? REVIEW_STATUS_LABEL[status as ReviewStatus] : 'Unknown';
}

export interface SearchState {
  examId: string;
  status: StatusFilter;
  payment: PaymentFilter;
  search: string;
  page: number;
  pageSize: 10 | 25 | 50;
}

export const DEFAULT_SEARCH: SearchState = Object.freeze({ examId: 'all', status: 'all', payment: 'all', search: '', page: 1, pageSize: 10 });

/** The request path for one page; only parameters the server accepts, defaults left out. */
export function searchPath(state: SearchState): string {
  const params = new URLSearchParams();
  if (state.examId !== 'all') params.set('examId', state.examId);
  if (state.status !== 'all') params.set('status', state.status);
  if (state.payment !== 'all') params.set('payment', state.payment);
  const search = state.search.trim().slice(0, 100);
  if (search) params.set('search', search);
  if (state.page > 1) params.set('page', String(state.page));
  if (state.pageSize !== 10) params.set('pageSize', String(state.pageSize));
  const query = params.toString();
  return `/api/center/applications/search${query ? `?${query}` : ''}`;
}

export function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(Math.max(0, total) / pageSize));
}

/** Page buttons: first, last, current ±1, with gaps shown as null. */
export function pageButtons(current: number, pages: number): Array<number | null> {
  if (pages <= 7) return Array.from({ length: pages }, (_, index) => index + 1);
  const wanted = new Set([1, 2, pages - 1, pages, current - 1, current, current + 1].filter((page) => page >= 1 && page <= pages));
  const sorted = [...wanted].sort((a, b) => a - b);
  const result: Array<number | null> = [];
  sorted.forEach((page, index) => {
    if (index > 0 && page - sorted[index - 1] > 1) result.push(null);
    result.push(page);
  });
  return result;
}

/** DD/MM/YYYY in India time. */
export function indianDate(value: unknown): string {
  if (typeof value !== 'string' && typeof value !== 'number' && !(value instanceof Date)) return '—';
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return '—';
  return new Date(time).toLocaleDateString('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric' });
}

/** DD/MM/YYYY, HH:MM in India time. */
export function indianDateTime(value: unknown): string {
  if (typeof value !== 'string' && typeof value !== 'number') return '—';
  const time = new Date(value).getTime();
  if (!Number.isFinite(time)) return '—';
  return new Date(time).toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
}

/** "+91 98765 43210" for a valid Indian mobile; otherwise the number as recorded. */
export function indianMobile(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return '—';
  const mobile = normalizeIndianMobile(value);
  return mobile ? `+91 ${mobile.slice(0, 5)} ${mobile.slice(5)}` : value.trim();
}

/** Readable label for a key stored in an application's form data, e.g. "father_name" → "Father name". */
export function fieldLabel(key: string): string {
  const words = key.replace(/[_-]+/g, ' ').trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : key;
}

/** Simple values recorded in form data, shown as text; nested values are summarised, never dumped. */
export function formDataEntries(value: unknown): Array<{ key: string; label: string; text: string }> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
  return Object.entries(value as Record<string, unknown>)
    .filter(([key]) => !/aadhaar|password|token|otp/i.test(key))
    .map(([key, item]) => ({
      key, label: fieldLabel(key),
      text: item === null || item === undefined || item === '' ? '—'
        : typeof item === 'object' ? (Array.isArray(item) ? `${item.length} item${item.length === 1 ? '' : 's'}` : 'Recorded')
          : String(item),
    }));
}

/** Document entries recorded with an application (names and status only; files are never linked). */
export function documentEntries(value: unknown): Array<{ name: string; status: string; uploadedAt: string }> {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (typeof item === 'string') return [{ name: item, status: 'Recorded', uploadedAt: '—' }];
    if (!item || typeof item !== 'object') return [];
    const entry = item as Record<string, unknown>;
    const name = typeof entry.name === 'string' ? entry.name : typeof entry.label === 'string' ? entry.label : 'Document';
    const status = typeof entry.status === 'string' ? fieldLabel(entry.status) : 'Recorded';
    return [{ name, status, uploadedAt: indianDate(entry.uploadedAt ?? entry.uploaded_at) }];
  });
}
