// Payments & Fees screen: pure helpers (no React). Amounts arrive from the server as paise (text for bigint);
// nothing here computes a balance the server did not send.

/** "₹2,48,500" (whole rupees) or "₹1,250.50"; "—" when the value is not a number. */
export function inr(paise: unknown): string {
  const value = typeof paise === 'string' ? Number(paise) : typeof paise === 'number' ? paise : Number.NaN;
  if (!Number.isFinite(value)) return '—';
  const rupees = value / 100;
  return `₹${rupees.toLocaleString('en-IN', { minimumFractionDigits: rupees % 1 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`;
}

/** Compact axis label: ₹4.2L, ₹1.1Cr, ₹950. */
export function inrShort(paise: number): string {
  const rupees = paise / 100;
  if (rupees >= 1e7) return `₹${(rupees / 1e7).toFixed(rupees >= 1e8 ? 0 : 1)}Cr`;
  if (rupees >= 1e5) return `₹${(rupees / 1e5).toFixed(rupees >= 1e6 ? 0 : 1)}L`;
  if (rupees >= 1e3) return `₹${(rupees / 1e3).toFixed(rupees >= 1e4 ? 0 : 1)}K`;
  return `₹${Math.round(rupees)}`;
}

/** Rupees typed by the Institute → whole paise, or null (positive, at most 2 decimals, ≤ ₹1,000 crore). */
export function rupeesToPaise(value: string): number | null {
  const text = value.trim().replace(/,/g, '');
  if (!/^\d+(?:\.\d{1,2})?$/.test(text)) return null;
  const [rupees, fraction = ''] = text.split('.');
  const paise = BigInt(rupees) * 100n + BigInt(fraction.padEnd(2, '0'));
  return paise > 0n && paise <= 1_000_000_000_000n ? Number(paise) : null;
}

export type RangePreset = '7' | '30' | '90' | '365' | 'custom';

/** India-time date (YYYY-MM-DD). */
export function istDay(time: number): string {
  return new Date(time + 5.5 * 3_600_000).toISOString().slice(0, 10);
}

export function presetRange(preset: Exclude<RangePreset, 'custom'>, now = Date.now()): { from: string; to: string } {
  const to = istDay(now);
  const from = istDay(Date.parse(`${to}T00:00:00Z`) - (Number(preset) - 1) * 86_400_000);
  return { from, to };
}

/** "28 Oct – 27 Nov 2026". */
export function rangeLabel(from: string, to: string): string {
  const fmt = (value: string, year: boolean) => new Date(`${value}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' });
  return `${fmt(from, from.slice(0, 4) !== to.slice(0, 4))} – ${fmt(to, true)}`;
}

/** "P**** S*****": first letter of each word; the full name stays out of tables. */
export function maskName(name: unknown): string {
  if (typeof name !== 'string' || !name.trim()) return '—';
  return name.trim().split(/\s+/).map((word) => `${word.charAt(0)}${'*'.repeat(Math.max(1, word.length - 1))}`).join(' ');
}

/** "…7890": the end of a reference only. */
export function maskReference(value: unknown): string {
  if (typeof value !== 'string' || !value) return '—';
  return value.length <= 4 ? value : `…${value.slice(-4)}`;
}

/** Where a withdrawal request is in ELTNOY's process (states as stored; no state is invented). */
export const WITHDRAWAL_STEPS = ['Requested', 'Approved by ELTNOY', 'Transferred (paid)'] as const;
export function withdrawalStep(status: string): { step: number; rejected: boolean; label: string } {
  switch (status) {
    case 'pending': return { step: 0, rejected: false, label: 'Requested · awaiting ELTNOY review' };
    case 'approved': return { step: 1, rejected: false, label: 'Approved · transfer pending' };
    case 'paid': return { step: 2, rejected: false, label: 'Completed · transferred' };
    case 'rejected': return { step: 0, rejected: true, label: 'Rejected by ELTNOY' };
    default: return { step: 0, rejected: false, label: 'Unknown' };
  }
}

export const FEE_STATUS_LABEL: Readonly<Record<string, string>> = Object.freeze({
  initiated: 'Initiated', pending: 'Pending', successful: 'Paid', failed: 'Failed', refunded: 'Refunded',
});

/** Points of a line chart in a width × height box (values ≥ 0); the top is the largest value or 1. */
export function chartPoints(values: number[], width: number, height: number): Array<{ x: number; y: number }> {
  if (values.length === 0) return [];
  const max = Math.max(1, ...values);
  const step = values.length > 1 ? width / (values.length - 1) : 0;
  return values.map((value, index) => ({ x: Math.round(index * step * 10) / 10, y: Math.round((height - (Math.max(0, value) / max) * height) * 10) / 10 }));
}

/** Arcs of a donut chart: fractions of the whole, in order, skipping empty parts. */
export function donutSegments(parts: Array<{ key: string; value: number }>): Array<{ key: string; start: number; fraction: number }> {
  const total = parts.reduce((sum, part) => sum + Math.max(0, part.value), 0);
  if (total === 0) return [];
  let start = 0;
  return parts.filter((part) => part.value > 0).map((part) => {
    const segment = { key: part.key, start, fraction: part.value / total };
    start += segment.fraction;
    return segment;
  });
}

/** Paise from a stored fee configuration entry, or null when the examination has no configuration. */
export function categoryFee(fees: unknown, category: string, field: 'fee' | 'lateFee'): number | null {
  if (!fees || typeof fees !== 'object') return null;
  const categories = (fees as { categories?: Record<string, { fee?: unknown; lateFee?: unknown }> }).categories;
  const value = categories?.[category]?.[field];
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Running total of daily amounts (the chart plots cumulative credits in the period). */
export function runningTotal(values: number[]): number[] {
  let total = 0;
  return values.map((value) => (total += Math.max(0, value)));
}
