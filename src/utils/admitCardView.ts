// Admit Cards screen: pure helpers (no React). The server (GET /api/center/admit-cards/search) filters, pages
// and counts; release is an ELTNOY Super Admin decision (D-02 / A-06). Only stored states are shown.

export type AdmitTab = 'all' | 'eligible' | 'unverified' | 'draft' | 'held' | 'released' | 'revoked' | 'rejected';

export interface AdmitCounts {
  applications: number; verified: number; eligible: number; unverified: number; rejected: number;
  drafts: number; held: number; released: number; revoked: number;
}

export interface AdmitRow {
  application_id: string; application_number: string; candidate_name: string; review_status: string; payment_status: string; applied_at: string;
  card_id: string | null; roll_number: string | null; center_code: string | null; center_name: string | null; seat_number: string | null;
  card_exam_date: string | null; card_exam_time: string | null; release_status: 'generated' | 'released' | 'revoked' | null;
  generated_at: string | null; released_at: string | null;
}

export const ADMIT_TABS: ReadonlyArray<{ key: AdmitTab; label: string; count: (c: AdmitCounts) => number; hideWhenEmpty?: boolean }> = [
  { key: 'all', label: 'All applications', count: (c) => c.applications },
  { key: 'eligible', label: 'Eligible for generation', count: (c) => c.eligible },
  { key: 'draft', label: 'Draft admit cards', count: (c) => c.drafts },
  { key: 'held', label: 'Held drafts', count: (c) => c.held, hideWhenEmpty: true },
  { key: 'released', label: 'Released by ELTNOY', count: (c) => c.released },
  { key: 'revoked', label: 'Revoked', count: (c) => c.revoked, hideWhenEmpty: true },
  { key: 'unverified', label: 'Not yet verified', count: (c) => c.unverified },
  { key: 'rejected', label: 'Not eligible', count: (c) => c.rejected },
];

export function admitSearchPath(state: { examId: string; tab: AdmitTab; search: string; page: number; pageSize: number }): string {
  const params = new URLSearchParams({ examId: state.examId });
  if (state.tab !== 'all') params.set('tab', state.tab);
  const search = state.search.trim().slice(0, 100);
  if (search) params.set('search', search);
  if (state.page > 1) params.set('page', String(state.page));
  if (state.pageSize !== 10) params.set('pageSize', String(state.pageSize));
  return `/api/center/admit-cards/search?${params.toString()}`;
}

/** The admit card's state for this application, in the Institute's words. */
export function cardStatus(row: Pick<AdmitRow, 'card_id' | 'release_status' | 'review_status'>): { label: string; tone: 'green' | 'amber' | 'blue' | 'red' | 'slate' } {
  if (!row.card_id) {
    if (row.review_status === 'verified') return { label: 'Not generated', tone: 'amber' };
    if (row.review_status === 'rejected') return { label: 'Not eligible', tone: 'red' };
    return { label: 'Waiting for verification', tone: 'slate' };
  }
  if (row.release_status === 'released') return { label: 'Released by ELTNOY', tone: 'green' };
  if (row.release_status === 'revoked') return { label: 'Revoked by ELTNOY', tone: 'red' };
  if (row.review_status !== 'verified') return { label: 'Draft held: application no longer verified', tone: 'red' };
  return { label: 'Draft · awaiting ELTNOY release', tone: 'blue' };
}

/** Eligibility for a card follows the application review: only verified applications get one. */
export function eligibility(reviewStatus: string): { label: string; tone: 'green' | 'red' | 'amber' } {
  if (reviewStatus === 'verified') return { label: 'Eligible', tone: 'green' };
  if (reviewStatus === 'rejected') return { label: 'Not eligible', tone: 'red' };
  return { label: 'Pending verification', tone: 'amber' };
}

/** ELTNOY releases drafts only after it approves the examination (OFFICIAL_EXAM_STATES on the server). */
export function releaseNote(examStatus: string): string {
  if (['approved', 'published', 'registration_open', 'closed'].includes(examStatus)) {
    return 'Drafts are in ELTNOY’s release queue. ELTNOY releases them to candidates; your organisation cannot.';
  }
  if (['cancelled', 'archived'].includes(examStatus)) return 'This examination is closed. No admit cards can be generated or released.';
  return 'ELTNOY can release drafts only after it approves this examination. Until then, drafts stay with your organisation.';
}

/** "10:00" → "10:00 AM IST". */
export function examTimeLabel(time: string | null | undefined): string {
  if (!time || !/^\d{2}:\d{2}$/.test(time)) return '—';
  const [hours, minutes] = time.split(':').map(Number);
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${String(hour12).padStart(2, '0')}:${String(minutes).padStart(2, '0')} ${suffix} IST`;
}
