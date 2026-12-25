import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Cloud,
  Copy,
  FileText,
  Globe,
  GraduationCap,
  Image as ImageIcon,
  Layers,
  LayoutTemplate,
  Megaphone,
  Plus,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  TicketPercent,
  Trash2,
  Tv,
  UserPlus,
  Users,
  Video,
  Volume2,
  Wallet,
  X,
} from 'lucide-react';
import { apiRequest } from '../../api';
import { formatStorageBytes, type LmsHubPayload } from './InstituteLmsHubPanel';

interface SchoolClassplusDashboardProps {
  instituteName: string;
  instituteCode: string;
  logoUrl?: string | null;
  publicWebsiteUrl?: string | null;
  availableBalance: string;
  onNavigateSection: (sectionId: string) => void;
  onOpenWallet: () => void;
  onOpenPublicWebsite?: () => void;
}

interface SchoolDashboardStatsPayload {
  totalStudents: number;
  totalTeachers: number;
  totalClasses: number;
  totalCourses: number;
  activeTests: number;
  ongoingBatches: number;
  enrollmentTrend: {
    hasData: boolean;
    months: Array<{ key: string; label: string; count: number }>;
  };
  academicProgress?: {
    available: boolean;
    totalRecords: number;
    overallPercent: number;
    completedCount: number;
    inProgressCount: number;
    notStartedCount: number;
    completedPercent: number;
    inProgressPercent: number;
    notStartedPercent: number;
    formula?: string;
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
  timezone: string;
}

type ActiveModal =
  | null
  | 'how-to-use'
  | 'share-app'
  | 'ads-growth'
  | 'landing-page'
  | 'campaign'
  | 'banners'
  | 'coupons'
  | 'notices'
  | 'integrations';

interface QuickBannerItem {
  id: string;
  title: string;
  cta: string;
}

interface QuickCouponItem {
  id: string;
  code: string;
  discount: string;
}

interface QuickLandingPageItem {
  id: string;
  title: string;
  slug: string;
}

interface QuickCampaignItem {
  id: string;
  name: string;
  channel: string;
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'SC';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

interface ErpLmsRecordRow {
  id: string;
  moduleId: string;
  col1: string;
  col2: string;
  status?: string;
}

interface CenterProfileStatusPayload {
  verificationStatus?: string;
  badge?: string;
}

export const SchoolClassplusDashboard: React.FC<SchoolClassplusDashboardProps> = ({
  instituteName,
  instituteCode,
  logoUrl,
  publicWebsiteUrl,
  availableBalance,
  onNavigateSection,
  onOpenWallet,
  onOpenPublicWebsite,
}) => {
  const [lmsHub, setLmsHub] = useState<LmsHubPayload | null>(null);
  const [stats, setStats] = useState<SchoolDashboardStatsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [selectedSession, setSelectedSession] = useState<string>('');
  const [kycStatus, setKycStatus] = useState<'loading' | 'verified' | 'pending'>('loading');

  const [copiedLink, setCopiedLink] = useState(false);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [modalSaving, setModalSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Interactive session lists for Banners, Coupons, Landing Pages & Campaigns (start at 0 — zero fake numbers)
  const [banners, setBanners] = useState<QuickBannerItem[]>([]);
  const [newBannerTitle, setNewBannerTitle] = useState('');
  const [newBannerCta, setNewBannerCta] = useState('Enroll Now');

  const [coupons, setCoupons] = useState<QuickCouponItem[]>([]);
  const [newCouponCode, setNewCouponCode] = useState('');
  const [newCouponDiscount, setNewCouponDiscount] = useState('15% OFF');

  const [landingPages, setLandingPages] = useState<QuickLandingPageItem[]>([]);
  const [newLandingTitle, setNewLandingTitle] = useState('');

  const [campaigns, setCampaigns] = useState<QuickCampaignItem[]>([]);
  const [newCampaignName, setNewCampaignName] = useState('');
  const [newCampaignChannel, setNewCampaignChannel] = useState('WhatsApp & SMS');

  useEffect(() => {
    let active = true;
    void Promise.all([
      apiRequest<LmsHubPayload>('/api/center/lms-hub').catch(() => null),
      apiRequest<CenterProfileStatusPayload>('/api/center/profile').catch(() => null),
      apiRequest<{ records?: ErpLmsRecordRow[] }>('/api/center/erp-lms/records').catch(() => null),
    ]).then(([hubPayload, profilePayload, recordsPayload]) => {
      if (!active) return;
      if (hubPayload) setLmsHub(hubPayload);
      if (profilePayload) {
        const isVerified =
          profilePayload.verificationStatus === 'verified' || profilePayload.badge === 'verified';
        setKycStatus(isVerified ? 'verified' : 'pending');
      } else {
        setKycStatus('pending');
      }
      const rows = Array.isArray(recordsPayload?.records) ? recordsPayload.records : [];
      setBanners(
        rows
          .filter((r) => r.moduleId === 'school-banners')
          .map((r) => ({ id: r.id, title: r.col1, cta: r.col2 || 'Explore' })),
      );
      setCoupons(
        rows
          .filter((r) => r.moduleId === 'school-coupons')
          .map((r) => ({ id: r.id, code: r.col1, discount: r.col2 || '10% OFF' })),
      );
      setLandingPages(
        rows
          .filter((r) => r.moduleId === 'school-landing-pages')
          .map((r) => ({ id: r.id, title: r.col1, slug: r.col2 || 'admission' })),
      );
      setCampaigns(
        rows
          .filter((r) => r.moduleId === 'school-campaigns')
          .map((r) => ({ id: r.id, name: r.col1, channel: r.col2 || 'WhatsApp & SMS' })),
      );
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setStatsError(null);
    const query = selectedSession ? `?session=${encodeURIComponent(selectedSession)}` : '';
    void apiRequest<SchoolDashboardStatsPayload>(`/api/center/dashboard-stats${query}`)
      .then((statsPayload) => {
        if (!active) return;
        if (statsPayload) setStats(statsPayload);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setStatsError(err instanceof Error ? err.message : 'Unable to load school dashboard stats.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedSession]);

  const appPortalUrl = useMemo(() => {
    const trimmedPublic = publicWebsiteUrl?.trim();
    if (trimmedPublic) return trimmedPublic;
    const base = 'https://eltnoy.com';
    return instituteCode ? `${base}/?institute=${encodeURIComponent(instituteCode)}` : base;
  }, [publicWebsiteUrl, instituteCode]);

  const handleCopyAppLink = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(appPortalUrl).then(() => {
        setCopiedLink(true);
        setTimeout(() => setCopiedLink(false), 2200);
      });
    }
  };

  const totalStudents = stats?.totalStudents ?? 0;
  const totalTeachers = stats?.totalTeachers ?? 0;
  const totalCourses = stats?.totalCourses ?? 0;
  const ongoingBatches = stats?.ongoingBatches ?? 0;
  const activeTests = stats?.activeTests ?? 0;
  const recentNotices = stats?.recentNotices ?? [];

  const liveClasses = lmsHub?.liveClasses ?? [];
  const recordedVideos = lmsHub?.recordedVideos ?? [];
  const pdfMaterials = lmsHub?.pdfMaterials ?? [];
  const upcomingLiveCount = liveClasses.filter((c) => c.status === 'scheduled').length;
  const liveNowCount = liveClasses.filter((c) => c.status === 'live').length;

  const storage = lmsHub?.storage;
  const today = stats?.todayActivities;
  const enrollmentMonths = stats?.enrollmentTrend.months ?? [];
  const enrollmentHasData = Boolean(stats?.enrollmentTrend.hasData);
  const enrollmentMax = Math.max(1, ...enrollmentMonths.map((m) => m.count));

  // Real setup completion percentage based on live workspace data
  const setupChecklist = useMemo(
    () => [
      { label: 'School identity & code active', done: Boolean(instituteCode), section: 'institute-profile' },
      { label: 'Add students or teachers in School ERP', done: totalStudents > 0 || totalTeachers > 0, section: 'institute-category-portal' },
      { label: 'Publish first course or recorded lecture', done: totalCourses > 0 || recordedVideos.length > 0, section: 'institute-live-eclass' },
      { label: 'Create first CBT test in Test Portal', done: activeTests > 0, section: 'institute-create-exam' },
      { label: 'Schedule a live class session', done: liveClasses.length > 0, section: 'institute-live-eclass' },
      { label: 'Publish first school notice or PDF material', done: recentNotices.length > 0 || pdfMaterials.length > 0, section: 'institute-category-portal' },
    ],
    [instituteCode, totalStudents, totalTeachers, totalCourses, recordedVideos.length, activeTests, liveClasses.length, recentNotices.length, pdfMaterials.length],
  );

  const setupPercent = useMemo(() => {
    const doneCount = setupChecklist.filter((item) => item.done).length;
    return Math.round((doneCount / setupChecklist.length) * 100);
  }, [setupChecklist]);

  const ringRadius = 18;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - setupPercent / 100);

  const handleAddBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newBannerTitle.trim();
    if (!title || modalSaving) return;
    setModalSaving(true);
    setModalError(null);
    try {
      const cta = newBannerCta.trim() || 'Explore';
      const res = await apiRequest<{ record?: ErpLmsRecordRow }>('/api/center/erp-lms/records', {
        method: 'POST',
        body: JSON.stringify({
          orgTypeCode: 'ET-001',
          moduleId: 'school-banners',
          col1: title,
          col2: cta,
          status: 'Active',
        }),
      });
      const saved = res?.record;
      setBanners((prev) => [{ id: saved?.id || `bn-${Date.now()}`, title, cta }, ...prev]);
      setNewBannerTitle('');
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to save banner.');
    } finally {
      setModalSaving(false);
    }
  };

  const handleAddCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = newCouponCode.trim().toUpperCase();
    if (!code || modalSaving) return;
    setModalSaving(true);
    setModalError(null);
    try {
      const discount = newCouponDiscount.trim() || '10% OFF';
      const res = await apiRequest<{ record?: ErpLmsRecordRow }>('/api/center/erp-lms/records', {
        method: 'POST',
        body: JSON.stringify({
          orgTypeCode: 'ET-001',
          moduleId: 'school-coupons',
          col1: code,
          col2: discount,
          status: 'Active',
        }),
      });
      const saved = res?.record;
      setCoupons((prev) => [{ id: saved?.id || `cp-${Date.now()}`, code, discount }, ...prev]);
      setNewCouponCode('');
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to save coupon.');
    } finally {
      setModalSaving(false);
    }
  };

  const handleAddLandingPage = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = newLandingTitle.trim();
    if (!title || modalSaving) return;
    setModalSaving(true);
    setModalError(null);
    try {
      const slug =
        title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'admission';
      const res = await apiRequest<{ record?: ErpLmsRecordRow }>('/api/center/erp-lms/records', {
        method: 'POST',
        body: JSON.stringify({
          orgTypeCode: 'ET-001',
          moduleId: 'school-landing-pages',
          col1: title,
          col2: slug,
          status: 'Active',
        }),
      });
      const saved = res?.record;
      setLandingPages((prev) => [{ id: saved?.id || `lp-${Date.now()}`, title, slug }, ...prev]);
      setNewLandingTitle('');
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to save landing page.');
    } finally {
      setModalSaving(false);
    }
  };

  const handleAddCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newCampaignName.trim();
    if (!name || modalSaving) return;
    setModalSaving(true);
    setModalError(null);
    try {
      const res = await apiRequest<{ record?: ErpLmsRecordRow }>('/api/center/erp-lms/records', {
        method: 'POST',
        body: JSON.stringify({
          orgTypeCode: 'ET-001',
          moduleId: 'school-campaigns',
          col1: name,
          col2: newCampaignChannel,
          status: 'Active',
        }),
      });
      const saved = res?.record;
      setCampaigns((prev) => [{ id: saved?.id || `cm-${Date.now()}`, name, channel: newCampaignChannel }, ...prev]);
      setNewCampaignName('');
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to save campaign.');
    } finally {
      setModalSaving(false);
    }
  };

  const handleRemoveRecord = async (
    kind: 'banners' | 'coupons' | 'landingPages' | 'campaigns',
    id: string,
  ) => {
    if (modalSaving) return;
    setModalSaving(true);
    setModalError(null);
    try {
      await apiRequest(`/api/center/erp-lms/records/${encodeURIComponent(id)}/remove`, { method: 'POST' });
      if (kind === 'banners') setBanners((prev) => prev.filter((item) => item.id !== id));
      else if (kind === 'coupons') setCoupons((prev) => prev.filter((item) => item.id !== id));
      else if (kind === 'landingPages') setLandingPages((prev) => prev.filter((item) => item.id !== id));
      else setCampaigns((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setModalError(err instanceof Error ? err.message : 'Unable to remove record.');
    } finally {
      setModalSaving(false);
    }
  };

  return (
    <section
      id="institute-overview"
      className="scroll-mt-28 space-y-5 rounded-3xl bg-[#F6F7FB] p-3 sm:p-5"
    >
      {/* 1. Top Greeting Row (ELTNOY Royal Navy-Indigo Theme) */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-2xl font-extrabold tracking-tight text-[#1E1252] sm:text-[28px]">
              Hi {instituteName},
            </h2>
            <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#4338CA]">
              K-12 School · ET-001
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2.5 text-sm">
            <span className="font-medium text-slate-500">Welcome to your ELTNOY School Dashboard</span>
            <button
              type="button"
              onClick={() => setActiveModal('how-to-use')}
              className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[#4338CA] transition hover:text-[#2563EB] hover:underline"
            >
              Learn how to use
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Academic Session Switcher */}
          <select
            aria-label="Academic session filter"
            value={selectedSession}
            onChange={(e) => setSelectedSession(e.target.value)}
            className="cursor-pointer rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-[#1E1252] shadow-2xs transition hover:border-indigo-400 focus:border-[#4F46E5] focus:outline-none"
          >
            <option value="">All Sessions</option>
            <option value="2026-27">Session 2026–27</option>
            <option value="2025-26">Session 2025–26</option>
            <option value="2024-25">Session 2024–25</option>
          </select>

          {/* Circular Setup Progress Ring (ELTNOY Indigo) */}
          <button
            type="button"
            onClick={() => setActiveModal('how-to-use')}
            title="School setup progress — click to view checklist"
            className="relative grid h-11 w-11 cursor-pointer place-items-center rounded-full bg-white shadow-2xs ring-1 ring-slate-200/80 transition hover:scale-105"
          >
            <svg className="h-11 w-11 -rotate-90" viewBox="0 0 44 44" aria-hidden="true">
              <circle cx="22" cy="22" r={ringRadius} fill="none" stroke="#E0E7FF" strokeWidth="3.5" />
              <circle
                cx="22"
                cy="22"
                r={ringRadius}
                fill="none"
                stroke="#4F46E5"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
              />
            </svg>
            <span className="absolute text-[10px] font-extrabold text-[#4338CA]">
              {loading && !stats ? '…' : `${setupPercent}%`}
            </span>
          </button>

          {/* Profile Pill */}
          <button
            type="button"
            onClick={() => onNavigateSection('institute-profile')}
            className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 shadow-2xs transition hover:border-indigo-400"
          >
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={instituteName}
                className="h-8 w-8 rounded-full border border-slate-200 bg-white object-contain p-0.5"
              />
            ) : (
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#EEF2FF] text-xs font-extrabold text-[#4338CA]">
                {getInitials(instituteName)}
              </span>
            )}
            <span className="max-w-[150px] truncate text-sm font-bold text-[#1E1252]">{instituteName}</span>
            <span className="relative flex items-center text-slate-500">
              <ChevronDown className="h-4 w-4" />
              <span className="absolute -right-0.5 -top-1 h-1.5 w-1.5 rounded-full bg-rose-500" />
            </span>
          </button>
        </div>
      </div>

      {/* 2. Live KPI Command Strip (4 Real-Time Counters — Better Visibility than Classplus) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {
            label: 'Total Students',
            value: loading && !stats ? '…' : totalStudents,
            sub: `${ongoingBatches} ongoing batches`,
            icon: Users,
            iconBg: 'bg-[#EEF2FF] text-[#4338CA]',
            sec: 'institute-category-portal',
          },
          {
            label: 'Teachers & Staff',
            value: loading && !stats ? '…' : totalTeachers,
            sub: 'Faculty directory',
            icon: GraduationCap,
            iconBg: 'bg-[#EFF6FF] text-[#1D4ED8]',
            sec: 'institute-staff',
          },
          {
            label: 'Published Courses',
            value: loading && !stats ? '…' : totalCourses,
            sub: `${recordedVideos.length} videos · ${pdfMaterials.length} PDFs`,
            icon: BookOpen,
            iconBg: 'bg-[#F5F3FF] text-[#6D28D9]',
            sec: 'institute-live-eclass',
          },
          {
            label: 'Active CBT Tests',
            value: loading && !stats ? '…' : activeTests,
            sub: `${today?.activeTestsToday ?? 0} scheduled today`,
            icon: ClipboardCheck,
            iconBg: 'bg-[#ECFDF5] text-[#047857]',
            sec: 'institute-create-exam',
          },
        ].map((kpi) => {
          const KpiIcon = kpi.icon;
          return (
            <button
              key={kpi.label}
              type="button"
              onClick={() => onNavigateSection(kpi.sec)}
              className="group flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 text-left shadow-2xs transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
            >
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{kpi.label}</p>
                <p className="mt-1 text-2xl font-black text-[#1E1252]">{kpi.value}</p>
                <p className="mt-0.5 truncate text-[11px] font-medium text-slate-500">{kpi.sub}</p>
              </div>
              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${kpi.iconBg}`}>
                <KpiIcon className="h-5 w-5" />
              </span>
            </button>
          );
        })}
      </div>

      {/* 3. One-Click School Quick Actions Bar */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2.5 shadow-2xs">
        <span className="mr-1 text-[11px] font-extrabold uppercase tracking-wider text-[#1E1252]">Quick Actions:</span>
        {[
          { label: 'Add Student', icon: UserPlus, sec: 'institute-category-portal' },
          { label: 'Schedule Live Class', icon: Video, sec: 'institute-live-eclass' },
          { label: 'Create CBT Test', icon: ClipboardCheck, sec: 'institute-create-exam' },
          { label: 'Upload Study PDF', icon: FileText, sec: 'institute-live-eclass' },
          { label: 'Collect Fees', icon: Wallet, action: onOpenWallet },
          { label: 'Publish Notice', icon: Volume2, action: () => setActiveModal('notices') },
        ].map((qa) => {
          const QaIcon = qa.icon;
          return (
            <button
              key={qa.label}
              type="button"
              onClick={() => (qa.action ? qa.action() : onNavigateSection(qa.sec!))}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3 py-1.5 text-xs font-bold text-[#1E1252] transition hover:border-indigo-300 hover:bg-[#EEF2FF] hover:text-[#4338CA]"
            >
              <QaIcon className="h-3.5 w-3.5 text-[#4F46E5]" />
              {qa.label}
            </button>
          );
        })}
      </div>

      {/* 4. Dynamic Real KYC Status Strip (from /api/center/profile) */}
      {kycStatus === 'verified' ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-2 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-4 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-emerald-600/15 text-emerald-700">
                <ShieldCheck className="h-4 w-4" />
              </span>
              <p className="text-xs font-semibold text-emerald-950">
                School KYC Verified · Automated fee &amp; course settlements are active
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('institute-profile')}
              className="cursor-pointer text-xs font-bold text-emerald-700 hover:underline"
            >
              View KYC Profile →
            </button>
          </div>
        </div>
      ) : kycStatus === 'pending' ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-2.5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200/80 bg-rose-50/80 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-rose-600/10 text-rose-600">
                <AlertTriangle className="h-5 w-5" />
              </span>
              <p className="text-xs font-semibold text-[#1E1252] sm:text-sm">
                KYC Pending. Complete your school KYC to activate automated fee &amp; course settlements
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('institute-profile')}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#4F46E5] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:brightness-110"
            >
              Complete KYC
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : null}

      {statsError && (
        <div
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900"
        >
          Live school dashboard statistics could not be refreshed: {statsError}
        </div>
      )}

      {/* 5. Main Asymmetric 2-Column Workspace Grid */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* LEFT COLUMN (8 cols) */}
        <div className="space-y-5 lg:col-span-8">
          {/* 5A. ELTNOY Signature Royal Navy-Indigo Admissions & LMS Growth Banner */}
          <div className="rounded-2xl border border-slate-200/80 bg-white p-2.5 shadow-2xs">
            <div className="relative overflow-hidden rounded-xl bg-gradient-to-r from-[#1E1252] via-[#271B6E] to-[#1D4ED8] px-5 py-6 text-white sm:px-7">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-10 -top-10 h-52 w-52 rounded-full bg-indigo-400/20 blur-2xl"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute bottom-4 right-6 hidden flex-col items-end gap-2 sm:flex"
              >
                <div className="rounded-2xl border border-white/20 bg-white/10 px-3.5 py-2.5 backdrop-blur-xs">
                  <p className="text-[10px] font-black uppercase tracking-wider text-indigo-200">All-In-One School OS</p>
                  <p className="mt-0.5 text-xs font-extrabold text-white">CBT Engine + LMS + School ERP</p>
                  <p className="text-[10px] font-semibold text-emerald-300">50 GB Cloud Vault · YouTube 0 B</p>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-bold text-white">
                    Meta &amp; Google Ads
                  </span>
                  <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-1 text-[10px] font-bold text-emerald-200">
                    WhatsApp Leads
                  </span>
                </div>
              </div>

              <div className="relative z-10 max-w-lg">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-[11px] font-bold text-indigo-100">
                  <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                  ELTNOY Growth Suite · Admissions &amp; Batches
                </div>

                <h3 className="mt-3 text-2xl font-black tracking-tight text-white sm:text-3xl">
                  Grow Your School Admissions{' '}
                  <span className="text-amber-300">Faster with ELTNOY</span>
                </h3>

                <p className="mt-2 text-xs font-medium leading-relaxed text-indigo-100/90 sm:text-sm">
                  Run targeted admission campaigns, publish branded websites, conduct proctored CBT tests, and manage fees from one unified workspace.
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveModal('ads-growth')}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-white px-5 py-2.5 text-xs font-extrabold text-[#1E1252] shadow-md transition hover:bg-indigo-50 sm:text-sm"
                  >
                    Explore Admission Growth
                    <ArrowRight className="h-4 w-4 text-[#4F46E5]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('institute-create-exam')}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-white/20"
                  >
                    Launch CBT Test Portal
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 5B. Two Equal Quick-Launch Cards: Create Website (+ Domain) & Your App */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Create Website + Domain Integration */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => onNavigateSection('institute-website')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onNavigateSection('institute-website');
                }
              }}
              className="group flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-5 text-left shadow-2xs transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#EEF2FF] text-[#4338CA]">
                  <Layers className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-extrabold text-[#1E1252]">Create Website</span>
                    <span className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-[#4338CA]">
                      Branded
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-500">
                    <span>Personalised site</span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onNavigateSection('institute-website-publish');
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 text-[#4338CA] hover:underline"
                    >
                      <Globe className="h-3.5 w-3.5" />
                      Domain Integration
                    </button>
                  </div>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[#4338CA] transition group-hover:translate-x-0.5" />
            </div>

            {/* Your App */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => setActiveModal('share-app')}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setActiveModal('share-app');
                }
              }}
              className="group flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-5 text-left shadow-2xs transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
                  <Smartphone className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-base font-extrabold text-[#1E1252]">Your App</span>
                    {instituteCode && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">
                        {instituteCode}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-500">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveModal('share-app');
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 hover:text-[#4338CA]"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Share
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyAppLink}
                      className="inline-flex cursor-pointer items-center gap-1 hover:text-[#4338CA]"
                    >
                      {copiedLink ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedLink ? 'Copied!' : 'Copy Link'}
                    </button>
                  </div>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[#4338CA] transition group-hover:translate-x-0.5" />
            </div>
          </div>

          {/* 5C. "Our Offerings" White Container (ELTNOY Unified Palette) */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#1E1252]">Our Offerings</h3>
              <span className="rounded-full bg-[#EEF2FF] px-3 py-1 text-[11px] font-bold text-[#4338CA]">
                LMS + Advanced CBT + School ERP
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* 1. Course */}
              <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 transition hover:border-indigo-300 hover:shadow-xs">
                <div>
                  <div className="flex items-start gap-3.5">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#EEF2FF] text-[#4338CA]">
                      <BookOpen className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <h4 className="text-base font-extrabold text-[#1E1252]">Course</h4>
                      <p className="mt-0.5 text-xs font-medium text-slate-500">
                        {loading && !stats
                          ? 'Loading courses…'
                          : `${totalCourses} ${totalCourses === 1 ? 'Course' : 'Courses'} Published`}
                      </p>
                    </div>
                  </div>
                  <p className="mt-4 text-xs leading-relaxed text-slate-500 sm:text-[13px]">
                    Easily create and sell courses online with recorded lectures &amp; study PDFs
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateSection('institute-live-eclass')}
                  className="mt-5 inline-flex w-fit cursor-pointer items-center gap-1.5 text-sm font-bold text-[#4338CA] transition hover:text-[#2563EB]"
                >
                  Create Course
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              {/* 2. Landing Page */}
              <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 transition hover:border-indigo-300 hover:shadow-xs">
                <div>
                  <div className="flex items-start gap-3.5">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#F5F3FF] text-[#6D28D9]">
                      <LayoutTemplate className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-base font-extrabold text-[#1E1252]">Landing Page</h4>
                        <span className="rounded-md border border-violet-200 bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700">
                          Growth
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs font-medium text-slate-500">
                        {landingPages.length === 0
                          ? 'No Landing Pages'
                          : `${landingPages.length} Landing ${landingPages.length === 1 ? 'Page' : 'Pages'}`}
                      </p>
                    </div>
                  </div>
                  <p className="mt-4 text-xs leading-relaxed text-slate-500 sm:text-[13px]">
                    Boost your admission conversions with stand-alone admission &amp; scholarship pages
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal('landing-page')}
                  className="mt-5 inline-flex w-fit cursor-pointer items-center gap-1.5 text-sm font-bold text-[#4338CA] transition hover:text-[#2563EB]"
                >
                  Create Landing Page
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              {/* 3. Test Portal (Flagship Advanced CBT) */}
              <div className="flex flex-col justify-between rounded-2xl border border-indigo-200 bg-gradient-to-br from-white to-[#EEF2FF]/70 p-5 transition hover:border-indigo-400 hover:shadow-xs">
                <div>
                  <div className="flex items-start gap-3.5">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#2563EB] to-[#4F46E5] text-white shadow-xs">
                      <ClipboardCheck className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-base font-extrabold text-[#1E1252]">Test Portal</h4>
                        <span className="rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-[#4338CA]">
                          Advanced CBT
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs font-medium text-slate-500">
                        {loading && !stats
                          ? 'Loading tests…'
                          : `${activeTests} ${activeTests === 1 ? 'Test' : 'Tests'} Created`}
                      </p>
                    </div>
                  </div>
                  <p className="mt-4 text-xs leading-relaxed text-slate-600 sm:text-[13px]">
                    Create online CBT tests, negative marking, auto-grading, rank merit &amp; assign to courses
                  </p>
                </div>
                <div className="mt-5 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => onNavigateSection('institute-create-exam')}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-bold text-[#4338CA] transition hover:text-[#2563EB]"
                  >
                    Create Test
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('institute-cbt-center')}
                    className="cursor-pointer text-xs font-bold text-slate-500 hover:text-[#4338CA]"
                  >
                    Open CBT Center
                  </button>
                </div>
              </div>

              {/* 4. Campaign */}
              <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 transition hover:border-indigo-300 hover:shadow-xs">
                <div>
                  <div className="flex items-start gap-3.5">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
                      <Megaphone className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-base font-extrabold text-[#1E1252]">Campaign</h4>
                        <span className="rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                          Outreach
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs font-medium text-slate-500">
                        {campaigns.length === 0
                          ? 'No Campaign Created'
                          : `${campaigns.length} ${campaigns.length === 1 ? 'Campaign' : 'Campaigns'} Active`}
                      </p>
                    </div>
                  </div>
                  <p className="mt-4 text-xs leading-relaxed text-slate-500 sm:text-[13px]">
                    Create targeted marketing campaigns &amp; boost parent/student engagement
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal('campaign')}
                  className="mt-5 inline-flex w-fit cursor-pointer items-center gap-1.5 text-sm font-bold text-[#4338CA] transition hover:text-[#2563EB]"
                >
                  Create Campaign
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              {/* 5. School ERP & Batches */}
              <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 transition hover:border-indigo-300 hover:shadow-xs">
                <div>
                  <div className="flex items-start gap-3.5">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#ECFDF5] text-[#047857]">
                      <GraduationCap className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-base font-extrabold text-[#1E1252]">School ERP &amp; Batches</h4>
                        <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                          Included
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs font-medium text-slate-500">
                        {totalStudents} Students · {totalTeachers} Teachers · {ongoingBatches} Batches
                      </p>
                    </div>
                  </div>
                  <p className="mt-4 text-xs leading-relaxed text-slate-500 sm:text-[13px]">
                    Admissions, daily attendance, timetable, fee ledger &amp; parent notices in one ERP
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateSection('institute-category-portal')}
                  className="mt-5 inline-flex w-fit cursor-pointer items-center gap-1.5 text-sm font-bold text-[#4338CA] transition hover:text-[#2563EB]"
                >
                  Open School ERP
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              {/* 6. 50 GB Cloud Vault */}
              <div className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 transition hover:border-indigo-300 hover:shadow-xs">
                <div>
                  <div className="flex items-start gap-3.5">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#EEF2FF] text-[#4338CA]">
                      <Cloud className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-base font-extrabold text-[#1E1252]">50 GB Cloud Vault</h4>
                        <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                          Included
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs font-medium text-slate-500">
                        {storage
                          ? `${formatStorageBytes(storage.usedBytes)} / ${formatStorageBytes(storage.totalQuotaBytes)}`
                          : '0 B / 50 GB'}{' '}
                        · YouTube Unlisted 0 B
                      </p>
                    </div>
                  </div>
                  <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-indigo-100">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#4F46E5]"
                      style={{ width: `${Math.min(100, Math.max(0, storage?.usagePercent ?? 0))}%` }}
                    />
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-500">
                    Host HD recorded lectures &amp; study PDFs ({recordedVideos.length} videos · {pdfMaterials.length} PDFs)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateSection('institute-live-eclass')}
                  className="mt-4 inline-flex w-fit cursor-pointer items-center gap-1.5 text-sm font-bold text-[#4338CA] transition hover:text-[#2563EB]"
                >
                  Manage Storage
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </section>

          {/* 5D. Flagship Advanced CBT Test Portal Command Strip */}
          <section className="rounded-2xl border border-indigo-200/80 bg-white p-5 shadow-2xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-base font-extrabold text-[#1E1252]">
                  <ClipboardCheck className="h-5 w-5 text-[#4F46E5]" />
                  Advanced CBT Test Portal Suite
                </h3>
                <p className="mt-0.5 text-xs font-medium text-slate-500">
                  Auto-grading, negative marking, instant merit ranks, QR admit cards &amp; exam-day check-in
                </p>
              </div>
              <span className="rounded-full bg-[#EEF2FF] px-3 py-1 text-[11px] font-bold text-[#4338CA]">
                {activeTests} Active Tests · {today?.checkinsToday ?? 0} Check-ins Today
              </span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {[
                { label: 'Create CBT Test', desc: '5-step exam wizard', sec: 'institute-create-exam' },
                { label: 'Question Bank', desc: 'Subject & topic bank', sec: 'institute-question-bank' },
                { label: 'CBT Exam Center', desc: 'Live proctored runner', sec: 'institute-cbt-center' },
                { label: 'Results & Merit', desc: 'Instant rank sheets', sec: 'institute-results' },
                { label: 'QR Admit Cards', desc: 'Auto hall tickets', sec: 'institute-admit-cards' },
                { label: 'Exam-Day Check-In', desc: 'Biometric / QR verify', sec: 'institute-checkins' },
              ].map((tile) => (
                <button
                  key={tile.sec}
                  type="button"
                  onClick={() => onNavigateSection(tile.sec)}
                  className="group flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-3.5 py-3 text-left transition hover:border-indigo-300 hover:bg-[#EEF2FF]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold text-[#1E1252] group-hover:text-[#4338CA]">{tile.label}</p>
                    <p className="mt-0.5 truncate text-[11px] font-medium text-slate-500">{tile.desc}</p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#4338CA] transition group-hover:translate-x-0.5" />
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN (4 cols) */}
        <div className="space-y-5 lg:col-span-4">
          {/* 5E. Classes Card */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#1E1252]">Classes</h3>
              <button
                type="button"
                onClick={() => onNavigateSection('institute-live-eclass')}
                className="inline-flex cursor-pointer items-center gap-1 text-sm font-bold text-[#4338CA] transition hover:text-[#2563EB]"
              >
                Create
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <button
                type="button"
                onClick={() => onNavigateSection('institute-live-eclass')}
                className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-100 bg-[#F8FAFC] px-4 py-3.5 text-left transition hover:border-indigo-200 hover:bg-[#EEF2FF]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#EEF2FF] text-[#4338CA]">
                    <Calendar className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#1E1252] group-hover:text-[#4338CA]">Upcoming Classes</p>
                    <p className="text-[11px] font-medium text-slate-500">
                      {upcomingLiveCount} scheduled
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#4338CA] transition group-hover:translate-x-0.5" />
              </button>

              <button
                type="button"
                onClick={() => onNavigateSection('institute-live-eclass')}
                className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-100 bg-[#F8FAFC] px-4 py-3.5 text-left transition hover:border-indigo-200 hover:bg-[#EEF2FF]"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
                    <Tv className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#1E1252] group-hover:text-[#4338CA]">Live Classes</p>
                    <p className="text-[11px] font-medium text-slate-500">
                      {liveNowCount > 0 ? `${liveNowCount} Live Now` : `${liveClasses.length} Total`} · YouTube / Zoom / OBS
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#4338CA] transition group-hover:translate-x-0.5" />
              </button>
            </div>
          </section>

          {/* 5F. Additional Offerings Card */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
            <h3 className="text-base font-extrabold text-[#1E1252]">Additional Offerings</h3>

            <div className="mt-4 space-y-2.5">
              {[
                { label: 'Banners', sub: `${banners.length} Live`, icon: ImageIcon, onClick: () => setActiveModal('banners') },
                { label: 'Coupons', sub: `${coupons.length} Live`, icon: TicketPercent, onClick: () => setActiveModal('coupons') },
                {
                  label: 'Notice',
                  sub: recentNotices.length > 0 ? `${recentNotices.length} Published` : 'Publish school circular',
                  icon: Volume2,
                  onClick: () => setActiveModal('notices'),
                },
                {
                  label: '1:1 Sessions',
                  sub: 'Parent-teacher & doubt live',
                  icon: Users,
                  onClick: () => onNavigateSection('institute-interviews'),
                },
                {
                  label: 'Integrations',
                  sub: 'YouTube, Zoom, Razorpay & SSL',
                  icon: Globe,
                  onClick: () => setActiveModal('integrations'),
                },
              ].map((item) => {
                const ItemIcon = item.icon;
                return (
                  <button
                    key={item.label}
                    type="button"
                    onClick={item.onClick}
                    className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-slate-100 bg-[#F8FAFC] px-4 py-3 text-left transition hover:border-indigo-200 hover:bg-[#EEF2FF]"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#EEF2FF] text-[#4338CA]">
                        <ItemIcon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#1E1252] group-hover:text-[#4338CA]">{item.label}</p>
                        <p className="text-[11px] font-medium text-slate-500">{item.sub}</p>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#4338CA] transition group-hover:translate-x-0.5" />
                  </button>
                );
              })}
            </div>
          </section>

          {/* 5G. Sales, Fees & School Pulse Card */}
          <section className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-[#1E1252]">
                <BarChart3 className="h-4 w-4 text-[#4F46E5]" />
                Sales, Fees &amp; School Pulse
              </h3>
              <button
                type="button"
                onClick={() => onNavigateSection('institute-reports')}
                className="cursor-pointer text-xs font-bold text-[#4338CA] hover:underline"
              >
                Analytics →
              </button>
            </div>

            {/* Fee Settlement Wallet Strip */}
            <button
              type="button"
              onClick={onOpenWallet}
              className="mt-3 flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-indigo-200/80 bg-[#EEF2FF]/70 px-3.5 py-3 text-left transition hover:bg-[#EEF2FF]"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-gradient-to-r from-[#2563EB] to-[#4F46E5] text-white">
                  <Wallet className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-600">Fee Collection / Wallet</p>
                  <p className="truncate text-base font-black text-[#1E1252]">{availableBalance}</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#4338CA]" />
            </button>

            {/* Today's Live Activity Counters */}
            <div className="mt-3 grid grid-cols-2 gap-2">
              {[
                { label: 'Live Today', val: today?.liveClassesToday ?? 0, icon: Video, sec: 'institute-live-eclass' },
                { label: 'Tests Today', val: today?.activeTestsToday ?? 0, icon: ClipboardCheck, sec: 'institute-create-exam' },
                { label: 'PDFs Today', val: today?.studyMaterialsToday ?? 0, icon: FileText, sec: 'institute-live-eclass' },
                { label: 'Check-ins', val: today?.checkinsToday ?? 0, icon: Users, sec: 'institute-checkins' },
              ].map((row) => {
                const RowIcon = row.icon;
                return (
                  <button
                    key={row.label}
                    type="button"
                    onClick={() => onNavigateSection(row.sec)}
                    className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-2.5 py-2 text-left transition hover:border-indigo-300"
                  >
                    <RowIcon className="h-3.5 w-3.5 shrink-0 text-[#4F46E5]" />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#1E1252]">{row.val}</p>
                      <p className="truncate text-[10px] font-medium text-slate-500">{row.label}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Real Academic Progress Bar (from /api/center/dashboard-stats) */}
            {stats?.academicProgress && (
              <div className="mt-4 border-t border-slate-100 pt-3">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                  <span>Academic Progress</span>
                  <span className="font-extrabold text-[#4338CA]">
                    {stats.academicProgress.available ? `${stats.academicProgress.overallPercent}%` : '0%'}
                  </span>
                </div>
                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-indigo-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#2563EB] to-[#4F46E5] transition-all"
                    style={{ width: `${Math.min(100, Math.max(0, stats.academicProgress.overallPercent ?? 0))}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[10px] font-semibold text-slate-500">
                  <span>Completed: {stats.academicProgress.completedCount}</span>
                  <span>Active: {stats.academicProgress.inProgressCount}</span>
                  <span>Pending: {stats.academicProgress.notStartedCount}</span>
                </div>
              </div>
            )}

            {/* Compact 6-Month Enrollment Trend */}
            <div className="mt-4 border-t border-slate-100 pt-3">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                <span>6-Month Student Enrollment</span>
                <button
                  type="button"
                  onClick={() => onNavigateSection('institute-category-portal')}
                  className="cursor-pointer text-[#4338CA] hover:underline"
                >
                  ERP →
                </button>
              </div>
              {enrollmentHasData && enrollmentMonths.length > 0 ? (
                <svg viewBox="0 0 260 90" className="mt-2 h-24 w-full" role="img" aria-label="Student Enrollment Trend">
                  <defs>
                    <linearGradient id="schoolIndigoSpark" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#4F46E5" stopOpacity="0.3" />
                      <stop offset="100%" stopColor="#4F46E5" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>
                  {(() => {
                    const pts = enrollmentMonths.map((m, idx) => {
                      const x =
                        enrollmentMonths.length === 1
                          ? 130
                          : 18 + idx * (224 / (enrollmentMonths.length - 1));
                      const y = 68 - Math.round((m.count / enrollmentMax) * 48);
                      return { x, y, ...m };
                    });
                    const polyPoints = pts.map((p) => `${p.x},${p.y}`).join(' ');
                    const areaPath =
                      `M${pts[0].x},${pts[0].y} ` +
                      pts
                        .slice(1)
                        .map((p) => `L${p.x},${p.y}`)
                        .join(' ') +
                      ` L${pts[pts.length - 1].x},72 L${pts[0].x},72 Z`;
                    return (
                      <>
                        <path d={areaPath} fill="url(#schoolIndigoSpark)" />
                        <polyline
                          fill="none"
                          stroke="#4F46E5"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={polyPoints}
                        />
                        {pts.map((p) => (
                          <g key={p.key}>
                            <circle cx={p.x} cy={p.y} r="3" fill="#4F46E5" />
                            <text x={p.x} y="85" textAnchor="middle" fontSize="9" fontWeight="600" fill="#64748b">
                              {p.label}
                            </text>
                          </g>
                        ))}
                      </>
                    );
                  })()}
                </svg>
              ) : (
                <div className="mt-2 rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] px-3 py-3 text-center">
                  <p className="text-[11px] font-semibold text-slate-600">No enrollments logged yet</p>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('institute-category-portal')}
                    className="mt-1 cursor-pointer text-[11px] font-bold text-[#4338CA] hover:underline"
                  >
                    Add First Student →
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* INTERACTIVE MODALS (ELTNOY Unified Theme) */}
      {activeModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1E1252]/50 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h4 className="text-base font-extrabold text-[#1E1252]">
                {activeModal === 'how-to-use' && 'School Setup & Quick-Start Guide'}
                {activeModal === 'share-app' && 'Share Your Branded School App'}
                {activeModal === 'ads-growth' && 'ELTNOY Admission & Course Growth'}
                {activeModal === 'landing-page' && 'Stand-Alone Admission Landing Pages'}
                {activeModal === 'campaign' && 'Student & Parent Marketing Campaigns'}
                {activeModal === 'banners' && 'Manage App & Portal Banners'}
                {activeModal === 'coupons' && 'Manage Fee & Course Coupons'}
                {activeModal === 'notices' && 'Recent School Notices & Circulars'}
                {activeModal === 'integrations' && 'Connected School Integrations'}
              </h4>
              <button
                type="button"
                onClick={() => setActiveModal(null)}
                aria-label="Close modal"
                className="grid h-8 w-8 cursor-pointer place-items-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4">
              {activeModal === 'how-to-use' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between rounded-xl bg-[#EEF2FF] px-4 py-3">
                    <div>
                      <p className="text-xs font-bold text-slate-600">Current Setup Completion</p>
                      <p className="text-lg font-black text-[#4338CA]">{setupPercent}% Ready</p>
                    </div>
                    <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-[#4338CA]">
                      {setupChecklist.filter((i) => i.done).length} / {setupChecklist.length} Steps
                    </span>
                  </div>
                  <ul className="space-y-2">
                    {setupChecklist.map((item) => (
                      <li
                        key={item.label}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3.5 py-2.5"
                      >
                        <span className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                          <CheckCircle2
                            className={`h-4 w-4 shrink-0 ${item.done ? 'text-emerald-500' : 'text-slate-300'}`}
                          />
                          {item.label}
                        </span>
                        {!item.done && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveModal(null);
                              onNavigateSection(item.section);
                            }}
                            className="cursor-pointer text-xs font-bold text-[#4338CA] hover:underline"
                          >
                            Setup →
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {activeModal === 'share-app' && (
                <div className="space-y-4">
                  <p className="text-xs leading-relaxed text-slate-600">
                    Share your dedicated school web app &amp; student portal link with parents and students for live classes, CBT tests, and fee receipts.
                  </p>
                  <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] p-2.5">
                    <Globe className="h-4 w-4 shrink-0 text-[#4338CA]" />
                    <input
                      type="text"
                      readOnly
                      value={appPortalUrl}
                      className="w-full bg-transparent font-mono text-xs font-semibold text-slate-700 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleCopyAppLink}
                      className="shrink-0 cursor-pointer rounded-lg bg-gradient-to-r from-[#2563EB] to-[#4F46E5] px-3 py-1.5 text-xs font-bold text-white hover:brightness-110"
                    >
                      {copiedLink ? 'Copied!' : 'Copy'}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(`Join ${instituteName} on ELTNOY School Portal: ${appPortalUrl}`)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      Share on WhatsApp
                    </a>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModal(null);
                        if (onOpenPublicWebsite) onOpenPublicWebsite();
                        else onNavigateSection('institute-website');
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-200 bg-[#EEF2FF] px-4 py-2 text-xs font-bold text-[#4338CA] hover:bg-indigo-100"
                    >
                      Open Public School Portal →
                    </button>
                  </div>
                </div>
              )}

              {activeModal === 'ads-growth' && (
                <div className="space-y-3.5">
                  <div className="rounded-xl bg-[#EEF2FF] p-4">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[#4338CA]">
                      Managed Admission &amp; Course Growth
                    </p>
                    <p className="mt-1 text-sm font-bold text-[#1E1252]">
                      Target local parents &amp; students on Meta, Instagram, YouTube &amp; Google Ads
                    </p>
                    <p className="mt-1.5 text-xs text-slate-600">
                      Every lead flows straight into your School ERP enquiry pipeline alongside your branded website, CBT test series, and 50 GB cloud LMS.
                    </p>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModal(null);
                        onNavigateSection('institute-website');
                      }}
                      className="cursor-pointer rounded-xl border border-indigo-200 bg-white px-4 py-2 text-xs font-bold text-[#4338CA] hover:bg-[#EEF2FF]"
                    >
                      Configure School Website
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModal(null);
                        onNavigateSection('institute-settings');
                      }}
                      className="cursor-pointer rounded-xl bg-gradient-to-r from-[#2563EB] to-[#4F46E5] px-4 py-2 text-xs font-bold text-white hover:brightness-110"
                    >
                      Request Growth Setup →
                    </button>
                  </div>
                </div>
              )}

              {modalError && (
                <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
                  {modalError}
                </div>
              )}

              {activeModal === 'landing-page' && (
                <div className="space-y-4">
                  <form onSubmit={handleAddLandingPage} className="flex gap-2">
                    <input
                      type="text"
                      value={newLandingTitle}
                      onChange={(e) => setNewLandingTitle(e.target.value)}
                      placeholder="e.g., Admissions Open 2026–27 or Scholarship Test"
                      className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-[#4F46E5] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={modalSaving}
                      className="cursor-pointer rounded-xl bg-gradient-to-r from-[#2563EB] to-[#4F46E5] px-4 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60"
                    >
                      {modalSaving ? 'Saving…' : 'Create'}
                    </button>
                  </form>
                  {landingPages.length > 0 ? (
                    <ul className="space-y-2">
                      {landingPages.map((lp) => (
                        <li
                          key={lp.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-xs"
                        >
                          <span className="truncate font-bold text-[#1E1252]">{lp.title}</span>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="font-mono text-[11px] text-[#4338CA]">/{lp.slug}</span>
                            <button
                              type="button"
                              onClick={() => void handleRemoveRecord('landingPages', lp.id)}
                              disabled={modalSaving}
                              aria-label={`Remove ${lp.title}`}
                              className="cursor-pointer rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-center text-xs text-slate-500">
                      No stand-alone landing pages created yet. Create one above or customize your full website.
                    </p>
                  )}
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModal(null);
                        onNavigateSection('institute-website');
                      }}
                      className="cursor-pointer text-xs font-bold text-[#4338CA] hover:underline"
                    >
                      Open Full Website Builder →
                    </button>
                  </div>
                </div>
              )}

              {activeModal === 'campaign' && (
                <div className="space-y-4">
                  <form onSubmit={handleAddCampaign} className="space-y-2.5">
                    <input
                      type="text"
                      value={newCampaignName}
                      onChange={(e) => setNewCampaignName(e.target.value)}
                      placeholder="Campaign title (e.g., Board Exam Crash Course)"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-[#4F46E5] focus:outline-none"
                    />
                    <div className="flex gap-2">
                      <select
                        value={newCampaignChannel}
                        onChange={(e) => setNewCampaignChannel(e.target.value)}
                        className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-[#4F46E5] focus:outline-none"
                      >
                        <option value="WhatsApp & SMS">WhatsApp &amp; SMS</option>
                        <option value="Meta & Instagram Ads">Meta &amp; Instagram Ads</option>
                        <option value="App Push Notification">App Push Notification</option>
                      </select>
                      <button
                        type="submit"
                        disabled={modalSaving}
                        className="cursor-pointer rounded-xl bg-gradient-to-r from-[#2563EB] to-[#4F46E5] px-4 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60"
                      >
                        {modalSaving ? 'Saving…' : 'Launch'}
                      </button>
                    </div>
                  </form>
                  {campaigns.length > 0 ? (
                    <ul className="space-y-2">
                      {campaigns.map((c) => (
                        <li
                          key={c.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-xs"
                        >
                          <span className="truncate font-bold text-[#1E1252]">{c.name}</span>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="rounded-full bg-[#EEF2FF] px-2.5 py-0.5 text-[11px] font-bold text-[#4338CA]">
                              {c.channel}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleRemoveRecord('campaigns', c.id)}
                              disabled={modalSaving}
                              aria-label={`Remove ${c.name}`}
                              className="cursor-pointer rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-center text-xs text-slate-500">No campaigns created yet.</p>
                  )}
                </div>
              )}

              {activeModal === 'banners' && (
                <div className="space-y-4">
                  <form onSubmit={handleAddBanner} className="space-y-2.5">
                    <input
                      type="text"
                      value={newBannerTitle}
                      onChange={(e) => setNewBannerTitle(e.target.value)}
                      placeholder="Banner headline (e.g., New Batch Starting Monday)"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-[#4F46E5] focus:outline-none"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newBannerCta}
                        onChange={(e) => setNewBannerCta(e.target.value)}
                        placeholder="Button label"
                        className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-[#4F46E5] focus:outline-none"
                      />
                      <button
                        type="submit"
                        disabled={modalSaving}
                        className="cursor-pointer rounded-xl bg-gradient-to-r from-[#2563EB] to-[#4F46E5] px-4 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60"
                      >
                        {modalSaving ? 'Saving…' : 'Add Banner'}
                      </button>
                    </div>
                  </form>
                  {banners.length > 0 ? (
                    <ul className="space-y-2">
                      {banners.map((b) => (
                        <li
                          key={b.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-xs"
                        >
                          <span className="truncate font-bold text-[#1E1252]">{b.title}</span>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="rounded-md bg-[#EEF2FF] px-2 py-0.5 font-bold text-[#4338CA]">{b.cta}</span>
                            <button
                              type="button"
                              onClick={() => void handleRemoveRecord('banners', b.id)}
                              disabled={modalSaving}
                              aria-label={`Remove ${b.title}`}
                              className="cursor-pointer rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-center text-xs text-slate-500">No promotional banners live yet.</p>
                  )}
                </div>
              )}

              {activeModal === 'coupons' && (
                <div className="space-y-4">
                  <form onSubmit={handleAddCoupon} className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      value={newCouponCode}
                      onChange={(e) => setNewCouponCode(e.target.value)}
                      placeholder="Code (e.g., EARLYBIRD)"
                      className="min-w-[140px] flex-1 rounded-xl border border-slate-200 px-3 py-2 font-mono text-xs uppercase text-slate-800 focus:border-[#4F46E5] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={newCouponDiscount}
                      onChange={(e) => setNewCouponDiscount(e.target.value)}
                      placeholder="Discount (e.g., 20% OFF)"
                      className="w-32 rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-800 focus:border-[#4F46E5] focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={modalSaving}
                      className="cursor-pointer rounded-xl bg-gradient-to-r from-[#2563EB] to-[#4F46E5] px-4 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-60"
                    >
                      {modalSaving ? 'Saving…' : 'Create'}
                    </button>
                  </form>
                  {coupons.length > 0 ? (
                    <ul className="space-y-2">
                      {coupons.map((cp) => (
                        <li
                          key={cp.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-xs"
                        >
                          <span className="font-mono font-extrabold text-[#1E1252]">{cp.code}</span>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-bold text-emerald-700">
                              {cp.discount}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleRemoveRecord('coupons', cp.id)}
                              disabled={modalSaving}
                              aria-label={`Remove ${cp.code}`}
                              className="cursor-pointer rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-center text-xs text-slate-500">No fee or course discount coupons live yet.</p>
                  )}
                </div>
              )}

              {activeModal === 'notices' && (
                <div className="space-y-3">
                  {recentNotices.length > 0 ? (
                    <ul className="space-y-2">
                      {recentNotices.map((n) => (
                        <li
                          key={n.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-bold text-[#1E1252]">{n.title}</p>
                            <p className="text-[11px] text-slate-500">{n.audience || 'All Students & Parents'}</p>
                          </div>
                          <span className="shrink-0 text-[11px] font-semibold text-slate-500">
                            {n.issueDate || 'Published'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="rounded-xl border border-dashed border-slate-200 bg-[#F8FAFC] px-4 py-6 text-center text-xs text-slate-500">
                      No school notices published yet.
                    </p>
                  )}
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModal(null);
                        onNavigateSection('institute-category-portal');
                      }}
                      className="cursor-pointer rounded-xl bg-gradient-to-r from-[#2563EB] to-[#4F46E5] px-4 py-2 text-xs font-bold text-white hover:brightness-110"
                    >
                      Publish New Notice in ERP →
                    </button>
                  </div>
                </div>
              )}

              {activeModal === 'integrations' && (
                <div className="space-y-3">
                  <p className="text-xs text-slate-600">
                    Built-in ELTNOY integrations ready for your school workspace:
                  </p>
                  <ul className="space-y-2">
                    {[
                      { name: 'YouTube Unlisted Live & VOD', status: 'Connected · 0 B storage', sec: 'institute-live-eclass' },
                      { name: 'Zoom / OBS Studio RTMP', status: 'Ready for Live Classes', sec: 'institute-live-eclass' },
                      { name: 'Razorpay Fee Settlements', status: 'Active on Wallet & Fees', sec: 'institute-wallet' },
                      { name: 'Custom Domain & HTTPS SSL', status: 'Domain Integration', sec: 'institute-website-publish' },
                      { name: '50 GB Cloud Storage Vault', status: storage ? `${formatStorageBytes(storage.usedBytes)} used` : '0 B used', sec: 'institute-live-eclass' },
                    ].map((item) => (
                      <li
                        key={item.name}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-[#1E1252]">{item.name}</p>
                          <p className="text-[11px] font-medium text-emerald-700">{item.status}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveModal(null);
                            onNavigateSection(item.sec);
                          }}
                          className="shrink-0 cursor-pointer font-bold text-[#4338CA] hover:underline"
                        >
                          Open →
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
