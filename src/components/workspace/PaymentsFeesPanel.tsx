// Institute Workspace → Payments & Fees. Read-only finance views (GET /api/center/finance/*, /api/center/payments)
// plus the existing withdrawal request (POST /api/center/withdrawals, Super Admin approval and payment). Nothing
// here creates money: wallet credits are added only by an ELTNOY Super Admin, and fee collection is not
// connected (payments, F-6).
import React, { useState } from 'react';
import { CalendarDays, FileText, Home, Landmark, ReceiptIndianRupee, RefreshCw, Wallet, ArrowLeftRight } from 'lucide-react';
import { presetRange, rangeLabel, type RangePreset } from '../../utils/financeView';
import { useWorkspaceResource } from './useWorkspaceResource';
import { ExamFeesTab, OverviewTab, ReportsTab, TransactionsTab, WalletTab, WithdrawalsTab, type Overview, type TabKey } from './finance/tabs';
import { selectClass } from './finance/parts';

const TABS: ReadonlyArray<{ key: TabKey; label: string; icon: React.ReactNode }> = [
  { key: 'overview', label: 'Overview', icon: <Home className="h-4 w-4" /> },
  { key: 'exams', label: 'Exam-wise fees', icon: <FileText className="h-4 w-4" /> },
  { key: 'transactions', label: 'Transactions', icon: <ArrowLeftRight className="h-4 w-4" /> },
  { key: 'wallet', label: 'Wallet', icon: <Wallet className="h-4 w-4" /> },
  { key: 'withdrawals', label: 'Withdrawal requests', icon: <Landmark className="h-4 w-4" /> },
  { key: 'reports', label: 'Reports & reconciliation', icon: <ReceiptIndianRupee className="h-4 w-4" /> },
];

export const PaymentsFeesPanel: React.FC = () => {
  const [tab, setTab] = useState<TabKey>('overview');
  const [preset, setPreset] = useState<RangePreset>('30');
  const [range, setRange] = useState(() => presetRange('30'));
  const [custom, setCustom] = useState(range);
  const overview = useWorkspaceResource<Overview>(`/api/center/finance/overview?from=${range.from}&to=${range.to}`);

  const choosePreset = (value: RangePreset) => {
    setPreset(value);
    if (value !== 'custom') setRange(presetRange(value));
  };

  return (
    <section className="space-y-4" aria-labelledby="payments-heading">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-slate-500">Institute Workspace › Payments & Fees</p>
          <h2 id="payments-heading" className="text-2xl font-black text-[#0B2E59]">Payments & Fees</h2>
          <p className="text-sm text-slate-600">Examination fees, wallet, withdrawals and financial reports.</p>
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <label className="text-xs font-bold text-slate-700">
            <span className="flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />Period</span>
            <select className={`${selectClass} mt-1 min-w-[220px]`} value={preset} onChange={(event) => choosePreset(event.target.value as RangePreset)}>
              <option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="365">Last 12 months</option><option value="custom">Custom dates</option>
            </select>
          </label>
          {preset === 'custom' && (
            <>
              <label className="text-xs font-bold text-slate-700">From<input type="date" className={`${selectClass} mt-1`} value={custom.from} max={custom.to} onChange={(event) => setCustom({ ...custom, from: event.target.value })} /></label>
              <label className="text-xs font-bold text-slate-700">To<input type="date" className={`${selectClass} mt-1`} value={custom.to} min={custom.from} onChange={(event) => setCustom({ ...custom, to: event.target.value })} /></label>
              <button type="button" disabled={!custom.from || !custom.to || custom.from > custom.to} onClick={() => setRange(custom)} className="rounded-lg bg-[#0B2E59] px-3 py-2 text-sm font-bold text-white disabled:opacity-50">Apply</button>
            </>
          )}
          <button type="button" onClick={overview.reload} aria-label="Refresh payments" className="rounded-lg border border-slate-300 bg-white p-2.5 text-slate-700 hover:bg-slate-50">
            <RefreshCw className={`h-4 w-4 ${overview.state.status === 'loading' ? 'animate-spin' : ''}`} aria-hidden="true" />
          </button>
        </div>
      </div>
      <p className="text-xs text-slate-500">Showing {rangeLabel(range.from, range.to)} (India time). Balances are always the current totals.</p>

      <div role="tablist" aria-label="Payments sections" className="flex gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1 shadow-sm">
        {TABS.map((item) => (
          <button key={item.key} type="button" role="tab" aria-selected={tab === item.key} onClick={() => setTab(item.key)}
            className={`flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold transition ${tab === item.key ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}>
            <span aria-hidden="true">{item.icon}</span>{item.label}
          </button>
        ))}
      </div>

      {tab === 'overview' && <OverviewTab state={overview.state} reload={overview.reload} goTo={setTab} />}
      {tab === 'exams' && <ExamFeesTab state={overview.state} reload={overview.reload} />}
      {tab === 'transactions' && <TransactionsTab />}
      {tab === 'wallet' && <WalletTab overview={overview.state} range={range} />}
      {tab === 'withdrawals' && <WithdrawalsTab overview={overview.state} onChanged={overview.reload} />}
      {tab === 'reports' && <ReportsTab state={overview.state} reload={overview.reload} range={range} />}
    </section>
  );
};
