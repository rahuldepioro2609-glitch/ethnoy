// Payments & Fees: shared building blocks (cards, status badges, charts, pager, states).
import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { chartPoints, donutSegments, inrShort } from '../../../utils/financeView';
import { pageButtons, pageCount } from '../../../utils/applicantsView';

export const Kpi: React.FC<{ label: string; value: string; note?: React.ReactNode; tone: 'blue' | 'amber' | 'green' | 'red' | 'navy' | 'emerald'; icon: React.ReactNode; hint?: string }> = ({ label, value, note, tone, icon, hint }) => {
  const tones = {
    blue: 'bg-blue-50 text-blue-700', amber: 'bg-amber-50 text-amber-700', green: 'bg-emerald-50 text-emerald-700',
    red: 'bg-rose-50 text-rose-700', navy: 'bg-slate-100 text-eltnoy-navy-800', emerald: 'bg-brand-600 text-white',
  } as const;
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" title={hint}>
      <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${tones[tone]}`} aria-hidden="true">{icon}</span>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-slate-600">{label}</p>
        <p className="mt-0.5 text-xl font-black text-slate-900">{value}</p>
        {note && <div className="mt-1 text-[11px] text-slate-500">{note}</div>}
      </div>
    </div>
  );
};

export const Panel: React.FC<React.PropsWithChildren<{ title: string; description?: string; actions?: React.ReactNode; className?: string; padded?: boolean }>> = ({ title, description, actions, className = '', padded = true, children }) => (
  <section className={`rounded-2xl border border-slate-200 bg-white shadow-sm ${className}`}>
    <div className={`flex flex-wrap items-start justify-between gap-2 ${padded ? 'px-4 pt-4 sm:px-5' : 'px-4 pt-4'}`}>
      <div>
        <h3 className="text-base font-extrabold text-eltnoy-navy-800">{title}</h3>
        {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
      </div>
      {actions}
    </div>
    <div className={padded ? 'p-4 sm:p-5' : 'pt-3'}>{children}</div>
  </section>
);

const BADGE: Readonly<Record<string, string>> = Object.freeze({
  green: 'bg-emerald-50 text-emerald-800 ring-emerald-200', amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  red: 'bg-rose-50 text-rose-800 ring-rose-200', slate: 'bg-slate-100 text-slate-700 ring-slate-200', blue: 'bg-sky-50 text-sky-800 ring-sky-200',
});
export const Badge: React.FC<{ tone: keyof typeof BADGE; children: React.ReactNode }> = ({ tone, children }) => (
  <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ${BADGE[tone]}`}>{children}</span>
);

export const Skeleton: React.FC<{ rows?: number; label: string }> = ({ rows = 4, label }) => (
  <div className="space-y-2" role="status" aria-label={label}>
    {Array.from({ length: rows }, (_, index) => <div key={index} className="h-9 animate-pulse rounded-lg bg-slate-100" />)}
  </div>
);

export const ErrorBox: React.FC<{ message: string; onRetry: () => void }> = ({ message, onRetry }) => (
  <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
    {message}<button type="button" onClick={onRetry} className="ml-2 font-bold underline">Try again</button>
  </div>
);

export const Empty: React.FC<React.PropsWithChildren> = ({ children }) => (
  <div className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">{children}</div>
);

/** Area chart of daily amounts (paise). Values come from the server; days without entries are zero. */
export const TrendChart: React.FC<{ days: string[]; values: number[]; label: string }> = ({ days, values, label }) => {
  const width = 600;
  const height = 180;
  const points = chartPoints(values, width, height);
  const max = Math.max(1, ...values);
  const line = points.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`).join(' ');
  const area = points.length ? `${line} L${width},${height} L0,${height} Z` : '';
  const ticks = days.length > 1 ? [0, Math.floor((days.length - 1) / 3), Math.floor(((days.length - 1) * 2) / 3), days.length - 1] : [0];
  const dayLabel = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return (
    <figure>
      <svg viewBox={`-56 -10 ${width + 66} ${height + 34}`} className="h-auto w-full" role="img" aria-label={label}>
        {[0, 0.5, 1].map((fraction) => (
          <g key={fraction}>
            <line x1={0} x2={width} y1={height - fraction * height} y2={height - fraction * height} stroke="#e2e8f0" strokeDasharray={fraction === 0 ? undefined : '4 4'} />
            <text x={-8} y={height - fraction * height + 4} textAnchor="end" className="fill-slate-500" fontSize="11">{inrShort(max * fraction)}</text>
          </g>
        ))}
        {area && <path d={area} fill="#059669" fillOpacity="0.12" />}
        {line && <path d={line} fill="none" stroke="#059669" strokeWidth="2.5" strokeLinejoin="round" />}
        {values.length <= 31 && points.map((point, index) => values[index] > 0 && <circle key={index} cx={point.x} cy={point.y} r="3.5" fill="#059669" />)}
        {ticks.map((index) => days[index] && (
          <text key={index} x={points[index]?.x ?? 0} y={height + 20} textAnchor={index === 0 ? 'start' : index === days.length - 1 ? 'end' : 'middle'} className="fill-slate-500" fontSize="11">{dayLabel(days[index])}</text>
        ))}
      </svg>
    </figure>
  );
};

const DONUT_COLOR: Readonly<Record<string, string>> = Object.freeze({ paid: '#059669', waived: '#64748b', unpaid: '#f59e0b' });

/** Donut of counts with a legend. */
export const Donut: React.FC<{ parts: Array<{ key: string; label: string; value: number }>; total: number; label: string }> = ({ parts, total, label }) => {
  const segments = donutSegments(parts);
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  return (
    <div className="flex flex-wrap items-center gap-5">
      <svg viewBox="0 0 120 120" className="h-32 w-32 shrink-0" role="img" aria-label={label}>
        <circle cx="60" cy="60" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="16" />
        {segments.map((segment) => (
          <circle key={segment.key} cx="60" cy="60" r={radius} fill="none" stroke={DONUT_COLOR[segment.key] ?? '#94a3b8'} strokeWidth="16"
            strokeDasharray={`${segment.fraction * circumference} ${circumference}`} strokeDashoffset={-segment.start * circumference} transform="rotate(-90 60 60)" />
        ))}
        <text x="60" y="58" textAnchor="middle" fontSize="18" fontWeight="800" className="fill-slate-900">{total.toLocaleString('en-IN')}</text>
        <text x="60" y="74" textAnchor="middle" fontSize="10" className="fill-slate-500">Total</text>
      </svg>
      <ul className="min-w-[160px] flex-1 space-y-1.5 text-sm">
        {parts.map((part) => (
          <li key={part.key} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: DONUT_COLOR[part.key] ?? '#94a3b8' }} aria-hidden="true" />{part.label}</span>
            <span className="font-semibold text-slate-800">{part.value.toLocaleString('en-IN')}{total > 0 && <span className="ml-1 text-xs font-normal text-slate-500">({((part.value / total) * 100).toFixed(1)}%)</span>}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};

export const Pager: React.FC<{ page: number; pageSize: number; total: number; noun: string; disabled?: boolean; onPage: (page: number) => void }> = ({ page, pageSize, total, noun, disabled, onPage }) => {
  if (total === 0) return null;
  const pages = pageCount(total, pageSize);
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);
  return (
    <nav aria-label={`${noun} pages`} className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3">
      <p className="text-sm text-slate-600">Showing {first}–{last} of {total.toLocaleString('en-IN')} {noun}</p>
      <div className="flex items-center gap-1">
        <button type="button" aria-label="Previous page" disabled={page <= 1 || disabled} onClick={() => onPage(page - 1)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
        {pageButtons(page, pages).map((item, index) => item === null
          ? <span key={`gap-${index}`} className="px-1 text-slate-400" aria-hidden="true">…</span>
          : <button key={item} type="button" aria-current={item === page ? 'page' : undefined} disabled={disabled} onClick={() => onPage(item)} className={`min-w-9 rounded-lg px-2.5 py-1.5 text-sm font-bold ${item === page ? 'bg-brand-700 text-white' : 'text-slate-700 hover:bg-slate-100'}`}>{item}</button>)}
        <button type="button" aria-label="Next page" disabled={page >= pages || disabled} onClick={() => onPage(page + 1)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
      </div>
    </nav>
  );
};

export const selectClass = 'block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100';
