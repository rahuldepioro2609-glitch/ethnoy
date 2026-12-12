import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Bot,
  Briefcase,
  Building2,
  ClipboardCheck,
  Cloud,
  CreditCard,
  Factory,
  FileText,
  Globe,
  GraduationCap,
  Heart,
  HeartHandshake,
  HeartPulse,
  Landmark,
  LayoutDashboard,
  Megaphone,
  PlusCircle,
  Radio,
  ShieldCheck,
  Sparkles,
  Store,
  UserRound,
  Users,
  Video,
  Wallet,
} from 'lucide-react';
import { apiRequest } from '../../api';
import { ORG_TYPE_BY_CODE, type OrgTypeCode } from '../../utils/websiteBuilder';
import { formatInrFromPaise } from '../../utils/subscription';
import {
  buildInstituteDashboardStats,
  rowTime,
  type DashboardRow,
  type SectionState,
} from '../../utils/instituteDashboard';

interface CategoryDashboardOverviewProps {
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
  onOpenWallet: () => void;
}

interface NgoOverviewSnapshot {
  pendingApplications: number;
  totalApplications: number;
  activeStudents: number;
  activeVolunteers: number;
  openEnquiries: number;
  totalDonationsPaise?: number;
  verifiedDonationsCount?: number;
}

interface NgoLiveMeetSnapshot {
  id: string;
  title: string;
  roomCode: string;
  status: string;
  attendeeCount?: number;
}

interface NgoCampaignSnapshot {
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

interface CategoryVisualTheme {
  gradient: string;
  badgeCls: string;
  subtitle: string;
  portalSectionId: string;
  portalButtonLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  quickActions: Array<{
    label: string;
    hint: string;
    sectionId: string;
    tone: string;
    icon: React.ComponentType<{ className?: string }>;
  }>;
  highlights: Array<{
    title: string;
    description: string;
    sectionId: string;
  }>;
}

const CATEGORY_THEMES: Record<OrgTypeCode, CategoryVisualTheme> = {
  'ET-001': {
    gradient: 'from-[#1E3A8A] via-[#1D4ED8] to-[#0F172A]',
    badgeCls: 'bg-blue-400/20 text-blue-100 border-blue-300/30',
    subtitle: 'Manage classes, student admissions, school fees, examinations, staff, and your official school website.',
    portalSectionId: 'institute-category-portal',
    portalButtonLabel: 'Open School ERP Portal',
    icon: Building2,
    quickActions: [
      { label: 'School ERP Portal', hint: 'Classes, admissions, homework & circulars', sectionId: 'institute-category-portal', tone: 'bg-blue-50 text-blue-900 border-blue-200', icon: Building2 },
      { label: 'Create Examination', hint: 'Schedule school tests & olympiads', sectionId: 'institute-create-exam', tone: 'bg-emerald-50 text-emerald-900 border-emerald-200', icon: PlusCircle },
      { label: 'My School Website', hint: 'Edit & publish public school portal', sectionId: 'institute-website', tone: 'bg-violet-50 text-violet-900 border-violet-200', icon: Globe },
      { label: 'Fees & Wallet', hint: 'Track fee collection & withdrawals', sectionId: 'institute-wallet', tone: 'bg-amber-50 text-amber-900 border-amber-200', icon: Wallet },
    ],
    highlights: [
      { title: 'School ERP Operations', description: 'Track student classes, fee receipts, transport routes, and daily circulars.', sectionId: 'institute-category-portal' },
      { title: 'Examinations & Admit Cards', description: 'Conduct online/offline school exams and publish merit lists.', sectionId: 'institute-exam-management' },
      { title: 'Faculty & Staff Roles', description: 'Assign teacher permissions and manage academic staff.', sectionId: 'institute-staff' },
    ],
  },
  'ET-002': {
    gradient: 'from-[#065F2A] via-[#087A35] to-[#0B2545]',
    badgeCls: 'bg-emerald-400/20 text-emerald-100 border-emerald-300/30',
    subtitle: 'Complete NGO ERP Dashboard — 80G donations, live P&L & expenditure graphs, Cloud Storage Vault, ELTNOY Marketing & Vendor Services, and Staff Management.',
    portalSectionId: 'institute-ngo-portal',
    portalButtonLabel: 'Open NGO Portal',
    icon: HeartHandshake,
    quickActions: [
      { label: 'NGO Command Center', hint: 'Applications, volunteers, memberships & 80G', sectionId: 'institute-ngo-portal', tone: 'bg-emerald-50 text-emerald-900 border-emerald-200', icon: HeartHandshake },
      { label: 'AI Mentor (Paid Reports)', hint: 'AI-generated Audit, CSR & Donor Impact reports', sectionId: 'institute-ai-mentor', tone: 'bg-fuchsia-50 text-fuchsia-950 border-fuchsia-200', icon: Bot },
      { label: 'P&L & Paid Reports', hint: 'Auto income/expense graphs & official reports', sectionId: 'institute-finance-reports', tone: 'bg-indigo-50 text-indigo-900 border-indigo-200', icon: BarChart3 },
      { label: 'Cloud Storage Vault', hint: 'Images (500 MB+), Videos (2 GB+), PDFs (2 GB+)', sectionId: 'institute-cloud-storage', tone: 'bg-sky-50 text-sky-900 border-sky-200', icon: Cloud },
      { label: 'ELTNOY Marketing Services', hint: 'Instagram, FB, WhatsApp, YouTube & Google Ads', sectionId: 'institute-marketing-services', tone: 'bg-rose-50 text-rose-900 border-rose-200', icon: Megaphone },
      { label: 'ELTNOY Services Store', hint: 'Printing, CSR/ROC, Blood Camp ERP & add-ons', sectionId: 'institute-eltnoy-services', tone: 'bg-amber-50 text-amber-900 border-amber-200', icon: Store },
      { label: 'Staff Management', hint: 'Manage NGO coordinators, roles & permissions', sectionId: 'institute-staff', tone: 'bg-purple-50 text-purple-900 border-purple-200', icon: Users },
      { label: 'Document Utility', hint: 'JPG/PDF/Word converters (separate paid add-on)', sectionId: 'institute-doc-utility', tone: 'bg-slate-50 text-slate-900 border-slate-200', icon: FileText },
    ],
    highlights: [
      { title: 'Auto P&L & Paid Audit Reports', description: 'Live daily, monthly, and yearly income vs expenditure charts with one-click paid official reports.', sectionId: 'institute-finance-reports' },
      { title: 'Cloud Storage & Team Sharing', description: 'Dedicated media buckets for Images, Videos & PDFs with Monthly/Quarterly/Half-Yearly/Yearly upgrades.', sectionId: 'institute-cloud-storage' },
      { title: 'ELTNOY Marketing & Services Store', description: 'Run paid social ad campaigns and order ID cards, printing, CSR/12A/80G filings & Blood Camp ERP.', sectionId: 'institute-eltnoy-services' },
    ],
  },
  'ET-003': {
    gradient: 'from-[#0369A1] via-[#0284C7] to-[#0F172A]',
    badgeCls: 'bg-sky-400/20 text-sky-100 border-sky-300/30',
    subtitle: 'Manage OPD appointments, specialist doctors, wards & ICU beds, diagnostics lab reports, billing, and hospital website.',
    portalSectionId: 'institute-category-portal',
    portalButtonLabel: 'Open Hospital Portal',
    icon: HeartPulse,
    quickActions: [
      { label: 'Hospital Operations', hint: 'OPD, doctors, wards, ICU & lab reports', sectionId: 'institute-category-portal', tone: 'bg-sky-50 text-sky-900 border-sky-200', icon: HeartPulse },
      { label: 'My Hospital Website', hint: 'Departments, doctors & appointment booking', sectionId: 'institute-website', tone: 'bg-emerald-50 text-emerald-900 border-emerald-200', icon: Globe },
      { label: 'Billing & Wallet', hint: 'Track patient payments & settlements', sectionId: 'institute-wallet', tone: 'bg-amber-50 text-amber-900 border-amber-200', icon: Wallet },
      { label: 'Doctors & Staff', hint: 'Manage clinical & administrative access', sectionId: 'institute-staff', tone: 'bg-violet-50 text-violet-900 border-violet-200', icon: Users },
    ],
    highlights: [
      { title: 'OPD & Emergency Desk', description: 'Manage daily patient appointments, specialist schedules, and triage notices.', sectionId: 'institute-category-portal' },
      { title: 'Hospital Website & Notices', description: 'Keep doctors directory, bed availability, and health camp notices live.', sectionId: 'institute-website' },
      { title: 'NABH & Profile Compliance', description: 'Maintain clinical registration, licensing documents, and official contacts.', sectionId: 'institute-profile' },
    ],
  },
  'ET-004': {
    gradient: 'from-[#5B21B6] via-[#6D28D9] to-[#1E1B4B]',
    badgeCls: 'bg-purple-400/20 text-purple-100 border-purple-300/30',
    subtitle: 'Manage academic departments, degree programs, semester admissions, faculty, examinations, results, and campus placements.',
    portalSectionId: 'institute-category-portal',
    portalButtonLabel: 'Open College Portal',
    icon: Landmark,
    quickActions: [
      { label: 'College ERP Portal', hint: 'Departments, courses, placements & library', sectionId: 'institute-category-portal', tone: 'bg-purple-50 text-purple-900 border-purple-200', icon: Landmark },
      { label: 'Create Semester Exam', hint: 'Launch entrance or semester examinations', sectionId: 'institute-create-exam', tone: 'bg-blue-50 text-blue-900 border-blue-200', icon: PlusCircle },
      { label: 'My College Website', hint: 'Publish courses, faculty & notices', sectionId: 'institute-website', tone: 'bg-emerald-50 text-emerald-900 border-emerald-200', icon: Globe },
      { label: 'Fees & Wallet', hint: 'Review fee collections & settlements', sectionId: 'institute-wallet', tone: 'bg-amber-50 text-amber-900 border-amber-200', icon: Wallet },
    ],
    highlights: [
      { title: 'Departments & Admissions', description: 'Manage UG/PG streams, semester intake, and faculty rosters.', sectionId: 'institute-category-portal' },
      { title: 'CBT & Semester Examinations', description: 'Build question banks, issue admit cards, and publish results.', sectionId: 'institute-cbt-center' },
      { title: 'Campus Placements & Reports', description: 'Track student outcomes and export institutional analytics.', sectionId: 'institute-reports' },
    ],
  },
  'ET-005': {
    gradient: 'from-[#0B2545] via-[#1E3A8A] to-[#B45309]',
    badgeCls: 'bg-amber-400/20 text-amber-100 border-amber-300/30',
    subtitle: 'Manage RIMC, RMS & Sainik School batches, mock test series, CBT exams, study material, admissions, and your Academy website.',
    portalSectionId: 'institute-category-portal',
    portalButtonLabel: 'Open Academy Portal',
    icon: GraduationCap,
    quickActions: [
      { label: 'Academy Portal', hint: 'Courses, batches, LMS notes & fee structure', sectionId: 'institute-category-portal', tone: 'bg-amber-50 text-amber-950 border-amber-200', icon: GraduationCap },
      { label: 'Create Mock / Entrance Exam', hint: 'RIMC, RMS, Sainik School & scholarship tests', sectionId: 'institute-create-exam', tone: 'bg-blue-50 text-blue-900 border-blue-200', icon: PlusCircle },
      { label: 'Question Bank & CBT', hint: 'Upload MCQs & run timed online tests', sectionId: 'institute-question-bank', tone: 'bg-emerald-50 text-emerald-900 border-emerald-200', icon: BookOpen },
      { label: 'My Academy Website', hint: 'Hero slider, results ticker & login portals', sectionId: 'institute-website', tone: 'bg-purple-50 text-purple-900 border-purple-200', icon: Globe },
    ],
    highlights: [
      { title: 'Entrance Coaching & Batches', description: 'Organize RIMC Dehradun, RMS CET, and AISSEE Sainik School classroom & online batches.', sectionId: 'institute-category-portal' },
      { title: 'Mock Test Series & Merit Lists', description: 'Run CBT test series, auto-grade answer sheets, and publish topper results.', sectionId: 'institute-results' },
      { title: 'Online Training & Live Study', description: 'Deliver live classes, study notes, and scholarship forms in one portal.', sectionId: 'institute-training' },
    ],
  },
  'ET-006': {
    gradient: 'from-[#1E293B] via-[#334155] to-[#0F172A]',
    badgeCls: 'bg-slate-400/20 text-slate-100 border-slate-300/30',
    subtitle: 'Manage products & inventory, B2B client orders, workforce hiring interviews, employee training, and ISO compliance.',
    portalSectionId: 'institute-category-portal',
    portalButtonLabel: 'Open Industry Portal',
    icon: Factory,
    quickActions: [
      { label: 'Industry Operations', hint: 'Products, B2B orders, QA & ISO compliance', sectionId: 'institute-category-portal', tone: 'bg-slate-100 text-slate-900 border-slate-300', icon: Factory },
      { label: 'Online Interviews', hint: 'Conduct hiring & technical interviews', sectionId: 'institute-interviews', tone: 'bg-blue-50 text-blue-900 border-blue-200', icon: UserRound },
      { label: 'Employee Training', hint: 'Manage workforce upskilling & SOP modules', sectionId: 'institute-training', tone: 'bg-emerald-50 text-emerald-900 border-emerald-200', icon: Award },
      { label: 'My Company Website', hint: 'Showcase catalog, certifications & careers', sectionId: 'institute-website', tone: 'bg-amber-50 text-amber-900 border-amber-200', icon: Globe },
    ],
    highlights: [
      { title: 'Catalog & B2B Orders', description: 'Track manufacturing lines, product listings, and enterprise client orders.', sectionId: 'institute-category-portal' },
      { title: 'Hiring & Workforce Training', description: 'Run online candidate interviews and structured onboarding programs.', sectionId: 'institute-interviews' },
      { title: 'Corporate Billing & Wallet', description: 'Monitor payments, subscription plans, and financial reports.', sectionId: 'institute-wallet' },
    ],
  },
  'ET-007': {
    gradient: 'from-[#1E3A8A] via-[#1D4ED8] to-[#172554]',
    badgeCls: 'bg-blue-400/20 text-blue-100 border-blue-300/30',
    subtitle: 'Manage public welfare schemes, official tenders, recruitment examinations, circulars/GOs, and citizen grievance redressal.',
    portalSectionId: 'institute-category-portal',
    portalButtonLabel: 'Open Government Portal',
    icon: Landmark,
    quickActions: [
      { label: 'Government Portal', hint: 'Schemes, tenders, GOs & citizen grievances', sectionId: 'institute-category-portal', tone: 'bg-blue-50 text-blue-900 border-blue-200', icon: Landmark },
      { label: 'Recruitment Examinations', hint: 'Publish official exam notices & forms', sectionId: 'institute-create-exam', tone: 'bg-emerald-50 text-emerald-900 border-emerald-200', icon: ClipboardCheck },
      { label: 'Online Interviews', hint: 'Schedule panel interviews for applicants', sectionId: 'institute-interviews', tone: 'bg-violet-50 text-violet-900 border-violet-200', icon: UserRound },
      { label: 'Department Website', hint: 'Publish circulars, schemes & citizen portal', sectionId: 'institute-website', tone: 'bg-amber-50 text-amber-900 border-amber-200', icon: Globe },
    ],
    highlights: [
      { title: 'Public Schemes & Circulars', description: 'Publish official Government Orders, notices, and citizen service links.', sectionId: 'institute-category-portal' },
      { title: 'Transparent Recruitment', description: 'Manage recruitment forms, applicant verification, and panel interviews.', sectionId: 'institute-applications' },
      { title: 'Audit-Ready Reports', description: 'Download compliance reports and department analytics.', sectionId: 'institute-reports' },
    ],
  },
  'ET-008': {
    gradient: 'from-[#115E59] via-[#0F766E] to-[#0F172A]',
    badgeCls: 'bg-teal-400/20 text-teal-100 border-teal-300/30',
    subtitle: 'Manage PSU infrastructure projects, e-procurement tenders, recruitment drives, panel interviews, and statutory compliance.',
    portalSectionId: 'institute-category-portal',
    portalButtonLabel: 'Open PSU Portal',
    icon: ShieldCheck,
    quickActions: [
      { label: 'PSU Operations Portal', hint: 'Projects, e-procurement tenders & compliance', sectionId: 'institute-category-portal', tone: 'bg-teal-50 text-teal-900 border-teal-200', icon: ShieldCheck },
      { label: 'Recruitment Drives', hint: 'Publish PSU vacancies & exam forms', sectionId: 'institute-create-exam', tone: 'bg-blue-50 text-blue-900 border-blue-200', icon: Briefcase },
      { label: 'Panel Interviews', hint: 'Conduct online candidate evaluation panels', sectionId: 'institute-interviews', tone: 'bg-violet-50 text-violet-900 border-violet-200', icon: UserRound },
      { label: 'Official PSU Website', hint: 'Update tenders, annual reports & notices', sectionId: 'institute-website', tone: 'bg-amber-50 text-amber-900 border-amber-200', icon: Globe },
    ],
    highlights: [
      { title: 'E-Procurement & Projects', description: 'Manage tender notifications, operational milestones, and vendor updates.', sectionId: 'institute-category-portal' },
      { title: 'PSU Recruitment & Interviews', description: 'Handle exam listings, candidate verification, and online interviews.', sectionId: 'institute-applications' },
      { title: 'Statutory Reporting', description: 'Track financial settlements, staff roles, and governance logs.', sectionId: 'institute-reports' },
    ],
  },
};

export const CategoryDashboardOverview: React.FC<CategoryDashboardOverviewProps> = ({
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
  onOpenWallet,
}) => {
  const orgMeta = ORG_TYPE_BY_CODE[orgTypeCode] ?? ORG_TYPE_BY_CODE['ET-001'];
  const theme = CATEGORY_THEMES[orgTypeCode] ?? CATEGORY_THEMES['ET-001'];
  const HeroIcon = theme.icon;

  // Live NGO telemetry when logged in as ET-002 (NGO)
  const [ngoOverview, setNgoOverview] = useState<NgoOverviewSnapshot | null>(null);
  const [ngoCampaigns, setNgoCampaigns] = useState<NgoCampaignSnapshot[]>([]);
  const [ngoLiveMeets, setNgoLiveMeets] = useState<NgoLiveMeetSnapshot[]>([]);

  useEffect(() => {
    if (orgTypeCode !== 'ET-002') return;
    let active = true;
    void Promise.all([
      apiRequest<{ overview: NgoOverviewSnapshot }>('/api/ngo/admin/overview').catch(() => null),
      apiRequest<{ campaigns: NgoCampaignSnapshot[] }>('/api/ngo/admin/campaigns').catch(() => null),
      apiRequest<{ meetings: NgoLiveMeetSnapshot[] }>('/api/ngo/admin/live-meets').catch(() => null),
    ]).then(([ov, camp, meets]) => {
      if (!active) return;
      if (ov?.overview) setNgoOverview(ov.overview);
      if (camp?.campaigns) setNgoCampaigns(camp.campaigns);
      if (meets?.meetings) setNgoLiveMeets(meets.meetings);
    });
    return () => { active = false; };
  }, [orgTypeCode]);

  const stats = useMemo(
    () => buildInstituteDashboardStats({ summary, forms, checkins, workspaceState, checkinsState }),
    [summary, forms, checkins, workspaceState, checkinsState],
  );

  const recentForms = useMemo(
    () => (workspaceState === 'success' ? [...forms].sort((a, b) => rowTime(b) - rowTime(a)).slice(0, 5) : []),
    [forms, workspaceState],
  );

  const activeCampaignsCount = ngoCampaigns.filter((c) => c.status === 'active').length;
  const totalCampaignRaisedInr = ngoCampaigns.reduce((sum, c) => sum + (c.raisedInr || 0), 0);
  const liveMeetingsNow = ngoLiveMeets.filter((m) => m.status === 'live');

  // Category-specific 4 KPI cards
  const kpiCards = useMemo(() => {
    if (orgTypeCode === 'ET-002') {
      return [
        {
          label: 'NGO Wallet Balance',
          value: availableBalance,
          note: ngoOverview?.totalDonationsPaise
            ? `${formatInrFromPaise(ngoOverview.totalDonationsPaise)} verified donations`
            : 'Available for NGO payouts',
          icon: Wallet,
          tone: 'bg-emerald-100 text-emerald-700',
          onClick: onOpenWallet,
        },
        {
          label: 'Active Volunteers & Students',
          value: ngoOverview ? String((ngoOverview.activeVolunteers || 0) + (ngoOverview.activeStudents || 0)) : '—',
          note: ngoOverview
            ? `${ngoOverview.activeVolunteers || 0} volunteers · ${ngoOverview.activeStudents || 0} students`
            : 'Loading NGO directory…',
          icon: Users,
          tone: 'bg-sky-100 text-sky-700',
          onClick: () => onNavigateSection('institute-ngo-portal'),
        },
        {
          label: 'Live Crowdfunding',
          value: String(activeCampaignsCount),
          note: totalCampaignRaisedInr > 0
            ? `₹${totalCampaignRaisedInr.toLocaleString('en-IN')} raised across campaigns`
            : 'Launch campaigns in NGO Portal',
          icon: Sparkles,
          tone: 'bg-purple-100 text-purple-700',
          onClick: () => onNavigateSection('institute-ngo-portal'),
        },
        {
          label: 'Live Meet & Applications',
          value: liveMeetingsNow.length > 0 ? `${liveMeetingsNow.length} LIVE` : String(ngoOverview?.pendingApplications ?? '—'),
          note: liveMeetingsNow.length > 0
            ? `${liveMeetingsNow[0].title} (${liveMeetingsNow[0].roomCode})`
            : `${ngoOverview?.pendingApplications ?? 0} pending applications`,
          icon: liveMeetingsNow.length > 0 ? Radio : Heart,
          tone: liveMeetingsNow.length > 0 ? 'bg-rose-100 text-rose-700' : 'bg-amber-100 text-amber-700',
          onClick: () => onNavigateSection('institute-ngo-portal'),
        },
      ];
    }

    if (orgTypeCode === 'ET-005') {
      return [
        {
          label: 'Published Entrance / Mock Exams',
          value: stats.forms ? String(stats.forms.approved) : '—',
          note: 'Live on your Academy portal',
          icon: GraduationCap,
          tone: 'bg-amber-100 text-amber-800',
          onClick: () => onNavigateSection('institute-exam-management'),
        },
        {
          label: 'Forms Under Review',
          value: stats.forms ? String(stats.forms.pending) : '—',
          note: 'Awaiting approval',
          icon: FileText,
          tone: 'bg-blue-100 text-blue-700',
          onClick: () => onNavigateSection('institute-exam-management'),
        },
        {
          label: 'CBT & Test Check-ins',
          value: stats.checkins ? String(stats.checkins.total) : '—',
          note: `Academy ${instituteCode}`,
          icon: ClipboardCheck,
          tone: 'bg-emerald-100 text-emerald-700',
          onClick: () => onNavigateSection('institute-cbt-center'),
        },
        {
          label: 'Academy Fee Wallet',
          value: availableBalance,
          note: 'Available for withdrawal',
          icon: Wallet,
          tone: 'bg-purple-100 text-purple-700',
          onClick: onOpenWallet,
        },
      ];
    }

    if (orgTypeCode === 'ET-003' || orgTypeCode === 'ET-006') {
      return [
        {
          label: orgTypeCode === 'ET-003' ? 'Hospital ERP Hub' : 'Industry ERP Hub',
          value: 'Active',
          note: orgTypeCode === 'ET-003' ? 'OPD, Wards, Doctors & Lab' : 'Products, B2B Orders & QA',
          icon: orgTypeCode === 'ET-003' ? HeartPulse : Factory,
          tone: orgTypeCode === 'ET-003' ? 'bg-sky-100 text-sky-700' : 'bg-slate-200 text-slate-800',
          onClick: () => onNavigateSection('institute-category-portal'),
        },
        {
          label: 'Public Website',
          value: 'Live Ready',
          note: `Template: ${orgMeta.shortLabel}`,
          icon: Globe,
          tone: 'bg-emerald-100 text-emerald-700',
          onClick: () => onNavigateSection('institute-website'),
        },
        {
          label: orgTypeCode === 'ET-003' ? 'Clinical & Admin Staff' : 'HR & Online Interviews',
          value: 'Manage',
          note: orgTypeCode === 'ET-003' ? 'Assign doctor & desk roles' : 'Conduct interviews & training',
          icon: Users,
          tone: 'bg-violet-100 text-violet-700',
          onClick: () => onNavigateSection(orgTypeCode === 'ET-003' ? 'institute-staff' : 'institute-interviews'),
        },
        {
          label: 'Wallet Available',
          value: availableBalance,
          note: 'Available for withdrawal',
          icon: Wallet,
          tone: 'bg-amber-100 text-amber-700',
          onClick: onOpenWallet,
        },
      ];
    }

    // ET-007 (Government) & ET-008 (PSU)
    return [
      {
        label: 'Published Notices / Exams',
        value: stats.forms ? String(stats.forms.approved) : '—',
        note: 'Approved & live',
        icon: FileText,
        tone: 'bg-blue-100 text-blue-700',
        onClick: () => onNavigateSection('institute-exam-management'),
      },
      {
        label: 'Pending Approvals',
        value: stats.forms ? String(stats.forms.pending) : '—',
        note: 'Under Super Admin review',
        icon: ClipboardCheck,
        tone: 'bg-amber-100 text-amber-700',
        onClick: () => onNavigateSection('institute-exam-management'),
      },
      {
        label: orgTypeCode === 'ET-007' ? 'Schemes & Tenders' : 'PSU Projects & Tenders',
        value: 'Manage',
        note: `Open ${orgMeta.shortLabel} Portal`,
        icon: orgTypeCode === 'ET-007' ? Landmark : ShieldCheck,
        tone: 'bg-teal-100 text-teal-700',
        onClick: () => onNavigateSection('institute-category-portal'),
      },
      {
        label: 'Wallet Available',
        value: availableBalance,
        note: 'Available balance',
        icon: Wallet,
        tone: 'bg-purple-100 text-purple-700',
        onClick: onOpenWallet,
      },
    ];
  }, [
    orgTypeCode,
    availableBalance,
    ngoOverview,
    activeCampaignsCount,
    totalCampaignRaisedInr,
    liveMeetingsNow,
    stats,
    instituteCode,
    orgMeta.shortLabel,
    onNavigateSection,
    onOpenWallet,
  ]);

  const showExamTable = orgTypeCode === 'ET-005' || orgTypeCode === 'ET-007' || orgTypeCode === 'ET-008';

  return (
    <section id="institute-overview" className="scroll-mt-28 space-y-5">
      {/* Category Identity Hero Banner */}
      <div className={`overflow-hidden rounded-3xl bg-gradient-to-r ${theme.gradient} p-6 text-white shadow-lg`}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-black uppercase tracking-wider ${theme.badgeCls}`}>
                <HeroIcon className="h-3.5 w-3.5" />
                {orgMeta.shortLabel} · {orgMeta.code}
              </span>
              {instituteCode && (
                <span className="rounded-full bg-white/15 px-3 py-1 font-mono text-[11px] font-bold text-white/95">
                  {instituteCode}
                </span>
              )}
            </div>
            <h2 className="mt-3 text-xl font-black tracking-tight sm:text-2xl">{instituteName}</h2>
            <p className="mt-1.5 text-sm text-white/85">{theme.subtitle}</p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onNavigateSection(theme.portalSectionId)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-xs font-black text-slate-900 shadow-sm hover:bg-slate-100"
            >
              <HeroIcon className="h-4 w-4" />
              {theme.portalButtonLabel}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('institute-website')}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-xs font-extrabold text-white hover:bg-white/20"
            >
              <Globe className="h-4 w-4" />
              My Website
            </button>
          </div>
        </div>
      </div>

      {/* 4 Category-Specific Live KPI Cards */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={card.onClick}
              className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md sm:p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-wide text-slate-500">{card.label}</p>
                  <p className="mt-2 truncate text-2xl font-black tracking-tight text-eltnoy-navy-800">{card.value}</p>
                  <p className="mt-1.5 truncate text-xs text-slate-500">{card.note}</p>
                </div>
                <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${card.tone}`}>
                  <Icon className="h-5 w-5" />
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Category Quick Actions + Live Module Snapshot */}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(300px,1fr)]">
        <div className="space-y-5">
          {/* NGO Live Campaigns & Live Meet Panel */}
          {orgTypeCode === 'ET-002' && (
            <section className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="flex items-center gap-2 text-base font-extrabold text-eltnoy-navy-800">
                    <Sparkles className="h-5 w-5 text-emerald-700" /> Live NGO Operations
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">Real-time crowdfunding campaigns and host-gated Live Meet status.</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateSection('institute-ngo-portal')}
                  className="inline-flex cursor-pointer items-center gap-1 text-xs font-extrabold text-emerald-700 hover:underline"
                >
                  Manage in NGO Portal <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {liveMeetingsNow.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3">
                  <div className="flex items-center gap-2.5 text-xs font-bold text-rose-900">
                    <span className="inline-flex items-center gap-1 rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-black text-white">
                      <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" /> LIVE NOW
                    </span>
                    <span>{liveMeetingsNow[0].title}</span>
                    <span className="font-mono text-rose-700">({liveMeetingsNow[0].roomCode})</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('institute-ngo-portal')}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-[11px] font-black text-white hover:bg-rose-700"
                  >
                    <Video className="h-3.5 w-3.5" /> Control Room
                  </button>
                </div>
              )}

              {ngoCampaigns.length > 0 ? (
                <div className="mt-4 space-y-3">
                  {ngoCampaigns.slice(0, 3).map((c) => (
                    <div key={c.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                      <div className="flex items-center justify-between gap-2 text-xs font-bold">
                        <span className="truncate text-slate-900">{c.title}</span>
                        <span className="shrink-0 font-extrabold text-emerald-700">{c.percent}%</span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-emerald-100">
                        <div className="h-full rounded-full bg-gradient-to-r from-[#065F2A] to-[#16A34A]" style={{ width: `${c.percent}%` }} />
                      </div>
                      <p className="mt-1.5 text-[11px] text-slate-500">
                        ₹{c.raisedInr.toLocaleString('en-IN')} raised of ₹{c.goalInr.toLocaleString('en-IN')} · {c.supportersCount} supporters
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-xs text-slate-600">
                  No custom crowdfunding campaigns published yet. Open <strong>NGO Portal → Crowdfunding</strong> to launch your first live fundraiser.
                </p>
              )}
            </section>
          )}

          {/* Visual NGO ERP & Revenue Modules Grid (No LMS — Staff Management instead) */}
          {orgTypeCode === 'ET-002' && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-2 text-base font-extrabold text-eltnoy-navy-800">
                    <LayoutDashboard className="h-5 w-5 text-emerald-700" /> NGO ERP Modules
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">Direct access to operations, finance analytics, cloud vault, marketing, vendor services, and staff management.</p>
                </div>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {[
                  { label: 'AI Mentor Reports', sub: 'Paid AI Report Studio', sectionId: 'institute-ai-mentor', icon: Bot, cls: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200' },
                  { label: 'Members & Volunteers', sub: 'Directory & ID Cards', sectionId: 'institute-ngo-portal', icon: Users, cls: 'bg-blue-50 text-blue-700 border-blue-200' },
                  { label: 'Donations & 80G', sub: 'Wallet & Receipts', sectionId: 'institute-wallet', icon: Wallet, cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
                  { label: 'P&L & Paid Reports', sub: 'Daily / Monthly / Yearly', sectionId: 'institute-finance-reports', icon: BarChart3, cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
                  { label: 'Cloud Storage Vault', sub: 'Images · Videos · PDFs', sectionId: 'institute-cloud-storage', icon: Cloud, cls: 'bg-sky-50 text-sky-700 border-sky-200' },
                  { label: 'ELTNOY Marketing', sub: 'IG · FB · WA · YT · Ads', sectionId: 'institute-marketing-services', icon: Megaphone, cls: 'bg-rose-50 text-rose-700 border-rose-200' },
                  { label: 'ELTNOY Services Store', sub: 'Printing · CSR · Camps', sectionId: 'institute-eltnoy-services', icon: Store, cls: 'bg-amber-50 text-amber-700 border-amber-200' },
                  { label: 'Staff Management', sub: 'Roles & Coordinators', sectionId: 'institute-staff', icon: ShieldCheck, cls: 'bg-purple-50 text-purple-700 border-purple-200' },
                  { label: 'Document Utility', sub: 'JPG · PDF · Word Tools', sectionId: 'institute-doc-utility', icon: FileText, cls: 'bg-slate-100 text-slate-700 border-slate-200' },
                  { label: 'My NGO Website', sub: 'Public Portal & Live', sectionId: 'institute-website', icon: Globe, cls: 'bg-teal-50 text-teal-700 border-teal-200' },
                ].map((mod) => {
                  const ModIcon = mod.icon;
                  return (
                    <button
                      key={mod.label}
                      type="button"
                      onClick={() => (mod.sectionId === 'institute-wallet' ? onOpenWallet() : onNavigateSection(mod.sectionId))}
                      className="group flex cursor-pointer flex-col items-center rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-center transition hover:-translate-y-0.5 hover:border-emerald-300 hover:bg-white hover:shadow-sm"
                    >
                      <span className={`grid h-10 w-10 place-items-center rounded-xl border ${mod.cls}`}>
                        <ModIcon className="h-5 w-5" />
                      </span>
                      <span className="mt-2 text-xs font-extrabold text-slate-900">{mod.label}</span>
                      <span className="mt-0.5 text-[10px] font-medium text-slate-500">{mod.sub}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Exam / Recruitment Forms Table for Academy, Govt & PSU */}
          {showExamTable && (
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <div>
                  <h3 className="flex items-center gap-2 text-base font-extrabold text-eltnoy-navy-800">
                    <ClipboardCheck className="h-5 w-5 text-blue-700" />
                    {orgTypeCode === 'ET-005' ? 'Recent Academy Exams & Admission Forms' : 'Recent Recruitment & Exam Listings'}
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-500">Live status of published forms and test series.</p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateSection('institute-exam-management')}
                  className="inline-flex cursor-pointer items-center gap-1 text-xs font-extrabold text-blue-700 hover:underline"
                >
                  Manage All <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
              {recentForms.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {recentForms.map((form, idx) => (
                    <div key={String(form.id || idx)} className="flex items-center justify-between gap-3 px-5 py-3.5 text-sm">
                      <div className="min-w-0">
                        <p className="truncate font-bold text-slate-900">{String(form.title || 'Examination Form')}</p>
                        <p className="text-xs text-slate-500">{String(form.form_type || 'exam')}</p>
                      </div>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold capitalize text-slate-700">
                        {String(form.status || 'pending')}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="p-5 text-xs text-slate-600">
                  No forms submitted yet. Click <strong>Create Examination</strong> to launch your first {orgTypeCode === 'ET-005' ? 'mock test or admission exam' : 'official notification'}.
                </p>
              )}
            </section>
          )}

          {/* Category Modules Highlight */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="flex items-center gap-2 text-base font-extrabold text-eltnoy-navy-800">
              <LayoutDashboard className="h-5 w-5 text-blue-700" /> {orgMeta.shortLabel} Modules
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              {theme.highlights.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => onNavigateSection(item.sectionId)}
                  className="cursor-pointer rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-left transition hover:border-blue-300 hover:bg-blue-50/40"
                >
                  <p className="text-sm font-extrabold text-eltnoy-navy-800">{item.title}</p>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{item.description}</p>
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* Right Column: Category Quick Actions */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm h-fit">
          <h3 className="flex items-center gap-2 text-base font-extrabold text-eltnoy-navy-800">
            <CreditCard className="h-5 w-5 text-blue-700" /> Quick Actions
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">Tailored shortcuts for your {orgMeta.shortLabel} workspace.</p>
          <div className="mt-4 space-y-2.5">
            {theme.quickActions.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.label}
                  type="button"
                  onClick={() => (action.sectionId === 'institute-wallet' ? onOpenWallet() : onNavigateSection(action.sectionId))}
                  className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition hover:brightness-95 ${action.tone}`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Icon className="h-5 w-5 shrink-0" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-extrabold">{action.label}</p>
                      <p className="truncate text-[11px] opacity-80">{action.hint}</p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </button>
              );
            })}
          </div>
        </section>
      </div>
    </section>
  );
};
