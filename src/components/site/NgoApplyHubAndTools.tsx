import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BarChart3,
  Briefcase,
  Building2,
  Calculator,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileImage,
  FileText,
  GraduationCap,
  Heart,
  HeartHandshake,
  Image as ImageIcon,
  Layers,
  Percent,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Wrench,
} from 'lucide-react';
import type { SiteData } from './InstituteSite';
import { evaluateFormLimitStatus, resolvePortalControls } from '../../utils/websiteBuilder';
import type { DirectApplyTarget } from './PublicDirectApplyModal';
import type { NgoPageId, NgoVerifiedStats } from './NgoSubPages';

export interface ApplyHubLiveRow {
  id: string;
  name: string;
  category: string;
  deadline: string;
  url: string;
  actionLabel: string;
  directTarget?: DirectApplyTarget;
}

interface NgoApplyHubPageProps {
  name: string;
  data: SiteData;
  verifiedStats: NgoVerifiedStats | null;
  liveRows: ApplyHubLiveRow[];
  onNavigatePage: (page: NgoPageId) => void;
  onOpenDirectApply?: (target: DirectApplyTarget) => void;
}

type HubCategory = 'all' | 'exams' | 'education' | 'community' | 'support';

export const NgoApplyHubPage: React.FC<NgoApplyHubPageProps> = ({
  name,
  data,
  verifiedStats,
  liveRows,
  onNavigatePage,
  onOpenDirectApply,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [category, setCategory] = useState<HubCategory>('all');

  const portalControls = resolvePortalControls(data.site.builderContent);
  const appCounts = data.programApplicationCounts ?? { scholarship: 0, job: 0, freeEducation: 0 };
  const scholarshipLimit = evaluateFormLimitStatus(portalControls.limits.scholarship, appCounts.scholarship);
  const freeEduLimit = evaluateFormLimitStatus(portalControls.limits.freeEducation, appCounts.freeEducation);
  const jobLimit = evaluateFormLimitStatus(portalControls.limits.job, appCounts.job);

  const scholarshipOpen = portalControls.forms.scholarship !== false && scholarshipLimit.open;
  const freeEduOpen = portalControls.forms.freeEducation !== false && freeEduLimit.open;
  const jobOpen = portalControls.forms.job !== false && jobLimit.open;
  const volunteerOpen = portalControls.forms.volunteer !== false;
  const memberOpen = portalControls.forms.membership !== false;

  // Unified chart metrics across all NGO form types
  const chartBars = useMemo(() => {
    const rows = [
      {
        id: 'scholarship',
        label: 'Scholarship Forms',
        count: Math.max(appCounts.scholarship, verifiedStats?.approvedScholarships ?? 0),
        approved: verifiedStats?.approvedScholarships ?? 0,
        status: scholarshipOpen ? 'Open' : 'Closed',
        color: '#087A35',
        bg: 'bg-emerald-50 border-emerald-200',
        page: 'scholarship' as NgoPageId,
      },
      {
        id: 'free-edu',
        label: 'Free Education & Skill',
        count: Math.max(appCounts.freeEducation, verifiedStats?.approvedFreeEducation ?? 0),
        approved: verifiedStats?.approvedFreeEducation ?? 0,
        status: freeEduOpen ? 'Open' : 'Closed',
        color: '#1D4ED8',
        bg: 'bg-blue-50 border-blue-200',
        page: 'free-education' as NgoPageId,
      },
      {
        id: 'job',
        label: 'Job & Recruitment',
        count: Math.max(appCounts.job, verifiedStats?.approvedJobs ?? 0),
        approved: verifiedStats?.approvedJobs ?? 0,
        status: jobOpen ? 'Open' : 'Closed',
        color: '#EA580C',
        bg: 'bg-orange-50 border-orange-200',
        page: 'apply-job' as NgoPageId,
      },
      {
        id: 'volunteer',
        label: 'Volunteer Registrations',
        count: verifiedStats?.verifiedVolunteers ?? 0,
        approved: verifiedStats?.verifiedVolunteers ?? 0,
        status: volunteerOpen ? 'Open' : 'Closed',
        color: '#7C3AED',
        bg: 'bg-purple-50 border-purple-200',
        page: 'apply-volunteer' as NgoPageId,
      },
      {
        id: 'member',
        label: 'NGO Memberships',
        count: verifiedStats?.approvedMembers ?? 0,
        approved: verifiedStats?.approvedMembers ?? 0,
        status: memberOpen ? 'Open' : 'Closed',
        color: '#0284C7',
        bg: 'bg-sky-50 border-sky-200',
        page: 'become-member' as NgoPageId,
      },
      {
        id: 'exams',
        label: 'Live Exams & E-Tests',
        count: liveRows.length,
        approved: liveRows.length,
        status: liveRows.length > 0 ? `${liveRows.length} Active` : 'Standby',
        color: '#D97706',
        bg: 'bg-amber-50 border-amber-200',
        page: 'apply-hub' as NgoPageId,
      },
    ];
    const maxVal = Math.max(1, ...rows.map((r) => r.count));
    return rows.map((r) => ({
      ...r,
      pct: Math.max(r.count > 0 ? 12 : 4, Math.round((r.count / maxVal) * 100)),
    }));
  }, [appCounts, verifiedStats, liveRows.length, scholarshipOpen, freeEduOpen, jobOpen, volunteerOpen, memberOpen]);

  const totalSubmissions = chartBars.slice(0, 5).reduce((sum, r) => sum + r.count, 0);

  // All NGO forms in one place
  const standardForms: Array<{
    id: string;
    title: string;
    subtitle: string;
    category: Exclude<HubCategory, 'all'>;
    status: string;
    isOpen: boolean;
    badgeCls: string;
    icon: React.ComponentType<{ className?: string }>;
    actionLabel: string;
    onAction: () => void;
  }> = [
    {
      id: 'form-scholarship',
      title: 'Scholarship Application Form',
      subtitle: 'Merit-based financial aid & scholarship test registration for students.',
      category: 'education',
      status: scholarshipOpen ? 'Open Now' : 'Closed',
      isOpen: scholarshipOpen,
      badgeCls: 'bg-emerald-100 text-[#087A35]',
      icon: GraduationCap,
      actionLabel: 'Open Scholarship Form',
      onAction: () => onNavigatePage('scholarship'),
    },
    {
      id: 'form-free-edu',
      title: 'Free Education Programme Form',
      subtitle: 'Free coaching, books, and digital classroom support for deserving students.',
      category: 'education',
      status: freeEduOpen ? 'Open Now' : 'Closed',
      isOpen: freeEduOpen,
      badgeCls: 'bg-blue-100 text-[#1D4ED8]',
      icon: Award,
      actionLabel: 'Open Free Education',
      onAction: () => onNavigatePage('free-education'),
    },
    {
      id: 'form-skill',
      title: 'Skill Development Registration',
      subtitle: 'Computer, tailoring, spoken English & livelihood vocational training.',
      category: 'education',
      status: freeEduOpen ? 'Open Now' : 'Enquiry Open',
      isOpen: true,
      badgeCls: 'bg-indigo-100 text-indigo-700',
      icon: Wrench,
      actionLabel: 'Apply for Skill Training',
      onAction: () => onNavigatePage('skill-development'),
    },
    {
      id: 'form-job',
      title: 'Job & Recruitment Application',
      subtitle: 'Apply for field coordinator, teaching, trainer, and administrative roles.',
      category: 'education',
      status: jobOpen ? 'Open Now' : 'Closed',
      isOpen: jobOpen,
      badgeCls: 'bg-orange-100 text-[#C2410C]',
      icon: Briefcase,
      actionLabel: 'Open Job Form',
      onAction: () => onNavigatePage('apply-job'),
    },
    {
      id: 'form-otr',
      title: 'Student One-Time Registration (OTR)',
      subtitle: 'Create your single OTR ID to apply across all exams & scholarships.',
      category: 'exams',
      status: 'Always Open',
      isOpen: true,
      badgeCls: 'bg-amber-100 text-amber-800',
      icon: UserPlus,
      actionLabel: 'Start OTR Registration',
      onAction: () => {
        if (onOpenDirectApply) {
          onOpenDirectApply({ kind: 'otr', title: `${name} — Student One Time Registration (OTR)` });
        } else {
          onNavigatePage('student-login');
        }
      },
    },
    {
      id: 'form-volunteer',
      title: 'Volunteer Registration & ID Card',
      subtitle: 'Join ground campaigns, earn verified volunteer ID card & certificates.',
      category: 'community',
      status: volunteerOpen ? 'Open Now' : 'Closed',
      isOpen: volunteerOpen,
      badgeCls: 'bg-purple-100 text-purple-800',
      icon: Users,
      actionLabel: 'Register as Volunteer',
      onAction: () => onNavigatePage('apply-volunteer'),
    },
    {
      id: 'form-member',
      title: 'NGO Membership Application',
      subtitle: 'Become an official member with digital ID card, certificate & portal.',
      category: 'community',
      status: memberOpen ? 'Open Now' : 'Closed',
      isOpen: memberOpen,
      badgeCls: 'bg-sky-100 text-[#0369A1]',
      icon: ShieldCheck,
      actionLabel: 'Become a Member',
      onAction: () => onNavigatePage('become-member'),
    },
    {
      id: 'form-internship',
      title: 'NGO Internship Programme',
      subtitle: 'Hands-on social impact internship with completion certificate.',
      category: 'education',
      status: 'Open Now',
      isOpen: true,
      badgeCls: 'bg-teal-100 text-teal-800',
      icon: ClipboardCheck,
      actionLabel: 'Apply for Internship',
      onAction: () => onNavigatePage('internship'),
    },
    {
      id: 'form-partner',
      title: 'CSR & Organization Partnership',
      subtitle: 'Partner with Grow India for education, health, and rural programs.',
      category: 'community',
      status: 'Open Now',
      isOpen: true,
      badgeCls: 'bg-emerald-100 text-[#087A35]',
      icon: HeartHandshake,
      actionLabel: 'Apply for Partnership',
      onAction: () => onNavigatePage('apply-partnership'),
    },
    {
      id: 'form-inst-collab',
      title: 'Organisational Collaboration Form',
      subtitle: 'Schools, colleges & coaching centers collaboration for exams & camps.',
      category: 'community',
      status: 'Open Now',
      isOpen: true,
      badgeCls: 'bg-indigo-100 text-indigo-800',
      icon: Building2,
      actionLabel: 'Collaborate Now',
      onAction: () => onNavigatePage('institutional-collaboration'),
    },
    {
      id: 'form-donate',
      title: 'Donation & 80G Tax Receipt',
      subtitle: 'Support education, food, and medical relief with instant 80G receipt.',
      category: 'support',
      status: 'Active',
      isOpen: true,
      badgeCls: 'bg-rose-100 text-rose-700',
      icon: Heart,
      actionLabel: 'Donate Now',
      onAction: () => onNavigatePage('donate'),
    },
    {
      id: 'form-crowdfunding',
      title: 'Crowdfunding Campaigns',
      subtitle: 'Contribute directly to active verified grassroots relief campaigns.',
      category: 'support',
      status: 'Active',
      isOpen: true,
      badgeCls: 'bg-amber-100 text-amber-800',
      icon: Sparkles,
      actionLabel: 'View Campaigns',
      onAction: () => onNavigatePage('crowdfunding'),
    },
  ];

  const q = searchTerm.trim().toLowerCase();
  const filteredLiveRows = liveRows.filter((r) => {
    if (category !== 'all' && category !== 'exams') return false;
    if (!q) return true;
    return `${r.name} ${r.category} ${r.deadline}`.toLowerCase().includes(q);
  });
  const filteredStandardForms = standardForms.filter((f) => {
    if (category !== 'all' && f.category !== category) return false;
    if (!q) return true;
    return `${f.title} ${f.subtitle} ${f.status}`.toLowerCase().includes(q);
  });

  const openFormCount = standardForms.filter((f) => f.isOpen).length + liveRows.length;

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#065F2A] via-[#087A35] to-[#16A34A] p-6 text-white shadow-lg sm:p-8">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-200">
              <BarChart3 className="h-3.5 w-3.5" /> Unified NGO Apply Hub &amp; Live Charts
            </span>
            <h1 className="mt-2.5 text-2xl font-black tracking-tight sm:text-3xl">
              All Forms, Live Exams &amp; Application Charts
            </h1>
            <p className="mt-1.5 text-xs leading-5 text-emerald-50 sm:text-sm">
              Scholarship, Free Education, Job, Volunteer, Membership, E-Tests aur saare NGO forms ka live chart aur direct apply link ek hi jagah par.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => onNavigatePage('utility-tools')}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#FF8A00] px-5 py-2.5 text-xs font-black text-white shadow-md transition hover:bg-[#EA7600]"
            >
              <Wrench className="h-4 w-4" /> Free Form Utility Tools
            </button>
            <button
              type="button"
              onClick={() => onNavigatePage('notices')}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/30 bg-white/10 px-4 py-2.5 text-xs font-extrabold text-white transition hover:bg-white/20"
            >
              Official Notices <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* KPI Summary Strip */}
        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-xs">
            <p className="text-[11px] font-bold text-emerald-100">Active Forms Open</p>
            <p className="mt-1 text-2xl font-black">{openFormCount}</p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-xs">
            <p className="text-[11px] font-bold text-emerald-100">Live Exams / E-Tests</p>
            <p className="mt-1 text-2xl font-black">{liveRows.length}</p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-xs">
            <p className="text-[11px] font-bold text-emerald-100">Recorded Applications</p>
            <p className="mt-1 text-2xl font-black">{totalSubmissions}</p>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/10 p-3.5 backdrop-blur-xs">
            <p className="text-[11px] font-bold text-emerald-100">Free Utility Tools</p>
            <p className="mt-1 text-2xl font-black">5 Ready</p>
          </div>
        </div>
      </section>

      {/* Live Charts Dashboard (All Form Charts in One Place) */}
      <section className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-3xl border border-emerald-100 bg-white p-5 shadow-sm lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-base font-black text-[#102B55]">
                <BarChart3 className="h-5 w-5 text-[#087A35]" /> All Forms Live Activity Chart
              </h2>
              <p className="text-xs text-slate-500">
                Scholarship, Free Education, Job, Volunteer, Membership &amp; Live Exams — click any bar to open form.
              </p>
            </div>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-extrabold text-[#087A35]">
              Live Database Sync
            </span>
          </div>

          <div className="mt-5 space-y-3.5">
            {chartBars.map((bar) => (
              <button
                key={bar.id}
                type="button"
                onClick={() => bar.page !== 'apply-hub' && onNavigatePage(bar.page)}
                className="group block w-full rounded-2xl border border-slate-100 bg-slate-50/60 p-3 text-left transition hover:border-emerald-200 hover:bg-emerald-50/40"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-extrabold text-[#102B55] group-hover:text-[#087A35]">{bar.label}</span>
                  <div className="flex items-center gap-2">
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-extrabold text-slate-600 shadow-2xs">
                      {bar.status}
                    </span>
                    <span className="font-black text-[#102B55]">{bar.count}</span>
                  </div>
                </div>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${bar.pct}%`, backgroundColor: bar.color }}
                  />
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Right Card: Quick Form Readiness & Utility Tools Shortcut */}
        <div className="flex flex-col justify-between gap-4 rounded-3xl border border-emerald-100 bg-gradient-to-b from-[#F0FDF4] via-white to-[#FFF7ED] p-5 shadow-sm lg:col-span-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-black text-[#102B55]">
              <Wrench className="h-5 w-5 text-[#FF8A00]" /> Form Fill Utility Kit
            </h2>
            <p className="mt-1 text-xs leading-5 text-slate-600">
              Form bharne se pehle photo/signature resize karna, marksheet PDF banana, ya age/percentage calculate karna — sab 100% free yahin milega.
            </p>
            <ul className="mt-4 space-y-2 text-xs font-bold text-slate-700">
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#087A35]" /> Photo &amp; Signature KB Compressor
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#087A35]" /> Marksheet Images → PDF Maker
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#087A35]" /> Age &amp; Cutoff Eligibility Calculator
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#087A35]" /> Percentage / CGPA Converter
              </li>
              <li className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#087A35]" /> Section 80G Donation Tax Estimator
              </li>
            </ul>
          </div>
          <button
            type="button"
            onClick={() => onNavigatePage('utility-tools')}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#087A35] to-[#16A34A] px-4 py-3 text-xs font-black text-white shadow-md transition hover:brightness-105"
          >
            <Wrench className="h-4 w-4" /> Open All Utility Tools <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* Filter & Search Bar */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {([
              ['all', 'All Forms'],
              ['exams', `Live Exams & E-Tests (${liveRows.length})`],
              ['education', 'Education & Jobs'],
              ['community', 'Volunteer & Member'],
              ['support', 'Donate & Campaigns'],
            ] as Array<[HubCategory, string]>).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setCategory(id)}
                className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-extrabold transition ${
                  category === id
                    ? 'bg-[#087A35] text-white shadow-xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-emerald-50 hover:text-[#087A35]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search scholarship, job, volunteer..."
              className="w-full rounded-full border border-slate-200 bg-slate-50 py-2 pl-9 pr-4 text-xs font-semibold text-slate-800 outline-none focus:border-[#087A35] focus:bg-white"
            />
          </div>
        </div>

        {/* Live Published Exams, E-Tests & Custom Admin Forms */}
        {filteredLiveRows.length > 0 && (
          <div className="mt-5">
            <h3 className="text-xs font-black uppercase tracking-wider text-[#087A35]">
              Live Published Exams, E-Tests &amp; Active Notices
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredLiveRows.map((row) => (
                <article
                  key={row.id}
                  className="flex flex-col justify-between rounded-2xl border-2 border-emerald-200 bg-gradient-to-br from-emerald-50/70 to-white p-4 shadow-xs"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-full bg-[#087A35] px-2.5 py-0.5 text-[10px] font-black uppercase text-white">
                        LIVE NOW
                      </span>
                      <span className="text-[11px] font-bold text-slate-500">{row.deadline}</span>
                    </div>
                    <h4 className="mt-2 text-sm font-black text-[#102B55]">{row.name}</h4>
                    <p className="mt-0.5 text-xs text-slate-600">{row.category}</p>
                  </div>
                  <div className="mt-4">
                    {row.directTarget && onOpenDirectApply ? (
                      <button
                        type="button"
                        onClick={() => onOpenDirectApply(row.directTarget!)}
                        className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#087A35] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#06622A]"
                      >
                        {row.actionLabel} <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <a
                        href={row.url}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#087A35] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#06622A]"
                      >
                        {row.actionLabel} <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    )}
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}

        {/* All Standard NGO Forms Grid */}
        <div className="mt-5">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-500">
            All NGO Application &amp; Registration Forms ({filteredStandardForms.length})
          </h3>
          {filteredStandardForms.length > 0 ? (
            <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filteredStandardForms.map((item) => {
                const Icon = item.icon;
                return (
                  <article
                    key={item.id}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <span className="grid h-10 w-10 place-items-center rounded-xl bg-emerald-50 text-[#087A35]">
                          <Icon className="h-5 w-5" />
                        </span>
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${item.badgeCls}`}>
                          {item.status}
                        </span>
                      </div>
                      <h4 className="mt-3 text-sm font-black text-[#102B55]">{item.title}</h4>
                      <p className="mt-1 text-xs leading-5 text-slate-600">{item.subtitle}</p>
                    </div>
                    <button
                      type="button"
                      onClick={item.onAction}
                      className="mt-4 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-extrabold text-white transition hover:bg-[#087A35]"
                    >
                      {item.actionLabel} <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="py-8 text-center text-xs font-semibold text-slate-500">
              No forms matched your search. Clear filter to see all forms.
            </p>
          )}
        </div>
      </section>
    </div>
  );
};

// =============================================================================
// FREE CLIENT-SIDE STUDENT & NGO UTILITY TOOLS PAGE
// =============================================================================

type UtilityToolId = 'photo' | 'pdf' | 'age' | 'percentage' | 'tax80g';

interface NgoUtilityToolsPageProps {
  name: string;
  onNavigatePage: (page: NgoPageId) => void;
}

export const NgoUtilityToolsPage: React.FC<NgoUtilityToolsPageProps> = ({ name, onNavigatePage }) => {
  const [activeTool, setActiveTool] = useState<UtilityToolId>('photo');

  // Tool 1: Photo & Signature Resizer
  const [photoSrc, setPhotoSrc] = useState<string>('');
  const [photoOrigKb, setPhotoOrigKb] = useState<number>(0);
  const [photoOutUrl, setPhotoOutUrl] = useState<string>('');
  const [photoOutKb, setPhotoOutKb] = useState<number>(0);
  const [targetW, setTargetW] = useState<number>(200);
  const [targetH, setTargetH] = useState<number>(230);
  const [quality, setQuality] = useState<number>(80);
  const [photoName, setPhotoName] = useState<string>('passport-photo');

  // Tool 2: Images to PDF Print Sheet
  const [pdfImages, setPdfImages] = useState<Array<{ id: string; name: string; dataUrl: string }>>([]);

  // Tool 3: Age Calculator
  const [dob, setDob] = useState<string>('2008-06-15');
  const [asOfDate, setAsOfDate] = useState<string>(() => new Date().toISOString().slice(0, 10));

  // Tool 4: Percentage & CGPA Converter
  const [obtainedMarks, setObtainedMarks] = useState<string>('425');
  const [totalMarks, setTotalMarks] = useState<string>('500');
  const [cgpaInput, setCgpaInput] = useState<string>('8.4');

  // Tool 5: Section 80G Donation Tax Estimator
  const [donationInr, setDonationInr] = useState<string>('5000');
  const [taxSlab, setTaxSlab] = useState<number>(20);

  const processResize = (srcUrl: string, w: number, h: number, q: number) => {
    if (!srcUrl) return;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(40, Math.min(2400, w));
      canvas.height = Math.max(40, Math.min(2400, h));
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/jpeg', Math.max(0.2, Math.min(0.98, q / 100)));
      setPhotoOutUrl(dataUrl);
      const bytes = Math.round(((dataUrl.length - 'data:image/jpeg;base64,'.length) * 3) / 4);
      setPhotoOutKb(Math.max(1, Math.round(bytes / 1024)));
    };
    img.src = srcUrl;
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoOrigKb(Math.max(1, Math.round(file.size / 1024)));
    setPhotoName(file.name.replace(/\.[^.]+$/, '') || 'resized-image');
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      setPhotoSrc(result);
      processResize(result, targetW, targetH, quality);
    };
    reader.readAsDataURL(file);
  };

  const applyPreset = (w: number, h: number, q: number, label: string) => {
    setTargetW(w);
    setTargetH(h);
    setQuality(q);
    setPhotoName(label);
    if (photoSrc) processResize(photoSrc, w, h, q);
  };

  const handlePdfImagesUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 10);
    files.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        if (!dataUrl) return;
        setPdfImages((prev) => [
          ...prev,
          { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, name: file.name, dataUrl },
        ]);
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const printImagesAsPdf = () => {
    if (pdfImages.length === 0 || typeof window === 'undefined') return;
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) return;
    const escHtml = (value: string) =>
      String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const safeTitle = escHtml(name || 'Organization');
    const pagesHtml = pdfImages
      .filter((img) => /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(img.dataUrl))
      .map(
        (img) =>
          `<div class="page"><img src="${escHtml(img.dataUrl)}" alt="" /></div>`,
      )
      .join('');
    win.document.open();
    win.document.write(`<!doctype html><html><head><meta charset="utf-8" /><title>${safeTitle} — Document PDF</title><style>
      body { margin: 0; padding: 0; background: #fff; }
      .page { page-break-after: always; display: flex; align-items: center; justify-content: center; min-height: 98vh; padding: 16px; box-sizing: border-box; }
      .page:last-child { page-break-after: auto; }
      img { max-width: 100%; max-height: 94vh; object-fit: contain; }
      @media print { .page { padding: 0; } }
    </style></head><body>${pagesHtml}</body></html>`);
    win.document.close();
    win.focus();
    window.setTimeout(() => {
      try {
        win.focus();
        win.print();
      } catch {
        // Ignore print cancellation
      }
    }, 400);
  };

  // Age calculation
  const ageResult = useMemo(() => {
    const d1 = new Date(dob);
    const d2 = new Date(asOfDate);
    if (Number.isNaN(d1.getTime()) || Number.isNaN(d2.getTime()) || d2 < d1) return null;
    let years = d2.getFullYear() - d1.getFullYear();
    let months = d2.getMonth() - d1.getMonth();
    let days = d2.getDate() - d1.getDate();
    if (days < 0) {
      months -= 1;
      const prevMonthDays = new Date(d2.getFullYear(), d2.getMonth(), 0).getDate();
      days += prevMonthDays;
    }
    if (months < 0) {
      years -= 1;
      months += 12;
    }
    const totalDays = Math.floor((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24));
    return { years, months, days, totalDays };
  }, [dob, asOfDate]);

  // Percentage & CGPA calculation
  const marksPct = useMemo(() => {
    const o = Number(obtainedMarks);
    const t = Number(totalMarks);
    if (!Number.isFinite(o) || !Number.isFinite(t) || t <= 0 || o < 0) return null;
    return Math.min(100, (o / t) * 100);
  }, [obtainedMarks, totalMarks]);

  const cgpaVal = Number(cgpaInput);
  const validCgpa = Number.isFinite(cgpaVal) && cgpaVal >= 0 && cgpaVal <= 10;

  // 80G Donation calculation
  const donationVal = Math.max(0, Number(donationInr) || 0);
  const deduction80G = Math.round(donationVal * 0.5);
  const taxSaved = Math.round((deduction80G * taxSlab) / 100);
  const effectiveCost = Math.max(0, donationVal - taxSaved);

  const toolTabs: Array<{ id: UtilityToolId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'photo', label: 'Photo & Signature Resizer', icon: ImageIcon },
    { id: 'pdf', label: 'Images to PDF', icon: Layers },
    { id: 'age', label: 'Age Calculator', icon: Calendar },
    { id: 'percentage', label: 'Marks & CGPA', icon: Percent },
    { id: 'tax80g', label: '80G Tax Estimator', icon: Calculator },
  ];

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <section className="rounded-3xl bg-gradient-to-r from-[#0B2545] via-[#1D4ED8] to-[#087A35] p-6 text-white shadow-lg sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-200">
              <Wrench className="h-3.5 w-3.5" /> 100% Free &amp; Browser-Private
            </span>
            <h1 className="mt-2 text-2xl font-black tracking-tight sm:text-3xl">
              Student &amp; NGO Form Utility Tools
            </h1>
            <p className="mt-1 text-xs text-sky-100 sm:text-sm">
              Scholarship, Job, OTR aur Volunteer form bharne ke liye Photo/Signature Compressor, Images-to-PDF, Age &amp; CGPA Calculator aur 80G Tax Estimator.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigatePage('apply-hub')}
            className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-black text-[#087A35] shadow-md transition hover:bg-emerald-50"
          >
            <BarChart3 className="h-4 w-4" /> Back to Apply Hub
          </button>
        </div>
      </section>

      {/* Tool Selector Tabs */}
      <div className="flex flex-wrap gap-2">
        {toolTabs.map((t) => {
          const Icon = t.icon;
          const active = activeTool === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTool(t.id)}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-extrabold transition ${
                active
                  ? 'bg-[#087A35] text-white shadow-md'
                  : 'border border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:text-[#087A35]'
              }`}
            >
              <Icon className="h-4 w-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {/* Tool 1: Photo & Signature Resizer */}
      {activeTool === 'photo' && (
        <section className="grid gap-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm lg:grid-cols-12 sm:p-6">
          <div className="space-y-4 lg:col-span-7">
            <h2 className="text-base font-black text-[#102B55]">Passport Photo &amp; Signature KB Resizer</h2>
            <p className="text-xs text-slate-600">
              Exam &amp; Scholarship forms me photo (20–50 KB) aur signature (10–20 KB) upload karne ke liye instant resize karein.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => applyPreset(200, 230, 75, 'passport-photo')}
                className="cursor-pointer rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-extrabold text-[#087A35] hover:bg-emerald-100"
              >
                Passport Photo (200×230)
              </button>
              <button
                type="button"
                onClick={() => applyPreset(140, 60, 75, 'signature')}
                className="cursor-pointer rounded-xl border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-extrabold text-[#1D4ED8] hover:bg-blue-100"
              >
                Signature (140×60)
              </button>
              <button
                type="button"
                onClick={() => applyPreset(800, 600, 72, 'id-document')}
                className="cursor-pointer rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-extrabold text-[#C2410C] hover:bg-amber-100"
              >
                Aadhaar / Marksheet (800×600)
              </button>
            </div>

            <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-emerald-300 bg-emerald-50/40 p-6 text-center transition hover:bg-emerald-50">
              <Upload className="h-7 w-7 text-[#087A35]" />
              <span className="mt-2 text-xs font-extrabold text-[#102B55]">Click to Select Photo / Signature (JPG, PNG, WebP)</span>
              <span className="mt-0.5 text-[11px] text-slate-500">100% offline in your browser — image never leaves your device</span>
              <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
            </label>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600" htmlFor="ngo-ngoapplyhubandtools-1">Width (px)</label>
                <input id="ngo-ngoapplyhubandtools-1"
                  type="number"
                  min={40}
                  max={2400}
                  value={targetW}
                  onChange={(e) => {
                    const v = Number(e.target.value) || 200;
                    setTargetW(v);
                    if (photoSrc) processResize(photoSrc, v, targetH, quality);
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600" htmlFor="ngo-ngoapplyhubandtools-2">Height (px)</label>
                <input id="ngo-ngoapplyhubandtools-2"
                  type="number"
                  min={40}
                  max={2400}
                  value={targetH}
                  onChange={(e) => {
                    const v = Number(e.target.value) || 230;
                    setTargetH(v);
                    if (photoSrc) processResize(photoSrc, targetW, v, quality);
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600" htmlFor="ngo-ngoapplyhubandtools-3">Quality ({quality}%)</label>
                <input id="ngo-ngoapplyhubandtools-3"
                  type="range"
                  min={25}
                  max={95}
                  value={quality}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setQuality(v);
                    if (photoSrc) processResize(photoSrc, targetW, targetH, v);
                  }}
                  className="mt-3 w-full accent-[#087A35]"
                />
              </div>
            </div>
          </div>

          <div className="flex flex-col items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 p-5 lg:col-span-5">
            {photoOutUrl ? (
              <>
                <div className="text-center">
                  <p className="text-xs font-extrabold text-[#102B55]">Compressed Preview</p>
                  <p className="mt-1 text-[11px] font-bold text-slate-600">
                    Original: <span className="text-slate-900">{photoOrigKb} KB</span> → Output:{' '}
                    <span className="text-[#087A35]">{photoOutKb} KB</span> ({targetW}×{targetH}px)
                  </p>
                </div>
                <img
                  src={photoOutUrl}
                  alt="Resized preview"
                  className="my-4 max-h-56 rounded-xl border border-slate-300 bg-white object-contain shadow-xs"
                />
                <a
                  href={photoOutUrl}
                  download={`${photoName}-${targetW}x${targetH}.jpg`}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#087A35] px-4 py-2.5 text-xs font-black text-white shadow-sm hover:bg-[#06622A]"
                >
                  <Download className="h-4 w-4" /> Download Resized JPG ({photoOutKb} KB)
                </a>
              </>
            ) : (
              <div className="my-auto py-10 text-center">
                <FileImage className="mx-auto h-10 w-10 text-slate-300" />
                <p className="mt-2 text-xs font-bold text-slate-500">Upload an image to preview &amp; download resized JPG</p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Tool 2: Images to PDF */}
      {activeTool === 'pdf' && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-black text-[#102B55]">Marksheet / Document Images to PDF</h2>
              <p className="text-xs text-slate-600">
                Multiple photos select karein aur ek clean multi-page PDF me Save/Print karein (up to 10 pages).
              </p>
            </div>
            {pdfImages.length > 0 && (
              <button
                type="button"
                onClick={printImagesAsPdf}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[#087A35] px-5 py-2.5 text-xs font-black text-white shadow-sm hover:bg-[#06622A]"
              >
                <FileText className="h-4 w-4" /> Save / Print as PDF ({pdfImages.length} Pages)
              </button>
            )}
          </div>

          <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-blue-300 bg-blue-50/40 p-6 text-center transition hover:bg-blue-50">
            <Upload className="h-7 w-7 text-[#1D4ED8]" />
            <span className="mt-2 text-xs font-extrabold text-[#102B55]">Select 1 or More Document Images</span>
            <input type="file" accept="image/*" multiple onChange={handlePdfImagesUpload} className="hidden" />
          </label>

          {pdfImages.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
              {pdfImages.map((img, idx) => (
                <div key={img.id} className="relative rounded-xl border border-slate-200 bg-slate-50 p-2">
                  <span className="absolute left-3 top-3 rounded-full bg-slate-900/80 px-2 py-0.5 text-[10px] font-black text-white">
                    #{idx + 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPdfImages((prev) => prev.filter((x) => x.id !== img.id))}
                    className="absolute right-3 top-3 rounded-full bg-rose-600 p-1 text-white hover:bg-rose-700"
                    aria-label="Remove page"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                  <img loading="lazy" src={img.dataUrl} alt={img.name} className="h-32 w-full rounded-lg object-cover" />
                  <p className="mt-1 truncate text-[10px] font-semibold text-slate-600">{img.name}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Tool 3: Age & Eligibility Calculator */}
      {activeTool === 'age' && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-black text-[#102B55]">Age &amp; Exam Cutoff Eligibility Calculator</h2>
          <p className="mt-1 text-xs text-slate-600">
            Scholarship, Job ya Volunteer form ke cutoff date par exact age (Years, Months, Days) nikalein.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-slate-700" htmlFor="ngo-ngoapplyhubandtools-4">Date of Birth</label>
              <input id="ngo-ngoapplyhubandtools-4"
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700" htmlFor="ngo-ngoapplyhubandtools-5">Age As On (Cutoff Date)</label>
              <input id="ngo-ngoapplyhubandtools-5"
                type="date"
                value={asOfDate}
                onChange={(e) => setAsOfDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-bold"
              />
            </div>
          </div>

          {ageResult ? (
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center">
                <p className="text-[11px] font-bold text-emerald-700">Exact Age</p>
                <p className="mt-1 text-xl font-black text-[#087A35]">
                  {ageResult.years} Yrs, {ageResult.months} Mos, {ageResult.days} Days
                </p>
              </div>
              <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-center">
                <p className="text-[11px] font-bold text-blue-700">Total Days Lived</p>
                <p className="mt-1 text-xl font-black text-[#1D4ED8]">{ageResult.totalDays.toLocaleString('en-IN')}</p>
              </div>
              <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-center">
                <p className="text-[11px] font-bold text-amber-800">Quick Status</p>
                <p className="mt-1 text-sm font-black text-[#C2410C]">
                  {ageResult.years >= 18 ? 'Eligible for Volunteer / Job (18+)' : 'Eligible for Student Scholarship'}
                </p>
              </div>
            </div>
          ) : (
            <p className="mt-4 text-xs font-bold text-rose-600">Cutoff date must be on or after Date of Birth.</p>
          )}
        </section>
      )}

      {/* Tool 4: Marks Percentage & CGPA Converter */}
      {activeTool === 'percentage' && (
        <section className="grid gap-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm md:grid-cols-2 sm:p-6">
          <div className="rounded-2xl border border-emerald-100 bg-emerald-50/40 p-4">
            <h2 className="text-sm font-black text-[#102B55]">Marks → Percentage Calculator</h2>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600" htmlFor="ngo-ngoapplyhubandtools-6">Marks Obtained</label>
                <input id="ngo-ngoapplyhubandtools-6"
                  type="number"
                  value={obtainedMarks}
                  onChange={(e) => setObtainedMarks(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600" htmlFor="ngo-ngoapplyhubandtools-7">Total Marks</label>
                <input id="ngo-ngoapplyhubandtools-7"
                  type="number"
                  value={totalMarks}
                  onChange={(e) => setTotalMarks(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold"
                />
              </div>
            </div>
            <div className="mt-4 rounded-xl bg-white p-4 text-center shadow-2xs">
              <p className="text-[11px] font-bold text-slate-500">Calculated Percentage</p>
              <p className="mt-1 text-2xl font-black text-[#087A35]">
                {marksPct !== null ? `${marksPct.toFixed(2)}%` : '—'}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-blue-100 bg-blue-50/40 p-4">
            <h2 className="text-sm font-black text-[#102B55]">CGPA (10-Point) → Percentage</h2>
            <div className="mt-3">
              <label className="block text-[11px] font-bold text-slate-600" htmlFor="ngo-ngoapplyhubandtools-8">Enter CGPA (0.0 – 10.0)</label>
              <input id="ngo-ngoapplyhubandtools-8"
                type="number"
                step="0.1"
                min="0"
                max="10"
                value={cgpaInput}
                onChange={(e) => setCgpaInput(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold"
              />
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-white p-3 text-center shadow-2xs">
                <p className="text-[10px] font-bold text-slate-500">CBSE Scale (× 9.5)</p>
                <p className="mt-1 text-xl font-black text-[#1D4ED8]">
                  {validCgpa ? `${(cgpaVal * 9.5).toFixed(2)}%` : '—'}
                </p>
              </div>
              <div className="rounded-xl bg-white p-3 text-center shadow-2xs">
                <p className="text-[10px] font-bold text-slate-500">Standard Scale (× 10)</p>
                <p className="mt-1 text-xl font-black text-[#087A35]">
                  {validCgpa ? `${(cgpaVal * 10).toFixed(2)}%` : '—'}
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Tool 5: 80G Donation Tax Estimator */}
      {activeTool === 'tax80g' && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-black text-[#102B55]">Section 80G Donation Tax Benefit Estimator</h2>
          <p className="mt-1 text-xs text-slate-600">
            Estimate how much Income Tax you can save under Section 80G (50% deduction under Old Tax Regime) when donating to {name}.
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-bold text-slate-700" htmlFor="ngo-ngoapplyhubandtools-9">Donation Amount (₹)</label>
              <input id="ngo-ngoapplyhubandtools-9"
                type="number"
                min="100"
                step="500"
                value={donationInr}
                onChange={(e) => setDonationInr(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700">Your Income Tax Slab</label>
              <div className="mt-1 flex gap-2">
                {[10, 20, 30].map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setTaxSlab(s)}
                    className={`flex-1 cursor-pointer rounded-xl py-2.5 text-xs font-black transition ${
                      taxSlab === s ? 'bg-[#087A35] text-white' : 'bg-slate-100 text-slate-700 hover:bg-emerald-50'
                    }`}
                  >
                    {s}% Slab
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-blue-200 bg-blue-50 p-4 text-center">
              <p className="text-[11px] font-bold text-blue-700">80G Eligible Deduction (50%)</p>
              <p className="mt-1 text-xl font-black text-[#1D4ED8]">₹{deduction80G.toLocaleString('en-IN')}</p>
            </div>
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center">
              <p className="text-[11px] font-bold text-emerald-700">Estimated Tax Saved</p>
              <p className="mt-1 text-xl font-black text-[#087A35]">₹{taxSaved.toLocaleString('en-IN')}</p>
            </div>
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-center">
              <p className="text-[11px] font-bold text-amber-800">Net Effective Cost</p>
              <p className="mt-1 text-xl font-black text-[#C2410C]">₹{effectiveCost.toLocaleString('en-IN')}</p>
            </div>
          </div>
          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={() => onNavigatePage('donate')}
              className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-[#087A35] to-[#16A34A] px-6 py-2.5 text-xs font-black text-white shadow-md hover:brightness-105"
            >
              <Heart className="h-4 w-4" /> Proceed to Donate &amp; Get 80G Receipt <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      )}

      {/* Link to Full ELTNOY Document Utility Suite */}
      <section className="flex flex-col items-start justify-between gap-4 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-black text-[#102B55]">Need Word ↔ PDF, Merge PDF or Bulk Document Conversion?</p>
          <p className="text-[11px] text-slate-600">Open the full ELTNOY Document Utility Suite for advanced office conversions.</p>
        </div>
        <a
          href="/utility"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#102B55] px-4 py-2 text-xs font-extrabold text-white hover:bg-[#1E3A8A]"
        >
          Open Document Utility Suite <ExternalLink className="h-3.5 w-3.5" />
        </a>
      </section>
    </div>
  );
};
