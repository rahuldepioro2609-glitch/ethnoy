// Institute Workspace → Payments & Fees. Shows verification-dependent Super Admin UPI Payment Configuration
// (GET /api/center/payment-config), read-only finance views (GET /api/center/finance/*, /api/center/payments),
// and withdrawal requests (POST /api/center/withdrawals). Institutes can never modify Super Admin UPI/QR details.
import React, { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  CalendarDays,
  CheckCircle2,
  Copy,
  FileText,
  Home,
  IndianRupee,
  Landmark,
  Lock,
  ReceiptIndianRupee,
  RefreshCw,
  ShieldAlert,
  Wallet,
} from 'lucide-react';
import { presetRange, rangeLabel, type RangePreset } from '../../utils/financeView';
import { generateQrSvgMarkup } from '../../utils/qrCode';
import { useWorkspaceResource } from './useWorkspaceResource';
import { ExamFeesTab, OverviewTab, ReportsTab, TransactionsTab, WalletTab, WithdrawalsTab, type Overview, type TabKey } from './finance/tabs';
import { selectClass } from './finance/parts';
import type { InstitutePaymentConfigResponse } from './examWizard/StepSetup';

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
  const [payCfg, setPayCfg] = useState<InstitutePaymentConfigResponse | null>(null);
  const [payCfgLoading, setPayCfgLoading] = useState(true);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const overview = useWorkspaceResource<Overview>(`/api/center/finance/overview?from=${range.from}&to=${range.to}`);

  const loadPaymentConfig = () => {
    setPayCfgLoading(true);
    fetch('/api/center/payment-config', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: InstitutePaymentConfigResponse | null) => {
        if (data) setPayCfg(data);
      })
      .catch(() => undefined)
      .finally(() => setPayCfgLoading(false));
  };

  useEffect(() => {
    loadPaymentConfig();
  }, []);

  const choosePreset = (value: RangePreset) => {
    setPreset(value);
    if (value !== 'custom') setRange(presetRange(value));
  };

  const isRazorpayActive = Boolean(
    payCfg?.verificationStatus === 'approved'
    && payCfg?.paymentConfigAvailable
    && payCfg?.paymentConfig?.paymentProvider === 'razorpay'
    && payCfg?.paymentConfig?.razorpay?.enabled
    && payCfg?.paymentConfig?.razorpay?.keyId,
  );

  return (
    <section className="space-y-4" aria-label="Payments & Fees">
      {/* Verification-Dependent Payment Configuration Banner (Razorpay Direct or Super Admin UPI) */}
      <div className={`rounded-2xl border bg-white p-4 shadow-sm sm:p-5 ${isRazorpayActive ? 'border-blue-200' : 'border-purple-200'}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold text-eltnoy-navy-800 flex items-center gap-1.5">
              <IndianRupee className={`h-4 w-4 ${isRazorpayActive ? 'text-blue-700' : 'text-purple-700'}`} />
              {isRazorpayActive
                ? 'Razorpay Payment Gateway Configuration'
                : 'Official ELTNOY Super Admin Payment Configuration'}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {isRazorpayActive
                ? 'Direct Razorpay Checkout is active for your organisation. Donations, membership fees, and online payments settle directly through your configured Razorpay key.'
                : 'Managed centrally by ELTNOY Super Admin. Organisations configure examination fees only and cannot edit UPI details.'}
            </p>
          </div>
          {payCfg && (
            <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold ${
              payCfg.verificationStatus === 'approved' && payCfg.paymentConfigAvailable
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : payCfg.verificationStatus === 'rejected'
                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}>
              {payCfg.verificationStatus === 'approved' && payCfg.paymentConfigAvailable
                ? (
                  isRazorpayActive
                    ? <><CheckCircle2 className="h-3.5 w-3.5" /> Razorpay {payCfg.paymentConfig?.razorpay?.mode === 'live' ? 'Live' : 'Test'} Active</>
                    : <><CheckCircle2 className="h-3.5 w-3.5" /> Verified &amp; Active</>
                )
                : payCfg.verificationStatus === 'rejected'
                  ? <><ShieldAlert className="h-3.5 w-3.5" /> Verification Rejected</>
                  : <><Lock className="h-3.5 w-3.5" /> Verification Pending</>}
            </span>
          )}
        </div>

        <div className="mt-3">
          {payCfgLoading ? (
            <p className="text-xs text-slate-500">Checking Super Admin verification status…</p>
          ) : !payCfg ? (
            <p className="text-xs text-slate-500">Could not load payment configuration status.</p>
          ) : payCfg.verificationStatus === 'approved' && payCfg.paymentConfigAvailable && payCfg.paymentConfig ? (
            isRazorpayActive && payCfg.paymentConfig.razorpay?.keyId ? (
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_200px] items-center rounded-xl border border-blue-100 bg-blue-50/40 p-4">
                <div className="space-y-2.5 text-xs">
                  <div>
                    <span className="text-[11px] text-slate-500 block">Account / Merchant Display Name</span>
                    <span className="text-sm font-extrabold text-eltnoy-navy-800">
                      {payCfg.paymentConfig.razorpay.merchantName || payCfg.paymentConfig.upiPayeeName}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">Configured Razorpay Key ID (Read-Only)</span>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="rounded-lg border border-blue-200 bg-white px-3 py-1.5 font-mono text-xs font-bold text-eltnoy-navy-800">
                        {payCfg.paymentConfig.razorpay.keyId}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(payCfg.paymentConfig!.razorpay!.keyId!);
                          setCopiedUpi(true);
                          window.setTimeout(() => setCopiedUpi(false), 1800);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-blue-700 hover:bg-blue-50"
                      >
                        <Copy className="h-3 w-3" /> {copiedUpi ? 'Copied Key ID' : 'Copy Key ID'}
                      </button>
                    </div>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">Payment Methods Enabled</span>
                    <p className="mt-0.5 font-semibold text-slate-700">
                      UPI · Debit/Credit Cards · NetBanking · Wallets (Razorpay Checkout)
                    </p>
                  </div>
                  {payCfg.paymentConfig.paymentInstructions && (
                    <div className="pt-0.5">
                      <span className="text-[11px] text-slate-500 block">Settlement &amp; Gateway Info</span>
                      <p className="mt-0.5 whitespace-pre-line text-slate-700">{payCfg.paymentConfig.paymentInstructions}</p>
                    </div>
                  )}
                </div>
                <div className="flex flex-col items-center justify-center rounded-xl border border-blue-200 bg-white p-4 text-center shadow-xs">
                  <span className="inline-flex items-center justify-center h-11 w-11 rounded-full bg-blue-50 text-blue-700 font-black text-lg">
                    ₹
                  </span>
                  <p className="mt-2 text-sm font-extrabold text-[#0B2545]">Razorpay Direct</p>
                  <p className="mt-0.5 text-[11px] font-bold text-emerald-700">
                    {payCfg.paymentConfig.razorpay.mode === 'live' ? 'Live Production Mode' : 'Test Mode'}
                  </p>
                  <p className="mt-1.5 text-[10px] text-slate-500 leading-snug">
                    Previous Super Admin UPI replaced by active Razorpay key.
                  </p>
                </div>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_160px] items-center rounded-xl border border-purple-100 bg-purple-50/40 p-4">
                <div className="space-y-2 text-xs">
                  <div>
                    <span className="text-[11px] text-slate-500 block">Account / Merchant Display Name</span>
                    <span className="text-sm font-extrabold text-eltnoy-navy-800">{payCfg.paymentConfig.upiPayeeName}</span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">Authorized Super Admin UPI ID (Read-Only)</span>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="rounded-lg border border-purple-200 bg-white px-3 py-1.5 font-mono text-xs font-bold text-eltnoy-navy-800">
                        {payCfg.paymentConfig.upiId}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(payCfg.paymentConfig!.upiId);
                          setCopiedUpi(true);
                          window.setTimeout(() => setCopiedUpi(false), 1800);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-purple-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-purple-700 hover:bg-purple-50"
                      >
                        <Copy className="h-3 w-3" /> {copiedUpi ? 'Copied UPI ID' : 'Copy UPI ID'}
                      </button>
                    </div>
                  </div>
                  {payCfg.paymentConfig.paymentInstructions && (
                    <div className="pt-1">
                      <span className="text-[11px] text-slate-500 block">Payment Instructions</span>
                      <p className="mt-0.5 whitespace-pre-line text-slate-700">{payCfg.paymentConfig.paymentInstructions}</p>
                    </div>
                  )}
                </div>
                <div className="flex justify-center">
                  {payCfg.paymentConfig.qrImageUrl ? (
                    <img src={payCfg.paymentConfig.qrImageUrl} alt="Super Admin Official UPI QR Code" className="h-36 w-36 rounded-xl border border-purple-200 bg-white p-2 object-contain" />
                  ) : (
                    <div
                      className="h-36 w-36 rounded-xl border border-purple-200 bg-white p-2 [&>svg]:h-full [&>svg]:w-full"
                      aria-label="Super Admin Official UPI QR Code"
                      dangerouslySetInnerHTML={{ __html: generateQrSvgMarkup(payCfg.paymentConfig.upiUri, 3) }}
                    />
                  )}
                </div>
              </div>
            )
          ) : payCfg.verificationStatus === 'rejected' ? (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900 space-y-1.5">
              <p className="font-bold">Super Admin payment details are hidden because your organisation verification was rejected.</p>
              {payCfg.rejectionReason && <p><strong>Rejection reason:</strong> {payCfg.rejectionReason}</p>}
              <p className="text-[11px] text-rose-800">Please correct your documents in <strong>My Organisation → Documents</strong> and resubmit for Super Admin verification.</p>
            </div>
          ) : (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 space-y-1">
              <p className="font-bold">{payCfg.message || 'Payment configuration will be available after Super Admin verification.'}</p>
              {payCfg.rejectionReason && <p className="text-[11px] text-amber-800">Super Admin remarks: {payCfg.rejectionReason}</p>}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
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
              <button type="button" disabled={!custom.from || !custom.to || custom.from > custom.to} onClick={() => setRange(custom)} className="rounded-lg bg-eltnoy-navy-800 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">Apply</button>
            </>
          )}
          <button type="button" onClick={() => { overview.reload(); loadPaymentConfig(); }} aria-label="Refresh payments" className="rounded-lg border border-slate-300 bg-white p-2.5 text-slate-700 hover:bg-slate-50">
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
