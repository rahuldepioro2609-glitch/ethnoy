import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BellRing,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  FileText,
  Globe2,
  HeartHandshake,
  IndianRupee,
  LifeBuoy,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  Users,
  Video,
  Wallet,
  XCircle,
} from 'lucide-react';
import { ErrorState, LoadingState } from '../ui';

type DashboardRow = Record<string, unknown>;

export interface SuperAdminDashboardData {
  stats?: DashboardRow;
  monthlyApplications?: DashboardRow[];
  pendingApprovals?: DashboardRow[];
  recentActivity?: DashboardRow[];
  databaseStatus?: string;
}

interface HubInstituteSummary {
  id: string;
  organizationTypeCode?: string;
  siteTemplate?: string;
  isNgo?: boolean;
  websiteStatus?: string;
  accountStatus?: string;
  donationTotalPaise?: number;
  pendingDonationsCount?: number;
  pendingWithdrawalsCount?: number;
  pendingExamsCount?: number;
  pendingFormsCount?: number;
}

interface EltnoyWalletSummary {
  totalTransactions: number;
  totalGrossCollectedPaise: number;
  totalCommissionPaise: number;
  totalExamConductPaise: number;
  totalEltnoyBalancePaise: number;
  totalClientNetPaise: number;
}

interface Props {
  data: SuperAdminDashboardData | null;
  state: 'loading' | 'success' | 'error' | 'idle';
  error?: string;
  onRetry: () => void;
  onNavigate: (tab: string) => void;
}

const numeric = (data: DashboardRow | undefined, key: string): number | null => {
  const value = data?.[key];
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
};

const numberText = (value: number | null) => value === null ? '—' : new Intl.NumberFormat('en-IN').format(value);
const rupeeText = (paise: number | null) => paise === null
  ? '—'
  : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(paise / 100);

const MODULES = [
  ['institutes', 'Organisation approvals & wallet', Building2],
  ['applications', 'Applications', FileText],
  ['feedback', 'Helpdesk', LifeBuoy],
  ['attempts', 'Mock tests', ClipboardList],
  ['results', 'Results', CheckCircle2],
  ['data-export', 'Excel data', FileText],
  ['platform-staff', 'Staff management', Users],
  ['institute-verification', 'Organisational verification', ShieldCheck],
  ['institution-documents', 'Organisation documents', FileText],
  ['exams', 'Exam forms', ClipboardList],
  ['notices', 'Latest updates', BellRing],
  ['admit-cards', 'Admit cards', FileText],
  ['online-exams', 'Online exams', Video],
  ['answer-keys', 'Answer keys', CheckCircle2],
  ['interviews', 'Interview scheduling', CalendarDays],
  ['training', 'Training videos', Video],
] as const;

export const SuperAdminDashboardOverview: React.FC<Props> = ({ data, state, error, onRetry, onNavigate }) => {
  const [range, setRange] = useState<3 | 6>(6);
  const [hubInstitutes, setHubInstitutes] = useState<HubInstituteSummary[] | null>(null);
  const [eltnoyWallet, setEltnoyWallet] = useState<EltnoyWalletSummary | null>(null);

  useEffect(() => {
    if (state !== 'success') return;
    let active = true;
    Promise.all([
      fetch('/api/admin/institutes-hub', { credentials: 'include' })
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null),
      fetch('/api/admin/eltnoy-wallet', { credentials: 'include' })
        .then((res) => (res.ok ? res.json() : null))
        .catch(() => null),
    ]).then(([hubData, walletData]) => {
      if (!active) return;
      if (hubData && Array.isArray(hubData.institutes)) {
        setHubInstitutes(hubData.institutes as HubInstituteSummary[]);
      }
      if (walletData && walletData.summary) {
        setEltnoyWallet(walletData.summary as EltnoyWalletSummary);
      }
    });
    return () => {
      active = false;
    };
  }, [state]);

  const analytics = useMemo(() => {
    if (!hubInstitutes) return null;
    let ngos = 0;
    let academies = 0;
    let schools = 0;
    let hospitals = 0;
    let others = 0;
    let liveWebsites = 0;
    let totalVerifiedDonationsPaise = 0;
    let pendingDonations = 0;
    let pendingWithdrawals = 0;
    let pendingExamsAndForms = 0;
    let pendingAccounts = 0;

    for (const inst of hubInstitutes) {
      const code = (inst.organizationTypeCode || '').toUpperCase();
      const tpl = (inst.siteTemplate || '').toLowerCase();
      if (inst.isNgo || code === 'ET-002' || tpl === 'ngo') ngos += 1;
      else if (code === 'ET-005' || tpl === 'academy' || tpl === 'coaching') academies += 1;
      else if (code === 'ET-001' || tpl === 'school') schools += 1;
      else if (code === 'ET-003' || tpl === 'hospital') hospitals += 1;
      else others += 1;

      if (inst.websiteStatus === 'active') liveWebsites += 1;
      totalVerifiedDonationsPaise += Number(inst.donationTotalPaise ?? 0);
      pendingDonations += Number(inst.pendingDonationsCount ?? 0);
      pendingWithdrawals += Number(inst.pendingWithdrawalsCount ?? 0);
      pendingExamsAndForms += Number(inst.pendingExamsCount ?? 0) + Number(inst.pendingFormsCount ?? 0);
      if (inst.accountStatus === 'pending') pendingAccounts += 1;
    }

    return {
      ngos,
      academies,
      schools,
      hospitals,
      others,
      liveWebsites,
      totalVerifiedDonationsPaise,
      pendingDonations,
      pendingWithdrawals,
      pendingExamsAndForms,
      pendingAccounts,
    };
  }, [hubInstitutes]);

  const metrics = data?.stats;
  const trend = useMemo(() => (data?.monthlyApplications ?? []).slice(-range), [data?.monthlyApplications, range]);
  const maximum = Math.max(1, ...trend.map((row) => numeric(row, 'applications') ?? 0));
  const cards = [
    { label: 'Total Organisations', value: numberText(numeric(metrics, 'total_institutes')), icon: Building2, tone: 'bg-purple-50 text-purple-700', tab: 'institutes' },
    { label: 'Pending Approvals', value: numberText(numeric(metrics, 'pending_approvals')), icon: BellRing, tone: 'bg-amber-50 text-amber-700', tab: 'approvals' },
    { label: 'Approved Content', value: numberText(numeric(metrics, 'approved_content')), icon: CheckCircle2, tone: 'bg-emerald-50 text-emerald-700', tab: 'notices' },
    { label: 'Rejected Items', value: numberText(numeric(metrics, 'rejected_items')), icon: XCircle, tone: 'bg-violet-50 text-violet-700', tab: 'institutes' },
    { label: 'Organisation Wallet Balance', value: rupeeText(numeric(metrics, 'wallet_balance_paise')), icon: IndianRupee, tone: 'bg-green-50 text-green-700', tab: 'institutes' },
    { label: 'Total Applications', value: numberText(numeric(metrics, 'total_applications')), icon: FileText, tone: 'bg-violet-50 text-violet-700', tab: 'applications' },
  ];

  if (state === 'loading' || state === 'idle') return <LoadingState label="Loading Super Admin dashboard…" className="justify-start px-0 py-10" />;
  if (state === 'error' || !data) return <ErrorState title="Dashboard data unavailable" description={error || 'The authenticated dashboard API did not return data.'} onRetry={onRetry} />;

  return (
    <div className="space-y-5" aria-labelledby="super-admin-overview-title">
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-purple-100 bg-gradient-to-r from-white via-[#F8FAFF] to-[#EEF3FF] p-5 shadow-sm sm:p-6">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-emerald-100 text-emerald-700"><ShieldCheck className="h-7 w-7" /></span>
          <div><p className="text-xs font-extrabold uppercase tracking-[0.14em] text-emerald-800">Super Admin control panel</p><h2 id="super-admin-overview-title" className="mt-1 text-xl font-black text-[#2A1B6B] sm:text-2xl">Welcome back, Super Admin!</h2><p className="mt-1 text-sm text-slate-600">Manage approvals and public content using live platform records.</p></div>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-emerald-200 bg-white px-3 py-1.5 text-xs font-bold text-emerald-800"><span className="h-2 w-2 rounded-full bg-emerald-500" />API and database connected</div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Live platform statistics">
        {cards.map((card) => {
          const Icon = card.icon;
          return <button key={card.label} type="button" onClick={() => onNavigate(card.tab)} className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-purple-200 hover:shadow-md sm:p-5"><div className="flex items-center justify-between gap-3"><p className="text-sm font-bold text-slate-600">{card.label}</p><span className={`grid h-11 w-11 place-items-center rounded-xl ${card.tone}`}><Icon className="h-5 w-5" /></span></div><p className="mt-3 text-2xl font-black tracking-tight text-[#2A1B6B] sm:text-3xl">{card.value}</p></button>;
        })}
      </section>

      {(analytics || eltnoyWallet) && (
        <section className="grid gap-4 xl:grid-cols-12" aria-label="Category breakdown, platform revenue and pending alerts">
          {/* Category Breakdown */}
          {analytics && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#2A1B6B]">
                  <TrendingUp className="h-4 w-4 text-purple-700" /> Partner Categories &amp; Live Sites
                </h3>
                <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800">
                  {analytics.liveWebsites} Live Websites
                </span>
              </div>
              <div className="mt-3.5 grid grid-cols-2 sm:grid-cols-5 gap-2">
                {[
                  { label: 'NGOs', count: analytics.ngos, cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
                  { label: 'Academies', count: analytics.academies, cls: 'bg-amber-50 text-amber-900 border-amber-200' },
                  { label: 'Schools', count: analytics.schools, cls: 'bg-blue-50 text-blue-800 border-blue-200' },
                  { label: 'Hospitals', count: analytics.hospitals, cls: 'bg-rose-50 text-rose-800 border-rose-200' },
                  { label: 'Others', count: analytics.others, cls: 'bg-slate-50 text-slate-700 border-slate-200' },
                ].map((cat) => (
                  <button
                    key={cat.label}
                    type="button"
                    onClick={() => onNavigate('institutes')}
                    className={`rounded-xl border px-2.5 py-2.5 text-center transition hover:brightness-95 ${cat.cls}`}
                  >
                    <p className="text-lg font-black leading-none">{cat.count}</p>
                    <p className="mt-1 text-[10px] font-extrabold uppercase tracking-wide">{cat.label}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* ELTNOY Platform Revenue & NGO Donations */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#2A1B6B]">
                <Wallet className="h-4 w-4 text-emerald-700" /> Platform Revenue &amp; Donations
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('institutes')}
                className="text-xs font-bold text-purple-800 hover:underline"
              >
                Hub <ArrowRight className="inline h-3 w-3" />
              </button>
            </div>
            <div className="mt-3.5 grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-purple-200 bg-purple-50/70 p-3">
                <p className="text-[10px] font-extrabold uppercase text-purple-800">ELTNOY Commission</p>
                <p className="mt-1 text-lg font-black text-[#2A1B6B]">
                  {rupeeText(eltnoyWallet ? eltnoyWallet.totalEltnoyBalancePaise : null)}
                </p>
                <p className="text-[10px] font-semibold text-slate-600">
                  {eltnoyWallet ? `${eltnoyWallet.totalTransactions} txns` : 'Loading…'}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                <p className="text-[10px] font-extrabold uppercase text-emerald-800 flex items-center gap-1">
                  <HeartHandshake className="h-3 w-3" /> NGO Donations
                </p>
                <p className="mt-1 text-lg font-black text-emerald-900">
                  {rupeeText(analytics ? analytics.totalVerifiedDonationsPaise : null)}
                </p>
                <p className="text-[10px] font-semibold text-emerald-700">Verified in wallets</p>
              </div>
            </div>
          </div>

          {/* Actionable Pending Alerts */}
          {analytics && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-3">
              <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#2A1B6B]">
                <AlertTriangle className="h-4 w-4 text-amber-600" /> Action Queue Alerts
              </h3>
              <div className="mt-3 space-y-2">
                {[
                  { label: 'Pending Account Approvals', count: analytics.pendingAccounts, tab: 'institutes' },
                  { label: 'Pending NGO Donations', count: analytics.pendingDonations, tab: 'institutes' },
                  { label: 'Pending Withdrawals', count: analytics.pendingWithdrawals, tab: 'institutes' },
                  { label: 'Pending Exams & Forms', count: analytics.pendingExamsAndForms, tab: 'approvals' },
                ].map((alert) => (
                  <button
                    key={alert.label}
                    type="button"
                    onClick={() => onNavigate(alert.tab)}
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-1.5 text-left text-xs font-bold transition ${
                      alert.count > 0
                        ? 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100'
                        : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    <span className="truncate">{alert.label}</span>
                    <span className={`ml-2 rounded-full px-2 py-0.5 text-[11px] font-black ${
                      alert.count > 0 ? 'bg-amber-600 text-white' : 'bg-slate-200 text-slate-700'
                    }`}>
                      {alert.count}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(320px,0.8fr)]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="admin-application-trend-title">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 id="admin-application-trend-title" className="flex items-center gap-2 text-lg font-extrabold text-[#2A1B6B]"><BarChart3 className="h-5 w-5 text-purple-700" />Application Trends</h3><p className="mt-1 text-sm text-slate-500">Monthly submitted applications from the database.</p></div><label className="text-xs font-bold text-slate-600">Range <select aria-label="Application chart range" value={range} onChange={(event) => setRange(Number(event.target.value) as 3 | 6)} className="ml-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"><option value={3}>Last 3 months</option><option value={6}>Last 6 months</option></select></label></div>
          {trend.length ? <div className="mt-6 flex h-52 items-end gap-3 border-b border-l border-slate-200 px-3 pb-0 pt-3 sm:gap-5">{trend.map((row) => { const value = numeric(row, 'applications') ?? 0; const height = Math.max(4, (value / maximum) * 100); return <div key={String(row.month ?? row.label)} className="flex h-full min-w-0 flex-1 flex-col justify-end"><span className="mb-1 text-center text-xs font-bold text-slate-600">{numberText(value)}</span><div className="mx-auto w-full max-w-14 rounded-t-lg bg-gradient-to-t from-purple-700 to-violet-400" style={{ height: `${height}%` }} title={`${String(row.label ?? '')}: ${value} applications`} /><span className="mt-2 truncate text-center text-xs font-semibold text-slate-600">{String(row.label ?? '')}</span></div>; })}</div> : <p className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-sm text-slate-600">No application activity was recorded in this period.</p>}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="admin-pending-title">
          <div className="flex items-center justify-between gap-3"><div><h3 id="admin-pending-title" className="text-lg font-extrabold text-[#2A1B6B]">Pending Approvals</h3><p className="mt-1 text-sm text-slate-500">Items awaiting an authorized review.</p></div><button type="button" onClick={() => onNavigate('approvals')} className="text-sm font-bold text-purple-800 hover:underline">Review <ArrowRight className="ml-1 inline h-4 w-4" /></button></div>
          {(data.pendingApprovals ?? []).length ? <div className="mt-3 divide-y divide-slate-100">{data.pendingApprovals!.slice(0, 5).map((item, index) => <article key={String(item.id ?? index)} className="flex items-start justify-between gap-3 py-3"><div className="min-w-0"><p className="truncate text-sm font-bold text-slate-800">{String(item.title ?? 'Pending review')}</p><p className="mt-1 truncate text-xs text-slate-500">{String(item.institute_name ?? 'Platform content')} · {String(item.kind ?? '').replaceAll('-', ' ')}</p></div><span className="shrink-0 rounded-full bg-amber-50 px-2 py-1 text-[11px] font-bold text-amber-800">{String(item.status ?? 'pending').replaceAll('_', ' ')}</span></article>)}</div> : <p className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-sm text-slate-600">There are no pending items in the supported approval queues.</p>}
        </section>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(300px,0.75fr)]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="admin-activity-title">
          <div className="flex items-center justify-between gap-3"><div><h3 id="admin-activity-title" className="text-lg font-extrabold text-[#2A1B6B]">Recent Activity</h3><p className="mt-1 text-sm text-slate-500">Recent saved submissions and publication events.</p></div><span className="text-xs font-semibold text-slate-500">Database records</span></div>
          {(data.recentActivity ?? []).length ? <ol className="mt-3 divide-y divide-slate-100">{data.recentActivity!.map((item, index) => <li key={String(item.id ?? index)} className="flex items-start gap-3 py-3"><span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-purple-50 text-purple-700"><Globe2 className="h-4 w-4" /></span><div className="min-w-0"><p className="text-sm font-bold text-slate-800">{String(item.label ?? 'Activity')}</p><p className="mt-0.5 truncate text-xs text-slate-500">{String(item.detail ?? '')}</p></div><time className="ml-auto shrink-0 text-xs text-slate-500">{item.occurred_at ? new Date(String(item.occurred_at)).toLocaleDateString() : ''}</time></li>)}</ol> : <p className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-5 text-sm text-slate-600">No recent submissions are available.</p>}
        </section>
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="admin-quick-actions-title"><h3 id="admin-quick-actions-title" className="text-lg font-extrabold text-[#2A1B6B]">Quick Actions</h3><p className="mt-1 text-sm text-slate-500">Open existing operational modules.</p><div className="mt-4 grid grid-cols-2 gap-2">{([['institutes','Review organisations',Building2],['exams','Review exam forms',ClipboardList],['results','Review results',CheckCircle2],['applications','Applications',Users]] as const).map(([tab,label,Icon]) => <button key={tab} type="button" onClick={() => onNavigate(tab)} className="flex min-h-24 flex-col items-start justify-between rounded-xl border border-purple-100 bg-purple-50/70 p-3 text-left text-sm font-bold text-[#2A1B6B] transition hover:bg-purple-100"><Icon className="h-5 w-5 text-purple-700" />{label}<ArrowRight className="h-4 w-4 self-end" /></button>)}</div></section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"><div className="flex items-center justify-between gap-3"><div><h3 className="text-lg font-extrabold text-[#2A1B6B]">Super Admin Modules</h3><p className="mt-1 text-sm text-slate-500">Modules available to this signed-in account.</p></div><span className="text-xs font-semibold text-slate-500">{MODULES.length} existing views</span></div><div className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">{MODULES.map(([tab,label,Icon]) => <button key={tab} type="button" onClick={() => onNavigate(tab)} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-left text-sm font-bold text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-purple-800"><Icon className="h-4 w-4" /></span><span className="min-w-0 flex-1">{label}</span><ArrowRight className="h-4 w-4 shrink-0 text-slate-400" /></button>)}</div></section>
      <p className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs leading-5 text-emerald-950"><RefreshCw className="mt-0.5 h-4 w-4 shrink-0" />Counts and activity above come from existing database records. The service does not infer public DNS/TLS availability from these records.</p>
    </div>
  );
};
