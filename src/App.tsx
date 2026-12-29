/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { Suspense, lazy, useState, useEffect } from 'react';
import { PublicHome } from './components/PublicHome';
import { TopUtilityBar } from './components/TopUtilityBar';
import { StickyNavbar } from './components/StickyNavbar';
import { FooterValueProp } from './components/FooterValueProp';
import { VerifiedInstitutesStrip } from './components/VerifiedInstitutesStrip';
import type { DirectApplyTarget } from './components/site/PublicDirectApplyModal';
import { ExamItem, NoticeItem } from './data/portalData';
import { CheckCircle2, Clock, LayoutDashboard, LogOut, ShieldAlert } from 'lucide-react';
import { ApiError, apiRequest, apiRequestWithMeta } from './api';
import type { PortalRole } from './components/RolePortal';

const InstituteSitePage = lazy(() => import('./components/site/InstituteSitePage').then((m) => ({ default: m.InstituteSitePage })));
const NgoVolunteerPortal = lazy(() => import('./components/ngo/NgoVolunteerPortal').then((m) => ({ default: m.NgoVolunteerPortal })));
const NgoStaffPortal = lazy(() => import('./components/ngo/NgoStaffPortal').then((m) => ({ default: m.NgoStaffPortal })));
const NgoPublicETestPortal = lazy(() => import('./components/ngo/NgoPublicETestPortal').then((m) => ({ default: m.NgoPublicETestPortal })));
const CertificateCheckPage = lazy(() => import('./components/CertificateCheckPage').then((m) => ({ default: m.CertificateCheckPage })));
const VisitorEnquiryPage = lazy(() => import('./components/VisitorEnquiryPage').then((m) => ({ default: m.VisitorEnquiryPage })));
const DemoRatingPage = lazy(() => import('./components/DemoRatingPage').then((m) => ({ default: m.DemoRatingPage })));
const ProductShowcasePage = lazy(() => import('./components/ProductShowcasePage').then((m) => ({ default: m.ProductShowcasePage })));
const PricingPage = lazy(() => import('./components/PricingPage').then((m) => ({ default: m.PricingPage })));
const StaffVerifyPage = lazy(() => import('./components/StaffVerifyPage').then((m) => ({ default: m.StaffVerifyPage })));
const EltnoyLiveMeetPortal = lazy(() => import('./components/EltnoyLiveMeetPortal').then((m) => ({ default: m.EltnoyLiveMeetPortal })));
const EltnoyLiveEClassPortal = lazy(() => import('./components/EltnoyLiveEClassPortal').then((m) => ({ default: m.EltnoyLiveEClassPortal })));
const McqStudioPage = lazy(() => import('./modules/mcqStudio/McqStudioPage').then((m) => ({ default: m.McqStudioPage })));
const WhiteLabelStudentPortal = lazy(() => import('./modules/whiteLabelLms/WhiteLabelStudentPortal').then((m) => ({ default: m.WhiteLabelStudentPortal })));
const PortalBrandingAdminView = lazy(() => import('./modules/whiteLabelLms/PortalBrandingAdminView').then((m) => ({ default: m.PortalBrandingAdminView })));
const BalaTalentWorkspace = lazy(() => import('./modules/balatalent/BalaTalentWorkspace').then((m) => ({ default: m.BalaTalentWorkspace })));
const BalaTalentAuthoringConsole = lazy(() => import('./modules/balatalent/BalaTalentAuthoringConsole').then((m) => ({ default: m.BalaTalentAuthoringConsole })));
const PublicCredentialVerifyView = lazy(() => import('./modules/balatalent/PublicCredentialVerifyView').then((m) => ({ default: m.PublicCredentialVerifyView })));
const PrivateTestPortalPage = lazy(() => import('./modules/mcqStudio/PrivateTestPortalPage').then((m) => ({ default: m.PrivateTestPortalPage })));
const PublicDocUtilityPage = lazy(() => import('./components/PublicDocUtilityPage').then((m) => ({ default: m.PublicDocUtilityPage })));
const RoleDashboard = lazy(() => import('./components/RolePortal').then((m) => ({ default: m.RoleDashboard })));
const RoleLoginPage = lazy(() => import('./components/RolePortal').then((m) => ({ default: m.RoleLoginPage })));
const InstituteSignOutPage = lazy(() => import('./components/InstituteSignOutPage').then((m) => ({ default: m.InstituteSignOutPage })));
const PlatformStaffPortal = lazy(() => import('./components/staff/PlatformStaffPortal').then((m) => ({ default: m.PlatformStaffPortal })));

const AdmitCardModal = lazy(() => import('./components/AdmitCardModal').then((m) => ({ default: m.AdmitCardModal })));
const CbtMockExamModal = lazy(() => import('./components/CbtMockExamModal').then((m) => ({ default: m.CbtMockExamModal })));
const GlobalSearchModal = lazy(() => import('./components/GlobalSearchModal').then((m) => ({ default: m.GlobalSearchModal })));
const CenterLocatorModal = lazy(() => import('./components/CenterLocatorModal').then((m) => ({ default: m.CenterLocatorModal })));
const NoticeDetailModal = lazy(() => import('./components/NoticeDetailModal').then((m) => ({ default: m.NoticeDetailModal })));
const ExamApplyModal = lazy(() => import('./components/ExamApplyModal').then((m) => ({ default: m.ExamApplyModal })));
const CandidateResultModal = lazy(() => import('./components/CandidateResultModal').then((m) => ({ default: m.CandidateResultModal })));
const AnswerKeyObjectionModal = lazy(() => import('./components/AnswerKeyObjectionModal').then((m) => ({ default: m.AnswerKeyObjectionModal })));
const FeedbackSlideOut = lazy(() => import('./components/FeedbackSlideOut').then((m) => ({ default: m.FeedbackSlideOut })));
const PublicDirectApplyModal = lazy(() => import('./components/site/PublicDirectApplyModal').then((m) => ({ default: m.PublicDirectApplyModal })));
const EltnoyAiChatbox = lazy(() => import('./components/ngo/EltnoyAiChatbox').then((m) => ({ default: m.EltnoyAiChatbox })));

const RouteLoadingFallback = (
  <main className="grid min-h-screen place-items-center bg-eltnoy-surface-muted p-10 text-center text-sm font-semibold text-slate-600">
    Loading portal…
  </main>
);
import { isPlatformStaffPath } from './utils/staffAccess';
import { DEFAULT_EXAM_TIME_ZONE, getDateOnlyParts, isRegistrationOpen } from './utils/examSchedule';
import { LANGUAGE_LOCALES } from './utils/languageLogic';
import { useLanguage } from './utils/languageContext';
import { ADMIN_HOME_PATH, customSiteSlugForHostname, instituteSignOutViewState, planSurfaceNavigation, requiredSurfaceForPath, studentSignOutViewState, surfaceHostnamesForLocalInstitutePreview, urlForSurface, type DisclosedSurfaceHostnames } from './utils/surfaceNavigation';
import { clearPortalHintInBrowser, readPortalHintFromBrowser, savePortalHintInBrowser, type PortalHint } from './utils/portalHint';
import { CANDIDATE_REDIRECT_INTENT_KEY, parseCandidateRedirectIntentFromSearch } from './utils/candidateRedirect';

const CANDIDATE_ORIGIN_SITE_KEY = 'eltnoy:candidate-origin-site';
const LAST_ACTIVITY_STORAGE_KEY = 'eltnoy:last-activity-at';
const ORIGIN_SITE_RE = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

function readCandidateOriginSite(): string | null {
  try {
    const raw = window.localStorage.getItem(CANDIDATE_ORIGIN_SITE_KEY)?.trim().toLowerCase() ?? '';
    return ORIGIN_SITE_RE.test(raw) ? raw : null;
  } catch {
    return null;
  }
}

function saveCandidateOriginSite(slug: string): void {
  const normalized = slug.trim().toLowerCase();
  if (!ORIGIN_SITE_RE.test(normalized)) return;
  try {
    window.localStorage.setItem(CANDIDATE_ORIGIN_SITE_KEY, normalized);
  } catch { /* ignore */ }
}

function clearCandidateOriginSite(): void {
  try {
    window.localStorage.removeItem(CANDIDATE_ORIGIN_SITE_KEY);
  } catch { /* ignore */ }
}
const INACTIVITY_TIMEOUT_MS = 15 * 60 * 1000;
const INACTIVITY_WARNING_MS = 14 * 60 * 1000;

function isBalaTalentOnlyUser(user: { id: string; accountRole: PortalRole } | null | undefined): boolean {
  return Boolean(user && user.accountRole === 'candidate' && /^(BTE|BTG)-/.test(user.id));
}

function mapPublishedExam(exam: Record<string, unknown>, locale: string): ExamItem {
  const examDate = String(exam.examDate).slice(0, 10);
  const regStart = String(exam.regStart).slice(0, 10);
  const regEnd = String(exam.regEnd).slice(0, 10);
  const timeZone = String(exam.timeZone || DEFAULT_EXAM_TIME_ZONE);
  const dateParts = getDateOnlyParts(examDate, locale);
  const isButtonActive = isRegistrationOpen(regStart, regEnd, timeZone);
  return {
    id: String(exam.id),
    code: String(exam.code),
    name: String(exam.name),
    category: exam.category as ExamItem['category'],
    targetAudience: String(exam.targetAudience),
    day: dateParts.day,
    month: dateParts.month,
    regStart,
    regEnd,
    examDate,
    timeZone,
    fee: String(exam.fee),
    feePaise: typeof exam.feePaise === 'number' ? exam.feePaise : undefined,
    platformFeePaise: typeof exam.platformFeePaise === 'number' ? exam.platformFeePaise : undefined,
    totalPayablePaise: typeof exam.totalPayablePaise === 'number' ? exam.totalPayablePaise : undefined,
    upiId: typeof exam.upiId === 'string' ? exam.upiId : undefined,
    upiPayeeName: typeof exam.upiPayeeName === 'string' ? exam.upiPayeeName : undefined,
    status: isButtonActive ? 'Apply Now' : 'Apply Soon',
    isButtonActive,
    duration: String(exam.duration),
    mode: String(exam.mode),
    shifts: String(exam.shifts),
    syllabusHighlights: [],
  };
}

function mapPublishedNotice(notice: Record<string, unknown>, locale: string): NoticeItem {
  const publishedAt = new Date(String(notice.published_at));
  const validDate = Number.isFinite(publishedAt.getTime()) ? publishedAt : new Date();
  return {
    id: String(notice.id),
    day: new Intl.DateTimeFormat(locale, { day: '2-digit' }).format(validDate),
    month: new Intl.DateTimeFormat(locale, { month: 'short' }).format(validDate),
    title: String(notice.title),
    date: validDate.toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' }),
    category: notice.category as NoticeItem['category'],
    isNew: Date.now() - validDate.getTime() < 7 * 24 * 60 * 60 * 1000,
    summary: String(notice.summary),
    fullContent: String(notice.full_content),
    refNo: String(notice.reference_number),
  };
}

export default function App() {
  const [pathname, setPathname] = useState(window.location.pathname);
  const [fontSizeLevel, setFontSizeLevel] = useState<number>(0);
  const [highContrast, setHighContrast] = useState<boolean>(false);
  const { language, t } = useLanguage();
  const [activeNavTab, setActiveNavTab] = useState<string>('Home');

  // Active Modals
  const [isAdmitCardOpen, setIsAdmitCardOpen] = useState(false);
  const [isMockExamOpen, setIsMockExamOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isCenterLocatorOpen, setIsCenterLocatorOpen] = useState(false);
  const [directApplyTarget, setDirectApplyTarget] = useState<DirectApplyTarget | null>(null);
  const [isFeedbackOpen, setIsFeedbackOpen] = useState(false);
  const [isResultOpen, setIsResultOpen] = useState(false);
  const [isAnswerKeyOpen, setIsAnswerKeyOpen] = useState(false);
  const [activeNotice, setActiveNotice] = useState<NoticeItem | null>(null);
  const [activeApplyExam, setActiveApplyExam] = useState<ExamItem | null>(null);
  const [pendingServiceAction, setPendingServiceAction] = useState<(() => void) | null>(null);
  const [selectedExamFilter, setSelectedExamFilter] = useState<string | undefined>(undefined);
  const [publishedExams, setPublishedExams] = useState<ExamItem[]>([]);
  const [publishedInstituteForms, setPublishedInstituteForms] = useState<Record<string, unknown>[]>([]);
  const [portalNotices, setPortalNotices] = useState<NoticeItem[]>([]);
  const [noticeLoadError, setNoticeLoadError] = useState<string | null>(null);

  // User state
  const [loggedInUser, setLoggedInUser] = useState<{ name: string; role: string; id: string; accountRole: PortalRole; isSuperAdmin: boolean } | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [systemAlert, setSystemAlert] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [inactivityWarning, setInactivityWarning] = useState(false);
  const lastActivityRef = React.useRef<number>(Date.now());
  const lastHintRefreshRef = React.useRef<number>(0);
  // GET /api/surface-hostnames: public surfaces omit the private Admin hostname.
  const [surfaceHostnames, setSurfaceHostnames] = useState<DisclosedSurfaceHostnames | null>(null);
  const [surfaceRoutingFailed, setSurfaceRoutingFailed] = useState(false);
  // Display-only "signed in on a sibling portal" hint (utils/portalHint.ts). Never a credential.
  const [portalHint, setPortalHint] = useState<PortalHint | null>(() => readPortalHintFromBrowser());

  const navigate = (path: string, options?: { replace?: boolean }) => {
    const cleanPath = path.split(/[?#]/, 1)[0] || '/';
    if (surfaceHostnames) {
      const targetSurface = cleanPath === '/'
        ? (loggedInUser?.accountRole === 'candidate' ? 'exam' : 'marketing')
        : requiredSurfaceForPath(cleanPath);
      if (targetSurface && targetSurface !== 'admin') {
        const targetUrl = urlForSurface(`${window.location.origin}${path}`, targetSurface, surfaceHostnames);
        if (targetUrl) {
          if (options?.replace) {
            window.location.replace(targetUrl);
          } else {
            window.location.assign(targetUrl);
          }
          return;
        }
      }
    }
    if (options?.replace) {
      window.history.replaceState({}, '', path);
    } else {
      window.history.pushState({}, '', path);
    }
    setPathname(path);
    window.scrollTo({ top: 0 });
  };

  useEffect(() => {
    const handlePopState = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [language]);

  useEffect(() => {
    if (!/^\/login\/candidate\/?$/.test(pathname)) return;
    const params = new URLSearchParams(window.location.search);
    const site = params.get('site')?.trim().toLowerCase() ?? '';
    const intent = parseCandidateRedirectIntentFromSearch(window.location.search);
    if (site && ORIGIN_SITE_RE.test(site)) {
      saveCandidateOriginSite(site);
    } else if (!intent) {
      clearCandidateOriginSite();
    }
    try {
      if (intent) {
        window.sessionStorage.setItem(CANDIDATE_REDIRECT_INTENT_KEY, JSON.stringify(intent));
      } else {
        window.sessionStorage.removeItem(CANDIDATE_REDIRECT_INTENT_KEY);
      }
    } catch {
      if (intent) {
        setSystemAlert('Your requested portal destination could not be saved for sign-in. Please open it again after signing in.');
      }
    }
  }, [pathname]);

  // Keyboard shortcut listener for Ctrl+K / Cmd+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen(true);
      }
      if (e.key === 'Escape') {
        setIsSearchOpen(false);
        setIsAdmitCardOpen(false);
        setIsMockExamOpen(false);
        setIsCenterLocatorOpen(false);
        setIsFeedbackOpen(false);
        setIsResultOpen(false);
        setIsAnswerKeyOpen(false);
        setActiveNotice(null);
        setActiveApplyExam(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // On the Exam surface GET /api/exams needs a Student session, so the list is reloaded whenever a
  // Student signs in or out (not for Institute/Official sign-ins). Only the latest request may update
  // state, and a failed load clears the list so lookups show their unavailable state.
  const candidateSessionKey = loggedInUser?.accountRole === 'candidate' ? loggedInUser.id : null;
  useEffect(() => {
    let active = true;
    apiRequest<{ exams: Record<string, unknown>[] }>('/api/exams')
      .then(({ exams }) => {
        if (active) setPublishedExams(exams.map((exam) => mapPublishedExam(exam, LANGUAGE_LOCALES[language])));
      })
      .catch((error: unknown) => {
        if (!active) return;
        setPublishedExams([]);
        setSystemAlert(error instanceof Error ? error.message : 'Could not load published exam forms.');
      });
    return () => { active = false; };
  }, [language, candidateSessionKey]);

  useEffect(() => {
    let active = true;
    const loadInstituteForms = () => {
      apiRequest<{ forms: Record<string, unknown>[] }>('/api/institute-forms')
        .then(({ forms }) => {
          if (active) setPublishedInstituteForms(forms);
        })
        .catch((error: unknown) => {
          if (active) {
            setSystemAlert(error instanceof Error ? error.message : 'Could not load approved organisation forms.');
          }
        });
    };
    loadInstituteForms();
    const interval = window.setInterval(loadInstituteForms, 30_000);
    window.addEventListener('focus', loadInstituteForms);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('focus', loadInstituteForms);
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadNotices = () => {
      apiRequest<{ notices: Record<string, unknown>[] }>('/api/notices')
        .then(({ notices }) => {
          if (!active) return;
          setPortalNotices(notices.map((notice) => mapPublishedNotice(notice, LANGUAGE_LOCALES[language])));
          setNoticeLoadError(null);
        })
        .catch((error: unknown) => {
          if (!active) return;
          setNoticeLoadError(error instanceof Error ? error.message : 'Could not load published notices.');
        });
    };
    loadNotices();
    const interval = window.setInterval(loadNotices, 30_000);
    window.addEventListener('focus', loadNotices);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('focus', loadNotices);
    };
  }, [language]);

  useEffect(() => {
    // apiRequestWithMeta (rather than apiRequest) so the error carries the server's `code`.
    apiRequestWithMeta<{
      user: { loginId: string; name: string; role: 'candidate' | 'center' | 'official'; isSuperAdmin: boolean };
    }>('/api/auth/me')
      .then(({ data: { user } }) => {
        const roleLabels = {
          candidate: 'Registered Candidate',
          center: 'Test Center Admin',
          official: 'Assessment Official',
        };
        setLoggedInUser({
          name: user.name,
          role: roleLabels[user.role],
          id: user.loginId,
          accountRole: user.role,
          isSuperAdmin: user.isSuperAdmin,
        });
      })
      .catch((error: unknown) => {
        // AUTH C1.9.2: an Official session without MFA (for example one issued before MFA) is refused by
        // the server, which also clears its cookie. That is a signed-out state, not a system fault.
        const signedOut = error instanceof ApiError && (error.status === 401 || (error.status === 403 && error.code === 'ADMIN_MFA_REQUIRED'));
        if (!signedOut) {
          setSystemAlert(error instanceof Error ? error.message : 'Could not connect to the account service.');
        }
      })
      .finally(() => setAuthLoading(false));
  }, []);

  const navigateToCandidatePublicSite = (replace = false) => {
    const originSite = readCandidateOriginSite();
    const targetPath = originSite ? `/i/${encodeURIComponent(originSite)}` : '/';
    if (surfaceHostnames) {
      const marketingUrl = urlForSurface(`${window.location.origin}${targetPath}`, 'marketing', surfaceHostnames);
      if (marketingUrl && new URL(marketingUrl).host !== window.location.host) {
        if (replace) {
          window.location.replace(marketingUrl);
        } else {
          window.location.assign(marketingUrl);
        }
        return;
      }
    }
    navigate(targetPath, { replace });
  };

  const handleLogout = async (returnToMarketing = false) => {
    try {
      const originSite = loggedInUser?.accountRole === 'candidate' ? readCandidateOriginSite() : null;
      await apiRequest<void>('/api/auth/logout', { method: 'POST' });
      clearPortalHintInBrowser();
      clearCandidateOriginSite();
      setPortalHint(null);
      setLoggedInUser(null);
      setInactivityWarning(false);
      if ((returnToMarketing || originSite) && surfaceHostnames) {
        const targetPath = originSite ? `/i/${encodeURIComponent(originSite)}` : '/';
        const marketingHome = urlForSurface(`${window.location.origin}${targetPath}`, 'marketing', surfaceHostnames);
        if (marketingHome) {
          window.location.replace(marketingHome);
          return;
        }
      }
      navigate(originSite ? `/i/${encodeURIComponent(originSite)}` : '/', { replace: true });
    } catch (error) {
      setSystemAlert(error instanceof Error ? error.message : 'Could not sign out. Please try again.');
    }
  };

  // 15-minute inactivity auto-logout for all signed-in roles (synced across tabs on the same surface).
  useEffect(() => {
    if (!loggedInUser) {
      setInactivityWarning(false);
      return;
    }
    const activeRole = loggedInUser.accountRole;
    const activeName = loggedInUser.name;
    const now = Date.now();
    lastActivityRef.current = now;
    try { window.localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(now)); } catch { /* ignore */ }

    const recordActivity = () => {
      const ts = Date.now();
      if (ts - lastActivityRef.current < 10_000) return;
      lastActivityRef.current = ts;
      setInactivityWarning(false);
      try { window.localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(ts)); } catch { /* ignore */ }
      if ((activeRole === 'center' || activeRole === 'candidate') && ts - lastHintRefreshRef.current >= 120_000) {
        lastHintRefreshRef.current = ts;
        savePortalHintInBrowser({ role: activeRole, name: activeName });
      }
    };

    const checkInactivity = () => {
      let latest = lastActivityRef.current;
      try {
        const stored = Number(window.localStorage.getItem(LAST_ACTIVITY_STORAGE_KEY));
        if (Number.isFinite(stored) && stored > latest) {
          latest = stored;
          lastActivityRef.current = stored;
        }
      } catch { /* ignore */ }
      const idleMs = Date.now() - latest;
      if (idleMs >= INACTIVITY_TIMEOUT_MS) {
        setInactivityWarning(false);
        void apiRequest<void>('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
        clearPortalHintInBrowser();
        clearCandidateOriginSite();
        setPortalHint(null);
        setLoggedInUser(null);
        setSessionNotice('You were automatically signed out after 15 minutes of inactivity. Please sign in again.');
        navigate(`/login/${activeRole}`, { replace: true });
      } else if (idleMs >= INACTIVITY_WARNING_MS) {
        setInactivityWarning(true);
      } else {
        setInactivityWarning(false);
      }
    };

    const events: (keyof WindowEventMap)[] = ['mousedown', 'keydown', 'touchstart', 'scroll', 'click'];
    for (const evt of events) window.addEventListener(evt, recordActivity, { passive: true });
    document.addEventListener('visibilitychange', checkInactivity);
    const interval = window.setInterval(checkInactivity, 15_000);
    return () => {
      for (const evt of events) window.removeEventListener(evt, recordActivity);
      document.removeEventListener('visibilitychange', checkInactivity);
      window.clearInterval(interval);
    };
  }, [loggedInUser]);

  const requireCandidateLogin = (action: () => void) => {
    if (loggedInUser?.accountRole === 'candidate') {
      action();
      return;
    }
    if (loggedInUser) {
      setSystemAlert('You are already signed in to another portal. Please sign out first to use Student services.');
      return;
    }
    if (portalHint?.role === 'center') {
      setSystemAlert(`You are currently signed in as an Organisation (${portalHint.name}). Please sign out first before signing in as a Student.`);
      navigate('/login/candidate');
      return;
    }
    setPendingServiceAction(() => action);
    navigate('/login/candidate');
  };

  const handleOpenAdmitCard = () => requireCandidateLogin(() => setIsAdmitCardOpen(true));
  const handleOpenMockExam = () => requireCandidateLogin(() => setIsMockExamOpen(true));
  const handleOpenAnswerKey = () => requireCandidateLogin(() => setIsAnswerKeyOpen(true));
  const handleOpenResults = () => requireCandidateLogin(() => setIsResultOpen(true));
  const handleOpenCenterLocator = () => requireCandidateLogin(() => setIsCenterLocatorOpen(true));


  const handleOpenExamApply = (exam: ExamItem) => {
    if (!exam.isButtonActive || !isRegistrationOpen(exam.regStart, exam.regEnd, exam.timeZone || DEFAULT_EXAM_TIME_ZONE)) {
      setSystemAlert(`Applications for ${exam.name} are not open. Please check the exam schedule.`);
      window.setTimeout(() => setSystemAlert(null), 6000);
      return;
    }
    if (loggedInUser?.accountRole === 'candidate') {
      setActiveApplyExam(exam);
    } else if (loggedInUser || portalHint?.role === 'center') {
      requireCandidateLogin(() => setActiveApplyExam(exam));
    } else {
      setDirectApplyTarget({
        kind: 'exam',
        examCode: exam.code,
        title: exam.name,
        category: exam.category,
        mode: exam.mode,
        deadline: exam.regEnd,
        feeRupees: exam.feePaise ? Math.round(exam.feePaise / 100) : 0,
        feePaise: exam.feePaise,
        upiId: exam.upiId,
        upiPayeeName: exam.upiPayeeName,
      });
    }
  };

  const handleOpenGrievance = () => {
    requireCandidateLogin(() => {
      setIsFeedbackOpen(true);
      setSystemAlert('Candidate helpdesk is open. Submit your issue using the feedback panel.');
      setTimeout(() => setSystemAlert(null), 6000);
    });
  };

  const handleNoticeCategoryFilter = (category: string) => {
    const matched = portalNotices.find((n) => n.category === category);
    if (matched) {
      setActiveNotice(matched);
    } else {
      setIsSearchOpen(true);
    }
  };

  const getFontSizeClass = () => {
    if (fontSizeLevel === -1) return 'text-[92%]';
    if (fontSizeLevel === 1) return 'text-[108%]';
    if (fontSizeLevel === 2) return 'text-[116%]';
    return 'text-[100%]';
  };

  const dashboardRole = pathname.match(/^\/dashboard\/(candidate|center|official)\/?$/)?.[1] as PortalRole | undefined;
  const loginRole = pathname.match(/^\/login\/(candidate|center|official)\/?$/)?.[1] as PortalRole | undefined;

  // SM-1: Platform Staff pages have their own session and are never redirected by portal sessions.
  const platformStaffPage = isPlatformStaffPath(pathname);
  const pathSurface = requiredSurfaceForPath(pathname);
  // The Exam root is the candidate home. Wait for its host-only session lookup before
  // deciding whether a root visit belongs on Exam or public Marketing.
  const requiredSurface = platformStaffPage ? 'admin' : pathname === '/'
    ? authLoading ? null : loggedInUser?.accountRole === 'candidate' ? 'exam' : 'marketing'
    : pathSurface;

  // Each role's session cookie belongs to its own hostname. Public surfaces disclose only the public
  // hostnames, so the public site can never route to (or learn) the private Admin hostname.
  useEffect(() => {
    let active = true;
    apiRequest<{ hostnames: DisclosedSurfaceHostnames }>('/api/surface-hostnames')
      .then(({ hostnames }) => {
        const previewEnabled = import.meta.env.DEV
          && (import.meta.env as ImportMetaEnv & { VITE_ELTNOY_LIVE_PREVIEW?: string }).VITE_ELTNOY_LIVE_PREVIEW === 'true';
        const routedHostnames = surfaceHostnamesForLocalInstitutePreview(
          hostnames,
          window.location.hostname,
          previewEnabled,
        );
        if (active) setSurfaceHostnames(routedHostnames);
      })
      .catch(() => {
        if (active) setSurfaceRoutingFailed(true);
      });
    return () => { active = false; };
  }, []);

  const navigationPlan = surfaceHostnames
    ? planSurfaceNavigation(window.location.href, requiredSurface, surfaceHostnames)
    : null;
  const navigationKey = navigationPlan
    ? `${navigationPlan.action}:${navigationPlan.action === 'redirect' ? navigationPlan.url : pathname}`
    : null;

  // Move role flows to their own host, return signed-out visitors to Marketing for public content, and
  // keep the Admin host on Admin sign-in instead of public pages.
  useEffect(() => {
    if (!navigationPlan) return;
    if (navigationPlan.action === 'redirect') window.location.replace(navigationPlan.url);
    else if (navigationPlan.action === 'admin_home') {
      window.history.replaceState({}, '', ADMIN_HOME_PATH);
      setPathname(ADMIN_HOME_PATH);
    } else if (navigationPlan.action === 'invalid') {
      setSystemAlert('The portal hostname configuration is invalid. Please contact support.');
    }
  }, [navigationKey]);

  useEffect(() => {
    if (surfaceRoutingFailed && requiredSurface && requiredSurface !== 'admin') {
      setSystemAlert('Could not load portal routing configuration. Please try again.');
    }
  }, [surfaceRoutingFailed, requiredSurface]);

  useEffect(() => {
    if (authLoading || platformStaffPage || !pathname.startsWith('/dashboard/')) return;
    if (isBalaTalentOnlyUser(loggedInUser)) {
      navigate('/balatalent/app', { replace: true });
      return;
    }
    if (!dashboardRole || !loggedInUser || loggedInUser.accountRole !== dashboardRole) {
      navigate(loggedInUser ? (isBalaTalentOnlyUser(loggedInUser) ? '/balatalent/app' : `/dashboard/${loggedInUser.accountRole}`) : `/login/${dashboardRole ?? 'candidate'}`, { replace: true });
    }
  }, [authLoading, dashboardRole, loggedInUser, pathname, platformStaffPage]);

  useEffect(() => {
    if (!authLoading && loggedInUser && !platformStaffPage && pathname.startsWith('/login')) {
      navigate(isBalaTalentOnlyUser(loggedInUser) ? '/balatalent/app' : `/dashboard/${loggedInUser.accountRole}`, { replace: true });
    }
  }, [authLoading, loggedInUser, pathname, platformStaffPage]);

  // Only the owning portal site can see its own host-only session. If it finds none (expired or
  // signed out elsewhere), the cross-subdomain hint for that role is stale: remove it.
  useEffect(() => {
    if (authLoading || loggedInUser || !surfaceHostnames || !portalHint) return;
    const onOwningInstitution = portalHint.role === 'center' && window.location.hostname === surfaceHostnames.institution;
    const onOwningExam = portalHint.role === 'candidate' && window.location.hostname === surfaceHostnames.exam;
    if (!onOwningInstitution && !onOwningExam) return;
    clearPortalHintInBrowser();
    setPortalHint(null);
  }, [authLoading, loggedInUser, surfaceHostnames, portalHint]);

  // Sibling-site active session hint (for Institute on institution.eltnoy.com or Student on exam.eltnoy.com).
  const activeRemoteSession = !loggedInUser && portalHint && surfaceHostnames
    ? (() => {
      const targetSurface = portalHint.role === 'center' ? 'institution' : 'exam';
      const owningHost = surfaceHostnames[targetSurface];
      if (!owningHost || window.location.hostname === owningHost) return null;
      const dashboardPath = portalHint.role === 'center' ? '/dashboard/center' : '/dashboard/candidate';
      const signOutPath = portalHint.role === 'center' ? '/sign-out/institute' : '/sign-out/student';
      const dashboardHref = urlForSurface(`${window.location.origin}${dashboardPath}`, targetSurface, surfaceHostnames);
      const signOutHref = urlForSurface(`${window.location.origin}${signOutPath}`, targetSurface, surfaceHostnames);
      return dashboardHref && signOutHref
        ? { name: portalHint.name, role: portalHint.role, href: dashboardHref, signOutHref }
        : null;
    })()
    : null;

  const handlePortalLogin = (user: { name: string; id: string; role: PortalRole; isSuperAdmin: boolean }) => {
    const roleLabels: Record<PortalRole, string> = {
      candidate: 'Registered Candidate',
      center: 'Test Center Admin',
      official: 'Assessment Official',
    };
    setSessionNotice(null);
    if (user.role === 'center' || user.role === 'candidate') {
      savePortalHintInBrowser({ role: user.role, name: user.name });
      setPortalHint({ role: user.role, name: user.name });
    }
    setLoggedInUser({ ...user, accountRole: user.role, role: roleLabels[user.role] });
    if (isBalaTalentOnlyUser({ id: user.id, accountRole: user.role })) {
      navigate('/balatalent/app', { replace: true });
    } else if (user.role === 'candidate' && pendingServiceAction) {
      navigate('/', { replace: true });
      pendingServiceAction();
      setPendingServiceAction(null);
    } else {
      navigate(`/dashboard/${user.role}`, { replace: true });
    }
  };

  // Admin and Platform Staff pages render only on the Admin host, confirmed by the server's surface
  // answer. Anywhere else (the public site, a static preview, a failed lookup) they are "not found".
  if (requiredSurface === 'admin' && navigationPlan?.action !== 'stay') {
    if (surfaceRoutingFailed || navigationPlan?.action === 'not_found') {
      return (
        <main className="min-h-screen bg-eltnoy-surface-muted p-10 text-center text-slate-700">
          <h1 className="text-2xl font-black text-eltnoy-navy-800">Page not found</h1>
          <p className="mt-2 text-sm text-slate-600">This page is not available on this website.</p>
          <button type="button" onClick={() => navigate('/')} className="mt-6 rounded-lg bg-brand-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-600">Go to the home page</button>
        </main>
      );
    }
    return <main className="min-h-screen bg-eltnoy-surface-muted p-10 text-center text-slate-600">Checking secure connection…</main>;
  }

  if (platformStaffPage) {
    return <Suspense fallback={RouteLoadingFallback}><PlatformStaffPortal pathname={pathname} navigate={navigate} onHome={() => navigate('/')} /></Suspense>;
  }

  const customSiteSlug = customSiteSlugForHostname(window.location.hostname);
  const sitePath = pathname.match(/^\/i\/([^/]+)\/?$/);
  if (sitePath) {
    return <Suspense fallback={RouteLoadingFallback}><InstituteSitePage username={decodeURIComponent(sitePath[1])} onHome={() => navigate('/')} /></Suspense>;
  }
  if (customSiteSlug && (pathname === '/' || pathname === '/index.html')) {
    return <Suspense fallback={RouteLoadingFallback}><InstituteSitePage username={customSiteSlug} onHome={() => navigate('/')} /></Suspense>;
  }

  if (/^\/ngo\/volunteer\/?$/.test(pathname)) {
    const siteParam = new URLSearchParams(window.location.search).get('site')?.trim().toLowerCase() ?? '';
    const effectiveSiteSlug = ORIGIN_SITE_RE.test(siteParam) ? siteParam : (customSiteSlug || undefined);
    const backPath = customSiteSlug ? '/' : (ORIGIN_SITE_RE.test(siteParam) ? `/i/${encodeURIComponent(siteParam)}` : '/');
    return <Suspense fallback={RouteLoadingFallback}><NgoVolunteerPortal siteSlug={effectiveSiteSlug} onBack={() => navigate(backPath)} /></Suspense>;
  }

  if (/^\/ngo\/staff\/?$/.test(pathname)) {
    const siteParam = new URLSearchParams(window.location.search).get('site')?.trim().toLowerCase() ?? '';
    const effectiveSiteSlug = ORIGIN_SITE_RE.test(siteParam) ? siteParam : (customSiteSlug || undefined);
    const backPath = customSiteSlug ? '/' : (ORIGIN_SITE_RE.test(siteParam) ? `/i/${encodeURIComponent(siteParam)}` : '/');
    return <Suspense fallback={RouteLoadingFallback}><NgoStaffPortal siteSlug={effectiveSiteSlug} onBack={() => navigate(backPath)} /></Suspense>;
  }

  if (/^\/ngo\/etest\/?$/.test(pathname)) {
    const siteParam = new URLSearchParams(window.location.search).get('site')?.trim().toLowerCase() ?? '';
    const effectiveSiteSlug = ORIGIN_SITE_RE.test(siteParam) ? siteParam : (customSiteSlug || undefined);
    const backPath = customSiteSlug ? '/' : (ORIGIN_SITE_RE.test(siteParam) ? `/i/${encodeURIComponent(siteParam)}` : '/');
    return <Suspense fallback={RouteLoadingFallback}><NgoPublicETestPortal siteSlug={effectiveSiteSlug} onBack={() => navigate(backPath)} /></Suspense>;
  }

  if (/^\/verify-certificate\/?$/.test(pathname)) {
    return <Suspense fallback={RouteLoadingFallback}><CertificateCheckPage initialCode={new URLSearchParams(window.location.search).get('code') ?? ''} onHome={() => navigate('/')} /></Suspense>;
  }

  if (/^\/visitor-enquiry\/?$/.test(pathname)) {
    return <Suspense fallback={RouteLoadingFallback}><VisitorEnquiryPage onHome={() => navigate('/')} /></Suspense>;
  }

  if (/^\/demo-rating\/?$/.test(pathname)) {
    return <Suspense fallback={RouteLoadingFallback}><DemoRatingPage onHome={() => navigate('/')} /></Suspense>;
  }

  const productMatch = pathname.match(/^\/products\/(ngo-erp|school-erp|lms|live-meet|online-exam)\/?$/);
  if (productMatch) {
    return (
      <Suspense fallback={RouteLoadingFallback}>
        <ProductShowcasePage
          product={productMatch[1] as 'ngo-erp' | 'school-erp' | 'lms' | 'live-meet' | 'online-exam'}
          onNavigate={navigate}
          onBookDemo={() => navigate('/visitor-enquiry')}
          onOpenLogin={() => navigate(loggedInUser ? (isBalaTalentOnlyUser(loggedInUser) ? '/balatalent/app' : `/dashboard/${loggedInUser.accountRole}`) : '/login')}
        />
      </Suspense>
    );
  }

  if (/^\/pricing\/?$/.test(pathname)) {
    return (
      <Suspense fallback={RouteLoadingFallback}>
        <PricingPage
          onNavigate={navigate}
          onBookDemo={() => navigate('/visitor-enquiry')}
          onOpenLogin={() => navigate(loggedInUser ? (isBalaTalentOnlyUser(loggedInUser) ? '/balatalent/app' : `/dashboard/${loggedInUser.accountRole}`) : '/login')}
        />
      </Suspense>
    );
  }

  if (/^\/(?:verify-staff|staff-id)\/?$/.test(pathname)) {
    return (
      <Suspense fallback={RouteLoadingFallback}>
        <StaffVerifyPage onBackHome={() => navigate('/')} />
      </Suspense>
    );
  }

  if (/^\/live-meet\/?$/.test(pathname)) {
    return (
      <Suspense fallback={RouteLoadingFallback}>
        <EltnoyLiveMeetPortal
          onHome={() => navigate('/', { replace: true })}
          onEnquiry={() => navigate('/visitor-enquiry')}
        />
      </Suspense>
    );
  }

  if (/^\/live-eclass\/?$/.test(pathname)) {
    return (
      <Suspense fallback={RouteLoadingFallback}>
        <EltnoyLiveEClassPortal
          onHome={() => navigate('/', { replace: true })}
          onEnquiry={() => navigate('/visitor-enquiry')}
          onInstituteLogin={() => navigate(loggedInUser?.accountRole === 'center' ? '/dashboard/center' : '/login/center')}
        />
      </Suspense>
    );
  }

  if (/^\/balatalent\/app\/?$/i.test(pathname)) {
    if (navigationPlan?.action === 'redirect' || (!surfaceHostnames && !surfaceRoutingFailed)) {
      return <main className="min-h-screen bg-eltnoy-surface-muted p-10 text-center text-slate-600">Opening secure portal…</main>;
    }
    return (
      <Suspense fallback={RouteLoadingFallback}>
        <BalaTalentWorkspace
          loggedInUser={loggedInUser ? { name: loggedInUser.name, role: loggedInUser.accountRole, id: loggedInUser.id } : null}
          authLoading={authLoading}
          onHome={() => navigate('/', { replace: true })}
        />
      </Suspense>
    );
  }

  if (/^\/balatalent\/center-authoring\/?$/i.test(pathname)) {
    if (navigationPlan?.action === 'redirect' || (!surfaceHostnames && !surfaceRoutingFailed)) {
      return <main className="min-h-screen bg-eltnoy-surface-muted p-10 text-center text-slate-600">Opening secure portal…</main>;
    }
    return (
      <Suspense fallback={RouteLoadingFallback}>
        <BalaTalentAuthoringConsole
          mode="institution"
          loggedInUser={loggedInUser ? { name: loggedInUser.name, role: loggedInUser.accountRole, id: loggedInUser.id, isSuperAdmin: loggedInUser.isSuperAdmin } : null}
          authLoading={authLoading}
          onHome={() => navigate('/', { replace: true })}
          onLogin={() => navigate('/login/center')}
          onOpenDashboard={() => navigate(loggedInUser ? (isBalaTalentOnlyUser(loggedInUser) ? '/balatalent/app' : `/dashboard/${loggedInUser.accountRole}`) : '/login/center')}
        />
      </Suspense>
    );
  }

  if (/^\/balatalent\/admin-authoring\/?$/i.test(pathname)) {
    return (
      <Suspense fallback={RouteLoadingFallback}>
        <BalaTalentAuthoringConsole
          mode="admin"
          loggedInUser={loggedInUser ? { name: loggedInUser.name, role: loggedInUser.accountRole, id: loggedInUser.id, isSuperAdmin: loggedInUser.isSuperAdmin } : null}
          authLoading={authLoading}
          onHome={() => navigate('/', { replace: true })}
          onLogin={() => navigate('/login/official')}
          onOpenDashboard={() => navigate(loggedInUser ? (isBalaTalentOnlyUser(loggedInUser) ? '/balatalent/app' : `/dashboard/${loggedInUser.accountRole}`) : '/login/official')}
        />
      </Suspense>
    );
  }

  if (/^\/balatalent\/verify\/?$/i.test(pathname)) {
    return (
      <Suspense fallback={RouteLoadingFallback}>
        <PublicCredentialVerifyView
          initialCode={new URLSearchParams(window.location.search).get('code') ?? ''}
          onHome={() => navigate('/', { replace: true })}
        />
      </Suspense>
    );
  }

  const mcqStudioMatch = pathname.match(/^\/mcq-studio(?:\/channel\/([a-z0-9-]+))?\/?$/i);
  if (mcqStudioMatch) {
    return (
      <Suspense fallback={RouteLoadingFallback}>
        <McqStudioPage
          initialChannelHandle={mcqStudioMatch[1] ? decodeURIComponent(mcqStudioMatch[1]).toLowerCase() : undefined}
          onHome={() => navigate('/', { replace: true })}
          onLogin={() => navigate('/login/candidate')}
          onNavigate={navigate}
          loggedInUser={loggedInUser ? { name: loggedInUser.name, role: loggedInUser.accountRole, id: loggedInUser.id } : null}
        />
      </Suspense>
    );
  }

  const portalMatch = pathname.match(/^\/portal(?:\/([a-z0-9-]+))?\/?$/i);
  if (portalMatch) {
    const portalSlug = portalMatch[1] ? decodeURIComponent(portalMatch[1]).toLowerCase() : undefined;
    const rawTemplate = new URLSearchParams(window.location.search).get('template')?.trim().toLowerCase();
    const portalTemplateMode = rawTemplate === 'school' || rawTemplate === 'academy' ? rawTemplate : undefined;
    return (
      <Suspense fallback={RouteLoadingFallback}>
        <WhiteLabelStudentPortal
          instituteSlug={portalSlug}
          templateMode={portalTemplateMode}
          onLogout={() => void handleLogout(false)}
          onOpenExternalModule={(moduleKey) => {
            const channelQuery = portalSlug ? `&channel=${encodeURIComponent(portalSlug)}` : '';
            if (moduleKey === 'live-mcq') {
              navigate(`/mcq-studio?tab=live-classroom${channelQuery}`);
            } else if (moduleKey === 'test-series') {
              navigate(`/mcq-studio?tab=student-dashboard${channelQuery}`);
            } else if (moduleKey === 'study-material' || moduleKey === 'digital-library') {
              navigate(portalSlug ? `/mcq-studio/channel/${encodeURIComponent(portalSlug)}` : '/mcq-studio?tab=explore');
            }
          }}
        />
      </Suspense>
    );
  }

  if (/^\/portal-admin\/?$/i.test(pathname)) {
    if (authLoading) {
      return <main className="min-h-screen bg-[#F5F7FC] p-10 text-center text-sm text-slate-600">Checking session...</main>;
    }
    if (!loggedInUser || loggedInUser.accountRole !== 'center') {
      return (
        <main className="grid min-h-screen place-items-center bg-[#F5F7FC] p-6">
          <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
            <h1 className="text-lg font-bold text-slate-900">Institute Admin Sign-In Required</h1>
            <p className="mt-2 text-sm text-slate-600">
              Sign in with your institution admin account to manage white-label student portal branding and banners.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/login/center')}
                className="rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Institute Login
              </button>
              <button
                type="button"
                onClick={() => navigate('/', { replace: true })}
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Home
              </button>
            </div>
          </section>
        </main>
      );
    }
    return (
      <main className="min-h-screen bg-[#F5F7FC] p-4 sm:p-6">
        <div className="mx-auto max-w-[1400px] space-y-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => navigate('/dashboard/center')}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              ← Back to Institute Dashboard
            </button>
          </div>
          <Suspense fallback={RouteLoadingFallback}>
            <PortalBrandingAdminView />
          </Suspense>
        </div>
      </main>
    );
  }

  // Direct academy-branded MCQ test share link: /<academy-slug>/<t-code> or /mcq-studio/<academy-slug>/<t-code>
  const mcqTestLinkMatch =
    pathname.match(/^\/mcq-studio\/([a-z0-9-]+)\/(t-[a-z0-9-]+|[a-z0-9-]+-[a-f0-9]{6})\/?$/i) ||
    pathname.match(/^\/([a-z0-9-]+)\/(t-[a-z0-9-]+)\/?$/i);
  if (
    mcqTestLinkMatch &&
    !['i', 'ngo', 'products', 'login', 'dashboard', 'sign-out', 'api'].includes(mcqTestLinkMatch[1].toLowerCase())
  ) {
    return (
      <Suspense fallback={RouteLoadingFallback}>
        <PrivateTestPortalPage
          academyHandle={decodeURIComponent(mcqTestLinkMatch[1]).toLowerCase()}
          testCode={decodeURIComponent(mcqTestLinkMatch[2])}
          onHome={() => navigate('/', { replace: true })}
        />
      </Suspense>
    );
  }

  if (/^\/utility\/?$/.test(pathname)) {
    const initialTool = new URLSearchParams(window.location.search).get('tool') ?? undefined;
    return (
      <Suspense fallback={RouteLoadingFallback}>
        <PublicDocUtilityPage
          initialTool={initialTool}
          isInstituteSignedIn={loggedInUser?.accountRole === 'center'}
          onHome={() => navigate('/', { replace: true })}
          onActivateLogin={() => navigate(loggedInUser?.accountRole === 'center' ? '/dashboard/center' : '/login/center')}
          onOpenDashboard={() => navigate('/dashboard/center')}
        />
      </Suspense>
    );
  }

  if (pathname === '/sign-out/institute' || pathname === '/sign-out/student') {
    const isStudentSignOut = pathname === '/sign-out/student';
    const signOutState = isStudentSignOut
      ? studentSignOutViewState({
        authLoading,
        hostnames: surfaceHostnames,
        currentHostname: window.location.hostname,
        accountRole: loggedInUser?.accountRole,
      })
      : instituteSignOutViewState({
        authLoading,
        hostnames: surfaceHostnames,
        currentHostname: window.location.hostname,
        accountRole: loggedInUser?.accountRole,
      });
    const marketingHome = surfaceHostnames
      ? urlForSurface(`${window.location.origin}/`, 'marketing', surfaceHostnames) ?? '/'
      : '/';
    return (
      <Suspense fallback={RouteLoadingFallback}>
        <InstituteSignOutPage
          role={isStudentSignOut ? 'candidate' : 'center'}
          state={signOutState}
          accountName={loggedInUser?.name}
          marketingHome={marketingHome}
          onSignOut={() => void handleLogout(true)}
          onCancel={() => navigate(isStudentSignOut ? '/dashboard/candidate' : '/dashboard/center')}
        />
      </Suspense>
    );
  }

  const awaitingSurfaceRedirect = Boolean(
    requiredSurface
    && requiredSurface !== 'marketing'
    && (navigationPlan?.action === 'redirect' || (!surfaceHostnames && !surfaceRoutingFailed)),
  );

  if (pathname.startsWith('/login')) {
    if (awaitingSurfaceRedirect) return <main className="min-h-screen bg-eltnoy-surface-muted p-10 text-center text-slate-600">Opening secure portal…</main>;
    if (authLoading) return <main className="min-h-screen bg-eltnoy-surface-muted p-10 text-center text-slate-600">Checking secure session…</main>;
    if (loggedInUser) return <main className="min-h-screen bg-eltnoy-surface-muted p-10 text-center text-slate-600">Opening your dashboard…</main>;
    // Block opening Student or Institute sign-in when another portal session is already active in this browser.
    if (activeRemoteSession && loginRole !== 'official') {
      const activeRoleLabel = activeRemoteSession.role === 'center' ? 'Organisation' : 'Student';
      const requestedRoleLabel = loginRole === 'candidate' ? 'Student' : loginRole === 'center' ? 'Organisation' : 'another portal';
      return (
        <main className="grid min-h-screen place-items-center bg-eltnoy-surface-muted p-6">
          <section className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm">
            <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-amber-100 text-amber-800">
              <ShieldAlert className="h-6 w-6" />
            </span>
            <h1 className="mt-4 text-xl font-black text-eltnoy-navy-800">Already signed in as {activeRoleLabel}</h1>
            <p className="mt-2 text-sm leading-6 text-slate-600">
              This browser is currently signed in as <strong>{activeRemoteSession.name}</strong> ({activeRoleLabel}).
              Please sign out first before opening {requestedRoleLabel} sign-in.
            </p>
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
              <a
                href={activeRemoteSession.signOutHref}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-700"
              >
                <LogOut className="h-4 w-4" /> Sign out first
              </a>
              <a
                href={activeRemoteSession.href}
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-bold text-slate-700 hover:bg-slate-50"
              >
                <LayoutDashboard className="h-4 w-4" /> Go to dashboard
              </a>
            </div>
            <button type="button" onClick={() => navigate('/', { replace: true })} className="mt-4 text-xs font-semibold text-slate-500 hover:text-eltnoy-navy-800 hover:underline">
              Return to home page
            </button>
          </section>
        </main>
      );
    }
    return (
      <Suspense fallback={RouteLoadingFallback}>
        <RoleLoginPage
          role={loginRole}
          surfaceHostnames={surfaceHostnames}
          initialNotice={sessionNotice}
          onBack={() => (loginRole === 'candidate' ? navigateToCandidatePublicSite(true) : navigate('/', { replace: true }))}
          onLogin={handlePortalLogin}
        />
      </Suspense>
    );
  }

  if (pathname.startsWith('/dashboard/')) {
    if (awaitingSurfaceRedirect) return <main className="min-h-screen bg-eltnoy-surface-muted p-10 text-center text-slate-600">Opening secure portal…</main>;
    if (authLoading) return <main className="min-h-screen bg-eltnoy-surface-muted p-10 text-center text-slate-600">Checking secure session…</main>;
    if (isBalaTalentOnlyUser(loggedInUser)) {
      return <main className="min-h-screen bg-eltnoy-surface-muted p-10 text-center text-slate-600">Opening BalaTalent.ai…</main>;
    }
    if (!loggedInUser || !dashboardRole || loggedInUser.accountRole !== dashboardRole) {
      return <main className="min-h-screen bg-eltnoy-surface-muted p-10 text-center text-slate-600">Redirecting to sign in…</main>;
    }
    return (
      <>
        {inactivityWarning && (
          <div role="alert" className="sticky top-0 z-50 flex flex-wrap items-center justify-center gap-3 border-b border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-semibold text-amber-950 shadow-xs">
            <Clock className="h-4 w-4 shrink-0 text-amber-700" />
            <span>You will be automatically signed out in less than 1 minute due to 15 minutes of inactivity.</span>
            <button
              type="button"
              onClick={() => {
                const ts = Date.now();
                lastActivityRef.current = ts;
                setInactivityWarning(false);
                try { window.localStorage.setItem(LAST_ACTIVITY_STORAGE_KEY, String(ts)); } catch { /* ignore */ }
              }}
              className="rounded-md bg-amber-900 px-3 py-1 text-xs font-bold text-white hover:bg-amber-800"
            >
              Stay signed in
            </button>
          </div>
        )}
        <Suspense fallback={RouteLoadingFallback}>
          <RoleDashboard
            user={{
              name: loggedInUser.name,
              id: loggedInUser.id,
              role: loggedInUser.accountRole,
              isSuperAdmin: loggedInUser.isSuperAdmin,
            }}
            onLogout={handleLogout}
            onHome={() => (loggedInUser.accountRole === 'candidate' ? navigateToCandidatePublicSite() : navigate('/'))}
            onOpenAdmitCard={() => {
              navigate('/');
              handleOpenAdmitCard();
            }}
            onOpenResults={() => {
              navigate('/');
              handleOpenResults();
            }}
          />
        </Suspense>
      </>
    );
  }

  return (
    <div
      className={`min-h-screen flex flex-col transition-all ${getFontSizeClass()} ${
        highContrast ? 'bg-black text-amber-300' : 'bg-eltnoy-surface-muted text-slate-900'
      }`}
    >
      {/* Top Utility Bar (Royal Purple): Phone | Email | 24x7 Support | Trusted Badge | Language | AI Assistant | Client Login */}
      <TopUtilityBar
        fontSizeLevel={fontSizeLevel}
        onFontSizeChange={setFontSizeLevel}
        highContrast={highContrast}
        onToggleHighContrast={() => setHighContrast((prev) => !prev)}
        onOpenGrievance={handleOpenGrievance}
        onOpenLogin={() => navigate(loggedInUser ? (isBalaTalentOnlyUser(loggedInUser) ? '/balatalent/app' : `/dashboard/${loggedInUser.accountRole}`) : '/login')}
        onNavigate={navigate}
        account={loggedInUser ? { name: loggedInUser.name, role: loggedInUser.accountRole } : null}
        authLoading={authLoading}
        onSignOut={() => void handleLogout()}
        instituteReturn={activeRemoteSession}
      />

      {/* Sticky Navbar: ELTNOY Logo, navigation links, search, and Request Demo CTA */}
      <StickyNavbar
        onNavigate={navigate}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenLogin={() => navigate(loggedInUser ? (isBalaTalentOnlyUser(loggedInUser) ? '/balatalent/app' : `/dashboard/${loggedInUser.accountRole}`) : '/login')}
        account={loggedInUser ? { name: loggedInUser.name, role: loggedInUser.accountRole } : null}
        authLoading={authLoading}
        onSignOut={() => void handleLogout()}
        onOpenAdmitCard={handleOpenAdmitCard}
        onOpenMockExam={handleOpenMockExam}
        onOpenCenterLocator={handleOpenCenterLocator}
        onOpenNoticeCategory={handleNoticeCategoryFilter}
        onSelectExamFilter={(examId) => {
          setSelectedExamFilter(examId);
          if (examId) document.getElementById('exam-list')?.scrollIntoView({ behavior: 'smooth' });
        }}
        onOpenResultsPortal={handleOpenResults}
        onOpenAnswerKeyPortal={handleOpenAnswerKey}
        onOpenInstituteDashboard={() => navigate('/login/center')}
        onOpenCandidateLogin={() => navigate('/login/candidate')}
        onOpenPricing={() => navigate('/pricing')}
        onRequestDemo={() => navigate('/visitor-enquiry')}
        onOpenLiveMeet={() => navigate('/live-meet')}
        onOpenLiveEClass={() => navigate('/live-eclass')}
        onOpenMcqStudio={() => navigate('/mcq-studio')}
        onOpenUtility={(tool) => navigate(tool ? `/utility?tool=${encodeURIComponent(tool)}` : '/utility')}
        instituteReturn={activeRemoteSession}
        examinations={publishedExams}
        activeNavTab={activeNavTab}
        setActiveNavTab={setActiveNavTab}
      />

      {/* System Toast Alert */}
      {systemAlert && (
        <div className="bg-eltnoy-navy-900 text-white px-4 py-2.5 text-xs text-center border-b border-sky-800 shadow-md flex items-center justify-center gap-2 animate-in slide-in-from-top-2">
          <CheckCircle2 className="w-4 h-4 text-brand-400 shrink-0" />
          <span>{systemAlert}</span>
          <button
            onClick={() => setSystemAlert(null)}
            className="ml-3 text-slate-300 hover:text-white underline text-[11px]"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Page Layout — ELTNOY Technology Homepage */}
      <main className="flex-1">
        <PublicHome
          examinations={publishedExams}
          notices={portalNotices}
          noticeLoadError={noticeLoadError}
          instituteListings={publishedInstituteForms}
          filterExamId={selectedExamFilter}
          isAuthenticated={Boolean(loggedInUser)}
          onOpenExamApply={handleOpenExamApply}
          onOpenNotice={(notice) => setActiveNotice(notice)}
          onOpenAdmitCard={handleOpenAdmitCard}
          onOpenResults={handleOpenResults}
          onOpenAnswerKey={handleOpenAnswerKey}
          onOpenMockExam={handleOpenMockExam}
          onOpenCenterLocator={handleOpenCenterLocator}
          onOpenGrievance={handleOpenGrievance}
          onCandidateEntry={() => navigate(loggedInUser ? (isBalaTalentOnlyUser(loggedInUser) ? '/balatalent/app' : `/dashboard/${loggedInUser.accountRole}`) : '/login/candidate')}
          onInstituteEntry={() => navigate(loggedInUser?.accountRole === 'center' ? '/dashboard/center' : '/login/center')}
          onNavigate={navigate}
        />
      </main>

      {/* FOOTER VALUE PROP: "Why Choose ELTNOY?" 4-Item Horizontal Strip + Full Directory */}
      <VerifiedInstitutesStrip />
      <FooterValueProp
        onOpenGrievance={handleOpenGrievance}
        onOpenAdmitCard={handleOpenAdmitCard}
        onOpenMockExam={handleOpenMockExam}
        onOpenCenterLocator={handleOpenCenterLocator}
        onOpenResults={handleOpenResults}
        onOpenLogin={() => navigate(loggedInUser ? (isBalaTalentOnlyUser(loggedInUser) ? '/balatalent/app' : `/dashboard/${loggedInUser.accountRole}`) : '/login')}
        onOpenCandidate={() => navigate(loggedInUser ? (isBalaTalentOnlyUser(loggedInUser) ? '/balatalent/app' : `/dashboard/${loggedInUser.accountRole}`) : '/login/candidate')}
        onOpenExams={() => document.getElementById('exam-list')?.scrollIntoView({ behavior: 'smooth' })}
      />

      {/* Interactive Modals (lazy-loaded on demand) */}
      <Suspense fallback={null}>
        {isAdmitCardOpen && (
          <AdmitCardModal
            isOpen={isAdmitCardOpen}
            onClose={() => setIsAdmitCardOpen(false)}
            publishedExams={publishedExams}
          />
        )}

        {isMockExamOpen && (
          <CbtMockExamModal
            isOpen={isMockExamOpen}
            onClose={() => setIsMockExamOpen(false)}
          />
        )}

        {isSearchOpen && (
          <GlobalSearchModal
            isOpen={isSearchOpen}
            onClose={() => setIsSearchOpen(false)}
            onSelectExam={(exam) => {
              setSelectedExamFilter(exam.id);
              window.scrollTo({ top: 600, behavior: 'smooth' });
            }}
            onSelectNotice={(notice) => setActiveNotice(notice)}
            onOpenAdmitCard={handleOpenAdmitCard}
            onOpenMockExam={handleOpenMockExam}
            examinations={publishedExams}
            notices={portalNotices}
          />
        )}

        {isCenterLocatorOpen && (
          <CenterLocatorModal
            isOpen={isCenterLocatorOpen}
            onClose={() => setIsCenterLocatorOpen(false)}
          />
        )}

        {activeNotice && (
          <NoticeDetailModal
            notice={activeNotice}
            onClose={() => setActiveNotice(null)}
          />
        )}

        {activeApplyExam && (
          <ExamApplyModal
            exam={activeApplyExam}
            onClose={() => setActiveApplyExam(null)}
            onApplicationComplete={(appNo) => {
              setSystemAlert(`Application registration successful! Generated Application No: ${appNo}`);
            }}
          />
        )}

        {/* Candidate Result & Rank Card Portal */}
        {isResultOpen && (
          <CandidateResultModal
            isOpen={isResultOpen}
            onClose={() => setIsResultOpen(false)}
            publishedExams={publishedExams}
          />
        )}

        {/* Answer Key & Objection Tracker */}
        {isAnswerKeyOpen && (
          <AnswerKeyObjectionModal
            isOpen={isAnswerKeyOpen}
            onClose={() => setIsAnswerKeyOpen(false)}
          />
        )}

        {/* Persistent Feedback & Bug Report Slide-out Panel */}
        <FeedbackSlideOut
          isOpen={isFeedbackOpen}
          onOpen={handleOpenGrievance}
          onClose={() => setIsFeedbackOpen(false)}
          loggedInUser={loggedInUser}
        />

        {directApplyTarget && (
          <PublicDirectApplyModal
            target={directApplyTarget}
            organizationName="ELTNOY Technology"
            studentLoginHref="/login/candidate"
            onClose={() => setDirectApplyTarget(null)}
          />
        )}

        {/* Floating ELTNOY AI Chatbox for main public website (eltnoy.com) */}
        <EltnoyAiChatbox
          mode="public-website"
          instituteCode="public"
          instituteName="ELTNOY Technology"
          onNavigatePath={navigate}
        />
      </Suspense>
    </div>
  );
}
