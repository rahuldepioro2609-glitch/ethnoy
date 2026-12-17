import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  BookOpen,
  Bot,
  Briefcase,
  Building2,
  Calendar,
  ClipboardCheck,
  Cloud,
  CreditCard,
  Droplets,
  Factory,
  FileText,
  Globe,
  GraduationCap,
  HandHeart,
  Heart,
  HeartHandshake,
  HeartPulse,
  Image as ImageIcon,
  Landmark,
  LayoutDashboard,
  Megaphone,
  PlusCircle,
  Settings,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
  Upload,
  UserPlus,
  UserRound,
  Users,
  Utensils,
  Video,
  Wallet,
} from 'lucide-react';
import { apiRequest } from '../../api';
import { formatStorageBytes, type LmsHubPayload } from './InstituteLmsHubPanel';
import { HospitalDashboardOverview } from './HospitalDashboardOverview';
import { SchoolClassplusDashboard } from './SchoolClassplusDashboard';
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
  logoUrl?: string | null;
  forms: DashboardRow[];
  checkins: DashboardRow[];
  summary: unknown;
  workspaceState: SectionState;
  checkinsState: SectionState;
  availableBalance: string;
  onNavigateSection: (sectionId: string) => void;
  onOpenWallet: () => void;
  onOpenPublicWebsite?: () => void;
  publicWebsiteUrl?: string | null;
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
  scheduledAt?: string | null;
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

interface InstituteDashboardStatsPayload {
  totalStudents: number;
  totalTeachers: number;
  totalClasses: number;
  totalCourses: number;
  activeTests: number;
  ongoingBatches: number;
  activeTestsRule: string;
  enrollmentTrend: {
    hasData: boolean;
    months: Array<{ key: string; label: string; count: number }>;
  };
  academicProgress: {
    available: boolean;
    totalRecords: number;
    overallPercent: number | null;
    completedCount: number;
    inProgressCount: number;
    notStartedCount: number;
    completedPercent: number;
    inProgressPercent: number;
    notStartedPercent: number;
    formula: string;
  };
  todayActivities: {
    dateIst: string;
    liveClassesToday: number;
    activeTestsToday: number;
    studyMaterialsToday: number;
    checkinsToday: number;
  };
  recentNotices: Array<{
    id: string;
    title: string;
    audience: string;
    issueDate: string;
    priority: string;
  }>;
  studentPerformance: {
    available: boolean;
    reason: string;
    classes: Array<{ label: string; averagePercent: number; count?: number }>;
  };
  timezone: string;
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
      { label: 'NGO ERP Suite', hint: 'Beneficiaries, relief drives, CSR grants & ledger', sectionId: 'institute-ngo-erp', tone: 'bg-teal-50 text-teal-900 border-teal-200', icon: ClipboardCheck },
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
      { title: 'Campus Placements & Reports', description: 'Track student outcomes and export organisational analytics.', sectionId: 'institute-reports' },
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
      { label: 'Academy Portal', hint: 'Courses, batches, notes & fee structure', sectionId: 'institute-category-portal', tone: 'bg-amber-50 text-amber-950 border-amber-200', icon: GraduationCap },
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

const NGO_ERP_MODULES: Array<{
  label: string;
  sectionId: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
  color: string;
  bg: string;
}> = [
  { label: 'Member Management', sectionId: 'institute-ngo-portal', icon: Users, color: '#0284c7', bg: '#e0f2fe' },
  { label: 'Volunteer Management', sectionId: 'institute-ngo-portal', icon: HandHeart, color: '#ea580c', bg: '#ffedd5' },
  { label: 'Scholarship Management', sectionId: 'institute-launch-portal', icon: GraduationCap, color: '#7c3aed', bg: '#ede9fe' },
  { label: 'Project Management', sectionId: 'institute-ngo-erp', icon: Settings, color: '#16a34a', bg: '#dcfce7' },
  { label: 'Donation Management', sectionId: 'institute-wallet', icon: Wallet, color: '#d97706', bg: '#fef3c7' },
  { label: 'CSR Partnership', sectionId: 'institute-csr-funding', icon: HeartHandshake, color: '#2563eb', bg: '#dbeafe' },
  { label: 'Organisational Collaboration', sectionId: 'institute-ngo-portal', icon: Landmark, color: '#059669', bg: '#d1fae5' },
  { label: 'Health Camp Management', sectionId: 'institute-ngo-erp', icon: HeartPulse, color: '#16a34a', bg: '#dcfce7' },
  { label: 'Organ Donor Registration', sectionId: 'institute-ngo-erp', icon: Heart, color: '#e11d48', bg: '#ffe4e6' },
  { label: 'Sanitary Pad Distribution', sectionId: 'institute-ngo-erp', icon: Droplets, color: '#db2777', bg: '#fce7f3' },
  { label: 'Food Support & Relief', sectionId: 'institute-ngo-erp', icon: Utensils, color: '#ea580c', bg: '#ffedd5' },
  { label: 'Emergency Relief', sectionId: 'institute-ngo-erp', icon: AlertTriangle, color: '#dc2626', bg: '#fee2e2' },
  { label: 'Recruitment & Internship', sectionId: 'institute-launch-portal', icon: Briefcase, color: '#4f46e5', bg: '#e0e7ff' },
  { label: 'Certificate & ID Card', sectionId: 'institute-ngo-portal', icon: Award, color: '#ca8a04', bg: '#fef9c3' },
  { label: 'Live Meet (Virtual Events)', sectionId: 'institute-ngo-portal', icon: Video, color: '#7c3aed', bg: '#ede9fe' },
  { label: 'Live Training & Courses', sectionId: 'institute-training', icon: BookOpen, color: '#0284c7', bg: '#e0f2fe' },
  { label: 'Documents & Downloads', sectionId: 'institute-doc-utility', icon: FileText, color: '#0369a1', bg: '#e0f2fe' },
  { label: 'Cloud Storage Vault', sectionId: 'institute-cloud-storage', icon: Cloud, color: '#0ea5e9', bg: '#e0f2fe' },
  { label: 'Reports & Analytics', sectionId: 'institute-finance-reports', icon: BarChart3, color: '#16a34a', bg: '#dcfce7' },
  { label: 'Website Management', sectionId: 'institute-website', icon: Globe, color: '#2563eb', bg: '#dbeafe' },
  { label: 'Settings & Access Control', sectionId: 'institute-staff', icon: ShieldCheck, color: '#334155', bg: '#f1f5f9' },
];

export const CategoryDashboardOverview: React.FC<CategoryDashboardOverviewProps> = ({
  orgTypeCode,
  instituteName,
  instituteCode,
  logoUrl,
  forms,
  checkins,
  summary,
  workspaceState,
  checkinsState,
  availableBalance,
  onNavigateSection,
  onOpenWallet,
  onOpenPublicWebsite,
  publicWebsiteUrl,
}) => {
  const orgMeta = ORG_TYPE_BY_CODE[orgTypeCode] ?? ORG_TYPE_BY_CODE['ET-001'];
  const theme = CATEGORY_THEMES[orgTypeCode] ?? CATEGORY_THEMES['ET-001'];
  const HeroIcon = theme.icon;

  // Custom client-uploadable dashboard hero banner (persisted per organisation)
  const [customBannerUrl, setCustomBannerUrl] = useState<string | null>(null);
  const [bannerBusy, setBannerBusy] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<{ bannerUrl?: string | null }>('/api/center/dashboard-banner')
      .then((res) => {
        if (active && typeof res?.bannerUrl === 'string' && res.bannerUrl.trim()) {
          setCustomBannerUrl(res.bannerUrl.trim());
        }
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, []);

  const handleBannerUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setBannerError('Please select a JPG, PNG, or WebP banner image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setBannerError('Banner file must be under 2 MB (recommended size: 1200 × 220 px).');
      return;
    }
    setBannerError(null);
    setBannerBusy(true);
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) {
        setBannerBusy(false);
        return;
      }
      try {
        const res = await apiRequest<{ bannerUrl?: string | null }>('/api/center/dashboard-banner', {
          method: 'PUT',
          body: JSON.stringify({ bannerUrl: dataUrl }),
        });
        setCustomBannerUrl(res?.bannerUrl ?? dataUrl);
      } catch (err) {
        setBannerError(err instanceof Error ? err.message : 'Could not save banner image.');
      } finally {
        setBannerBusy(false);
      }
    };
    reader.onerror = () => {
      setBannerError('Could not read the selected image file.');
      setBannerBusy(false);
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveBanner = async () => {
    setBannerBusy(true);
    setBannerError(null);
    try {
      await apiRequest('/api/center/dashboard-banner', {
        method: 'PUT',
        body: JSON.stringify({ bannerUrl: null }),
      });
      setCustomBannerUrl(null);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Could not remove custom banner.');
    } finally {
      setBannerBusy(false);
    }
  };

  // Live NGO telemetry when logged in as ET-002 (NGO)
  const [ngoOverview, setNgoOverview] = useState<NgoOverviewSnapshot | null>(null);
  const [ngoCampaigns, setNgoCampaigns] = useState<NgoCampaignSnapshot[]>([]);
  const [ngoLiveMeets, setNgoLiveMeets] = useState<NgoLiveMeetSnapshot[]>([]);
  // Live LMS Hub & database-backed dashboard stats when logged in as School / College / Academy
  const [lmsHub, setLmsHub] = useState<LmsHubPayload | null>(null);
  const [dashboardStats, setDashboardStats] = useState<InstituteDashboardStatsPayload | null>(null);
  const [dashboardStatsLoading, setDashboardStatsLoading] = useState(false);
  const [dashboardStatsError, setDashboardStatsError] = useState<string | null>(null);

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

  useEffect(() => {
    if (!['ET-004', 'ET-005'].includes(orgTypeCode)) return;
    let active = true;
    setDashboardStatsLoading(true);
    setDashboardStatsError(null);
    void Promise.all([
      apiRequest<LmsHubPayload>('/api/center/lms-hub').catch(() => null),
      apiRequest<InstituteDashboardStatsPayload>('/api/center/dashboard-stats').catch((err) => {
        if (active) setDashboardStatsError(err instanceof Error ? err.message : 'Unable to load dashboard stats.');
        return null;
      }),
    ]).then(([hubPayload, statsPayload]) => {
      if (!active) return;
      if (hubPayload) setLmsHub(hubPayload);
      if (statsPayload) setDashboardStats(statsPayload);
      setDashboardStatsLoading(false);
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

  // ── ET-003 (Hospital) Dedicated Professional Hospital Management System Dashboard ──
  if (orgTypeCode === 'ET-003') {
    return (
      <HospitalDashboardOverview
        instituteName={instituteName}
        instituteCode={instituteCode}
        logoUrl={logoUrl}
        availableBalance={availableBalance}
        onNavigateSection={onNavigateSection}
        onOpenWallet={onOpenWallet}
        onOpenPublicWebsite={onOpenPublicWebsite}
      />
    );
  }

  // ── ET-001 (School) Dedicated Classplus-Style App Dashboard ──
  if (orgTypeCode === 'ET-001') {
    return (
      <SchoolClassplusDashboard
        instituteName={instituteName}
        instituteCode={instituteCode}
        logoUrl={logoUrl}
        availableBalance={availableBalance}
        onNavigateSection={onNavigateSection}
        onOpenWallet={onOpenWallet}
        onOpenPublicWebsite={onOpenPublicWebsite}
        publicWebsiteUrl={publicWebsiteUrl}
      />
    );
  }

  // ── ET-004 (College), ET-005 (Academy) Database-Backed Dashboard ──
  if (orgTypeCode === 'ET-004' || orgTypeCode === 'ET-005') {
    const totalStudents = dashboardStats?.totalStudents ?? 0;
    const totalTeachers = dashboardStats?.totalTeachers ?? 0;
    const totalClasses = dashboardStats?.totalClasses ?? 0;
    const totalCourses = dashboardStats?.totalCourses ?? 0;
    const activeTests = dashboardStats?.activeTests ?? 0;
    const ongoingBatches = dashboardStats?.ongoingBatches ?? 0;

    const enrollmentMonths = dashboardStats?.enrollmentTrend.months ?? [];
    const enrollmentHasData = Boolean(dashboardStats?.enrollmentTrend.hasData);
    const enrollmentMax = Math.max(1, ...enrollmentMonths.map((m) => m.count));

    const academicProgress = dashboardStats?.academicProgress;
    const donutCircumference = 2 * Math.PI * 36;
    const completedDash = academicProgress?.available ? (academicProgress.completedPercent / 100) * donutCircumference : 0;
    const inProgressDash = academicProgress?.available ? (academicProgress.inProgressPercent / 100) * donutCircumference : 0;
    const notStartedDash = academicProgress?.available ? (academicProgress.notStartedPercent / 100) * donutCircumference : 0;

    const todayActivities = dashboardStats?.todayActivities;
    const recentNotices = dashboardStats?.recentNotices ?? [];
    const studentPerformance = dashboardStats?.studentPerformance;

    const instKpis = [
      {
        label: 'Total Students',
        value: dashboardStatsLoading && !dashboardStats ? '—' : totalStudents.toLocaleString('en-IN'),
        trend: totalStudents > 0 ? 'Active ERP roster' : 'No students added yet',
        trendClass: totalStudents > 0 ? 'text-emerald-600' : 'text-slate-500',
        circleBg: 'bg-sky-100 text-sky-600',
        icon: Users,
        onClick: () => onNavigateSection('institute-category-portal'),
      },
      {
        label: 'Total Teachers',
        value: dashboardStatsLoading && !dashboardStats ? '—' : totalTeachers.toLocaleString('en-IN'),
        trend: totalTeachers > 0 ? 'Active faculty & staff' : 'No teachers added yet',
        trendClass: totalTeachers > 0 ? 'text-emerald-600' : 'text-slate-500',
        circleBg: 'bg-amber-100 text-amber-700',
        icon: UserRound,
        onClick: () => onNavigateSection('institute-staff'),
      },
      {
        label: 'Total Classes',
        value: dashboardStatsLoading && !dashboardStats ? '—' : totalClasses.toLocaleString('en-IN'),
        trend: `${lmsHub?.liveClasses.length ?? 0} live · ${lmsHub?.recordedVideos.length ?? 0} rec`,
        trendClass: 'text-slate-500',
        circleBg: 'bg-purple-100 text-purple-600',
        icon: BookOpen,
        onClick: () => onNavigateSection('institute-category-portal'),
      },
      {
        label: 'Total Courses',
        value: dashboardStatsLoading && !dashboardStats ? '—' : totalCourses.toLocaleString('en-IN'),
        trend: totalCourses > 0 ? 'LMS courses active' : 'No courses created yet',
        trendClass: totalCourses > 0 ? 'text-emerald-600' : 'text-slate-500',
        circleBg: 'bg-violet-100 text-violet-600',
        icon: Video,
        onClick: () => onNavigateSection('institute-live-eclass'),
      },
      {
        label: 'Active Tests',
        value: dashboardStatsLoading && !dashboardStats ? '—' : activeTests.toLocaleString('en-IN'),
        trend: activeTests > 0 ? 'Published / Approved' : 'No active tests',
        trendClass: activeTests > 0 ? 'text-emerald-600' : 'text-slate-500',
        circleBg: 'bg-orange-100 text-orange-600',
        icon: ClipboardCheck,
        onClick: () => onNavigateSection('institute-live-eclass'),
      },
      {
        label: 'Ongoing Batches',
        value: dashboardStatsLoading && !dashboardStats ? '—' : ongoingBatches.toLocaleString('en-IN'),
        trend: ongoingBatches > 0 ? 'Active batches' : 'No active batches',
        trendClass: ongoingBatches > 0 ? 'text-emerald-600' : 'text-slate-500',
        circleBg: 'bg-emerald-100 text-emerald-600',
        icon: GraduationCap,
        onClick: () => onNavigateSection('institute-category-portal'),
      },
    ];

    const quickActionTiles = [
      { label: 'Add Student', bg: 'bg-sky-50 hover:bg-sky-100/80 border-sky-100', iconColor: 'text-sky-600', icon: UserPlus, onClick: () => onNavigateSection('institute-category-portal') },
      { label: 'Add Teacher', bg: 'bg-violet-50 hover:bg-violet-100/80 border-violet-100', iconColor: 'text-violet-600', icon: Users, onClick: () => onNavigateSection('institute-staff') },
      { label: 'Create Class', bg: 'bg-emerald-50 hover:bg-emerald-100/80 border-emerald-100', iconColor: 'text-emerald-600', icon: BookOpen, onClick: () => onNavigateSection('institute-live-eclass') },
      { label: 'Upload Material', bg: 'bg-amber-50 hover:bg-amber-100/80 border-amber-100', iconColor: 'text-amber-600', icon: Upload, onClick: () => onNavigateSection('institute-live-eclass') },
      { label: 'Create Test', bg: 'bg-rose-50 hover:bg-rose-100/80 border-rose-100', iconColor: 'text-rose-600', icon: ClipboardCheck, onClick: () => onNavigateSection('institute-live-eclass') },
      { label: 'Send Notice', bg: 'bg-blue-50 hover:bg-blue-100/80 border-blue-100', iconColor: 'text-blue-600', icon: Megaphone, onClick: () => onNavigateSection('institute-category-portal') },
    ];

    const moduleTiles = [
      { label: 'Live Classes', icon: Video, iconColor: 'text-rose-500 bg-rose-50', sectionId: 'institute-live-eclass' },
      { label: 'Recorded Classes', icon: Video, iconColor: 'text-purple-600 bg-purple-50', sectionId: 'institute-live-eclass' },
      { label: 'Digital Library', icon: BookOpen, iconColor: 'text-sky-600 bg-sky-50', sectionId: 'institute-live-eclass' },
      { label: 'Homework', icon: FileText, iconColor: 'text-emerald-600 bg-emerald-50', sectionId: 'institute-live-eclass' },
      { label: 'Assignment', icon: ClipboardCheck, iconColor: 'text-amber-600 bg-amber-50', sectionId: 'institute-live-eclass' },
      { label: 'Question Bank', icon: FileText, iconColor: 'text-blue-600 bg-blue-50', sectionId: 'institute-question-bank' },
      { label: 'Test Series', icon: Award, iconColor: 'text-amber-500 bg-amber-50', sectionId: 'institute-live-eclass' },
      { label: 'Attendance', icon: Calendar, iconColor: 'text-indigo-600 bg-indigo-50', sectionId: 'institute-attendance' },
      { label: 'Results', icon: BarChart3, iconColor: 'text-teal-600 bg-teal-50', sectionId: 'institute-results' },
      { label: 'Analytics', icon: Sparkles, iconColor: 'text-pink-600 bg-pink-50', sectionId: 'institute-reports' },
    ];

    const storage = lmsHub?.storage;

    return (
      <section id="institute-overview" className="scroll-mt-28 space-y-4">
        {/* 1. Welcome Hero Banner (Classplus / ELTNOY School LMS) */}
        <div
          className="relative overflow-hidden rounded-2xl border border-[#cfe0ff] px-6 py-5 shadow-xs"
          style={{ background: 'linear-gradient(95deg, #e8f1ff 0%, #f4f8ff 52%, #dbeafe 100%)' }}
        >
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt={instituteName}
                  className="h-14 w-14 shrink-0 rounded-2xl border border-white bg-white object-contain p-1.5 shadow-xs"
                />
              ) : (
                <div className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-[#2563eb] to-[#1e40af] text-white shadow-sm">
                  <GraduationCap className="h-7 w-7" />
                </div>
              )}
              <div className="min-w-0">
                <h2 className="truncate text-xl font-black tracking-tight text-[#0f172a] sm:text-2xl">
                  Welcome, {instituteName} 👋
                </h2>
                <p className="mt-0.5 text-xs font-medium text-slate-600 sm:text-sm">
                  Manage your institute&apos;s complete learning ecosystem from one place.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigateSection('institute-live-eclass')}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#2563eb] px-4 py-2 text-xs font-black text-white shadow-xs transition hover:bg-[#1d4ed8]"
              >
                <Video className="h-4 w-4" />
                Go Live (YouTube / Zoom / OBS)
              </button>
              <button
                type="button"
                onClick={() => onNavigateSection('institute-category-portal')}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-blue-200 bg-white px-3.5 py-2 text-xs font-extrabold text-[#1e3a8a] shadow-2xs transition hover:bg-blue-50"
              >
                Open {orgMeta.shortLabel} ERP
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {dashboardStatsError && (
          <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900">
            Live dashboard statistics could not be refreshed: {dashboardStatsError}
          </div>
        )}

        {/* 2. 6 Clean White KPI Cards with Soft Pastel Circular Icon Badges */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-6">
          {instKpis.map((kpi) => {
            const Icon = kpi.icon;
            return (
              <button
                key={kpi.label}
                type="button"
                onClick={kpi.onClick}
                className="flex cursor-pointer items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-md"
              >
                <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${kpi.circleBg}`}>
                  <Icon className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-lg font-black leading-tight text-[#0f172a] sm:text-xl">{kpi.value}</p>
                  <p className="truncate text-[11px] font-bold text-slate-600">{kpi.label}</p>
                  <p className={`mt-0.5 truncate text-[10px] font-extrabold ${kpi.trendClass}`}>{kpi.trend}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* 2b. Compact 50 GB Free (1 Year) Cloud Storage Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-100 bg-white px-4 py-3 shadow-xs">
          <div className="flex items-center gap-3 min-w-0">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600">
              <Cloud className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-[#0f172a]">
                50 GB Free Server Storage (1 Year) — Videos + PDFs Counted
              </p>
              <p className="text-[11px] text-slate-600">
                {storage
                  ? `Used ${formatStorageBytes(storage.usedBytes)} of ${formatStorageBytes(storage.totalQuotaBytes)} (Videos ${formatStorageBytes(storage.videoBytes)} · PDFs ${formatStorageBytes(storage.pdfBytes)}) · YouTube Unlisted = 0 B`
                  : 'YouTube Unlisted videos use 0 B · Upload videos & PDFs up to 50 GB free for 1 year, upgrade anytime.'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {storage && (
              <div className="hidden sm:block w-36 h-2 overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full rounded-full bg-indigo-600"
                  style={{ width: `${Math.min(100, Math.max(0, storage.usagePercent))}%` }}
                />
              </div>
            )}
            <button
              type="button"
              onClick={() => onNavigateSection('institute-live-eclass')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-50 px-3 py-1.5 text-xs font-extrabold text-indigo-700 hover:bg-indigo-100"
            >
              Manage / Buy Storage →
            </button>
          </div>
        </div>

        {/* 3. Middle 3-Card Analytics Row (Enrollment Trend + Academic Progress + Today's Activities) */}
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Student Enrollment Trend */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs lg:col-span-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-black text-[#0f172a]">
                <BarChart3 className="h-4 w-4 text-blue-600" />
                Student Enrollment Trend
              </h3>
              <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-bold text-slate-600">
                Last 6 Months
              </span>
            </div>
            <div className="mt-3">
              {enrollmentHasData && enrollmentMonths.length > 0 ? (
                <svg viewBox="0 0 360 150" className="h-36 w-full" role="img" aria-label="Student Enrollment Trend">
                  <defs>
                    <linearGradient id="eltnoyEnrollArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#6366f1" stopOpacity="0.35" />
                      <stop offset="100%" stopColor="#6366f1" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  {[30, 60, 90, 120].map((y) => (
                    <line key={y} x1="18" y1={y} x2="344" y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
                  ))}
                  {(() => {
                    const pts = enrollmentMonths.map((m, idx) => {
                      const x = enrollmentMonths.length === 1 ? 180 : 28 + (idx * (308 / (enrollmentMonths.length - 1)));
                      const y = 120 - Math.round((m.count / enrollmentMax) * 86);
                      return { x, y, ...m };
                    });
                    const polyPoints = pts.map((p) => `${p.x},${p.y}`).join(' ');
                    const areaPath = `M${pts[0].x},${pts[0].y} ` + pts.slice(1).map((p) => `L${p.x},${p.y}`).join(' ') + ` L${pts[pts.length - 1].x},124 L${pts[0].x},124 Z`;
                    return (
                      <>
                        <path d={areaPath} fill="url(#eltnoyEnrollArea)" />
                        <polyline
                          fill="none"
                          stroke="#4f46e5"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={polyPoints}
                        />
                        {pts.map((p) => (
                          <g key={p.key}>
                            <circle cx={p.x} cy={p.y} r="4" fill="#4f46e5" stroke="#ffffff" strokeWidth="1.5" />
                            <text x={p.x} y={Math.max(14, p.y - 8)} textAnchor="middle" fontSize="9" fontWeight="800" fill="#334155">
                              {p.count}
                            </text>
                            <text x={p.x} y="142" textAnchor="middle" fontSize="10" fontWeight="700" fill="#64748b">
                              {p.label}
                            </text>
                          </g>
                        ))}
                      </>
                    );
                  })()}
                </svg>
              ) : (
                <div className="flex h-36 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center">
                  <p className="text-xs font-extrabold text-slate-700">No student enrollments recorded in the last 6 months</p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Add student admissions in School ERP to populate the monthly enrollment graph.
                  </p>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('institute-category-portal')}
                    className="mt-2 cursor-pointer text-[11px] font-extrabold text-blue-600 hover:underline"
                  >
                    Add First Student →
                  </button>
                </div>
              )}
            </div>
          </section>

          {/* Academic Progress Donut */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs lg:col-span-3">
            <h3 className="flex items-center gap-2 text-sm font-black text-[#0f172a]">
              <GraduationCap className="h-4 w-4 text-blue-600" />
              Academic Progress
            </h3>
            {academicProgress?.available ? (
              <div className="mt-3">
                <div className="flex items-center justify-center gap-4">
                  <div className="relative h-28 w-28 shrink-0">
                    <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                      <circle cx="50" cy="50" r="36" fill="none" stroke="#f1f5f9" strokeWidth="12" />
                      <circle cx="50" cy="50" r="36" fill="none" stroke="#10b981" strokeWidth="12" strokeDasharray={`${completedDash} ${donutCircumference}`} strokeDashoffset="0" />
                      <circle cx="50" cy="50" r="36" fill="none" stroke="#f59e0b" strokeWidth="12" strokeDasharray={`${inProgressDash} ${donutCircumference}`} strokeDashoffset={-completedDash} />
                      <circle cx="50" cy="50" r="36" fill="none" stroke="#ef4444" strokeWidth="12" strokeDasharray={`${notStartedDash} ${donutCircumference}`} strokeDashoffset={-(completedDash + inProgressDash)} />
                    </svg>
                    <div className="absolute inset-0 flex flex-col items-center justify-center">
                      <span className="text-lg font-black text-[#0f172a]">{academicProgress.overallPercent}%</span>
                      <span className="text-[10px] font-bold text-slate-500">Overall</span>
                    </div>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                      <span className="text-slate-600">Completed</span>
                      <span className="font-extrabold text-slate-900">{academicProgress.completedPercent}%</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                      <span className="text-slate-600">In Progress</span>
                      <span className="font-extrabold text-slate-900">{academicProgress.inProgressPercent}%</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="h-2.5 w-2.5 rounded-full bg-rose-500" />
                      <span className="text-slate-600">Not Started</span>
                      <span className="font-extrabold text-slate-900">{academicProgress.notStartedPercent}%</span>
                    </div>
                  </div>
                </div>
                <p className="mt-2 text-[10px] text-slate-500">Based on {academicProgress.totalRecords} LMS course/assignment records.</p>
              </div>
            ) : (
              <div className="mt-3 flex h-32 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-3 text-center">
                <span className="text-lg font-black text-slate-400">0%</span>
                <p className="mt-1 text-[11px] font-bold text-slate-600">No academic progress records yet</p>
                <p className="mt-0.5 text-[10px] text-slate-500">Add LMS courses or assignments to calculate completion progress.</p>
              </div>
            )}
          </section>

          {/* Today's Activities (IST-filtered) */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs lg:col-span-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-2 text-sm font-black text-[#0f172a]">
                <Calendar className="h-4 w-4 text-blue-600" />
                Today&apos;s Activities
              </h3>
              {todayActivities?.dateIst && (
                <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                  {todayActivities.dateIst} IST
                </span>
              )}
            </div>
            <div className="mt-3 space-y-2">
              {[
                { label: `${todayActivities?.liveClassesToday ?? 0} Live Classes Scheduled Today`, bg: 'bg-emerald-50/80', dot: 'bg-emerald-500 text-white', icon: Video, sec: 'institute-live-eclass' },
                { label: `${todayActivities?.activeTestsToday ?? 0} Tests / Exams Created Today`, bg: 'bg-purple-50/80', dot: 'bg-purple-500 text-white', icon: ClipboardCheck, sec: 'institute-live-eclass' },
                { label: `${todayActivities?.studyMaterialsToday ?? 0} Study PDFs & Homework Today`, bg: 'bg-amber-50/80', dot: 'bg-amber-500 text-white', icon: FileText, sec: 'institute-live-eclass' },
                { label: `${todayActivities?.checkinsToday ?? 0} Exam Check-ins Logged Today`, bg: 'bg-sky-50/80', dot: 'bg-sky-500 text-white', icon: Users, sec: 'institute-checkins' },
              ].map((act) => {
                const ActIcon = act.icon;
                return (
                  <button
                    key={act.label}
                    type="button"
                    onClick={() => onNavigateSection(act.sec)}
                    className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left transition hover:brightness-95 ${act.bg}`}
                  >
                    <span className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${act.dot}`}>
                      <ActIcon className="h-3.5 w-3.5" />
                    </span>
                    <span className="truncate text-xs font-extrabold text-slate-800">{act.label}</span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* 4. Quick Actions + Recent Notices Row */}
        <div className="grid gap-4 lg:grid-cols-12">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs lg:col-span-7">
            <h3 className="flex items-center gap-2 text-sm font-black text-[#0f172a]">
              <Sparkles className="h-4 w-4 text-blue-600" />
              Quick Actions
            </h3>
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
              {quickActionTiles.map((tile) => {
                const Icon = tile.icon;
                return (
                  <button
                    key={tile.label}
                    type="button"
                    onClick={tile.onClick}
                    className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border px-2 py-3.5 text-center transition hover:-translate-y-0.5 ${tile.bg}`}
                  >
                    <Icon className={`h-6 w-6 ${tile.iconColor}`} />
                    <span className="text-[11px] font-extrabold leading-tight text-slate-800">{tile.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs lg:col-span-5">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-black text-[#0f172a]">
                <Megaphone className="h-4 w-4 text-blue-600" />
                Recent Notices
              </h3>
              <button
                type="button"
                onClick={() => onNavigateSection('institute-category-portal')}
                className="cursor-pointer text-xs font-extrabold text-blue-600 hover:underline"
              >
                View All →
              </button>
            </div>
            <div className="mt-3 space-y-2">
              {recentNotices.length > 0 ? (
                recentNotices.map((n) => (
                  <div
                    key={n.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${n.priority === 'high' ? 'bg-rose-500' : 'bg-blue-500'}`} />
                      <p className="truncate text-xs font-bold text-slate-800">{n.title}</p>
                    </div>
                    <span className="shrink-0 text-[11px] font-semibold text-slate-500">{n.issueDate || 'Published'}</span>
                  </div>
                ))
              ) : (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-5 text-center">
                  <p className="text-xs font-bold text-slate-600">No notices published yet</p>
                  <p className="mt-1 text-[11px] text-slate-500">Publish circulars or announcements from the School ERP Notice Board.</p>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* 5. Bottom Row: Module Overview (10 Tiles) + Student Performance Bar Chart */}
        <div className="grid gap-4 lg:grid-cols-12">
          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs lg:col-span-6">
            <h3 className="flex items-center gap-2 text-sm font-black text-[#0f172a]">
              <LayoutDashboard className="h-4 w-4 text-blue-600" />
              Module Overview
            </h3>
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
              {moduleTiles.map((mod) => {
                const Icon = mod.icon;
                return (
                  <button
                    key={mod.label}
                    type="button"
                    onClick={() => onNavigateSection(mod.sectionId)}
                    className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-slate-200/80 bg-slate-50/50 px-2 py-3 text-center transition hover:-translate-y-0.5 hover:border-blue-200 hover:bg-white hover:shadow-xs"
                  >
                    <span className={`grid h-9 w-9 place-items-center rounded-xl ${mod.iconColor}`}>
                      <Icon className="h-4.5 w-4.5" />
                    </span>
                    <span className="text-[11px] font-extrabold text-slate-800">{mod.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs lg:col-span-6">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-black text-[#0f172a]">
                <BarChart3 className="h-4 w-4 text-blue-600" />
                Student Performance <span className="font-semibold text-slate-500">(Class-wise Average)</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigateSection('institute-results')}
                className="cursor-pointer text-xs font-extrabold text-blue-600 hover:underline"
              >
                View Report →
              </button>
            </div>
            {studentPerformance?.available && studentPerformance.classes.length > 0 ? (
              <div className="mt-4 flex h-40 items-end justify-between gap-2 px-2">
                {studentPerformance.classes.map((bar) => (
                  <div key={bar.label} className="flex flex-1 flex-col items-center gap-1">
                    <span className="text-[10px] font-extrabold text-slate-700">{bar.averagePercent}%</span>
                    <div className="flex h-28 w-full items-end justify-center">
                      <div
                        className="w-full max-w-[36px] rounded-t-lg bg-gradient-to-t from-blue-600 to-sky-400 transition-all"
                        style={{ height: `${Math.min(100, Math.max(4, bar.averagePercent))}%` }}
                      />
                    </div>
                    <span className="truncate text-[10px] font-bold text-slate-500">{bar.label}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-4 flex h-40 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 text-center">
                <p className="text-xs font-extrabold text-slate-700">Class-wise performance data not yet available</p>
                <p className="mt-1 max-w-md text-[11px] text-slate-500">
                  {studentPerformance?.reason || 'Class-wise average marks will appear once students are mapped to classes and graded results are published.'}
                </p>
              </div>
            )}
          </section>
        </div>
      </section>
    );
  }

  // ── ET-002 (NGO) Final-Touch Redesigned Dashboard Layout (Classplus-Inspired Polish) ──
  if (orgTypeCode === 'ET-002') {
    const totalMembers = (ngoOverview?.activeStudents || 0) + (ngoOverview?.activeVolunteers || 0);
    const totalDonationsDisplay = ngoOverview?.totalDonationsPaise && ngoOverview.totalDonationsPaise > 0
      ? formatInrFromPaise(ngoOverview.totalDonationsPaise)
      : totalCampaignRaisedInr > 0
        ? `₹${totalCampaignRaisedInr.toLocaleString('en-IN')}`
        : availableBalance;

    const completedCount = ngoCampaigns.filter((c) => c.status === 'completed' || c.percent >= 100).length;
    const ongoingCount = ngoCampaigns.filter((c) => c.status === 'active' && c.percent < 100).length;
    const planningCount = ngoCampaigns.filter((c) => c.status === 'draft' || c.status === 'planning').length;
    const onHoldCount = ngoCampaigns.filter((c) => c.status === 'paused' || c.status === 'closed').length;
    const totalProjects = ngoCampaigns.length;

    const donutSegments = (() => {
      const counts = totalProjects > 0
        ? [
            { label: 'Completed', value: completedCount, color: '#16a34a' },
            { label: 'Ongoing', value: ongoingCount, color: '#0284c7' },
            { label: 'Planning', value: planningCount, color: '#f59e0b' },
            { label: 'On Hold', value: onHoldCount, color: '#7c3aed' },
          ]
        : [
            { label: 'Completed', value: 0, color: '#16a34a' },
            { label: 'Ongoing', value: 0, color: '#0284c7' },
            { label: 'Planning', value: 0, color: '#f59e0b' },
            { label: 'On Hold', value: 0, color: '#7c3aed' },
          ];
      const radius = 38;
      const circumference = 2 * Math.PI * radius;
      let offset = 0;
      return counts.map((seg) => {
        const fraction = totalProjects > 0 ? seg.value / totalProjects : 0.25;
        const dash = fraction * circumference;
        const item = { ...seg, dash, gap: circumference - dash, offset };
        offset += dash;
        return item;
      });
    })();

    const ngoKpis = [
      {
        label: 'Total Members',
        value: ngoOverview ? totalMembers.toLocaleString('en-IN') : '—',
        trend: `${ngoOverview?.activeStudents ?? 0} students · ${ngoOverview?.activeVolunteers ?? 0} volunteers`,
        gradient: 'linear-gradient(135deg, #6d28d9 0%, #4c1d95 100%)',
        icon: Users,
        onClick: () => onNavigateSection('institute-ngo-portal'),
      },
      {
        label: 'Volunteers',
        value: ngoOverview ? (ngoOverview.activeVolunteers || 0).toLocaleString('en-IN') : '—',
        trend: 'Active field network',
        gradient: 'linear-gradient(135deg, #16a34a 0%, #15803d 100%)',
        icon: HandHeart,
        onClick: () => onNavigateSection('institute-ngo-portal'),
      },
      {
        label: 'Scholarship Applications',
        value: ngoOverview ? (ngoOverview.totalApplications || 0).toLocaleString('en-IN') : '—',
        trend: `${ngoOverview?.pendingApplications ?? 0} pending review`,
        gradient: 'linear-gradient(135deg, #f59e0b 0%, #ea580c 100%)',
        icon: GraduationCap,
        onClick: () => onNavigateSection('institute-ngo-portal'),
      },
      {
        label: 'Total Donations',
        value: totalDonationsDisplay,
        trend: `${ngoOverview?.verifiedDonationsCount ?? 0} verified 80G receipts`,
        gradient: 'linear-gradient(135deg, #0ea5e9 0%, #1d4ed8 100%)',
        icon: Heart,
        onClick: onOpenWallet,
      },
      {
        label: 'Active Projects',
        value: String(activeCampaignsCount || totalProjects),
        trend: totalProjects > 0 ? `${totalProjects} total campaigns` : 'Launch in NGO Portal',
        gradient: 'linear-gradient(135deg, #ec4899 0%, #be185d 100%)',
        icon: Calendar,
        onClick: () => onNavigateSection('institute-ngo-portal'),
      },
      {
        label: 'CSR & Partners',
        value: ngoOverview ? String(ngoOverview.openEnquiries || 0) : '—',
        trend: 'Apply CSR Funding Hub',
        gradient: 'linear-gradient(135deg, #4f46e5 0%, #312e81 100%)',
        icon: HeartHandshake,
        onClick: () => onNavigateSection('institute-csr-funding'),
      },
    ];

    const quickActionTiles = [
      { label: 'Register Member', gradient: 'linear-gradient(135deg, #16a34a 0%, #15803d 100%)', icon: UserPlus, onClick: () => onNavigateSection('institute-ngo-portal') },
      { label: 'Launch Scholarship', gradient: 'linear-gradient(135deg, #0ea5e9 0%, #2563eb 100%)', icon: GraduationCap, onClick: () => onNavigateSection('institute-launch-portal') },
      { label: 'Add Project', gradient: 'linear-gradient(135deg, #f59e0b 0%, #ea580c 100%)', icon: PlusCircle, onClick: () => onNavigateSection('institute-ngo-portal') },
      { label: 'Record Donation', gradient: 'linear-gradient(135deg, #9333ea 0%, #6d28d9 100%)', icon: Heart, onClick: onOpenWallet },
      { label: 'Create Event', gradient: 'linear-gradient(135deg, #ec4899 0%, #e11d48 100%)', icon: Calendar, onClick: () => onNavigateSection('institute-ngo-portal') },
      { label: 'Live Meet', gradient: 'linear-gradient(135deg, #0284c7 0%, #1d4ed8 100%)', icon: Video, onClick: () => onNavigateSection('institute-ngo-portal') },
    ];

    const recentApplicationRows = [
      { label: 'Total Applications', count: ngoOverview?.totalApplications ?? 0, icon: GraduationCap, color: '#2563eb' },
      { label: 'Pending Review', count: ngoOverview?.pendingApplications ?? 0, icon: ClipboardCheck, color: '#ea580c' },
      { label: 'Active Volunteers', count: ngoOverview?.activeVolunteers ?? 0, icon: HandHeart, color: '#16a34a' },
      { label: 'Active Students', count: ngoOverview?.activeStudents ?? 0, icon: Users, color: '#7c3aed' },
      { label: 'CSR & Enquiries', count: ngoOverview?.openEnquiries ?? 0, icon: HeartHandshake, color: '#0284c7' },
    ];

    const noticeItems = [
      ...liveMeetingsNow.map((m) => `Live Now: ${m.title} (Room ${m.roomCode})`),
      ...ngoCampaigns.slice(0, 3).map((c) => `${c.title} — ${c.percent}% funded (₹${c.raisedInr.toLocaleString('en-IN')})`),
      'CSR Funding Application Portal active (9-Step Common Form)',
      '80G Donation Receipts & Auto P&L Reports ready in Finance Hub',
    ].slice(0, 5);

    const upcomingEvents = ngoLiveMeets.length > 0
      ? ngoLiveMeets.slice(0, 4).map((m) => ({
          title: m.title,
          date: m.status === 'live'
            ? 'LIVE NOW'
            : m.scheduledAt
              ? new Date(m.scheduledAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
              : 'Scheduled',
          isLive: m.status === 'live',
        }))
      : [
          { title: 'Community Health & Awareness Camp', date: 'Schedule in Portal', isLive: false },
          { title: 'Scholarship & Student Orientation', date: 'Schedule in Portal', isLive: false },
          { title: 'Volunteer Training (Live Meet)', date: 'Host Live Meet', isLive: false },
          { title: 'CSR Partnership Review', date: 'Apply in CSR Hub', isLive: false },
        ];

    return (
      <section id="institute-overview" className="scroll-mt-28 space-y-4">
        {/* 1. Client-Uploadable Organisation Hero Banner (shows custom uploaded banner or default) */}
        <div className="overflow-hidden rounded-2xl border border-[#bae6fd] bg-white shadow-sm">
          {customBannerUrl ? (
            <div className="relative w-full bg-slate-100">
              <img
                src={customBannerUrl}
                alt={`${instituteName} Dashboard Banner`}
                className="block w-full aspect-[1200/220] max-h-[220px] object-cover"
              />
            </div>
          ) : (
            <div
              className="relative overflow-hidden px-5 py-4 sm:px-6 sm:py-5"
              style={{
                background: 'linear-gradient(105deg, #f0f9ff 0%, #ffffff 48%, #dcfce7 100%)',
              }}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full opacity-30"
                style={{ background: 'radial-gradient(circle, #22c55e 0%, transparent 70%)' }}
              />
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  {logoUrl ? (
                    <img
                      src={logoUrl}
                      alt={instituteName}
                      className="h-14 w-14 shrink-0 rounded-2xl border border-[#e2e8f0] bg-white object-contain p-1.5 shadow-xs sm:h-16 sm:w-16"
                    />
                  ) : (
                    <div
                      className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-white shadow-sm sm:h-16 sm:w-16"
                      style={{ background: 'linear-gradient(135deg, #16a34a 0%, #0284c7 100%)' }}
                    >
                      <HeartHandshake className="h-8 w-8" />
                    </div>
                  )}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-xl font-black tracking-tight text-[#0b2545] sm:text-2xl">
                        {instituteName}
                      </h2>
                      {instituteCode && (
                        <span className="rounded-full bg-[#e0f2fe] px-2.5 py-0.5 font-mono text-[11px] font-extrabold text-[#0369a1]">
                          {instituteCode}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs font-bold text-[#1e3a8a] sm:text-[13px]">
                      Education &nbsp;|&nbsp; Health &nbsp;|&nbsp; Women Empowerment &nbsp;|&nbsp; Child Welfare &nbsp;|&nbsp; Rural Development &nbsp;|&nbsp; Social Welfare
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigateSection('institute-ngo-portal')}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-black text-white shadow-sm transition hover:brightness-110"
                    style={{ background: 'linear-gradient(135deg, #0ea5e9 0%, #1d4ed8 100%)' }}
                  >
                    <HeartHandshake className="h-4 w-4" />
                    Open NGO Portal
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => (onOpenPublicWebsite ? onOpenPublicWebsite() : onNavigateSection('institute-website'))}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#0b3d91]/25 bg-white px-3.5 py-2 text-xs font-extrabold text-[#0b3d91] shadow-xs transition hover:bg-[#f0f9ff]"
                  >
                    <Globe className="h-4 w-4" />
                    Public Website
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Banner Size Guide & Upload Bar directly below the banner */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/90 px-4 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-slate-600">
              <ImageIcon className="h-3.5 w-3.5 shrink-0 text-[#0284c7]" />
              <span className="font-bold text-slate-800">Dashboard Banner Size:</span>
              <span className="rounded-md bg-[#e0f2fe] px-2 py-0.5 font-mono text-[11px] font-extrabold text-[#0369a1]">1200 × 220 px</span>
              <span className="text-[11px] text-slate-500">(PNG / JPG / WebP · Max 2 MB)</span>
            </div>
            <div className="flex items-center gap-2">
              <label
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-extrabold text-white shadow-2xs transition hover:brightness-110 ${bannerBusy ? 'opacity-60 pointer-events-none' : ''}`}
                style={{ background: 'linear-gradient(135deg, #0ea5e9 0%, #1d4ed8 100%)' }}
              >
                <Upload className="h-3.5 w-3.5" />
                {bannerBusy ? 'Uploading…' : customBannerUrl ? 'Change Banner' : 'Upload Custom Banner'}
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleBannerUpload} className="hidden" />
              </label>
              {customBannerUrl && (
                <button
                  type="button"
                  disabled={bannerBusy}
                  onClick={() => void handleRemoveBanner()}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove
                </button>
              )}
            </div>
          </div>
          {bannerError && (
            <p role="alert" className="border-t border-rose-200 bg-rose-50 px-4 py-1.5 text-[11px] font-semibold text-rose-700">
              {bannerError}
            </p>
          )}
        </div>

        {/* 2. 6 Clean White Classplus-Style Stat KPI Cards with Soft Pastel Circular Icon Badges */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-6">
          {ngoKpis.map((kpi, idx) => {
            const KpiIcon = kpi.icon;
            const badgeClasses = [
              'bg-violet-100 text-violet-700',
              'bg-emerald-100 text-emerald-700',
              'bg-amber-100 text-amber-700',
              'bg-sky-100 text-sky-700',
              'bg-rose-100 text-rose-700',
              'bg-indigo-100 text-indigo-700',
            ][idx % 6];
            return (
              <button
                key={kpi.label}
                type="button"
                onClick={kpi.onClick}
                className="group flex cursor-pointer items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-sky-200 hover:shadow-md"
              >
                <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${badgeClasses}`}>
                  <KpiIcon className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-lg font-black tracking-tight text-[#0f172a] sm:text-xl">{kpi.value}</p>
                  <p className="truncate text-[11px] font-bold text-slate-600">{kpi.label}</p>
                  <p className="mt-0.5 truncate text-[10px] font-extrabold text-emerald-600">{kpi.trend}</p>
                </div>
              </button>
            );
          })}
        </div>

        {/* 3. Main 2-Column Workspace Grid */}
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(310px,1fr)]">
          {/* LEFT COLUMN: Quick Actions + 21-Tile NGO ERP Modules */}
          <div className="space-y-4">
            {/* Quick Actions (Soft Pastel Classplus Tiles) */}
            <section className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
              <h3 className="flex items-center gap-2 text-sm font-black text-[#0b2545]">
                <Sparkles className="h-4 w-4 text-sky-600" />
                Quick Actions
              </h3>
              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                {quickActionTiles.map((tile, idx) => {
                  const TileIcon = tile.icon;
                  const pastelClasses = [
                    'bg-emerald-50 border-emerald-100 text-emerald-700 hover:bg-emerald-100/70',
                    'bg-sky-50 border-sky-100 text-sky-700 hover:bg-sky-100/70',
                    'bg-amber-50 border-amber-100 text-amber-700 hover:bg-amber-100/70',
                    'bg-violet-50 border-violet-100 text-violet-700 hover:bg-violet-100/70',
                    'bg-rose-50 border-rose-100 text-rose-700 hover:bg-rose-100/70',
                    'bg-blue-50 border-blue-100 text-blue-700 hover:bg-blue-100/70',
                  ][idx % 6];
                  return (
                    <button
                      key={tile.label}
                      type="button"
                      onClick={tile.onClick}
                      className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border px-2 py-3.5 text-center transition hover:-translate-y-0.5 ${pastelClasses}`}
                    >
                      <TileIcon className="h-6 w-6" />
                      <span className="text-[11px] font-extrabold leading-tight text-slate-800">{tile.label}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* NGO ERP Modules (21 Clean Icon Tiles — NO "LMS" anywhere) */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-black text-[#0b2545]">NGO ERP Modules</h3>
                <button
                  type="button"
                  onClick={() => onNavigateSection('institute-eltnoy-services')}
                  className="text-xs font-extrabold text-[#0284c7] hover:underline"
                >
                  ELTNOY Services Store →
                </button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4 md:grid-cols-7">
                {NGO_ERP_MODULES.map((mod) => {
                  const ModIcon = mod.icon;
                  return (
                    <button
                      key={mod.label}
                      type="button"
                      onClick={() => (mod.sectionId === 'institute-wallet' ? onOpenWallet() : onNavigateSection(mod.sectionId))}
                      className="group flex cursor-pointer flex-col items-center justify-start rounded-xl border border-slate-200 bg-white p-2.5 text-center shadow-2xs transition hover:-translate-y-0.5 hover:border-[#0ea5e9] hover:shadow-sm"
                    >
                      <span
                        className="grid h-10 w-10 place-items-center rounded-xl transition group-hover:scale-105"
                        style={{ backgroundColor: mod.bg, color: mod.color }}
                      >
                        <ModIcon className="h-5 w-5" />
                      </span>
                      <span className="mt-2 text-[11px] font-bold leading-tight text-slate-800">
                        {mod.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Live Crowdfunding Snapshot (when campaigns exist) */}
            {ngoCampaigns.length > 0 && (
              <section className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-black text-[#0b2545]">
                    <Sparkles className="h-4 w-4 text-[#16a34a]" /> Active Crowdfunding Campaigns
                  </h3>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('institute-ngo-portal')}
                    className="text-xs font-extrabold text-[#16a34a] hover:underline"
                  >
                    Manage All →
                  </button>
                </div>
                <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
                  {ngoCampaigns.slice(0, 3).map((c) => (
                    <div key={c.id} className="rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                      <div className="flex items-center justify-between gap-2 text-xs font-bold">
                        <span className="truncate text-slate-900">{c.title}</span>
                        <span className="shrink-0 font-extrabold text-[#16a34a]">{c.percent}%</span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#dcfce7]">
                        <div className="h-full rounded-full" style={{ width: `${Math.min(100, c.percent)}%`, background: 'linear-gradient(90deg, #15803d, #22c55e)' }} />
                      </div>
                      <p className="mt-1.5 text-[10px] text-slate-500">
                        ₹{c.raisedInr.toLocaleString('en-IN')} / ₹{c.goalInr.toLocaleString('en-IN')}
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* RIGHT COLUMN: Recent Applications + News & Notice + Project Status Donut + Upcoming Events + Donate Banner */}
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-1">
              {/* Recent Applications */}
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                  <h3 className="text-sm font-black text-[#0b2545]">Recent Applications</h3>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('institute-ngo-portal')}
                    className="text-[11px] font-bold text-[#0284c7] hover:underline"
                  >
                    View All
                  </button>
                </div>
                <div className="mt-2 divide-y divide-slate-100">
                  {recentApplicationRows.map((row) => {
                    const RowIcon = row.icon;
                    return (
                      <button
                        key={row.label}
                        type="button"
                        onClick={() => onNavigateSection('institute-ngo-portal')}
                        className="flex w-full cursor-pointer items-center justify-between gap-2 py-2 text-left text-xs transition hover:bg-slate-50"
                      >
                        <span className="flex items-center gap-2 font-semibold text-slate-700">
                          <RowIcon className="h-4 w-4 shrink-0" style={{ color: row.color }} />
                          <span>{row.label}</span>
                        </span>
                        <span className="font-mono font-black text-[#0b2545]">{row.count}</span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* News & Notice */}
              <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                  <h3 className="text-sm font-black text-[#0b2545]">News &amp; Notice</h3>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('institute-ngo-portal')}
                    className="text-[11px] font-bold text-[#0284c7] hover:underline"
                  >
                    View All
                  </button>
                </div>
                <ul className="mt-2 space-y-2">
                  {noticeItems.map((note, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-xs text-slate-700">
                      <Megaphone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#f59e0b]" />
                      <span className="line-clamp-2 font-medium leading-snug">{note}</span>
                    </li>
                  ))}
                </ul>
              </section>
            </div>

            {/* Project Status Donut Chart */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                <h3 className="text-sm font-black text-[#0b2545]">Project Status</h3>
                <button
                  type="button"
                  onClick={() => onNavigateSection('institute-ngo-portal')}
                  className="text-[11px] font-bold text-[#0284c7] hover:underline"
                >
                  Manage
                </button>
              </div>
              <div className="mt-3 flex items-center justify-between gap-4">
                <div className="relative h-28 w-28 shrink-0">
                  <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
                    {donutSegments.map((seg) => (
                      <circle
                        key={seg.label}
                        cx="50"
                        cy="50"
                        r="38"
                        fill="transparent"
                        stroke={seg.color}
                        strokeWidth="14"
                        strokeDasharray={`${seg.dash} ${seg.gap}`}
                        strokeDashoffset={-seg.offset}
                      />
                    ))}
                  </svg>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                    <span className="text-lg font-black leading-none text-[#0b2545]">{totalProjects}</span>
                    <span className="mt-0.5 text-[10px] font-bold text-slate-500">Projects</span>
                  </div>
                </div>
                <div className="flex-1 space-y-1.5 text-xs">
                  {donutSegments.map((seg) => (
                    <div key={seg.label} className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 font-semibold text-slate-700">
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: seg.color }} />
                        {seg.label}
                      </span>
                      <span className="font-mono font-bold text-slate-900">({seg.value})</span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Upcoming Events */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2">
                <h3 className="text-sm font-black text-[#0b2545]">Upcoming Events</h3>
                <button
                  type="button"
                  onClick={() => onNavigateSection('institute-ngo-portal')}
                  className="text-[11px] font-bold text-[#0284c7] hover:underline"
                >
                  View All
                </button>
              </div>
              <div className="mt-2 divide-y divide-slate-100">
                {upcomingEvents.map((ev, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onNavigateSection('institute-ngo-portal')}
                    className="flex w-full cursor-pointer items-center justify-between gap-2 py-2 text-left text-xs transition hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-2 min-w-0 font-semibold text-slate-800">
                      <Calendar className="h-3.5 w-3.5 shrink-0 text-[#e11d48]" />
                      <span className="truncate">{ev.title}</span>
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                        ev.isLive ? 'bg-[#ffe4e6] text-[#be123c]' : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {ev.date}
                    </span>
                  </button>
                ))}
              </div>
            </section>

            {/* Make a Difference — Donate Now Callout Banner */}
            <button
              type="button"
              onClick={() => onNavigateSection('institute-ngo-portal')}
              className="group relative w-full cursor-pointer overflow-hidden rounded-2xl border border-[#fde047] p-4 text-left shadow-sm transition hover:brightness-98"
              style={{
                background: 'linear-gradient(120deg, #fef9c3 0%, #fde68a 55%, #dcfce7 100%)',
              }}
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-black text-[#0b2545]">Make a Difference</p>
                  <p className="text-base font-black text-[#dc2626]">Donate Now</p>
                  <p className="mt-0.5 text-[11px] font-bold text-slate-700">
                    Support Education, Health &amp; Welfare Projects
                  </p>
                </div>
                <span
                  className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-white shadow-sm transition group-hover:scale-105"
                  style={{ background: 'linear-gradient(135deg, #16a34a 0%, #059669 100%)' }}
                >
                  <HeartHandshake className="h-6 w-6" />
                </span>
              </div>
            </button>
          </div>
        </div>
      </section>
    );
  }

  // Category-specific 4 KPI cards for remaining org types (ET-006 Industry, ET-007 Govt, ET-008 PSU)
  const kpiCards = useMemo(() => {
    if (orgTypeCode === 'ET-006') {
      return [
        {
          label: 'Industry ERP Hub',
          value: 'Active',
          note: 'Products, B2B Orders & QA',
          icon: Factory,
          tone: 'bg-slate-200 text-slate-800',
          onClick: () => onNavigateSection('institute-category-portal'),
        },
        {
          label: 'Public Website',
          value: 'Live Ready',
          note: `Template: ${orgMeta.shortLabel}`,
          icon: Globe,
          tone: 'bg-emerald-100 text-emerald-700',
          onClick: () => (onOpenPublicWebsite ? onOpenPublicWebsite() : onNavigateSection('institute-website')),
        },
        {
          label: 'HR & Online Interviews',
          value: 'Manage',
          note: 'Conduct interviews & training',
          icon: Users,
          tone: 'bg-violet-100 text-violet-700',
          onClick: () => onNavigateSection('institute-interviews'),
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
    stats,
    orgMeta.shortLabel,
    onNavigateSection,
    onOpenWallet,
    onOpenPublicWebsite,
  ]);

  const showExamTable = orgTypeCode === 'ET-007' || orgTypeCode === 'ET-008';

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
              onClick={() => (onOpenPublicWebsite ? onOpenPublicWebsite() : onNavigateSection('institute-website'))}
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
          {showExamTable && (
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <div>
                  <h3 className="flex items-center gap-2 text-base font-extrabold text-eltnoy-navy-800">
                    <ClipboardCheck className="h-5 w-5 text-blue-700" />
                    Recent Recruitment & Exam Listings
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
                  No forms submitted yet. Click <strong>Create Examination</strong> to launch your first official notification.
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
