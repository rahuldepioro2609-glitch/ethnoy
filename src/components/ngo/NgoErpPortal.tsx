import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Award,
  CheckCircle2,
  ClipboardList,
  HandHeart,
  HeartHandshake,
  HeartPulse,
  IndianRupee,
  Landmark,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { apiRequest } from '../../api';

export type NgoErpTab = 'overview' | 'beneficiaries' | 'drives' | 'grants' | 'finance';

interface NgoErpPortalProps {
  instituteName?: string;
  initialTab?: NgoErpTab;
  onOpenNgoPortal?: () => void;
  onOpenFinanceReports?: () => void;
}

interface ErpSummary {
  totalBeneficiaries: number;
  activeBeneficiaries: number;
  totalDrives: number;
  completedDrives: number;
  totalBeneficiariesServed: number;
  totalUnitsDistributed: number;
  totalGrants: number;
  activeGrants: number;
  totalSanctionedPaise: number;
  totalReceivedPaise: number;
  totalUtilizedPaise: number;
  totalIncomePaise: number;
  totalExpensePaise: number;
  financeEntriesCount: number;
}

interface BeneficiaryRow {
  id: string;
  beneficiary_code: string;
  full_name: string;
  category: string;
  phone: string;
  gender: string;
  age: number | null;
  village_or_city: string;
  district: string;
  state: string;
  aadhaar_last4: string;
  family_size: number;
  support_status: 'active' | 'assisted' | 'completed' | 'archived';
  notes: string;
  created_at: string;
}

interface ReliefDriveRow {
  id: string;
  drive_code: string;
  title: string;
  drive_type: string;
  drive_date: string;
  location: string;
  lead_coordinator: string;
  volunteers_count: number;
  beneficiaries_served: number;
  units_distributed: number;
  unit_label: string;
  budget_paise: number;
  spent_paise: number;
  status: 'planned' | 'ongoing' | 'completed' | 'cancelled';
  notes: string;
}

interface GrantRow {
  id: string;
  grant_code: string;
  title: string;
  funder_name: string;
  funder_type: string;
  sanctioned_paise: number;
  received_paise: number;
  utilized_paise: number;
  start_date: string | null;
  end_date: string | null;
  uc_status: 'pending' | 'submitted' | 'audited' | 'approved';
  status: 'pipeline' | 'active' | 'completed' | 'closed';
  notes: string;
}

interface FinanceRow {
  id: string;
  date: string;
  type: 'income' | 'expense';
  category: string;
  title: string;
  amount: number;
  mode: 'UPI' | 'Bank Transfer' | 'Cash' | 'CSR Grant';
  referenceNo?: string;
}

const BENEFICIARY_CATEGORIES = [
  'Education',
  'Health & Medical',
  'Food & Ration',
  'Women Empowerment',
  'Child Welfare',
  'Senior Citizen',
  'Disaster Relief',
  'Livelihood',
] as const;

const DRIVE_TYPES = [
  'Health Camp',
  'Blood Donation Camp',
  'Food & Ration',
  'Sanitary Pad Drive',
  'Emergency Relief',
  'Organ Donor Drive',
  'Education Kit',
  'Tree Plantation',
  'Other',
] as const;

const FUNDER_TYPES = [
  'Corporate CSR',
  'Government Grant',
  'Foundation',
  'International',
  'Organisational',
] as const;

const INCOME_CATEGORIES = [
  'Public Donations',
  'CSR Corporate Grant',
  'Membership Fees',
  'Government / Organisational Grant',
  'Event Sponsorship',
];

const EXPENSE_CATEGORIES = [
  'Education & Scholarships',
  'Health & Blood Camps',
  'Food & Relief Distribution',
  'Staff & Operations',
  'Events & Awareness',
];

function formatInrFromPaise(paise: number): string {
  return `₹${Math.round((paise || 0) / 100).toLocaleString('en-IN')}`;
}

function formatInr(rupees: number): string {
  return `₹${Math.round(rupees || 0).toLocaleString('en-IN')}`;
}

export const NgoErpPortal: React.FC<NgoErpPortalProps> = ({
  instituteName,
  initialTab = 'overview',
  onOpenNgoPortal,
  onOpenFinanceReports,
}) => {
  const [activeTab, setActiveTab] = useState<NgoErpTab>(initialTab);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const [summary, setSummary] = useState<ErpSummary | null>(null);
  const [beneficiaries, setBeneficiaries] = useState<BeneficiaryRow[]>([]);
  const [drives, setDrives] = useState<ReliefDriveRow[]>([]);
  const [grants, setGrants] = useState<GrantRow[]>([]);
  const [financeEntries, setFinanceEntries] = useState<FinanceRow[]>([]);

  // Filters
  const [benSearch, setBenSearch] = useState('');
  const [benCategoryFilter, setBenCategoryFilter] = useState('');
  const [driveTypeFilter, setDriveTypeFilter] = useState('');

  // Beneficiary form
  const [benForm, setBenForm] = useState({
    fullName: '',
    category: 'Education' as (typeof BENEFICIARY_CATEGORIES)[number],
    phone: '',
    gender: '' as '' | 'Male' | 'Female' | 'Other',
    age: '',
    villageOrCity: '',
    district: '',
    state: '',
    aadhaarLast4: '',
    familySize: '1',
    notes: '',
  });

  // Relief Drive form
  const [driveForm, setDriveForm] = useState({
    title: '',
    driveType: 'Health Camp' as (typeof DRIVE_TYPES)[number],
    driveDate: new Date().toISOString().slice(0, 10),
    location: '',
    leadCoordinator: '',
    volunteersCount: '0',
    beneficiariesServed: '0',
    unitsDistributed: '0',
    unitLabel: 'kits',
    budgetInr: '0',
    spentInr: '0',
    status: 'planned' as 'planned' | 'ongoing' | 'completed' | 'cancelled',
    notes: '',
  });

  // Grant form
  const [grantForm, setGrantForm] = useState({
    title: '',
    funderName: '',
    funderType: 'Corporate CSR' as (typeof FUNDER_TYPES)[number],
    sanctionedInr: '',
    receivedInr: '',
    utilizedInr: '',
    startDate: '',
    endDate: '',
    ucStatus: 'pending' as 'pending' | 'submitted' | 'audited' | 'approved',
    status: 'active' as 'pipeline' | 'active' | 'completed' | 'closed',
    notes: '',
  });

  // Finance form
  const [finForm, setFinForm] = useState({
    date: new Date().toISOString().slice(0, 10),
    type: 'income' as 'income' | 'expense',
    category: INCOME_CATEGORIES[0],
    title: '',
    amountInr: '',
    mode: 'UPI' as 'UPI' | 'Bank Transfer' | 'Cash' | 'CSR Grant',
    referenceNo: '',
  });

  const [busyAction, setBusyAction] = useState(false);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const showNotice = (tone: 'ok' | 'err', text: string) => {
    setNotice({ tone, text });
    setTimeout(() => setNotice(null), 4000);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sumRes, benRes, drvRes, grtRes, finRes] = await Promise.all([
        apiRequest<{ summary: ErpSummary }>('/api/ngo/admin/erp/summary').catch(() => null),
        apiRequest<{ beneficiaries: BeneficiaryRow[] }>('/api/ngo/admin/erp/beneficiaries').catch(() => null),
        apiRequest<{ drives: ReliefDriveRow[] }>('/api/ngo/admin/erp/drives').catch(() => null),
        apiRequest<{ grants: GrantRow[] }>('/api/ngo/admin/erp/grants').catch(() => null),
        apiRequest<{ entries: FinanceRow[] }>('/api/ngo/admin/erp/finance').catch(() => null),
      ]);
      if (sumRes?.summary) setSummary(sumRes.summary);
      if (benRes?.beneficiaries) setBeneficiaries(benRes.beneficiaries);
      if (drvRes?.drives) setDrives(drvRes.drives);
      if (grtRes?.grants) setGrants(grtRes.grants);
      if (finRes?.entries) setFinanceEntries(finRes.entries);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredBeneficiaries = useMemo(() => {
    const q = benSearch.trim().toLowerCase();
    return beneficiaries.filter((b) => {
      if (benCategoryFilter && b.category !== benCategoryFilter) return false;
      if (!q) return true;
      return (
        b.full_name.toLowerCase().includes(q)
        || b.beneficiary_code.toLowerCase().includes(q)
        || b.village_or_city.toLowerCase().includes(q)
        || b.district.toLowerCase().includes(q)
      );
    });
  }, [beneficiaries, benSearch, benCategoryFilter]);

  const filteredDrives = useMemo(() => {
    if (!driveTypeFilter) return drives;
    return drives.filter((d) => d.drive_type === driveTypeFilter);
  }, [drives, driveTypeFilter]);

  const financeTotals = useMemo(() => {
    let income = 0;
    let expense = 0;
    for (const e of financeEntries) {
      if (e.type === 'income') income += e.amount;
      else expense += e.amount;
    }
    return { income, expense, net: income - expense };
  }, [financeEntries]);

  // ── Handlers ──
  const handleCreateBeneficiary = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!benForm.fullName.trim()) return;
    setBusyAction(true);
    try {
      await apiRequest('/api/ngo/admin/erp/beneficiaries', {
        method: 'POST',
        body: JSON.stringify({
          fullName: benForm.fullName.trim(),
          category: benForm.category,
          phone: benForm.phone.trim(),
          gender: benForm.gender,
          age: benForm.age ? Number(benForm.age) : null,
          villageOrCity: benForm.villageOrCity.trim(),
          district: benForm.district.trim(),
          state: benForm.state.trim(),
          aadhaarLast4: benForm.aadhaarLast4.trim(),
          familySize: Number(benForm.familySize) || 1,
          notes: benForm.notes.trim(),
        }),
      });
      setBenForm((prev) => ({ ...prev, fullName: '', phone: '', age: '', villageOrCity: '', district: '', aadhaarLast4: '', notes: '' }));
      showNotice('ok', 'Beneficiary registered in NGO ERP database.');
      await loadAll();
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Could not add beneficiary.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleBeneficiaryStatus = async (id: string, supportStatus: BeneficiaryRow['support_status']) => {
    try {
      await apiRequest(`/api/ngo/admin/erp/beneficiaries/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ supportStatus }),
      });
      await loadAll();
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleDeleteBeneficiary = async (id: string) => {
    try {
      await apiRequest(`/api/ngo/admin/erp/beneficiaries/${encodeURIComponent(id)}`, { method: 'DELETE' });
      showNotice('ok', 'Beneficiary removed.');
      await loadAll();
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleCreateDrive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!driveForm.title.trim()) return;
    setBusyAction(true);
    try {
      await apiRequest('/api/ngo/admin/erp/drives', {
        method: 'POST',
        body: JSON.stringify({
          title: driveForm.title.trim(),
          driveType: driveForm.driveType,
          driveDate: driveForm.driveDate,
          location: driveForm.location.trim(),
          leadCoordinator: driveForm.leadCoordinator.trim(),
          volunteersCount: Number(driveForm.volunteersCount) || 0,
          beneficiariesServed: Number(driveForm.beneficiariesServed) || 0,
          unitsDistributed: Number(driveForm.unitsDistributed) || 0,
          unitLabel: driveForm.unitLabel.trim() || 'kits',
          budgetInr: Number(driveForm.budgetInr) || 0,
          spentInr: Number(driveForm.spentInr) || 0,
          status: driveForm.status,
          notes: driveForm.notes.trim(),
        }),
      });
      setDriveForm((prev) => ({ ...prev, title: '', location: '', leadCoordinator: '', notes: '' }));
      showNotice('ok', 'Relief drive / camp saved.');
      await loadAll();
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Could not create relief drive.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDriveStatus = async (id: string, status: ReliefDriveRow['status']) => {
    try {
      await apiRequest(`/api/ngo/admin/erp/drives/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadAll();
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Could not update drive.');
    }
  };

  const handleDeleteDrive = async (id: string) => {
    try {
      await apiRequest(`/api/ngo/admin/erp/drives/${encodeURIComponent(id)}`, { method: 'DELETE' });
      showNotice('ok', 'Relief drive deleted.');
      await loadAll();
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleCreateGrant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!grantForm.title.trim() || !grantForm.funderName.trim()) return;
    setBusyAction(true);
    try {
      await apiRequest('/api/ngo/admin/erp/grants', {
        method: 'POST',
        body: JSON.stringify({
          title: grantForm.title.trim(),
          funderName: grantForm.funderName.trim(),
          funderType: grantForm.funderType,
          sanctionedInr: Number(grantForm.sanctionedInr) || 0,
          receivedInr: Number(grantForm.receivedInr) || 0,
          utilizedInr: Number(grantForm.utilizedInr) || 0,
          startDate: grantForm.startDate || null,
          endDate: grantForm.endDate || null,
          ucStatus: grantForm.ucStatus,
          status: grantForm.status,
          notes: grantForm.notes.trim(),
        }),
      });
      setGrantForm((prev) => ({ ...prev, title: '', funderName: '', sanctionedInr: '', receivedInr: '', utilizedInr: '', notes: '' }));
      showNotice('ok', 'CSR / Grant record saved.');
      await loadAll();
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Could not save grant.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleGrantUcStatus = async (id: string, ucStatus: GrantRow['uc_status']) => {
    try {
      await apiRequest(`/api/ngo/admin/erp/grants/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify({ ucStatus }),
      });
      await loadAll();
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Could not update UC status.');
    }
  };

  const handleDeleteGrant = async (id: string) => {
    try {
      await apiRequest(`/api/ngo/admin/erp/grants/${encodeURIComponent(id)}`, { method: 'DELETE' });
      showNotice('ok', 'Grant deleted.');
      await loadAll();
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const handleCreateFinance = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(finForm.amountInr);
    if (!finForm.title.trim() || !Number.isFinite(amt) || amt <= 0) {
      showNotice('err', 'Enter a valid description and positive ₹ amount.');
      return;
    }
    setBusyAction(true);
    try {
      await apiRequest('/api/ngo/admin/erp/finance', {
        method: 'POST',
        body: JSON.stringify({
          date: finForm.date,
          type: finForm.type,
          category: finForm.category,
          title: finForm.title.trim(),
          amountInr: amt,
          mode: finForm.mode,
          referenceNo: finForm.referenceNo.trim(),
        }),
      });
      setFinForm((prev) => ({ ...prev, title: '', amountInr: '', referenceNo: '' }));
      showNotice('ok', 'Finance entry recorded in PostgreSQL.');
      await loadAll();
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Could not save entry.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeleteFinance = async (id: string) => {
    try {
      await apiRequest(`/api/ngo/admin/erp/finance/${encodeURIComponent(id)}`, { method: 'DELETE' });
      showNotice('ok', 'Finance entry deleted.');
      await loadAll();
    } catch (err) {
      showNotice('err', err instanceof Error ? err.message : 'Delete failed.');
    }
  };

  const tabs: Array<{ id: NgoErpTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'overview', label: 'ERP Overview', icon: Sparkles },
    { id: 'beneficiaries', label: `Beneficiaries (${beneficiaries.length})`, icon: Users },
    { id: 'drives', label: `Relief Drives & Camps (${drives.length})`, icon: HeartPulse },
    { id: 'grants', label: `CSR & Grants (${grants.length})`, icon: Landmark },
    { id: 'finance', label: `NGO Finance Ledger (${financeEntries.length})`, icon: Wallet },
  ];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-3xl bg-gradient-to-r from-[#064E3B] via-[#087A35] to-[#0B2545] p-6 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-black uppercase tracking-wider text-emerald-100">
              <HeartHandshake className="h-3.5 w-3.5" /> Dedicated NGO ERP Suite · ET-002
            </span>
            <h2 className="mt-2 text-2xl font-black tracking-tight">
              {instituteName ? `${instituteName} — NGO ERP` : 'NGO Field & Grants ERP'}
            </h2>
            <p className="mt-1 text-xs text-emerald-100 sm:text-sm">
              Manage verified Beneficiaries, Field Relief Drives &amp; Health Camps, CSR &amp; Grant Utilization (UC), and your live PostgreSQL NGO Finance Ledger.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void loadAll()}
              disabled={loading}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white/15 px-3.5 py-2 text-xs font-extrabold text-white hover:bg-white/25 disabled:opacity-60"
            >
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
              Refresh
            </button>
            {onOpenNgoPortal && (
              <button
                type="button"
                onClick={onOpenNgoPortal}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-black text-[#064E3B] hover:bg-emerald-50"
              >
                Open NGO Portal →
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Tab Bar */}
      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 text-xs font-extrabold transition ${
                active
                  ? 'bg-[#087A35] text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {notice && (
        <div
          role="status"
          className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-bold ${
            notice.tone === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice.text}</span>
        </div>
      )}

      {/* 1. OVERVIEW TAB */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <button
              type="button"
              onClick={() => setActiveTab('beneficiaries')}
              className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-emerald-300"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-500">Beneficiaries</span>
                <Users className="h-5 w-5 text-emerald-600" />
              </div>
              <p className="mt-2 text-2xl font-black text-slate-900">{summary?.totalBeneficiaries ?? beneficiaries.length}</p>
              <p className="mt-1 text-xs text-emerald-700 font-semibold">
                {summary?.activeBeneficiaries ?? 0} active / assisted
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('drives')}
              className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-sky-300"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-500">Relief Drives &amp; Camps</span>
                <HeartPulse className="h-5 w-5 text-rose-600" />
              </div>
              <p className="mt-2 text-2xl font-black text-slate-900">{summary?.totalDrives ?? drives.length}</p>
              <p className="mt-1 text-xs text-slate-600 font-semibold">
                {summary?.totalBeneficiariesServed ?? 0} served · {summary?.completedDrives ?? 0} completed
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('grants')}
              className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-indigo-300"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-500">CSR &amp; Grants</span>
                <Landmark className="h-5 w-5 text-indigo-600" />
              </div>
              <p className="mt-2 text-2xl font-black text-slate-900">
                {formatInrFromPaise(summary?.totalSanctionedPaise ?? 0)}
              </p>
              <p className="mt-1 text-xs text-indigo-700 font-semibold">
                Utilized {formatInrFromPaise(summary?.totalUtilizedPaise ?? 0)} across {summary?.totalGrants ?? grants.length} grants
              </p>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('finance')}
              className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:border-amber-300"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase text-slate-500">ERP Finance Net</span>
                <IndianRupee className="h-5 w-5 text-amber-600" />
              </div>
              <p className="mt-2 text-2xl font-black text-slate-900">
                {formatInrFromPaise((summary?.totalIncomePaise ?? 0) - (summary?.totalExpensePaise ?? 0))}
              </p>
              <p className="mt-1 text-xs text-slate-600 font-semibold">
                In {formatInrFromPaise(summary?.totalIncomePaise ?? 0)} · Out {formatInrFromPaise(summary?.totalExpensePaise ?? 0)}
              </p>
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-black text-[#0B2545]">
                <ClipboardList className="h-4 w-4 text-emerald-700" /> Field Operations Shortcuts
              </h3>
              <p className="text-xs text-slate-600">
                Track every welfare program end-to-end in PostgreSQL — from beneficiary onboarding to camp distribution and CSR utilization certificates.
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setActiveTab('beneficiaries')} className="cursor-pointer rounded-xl bg-emerald-50 px-3 py-2 text-xs font-extrabold text-emerald-800 hover:bg-emerald-100">
                  + Register Beneficiary
                </button>
                <button type="button" onClick={() => setActiveTab('drives')} className="cursor-pointer rounded-xl bg-rose-50 px-3 py-2 text-xs font-extrabold text-rose-800 hover:bg-rose-100">
                  + Log Relief Drive / Camp
                </button>
                <button type="button" onClick={() => setActiveTab('grants')} className="cursor-pointer rounded-xl bg-indigo-50 px-3 py-2 text-xs font-extrabold text-indigo-800 hover:bg-indigo-100">
                  + Add CSR / Grant
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-black text-[#0B2545]">
                <Activity className="h-4 w-4 text-indigo-600" /> Finance &amp; Audit Sync
              </h3>
              <p className="text-xs text-slate-600">
                Entries logged in the NGO Finance Ledger automatically sync with your P&amp;L Analytics &amp; AI Mentor Report Studio.
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setActiveTab('finance')} className="cursor-pointer rounded-xl bg-amber-50 px-3 py-2 text-xs font-extrabold text-amber-800 hover:bg-amber-100">
                  Open Finance Ledger
                </button>
                {onOpenFinanceReports && (
                  <button type="button" onClick={onOpenFinanceReports} className="cursor-pointer rounded-xl bg-slate-900 px-3 py-2 text-xs font-extrabold text-white hover:bg-indigo-700">
                    P&amp;L Graphs &amp; AI Mentor →
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 2. BENEFICIARIES TAB */}
      {activeTab === 'beneficiaries' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <form onSubmit={handleCreateBeneficiary} className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 h-fit">
            <h3 className="flex items-center gap-2 text-sm font-black text-[#0B2545]">
              <Plus className="h-4 w-4 text-emerald-700" /> Register Beneficiary
            </h3>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={benForm.fullName}
                onChange={(e) => setBenForm((p) => ({ ...p, fullName: e.target.value }))}
                placeholder="e.g. Sunita Devi"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-emerald-600 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Category</label>
                <select
                  value={benForm.category}
                  onChange={(e) => setBenForm((p) => ({ ...p, category: e.target.value as (typeof BENEFICIARY_CATEGORIES)[number] }))}
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs focus:border-emerald-600 focus:outline-none"
                >
                  {BENEFICIARY_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Phone</label>
                <input
                  type="text"
                  value={benForm.phone}
                  onChange={(e) => setBenForm((p) => ({ ...p, phone: e.target.value }))}
                  placeholder="10-digit mobile"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Gender</label>
                <select
                  value={benForm.gender}
                  onChange={(e) => setBenForm((p) => ({ ...p, gender: e.target.value as '' | 'Male' | 'Female' | 'Other' }))}
                  className="w-full rounded-xl border border-slate-200 px-2 py-2 text-xs"
                >
                  <option value="">Select</option>
                  <option value="Female">Female</option>
                  <option value="Male">Male</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Age</label>
                <input
                  type="number"
                  min="0"
                  max="120"
                  value={benForm.age}
                  onChange={(e) => setBenForm((p) => ({ ...p, age: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Family Size</label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  value={benForm.familySize}
                  onChange={(e) => setBenForm((p) => ({ ...p, familySize: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Village / City</label>
                <input
                  type="text"
                  value={benForm.villageOrCity}
                  onChange={(e) => setBenForm((p) => ({ ...p, villageOrCity: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">District</label>
                <input
                  type="text"
                  value={benForm.district}
                  onChange={(e) => setBenForm((p) => ({ ...p, district: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">State</label>
                <input
                  type="text"
                  value={benForm.state}
                  onChange={(e) => setBenForm((p) => ({ ...p, state: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Aadhaar Last 4</label>
                <input
                  type="text"
                  maxLength={4}
                  value={benForm.aadhaarLast4}
                  onChange={(e) => setBenForm((p) => ({ ...p, aadhaarLast4: e.target.value.replace(/\D/g, '').slice(0, 4) }))}
                  placeholder="Optional"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Support Notes</label>
              <input
                type="text"
                value={benForm.notes}
                onChange={(e) => setBenForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="e.g. Monthly ration + school kit"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={busyAction}
              className="w-full cursor-pointer rounded-xl bg-[#087A35] py-2.5 text-xs font-black text-white hover:bg-[#065F2A] disabled:opacity-60"
            >
              {busyAction ? 'Saving…' : 'Save Beneficiary'}
            </button>
          </form>

          <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-black text-[#0B2545]">Beneficiary Registry ({filteredBeneficiaries.length})</h3>
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={benSearch}
                    onChange={(e) => setBenSearch(e.target.value)}
                    placeholder="Search name, code, city..."
                    className="rounded-xl border border-slate-200 pl-8 pr-3 py-1.5 text-xs focus:border-emerald-600 focus:outline-none"
                  />
                </div>
                <select
                  value={benCategoryFilter}
                  onChange={(e) => setBenCategoryFilter(e.target.value)}
                  className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs"
                >
                  <option value="">All Categories</option>
                  {BENEFICIARY_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
            </div>

            {filteredBeneficiaries.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                No beneficiaries registered yet. Use the form on the left to add your first beneficiary.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[540px] overflow-y-auto">
                {filteredBeneficiaries.map((b) => (
                  <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md">
                          {b.beneficiary_code}
                        </span>
                        <span className="font-black text-slate-900">{b.full_name}</span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">{b.category}</span>
                      </div>
                      <p className="mt-1 text-[11px] text-slate-500">
                        {[b.village_or_city, b.district, b.state].filter(Boolean).join(', ') || 'Location not set'}
                        {b.phone ? ` · ${b.phone}` : ''}
                        {b.family_size > 1 ? ` · Family: ${b.family_size}` : ''}
                        {b.notes ? ` · ${b.notes}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <select
                        value={b.support_status}
                        onChange={(e) => void handleBeneficiaryStatus(b.id, e.target.value as BeneficiaryRow['support_status'])}
                        className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-bold capitalize"
                      >
                        <option value="active">Active</option>
                        <option value="assisted">Assisted</option>
                        <option value="completed">Completed</option>
                        <option value="archived">Archived</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => void handleDeleteBeneficiary(b.id)}
                        className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Delete beneficiary"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 3. RELIEF DRIVES & CAMPS TAB */}
      {activeTab === 'drives' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <form onSubmit={handleCreateDrive} className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 h-fit">
            <h3 className="flex items-center gap-2 text-sm font-black text-[#0B2545]">
              <HandHeart className="h-4 w-4 text-rose-600" /> Log Relief Drive / Camp
            </h3>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Drive / Camp Title *</label>
              <input
                type="text"
                required
                value={driveForm.title}
                onChange={(e) => setDriveForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. Rural Mega Eye & Health Camp"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Drive Type</label>
                <select
                  value={driveForm.driveType}
                  onChange={(e) => setDriveForm((p) => ({ ...p, driveType: e.target.value as (typeof DRIVE_TYPES)[number] }))}
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                >
                  {DRIVE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Date</label>
                <input
                  type="date"
                  value={driveForm.driveDate}
                  onChange={(e) => setDriveForm((p) => ({ ...p, driveDate: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Location</label>
                <input
                  type="text"
                  value={driveForm.location}
                  onChange={(e) => setDriveForm((p) => ({ ...p, location: e.target.value }))}
                  placeholder="Block / City"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Lead Coordinator</label>
                <input
                  type="text"
                  value={driveForm.leadCoordinator}
                  onChange={(e) => setDriveForm((p) => ({ ...p, leadCoordinator: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Volunteers</label>
                <input
                  type="number"
                  min="0"
                  value={driveForm.volunteersCount}
                  onChange={(e) => setDriveForm((p) => ({ ...p, volunteersCount: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Served</label>
                <input
                  type="number"
                  min="0"
                  value={driveForm.beneficiariesServed}
                  onChange={(e) => setDriveForm((p) => ({ ...p, beneficiariesServed: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Units</label>
                <input
                  type="number"
                  min="0"
                  value={driveForm.unitsDistributed}
                  onChange={(e) => setDriveForm((p) => ({ ...p, unitsDistributed: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Unit Label</label>
                <input
                  type="text"
                  value={driveForm.unitLabel}
                  onChange={(e) => setDriveForm((p) => ({ ...p, unitLabel: e.target.value }))}
                  placeholder="kits / pads"
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Budget (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={driveForm.budgetInr}
                  onChange={(e) => setDriveForm((p) => ({ ...p, budgetInr: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Spent (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={driveForm.spentInr}
                  onChange={(e) => setDriveForm((p) => ({ ...p, spentInr: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Status</label>
              <select
                value={driveForm.status}
                onChange={(e) => setDriveForm((p) => ({ ...p, status: e.target.value as 'planned' | 'ongoing' | 'completed' | 'cancelled' }))}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              >
                <option value="planned">Planned</option>
                <option value="ongoing">Ongoing</option>
                <option value="completed">Completed</option>
                <option value="cancelled">Cancelled</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={busyAction}
              className="w-full cursor-pointer rounded-xl bg-rose-600 py-2.5 text-xs font-black text-white hover:bg-rose-700 disabled:opacity-60"
            >
              {busyAction ? 'Saving…' : 'Save Relief Drive'}
            </button>
          </form>

          <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-black text-[#0B2545]">Field Relief Drives &amp; Camps ({filteredDrives.length})</h3>
              <select
                value={driveTypeFilter}
                onChange={(e) => setDriveTypeFilter(e.target.value)}
                className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs"
              >
                <option value="">All Drive Types</option>
                {DRIVE_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </div>

            {filteredDrives.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                No relief drives logged yet. Add Health Camps, Blood Drives, Food/Ration, Sanitary Pad, or Emergency Relief drives.
              </p>
            ) : (
              <div className="space-y-3 max-h-[540px] overflow-y-auto">
                {filteredDrives.map((d) => (
                  <div key={d.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-[11px] font-bold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-md">{d.drive_code}</span>
                          <span className="font-black text-slate-900">{d.title}</span>
                          <span className="rounded-full bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">{d.drive_type}</span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-600">
                          {String(d.drive_date).slice(0, 10)} · {d.location || 'Location TBD'}
                          {d.lead_coordinator ? ` · Lead: ${d.lead_coordinator}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          value={d.status}
                          onChange={(e) => void handleDriveStatus(d.id, e.target.value as ReliefDriveRow['status'])}
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold capitalize"
                        >
                          <option value="planned">Planned</option>
                          <option value="ongoing">Ongoing</option>
                          <option value="completed">Completed</option>
                          <option value="cancelled">Cancelled</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleDeleteDrive(d.id)}
                          className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 text-[11px]">
                      <div className="rounded-lg bg-white p-2 border border-slate-100">
                        <span className="text-slate-500">Served</span>
                        <p className="font-black text-slate-900">{d.beneficiaries_served}</p>
                      </div>
                      <div className="rounded-lg bg-white p-2 border border-slate-100">
                        <span className="text-slate-500">Distributed</span>
                        <p className="font-black text-slate-900">{d.units_distributed} {d.unit_label}</p>
                      </div>
                      <div className="rounded-lg bg-white p-2 border border-slate-100">
                        <span className="text-slate-500">Volunteers</span>
                        <p className="font-black text-slate-900">{d.volunteers_count}</p>
                      </div>
                      <div className="rounded-lg bg-white p-2 border border-slate-100">
                        <span className="text-slate-500">Spent / Budget</span>
                        <p className="font-black text-slate-900">{formatInrFromPaise(d.spent_paise)} / {formatInrFromPaise(d.budget_paise)}</p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. CSR & GRANTS TAB */}
      {activeTab === 'grants' && (
        <div className="grid gap-5 lg:grid-cols-12">
          <form onSubmit={handleCreateGrant} className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 h-fit">
            <h3 className="flex items-center gap-2 text-sm font-black text-[#0B2545]">
              <Award className="h-4 w-4 text-indigo-600" /> Add CSR / Grant Project
            </h3>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Project / Grant Title *</label>
              <input
                type="text"
                required
                value={grantForm.title}
                onChange={(e) => setGrantForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g. Rural Digital Literacy CSR 2026"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Funder / Corporate Partner *</label>
              <input
                type="text"
                required
                value={grantForm.funderName}
                onChange={(e) => setGrantForm((p) => ({ ...p, funderName: e.target.value }))}
                placeholder="e.g. Tata CSR / Ministry of Social Justice"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Funder Type</label>
                <select
                  value={grantForm.funderType}
                  onChange={(e) => setGrantForm((p) => ({ ...p, funderType: e.target.value as (typeof FUNDER_TYPES)[number] }))}
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                >
                  {FUNDER_TYPES.map((f) => <option key={f} value={f}>{f}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">UC Compliance</label>
                <select
                  value={grantForm.ucStatus}
                  onChange={(e) => setGrantForm((p) => ({ ...p, ucStatus: e.target.value as GrantRow['uc_status'] }))}
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                >
                  <option value="pending">UC Pending</option>
                  <option value="submitted">UC Submitted</option>
                  <option value="audited">CA Audited</option>
                  <option value="approved">Approved</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Sanctioned (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={grantForm.sanctionedInr}
                  onChange={(e) => setGrantForm((p) => ({ ...p, sanctionedInr: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Received (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={grantForm.receivedInr}
                  onChange={(e) => setGrantForm((p) => ({ ...p, receivedInr: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Utilized (₹)</label>
                <input
                  type="number"
                  min="0"
                  value={grantForm.utilizedInr}
                  onChange={(e) => setGrantForm((p) => ({ ...p, utilizedInr: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Start Date</label>
                <input
                  type="date"
                  value={grantForm.startDate}
                  onChange={(e) => setGrantForm((p) => ({ ...p, startDate: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">End Date</label>
                <input
                  type="date"
                  value={grantForm.endDate}
                  onChange={(e) => setGrantForm((p) => ({ ...p, endDate: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busyAction}
              className="w-full cursor-pointer rounded-xl bg-indigo-600 py-2.5 text-xs font-black text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {busyAction ? 'Saving…' : 'Save CSR / Grant'}
            </button>
          </form>

          <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-4">
            <h3 className="text-sm font-black text-[#0B2545]">CSR &amp; Grant Utilization Tracker ({grants.length})</h3>
            {grants.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                No CSR or institutional grants tracked yet. Add a grant on the left to monitor utilization &amp; UC status.
              </p>
            ) : (
              <div className="space-y-3 max-h-[540px] overflow-y-auto">
                {grants.map((g) => {
                  const base = g.received_paise > 0 ? g.received_paise : g.sanctioned_paise;
                  const utilPct = base > 0 ? Math.min(100, Math.round((g.utilized_paise / base) * 100)) : 0;
                  return (
                    <div key={g.id} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-xs space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-[11px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">{g.grant_code}</span>
                            <span className="font-black text-slate-900">{g.title}</span>
                            <span className="rounded-full bg-white border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-700">{g.funder_type}</span>
                          </div>
                          <p className="mt-1 text-[11px] text-slate-600">Funder: <strong>{g.funder_name}</strong></p>
                        </div>
                        <div className="flex items-center gap-2">
                          <select
                            value={g.uc_status}
                            onChange={(e) => void handleGrantUcStatus(g.id, e.target.value as GrantRow['uc_status'])}
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-bold"
                          >
                            <option value="pending">UC Pending</option>
                            <option value="submitted">UC Submitted</option>
                            <option value="audited">CA Audited</option>
                            <option value="approved">UC Approved</option>
                          </select>
                          <button
                            type="button"
                            onClick={() => void handleDeleteGrant(g.id)}
                            className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-[11px]">
                        <div className="rounded-lg bg-white p-2 border border-slate-100">
                          <span className="text-slate-500">Sanctioned</span>
                          <p className="font-black text-slate-900">{formatInrFromPaise(g.sanctioned_paise)}</p>
                        </div>
                        <div className="rounded-lg bg-white p-2 border border-slate-100">
                          <span className="text-slate-500">Received</span>
                          <p className="font-black text-emerald-700">{formatInrFromPaise(g.received_paise)}</p>
                        </div>
                        <div className="rounded-lg bg-white p-2 border border-slate-100">
                          <span className="text-slate-500">Utilized ({utilPct}%)</span>
                          <p className="font-black text-indigo-700">{formatInrFromPaise(g.utilized_paise)}</p>
                        </div>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
                        <div className="h-full rounded-full bg-indigo-600" style={{ width: `${utilPct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 5. FINANCE LEDGER TAB */}
      {activeTab === 'finance' && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
              <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-800"><TrendingUp className="h-4 w-4" /> Total Income</p>
              <p className="mt-1 text-xl font-black text-emerald-900">{formatInr(financeTotals.income)}</p>
            </div>
            <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4">
              <p className="flex items-center gap-1.5 text-xs font-bold text-rose-800"><TrendingDown className="h-4 w-4" /> Total Expenditure</p>
              <p className="mt-1 text-xl font-black text-rose-900">{formatInr(financeTotals.expense)}</p>
            </div>
            <div className="rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4">
              <p className="flex items-center gap-1.5 text-xs font-bold text-indigo-800"><IndianRupee className="h-4 w-4" /> Net Surplus</p>
              <p className="mt-1 text-xl font-black text-indigo-900">{formatInr(financeTotals.net)}</p>
            </div>
          </div>

          <div className="grid gap-5 lg:grid-cols-12">
            <form onSubmit={handleCreateFinance} className="lg:col-span-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3 h-fit">
              <h3 className="text-sm font-black text-[#0B2545]">Record Income / Expenditure</h3>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFinForm((p) => ({ ...p, type: 'income', category: INCOME_CATEGORIES[0] }))}
                  className={`cursor-pointer rounded-xl py-2 text-xs font-bold border ${finForm.type === 'income' ? 'border-emerald-600 bg-emerald-50 text-emerald-700' : 'border-slate-200 text-slate-600'}`}
                >
                  + Income
                </button>
                <button
                  type="button"
                  onClick={() => setFinForm((p) => ({ ...p, type: 'expense', category: EXPENSE_CATEGORIES[0] }))}
                  className={`cursor-pointer rounded-xl py-2 text-xs font-bold border ${finForm.type === 'expense' ? 'border-rose-600 bg-rose-50 text-rose-700' : 'border-slate-200 text-slate-600'}`}
                >
                  − Expense
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    required
                    value={finForm.date}
                    onChange={(e) => setFinForm((p) => ({ ...p, date: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Amount (₹)</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={finForm.amountInr}
                    onChange={(e) => setFinForm((p) => ({ ...p, amountInr: e.target.value }))}
                    className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Category</label>
                <select
                  value={finForm.category}
                  onChange={(e) => setFinForm((p) => ({ ...p, category: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                >
                  {(finForm.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Mode</label>
                  <select
                    value={finForm.mode}
                    onChange={(e) => setFinForm((p) => ({ ...p, mode: e.target.value as FinanceRow['mode'] }))}
                    className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                  >
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="CSR Grant">CSR Grant</option>
                    <option value="Cash">Cash</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Ref / Voucher</label>
                  <input
                    type="text"
                    value={finForm.referenceNo}
                    onChange={(e) => setFinForm((p) => ({ ...p, referenceNo: e.target.value }))}
                    placeholder="Optional"
                    className="w-full rounded-xl border border-slate-200 px-2.5 py-2 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Description *</label>
                <input
                  type="text"
                  required
                  value={finForm.title}
                  onChange={(e) => setFinForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="e.g. Ration Kits / CSR Tranche 1"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={busyAction}
                className="w-full cursor-pointer rounded-xl bg-slate-900 py-2.5 text-xs font-black text-white hover:bg-[#087A35] disabled:opacity-60"
              >
                {busyAction ? 'Saving…' : 'Save to PostgreSQL Ledger'}
              </button>
            </form>

            <div className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-sm font-black text-[#0B2545] mb-3">NGO Ledger Entries ({financeEntries.length})</h3>
              {financeEntries.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                  No PostgreSQL finance entries yet. Record your first donation or expense on the left.
                </p>
              ) : (
                <div className="divide-y divide-slate-100 max-h-[480px] overflow-y-auto">
                  {financeEntries.map((item) => (
                    <div key={item.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate">{item.title}</p>
                        <p className="text-[11px] text-slate-500">
                          {item.date} · {item.category} · {item.mode}
                          {item.referenceNo ? ` · Ref: ${item.referenceNo}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className={`font-black ${item.type === 'income' ? 'text-emerald-600' : 'text-rose-600'}`}>
                          {item.type === 'income' ? '+' : '−'}{formatInr(item.amount)}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleDeleteFinance(item.id)}
                          className="cursor-pointer text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default NgoErpPortal;
