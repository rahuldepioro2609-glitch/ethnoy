import React, { useMemo, useState } from 'react';
import { apiRequest } from '../api';

type WalletEntry = Record<string, unknown>;

function csvCell(value: unknown) {
  const text = String(value ?? '');
  const safe = /^[\s]*[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function InstituteWalletLedger({ entries, endpoint, title = 'Wallet statement' }: { entries: WalletEntry[]; endpoint?: string; title?: string }) {
  const [search, setSearch] = useState('');
  const [type, setType] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [remoteEntries, setRemoteEntries] = useState<WalletEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  React.useEffect(() => {
    if (!endpoint) return;
    let active = true;
    const params = new URLSearchParams({ page: String(page), pageSize: '50' });
    if (search.trim()) params.set('search', search.trim());
    if (type !== 'all') params.set('type', type);
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    setLoading(true);
    setRemoteEntries([]);
    setTotal(0);
    setError(null);
    void apiRequest<{ entries: WalletEntry[]; total: number }>(`${endpoint}?${params}`)
      .then((result) => {
        if (!active) return;
        setRemoteEntries(result.entries);
        setTotal(result.total);
      })
      .catch((cause) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Wallet statement could not be loaded.');
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [endpoint, from, page, search, to, type]);

  const visibleEntries = endpoint ? remoteEntries : entries;
  const filtered = useMemo(() => visibleEntries.filter((entry) => {
    const date = new Date(String(entry.created_at)).toISOString().slice(0, 10);
    const query = search.trim().toLowerCase();
    const searchable = `${entry.institute_name || ''} ${entry.login_id || ''} ${entry.description || ''} ${entry.payment_reference || ''} ${entry.transfer_reference || ''}`.toLowerCase();
    return (type === 'all' || entry.entry_type === type)
      && (!from || date >= from)
      && (!to || date <= to)
      && (!query || searchable.includes(query));
  }), [visibleEntries, from, search, to, type]);

  const exportCsv = async () => {
    if (endpoint) {
      const params = new URLSearchParams();
      if (search.trim()) params.set('search', search.trim());
      if (type !== 'all') params.set('type', type);
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      setError(null);
      try {
        const response = await fetch(`${endpoint.replace(/\/ledger$/, '/statement.csv')}?${params}`, { credentials: 'same-origin' });
        if (!response.ok) {
          let message = `Wallet statement export failed (${response.status}).`;
          try {
            const body = await response.json() as { error?: string };
            if (body.error) message = body.error;
          } catch {}
          throw new Error(message);
        }
        const url = URL.createObjectURL(await response.blob());
        const link = document.createElement('a');
        link.href = url;
        link.download = 'institute-wallet-statement.csv';
        link.click();
        URL.revokeObjectURL(url);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Wallet statement export failed.');
      }
      return;
    }
    const header = ['Date','Organisation','Login ID','Type','Amount (paise)','Description','Payment reference','Transfer reference'];
    const rows = filtered.map((entry) => [
      new Date(String(entry.created_at)).toISOString(),
      entry.institute_name || '',
      entry.login_id || '',
      entry.entry_type,
      entry.amount_paise,
      entry.description,
      entry.payment_reference || '',
      entry.transfer_reference || '',
    ]);
    const content = [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'institute-wallet-statement.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const formatAmount = (value: unknown) => new Intl.NumberFormat('en-IN', {
    style: 'currency', currency: 'INR', minimumFractionDigits: 2,
  }).format(Number(value) / 100);

  return (
    <section className="space-y-3" aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-bold text-slate-800">{title}</h3>
        <button type="button" onClick={() => void exportCsv()} disabled={endpoint ? total === 0 : !filtered.length} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50">Export CSV</button>
      </div>
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search reference, description, organisation" aria-label="Search wallet ledger" className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2" />
        <select value={type} onChange={(event) => { setType(event.target.value); setPage(1); }} aria-label="Filter wallet entry type" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
          <option value="all">All transactions</option><option value="credit">Credits</option><option value="debit">Debits</option>
        </select>
        <div className="flex gap-2">
          <input type="date" value={from} onChange={(event) => { setFrom(event.target.value); setPage(1); }} aria-label="From date" className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 py-2 text-sm" />
          <input type="date" value={to} onChange={(event) => { setTo(event.target.value); setPage(1); }} aria-label="To date" className="min-w-0 flex-1 rounded-lg border border-slate-300 px-2 py-2 text-sm" />
        </div>
      </div>
      {loading ? <p role="status" className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">Loading wallet statement…</p>
        : filtered.length ? <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead className="bg-slate-50 text-xs uppercase text-slate-600"><tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">Organisation</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Amount</th><th className="px-3 py-2">Reference / details</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{filtered.map((entry) => <tr key={String(entry.id)}>
            <td className="whitespace-nowrap px-3 py-2 text-xs text-slate-600">{new Date(String(entry.created_at)).toLocaleString()}</td>
            <td className="px-3 py-2">{String(entry.institute_name || 'Current organisation')}<span className="block text-xs text-slate-500">{String(entry.login_id || '')}</span></td>
            <td className="px-3 py-2 capitalize">{String(entry.entry_type || '')}</td>
            <td className={`whitespace-nowrap px-3 py-2 font-bold ${entry.entry_type === 'credit' ? 'text-emerald-700' : 'text-rose-700'}`}>{entry.entry_type === 'credit' ? '+' : '−'}{formatAmount(entry.amount_paise)}</td>
            <td className="px-3 py-2"><span className="break-all">{String(entry.payment_reference || entry.transfer_reference || '—')}</span><span className="block text-xs text-slate-500">{String(entry.description || '')}</span></td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">No transactions match these filters.</p>}
      {endpoint && total > 0 && <div className="flex items-center justify-between text-sm text-slate-600">
        <span>Page {page} · {total} matching transactions</span>
        <div className="flex gap-2">
          <button type="button" disabled={page <= 1 || loading} onClick={() => setPage((value) => value - 1)} className="rounded border border-slate-300 px-3 py-1.5 font-semibold disabled:opacity-50">Previous</button>
          <button type="button" disabled={page * 50 >= total || loading} onClick={() => setPage((value) => value + 1)} className="rounded border border-slate-300 px-3 py-1.5 font-semibold disabled:opacity-50">Next</button>
        </div>
      </div>}
    </section>
  );
}
