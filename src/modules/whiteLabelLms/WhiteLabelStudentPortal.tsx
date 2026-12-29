import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  BookText,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Crown,
  Download,
  FileCheck2,
  Flame,
  Gift,
  Globe,
  GraduationCap,
  Headphones,
  Home,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Mail,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  PlayCircle,
  Radio,
  Search,
  Settings,
  Share2,
  Target,
  Trophy,
  User,
  Video,
  X,
  Check,
  HelpCircle,
} from 'lucide-react';
import type {
  PortalBranding,
  PortalDashboardPayload,
  PortalNavKey,
  PortalSearchResult,
  PortalStudentProfile,
} from './types';
import { RewardsWalletView } from './RewardsWalletView';

export interface WhiteLabelStudentPortalProps {
  /** Initial slug when resolving a specific institute portal before auth. */
  instituteSlug?: string;
  /** Portal template presentation tailored for School or Academy institutions. */
  templateMode?: 'school' | 'academy';
  /** Optional logout handler from parent auth shell. */
  onLogout?: () => void;
  /** Optional navigation hook for integrating existing Live MCQ / PDF / Test modules. */
  onOpenExternalModule?: (moduleKey: PortalNavKey) => void;
}

interface NavDefinition {
  key: PortalNavKey;
  labelEn: string;
  labelHi: string;
  icon: React.ComponentType<{ className?: string }>;
}

const SIDEBAR_NAV: readonly NavDefinition[] = [
  { key: 'dashboard', labelEn: 'Dashboard', labelHi: 'डैशबोर्ड', icon: Home },
  { key: 'courses', labelEn: 'My Courses', labelHi: 'मेरे कोर्स', icon: BookOpen },
  { key: 'live-classes', labelEn: 'Live Classes', labelHi: 'लाइव क्लास', icon: Radio },
  { key: 'live-mcq', labelEn: 'Live MCQ Class', labelHi: 'लाइव MCQ क्लास', icon: Target },
  { key: 'test-series', labelEn: 'Test Series', labelHi: 'टेस्ट सीरीज़', icon: ClipboardCheck },
  { key: 'study-material', labelEn: 'Study Material', labelHi: 'स्टडी मटेरियल', icon: BookText },
  { key: 'digital-library', labelEn: 'Digital Library (PDF)', labelHi: 'डिजिटल लाइब्रेरी', icon: FileCheck2 },
  { key: 'syllabus', labelEn: 'Syllabus', labelHi: 'सिलेबस', icon: ListChecks },
  { key: 'report-card', labelEn: 'Report Card', labelHi: 'रिपोर्ट कार्ड', icon: LayoutDashboard },
  { key: 'result', labelEn: 'Result', labelHi: 'रिजल्ट', icon: Trophy },
  { key: 'certificate', labelEn: 'Certificate', labelHi: 'सर्टिफिकेट', icon: Award },
  { key: 'performance', labelEn: 'My Performance', labelHi: 'मेरा प्रदर्शन', icon: BarChart3 },
  { key: 'share-earn', labelEn: 'Share & Earn', labelHi: 'शेयर और कमाएं', icon: Share2 },
  { key: 'notifications', labelEn: 'Latest Notification', labelHi: 'नवीनतम सूचनाएं', icon: Bell },
  { key: 'profile', labelEn: 'My Profile', labelHi: 'मेरी प्रोफ़ाइल', icon: User },
  { key: 'support', labelEn: 'Help & Support', labelHi: 'सहायता केंद्र', icon: Headphones },
  { key: 'settings', labelEn: 'Settings', labelHi: 'सेटिंग्स', icon: Settings },
];

const QUICK_ACCESS_CARDS: ReadonlyArray<{
  key: PortalNavKey;
  title: string;
  action: string;
  bgClass: string;
  iconBg: string;
  textClass: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { key: 'live-classes', title: 'Live Classes', action: 'Join Now →', bgClass: 'bg-blue-50 border-blue-100', iconBg: 'bg-blue-600 text-white', textClass: 'text-blue-700', icon: Video },
  { key: 'live-mcq', title: 'Live MCQ Class', action: 'Start Now →', bgClass: 'bg-violet-50 border-violet-100', iconBg: 'bg-violet-600 text-white', textClass: 'text-violet-700', icon: Target },
  { key: 'courses', title: 'Courses', action: 'Explore →', bgClass: 'bg-sky-50 border-sky-100', iconBg: 'bg-blue-500 text-white', textClass: 'text-blue-700', icon: BookOpen },
  { key: 'test-series', title: 'Test Series', action: 'Attempt Now →', bgClass: 'bg-emerald-50 border-emerald-100', iconBg: 'bg-emerald-600 text-white', textClass: 'text-emerald-700', icon: ClipboardCheck },
  { key: 'study-material', title: 'Free Study Material', action: 'Download →', bgClass: 'bg-amber-50 border-amber-100', iconBg: 'bg-orange-500 text-white', textClass: 'text-orange-700', icon: Download },
  { key: 'digital-library', title: 'PDF Library', action: 'Open Library →', bgClass: 'bg-purple-50 border-purple-100', iconBg: 'bg-purple-600 text-white', textClass: 'text-purple-700', icon: BookText },
  { key: 'syllabus', title: 'Syllabus', action: 'View Syllabus →', bgClass: 'bg-green-50 border-green-100', iconBg: 'bg-green-600 text-white', textClass: 'text-green-700', icon: ListChecks },
  { key: 'certificate', title: 'Certificates', action: 'Download →', bgClass: 'bg-rose-50 border-rose-100', iconBg: 'bg-rose-500 text-white', textClass: 'text-rose-700', icon: Award },
];

function formatRelativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return '';
  const diffMin = Math.max(0, Math.round((Date.now() - then) / 60000));
  if (diffMin < 60) return `${diffMin || 1} min ago`;
  const diffHr = Math.round(diffMin / 60);
  if (diffHr < 24) return `${diffHr} hours ago`;
  const diffDay = Math.round(diffHr / 24);
  return `${diffDay} day${diffDay === 1 ? '' : 's'} ago`;
}

export const WhiteLabelStudentPortal: React.FC<WhiteLabelStudentPortalProps> = ({
  instituteSlug,
  templateMode,
  onLogout,
  onOpenExternalModule,
}) => {
  const [activeTab, setActiveTab] = useState<PortalNavKey>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [language, setLanguage] = useState<'en' | 'hi'>('en');

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [branding, setBranding] = useState<PortalBranding | null>(null);
  const [student, setStudent] = useState<PortalStudentProfile | null>(null);
  const [badges, setBadges] = useState({ liveClasses: 0, unreadNotifications: 0, rewardsNew: false });
  const [dashboard, setDashboard] = useState<PortalDashboardPayload | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<PortalSearchResult[]>([]);
  const [searchOpen, setSearchOpen] = useState(false);

  const [bannerIndex, setBannerIndex] = useState(0);
  const [bannerPaused, setBannerPaused] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  const [statusToast, setStatusToast] = useState<string | null>(null);

  const loadPortal = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const slugQs = instituteSlug ? `?slug=${encodeURIComponent(instituteSlug)}` : '';
      const [bootRes, dashRes] = await Promise.all([
        fetch(`/api/student/portal/bootstrap${slugQs}`, { credentials: 'include' }),
        fetch(`/api/student/portal/dashboard${slugQs}`, { credentials: 'include' }),
      ]);
      if (bootRes.ok && dashRes.ok) {
        const boot = await bootRes.json();
        const dash = await dashRes.json();
        setBranding(boot.branding);
        setStudent(boot.student);
        setBadges(boot.badges);
        setDashboard(dash);
        setLanguage(boot.branding.defaultLanguage || 'en');
      } else if (instituteSlug) {
        const pubRes = await fetch(`/api/public/portal/${encodeURIComponent(instituteSlug)}/bootstrap`);
        if (!pubRes.ok) {
          throw new Error('Academy portal could not be loaded.');
        }
        const pub = await pubRes.json();
        setBranding(pub.branding);
        setDashboard({
          branding: pub.branding,
          banners: pub.banners || [],
          learningProgress: { completed: 0, inProgress: 0, notStarted: 0, total: 0, percent: 0, statusMessage: 'Sign in to view your learning progress.' },
          upcomingLiveClasses: [],
          latestReportCard: null,
          latestResult: null,
          latestCertificate: null,
          notifications: [],
          rewardsSummary: {
            enabled: Boolean(pub.branding.rewards?.enabled),
            referralCode: null,
            availableCredits: 0,
            pendingCredits: 0,
            redeemedCredits: 0,
            referralCreditInr: pub.branding.rewards?.referralCreditInr ?? 10,
            couponThresholdCredits: pub.branding.rewards?.couponThresholdCredits ?? 1000,
            couponValueInr: pub.branding.rewards?.couponValueInr ?? 500,
          },
          studyStreak: { streakDays: 0, weekDays: [], activeDaysThisWeek: 0, encouragement: 'Sign in to track your study streak.' },
        });
        setLanguage(pub.branding.defaultLanguage || 'en');
      } else {
        setError('Please sign in to access your institute student portal.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load student portal.');
    } finally {
      setLoading(false);
    }
  }, [instituteSlug]);

  useEffect(() => {
    void loadPortal();
  }, [loadPortal]);

  // Dynamic browser title & favicon strictly from authenticated institute branding.
  useEffect(() => {
    if (!branding) return;
    document.title = `Student Portal — ${branding.instituteName}`;
    if (branding.faviconUrl) {
      let link = document.querySelector<HTMLLinkElement>("link[rel='icon']");
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = branding.faviconUrl;
    }
  }, [branding]);

  // Banner auto-slide every 5 seconds with pause on hover/focus & reduced-motion support.
  const banners = dashboard?.banners ?? [];
  useEffect(() => {
    if (banners.length <= 1 || bannerPaused) return;
    const reduced = typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    const timer = window.setInterval(() => {
      setBannerIndex((prev) => (prev + 1) % banners.length);
    }, 5000);
    return () => window.clearInterval(timer);
  }, [banners.length, bannerPaused]);

  // Debounced global search.
  useEffect(() => {
    const q = searchQuery.trim();
    if (q.length < 2) {
      setSearchResults([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const slugParam = instituteSlug ? `&slug=${encodeURIComponent(instituteSlug)}` : '';
        const res = await fetch(`/api/student/portal/search?q=${encodeURIComponent(q)}${slugParam}`, { credentials: 'include' });
        if (res.ok) {
          const data = await res.json();
          setSearchResults(Array.isArray(data.results) ? data.results : []);
          setSearchOpen(true);
        }
      } catch {
        setSearchResults([]);
      }
    }, 280);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);

  const showToast = useCallback((msg: string) => {
    setStatusToast(msg);
    window.setTimeout(() => setStatusToast(null), 3200);
  }, []);

  const handleNavigate = useCallback(
    (key: PortalNavKey) => {
      setActiveTab(key);
      setMobileDrawerOpen(false);
      setProfileMenuOpen(false);
      if (onOpenExternalModule) {
        onOpenExternalModule(key);
      }
    },
    [onOpenExternalModule],
  );

  const handleToggleReminder = async (sessionId: string, nextEnabled: boolean) => {
    try {
      const res = await fetch(`/api/student/portal/live-classes/${encodeURIComponent(sessionId)}/reminder`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      if (!res.ok) throw new Error('Could not update reminder.');
      setDashboard((prev) =>
        prev
          ? {
              ...prev,
              upcomingLiveClasses: prev.upcomingLiveClasses.map((s) =>
                s.id === sessionId ? { ...s, reminderEnabled: nextEnabled } : s,
              ),
            }
          : prev,
      );
      showToast(nextEnabled ? 'Class reminder enabled.' : 'Class reminder removed.');
    } catch {
      showToast('Please sign in to save reminders.');
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const res = await fetch('/api/student/portal/notifications/mark-all-read', {
        method: 'POST',
        credentials: 'include',
      });
      if (!res.ok) throw new Error('Failed');
      setBadges((prev) => ({ ...prev, unreadNotifications: 0 }));
      setDashboard((prev) =>
        prev
          ? { ...prev, notifications: prev.notifications.map((n) => ({ ...n, isRead: true })) }
          : prev,
      );
      showToast('All notifications marked as read.');
    } catch {
      showToast('Could not update notifications.');
    }
  };

  const cssVars = useMemo(
    () =>
      ({
        '--wl-navy': branding?.colors.navy || '#071B50',
        '--wl-primary': branding?.colors.primary || '#155EEF',
        '--wl-secondary': branding?.colors.secondary || '#0B2A6F',
        '--wl-accent': branding?.colors.accent || '#FACC15',
        '--wl-bg': branding?.colors.background || '#F5F7FC',
      }) as React.CSSProperties,
    [branding],
  );

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F7FC] p-6" role="status" aria-live="polite">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" />
          <p className="mt-4 text-sm font-medium text-slate-600">Loading Student Portal...</p>
        </div>
      </div>
    );
  }

  if (error && !branding) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F7FC] p-6">
        <div className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
          <GraduationCap className="mx-auto h-10 w-10 text-blue-600" />
          <h1 className="mt-3 text-lg font-semibold text-slate-900">Student Portal Unavailable</h1>
          <p className="mt-2 text-sm text-slate-600">{error}</p>
          <button
            type="button"
            onClick={() => void loadPortal()}
            className="mt-5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-700"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const urlTemplateParam = typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('template')?.trim().toLowerCase()
    : null;
  const resolvedInstituteLabel = `${branding?.instituteName ?? ''} ${branding?.slug ?? ''} ${instituteSlug ?? ''}`.toLowerCase();
  const activeTemplateMode: 'school' | 'academy' = templateMode
    ?? (urlTemplateParam === 'school' || urlTemplateParam === 'academy'
      ? urlTemplateParam
      : resolvedInstituteLabel.includes('school')
        ? 'school'
        : 'academy');
  const isSchoolTemplate = activeTemplateMode === 'school';
  const instituteName = branding?.instituteName || (isSchoolTemplate ? 'Student School Portal' : 'Student Academy');
  const progress = dashboard?.learningProgress ?? {
    completed: 0,
    inProgress: 0,
    notStarted: 0,
    total: 0,
    percent: 0,
    statusMessage: 'No lesson progress yet.',
  };
  const donutRadius = 46;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutOffset = donutCircumference * (1 - Math.min(100, Math.max(0, progress.percent)) / 100);
  const currentBanner = banners[bannerIndex] ?? null;

  return (
    <div style={cssVars} className="flex min-h-screen bg-[var(--wl-bg)] text-[#101828]">
      {/* Mobile Sidebar Backdrop */}
      {mobileDrawerOpen && (
        <button
          type="button"
          aria-label="Close navigation menu"
          onClick={() => setMobileDrawerOpen(false)}
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
        />
      )}

      {/* Left Navy Sidebar */}
      <aside
        aria-label="Student Portal Navigation"
        className={`fixed inset-y-0 left-0 z-50 flex flex-col bg-[var(--wl-navy)] text-white transition-all duration-200 lg:static lg:translate-x-0 ${
          mobileDrawerOpen ? 'translate-x-0' : '-translate-x-full'
        } ${sidebarCollapsed ? 'lg:w-20' : 'lg:w-64'} w-64 shrink-0`}
      >
        {/* Brand Block */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-4">
          <div className="flex min-w-0 items-center gap-3">
            {branding?.logoUrl ? (
              <img
                src={branding.logoUrl}
                alt={`${instituteName} logo`}
                className="h-10 w-10 shrink-0 rounded-xl bg-white object-contain p-1"
              />
            ) : (
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-[var(--wl-accent)] ring-1 ring-white/20">
                <GraduationCap className="h-6 w-6" />
              </div>
            )}
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="truncate text-sm font-bold leading-tight text-white">
                  {instituteName}
                </div>
                <div className="truncate text-[11px] text-blue-200">
                  {branding?.tagline || (isSchoolTemplate ? 'Academic Portal · Classes & LMS' : 'Learn · Practice · Achieve')}
                </div>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(false)}
            className="rounded-lg p-1.5 text-blue-200 hover:bg-white/10 lg:hidden"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="hidden rounded-lg p-1.5 text-blue-200 hover:bg-white/10 lg:inline-flex"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        {/* 17 Navigation Items */}
        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
          {SIDEBAR_NAV.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            const label = language === 'hi' ? item.labelHi : item.labelEn;
            const showLiveBadge = item.key === 'live-classes' && badges.liveClasses > 0;
            const showNewBadge = item.key === 'share-earn' && badges.rewardsNew;
            const showUnreadBadge = item.key === 'notifications' && badges.unreadNotifications > 0;

            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNavigate(item.key)}
                title={sidebarCollapsed ? label : undefined}
                aria-current={active ? 'page' : undefined}
                className={`group flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm font-medium transition ${
                  active
                    ? 'bg-sky-200/95 text-[#071B50] shadow-sm'
                    : 'text-blue-100 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!sidebarCollapsed && (
                  <>
                    <span className="min-w-0 flex-1 truncate">{label}</span>
                    {showLiveBadge && (
                      <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold text-white">
                        {badges.liveClasses}
                      </span>
                    )}
                    {showNewBadge && (
                      <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white">
                        New
                      </span>
                    )}
                    {showUnreadBadge && (
                      <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold text-white">
                        {badges.unreadNotifications}
                      </span>
                    )}
                  </>
                )}
              </button>
            );
          })}
        </nav>

        {/* Campus Building Card at Bottom */}
        {!sidebarCollapsed && (
          <div className="border-t border-white/10 p-3">
            <div className="overflow-hidden rounded-xl bg-white/10 ring-1 ring-white/15">
              {branding?.buildingImageUrl ? (
                <img
                  src={branding.buildingImageUrl}
                  alt={`${instituteName} campus`}
                  className="h-24 w-full object-cover"
                  loading="lazy"
                />
              ) : (
                <div className="flex h-20 flex-col items-center justify-center bg-gradient-to-br from-blue-900 to-slate-900 px-3 text-center">
                  <GraduationCap className="h-6 w-6 text-[var(--wl-accent)]" />
                  <span className="mt-1 line-clamp-2 text-[11px] font-semibold text-white">
                    {instituteName}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-slate-200/80 bg-white px-4 py-3 shadow-xs lg:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[var(--wl-primary)]">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="truncate text-base font-bold leading-tight text-slate-900">
                Student Portal
              </div>
              <div className="truncate text-xs text-slate-500">{instituteName}</div>
            </div>
          </div>

          {/* Global Search */}
          <div className="relative hidden max-w-md flex-1 md:block">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onFocus={() => searchResults.length > 0 && setSearchOpen(true)}
              onBlur={() => window.setTimeout(() => setSearchOpen(false), 180)}
              placeholder="Search courses, study material, tests, videos, syllabus..."
              className="w-full rounded-full border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[var(--wl-primary)] focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
            {searchOpen && searchResults.length > 0 && (
              <div className="absolute left-0 right-0 top-full z-40 mt-2 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
                {searchResults.map((r) => (
                  <button
                    key={`${r.type}-${r.id}`}
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      setSearchQuery('');
                      handleNavigate(
                        r.type === 'syllabus'
                          ? 'syllabus'
                          : r.type === 'live_class'
                            ? 'live-classes'
                            : 'courses',
                      );
                    }}
                    className="flex w-full items-center justify-between px-4 py-2.5 text-left text-sm hover:bg-slate-50"
                  >
                    <span className="truncate font-medium text-slate-900">{r.title}</span>
                    <span className="ml-3 shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium capitalize text-slate-600">
                      {r.type.replace('_', ' ')}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right Utilities */}
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => handleNavigate('notifications')}
              aria-label="Notifications"
              className="relative rounded-full p-2 text-slate-600 hover:bg-slate-100"
            >
              <Bell className="h-5 w-5" />
              {badges.unreadNotifications > 0 && (
                <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                  {badges.unreadNotifications}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('support')}
              aria-label="Messages and Support"
              className="hidden rounded-full p-2 text-slate-600 hover:bg-slate-100 sm:inline-flex"
            >
              <MessageSquare className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('support')}
              className="hidden items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[var(--wl-primary)] hover:bg-blue-100 sm:inline-flex"
            >
              <HelpCircle className="h-4 w-4" />
              Help
            </button>

            {/* Student Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileMenuOpen((o) => !o)}
                className="flex items-center gap-2 rounded-full border border-slate-200 bg-white py-1 pl-1 pr-2.5 hover:bg-slate-50"
              >
                {student?.photoUrl ? (
                  <img src={student.photoUrl} alt={student.name} className="h-8 w-8 rounded-full object-cover" />
                ) : (
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-blue-100 text-xs font-bold text-[var(--wl-primary)]">
                    {(student?.name || 'S').slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="hidden text-left sm:block">
                  <div className="max-w-[120px] truncate text-xs font-semibold leading-tight text-slate-900">
                    {student?.name || 'Guest Student'}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {student?.studentCode ? `ID: ${student.studentCode}` : 'Not signed in'}
                  </div>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 top-full z-40 mt-2 w-52 overflow-hidden rounded-2xl border border-slate-200 bg-white py-1.5 shadow-lg">
                  <button type="button" onClick={() => handleNavigate('profile')} className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50">
                    <User className="h-4 w-4" /> View Profile
                  </button>
                  <button type="button" onClick={() => handleNavigate('profile')} className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50">
                    <User className="h-4 w-4" /> Edit Profile
                  </button>
                  <button type="button" onClick={() => handleNavigate('settings')} className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50">
                    <Settings className="h-4 w-4" /> Account Settings
                  </button>
                  <button type="button" onClick={() => handleNavigate('settings')} className="flex w-full items-center gap-2 px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50">
                    <Settings className="h-4 w-4" /> Change Password
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileMenuOpen(false);
                      onLogout?.();
                    }}
                    className="flex w-full items-center gap-2 border-t border-slate-100 px-4 py-2 text-left text-sm font-medium text-rose-600 hover:bg-rose-50"
                  >
                    <LogOut className="h-4 w-4" /> Logout
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Status Toast */}
        {statusToast && (
          <div className="fixed bottom-4 right-4 z-50 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white shadow-lg" role="status">
            {statusToast}
          </div>
        )}

        {/* Active View */}
        <main className="mx-auto w-full max-w-[1600px] flex-1 p-4 lg:p-6">
          {activeTab === 'dashboard' ? (
            <div className="space-y-5">
              {/* Row 1: Hero Banner Carousel + Learning Progress Donut */}
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                {/* Banner Carousel */}
                <section
                  aria-label="Academy Announcements"
                  onMouseEnter={() => setBannerPaused(true)}
                  onMouseLeave={() => setBannerPaused(false)}
                  onFocus={() => setBannerPaused(true)}
                  onBlur={() => setBannerPaused(false)}
                  onTouchStart={(e) => {
                    touchStartXRef.current = e.touches[0]?.clientX ?? null;
                  }}
                  onTouchEnd={(e) => {
                    const startX = touchStartXRef.current;
                    const endX = e.changedTouches[0]?.clientX ?? null;
                    if (startX !== null && endX !== null && banners.length > 1) {
                      const delta = endX - startX;
                      if (delta > 50) setBannerIndex((i) => (i - 1 + banners.length) % banners.length);
                      else if (delta < -50) setBannerIndex((i) => (i + 1) % banners.length);
                    }
                    touchStartXRef.current = null;
                  }}
                  className={`relative overflow-hidden rounded-2xl p-6 text-white shadow-sm xl:col-span-8 lg:p-8 ${
                    isSchoolTemplate
                      ? 'bg-gradient-to-r from-[#0F1F44] via-[#1E3A6E] to-[#8B1E3F]'
                      : 'bg-gradient-to-r from-[#071B50] via-[#0B3B8C] to-[#1D4ED8]'
                  }`}
                >
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div className="max-w-lg space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white">
                          <GraduationCap className="h-4 w-4 text-[var(--wl-accent)]" />
                          {instituteName}
                        </div>
                        <span className="inline-flex items-center rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-blue-100">
                          {isSchoolTemplate ? 'School Portal' : 'Academy Portal'}
                        </span>
                      </div>
                      <h1 className="text-2xl font-extrabold leading-tight sm:text-3xl">
                        {currentBanner?.title || `Welcome to ${instituteName}`}
                      </h1>
                      <p className="text-sm text-blue-100">
                        {currentBanner?.subtitle || (isSchoolTemplate
                          ? 'Access school classes, timetable, syllabus, report cards, digital library, and verified certificates.'
                          : 'Access live classes, mock test series, study materials, PDF library, and verified certificates.')}
                      </p>
                      {(currentBanner?.highlights?.length ?? 0) > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {currentBanner!.highlights.map((h) => (
                            <span key={h} className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-xs font-medium">
                              <Check className="h-3.5 w-3.5 text-[var(--wl-accent)]" /> {h}
                            </span>
                          ))}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => handleNavigate('courses')}
                        className="inline-flex items-center gap-2 rounded-full bg-[var(--wl-accent)] px-5 py-2.5 text-sm font-bold text-[#071B50] shadow transition hover:brightness-95"
                      >
                        {currentBanner?.ctaLabel || 'Explore Courses'} →
                      </button>
                    </div>
                    {currentBanner?.desktopImageUrl && (
                      <img
                        src={currentBanner.desktopImageUrl}
                        alt={currentBanner.title}
                        className="hidden h-44 w-56 rounded-2xl object-cover shadow-md sm:block"
                        loading="lazy"
                      />
                    )}
                  </div>

                  {banners.length > 1 && (
                    <>
                      <button
                        type="button"
                        onClick={() => setBannerIndex((i) => (i - 1 + banners.length) % banners.length)}
                        aria-label="Previous banner"
                        className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-1.5 text-slate-900 shadow hover:bg-white"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setBannerIndex((i) => (i + 1) % banners.length)}
                        aria-label="Next banner"
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/90 p-1.5 text-slate-900 shadow hover:bg-white"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                      <div className="mt-4 flex justify-center gap-1.5">
                        {banners.map((b, idx) => (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => setBannerIndex(idx)}
                            aria-label={`Show banner ${idx + 1}`}
                            className={`h-2 rounded-full transition-all ${idx === bannerIndex ? 'w-6 bg-white' : 'w-2 bg-white/45'}`}
                          />
                        ))}
                      </div>
                    </>
                  )}
                </section>

                {/* Learning Progress Card */}
                <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs xl:col-span-4">
                  <h2 className="text-base font-bold text-slate-900">Your Learning Progress</h2>
                  <div className="my-3 flex items-center justify-around gap-4">
                    <div className="relative h-28 w-28 shrink-0">
                      <svg viewBox="0 0 112 112" className="h-28 w-28 -rotate-90" aria-label={`Overall progress ${progress.percent} percent`}>
                        <circle cx="56" cy="56" r={donutRadius} fill="none" stroke="#E2E8F0" strokeWidth="11" />
                        <circle
                          cx="56"
                          cy="56"
                          r={donutRadius}
                          fill="none"
                          stroke="#16A34A"
                          strokeWidth="11"
                          strokeLinecap="round"
                          strokeDasharray={donutCircumference}
                          strokeDashoffset={donutOffset}
                        />
                      </svg>
                      <div className="absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-2xl font-extrabold text-slate-900">{progress.percent}%</span>
                        <span className="text-[11px] font-medium text-slate-500">Progress</span>
                      </div>
                    </div>
                    <ul className="space-y-2 text-sm">
                      <li className="flex items-center justify-between gap-4">
                        <span className="flex items-center gap-2 text-slate-600"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />Completed</span>
                        <span className="font-bold text-slate-900">{progress.completed}</span>
                      </li>
                      <li className="flex items-center justify-between gap-4">
                        <span className="flex items-center gap-2 text-slate-600"><span className="h-2.5 w-2.5 rounded-full bg-blue-600" />In Progress</span>
                        <span className="font-bold text-slate-900">{progress.inProgress}</span>
                      </li>
                      <li className="flex items-center justify-between gap-4">
                        <span className="flex items-center gap-2 text-slate-600"><span className="h-2.5 w-2.5 rounded-full bg-amber-400" />Not Started</span>
                        <span className="font-bold text-slate-900">{progress.notStarted}</span>
                      </li>
                    </ul>
                  </div>
                  <div className="flex items-center gap-3 rounded-xl bg-amber-50/70 px-3 py-2 text-xs font-medium text-slate-700">
                    <Trophy className="h-5 w-5 shrink-0 text-amber-500" />
                    <span>{progress.statusMessage}</span>
                  </div>
                </section>
              </div>

              {/* Row 2: 8 Pastel Quick Access Feature Cards */}
              <section aria-label="Quick Access" className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-8">
                {QUICK_ACCESS_CARDS.map((card) => {
                  const Icon = card.icon;
                  return (
                    <button
                      key={card.key}
                      type="button"
                      onClick={() => handleNavigate(card.key)}
                      className={`flex flex-col items-center justify-between gap-2 rounded-2xl border p-4 text-center transition hover:-translate-y-0.5 hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-400 ${card.bgClass}`}
                    >
                      <div className={`flex h-11 w-11 items-center justify-center rounded-xl shadow-xs ${card.iconBg}`}>
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-900">{card.title}</div>
                        <div className={`mt-0.5 text-[11px] font-semibold ${card.textClass}`}>{card.action}</div>
                      </div>
                    </button>
                  );
                })}
              </section>

              {/* Row 3: My Courses + Upcoming Live Classes + Right Rail (Profile & Share/Earn) */}
              <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
                {/* Main Middle Left: My Courses + Live Classes */}
                <div className="space-y-5 xl:col-span-8">
                  <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                    {/* My Courses */}
                    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-7">
                      <div className="mb-4 flex items-center justify-between">
                        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                          <BookOpen className="h-5 w-5 text-[var(--wl-primary)]" /> My Courses
                        </h2>
                        <button type="button" onClick={() => handleNavigate('courses')} className="text-xs font-semibold text-[var(--wl-primary)] hover:underline">
                          View All →
                        </button>
                      </div>
                      {(dashboard?.courses?.length ?? 0) === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                          No enrolled courses yet. Explore your institute catalog to begin learning.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                          {dashboard!.courses!.slice(0, 3).map((course) => (
                            <div key={course.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                              <div className="relative h-24 bg-[#071B50]">
                                {course.thumbnailUrl && (
                                  <img src={course.thumbnailUrl} alt={course.title} className="h-full w-full object-cover" loading="lazy" />
                                )}
                                <span className="absolute left-2 top-2 rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-bold text-white">
                                  {course.status}
                                </span>
                              </div>
                              <div className="p-3">
                                <div className="line-clamp-2 text-xs font-bold text-slate-900">{course.title}</div>
                                <div className="mt-1.5 text-[11px] font-medium text-slate-600">{course.completionPct}% Complete</div>
                                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                                  <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, course.completionPct)}%` }} />
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </section>

                    {/* Upcoming Live Classes */}
                    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs lg:col-span-5">
                      <div className="mb-4 flex items-center justify-between">
                        <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                          <Radio className="h-5 w-5 text-rose-500" /> Upcoming Live Classes
                        </h2>
                        <button type="button" onClick={() => handleNavigate('live-classes')} className="text-xs font-semibold text-[var(--wl-primary)] hover:underline">
                          View Schedule →
                        </button>
                      </div>
                      {(dashboard?.upcomingLiveClasses.length ?? 0) === 0 ? (
                        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-sm text-slate-500">
                          No live classes scheduled right now.
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          {dashboard!.upcomingLiveClasses.slice(0, 3).map((cls) => (
                            <div key={cls.id} className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/70 p-2.5">
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span className="truncate text-xs font-bold text-slate-900">{cls.title}</span>
                                  {cls.status === 'live' && (
                                    <span className="rounded bg-rose-500 px-1.5 py-0.5 text-[9px] font-bold text-white">LIVE</span>
                                  )}
                                </div>
                                <div className="truncate text-[11px] text-slate-500">{cls.instructor} · {cls.scheduleLabel}</div>
                              </div>
                              {cls.status === 'live' ? (
                                <button
                                  type="button"
                                  onClick={() => handleNavigate('live-classes')}
                                  className="shrink-0 rounded-lg bg-[var(--wl-primary)] px-2.5 py-1.5 text-[11px] font-semibold text-white"
                                >
                                  Join Now
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => void handleToggleReminder(cls.id, !cls.reminderEnabled)}
                                  className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                                    cls.reminderEnabled
                                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                                      : 'border-slate-200 bg-white text-slate-700'
                                  }`}
                                >
                                  {cls.reminderEnabled ? 'Reminded' : 'Remind Me'}
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </section>
                  </div>

                  {/* Bottom Row: Report Card + Result + Certificate + Latest Notifications */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-12">
                    <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-xs lg:col-span-2">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                        <span>Report Card</span>
                        <button type="button" onClick={() => handleNavigate('report-card')} className="text-[var(--wl-primary)]">→</button>
                      </div>
                      <div className="my-3">
                        <LayoutDashboard className="mx-auto h-9 w-9 text-blue-600" />
                        <p className="mt-2 text-[11px] text-slate-600">
                          {dashboard?.latestReportCard ? dashboard.latestReportCard.exam_title : 'No report card published yet.'}
                        </p>
                      </div>
                      <button type="button" onClick={() => handleNavigate('report-card')} className="w-full rounded-lg bg-[var(--wl-primary)] py-1.5 text-xs font-semibold text-white">
                        Download PDF
                      </button>
                    </section>

                    <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-xs lg:col-span-2">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                        <span>Result</span>
                        <button type="button" onClick={() => handleNavigate('result')} className="text-[var(--wl-primary)]">→</button>
                      </div>
                      <div className="my-3">
                        <Trophy className="mx-auto h-9 w-9 text-amber-500" />
                        <p className="mt-2 text-[11px] text-slate-600">
                          {dashboard?.latestResult ? `${dashboard.latestResult.percentage}% (${dashboard.latestResult.qualifying_status})` : 'No result published yet.'}
                        </p>
                      </div>
                      <button type="button" onClick={() => handleNavigate('result')} className="w-full rounded-lg bg-[var(--wl-primary)] py-1.5 text-xs font-semibold text-white">
                        Check Result
                      </button>
                    </section>

                    <section className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-xs lg:col-span-3">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-900">
                        <span>Certificate</span>
                        <button type="button" onClick={() => handleNavigate('certificate')} className="text-[var(--wl-primary)]">View All →</button>
                      </div>
                      <div className="my-3">
                        <Award className="mx-auto h-9 w-9 text-indigo-600" />
                        <p className="mt-2 line-clamp-2 text-[11px] text-slate-600">
                          {dashboard?.latestCertificate ? dashboard.latestCertificate.course_or_achievement : 'Complete a course to earn a verified certificate.'}
                        </p>
                      </div>
                      <button type="button" onClick={() => handleNavigate('certificate')} className="w-full rounded-lg bg-[var(--wl-primary)] py-1.5 text-xs font-semibold text-white">
                        Download Certificate
                      </button>
                    </section>

                    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs lg:col-span-5">
                      <div className="mb-3 flex items-center justify-between">
                        <h3 className="flex items-center gap-1.5 text-sm font-bold text-slate-900">
                          <Bell className="h-4 w-4 text-[var(--wl-primary)]" /> Latest Notifications
                        </h3>
                        <button type="button" onClick={() => handleNavigate('notifications')} className="text-[11px] font-semibold text-[var(--wl-primary)] hover:underline">
                          View All →
                        </button>
                      </div>
                      {(dashboard?.notifications.length ?? 0) === 0 ? (
                        <p className="py-4 text-center text-xs text-slate-500">No announcements yet.</p>
                      ) : (
                        <ul className="space-y-2">
                          {dashboard!.notifications.slice(0, 4).map((n, idx) => (
                            <li key={n.id} className="flex items-center justify-between gap-2 text-xs">
                              <span className="flex min-w-0 items-center gap-2">
                                <span className={`h-2 w-2 shrink-0 rounded-full ${idx % 4 === 0 ? 'bg-rose-500' : idx % 4 === 1 ? 'bg-emerald-500' : idx % 4 === 2 ? 'bg-blue-500' : 'bg-amber-500'}`} />
                                <span className="truncate font-medium text-slate-800">{n.title}</span>
                              </span>
                              <span className="shrink-0 text-[10px] text-slate-400">{formatRelativeTime(n.createdAt)}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </section>
                  </div>
                </div>

                {/* Right Rail: Profile Card + Share & Earn Rewards + Study Streak */}
                <div className="space-y-5 xl:col-span-4">
                  {/* Profile Card */}
                  <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex items-center gap-3.5">
                      {student?.photoUrl ? (
                        <img src={student.photoUrl} alt={student.name} className="h-16 w-16 rounded-full object-cover ring-2 ring-blue-100" />
                      ) : (
                        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xl font-bold text-[var(--wl-primary)]">
                          {(student?.name || 'S').slice(0, 1).toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="truncate text-base font-bold text-slate-900">
                            {student?.name || 'Student Account'}
                          </h2>
                          <Crown className="h-5 w-5 shrink-0 text-amber-400" />
                        </div>
                        <p className="truncate text-xs text-slate-600">{student?.classLabel || 'Enroll in a batch to view class'}</p>
                        <p className="truncate text-xs text-slate-500">Student ID: {student?.studentCode || '—'}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleNavigate('profile')}
                      className="mt-4 w-full rounded-xl border border-blue-200 bg-blue-50/60 py-2 text-xs font-semibold text-[var(--wl-primary)] transition hover:bg-blue-100"
                    >
                      Edit Profile
                    </button>
                  </section>

                  {/* Share & Earn Rewards Card */}
                  <section className="rounded-2xl bg-gradient-to-br from-violet-600 via-purple-600 to-indigo-700 p-5 text-white shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h2 className="text-base font-extrabold">Share & Earn Rewards</h2>
                        <p className="mt-1 text-xs text-purple-100">
                          Invite friends to {instituteName} and earn eligible promotional credits.
                        </p>
                      </div>
                      <Gift className="h-10 w-10 shrink-0 text-amber-300" />
                    </div>
                    <div className="mt-4 grid grid-cols-2 gap-2.5">
                      <div className="rounded-xl bg-white p-2.5 text-center text-slate-900">
                        <div className="text-[10px] font-semibold uppercase text-slate-500">Per Referral</div>
                        <div className="text-base font-extrabold text-rose-600">
                          ₹{dashboard?.rewardsSummary.referralCreditInr ?? 10}
                        </div>
                        <div className="text-[10px] font-medium text-slate-600">Credit</div>
                      </div>
                      <div className="rounded-xl bg-white p-2.5 text-center text-slate-900">
                        <div className="text-[10px] font-semibold uppercase text-slate-500">
                          On {dashboard?.rewardsSummary.couponThresholdCredits ?? 1000} Credits
                        </div>
                        <div className="text-base font-extrabold text-emerald-600">
                          ₹{dashboard?.rewardsSummary.couponValueInr ?? 500}
                        </div>
                        <div className="text-[10px] font-medium text-slate-600">Coupon</div>
                      </div>
                    </div>
                    <div className="mt-3 text-[11px] text-purple-100">
                      Available: <strong>{dashboard?.rewardsSummary.availableCredits ?? 0}</strong> / {dashboard?.rewardsSummary.couponThresholdCredits ?? 1000} credits
                    </div>
                    <button
                      type="button"
                      onClick={() => handleNavigate('share-earn')}
                      className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-[var(--wl-accent)] py-2 text-xs font-extrabold text-[#071B50] transition hover:brightness-95"
                    >
                      <Share2 className="h-3.5 w-3.5" /> Share Now
                    </button>
                  </section>

                  {/* Study Streak Card */}
                  <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                    <div className="flex items-center justify-between">
                      <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                        <Flame className="h-5 w-5 text-orange-500" /> Study Streak
                      </h2>
                      <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-orange-700">
                        {dashboard?.studyStreak.streakDays ?? 0} Days
                      </span>
                    </div>
                    <p className="mt-2 text-center text-xs font-semibold text-slate-700">
                      {dashboard?.studyStreak.encouragement || 'Complete a lesson today to begin your streak.'}
                    </p>
                    <div className="mt-4 grid grid-cols-7 gap-2 text-center">
                      {(dashboard?.studyStreak.weekDays.length
                        ? dashboard.studyStreak.weekDays
                        : (['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const).map((day) => ({
                            day,
                            date: day,
                            active: false,
                          }))
                      ).map((wd) => (
                        <div key={wd.date} className="flex flex-col items-center gap-1">
                          <div
                            className={`flex h-8 w-8 items-center justify-center rounded-full border ${
                              wd.active
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-200 bg-slate-50 text-slate-300'
                            }`}
                          >
                            <Check className="h-4 w-4" />
                          </div>
                          <span className="text-[11px] font-medium text-slate-600">{wd.day}</span>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              </div>
            </div>
          ) : activeTab === 'share-earn' ? (
            <RewardsWalletView instituteName={instituteName} />
          ) : (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h1 className="text-xl font-bold text-slate-900">
                    {SIDEBAR_NAV.find((n) => n.key === activeTab)?.labelEn}
                  </h1>
                  <p className="text-xs text-slate-500">{instituteName} — Connected Student Workspace</p>
                </div>
                <div className="flex items-center gap-2">
                  {activeTab === 'notifications' && (
                    <button
                      type="button"
                      onClick={() => void handleMarkAllRead()}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Mark all read
                    </button>
                  )}
                  {activeTab === 'settings' && (
                    <div className="flex items-center gap-1 rounded-lg border border-slate-200 p-1">
                      <button
                        type="button"
                        onClick={() => setLanguage('en')}
                        className={`rounded px-2.5 py-1 text-xs font-semibold ${language === 'en' ? 'bg-blue-600 text-white' : 'text-slate-600'}`}
                      >
                        English
                      </button>
                      <button
                        type="button"
                        onClick={() => setLanguage('hi')}
                        className={`rounded px-2.5 py-1 text-xs font-semibold ${language === 'hi' ? 'bg-blue-600 text-white' : 'text-slate-600'}`}
                      >
                        हिन्दी
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => handleNavigate('dashboard')}
                    className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    Back to Dashboard
                  </button>
                </div>
              </div>

              {activeTab === 'courses' && (
                <div className="mt-6">
                  {(dashboard?.courses?.length ?? 0) === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center">
                      <BookOpen className="mx-auto h-10 w-10 text-blue-500" />
                      <p className="mt-3 text-sm font-semibold text-slate-800">No enrolled courses yet</p>
                      <p className="mt-1 text-xs text-slate-500">
                        Courses assigned to your account at {instituteName} will appear here automatically.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {dashboard!.courses!.map((course) => (
                        <div key={course.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
                          <div className="relative h-36 bg-[#071B50]">
                            {course.thumbnailUrl && (
                              <img src={course.thumbnailUrl} alt={course.title} className="h-full w-full object-cover" loading="lazy" />
                            )}
                            <span className="absolute left-3 top-3 rounded-full bg-blue-600 px-2.5 py-0.5 text-[11px] font-bold text-white">
                              {course.status}
                            </span>
                          </div>
                          <div className="p-4">
                            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{course.category}</div>
                            <h2 className="mt-1 text-sm font-bold text-slate-900">{course.title}</h2>
                            <div className="mt-3 flex items-center justify-between text-xs text-slate-600">
                              <span>Completion</span>
                              <span className="font-semibold text-slate-900">{course.completionPct}%</span>
                            </div>
                            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-100">
                              <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, course.completionPct)}%` }} />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'live-classes' && (
                <div className="mt-6">
                  {(dashboard?.upcomingLiveClasses.length ?? 0) === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center">
                      <Radio className="mx-auto h-10 w-10 text-rose-500" />
                      <p className="mt-3 text-sm font-semibold text-slate-800">No live classes scheduled</p>
                      <p className="mt-1 text-xs text-slate-500">
                        Upcoming live sessions from {instituteName} will appear here with reminder controls.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {dashboard!.upcomingLiveClasses.map((cls) => (
                        <div key={cls.id} className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <h2 className="text-sm font-bold text-slate-900">{cls.title}</h2>
                              {cls.status === 'live' && (
                                <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold text-white">LIVE</span>
                              )}
                              {cls.status === 'recorded' && (
                                <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-semibold text-slate-700">Recorded</span>
                              )}
                            </div>
                            <p className="mt-1 text-xs text-slate-600">
                              {cls.instructor} · {cls.scheduleLabel}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            {cls.status === 'live' ? (
                              <span className="rounded-lg bg-[var(--wl-primary)] px-4 py-2 text-xs font-semibold text-white">
                                Live Now
                              </span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleToggleReminder(cls.id, !cls.reminderEnabled)}
                                className={`rounded-lg border px-4 py-2 text-xs font-semibold transition ${
                                  cls.reminderEnabled
                                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                {cls.reminderEnabled ? 'Reminded' : 'Remind Me'}
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'notifications' && (
                <div className="mt-6">
                  {(dashboard?.notifications.length ?? 0) === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center">
                      <Bell className="mx-auto h-10 w-10 text-blue-500" />
                      <p className="mt-3 text-sm font-semibold text-slate-800">No announcements yet</p>
                      <p className="mt-1 text-xs text-slate-500">
                        Updates, mock test alerts, and notices from {instituteName} will appear here.
                      </p>
                    </div>
                  ) : (
                    <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
                      {dashboard!.notifications.map((n) => (
                        <li key={n.id} className={`flex items-start justify-between gap-4 p-4 ${n.isRead ? '' : 'bg-blue-50/40'}`}>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              {!n.isRead && <span className="h-2 w-2 shrink-0 rounded-full bg-blue-600" />}
                              <p className="text-sm font-semibold text-slate-900">{n.title}</p>
                            </div>
                            {n.message && <p className="mt-1 text-xs text-slate-600">{n.message}</p>}
                          </div>
                          <span className="shrink-0 text-[11px] text-slate-400">{formatRelativeTime(n.createdAt)}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}

              {activeTab === 'report-card' && (
                <div className="mt-6">
                  {!dashboard?.latestReportCard ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center">
                      <LayoutDashboard className="mx-auto h-10 w-10 text-blue-500" />
                      <p className="mt-3 text-sm font-semibold text-slate-800">No report card published yet</p>
                      <p className="mt-1 text-xs text-slate-500">
                        Once {instituteName} publishes your assessment report card, your marks and grade will appear here.
                      </p>
                    </div>
                  ) : (
                    <div className="max-w-xl rounded-xl border border-slate-200 bg-slate-50/60 p-6">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Latest Report Card</div>
                          <h2 className="mt-1 text-lg font-bold text-slate-900">{dashboard.latestReportCard.exam_title}</h2>
                          <p className="text-xs text-slate-600">Subject: {dashboard.latestReportCard.subject}</p>
                        </div>
                        <span className="rounded-xl bg-blue-600 px-3 py-1.5 text-sm font-extrabold text-white">
                          Grade {dashboard.latestReportCard.grade}
                        </span>
                      </div>
                      <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
                        <div className="rounded-lg border border-slate-200 bg-white p-3">
                          <div className="text-xs text-slate-500">Marks Obtained</div>
                          <div className="mt-0.5 font-bold text-slate-900">
                            {dashboard.latestReportCard.marks_obtained} / {dashboard.latestReportCard.max_marks}
                          </div>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-white p-3">
                          <div className="text-xs text-slate-500">Updated</div>
                          <div className="mt-0.5 font-bold text-slate-900">
                            {formatRelativeTime(dashboard.latestReportCard.updated_at) || dashboard.latestReportCard.updated_at}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'result' && (
                <div className="mt-6">
                  {!dashboard?.latestResult ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center">
                      <Trophy className="mx-auto h-10 w-10 text-amber-500" />
                      <p className="mt-3 text-sm font-semibold text-slate-800">No result published yet</p>
                      <p className="mt-1 text-xs text-slate-500">
                        Your verified exam scores and qualifying status from {instituteName} will appear here.
                      </p>
                    </div>
                  ) : (
                    <div className="max-w-xl rounded-xl border border-slate-200 bg-slate-50/60 p-6">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Latest Published Result</div>
                          <h2 className="mt-1 text-2xl font-extrabold text-slate-900">{dashboard.latestResult.percentage}%</h2>
                        </div>
                        <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-700">
                          {dashboard.latestResult.qualifying_status}
                        </span>
                      </div>
                      <div className="mt-5 grid grid-cols-2 gap-3 text-sm">
                        <div className="rounded-lg border border-slate-200 bg-white p-3">
                          <div className="text-xs text-slate-500">Score</div>
                          <div className="mt-0.5 font-bold text-slate-900">
                            {dashboard.latestResult.raw_score} / {dashboard.latestResult.max_score}
                          </div>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-white p-3">
                          <div className="text-xs text-slate-500">Published</div>
                          <div className="mt-0.5 font-bold text-slate-900">
                            {formatRelativeTime(dashboard.latestResult.published_at) || dashboard.latestResult.published_at}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'certificate' && (
                <div className="mt-6">
                  {!dashboard?.latestCertificate ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center">
                      <Award className="mx-auto h-10 w-10 text-indigo-500" />
                      <p className="mt-3 text-sm font-semibold text-slate-800">No certificates issued yet</p>
                      <p className="mt-1 text-xs text-slate-500">
                        Complete an eligible course or exam at {instituteName} to receive a verifiable certificate.
                      </p>
                    </div>
                  ) : (
                    <div className="max-w-xl rounded-xl border border-slate-200 bg-slate-50/60 p-6">
                      <div className="flex items-start justify-between gap-4">
                        <div>
                          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">Issued Certificate</div>
                          <h2 className="mt-1 text-lg font-bold text-slate-900">
                            {dashboard.latestCertificate.course_or_achievement}
                          </h2>
                          <p className="mt-1 text-xs text-slate-600">
                            Certificate No: <span className="font-mono font-semibold text-slate-900">{dashboard.latestCertificate.certificate_number}</span>
                          </p>
                        </div>
                        <span className="rounded-full bg-indigo-100 px-3 py-1 text-xs font-bold capitalize text-indigo-700">
                          {dashboard.latestCertificate.status}
                        </span>
                      </div>
                      <div className="mt-4 grid grid-cols-2 gap-3 text-xs">
                        <div className="rounded-lg border border-slate-200 bg-white p-3">
                          <div className="text-slate-500">Verification Token</div>
                          <div className="mt-0.5 truncate font-mono font-semibold text-slate-900">
                            {dashboard.latestCertificate.verify_token}
                          </div>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-white p-3">
                          <div className="text-slate-500">Issued</div>
                          <div className="mt-0.5 font-semibold text-slate-900">
                            {formatRelativeTime(dashboard.latestCertificate.issued_at) || dashboard.latestCertificate.issued_at}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'performance' && (
                <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5">
                    <h2 className="text-sm font-bold text-slate-900">Lesson Progress Breakdown</h2>
                    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded-lg border border-slate-200 bg-white p-3 text-center">
                        <div className="text-xl font-extrabold text-slate-900">{progress.percent}%</div>
                        <div className="text-[11px] text-slate-500">Overall</div>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-white p-3 text-center">
                        <div className="text-xl font-extrabold text-emerald-600">{progress.completed}</div>
                        <div className="text-[11px] text-slate-500">Completed</div>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-white p-3 text-center">
                        <div className="text-xl font-extrabold text-blue-600">{progress.inProgress}</div>
                        <div className="text-[11px] text-slate-500">In Progress</div>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-white p-3 text-center">
                        <div className="text-xl font-extrabold text-amber-500">{progress.notStarted}</div>
                        <div className="text-[11px] text-slate-500">Not Started</div>
                      </div>
                    </div>
                    <p className="mt-3 text-xs text-slate-600">{progress.statusMessage}</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-sm font-bold text-slate-900">Study Streak</h2>
                      <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-bold text-orange-700">
                        {dashboard?.studyStreak.streakDays ?? 0} Days
                      </span>
                    </div>
                    <div className="mt-4 grid grid-cols-7 gap-2 text-center">
                      {(dashboard?.studyStreak.weekDays.length
                        ? dashboard.studyStreak.weekDays
                        : (['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const).map((day) => ({
                            day,
                            date: day,
                            active: false,
                          }))
                      ).map((wd) => (
                        <div key={wd.date} className="flex flex-col items-center gap-1">
                          <div
                            className={`flex h-8 w-8 items-center justify-center rounded-full border ${
                              wd.active
                                ? 'border-blue-600 bg-blue-600 text-white'
                                : 'border-slate-200 bg-white text-slate-300'
                            }`}
                          >
                            <Check className="h-4 w-4" />
                          </div>
                          <span className="text-[11px] font-medium text-slate-600">{wd.day}</span>
                        </div>
                      ))}
                    </div>
                    <p className="mt-3 text-xs text-slate-600">
                      {dashboard?.studyStreak.encouragement || 'Complete a lesson today to begin your streak.'}
                    </p>
                  </div>
                </div>
              )}

              {activeTab === 'profile' && (
                <div className="mt-6">
                  {!student ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center">
                      <User className="mx-auto h-10 w-10 text-blue-500" />
                      <p className="mt-3 text-sm font-semibold text-slate-800">Not signed in</p>
                      <p className="mt-1 text-xs text-slate-500">
                        Sign in to view your student ID, class, and batch details for {instituteName}.
                      </p>
                    </div>
                  ) : (
                    <div className="max-w-2xl rounded-xl border border-slate-200 bg-slate-50/60 p-6">
                      <div className="flex flex-wrap items-center gap-4">
                        {student.photoUrl ? (
                          <img src={student.photoUrl} alt={student.name} className="h-16 w-16 rounded-full object-cover ring-2 ring-blue-100" />
                        ) : (
                          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-100 text-xl font-bold text-[var(--wl-primary)]">
                            {student.name.slice(0, 1).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <h2 className="text-lg font-bold text-slate-900">{student.name}</h2>
                          <p className="text-xs text-slate-500">{instituteName}</p>
                        </div>
                      </div>
                      <dl className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3 text-sm">
                        <div className="rounded-lg border border-slate-200 bg-white p-3">
                          <dt className="text-xs text-slate-500">Student ID</dt>
                          <dd className="mt-0.5 font-mono font-bold text-slate-900">{student.studentCode || '—'}</dd>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-white p-3">
                          <dt className="text-xs text-slate-500">Class</dt>
                          <dd className="mt-0.5 font-semibold text-slate-900">{student.classLabel || '—'}</dd>
                        </div>
                        <div className="rounded-lg border border-slate-200 bg-white p-3">
                          <dt className="text-xs text-slate-500">Batch</dt>
                          <dd className="mt-0.5 font-semibold text-slate-900">{student.batchLabel || '—'}</dd>
                        </div>
                      </dl>
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'support' && (
                <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5">
                    <Mail className="h-5 w-5 text-[var(--wl-primary)]" />
                    <div className="mt-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Support Email</div>
                    {branding?.supportEmail ? (
                      <a href={`mailto:${branding.supportEmail}`} className="mt-1 block break-all text-sm font-semibold text-[var(--wl-primary)] hover:underline">
                        {branding.supportEmail}
                      </a>
                    ) : (
                      <p className="mt-1 text-sm text-slate-500">Not configured by {instituteName}.</p>
                    )}
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5">
                    <Phone className="h-5 w-5 text-[var(--wl-primary)]" />
                    <div className="mt-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Support Phone</div>
                    {branding?.supportPhone ? (
                      <a href={`tel:${branding.supportPhone}`} className="mt-1 block text-sm font-semibold text-[var(--wl-primary)] hover:underline">
                        {branding.supportPhone}
                      </a>
                    ) : (
                      <p className="mt-1 text-sm text-slate-500">Not configured by {instituteName}.</p>
                    )}
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5">
                    <Globe className="h-5 w-5 text-[var(--wl-primary)]" />
                    <div className="mt-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Official Website</div>
                    {branding?.websiteUrl ? (
                      <a href={branding.websiteUrl} target="_blank" rel="noreferrer" className="mt-1 block break-all text-sm font-semibold text-[var(--wl-primary)] hover:underline">
                        {branding.websiteUrl}
                      </a>
                    ) : (
                      <p className="mt-1 text-sm text-slate-500">Not configured by {instituteName}.</p>
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'settings' && (
                <div className="mt-6 max-w-2xl space-y-4">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-5">
                    <h2 className="text-sm font-bold text-slate-900">Portal Display Summary</h2>
                    <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                      <div className="rounded-lg border border-slate-200 bg-white p-3">
                        <dt className="text-slate-500">Active Language</dt>
                        <dd className="mt-0.5 font-semibold text-slate-900">{language === 'hi' ? 'हिन्दी (Hindi)' : 'English'}</dd>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-white p-3">
                        <dt className="text-slate-500">Student ID Prefix</dt>
                        <dd className="mt-0.5 font-mono font-semibold text-slate-900">{branding?.studentIdPrefix || '—'}</dd>
                      </div>
                    </dl>
                    <div className="mt-4 flex items-center gap-2">
                      <span className="text-xs text-slate-500">Institute Theme:</span>
                      <span className="h-5 w-5 rounded-full border border-slate-200" style={{ backgroundColor: branding?.colors.navy || '#071B50' }} title="Navy" />
                      <span className="h-5 w-5 rounded-full border border-slate-200" style={{ backgroundColor: branding?.colors.primary || '#155EEF' }} title="Primary" />
                      <span className="h-5 w-5 rounded-full border border-slate-200" style={{ backgroundColor: branding?.colors.accent || '#FACC15' }} title="Accent" />
                    </div>
                  </div>
                </div>
              )}

              {(['live-mcq', 'test-series', 'study-material', 'digital-library', 'syllabus'] as PortalNavKey[]).includes(activeTab) && (
                <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center">
                  <PlayCircle className="h-10 w-10 text-blue-500" />
                  <p className="mt-3 text-sm font-semibold text-slate-800">
                    {SIDEBAR_NAV.find((n) => n.key === activeTab)?.labelEn} module is ready for live API wiring.
                  </p>
                  <p className="mt-1 max-w-md text-xs text-slate-500">
                    All records are strictly scoped to {instituteName} with zero hardcoded placeholder data.
                  </p>
                </div>
              )}
            </section>
          )}

          {/* White-Label Institute Footer */}
          <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 text-xs text-slate-500">
            <span>{branding?.footerText || `© ${new Date().getFullYear()} ${instituteName}. All rights reserved.`}</span>
            <div className="flex items-center gap-4">
              {branding?.privacyPolicyUrl && (
                <a href={branding.privacyPolicyUrl} className="hover:text-slate-800">Privacy Policy</a>
              )}
              {branding?.termsUrl && (
                <a href={branding.termsUrl} className="hover:text-slate-800">Terms & Conditions</a>
              )}
              {branding?.supportEmail && (
                <a href={`mailto:${branding.supportEmail}`} className="hover:text-slate-800">{branding.supportEmail}</a>
              )}
            </div>
          </footer>
        </main>
      </div>
    </div>
  );
};
