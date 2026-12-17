// Payments & Fees tabs. Every figure comes from the server (GET /api/center/finance/*, /api/center/payments);
// fee collection is not connected (payments, F-6), so fee figures are the real, empty state, said plainly.
import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowDownLeft, ArrowUpRight, BadgeIndianRupee, Banknote, CheckCircle2, Clock3, FileText, Landmark, ReceiptIndianRupee, RotateCcw, Wallet } from 'lucide-react';
import { ApiError } from '../../../api';
import { RESERVATION_CATEGORIES, RESERVATION_LABEL } from '../../../utils/examConfig';
import { indianDate, indianDateTime } from '../../../utils/applicantsView';
import { FEE_STATUS_LABEL, WITHDRAWAL_STEPS, categoryFee, inr, maskName, maskReference, runningTotal, rupeesToPaise, withdrawalStep } from '../../../utils/financeView';
import { examStatusLabel, isInstituteEditableExam } from '../../../utils/workspaceExams';
import { sendWorkspaceWrite, useWorkspaceResource, type ResourceState } from '../useWorkspaceResource';
import { Badge, Donut, Empty, ErrorBox, Kpi, Pager, Panel, Skeleton, TrendChart, selectClass } from './parts';

export interface WalletPosition { balance_paise: string; reserved_paise: string; requested_paise: string; approved_unpaid_paise: string; total_credits_paise: string; total_withdrawn_paise: string; available_paise: string }
export interface ExamFeeRow { id: string; exam_code: string; title: string; academic_year: string; lifecycle_status: string; fee_paise: string; fees: unknown; late_deadline: string | null; applications: number; unpaid: number; waived: number; paid: number }
export interface LedgerEntry { id: string; entry_type: 'credit' | 'debit'; amount_paise: string; description: string; payment_reference: string | null; transfer_reference: string | null; withdrawal_id: string | null; created_at: string }
export interface Overview {
  range: { from: string; to: string };
  wallet: WalletPosition;
  period: { credits_paise: string; withdrawn_paise: string; credit_count: number; debit_count: number };
  trend: Array<{ day: string; credits_paise: string; withdrawn_paise: string }>;
  feeTransactions: { total: number; successful_paise: string; successful: number; pending: number; failed: number; refunded: number };
  applicationFees: { total: number; unpaid: number; waived: number; paid: number };
  exams: ExamFeeRow[];
  recentEntries: LedgerEntry[];
}
export type TabKey = 'overview' | 'exams' | 'transactions' | 'wallet' | 'withdrawals' | 'reports';

const errorText = (error: unknown) => (error instanceof ApiError || error instanceof Error ? error.message : 'The request could not be completed.');

const NotConnected: React.FC = () => (
  <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
    Online fee collection is not connected for Organisation examinations yet, so no fee payments are recorded or verified on ELTNOY.
  </p>
);

const EntryRow: React.FC<{ entry: LedgerEntry }> = ({ entry }) => (
  <li className="flex items-start justify-between gap-3 py-2.5">
    <div className="flex min-w-0 items-start gap-2">
      <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full ${entry.entry_type === 'credit' ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700'}`} aria-hidden="true">
        {entry.entry_type === 'credit' ? <ArrowDownLeft className="h-4 w-4" /> : <ArrowUpRight className="h-4 w-4" />}
      </span>
      <div className="min-w-0">
        <p className="break-words text-sm font-semibold text-slate-900">{entry.description}</p>
        <p className="text-[11px] text-slate-500">{entry.entry_type === 'credit' ? `Payment ref. ${maskReference(entry.payment_reference)}` : `Transfer ref. ${maskReference(entry.transfer_reference)}`} · {indianDateTime(entry.created_at)}</p>
      </div>
    </div>
    <span className={`whitespace-nowrap text-sm font-bold ${entry.entry_type === 'credit' ? 'text-brand-700' : 'text-rose-700'}`}>{entry.entry_type === 'credit' ? '+' : '−'}{inr(entry.amount_paise)}</span>
  </li>
);

// ---------------------------------------------------------------------------------------------------------
export const OverviewTab: React.FC<{ state: ResourceState<Overview>; reload: () => void; goTo: (tab: TabKey) => void }> = ({ state, reload, goTo }) => {
  if (state.status === 'loading') return <div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">{Array.from({ length: 6 }, (_, index) => <div key={index} className="h-24 animate-pulse rounded-2xl bg-slate-100" />)}</div>;
  if (state.status === 'error') return <ErrorBox message={`Payments could not be loaded: ${state.message}`} onRetry={reload} />;
  const data = state.data;
  const f = data.feeTransactions;
  const a = data.applicationFees;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        <Kpi label="Total fees collected" value={inr(f.successful_paise)} tone="blue" icon={<BadgeIndianRupee className="h-5 w-5" />} note={f.total === 0 ? 'Fee collection not connected' : `${f.successful} payments`} />
        <Kpi label="Unpaid applications" value={a.unpaid.toLocaleString('en-IN')} tone="amber" icon={<Clock3 className="h-5 w-5" />} note="Fee status recorded on applications" />
        <Kpi label="Verified payments" value={f.successful.toLocaleString('en-IN')} tone="green" icon={<CheckCircle2 className="h-5 w-5" />} note={`${a.waived.toLocaleString('en-IN')} applications fee waived`} />
        <Kpi label="Refunds" value={f.refunded.toLocaleString('en-IN')} tone="red" icon={<RotateCcw className="h-5 w-5" />} note="Refunded fee payments" />
        <Kpi label="Wallet balance" value={inr(data.wallet.balance_paise)} tone="navy" icon={<Wallet className="h-5 w-5" />} note="Verified credits minus paid withdrawals" />
        <Kpi label="Available for withdrawal" value={inr(data.wallet.available_paise)} tone="emerald" icon={<Landmark className="h-5 w-5" />} note={`${inr(data.wallet.reserved_paise)} held by open requests`} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <Panel title="Wallet credits" description={`Running total of verified credits in this period: ${inr(data.period.credits_paise)} from ${data.period.credit_count} credit${data.period.credit_count === 1 ? '' : 's'}`}>
          {data.period.credit_count === 0 && data.period.debit_count === 0 && <p className="mb-2 text-xs text-slate-500">No wallet credits in this period.</p>}
          <TrendChart days={data.trend.map((row) => row.day)} values={runningTotal(data.trend.map((row) => Number(row.credits_paise)))} label="Running total of wallet credits in this period" />
        </Panel>
        <Panel title="Fee status (applications)" description="As recorded by your organisation">
          {a.total === 0 ? <Empty>No applications recorded yet.</Empty> : (
            <Donut label="Applications by fee status" total={a.total} parts={[{ key: 'unpaid', label: 'Unpaid', value: a.unpaid }, { key: 'waived', label: 'Fee waived', value: a.waived }, { key: 'paid', label: 'Paid', value: a.paid }]} />
          )}
        </Panel>
        <Panel title="Organisation wallet">
          <p className="text-2xl font-black text-slate-900">{inr(data.wallet.balance_paise)}</p>
          <p className="text-xs text-slate-500">Current balance (verified by ELTNOY)</p>
          <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-bold text-emerald-900">{inr(data.wallet.available_paise)} <span className="font-normal">available for withdrawal</span></p>
          <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
            <div><dt className="text-xs text-slate-500">Total credits</dt><dd className="font-bold">{inr(data.wallet.total_credits_paise)}</dd></div>
            <div><dt className="text-xs text-slate-500">Total withdrawn</dt><dd className="font-bold">{inr(data.wallet.total_withdrawn_paise)}</dd></div>
          </dl>
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="button" onClick={() => goTo('withdrawals')} className="rounded-lg bg-brand-700 px-3 py-2 text-sm font-bold text-white hover:bg-brand-600">Request withdrawal</button>
            <button type="button" onClick={() => goTo('wallet')} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-700 hover:bg-slate-50">Wallet history</button>
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel title="Examination-wise fees" actions={<button type="button" onClick={() => goTo('exams')} className="text-sm font-bold text-brand-800 hover:underline">View all</button>} padded={false}>
          <ExamFeeTable exams={data.exams.slice(0, 5)} compact />
        </Panel>
        <Panel title="Recent wallet activity" actions={<button type="button" onClick={() => goTo('wallet')} className="text-sm font-bold text-brand-800 hover:underline">View all</button>}>
          {data.recentEntries.length === 0 ? <Empty>No wallet activity yet. Credits appear after ELTNOY verifies a payment to your institute.</Empty>
            : <ul className="divide-y divide-slate-100">{data.recentEntries.map((entry) => <EntryRow key={entry.id} entry={entry} />)}</ul>}
        </Panel>
      </div>
      <NotConnected />
    </div>
  );
};

// ---------------------------------------------------------------------------------------------------------
const ExamFeeTable: React.FC<{ exams: ExamFeeRow[]; compact?: boolean }> = ({ exams, compact }) => (
  exams.length === 0 ? <div className="p-4"><Empty>No examinations yet. Fee structures are set in Exam Management → Create examination.</Empty></div> : (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] text-left text-sm">
        <thead className="bg-slate-50 text-xs font-bold text-slate-600">
          <tr><th scope="col" className="px-4 py-2.5">Examination</th><th scope="col" className="px-3 py-2.5">Code</th>{!compact && <th scope="col" className="px-3 py-2.5">Year</th>}<th scope="col" className="px-3 py-2.5">Application fee</th><th scope="col" className="px-3 py-2.5">Applications</th><th scope="col" className="px-3 py-2.5">Unpaid</th><th scope="col" className="px-3 py-2.5">Waived</th><th scope="col" className="px-3 py-2.5">Collected</th></tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {exams.map((exam) => (
            <tr key={exam.id}>
              <th scope="row" className="px-4 py-2.5 font-semibold text-slate-900">{exam.title}<span className="block text-[11px] font-normal text-slate-500">{examStatusLabel(exam.lifecycle_status)}</span></th>
              <td className="px-3 py-2.5 text-slate-700">{exam.exam_code}</td>
              {!compact && <td className="px-3 py-2.5 text-slate-700">{exam.academic_year}</td>}
              <td className="px-3 py-2.5 font-semibold">{inr(exam.fee_paise)}<span className="block text-[11px] font-normal text-slate-500">General / UR</span></td>
              <td className="px-3 py-2.5">{exam.applications.toLocaleString('en-IN')}</td>
              <td className="px-3 py-2.5"><Badge tone="amber">{exam.unpaid}</Badge></td>
              <td className="px-3 py-2.5"><Badge tone="slate">{exam.waived}</Badge></td>
              <td className="px-3 py-2.5 text-xs text-slate-500">Not collected on ELTNOY</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
);

export const ExamFeesTab: React.FC<{ state: ResourceState<Overview>; reload: () => void }> = ({ state, reload }) => {
  const [openId, setOpenId] = useState<string | null>(null);
  if (state.status === 'loading') return <Skeleton label="Loading examination fees" />;
  if (state.status === 'error') return <ErrorBox message={state.message} onRetry={reload} />;
  const exams = state.data.exams;
  return (
    <div className="space-y-4">
      <Panel title="Examination-wise fee structure" description="Fees are part of each examination's configuration. They can be changed in Exam Management only while an examination is a draft or returned for changes; ELTNOY approves them with the examination." padded={false}>
        <ExamFeeTable exams={exams} />
      </Panel>
      {exams.map((exam) => {
        const open = openId === exam.id;
        const fees = exam.fees as { correctionFee?: number | null; exemptionNotes?: string } | null;
        return (
          <section key={exam.id} className="rounded-2xl border border-slate-200 bg-white shadow-sm">
            <button type="button" aria-expanded={open} onClick={() => setOpenId(open ? null : exam.id)} className="flex w-full flex-wrap items-center justify-between gap-2 px-5 py-3 text-left">
              <span className="font-bold text-eltnoy-navy-800">{exam.title} ({exam.exam_code})</span>
              <span className="text-xs font-semibold text-slate-500">{isInstituteEditableExam(exam.lifecycle_status) ? 'Editable in Exam Management' : 'Locked: under ELTNOY review or approved'} · {open ? 'Hide' : 'Category-wise fees'}</span>
            </button>
            {open && (
              <div className="border-t border-slate-100 p-5">
                {!exam.fees ? <Empty>This examination was created before the fee table existed; only the single fee {inr(exam.fee_paise)} is recorded.</Empty> : (
                  <>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[420px] text-left text-sm">
                        <thead className="text-xs font-bold text-slate-600"><tr><th scope="col" className="py-2 pr-3">Category</th><th scope="col" className="py-2 pr-3">Application fee</th><th scope="col" className="py-2">Late fee</th></tr></thead>
                        <tbody className="divide-y divide-slate-100">
                          {RESERVATION_CATEGORIES.map((category) => {
                            const fee = categoryFee(exam.fees, category, 'fee');
                            const late = categoryFee(exam.fees, category, 'lateFee');
                            return <tr key={category}><th scope="row" className="py-2 pr-3 font-semibold">{RESERVATION_LABEL[category]}</th><td className="py-2 pr-3">{fee === null ? '—' : fee === 0 ? <Badge tone="green">Exempt</Badge> : inr(fee)}</td><td className="py-2">{late ? inr(late) : '—'}</td></tr>;
                          })}
                        </tbody>
                      </table>
                    </div>
                    <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-3">
                      <div><dt className="text-xs text-slate-500">Correction fee</dt><dd className="font-semibold">{typeof fees?.correctionFee === 'number' ? inr(fees.correctionFee) : 'None'}</dd></div>
                      <div><dt className="text-xs text-slate-500">Late applications until</dt><dd className="font-semibold">{exam.late_deadline ? indianDate(`${exam.late_deadline}T12:00:00+05:30`) : 'No late window'}</dd></div>
                      <div className="sm:col-span-3"><dt className="text-xs text-slate-500">Fee waiver / exemption</dt><dd>{fees?.exemptionNotes || 'None recorded'}</dd></div>
                    </dl>
                  </>
                )}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
};

// ---------------------------------------------------------------------------------------------------------
interface FeeTransaction { id: string; txn_ref: string; application_id: string | null; candidate_name: string; exam_title: string | null; amount_paise: string; payment_method: string; status: string; created_at: string }
interface PaymentsResponse { transactions: FeeTransaction[]; refunds: Array<{ id: string; txn_ref: string; amount_paise: string; status: string; created_at: string }> }
const TXN_TONE: Readonly<Record<string, 'green' | 'amber' | 'red' | 'slate' | 'blue'>> = Object.freeze({ successful: 'green', pending: 'amber', initiated: 'amber', failed: 'red', refunded: 'slate' });

export const TransactionsTab: React.FC = () => {
  const payments = useWorkspaceResource<PaymentsResponse>('/api/center/payments');
  const [status, setStatus] = useState('all');
  const [method, setMethod] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const rows = useMemo(() => {
    if (payments.state.status !== 'success') return [];
    const needle = search.trim().toLowerCase();
    return payments.state.data.transactions.filter((row) => (status === 'all' || row.status === status) && (method === 'all' || row.payment_method === method)
      && (!needle || row.txn_ref.toLowerCase().includes(needle) || (row.exam_title ?? '').toLowerCase().includes(needle)));
  }, [payments.state, status, method, search]);
  const pageRows = rows.slice((page - 1) * 10, page * 10);
  return (
    <Panel title="Fee transactions" description="Fee payments recorded for your examinations (the latest 200)." padded={false}>
      <div className="grid gap-3 border-b border-slate-100 px-4 pb-4 sm:grid-cols-3">
        <label className="text-xs font-bold text-slate-700">Transaction ID or examination<input type="search" className={`${selectClass} mt-1`} value={search} maxLength={80} onChange={(event) => { setSearch(event.target.value); setPage(1); }} /></label>
        <label className="text-xs font-bold text-slate-700">Payment status<select className={`${selectClass} mt-1`} value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}><option value="all">All</option>{Object.entries(FEE_STATUS_LABEL).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-700">Payment method<select className={`${selectClass} mt-1`} value={method} onChange={(event) => { setMethod(event.target.value); setPage(1); }}><option value="all">All</option>{['UPI', 'Card', 'NetBanking', 'Challan', 'Manual'].map((item) => <option key={item}>{item}</option>)}</select></label>
      </div>
      {payments.state.status === 'loading' && <div className="p-4"><Skeleton label="Loading transactions" /></div>}
      {payments.state.status === 'error' && <div className="p-4"><ErrorBox message={payments.state.message} onRetry={payments.reload} /></div>}
      {payments.state.status === 'success' && (rows.length === 0 ? (
        <div className="space-y-3 p-4">
          <Empty>{payments.state.data.transactions.length === 0 ? 'No fee transactions. Online fee collection is not connected for Organisation examinations, so no payment has been recorded.' : 'No transactions match these filters.'}</Empty>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold text-slate-600"><tr><th scope="col" className="px-4 py-2.5">Transaction ID</th><th scope="col" className="px-3 py-2.5">Candidate</th><th scope="col" className="px-3 py-2.5">Examination</th><th scope="col" className="px-3 py-2.5">Amount</th><th scope="col" className="px-3 py-2.5">Method</th><th scope="col" className="px-3 py-2.5">Date</th><th scope="col" className="px-3 py-2.5">Status</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {pageRows.map((row) => (
                  <tr key={row.id}><th scope="row" className="px-4 py-2.5 font-semibold">{row.txn_ref}</th><td className="px-3 py-2.5">{maskName(row.candidate_name)}</td><td className="px-3 py-2.5">{row.exam_title ?? '—'}</td><td className="px-3 py-2.5 font-semibold">{inr(row.amount_paise)}</td><td className="px-3 py-2.5">{row.payment_method}</td><td className="px-3 py-2.5">{indianDate(row.created_at)}</td><td className="px-3 py-2.5"><Badge tone={TXN_TONE[row.status] ?? 'slate'}>{FEE_STATUS_LABEL[row.status] ?? row.status}</Badge></td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={page} pageSize={10} total={rows.length} noun="transactions" onPage={setPage} />
        </>
      ))}
      <div className="p-4 pt-0"><NotConnected /></div>
    </Panel>
  );
};

// ---------------------------------------------------------------------------------------------------------
interface LedgerResponse { entries: LedgerEntry[]; total: number; page: number; pageSize: number }

export const WalletTab: React.FC<{ overview: ResourceState<Overview>; range: { from: string; to: string } }> = ({ overview, range }) => {
  const [type, setType] = useState<'all' | 'credit' | 'debit'>('all');
  const [page, setPage] = useState(1);
  const ledger = useWorkspaceResource<LedgerResponse>(`/api/center/finance/ledger?from=${range.from}&to=${range.to}${type === 'all' ? '' : `&type=${type}`}${page > 1 ? `&page=${page}` : ''}`);
  const wallet = overview.status === 'success' ? overview.data.wallet : null;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Current verified balance" value={wallet ? inr(wallet.balance_paise) : '—'} tone="navy" icon={<Wallet className="h-5 w-5" />} note="All credits ELTNOY verified, minus withdrawals already paid to you" />
        <Kpi label="Available balance" value={wallet ? inr(wallet.available_paise) : '—'} tone="emerald" icon={<Landmark className="h-5 w-5" />} note="Balance minus requests still open (requested or approved, not yet paid)" />
        <Kpi label="Total credits" value={wallet ? inr(wallet.total_credits_paise) : '—'} tone="green" icon={<ArrowDownLeft className="h-5 w-5" />} note="Every verified credit since the wallet opened" />
        <Kpi label="Total withdrawals" value={wallet ? inr(wallet.total_withdrawn_paise) : '—'} tone="red" icon={<ArrowUpRight className="h-5 w-5" />} note="Withdrawals ELTNOY has paid by bank transfer" />
      </div>
      <Panel title="Wallet ledger" description="Every credit and debit, newest first. Entries are never changed or deleted." actions={
        <label className="text-xs font-bold text-slate-700">Type
          <select className={`${selectClass} mt-1`} value={type} onChange={(event) => { setType(event.target.value as typeof type); setPage(1); }}><option value="all">All</option><option value="credit">Credits</option><option value="debit">Withdrawals paid</option></select>
        </label>
      }>
        {ledger.state.status === 'loading' && <Skeleton label="Loading wallet ledger" />}
        {ledger.state.status === 'error' && <ErrorBox message={ledger.state.message} onRetry={ledger.reload} />}
        {ledger.state.status === 'success' && (ledger.state.data.entries.length === 0
          ? <Empty>No wallet entries in this period. Credits are added only by ELTNOY after it verifies a payment to your institute.</Empty>
          : <ul className="divide-y divide-slate-100">{ledger.state.data.entries.map((entry) => <EntryRow key={entry.id} entry={entry} />)}</ul>)}
      </Panel>
      {ledger.state.status === 'success' && <Pager page={ledger.state.data.page} pageSize={ledger.state.data.pageSize} total={ledger.state.data.total} noun="entries" onPage={setPage} />}
    </div>
  );
};

// ---------------------------------------------------------------------------------------------------------
interface WithdrawalRow { id: string; amount_paise: string; status: string; transfer_reference: string | null; reviewed_at: string | null; created_at: string }
interface WithdrawalsResponse { withdrawals: WithdrawalRow[]; total: number; page: number; pageSize: number; counts: { total: number; pending: number; approved: number; paid: number; rejected: number } }
const WD_TONE: Readonly<Record<string, 'green' | 'amber' | 'red' | 'blue'>> = Object.freeze({ pending: 'amber', approved: 'blue', paid: 'green', rejected: 'red' });

export const WithdrawalsTab: React.FC<{ overview: ResourceState<Overview>; onChanged: () => void }> = ({ overview, onChanged }) => {
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const list = useWorkspaceResource<WithdrawalsResponse>(`/api/center/finance/withdrawals?status=${status}${page > 1 ? `&page=${page}` : ''}`);
  const [amount, setAmount] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const wallet = overview.status === 'success' ? overview.data.wallet : null;
  const paise = rupeesToPaise(amount);
  const tooMuch = paise !== null && wallet !== null && BigInt(paise) > BigInt(wallet.available_paise);

  const submit = async () => {
    if (paise === null) return;
    setBusy(true);
    setError(null);
    try {
      await sendWorkspaceWrite('/api/center/withdrawals', 'POST', { amountPaise: paise });
      setNotice(`Withdrawal request for ${inr(paise)} submitted. The amount is held while ELTNOY reviews it.`);
      setAmount('');
      setConfirming(false);
      setPage(1);
      list.reload();
      onChanged();
    } catch (submitError) {
      setError(errorText(submitError));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <Panel title="Request a withdrawal" description="ELTNOY reviews each request, transfers the money manually to your registered bank account, then records the transfer reference.">
          <p className="text-sm text-slate-600">Available for withdrawal</p>
          <p className="text-2xl font-black text-brand-800">{wallet ? inr(wallet.available_paise) : '—'}</p>
          <label className="mt-3 block text-xs font-bold text-slate-700" htmlFor="withdrawal-amount">Amount (₹)</label>
          <input id="withdrawal-amount" inputMode="decimal" className={`${selectClass} mt-1`} value={amount} onChange={(event) => { setAmount(event.target.value); setConfirming(false); setError(null); }} placeholder="e.g. 25000" aria-invalid={amount !== '' && (paise === null || tooMuch)} />
          {amount !== '' && paise === null && <p className="mt-1 text-xs text-rose-700">Enter an amount above zero with at most two decimals.</p>}
          {tooMuch && <p className="mt-1 text-xs text-rose-700">That is more than the available balance.</p>}
          {!confirming ? (
            <button type="button" disabled={paise === null || tooMuch || busy} onClick={() => setConfirming(true)} className="mt-3 rounded-lg bg-brand-700 px-4 py-2 text-sm font-bold text-white hover:bg-brand-600 disabled:opacity-50">Request withdrawal</button>
          ) : (
            <div role="alertdialog" aria-label="Confirm withdrawal request" className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <p className="font-bold">Request {paise !== null ? inr(paise) : ''} from your wallet?</p>
              <p className="mt-1 text-xs">The amount is held until ELTNOY approves or rejects the request. Do not send bank details here.</p>
              <div className="mt-2 flex gap-2">
                <button type="button" disabled={busy} onClick={() => void submit()} className="rounded-lg bg-brand-700 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">{busy ? 'Submitting…' : 'Confirm request'}</button>
                <button type="button" disabled={busy} onClick={() => setConfirming(false)} className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold">Cancel</button>
              </div>
            </div>
          )}
          {error && <p role="alert" className="mt-2 text-sm text-rose-800">{error}</p>}
          {notice && <p role="status" className="mt-2 rounded-lg bg-emerald-50 p-2 text-sm text-emerald-900">{notice}</p>}
          <p className="mt-3 text-[11px] text-slate-500">ELTNOY does not store your bank account in this workspace. Your organisation cannot approve or pay its own request.</p>
        </Panel>
        <Panel title="Withdrawal process">
          <ol className="grid gap-2 sm:grid-cols-3">
            {WITHDRAWAL_STEPS.map((step, index) => (
              <li key={step} className="rounded-xl border border-slate-200 p-3 text-sm"><span className="grid h-6 w-6 place-items-center rounded-full bg-emerald-50 text-xs font-black text-emerald-800">{index + 1}</span><p className="mt-1 font-bold text-slate-800">{step}</p><p className="text-xs text-slate-500">{['You request an amount; it is held.', 'An ELTNOY Super Admin reviews it.', 'A different Super Admin records the bank transfer reference.'][index]}</p></li>
            ))}
          </ol>
          <p className="mt-2 text-xs text-slate-500">A request can instead be rejected by ELTNOY; the held amount is released.</p>
        </Panel>
      </div>
      <Panel title="Withdrawal requests" padded={false} actions={
        <label className="text-xs font-bold text-slate-700">Status
          <select className={`${selectClass} mt-1`} value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
            <option value="all">All{list.state.status === 'success' ? ` (${list.state.data.counts.total})` : ''}</option>
            <option value="pending">Requested</option><option value="approved">Approved</option><option value="paid">Completed</option><option value="rejected">Rejected</option>
          </select>
        </label>
      }>
        {list.state.status === 'loading' && <div className="p-4"><Skeleton label="Loading withdrawal requests" /></div>}
        {list.state.status === 'error' && <div className="p-4"><ErrorBox message={list.state.message} onRetry={list.reload} /></div>}
        {list.state.status === 'success' && (list.state.data.withdrawals.length === 0 ? <div className="p-4"><Empty>No withdrawal requests{status === 'all' ? ' yet' : ' with this status'}.</Empty></div> : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="bg-slate-50 text-xs font-bold text-slate-600"><tr><th scope="col" className="px-4 py-2.5">Request</th><th scope="col" className="px-3 py-2.5">Requested on</th><th scope="col" className="px-3 py-2.5">Amount</th><th scope="col" className="px-3 py-2.5">Status</th><th scope="col" className="px-3 py-2.5">ELTNOY review</th><th scope="col" className="px-3 py-2.5">Transfer reference</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {list.state.data.withdrawals.map((row) => {
                    const step = withdrawalStep(row.status);
                    return (
                      <tr key={row.id}>
                        <th scope="row" className="px-4 py-2.5 font-mono text-xs text-slate-700">WD-{row.id.slice(0, 8).toUpperCase()}</th>
                        <td className="px-3 py-2.5">{indianDate(row.created_at)}</td>
                        <td className="px-3 py-2.5 font-semibold">{inr(row.amount_paise)}</td>
                        <td className="px-3 py-2.5"><Badge tone={WD_TONE[row.status] ?? 'blue'}>{step.label}</Badge></td>
                        <td className="px-3 py-2.5 text-xs text-slate-600">{row.reviewed_at ? `Reviewed ${indianDate(row.reviewed_at)}` : 'Awaiting review'}</td>
                        <td className="px-3 py-2.5 font-mono text-xs">{row.transfer_reference ?? '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pager page={list.state.data.page} pageSize={list.state.data.pageSize} total={list.state.data.total} noun="requests" onPage={setPage} />
          </>
        ))}
      </Panel>
    </div>
  );
};

// ---------------------------------------------------------------------------------------------------------
type ReportKey = 'collection' | 'exams' | 'category' | 'pending' | 'refunds' | 'withdrawals' | 'reconciliation';
const REPORTS: ReadonlyArray<{ key: ReportKey; title: string; subtitle: string; icon: React.ReactNode }> = [
  { key: 'collection', title: 'Collection report', subtitle: 'Wallet credits by date', icon: <ReceiptIndianRupee className="h-5 w-5" /> },
  { key: 'exams', title: 'Examination-wise report', subtitle: 'Applications and fees', icon: <FileText className="h-5 w-5" /> },
  { key: 'category', title: 'Category-wise fees', subtitle: 'General, OBC, SC, ST, EWS, PwD', icon: <BadgeIndianRupee className="h-5 w-5" /> },
  { key: 'pending', title: 'Unpaid applications', subtitle: 'Fee not yet received', icon: <Clock3 className="h-5 w-5" /> },
  { key: 'refunds', title: 'Refund report', subtitle: 'Refunded fee payments', icon: <RotateCcw className="h-5 w-5" /> },
  { key: 'withdrawals', title: 'Withdrawal report', subtitle: 'Requests and status', icon: <Banknote className="h-5 w-5" /> },
  { key: 'reconciliation', title: 'Reconciliation', subtitle: 'Wallet position check', icon: <CheckCircle2 className="h-5 w-5" /> },
];

export const ReportsTab: React.FC<{ state: ResourceState<Overview>; reload: () => void; range: { from: string; to: string } }> = ({ state, reload, range }) => {
  const [report, setReport] = useState<ReportKey>('collection');
  if (state.status === 'loading') return <Skeleton label="Loading reports" />;
  if (state.status === 'error') return <ErrorBox message={state.message} onRetry={reload} />;
  const data = state.data;
  const w = data.wallet;
  const days = data.trend.filter((row) => Number(row.credits_paise) > 0 || Number(row.withdrawn_paise) > 0);
  const check = BigInt(w.total_credits_paise) - BigInt(w.total_withdrawn_paise) === BigInt(w.balance_paise);
  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4 2xl:grid-cols-7">
        {REPORTS.map((item) => (
          <button key={item.key} type="button" aria-pressed={report === item.key} onClick={() => setReport(item.key)} className={`flex items-start gap-2 rounded-xl border p-3 text-left ${report === item.key ? 'border-emerald-500 bg-emerald-50' : 'border-slate-200 bg-white hover:bg-slate-50'}`}>
            <span className="text-eltnoy-navy-800" aria-hidden="true">{item.icon}</span>
            <span><span className="block text-sm font-bold text-slate-900">{item.title}</span><span className="block text-[11px] text-slate-500">{item.subtitle}</span></span>
          </button>
        ))}
      </div>
      <Panel title={REPORTS.find((item) => item.key === report)!.title} description="On screen only. Downloading Organisation reports is not available until ELTNOY decides on Organisation exports (PERM-05).">
        {report === 'collection' && (days.length === 0 ? <Empty>No wallet credits or paid withdrawals between {indianDate(`${range.from}T12:00:00+05:30`)} and {indianDate(`${range.to}T12:00:00+05:30`)}.</Empty> : (
          <table className="w-full text-left text-sm"><thead className="text-xs font-bold text-slate-600"><tr><th scope="col" className="py-2">Date</th><th scope="col" className="py-2">Credits</th><th scope="col" className="py-2">Withdrawals paid</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{days.map((row) => <tr key={row.day}><td className="py-2">{indianDate(`${row.day}T12:00:00+05:30`)}</td><td className="py-2 text-brand-700">{inr(row.credits_paise)}</td><td className="py-2 text-rose-700">{inr(row.withdrawn_paise)}</td></tr>)}</tbody></table>
        ))}
        {report === 'exams' && <ExamFeeTable exams={data.exams} />}
        {report === 'category' && (data.exams.filter((exam) => exam.fees).length === 0 ? <Empty>No examination has a category-wise fee table yet.</Empty> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-left text-sm"><thead className="text-xs font-bold text-slate-600"><tr><th scope="col" className="py-2 pr-3">Examination</th>{RESERVATION_CATEGORIES.map((category) => <th key={category} scope="col" className="py-2 pr-3">{RESERVATION_LABEL[category]}</th>)}</tr></thead>
            <tbody className="divide-y divide-slate-100">{data.exams.filter((exam) => exam.fees).map((exam) => <tr key={exam.id}><th scope="row" className="py-2 pr-3 font-semibold">{exam.exam_code}</th>{RESERVATION_CATEGORIES.map((category) => { const fee = categoryFee(exam.fees, category, 'fee'); return <td key={category} className="py-2 pr-3">{fee === null ? '—' : fee === 0 ? 'Exempt' : inr(fee)}</td>; })}</tr>)}</tbody></table></div>
        ))}
        {report === 'pending' && (data.applicationFees.unpaid === 0 ? <Empty>No unpaid applications.</Empty> : (
          <table className="w-full text-left text-sm"><thead className="text-xs font-bold text-slate-600"><tr><th scope="col" className="py-2">Examination</th><th scope="col" className="py-2">Unpaid applications</th></tr></thead>
            <tbody className="divide-y divide-slate-100">{data.exams.filter((exam) => exam.unpaid > 0).map((exam) => <tr key={exam.id}><td className="py-2">{exam.title} ({exam.exam_code})</td><td className="py-2 font-semibold">{exam.unpaid}</td></tr>)}</tbody></table>
        ))}
        {report === 'refunds' && <Empty>{data.feeTransactions.refunded === 0 ? 'No refunded fee payments. Fee collection is not connected, so there is nothing to refund on ELTNOY.' : `${data.feeTransactions.refunded} refunded fee payments.`}</Empty>}
        {report === 'withdrawals' && (
          <dl className="grid gap-3 text-sm sm:grid-cols-4">
            <div><dt className="text-xs text-slate-500">Requested, awaiting review</dt><dd className="font-bold">{inr(w.requested_paise)}</dd></div>
            <div><dt className="text-xs text-slate-500">Approved, transfer pending</dt><dd className="font-bold">{inr(w.approved_unpaid_paise)}</dd></div>
            <div><dt className="text-xs text-slate-500">Paid (all time)</dt><dd className="font-bold">{inr(w.total_withdrawn_paise)}</dd></div>
            <div><dt className="text-xs text-slate-500">Paid in this period</dt><dd className="font-bold">{inr(data.period.withdrawn_paise)}</dd></div>
          </dl>
        )}
        {report === 'reconciliation' && (
          <div className="space-y-2 text-sm">
            <p>Total credits {inr(w.total_credits_paise)} − withdrawals paid {inr(w.total_withdrawn_paise)} = {inr((BigInt(w.total_credits_paise) - BigInt(w.total_withdrawn_paise)).toString())}</p>
            <p>Wallet balance reported by the server: <strong>{inr(w.balance_paise)}</strong></p>
            <p className={check ? 'font-bold text-brand-800' : 'font-bold text-rose-800'}>{check ? 'Matches: every ledger entry is accounted for.' : 'Does not match: contact ELTNOY support.'}</p>
            <p>Held by open requests: {inr(w.reserved_paise)} · Available: {inr(w.available_paise)}</p>
          </div>
        )}
      </Panel>
    </div>
  );
};
