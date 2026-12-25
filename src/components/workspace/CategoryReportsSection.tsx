import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  ClipboardCheck,
  Download,
  Factory,
  FileSpreadsheet,
  GraduationCap,
  Heart,
  HeartHandshake,
  HeartPulse,
  Landmark,
  ShieldCheck,
  Sparkles,
  Users,
  Video,
  Wallet,
} from 'lucide-react';
import { apiRequest } from '../../api';
import { ORG_TYPE_BY_CODE, type OrgTypeCode } from '../../utils/websiteBuilder';
import { formatInrFromPaise } from '../../utils/subscription';
import {
  buildInstituteDashboardStats,
  type DashboardRow,
  type SectionState,
} from '../../utils/instituteDashboard';

interface CategoryReportsSectionProps {
  orgTypeCode: OrgTypeCode;
  instituteName: string;
  instituteCode: string;
  forms: DashboardRow[];
  checkins: DashboardRow[];
  summary: unknown;
  workspaceState: SectionState;
  checkinsState: SectionState;
  availableBalance: string;
  onNavigateSection: (sectionId: string) => void;
}

interface NgoOverviewData {
  pendingApplications: number;
  totalApplications: number;
  activeStudents: number;
  activeVolunteers: number;
  openEnquiries: number;
  totalDonationsPaise?: number;
  verifiedDonationsCount?: number;
}

interface NgoDonationRow {
  id: string;
  donation_code?: string;
  donationCode?: string;
  donor_name?: string;
  donorName?: string;
  purpose?: string;
  amount_paise?: number;
  amountPaise?: number;
  utr_number?: string;
  utrNumber?: string;
  status?: string;
  created_at?: string;
  createdAt?: string;
}

interface NgoCampaignRow {
  id: string;
  campaignCode: string;
  title: string;
  pillar: string;
  goalInr: number;
  raisedInr: number;
  percent: number;
  supportersCount: number;
  status: string;
}

interface NgoLiveMeetRow {
  id: string;
  roomCode: string;
  title: string;
  status: string;
  attendeeCount?: number;
}

function downloadCsvFile(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (/[",\n]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
    return str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export const CategoryReportsSection: React.FC<CategoryReportsSectionProps> = ({
  orgTypeCode,
  instituteName,
  instituteCode,
  forms,
  checkins,
  summary,
  workspaceState,
  checkinsState,
  availableBalance,
  onNavigateSection,
}) => {
  const orgMeta = ORG_TYPE_BY_CODE[orgTypeCode] ?? ORG_TYPE_BY_CODE['ET-001'];
  const stats = useMemo(
    () => buildInstituteDashboardStats({ summary, forms, checkins, workspaceState, checkinsState }),
    [summary, forms, checkins, workspaceState, checkinsState],
  );

  // Live NGO analytics when ET-002
  const [ngoLoading, setNgoLoading] = useState(orgTypeCode === 'ET-002');
  const [ngoOverview, setNgoOverview] = useState<NgoOverviewData | null>(null);
  const [ngoDonations, setNgoDonations] = useState<NgoDonationRow[]>([]);
  const [ngoTotalVerifiedPaise, setNgoTotalVerifiedPaise] = useState(0);
  const [ngoCampaigns, setNgoCampaigns] = useState<NgoCampaignRow[]>([]);
  const [ngoLiveMeets, setNgoLiveMeets] = useState<NgoLiveMeetRow[]>([]);

  useEffect(() => {
    if (orgTypeCode !== 'ET-002') return;
    let active = true;
    setNgoLoading(true);
    void Promise.all([
      apiRequest<{ overview: NgoOverviewData }>('/api/ngo/admin/overview').catch(() => null),
      apiRequest<{ donations: NgoDonationRow[]; totalVerifiedPaise: number }>('/api/ngo/admin/donations').catch(() => null),
      apiRequest<{ campaigns: NgoCampaignRow[] }>('/api/ngo/admin/campaigns').catch(() => null),
      apiRequest<{ meetings: NgoLiveMeetRow[] }>('/api/ngo/admin/live-meets').catch(() => null),
    ]).then(([ov, don, camp, meets]) => {
      if (!active) return;
      if (ov?.overview) setNgoOverview(ov.overview);
      if (don) {
        setNgoDonations(don.donations ?? []);
        setNgoTotalVerifiedPaise(don.totalVerifiedPaise ?? 0);
      }
      if (camp?.campaigns) setNgoCampaigns(camp.campaigns);
      if (meets?.meetings) setNgoLiveMeets(meets.meetings);
      setNgoLoading(false);
    });
    return () => { active = false; };
  }, [orgTypeCode]);

  const handleExportNgoDonationsCsv = () => {
    downloadCsvFile(
      `${instituteCode.toLowerCase()}-80g-donations-report.csv`,
      ['Receipt Code', 'Donor Name', 'Purpose', 'Amount (INR)', 'UPI UTR', 'Status', 'Date'],
      ngoDonations.map((d) => [
        d.donationCode || d.donation_code || '',
        d.donorName || d.donor_name || '',
        d.purpose || 'General Donation',
        Math.round(Number(d.amountPaise ?? d.amount_paise ?? 0) / 100),
        d.utrNumber || d.utr_number || '',
        d.status || '',
        (d.createdAt || d.created_at || '').slice(0, 10),
      ]),
    );
  };

  const handleExportNgoCampaignsCsv = () => {
    downloadCsvFile(
      `${instituteCode.toLowerCase()}-crowdfunding-report.csv`,
      ['Campaign Code', 'Title', 'Pillar', 'Goal (INR)', 'Raised (INR)', 'Progress %', 'Supporters', 'Status'],
      ngoCampaigns.map((c) => [
        c.campaignCode,
        c.title,
        c.pillar,
        c.goalInr,
        c.raisedInr,
        `${c.percent}%`,
        c.supportersCount,
        c.status,
      ]),
    );
  };

  const handleExportFormsCsv = () => {
    downloadCsvFile(
      `${instituteCode.toLowerCase()}-forms-report.csv`,
      ['Title', 'Type', 'Status', 'Created At'],
      forms.map((f) => [
        String(f.title || ''),
        String(f.form_type || 'exam'),
        String(f.status || 'pending'),
        String(f.created_at || '').slice(0, 10),
      ]),
    );
  };

  if (orgTypeCode === 'ET-002') {
    const totalRecordedPaise = ngoDonations.reduce((sum, d) => sum + Number(d.amountPaise ?? d.amount_paise ?? 0), 0);
    const totalCampaignGoal = ngoCampaigns.reduce((sum, c) => sum + c.goalInr, 0);
    const totalCampaignRaised = ngoCampaigns.reduce((sum, c) => sum + c.raisedInr, 0);

    return (
      <section className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-emerald-200 bg-gradient-to-r from-emerald-50 via-white to-teal-50 p-5 shadow-xs">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-0.5 text-[11px] font-black text-emerald-800">
              <HeartHandshake className="h-3.5 w-3.5" /> NGO Impact &amp; 80G Financial Reports · ET-002
            </span>
            <h2 className="mt-1.5 text-lg font-black text-[#0B2545]">{instituteName} — Live Transparency &amp; Impact Analytics</h2>
            <p className="mt-0.5 text-xs text-slate-600">Export audit-ready 80G donation ledgers, crowdfunding progress, volunteer reach, and Live Meet attendance.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleExportNgoDonationsCsv}
              disabled={ngoDonations.length === 0}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#087A35] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#065F2A] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" /> Export 80G Donations CSV
            </button>
            <button
              type="button"
              onClick={handleExportNgoCampaignsCsv}
              disabled={ngoCampaigns.length === 0}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-purple-300 bg-white px-4 py-2 text-xs font-extrabold text-purple-800 hover:bg-purple-50 disabled:opacity-50"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> Export Campaigns CSV
            </button>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: 'Verified 80G Donations', value: formatInrFromPaise(ngoTotalVerifiedPaise), note: `${ngoDonations.length} total recorded (${formatInrFromPaise(totalRecordedPaise)})`, icon: Heart, tone: 'bg-emerald-100 text-emerald-700' },
            { label: 'Crowdfunding Raised', value: `₹${totalCampaignRaised.toLocaleString('en-IN')}`, note: totalCampaignGoal > 0 ? `of ₹${totalCampaignGoal.toLocaleString('en-IN')} across ${ngoCampaigns.length} campaigns` : 'No active campaigns yet', icon: Sparkles, tone: 'bg-purple-100 text-purple-700' },
            { label: 'Beneficiaries & Volunteers', value: ngoOverview ? String((ngoOverview.activeVolunteers || 0) + (ngoOverview.activeStudents || 0)) : '—', note: ngoOverview ? `${ngoOverview.activeVolunteers} volunteers · ${ngoOverview.activeStudents} students` : (ngoLoading ? 'Loading…' : '—'), icon: Users, tone: 'bg-sky-100 text-sky-700' },
            { label: 'Live Meet & Applications', value: `${ngoLiveMeets.length} Meets`, note: ngoOverview ? `${ngoOverview.totalApplications} applications (${ngoOverview.pendingApplications} pending)` : '—', icon: Video, tone: 'bg-amber-100 text-amber-800' },
          ].map((card) => {
            const Icon = card.icon;
            return (
              <article key={card.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{card.label}</p>
                    <p className="mt-2 truncate text-2xl font-black text-[#0B2545]">{card.value}</p>
                    <p className="mt-1 truncate text-[11px] text-slate-500">{card.note}</p>
                  </div>
                  <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${card.tone}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                </div>
              </article>
            );
          })}
        </div>

        {/* Recent 80G Donation Ledger Table */}
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
            <div>
              <h3 className="text-sm font-extrabold text-[#0B2545]">80G Donation Audit Ledger ({ngoDonations.length})</h3>
              <p className="text-xs text-slate-500">Latest donor receipts and UTR verification status.</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('institute-ngo-portal')}
              className="text-xs font-extrabold text-emerald-700 hover:underline"
            >
              Open NGO Portal →
            </button>
          </div>
          {ngoDonations.length === 0 ? (
            <p className="p-6 text-xs text-slate-500">No donations recorded yet. Donations submitted on your NGO website will appear here automatically.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[600px] text-left text-xs">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Receipt</th>
                    <th className="px-4 py-3">Donor</th>
                    <th className="px-4 py-3">Purpose</th>
                    <th className="px-4 py-3">Amount</th>
                    <th className="px-4 py-3">UTR</th>
                    <th className="px-4 py-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ngoDonations.slice(0, 12).map((d) => (
                    <tr key={d.id}>
                      <td className="px-4 py-3 font-mono font-bold text-blue-700">{d.donationCode || d.donation_code || '—'}</td>
                      <td className="px-4 py-3 font-bold text-slate-900">{d.donorName || d.donor_name || '—'}</td>
                      <td className="px-4 py-3 text-slate-600">{d.purpose || 'General'}</td>
                      <td className="px-4 py-3 font-extrabold text-emerald-700">{formatInrFromPaise(Number(d.amountPaise ?? d.amount_paise ?? 0))}</td>
                      <td className="px-4 py-3 font-mono text-slate-600">{d.utrNumber || d.utr_number || '—'}</td>
                      <td className="px-4 py-3">
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${d.status === 'verified' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                          {(d.status || 'pending').replace(/_/g, ' ')}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>
    );
  }

  // Non-NGO Categories (Academy ET-005, Hospital ET-003, Industry ET-006, School ET-001, College ET-004, Govt ET-007, PSU ET-008)
  const CategoryIcon =
    orgTypeCode === 'ET-005' ? GraduationCap
      : orgTypeCode === 'ET-003' ? HeartPulse
      : orgTypeCode === 'ET-006' ? Factory
      : orgTypeCode === 'ET-007' || orgTypeCode === 'ET-004' ? Landmark
      : orgTypeCode === 'ET-008' ? ShieldCheck
      : Building2;

  const showExamMetrics = orgTypeCode === 'ET-001' || orgTypeCode === 'ET-004' || orgTypeCode === 'ET-005' || orgTypeCode === 'ET-007' || orgTypeCode === 'ET-008';

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-gradient-to-r from-slate-50 via-white to-blue-50/60 p-5 shadow-xs">
        <div>
          <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-[11px] font-black ${orgMeta.badgeClass}`}>
            <CategoryIcon className="h-3.5 w-3.5" /> {orgMeta.shortLabel} Reports &amp; Analytics · {orgMeta.code}
          </span>
          <h2 className="mt-1.5 text-lg font-black text-[#0B2545]">{instituteName} — Operational Analytics</h2>
          <p className="mt-0.5 text-xs text-slate-600">{orgMeta.description}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {showExamMetrics && (
            <button
              type="button"
              onClick={handleExportFormsCsv}
              disabled={forms.length === 0}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#0B2545] px-4 py-2 text-xs font-extrabold text-white shadow-xs hover:bg-[#1D4ED8] disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" /> Export Listings CSV
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigateSection('institute-category-portal')}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-extrabold text-slate-800 hover:bg-slate-50"
          >
            Open {orgMeta.shortLabel} Portal →
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {showExamMetrics ? (
          <>
            <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-bold uppercase text-slate-500">{orgTypeCode === 'ET-005' ? 'Published Mock / Entrance Exams' : 'Published Forms'}</p>
              <p className="mt-2 text-2xl font-black text-[#0B2545]">{stats.forms ? stats.forms.approved : '—'}</p>
              <p className="mt-1 text-[11px] text-slate-500">Approved &amp; active</p>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-bold uppercase text-slate-500">Under Review</p>
              <p className="mt-2 text-2xl font-black text-amber-700">{stats.forms ? stats.forms.pending : '—'}</p>
              <p className="mt-1 text-[11px] text-slate-500">Pending Super Admin review</p>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-bold uppercase text-slate-500">{orgTypeCode === 'ET-005' ? 'CBT & Exam Check-ins' : 'Candidate Check-ins'}</p>
              <p className="mt-2 text-2xl font-black text-emerald-700">{stats.checkins ? stats.checkins.total : '—'}</p>
              <p className="mt-1 text-[11px] text-slate-500">ID: {instituteCode}</p>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-bold uppercase text-slate-500">Wallet Available</p>
              <p className="mt-2 text-2xl font-black text-purple-700">{availableBalance}</p>
              <p className="mt-1 text-[11px] text-slate-500">Ready for withdrawal</p>
            </article>
          </>
        ) : (
          <>
            <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-bold uppercase text-slate-500">{orgTypeCode === 'ET-003' ? 'Hospital Operations' : 'Enterprise Operations'}</p>
              <p className="mt-2 text-2xl font-black text-[#0B2545]">Active</p>
              <p className="mt-1 text-[11px] text-slate-500">Managed via {orgMeta.shortLabel} Portal</p>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-bold uppercase text-slate-500">Wallet Balance</p>
              <p className="mt-2 text-2xl font-black text-emerald-700">{availableBalance}</p>
              <p className="mt-1 text-[11px] text-slate-500">Verified settlements</p>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-bold uppercase text-slate-500">Official Identifier</p>
              <p className="mt-2 truncate font-mono text-lg font-black text-blue-800">{instituteCode}</p>
              <p className="mt-1 text-[11px] text-slate-500">{orgMeta.code} · {orgMeta.shortLabel}</p>
            </article>
            <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <p className="text-xs font-bold uppercase text-slate-500">Compliance Readiness</p>
              <p className="mt-2 text-2xl font-black text-purple-700">{orgMeta.recommendedFields.length} Checks</p>
              <p className="mt-1 text-[11px] text-slate-500">Track in Settings &amp; Profile</p>
            </article>
          </>
        )}
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <h3 className="flex items-center gap-2 text-sm font-extrabold text-[#0B2545]">
          <BarChart3 className="h-4 w-4 text-blue-700" /> {orgMeta.shortLabel} Key Audit &amp; Compliance Fields
        </h3>
        <div className="mt-3 flex flex-wrap gap-2">
          {orgMeta.recommendedFields.map((field) => (
            <span key={field} className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-bold text-slate-700">
              <ClipboardCheck className="h-3.5 w-3.5 text-emerald-600" /> {field}
            </span>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => onNavigateSection('institute-wallet')}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-200"
          >
            <Wallet className="h-3.5 w-3.5" /> Open Wallet &amp; Payouts
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection('institute-profile')}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-slate-100 px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-200"
          >
            Update Official Profile
          </button>
        </div>
      </div>
    </section>
  );
};
