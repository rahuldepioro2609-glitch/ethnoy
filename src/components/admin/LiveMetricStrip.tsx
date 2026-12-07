import React from 'react';

export interface LiveMetric {
  label: string;
  value: number | string;
}

export const LiveMetricStrip: React.FC<{ items: readonly LiveMetric[] }> = ({ items }) => (
  <section aria-label="Live summary" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
    {items.map((item, index) => (
      <article key={item.label} className="rounded-2xl border border-eltnoy-border bg-white p-4 shadow-sm">
        <p className="text-xs font-bold text-slate-500">{item.label}</p>
        <p className={`mt-2 text-2xl font-black ${index === 1 ? 'text-amber-800' : index === 2 ? 'text-emerald-800' : 'text-eltnoy-navy-800'}`}>
          {typeof item.value === 'number' ? new Intl.NumberFormat('en-IN').format(item.value) : item.value}
        </p>
      </article>
    ))}
  </section>
);
