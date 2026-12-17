import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  Coins,
  Download,
  IndianRupee,
  Percent,
  RefreshCw,
  Search,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { apiRequest } from '../../api';
import { formatInrFromPaise } from '../../utils/subscription';

interface EltnoyWalletSummary {
  totalTransactions: number;
  totalGrossCollectedPaise: number;
  totalCommissionPaise: number;
  totalExamConductPaise: number;
  totalEltnoyBalancePaise: number;
  totalClientNetPaise: number;
}

interface EltnoyWalletInstituteRow {
  instituteId: string | null;
  instituteName: string;
  instituteCode: string;
  transactionsCount: number;
  grossFeePaise: number;
  commissionPaise: number;
  examConductFeePaise: number;
  totalEltnoyCreditPaise: number;
  clientNetPaise: number;
}

interface EltnoyWalletEntry {
  id: string;
  instituteId: string | null;
  instituteName: string;
  instituteCode: string;
  sourceType: string;
  applicationCode: string;
  examOrScheme: string;
  candidateName: string;
  grossFeePaise: number;
  commissionBps: number;
  commissionPaise: number;
  examConductFeePaise: number;
  totalEltnoyCreditPaise: number;
  clientNetPaise: number;
  paymentReference: string | null;
  description: string;
  createdAt: string | null;
}

interface EltnoyWalletResponse {
  summary: EltnoyWalletSummary;
  byInstitute: EltnoyWalletInstituteRow[];
  entries: EltnoyWalletEntry[];
}

export const SuperAdminEltnoyWalletPanel: React.FC = () => {
  const [data, setData] = useState<EltnoyWalletResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'ngo_scholarship_form' | 'exam_form'>('all');

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await apiRequest<EltnoyWalletResponse>('/api/admin/eltnoy-wallet');
      setData(payload);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load ELTNOY Wallet ledger.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredEntries = useMemo(() => {
    const rows = data?.entries ?? [];
    const q = search.trim().toLowerCase();
    return rows.filter((entry) => {
      if (sourceFilter !== 'all' && entry.sourceType !== sourceFilter) return false;
      if (!q) return true;
      return [
        entry.instituteName,
        entry.instituteCode,
        entry.applicationCode,
        entry.examOrScheme,
        entry.candidateName,
        entry.paymentReference ?? '',
        entry.description,
      ].some((field) => field.toLowerCase().includes(q));
    });
  }, [data?.entries, search, sourceFilter]);

  const exportCsv = () => {
    const rows = filteredEntries;
    const header = [
      'Date',
      'Organisation',
      'Source',
      'Application Code',
      'Candidate',
      'Scheme / Exam',
      'Gross Fee (INR)',
      'Commission %',
      'Commission (INR)',
      'Exam Conduct Fee (INR)',
      'Total ELTNOY Credit (INR)',
      'Client Net Share (INR)',
      'Payment Reference',
    ];
    const escape = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const csvLines = [
      header.map(escape).join(','),
      ...rows.map((r) => [
        r.createdAt ? new Date(r.createdAt).toLocaleString('en-IN') : '',
        r.instituteName,
        r.sourceType,
        r.applicationCode,
        r.candidateName,
        r.examOrScheme,
        (r.grossFeePaise / 100).toFixed(2),
        `${(r.commissionBps / 100).toFixed(2)}%`,
        (r.commissionPaise / 100).toFixed(2),
        (r.examConductFeePaise / 100).toFixed(2),
        (r.totalEltnoyCreditPaise / 100).toFixed(2),
        (r.clientNetPaise / 100).toFixed(2),
        r.paymentReference ?? '',
      ].map(escape).join(',')),
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `eltnoy-platform-wallet-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const summary = data?.summary ?? {
    totalTransactions: 0,
    totalGrossCollectedPaise: 0,
    totalCommissionPaise: 0,
    totalExamConductPaise: 0,
    totalEltnoyBalancePaise: 0,
    totalClientNetPaise: 0,
  };

  return (
    <section className="space-y-6">
      {/* Hero ELTNOY Wallet Balance Banner */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#1E1B4B] via-[#3B1E8C] to-[#15803D] p-6 text-white shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-amber-300">
              <ShieldCheck className="h-3.5 w-3.5" /> ELTNOY Super Admin Platform Wallet
            </span>
            <h2 className="mt-3 text-3xl font-black tracking-tight sm:text-4xl">
              {formatInrFromPaise(summary.totalEltnoyBalancePaise)}
            </h2>
            <p className="mt-1.5 text-xs text-purple-100 sm:text-sm">
              Automatic commission ledger — on every ₹400 NGO scholarship form: <strong>7% (₹28)</strong> platform commission +{' '}
              <strong>₹100</strong> exam conduct fee = <strong>₹128</strong> credited here, and <strong>₹272</strong> credited to the Client/NGO wallet.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void load()}
              disabled={loading}
              className="inline-flex items-center gap-2 rounded-xl bg-white/15 px-4 py-2.5 text-xs font-extrabold text-white backdrop-blur-xs transition hover:bg-white/25 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
            <button
              type="button"
              onClick={exportCsv}
              disabled={filteredEntries.length === 0}
              className="inline-flex items-center gap-2 rounded-xl bg-[#FACC15] px-4 py-2.5 text-xs font-black text-[#1E1B4B] shadow-sm transition hover:brightness-105 disabled:opacity-50"
            >
              <Download className="h-4 w-4" /> Export CSV
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-800">
          {error}
        </div>
      )}

      {/* 4 Breakdown KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <article className="rounded-2xl border border-purple-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">7% Platform Commission</p>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-purple-100 text-purple-800">
              <Percent className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-mono text-2xl font-black text-[#2E1065]">
            {formatInrFromPaise(summary.totalCommissionPaise)}
          </p>
          <p className="mt-1 text-xs text-slate-500">₹28 per ₹400 form + exam fees</p>
        </article>

        <article className="rounded-2xl border border-indigo-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Exam Conduct Charges</p>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-indigo-100 text-indigo-800">
              <Coins className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-mono text-2xl font-black text-indigo-900">
            {formatInrFromPaise(summary.totalExamConductPaise)}
          </p>
          <p className="mt-1 text-xs text-slate-500">₹100 per NGO scholarship exam</p>
        </article>

        <article className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Net Credited to Clients</p>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-emerald-100 text-emerald-800">
              <Wallet className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-mono text-2xl font-black text-[#15803D]">
            {formatInrFromPaise(summary.totalClientNetPaise)}
          </p>
          <p className="mt-1 text-xs text-slate-500">₹272 per ₹400 form settled to NGOs</p>
        </article>

        <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Gross Fees Processed</p>
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-slate-100 text-slate-700">
              <IndianRupee className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-mono text-2xl font-black text-slate-900">
            {formatInrFromPaise(summary.totalGrossCollectedPaise)}
          </p>
          <p className="mt-1 text-xs text-slate-500">{summary.totalTransactions.toLocaleString('en-IN')} paid application(s)</p>
        </article>
      </div>

      {/* Per-Institute / NGO Summary */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-[#5B21B6]" />
            <div>
              <h3 className="text-base font-black text-[#1E1B4B]">Organisation / NGO Commission Summary</h3>
              <p className="text-xs text-slate-500">Total commission and conduct fees earned from each organization.</p>
            </div>
          </div>
          <span className="rounded-full bg-purple-50 px-3 py-1 text-xs font-bold text-[#5B21B6]">
            {data?.byInstitute.length ?? 0} organizations
          </span>
        </div>
        {data && data.byInstitute.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-bold">Organization</th>
                  <th className="px-4 py-3 font-bold text-right">Forms</th>
                  <th className="px-4 py-3 font-bold text-right">Gross Fees</th>
                  <th className="px-4 py-3 font-bold text-right">7% Comm.</th>
                  <th className="px-4 py-3 font-bold text-right">Conduct Fee</th>
                  <th className="px-4 py-3 font-bold text-right">ELTNOY Credit</th>
                  <th className="px-4 py-3 font-bold text-right">Client Net</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.byInstitute.map((row, idx) => (
                  <tr key={row.instituteId ?? `org-${idx}`} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{row.instituteName}</p>
                      {row.instituteCode && <p className="font-mono text-[11px] text-slate-500">{row.instituteCode}</p>}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">{row.transactionsCount}</td>
                    <td className="px-4 py-3 text-right font-mono font-semibold">{formatInrFromPaise(row.grossFeePaise)}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-purple-800">{formatInrFromPaise(row.commissionPaise)}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-indigo-800">{formatInrFromPaise(row.examConductFeePaise)}</td>
                    <td className="px-4 py-3 text-right font-mono font-black text-[#2E1065]">{formatInrFromPaise(row.totalEltnoyCreditPaise)}</td>
                    <td className="px-4 py-3 text-right font-mono font-bold text-[#15803D]">{formatInrFromPaise(row.clientNetPaise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="p-6 text-center text-sm text-slate-500">
            {loading ? 'Loading ELTNOY commission ledger…' : 'No commission credits recorded yet. Credits appear automatically when candidates pay ₹400 NGO scholarship or exam fees.'}
          </p>
        )}
      </div>

      {/* Detailed Transaction Ledger */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="text-base font-black text-[#1E1B4B]">ELTNOY Commission Ledger</h3>
            <p className="text-xs text-slate-500">Every form payment split recorded atomically with UTR reference.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search NGO, candidate, UTR…"
                className="rounded-lg border border-slate-300 bg-slate-50 py-1.5 pl-8 pr-3 text-xs focus:border-[#5B21B6] focus:bg-white focus:outline-hidden"
              />
            </label>
            <select
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value as 'all' | 'ngo_scholarship_form' | 'exam_form')}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700"
            >
              <option value="all">All Sources</option>
              <option value="ngo_scholarship_form">NGO Scholarship (₹400)</option>
              <option value="exam_form">Exam Forms</option>
            </select>
          </div>
        </div>
        {filteredEntries.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase text-slate-500">
                <tr>
                  <th className="px-4 py-3 font-bold">Date</th>
                  <th className="px-4 py-3 font-bold">Organization</th>
                  <th className="px-4 py-3 font-bold">Candidate / App</th>
                  <th className="px-4 py-3 font-bold">Scheme / Exam</th>
                  <th className="px-4 py-3 font-bold text-right">Gross</th>
                  <th className="px-4 py-3 font-bold text-right">Commission</th>
                  <th className="px-4 py-3 font-bold text-right">Conduct</th>
                  <th className="px-4 py-3 font-bold text-right">ELTNOY Credit</th>
                  <th className="px-4 py-3 font-bold text-right">Client Net</th>
                  <th className="px-4 py-3 font-bold">Ref / UTR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEntries.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50">
                    <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                      {entry.createdAt ? new Date(entry.createdAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—'}
                    </td>
                    <td className="px-4 py-3 font-bold text-slate-900">{entry.instituteName}</td>
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-800">{entry.candidateName || '—'}</p>
                      <p className="font-mono text-[11px] text-slate-500">{entry.applicationCode}</p>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{entry.examOrScheme}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-semibold">{formatInrFromPaise(entry.grossFeePaise)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-bold text-purple-800">
                      {formatInrFromPaise(entry.commissionPaise)}
                      <span className="ml-1 text-[10px] text-slate-400">({(entry.commissionBps / 100).toFixed(0)}%)</span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-bold text-indigo-800">
                      {formatInrFromPaise(entry.examConductFeePaise)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-black text-[#2E1065]">
                      +{formatInrFromPaise(entry.totalEltnoyCreditPaise)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-bold text-[#15803D]">
                      {formatInrFromPaise(entry.clientNetPaise)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-slate-600">
                      {entry.paymentReference || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="p-6 text-center text-sm text-slate-500">
            {loading ? 'Loading ledger entries…' : 'No matching commission entries found.'}
          </p>
        )}
      </div>
    </section>
  );
};
