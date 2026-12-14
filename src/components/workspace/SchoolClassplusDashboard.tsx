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
  Smartphone,
  Sparkles,
  TicketPercent,
  Tv,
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

export const SchoolClassplusDashboard: React.FC<SchoolClassplusDashboardProps> = ({
  instituteName,
  instituteCode,
  logoUrl,
  availableBalance,
  onNavigateSection,
  onOpenWallet,
  onOpenPublicWebsite,
}) => {
  const [lmsHub, setLmsHub] = useState<LmsHubPayload | null>(null);
  const [stats, setStats] = useState<SchoolDashboardStatsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [statsError, setStatsError] = useState<string | null>(null);

  const [copiedLink, setCopiedLink] = useState(false);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);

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
    setLoading(true);
    setStatsError(null);
    void Promise.all([
      apiRequest<LmsHubPayload>('/api/center/lms-hub').catch(() => null),
      apiRequest<SchoolDashboardStatsPayload>('/api/center/dashboard-stats').catch((err) => {
        if (active) {
          setStatsError(err instanceof Error ? err.message : 'Unable to load school dashboard stats.');
        }
        return null;
      }),
    ]).then(([hubPayload, statsPayload]) => {
      if (!active) return;
      if (hubPayload) setLmsHub(hubPayload);
      if (statsPayload) setStats(statsPayload);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const appPortalUrl = useMemo(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://eltnoy.com';
    return instituteCode ? `${origin}/?institute=${encodeURIComponent(instituteCode)}` : origin;
  }, [instituteCode]);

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

  const handleAddBanner = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newBannerTitle.trim();
    if (!title) return;
    setBanners((prev) => [{ id: `bn-${Date.now()}`, title, cta: newBannerCta.trim() || 'Explore' }, ...prev]);
    setNewBannerTitle('');
  };

  const handleAddCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const code = newCouponCode.trim().toUpperCase();
    if (!code) return;
    setCoupons((prev) => [{ id: `cp-${Date.now()}`, code, discount: newCouponDiscount.trim() || '10% OFF' }, ...prev]);
    setNewCouponCode('');
  };

  const handleAddLandingPage = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newLandingTitle.trim();
    if (!title) return;
    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    setLandingPages((prev) => [{ id: `lp-${Date.now()}`, title, slug: slug || 'admission' }, ...prev]);
    setNewLandingTitle('');
  };

  const handleAddCampaign = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newCampaignName.trim();
    if (!name) return;
    setCampaigns((prev) => [{ id: `cm-${Date.now()}`, name, channel: newCampaignChannel }, ...prev]);
    setNewCampaignName('');
  };

  return (
    <section
      id="institute-overview"
      className="scroll-mt-28 space-y-5 rounded-3xl bg-[#F4FAFD] p-3 sm:p-5"
    >
      {/* 1. Top Classplus Greeting Row */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h2 className="truncate text-2xl font-extrabold tracking-tight text-[#0F172A] sm:text-[28px]">
            Hi {instituteName},
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-2.5 text-sm">
            <span className="font-medium text-slate-500">Welcome to your Dashboard</span>
            <button
              type="button"
              onClick={() => setActiveModal('how-to-use')}
              className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[#009EE3] transition hover:text-[#0284C7] hover:underline"
            >
              Learn how to use
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Circular Setup Progress Ring */}
          <button
            type="button"
            onClick={() => setActiveModal('how-to-use')}
            title="School setup progress — click to view checklist"
            className="relative grid h-11 w-11 cursor-pointer place-items-center rounded-full bg-white shadow-2xs transition hover:scale-105"
          >
            <svg className="h-11 w-11 -rotate-90" viewBox="0 0 44 44" aria-hidden="true">
              <circle cx="22" cy="22" r={ringRadius} fill="none" stroke="#E2F1FA" strokeWidth="3.5" />
              <circle
                cx="22"
                cy="22"
                r={ringRadius}
                fill="none"
                stroke="#00A8E8"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
              />
            </svg>
            <span className="absolute text-[10px] font-extrabold text-[#009EE3]">
              {loading && !stats ? '…' : `${setupPercent}%`}
            </span>
          </button>

          {/* Profile Pill */}
          <button
            type="button"
            onClick={() => onNavigateSection('institute-profile')}
            className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-[#E6EFF8] bg-white px-3 py-1.5 shadow-2xs transition hover:border-[#00A8E8]/60"
          >
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={instituteName}
                className="h-8 w-8 rounded-full border border-slate-200 object-contain bg-white p-0.5"
              />
            ) : (
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#FEF3C7] text-xs font-extrabold text-[#B45309]">
                {getInitials(instituteName)}
              </span>
            )}
            <span className="max-w-[150px] truncate text-sm font-bold text-[#0F172A]">{instituteName}</span>
            <span className="relative flex items-center text-slate-500">
              <ChevronDown className="h-4 w-4" />
              <span className="absolute -right-0.5 -top-1 h-1.5 w-1.5 rounded-full bg-rose-500" />
            </span>
          </button>
        </div>
      </div>

      {/* 2. KYC Pending Alert Strip (Classplus Exact Card-in-Card Design) */}
      <div className="rounded-2xl border border-[#E6EFF8] bg-white p-2.5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FECACA]/70 bg-[#FEF2F2] px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#DC2626]/10 text-[#DC2626]">
              <AlertTriangle className="h-5 w-5" />
            </span>
            <p className="text-xs font-semibold text-[#0F172A] sm:text-sm">
              KYC Pending. Please complete your school KYC to continue receiving fee &amp; course settlements
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateSection('institute-profile')}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#00A8E8] px-5 py-2.5 text-xs font-bold text-white shadow-xs transition hover:bg-[#0284C7]"
          >
            Complete KYC
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {statsError && (
        <div
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-900"
        >
          Live school dashboard statistics could not be refreshed: {statsError}
        </div>
      )}

      {/* 3. Main Asymmetric 2-Column Classplus Workspace Grid */}
      <div className="grid gap-5 lg:grid-cols-12">
        {/* LEFT COLUMN (8 cols) */}
        <div className="space-y-5 lg:col-span-8">
          {/* 3A. Promotional Growth Banner ("We Run Admission Ads for YOU!") */}
          <div className="rounded-2xl border border-[#E6EFF8] bg-white p-3 shadow-2xs">
            <div
              className="relative overflow-hidden rounded-xl border border-[#E6EFF8] px-5 py-6 sm:px-7"
              style={{
                background: 'linear-gradient(105deg, #FFFFFF 0%, #F7FCFF 55%, #E4F5FF 100%)',
              }}
            >
              {/* Decorative rising green arrow & social pills on right */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-4 bottom-0 hidden h-full w-64 sm:block"
              >
                <svg viewBox="0 0 260 180" className="h-full w-full">
                  <path
                    d="M35 168 L178 48 L158 44 L228 20 L212 90 L198 70 L78 175 Z"
                    fill="#10B981"
                    opacity="0.18"
                  />
                  <path
                    d="M55 170 L185 56"
                    stroke="#10B981"
                    strokeWidth="6"
                    strokeLinecap="round"
                    opacity="0.55"
                  />
                </svg>
                <div className="absolute right-8 top-6 rounded-2xl border border-sky-200 bg-white/95 px-3 py-2 shadow-sm">
                  <p className="text-[10px] font-black uppercase tracking-wider text-[#009EE3]">ELTNOY Advantage</p>
                  <p className="mt-0.5 text-xs font-extrabold text-[#0F172A]">CBT + LMS + School ERP</p>
                  <p className="text-[10px] font-semibold text-emerald-600">50 GB Cloud Included</p>
                </div>
                <div className="absolute bottom-5 right-10 flex items-center gap-2">
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-[#0088FF] text-[10px] font-black text-white shadow-sm">
                    Meta
                  </span>
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-[#10B981] text-[10px] font-black text-white shadow-sm">
                    WA
                  </span>
                  <span className="grid h-9 w-9 place-items-center rounded-full bg-[#EC4899] text-[10px] font-black text-white shadow-sm">
                    IG
                  </span>
                </div>
              </div>

              <div className="relative z-10 max-w-lg">
                <div className="flex flex-wrap items-center gap-2.5 text-xs font-extrabold text-[#0F172A]">
                  <span className="inline-flex items-center gap-1.5 text-sm font-black tracking-tight text-[#0F172A]">
                    <span className="grid h-5 w-5 place-items-center rounded-md bg-[#00A8E8] text-white">
                      <Sparkles className="h-3 w-3" />
                    </span>
                    ELTNOY
                  </span>
                  <span className="text-slate-300">|</span>
                  <span className="font-bold text-[#0088FF]">Meta &amp; Google Ads</span>
                </div>

                <h3 className="mt-2.5 text-2xl font-black tracking-tight text-[#0F172A] sm:text-3xl">
                  We Run Admission Ads{' '}
                  <span className="text-[#0088FF] underline decoration-[#00A8E8]/50 decoration-4 underline-offset-4">
                    for YOU!
                  </span>
                </h3>

                <p className="mt-2 text-xs font-medium text-slate-600 sm:text-sm">
                  Let ELTNOY handle your school admission &amp; course ads while you{' '}
                  <strong className="font-bold text-[#0088FF]">focus on teaching!</strong>
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setActiveModal('ads-growth')}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#0088FF] px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-sky-500/20 transition hover:bg-[#0284C7] sm:text-sm"
                  >
                    Click to Know More
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('institute-create-exam')}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#BAE6FD] bg-white px-4 py-2 text-xs font-bold text-[#009EE3] transition hover:bg-[#E6F7FF]"
                  >
                    Launch CBT Test Portal
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 3B. Two Equal Quick-Launch Cards: Create Website & Your App */}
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
              className="group flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[#E6EFF8] bg-white p-5 text-left shadow-2xs transition hover:-translate-y-0.5 hover:border-[#00A8E8]/60 hover:shadow-md"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#E0F5FE] text-[#009EE3]">
                  <Layers className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-[#009EE3]">Create Website</span>
                    <span className="rounded-md border border-amber-400 bg-amber-50/70 px-2 py-0.5 text-[11px] font-semibold text-amber-600">
                      Premium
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
                      className="inline-flex cursor-pointer items-center gap-1 text-[#009EE3] hover:underline"
                    >
                      <Globe className="h-3.5 w-3.5" />
                      Domain Integration
                    </button>
                  </div>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[#009EE3] transition group-hover:translate-x-0.5" />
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
              className="group flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-[#E6EFF8] bg-white p-5 text-left shadow-2xs transition hover:-translate-y-0.5 hover:border-[#00A8E8]/60 hover:shadow-md"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#E0F5FE] text-[#009EE3]">
                  <Smartphone className="h-5 w-5" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-base font-bold text-[#009EE3]">Your App</span>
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
                      className="inline-flex cursor-pointer items-center gap-1 hover:text-[#009EE3]"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                      Share
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyAppLink}
                      className="inline-flex cursor-pointer items-center gap-1 hover:text-[#009EE3]"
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
              <ChevronRight className="h-5 w-5 shrink-0 text-[#009EE3] transition group-hover:translate-x-0.5" />
            </div>
          </div>

          {/* 3C. "Our Offerings" White Container (Classplus 2-Column Cards + ELTNOY Advantages) */}
          <section className="rounded-2xl border border-[#E6EFF8] bg-white p-5 shadow-2xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#0F172A]">Our Offerings</h3>
              <span className="rounded-full bg-[#E6F7FF] px-3 py-1 text-[11px] font-bold text-[#009EE3]">
                LMS + Advanced CBT + School ERP
              </span>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* 1. Course */}
              <div className="flex flex-col justify-between rounded-2xl border border-[#E2ECF5] bg-white p-5 transition hover:border-[#00A8E8]/60 hover:shadow-xs">
                <div>
                  <div className="flex items-start gap-3.5">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#E0F5FE] text-[#009EE3]">
                      <BookOpen className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <h4 className="text-base font-extrabold text-[#0F172A]">Course</h4>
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
                  className="mt-5 inline-flex w-fit cursor-pointer items-center gap-1.5 text-sm font-bold text-[#009EE3] transition hover:text-[#0284C7]"
                >
                  Create Course
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              {/* 2. Landing Page (Premium) */}
              <div className="flex flex-col justify-between rounded-2xl border border-[#E2ECF5] bg-white p-5 transition hover:border-[#00A8E8]/60 hover:shadow-xs">
                <div>
                  <div className="flex items-start gap-3.5">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#E0F5FE] text-[#009EE3]">
                      <LayoutTemplate className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-base font-extrabold text-[#0F172A]">Landing Page</h4>
                        <span className="rounded-md border border-amber-400 bg-amber-50/70 px-2 py-0.5 text-[11px] font-semibold text-amber-600">
                          Premium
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
                    Boost your admission conversions with stand alone landing pages
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModal('landing-page')}
                  className="mt-5 inline-flex w-fit cursor-pointer items-center gap-1.5 text-sm font-bold text-[#009EE3] transition hover:text-[#0284C7]"
                >
                  Create Landing Page
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              {/* 3. Test Portal (Flagship Advanced CBT) */}
              <div className="flex flex-col justify-between rounded-2xl border border-[#BAE6FD] bg-gradient-to-br from-white to-[#F4FAFD] p-5 transition hover:border-[#00A8E8] hover:shadow-xs">
                <div>
                  <div className="flex items-start gap-3.5">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#E0F5FE] text-[#009EE3]">
                      <ClipboardCheck className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-base font-extrabold text-[#0F172A]">Test Portal</h4>
                        <span className="rounded-md border border-[#7DD3FC] bg-[#E6F7FF] px-2 py-0.5 text-[11px] font-bold text-[#009EE3]">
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
                    className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-bold text-[#009EE3] transition hover:text-[#0284C7]"
                  >
                    Create Test
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('institute-cbt-center')}
                    className="cursor-pointer text-xs font-bold text-slate-500 hover:text-[#009EE3]"
                  >
                    Open CBT Center
                  </button>
                </div>
              </div>

              {/* 4. Campaign (Premium) */}
              <div className="flex flex-col justify-between rounded-2xl border border-[#E2ECF5] bg-white p-5 transition hover:border-[#00A8E8]/60 hover:shadow-xs">
                <div>
                  <div className="flex items-start gap-3.5">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#E0F5FE] text-[#009EE3]">
                      <Megaphone className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-base font-extrabold text-[#0F172A]">Campaign</h4>
                        <span className="rounded-md border border-amber-400 bg-amber-50/70 px-2 py-0.5 text-[11px] font-semibold text-amber-600">
                          Premium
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
                  className="mt-5 inline-flex w-fit cursor-pointer items-center gap-1.5 text-sm font-bold text-[#009EE3] transition hover:text-[#0284C7]"
                >
                  Create Campaign
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              {/* 5. School ERP & Batches (ELTNOY Advantage) */}
              <div className="flex flex-col justify-between rounded-2xl border border-[#E2ECF5] bg-white p-5 transition hover:border-[#00A8E8]/60 hover:shadow-xs">
                <div>
                  <div className="flex items-start gap-3.5">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#E0F5FE] text-[#009EE3]">
                      <GraduationCap className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-base font-extrabold text-[#0F172A]">School ERP &amp; Batches</h4>
                        <span className="rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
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
                  className="mt-5 inline-flex w-fit cursor-pointer items-center gap-1.5 text-sm font-bold text-[#009EE3] transition hover:text-[#0284C7]"
                >
                  Open School ERP
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              {/* 6. 50 GB Free Cloud Vault (ELTNOY Advantage) */}
              <div className="flex flex-col justify-between rounded-2xl border border-[#E2ECF5] bg-white p-5 transition hover:border-[#00A8E8]/60 hover:shadow-xs">
                <div>
                  <div className="flex items-start gap-3.5">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#E0F5FE] text-[#009EE3]">
                      <Cloud className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-base font-extrabold text-[#0F172A]">50 GB Cloud Vault</h4>
                        <span className="rounded-md border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                          Free 1 Yr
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
                  <div className="mt-3.5 h-2 w-full overflow-hidden rounded-full bg-[#E6EFF8]">
                    <div
                      className="h-full rounded-full bg-[#00A8E8]"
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
                  className="mt-4 inline-flex w-fit cursor-pointer items-center gap-1.5 text-sm font-bold text-[#009EE3] transition hover:text-[#0284C7]"
                >
                  Manage Storage
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          </section>

          {/* 3D-Left. Flagship Advanced CBT Test Portal Command Strip (ELTNOY Edge over Classplus) */}
          <section className="rounded-2xl border border-[#BAE6FD] bg-white p-5 shadow-2xs sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="flex items-center gap-2 text-base font-extrabold text-[#0F172A]">
                  <ClipboardCheck className="h-5 w-5 text-[#009EE3]" />
                  Advanced CBT Test Portal Suite
                </h3>
                <p className="mt-0.5 text-xs font-medium text-slate-500">
                  Auto-grading, negative marking, instant merit ranks, QR admit cards &amp; exam-day check-in
                </p>
              </div>
              <span className="rounded-full bg-[#E6F7FF] px-3 py-1 text-[11px] font-bold text-[#009EE3]">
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
                  className="group flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#E6EFF8] bg-[#F4FAFD] px-3.5 py-3 text-left transition hover:border-[#00A8E8] hover:bg-[#E6F7FF]"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold text-[#0F172A] group-hover:text-[#009EE3]">{tile.label}</p>
                    <p className="mt-0.5 truncate text-[11px] font-medium text-slate-500">{tile.desc}</p>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#009EE3] transition group-hover:translate-x-0.5" />
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN (4 cols) */}
        <div className="space-y-5 lg:col-span-4">
          {/* 3D. Classes Card (Exact Classplus Right Top Card) */}
          <section className="rounded-2xl border border-[#E6EFF8] bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#0F172A]">Classes</h3>
              <button
                type="button"
                onClick={() => onNavigateSection('institute-live-eclass')}
                className="inline-flex cursor-pointer items-center gap-1 text-sm font-bold text-[#009EE3] transition hover:text-[#0284C7]"
              >
                Create
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <button
                type="button"
                onClick={() => onNavigateSection('institute-live-eclass')}
                className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl bg-[#F4FAFD] px-4 py-3.5 text-left transition hover:bg-[#E6F7FF]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#DFF3FD] text-[#009EE3]">
                    <Calendar className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#009EE3]">Upcoming Classes</p>
                    <p className="text-[11px] font-medium text-slate-500">
                      {upcomingLiveCount} scheduled
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#009EE3] transition group-hover:translate-x-0.5" />
              </button>

              <button
                type="button"
                onClick={() => onNavigateSection('institute-live-eclass')}
                className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl bg-[#F4FAFD] px-4 py-3.5 text-left transition hover:bg-[#E6F7FF]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#DFF3FD] text-[#009EE3]">
                    <Tv className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#009EE3]">Live Classes</p>
                    <p className="text-[11px] font-medium text-slate-500">
                      {liveNowCount > 0 ? `${liveNowCount} Live Now` : `${liveClasses.length} Total`} · YouTube / Zoom / OBS
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#009EE3] transition group-hover:translate-x-0.5" />
              </button>
            </div>
          </section>

          {/* 3E. Additional Offerings Card (Exact Classplus Right Middle Card) */}
          <section className="rounded-2xl border border-[#E6EFF8] bg-white p-5 shadow-2xs">
            <h3 className="text-base font-extrabold text-[#0F172A]">Additional Offerings</h3>

            <div className="mt-4 space-y-3">
              <button
                type="button"
                onClick={() => setActiveModal('banners')}
                className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl bg-[#F4FAFD] px-4 py-3.5 text-left transition hover:bg-[#E6F7FF]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#DFF3FD] text-[#009EE3]">
                    <ImageIcon className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#009EE3]">Banners</p>
                    <p className="text-[11px] font-medium text-slate-500">{banners.length} Live</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#009EE3] transition group-hover:translate-x-0.5" />
              </button>

              <button
                type="button"
                onClick={() => setActiveModal('coupons')}
                className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl bg-[#F4FAFD] px-4 py-3.5 text-left transition hover:bg-[#E6F7FF]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#DFF3FD] text-[#009EE3]">
                    <TicketPercent className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#009EE3]">Coupons</p>
                    <p className="text-[11px] font-medium text-slate-500">{coupons.length} Live</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#009EE3] transition group-hover:translate-x-0.5" />
              </button>

              <button
                type="button"
                onClick={() => setActiveModal('notices')}
                className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl bg-[#F4FAFD] px-4 py-3.5 text-left transition hover:bg-[#E6F7FF]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#DFF3FD] text-[#009EE3]">
                    <Volume2 className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#009EE3]">Notice</p>
                    <p className="text-[11px] font-medium text-slate-500">
                      {recentNotices.length > 0 ? `${recentNotices.length} Published` : 'Publish school circular'}
                    </p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#009EE3] transition group-hover:translate-x-0.5" />
              </button>

              <button
                type="button"
                onClick={() => onNavigateSection('institute-interviews')}
                className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl bg-[#F4FAFD] px-4 py-3.5 text-left transition hover:bg-[#E6F7FF]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#DFF3FD] text-[#009EE3]">
                    <Users className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#009EE3]">1:1 Sessions</p>
                    <p className="text-[11px] font-medium text-slate-500">Parent-teacher &amp; doubt live</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#009EE3] transition group-hover:translate-x-0.5" />
              </button>

              <button
                type="button"
                onClick={() => setActiveModal('integrations')}
                className="group flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl bg-[#F4FAFD] px-4 py-3.5 text-left transition hover:bg-[#E6F7FF]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#DFF3FD] text-[#009EE3]">
                    <Globe className="h-4.5 w-4.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#009EE3]">Integrations</p>
                    <p className="text-[11px] font-medium text-slate-500">YouTube, Zoom, Razorpay &amp; SSL</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#009EE3] transition group-hover:translate-x-0.5" />
              </button>
            </div>
          </section>

          {/* 3F. Live School Insights, Enrollment Sparkline & Fee Wallet */}
          <section className="rounded-2xl border border-[#E6EFF8] bg-white p-5 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-[#0F172A]">
                <BarChart3 className="h-4 w-4 text-[#009EE3]" />
                Sales, Fees &amp; School Pulse
              </h3>
              <button
                type="button"
                onClick={() => onNavigateSection('institute-reports')}
                className="cursor-pointer text-xs font-bold text-[#009EE3] hover:underline"
              >
                Analytics →
              </button>
            </div>

            {/* Fee Settlement Wallet Strip */}
            <button
              type="button"
              onClick={onOpenWallet}
              className="mt-3 flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#BAE6FD] bg-[#F4FAFD] px-3.5 py-3 text-left transition hover:bg-[#E6F7FF]"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[#00A8E8] text-white">
                  <Wallet className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-slate-500">Fee Collection / Wallet</p>
                  <p className="truncate text-base font-black text-[#0F172A]">{availableBalance}</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#009EE3]" />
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
                    className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#E6EFF8] bg-white px-2.5 py-2 text-left transition hover:border-[#00A8E8]"
                  >
                    <RowIcon className="h-3.5 w-3.5 shrink-0 text-[#009EE3]" />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#0F172A]">{row.val}</p>
                      <p className="truncate text-[10px] font-medium text-slate-500">{row.label}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Compact 6-Month Enrollment Trend */}
            <div className="mt-4 border-t border-slate-100 pt-3">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
                <span>6-Month Student Enrollment</span>
                <button
                  type="button"
                  onClick={() => onNavigateSection('institute-category-portal')}
                  className="cursor-pointer text-[#009EE3] hover:underline"
                >
                  ERP →
                </button>
              </div>
              {enrollmentHasData && enrollmentMonths.length > 0 ? (
                <svg viewBox="0 0 260 90" className="mt-2 h-24 w-full" role="img" aria-label="Student Enrollment Trend">
                  <defs>
                    <linearGradient id="schoolCyanSpark" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#00A8E8" stopOpacity="0.3" />
                      <stop offset="100%" stopColor="#00A8E8" stopOpacity="0.02" />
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
                        <path d={areaPath} fill="url(#schoolCyanSpark)" />
                        <polyline
                          fill="none"
                          stroke="#00A8E8"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={polyPoints}
                        />
                        {pts.map((p) => (
                          <g key={p.key}>
                            <circle cx={p.x} cy={p.y} r="3" fill="#00A8E8" />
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
                <div className="mt-2 rounded-xl border border-dashed border-slate-200 bg-[#F4FAFD] px-3 py-3 text-center">
                  <p className="text-[11px] font-semibold text-slate-600">No enrollments logged yet</p>
                  <button
                    type="button"
                    onClick={() => onNavigateSection('institute-category-portal')}
                    className="mt-1 cursor-pointer text-[11px] font-bold text-[#009EE3] hover:underline"
                  >
                    Add First Student →
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* INTERACTIVE MODALS */}
      {activeModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          onClick={() => setActiveModal(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-[#E6EFF8] bg-white p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h4 className="text-base font-extrabold text-[#0F172A]">
                {activeModal === 'how-to-use' && 'School Setup & Quick-Start Guide'}
                {activeModal === 'share-app' && 'Share Your Branded School App'}
                {activeModal === 'ads-growth' && 'ELTNOY Admission & Course Growth Ads'}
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

            {/* Modal Body */}
            <div className="mt-4">
              {activeModal === 'how-to-use' && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between rounded-xl bg-[#F4FAFD] px-4 py-3">
                    <div>
                      <p className="text-xs font-bold text-slate-600">Current Setup Completion</p>
                      <p className="text-lg font-black text-[#009EE3]">{setupPercent}% Ready</p>
                    </div>
                    <span className="rounded-full bg-[#E6F7FF] px-3 py-1 text-xs font-bold text-[#009EE3]">
                      {setupChecklist.filter((i) => i.done).length} / {setupChecklist.length} Steps
                    </span>
                  </div>
                  <ul className="space-y-2">
                    {setupChecklist.map((item) => (
                      <li
                        key={item.label}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#E6EFF8] px-3.5 py-2.5"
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
                            className="cursor-pointer text-xs font-bold text-[#009EE3] hover:underline"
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
                  <div className="flex items-center gap-2 rounded-xl border border-[#E6EFF8] bg-[#F4FAFD] p-2.5">
                    <Globe className="h-4 w-4 shrink-0 text-[#009EE3]" />
                    <input
                      type="text"
                      readOnly
                      value={appPortalUrl}
                      className="w-full bg-transparent text-xs font-mono font-semibold text-slate-700 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleCopyAppLink}
                      className="shrink-0 cursor-pointer rounded-lg bg-[#00A8E8] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#0284C7]"
                    >
                      {copiedLink ? 'Copied!' : 'Copy'}
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href={`https://wa.me/?text=${encodeURIComponent(`Join ${instituteName} on ELTNOY School App: ${appPortalUrl}`)}`}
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
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#BAE6FD] bg-[#E6F7FF] px-4 py-2 text-xs font-bold text-[#009EE3] hover:bg-[#D5F1FF]"
                    >
                      Open Public School Portal →
                    </button>
                  </div>
                </div>
              )}

              {activeModal === 'ads-growth' && (
                <div className="space-y-3.5">
                  <div className="rounded-xl bg-[#F4FAFD] p-4">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[#009EE3]">
                      Managed Admission &amp; Course Growth
                    </p>
                    <p className="mt-1 text-sm font-bold text-[#0F172A]">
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
                      className="cursor-pointer rounded-xl border border-[#BAE6FD] bg-white px-4 py-2 text-xs font-bold text-[#009EE3] hover:bg-[#F4FAFD]"
                    >
                      Configure School Website
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModal(null);
                        onNavigateSection('institute-settings');
                      }}
                      className="cursor-pointer rounded-xl bg-[#00A8E8] px-4 py-2 text-xs font-bold text-white hover:bg-[#0284C7]"
                    >
                      Request Growth Setup →
                    </button>
                  </div>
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
                      className="flex-1 rounded-xl border border-[#E2ECF5] px-3 py-2 text-xs text-slate-800 focus:border-[#00A8E8] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="cursor-pointer rounded-xl bg-[#00A8E8] px-4 py-2 text-xs font-bold text-white hover:bg-[#0284C7]"
                    >
                      Create
                    </button>
                  </form>
                  {landingPages.length > 0 ? (
                    <ul className="space-y-2">
                      {landingPages.map((lp) => (
                        <li
                          key={lp.id}
                          className="flex items-center justify-between rounded-xl border border-[#E6EFF8] bg-[#F4FAFD] px-3.5 py-2.5 text-xs"
                        >
                          <span className="font-bold text-[#0F172A]">{lp.title}</span>
                          <span className="font-mono text-[11px] text-[#009EE3]">/{lp.slug}</span>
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
                      className="cursor-pointer text-xs font-bold text-[#009EE3] hover:underline"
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
                      className="w-full rounded-xl border border-[#E2ECF5] px-3 py-2 text-xs text-slate-800 focus:border-[#00A8E8] focus:outline-none"
                    />
                    <div className="flex gap-2">
                      <select
                        value={newCampaignChannel}
                        onChange={(e) => setNewCampaignChannel(e.target.value)}
                        className="flex-1 rounded-xl border border-[#E2ECF5] bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-[#00A8E8] focus:outline-none"
                      >
                        <option value="WhatsApp & SMS">WhatsApp &amp; SMS</option>
                        <option value="Meta & Instagram Ads">Meta &amp; Instagram Ads</option>
                        <option value="App Push Notification">App Push Notification</option>
                      </select>
                      <button
                        type="submit"
                        className="cursor-pointer rounded-xl bg-[#00A8E8] px-4 py-2 text-xs font-bold text-white hover:bg-[#0284C7]"
                      >
                        Launch
                      </button>
                    </div>
                  </form>
                  {campaigns.length > 0 ? (
                    <ul className="space-y-2">
                      {campaigns.map((c) => (
                        <li
                          key={c.id}
                          className="flex items-center justify-between rounded-xl border border-[#E6EFF8] bg-[#F4FAFD] px-3.5 py-2.5 text-xs"
                        >
                          <span className="font-bold text-[#0F172A]">{c.name}</span>
                          <span className="rounded-full bg-[#E6F7FF] px-2.5 py-0.5 text-[11px] font-bold text-[#009EE3]">
                            {c.channel}
                          </span>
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
                      className="w-full rounded-xl border border-[#E2ECF5] px-3 py-2 text-xs text-slate-800 focus:border-[#00A8E8] focus:outline-none"
                    />
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newBannerCta}
                        onChange={(e) => setNewBannerCta(e.target.value)}
                        placeholder="Button label"
                        className="flex-1 rounded-xl border border-[#E2ECF5] px-3 py-2 text-xs text-slate-800 focus:border-[#00A8E8] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="cursor-pointer rounded-xl bg-[#00A8E8] px-4 py-2 text-xs font-bold text-white hover:bg-[#0284C7]"
                      >
                        Add Banner
                      </button>
                    </div>
                  </form>
                  {banners.length > 0 ? (
                    <ul className="space-y-2">
                      {banners.map((b) => (
                        <li
                          key={b.id}
                          className="flex items-center justify-between rounded-xl border border-[#E6EFF8] bg-[#F4FAFD] px-3.5 py-2.5 text-xs"
                        >
                          <span className="font-bold text-[#0F172A]">{b.title}</span>
                          <span className="rounded-md bg-[#E6F7FF] px-2 py-0.5 font-bold text-[#009EE3]">{b.cta}</span>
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
                      className="flex-1 min-w-[140px] rounded-xl border border-[#E2ECF5] px-3 py-2 text-xs font-mono uppercase text-slate-800 focus:border-[#00A8E8] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={newCouponDiscount}
                      onChange={(e) => setNewCouponDiscount(e.target.value)}
                      placeholder="Discount (e.g., 20% OFF)"
                      className="w-32 rounded-xl border border-[#E2ECF5] px-3 py-2 text-xs text-slate-800 focus:border-[#00A8E8] focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="cursor-pointer rounded-xl bg-[#00A8E8] px-4 py-2 text-xs font-bold text-white hover:bg-[#0284C7]"
                    >
                      Create
                    </button>
                  </form>
                  {coupons.length > 0 ? (
                    <ul className="space-y-2">
                      {coupons.map((cp) => (
                        <li
                          key={cp.id}
                          className="flex items-center justify-between rounded-xl border border-[#E6EFF8] bg-[#F4FAFD] px-3.5 py-2.5 text-xs"
                        >
                          <span className="font-mono font-extrabold text-[#0F172A]">{cp.code}</span>
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-bold text-emerald-700">
                            {cp.discount}
                          </span>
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
                          className="flex items-center justify-between gap-2 rounded-xl border border-[#E6EFF8] bg-[#F4FAFD] px-3.5 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-bold text-[#0F172A]">{n.title}</p>
                            <p className="text-[11px] text-slate-500">{n.audience || 'All Students & Parents'}</p>
                          </div>
                          <span className="shrink-0 text-[11px] font-semibold text-slate-500">
                            {n.issueDate || 'Published'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="rounded-xl border border-dashed border-slate-200 bg-[#F4FAFD] px-4 py-6 text-center text-xs text-slate-500">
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
                      className="cursor-pointer rounded-xl bg-[#00A8E8] px-4 py-2 text-xs font-bold text-white hover:bg-[#0284C7]"
                    >
                      Publish New Notice in ERP →
                    </button>
                  </div>
                </div>
              )}

              {activeModal === 'integrations' && (
                <div className="space-y-3">
                  <p className="text-xs text-slate-600">
                    Built-in ELTNOY integrations already ready for your school workspace:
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
                        className="flex items-center justify-between gap-2 rounded-xl border border-[#E6EFF8] bg-[#F4FAFD] px-3.5 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-[#0F172A]">{item.name}</p>
                          <p className="text-[11px] font-medium text-emerald-700">{item.status}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveModal(null);
                            onNavigateSection(item.sec);
                          }}
                          className="shrink-0 cursor-pointer font-bold text-[#009EE3] hover:underline"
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
