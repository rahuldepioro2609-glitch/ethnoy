/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { InstituteSitePage } from './components/site/InstituteSitePage';
import { PublicHome } from './components/PublicHome';
import { MetricsBanner } from './components/MetricsBanner';
import { ThreeColumnDataGrid } from './components/ThreeColumnDataGrid';
import { CertificateCheckPage } from './components/CertificateCheckPage';
import React, { useState, useEffect } from 'react';
import { TopUtilityBar } from './components/TopUtilityBar';
import { StickyNavbar } from './components/StickyNavbar';
import { FAQAccordion } from './components/FAQAccordion';
import { FooterValueProp } from './components/FooterValueProp';
import { VerifiedInstitutesStrip } from './components/VerifiedInstitutesStrip';
import { AdmitCardModal } from './components/AdmitCardModal';
import { CbtMockExamModal } from './components/CbtMockExamModal';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { CenterLocatorModal } from './components/CenterLocatorModal';
import { NoticeDetailModal } from './components/NoticeDetailModal';
import { ExamApplyModal } from './components/ExamApplyModal';
import { CandidateResultModal } from './components/CandidateResultModal';
import { AnswerKeyObjectionModal } from './components/AnswerKeyObjectionModal';
import { FeedbackSlideOut } from './components/FeedbackSlideOut';
import { ExamItem, NoticeItem } from './data/portalData';
import { CheckCircle2, CalendarDays } from 'lucide-react';
import { ApiError, apiRequest, apiRequestWithMeta } from './api';
import { PortalRole, RoleDashboard, RoleLoginPage } from './components/RolePortal';
import { InstituteSignOutPage } from './components/InstituteSignOutPage';
import { PlatformStaffPortal } from './components/staff/PlatformStaffPortal';
import { isPlatformStaffPath } from './utils/staffAccess';
import { DEFAULT_EXAM_TIME_ZONE, getDateOnlyParts, isRegistrationOpen } from './utils/examSchedule';
import { LANGUAGE_LOCALES, Language } from './utils/languageLogic';
import { useLanguage } from './utils/languageContext';
import { ADMIN_HOME_PATH, instituteSignOutViewState, planSurfaceNavigation, requiredSurfaceForPath, surfaceHostnamesForLocalInstitutePreview, urlForSurface, type DisclosedSurfaceHostnames } from './utils/surfaceNavigation';
import { clearPortalHintInBrowser, readPortalHintFromBrowser, type PortalHint } from './utils/portalHint';

const CANDIDATE_REDIRECT_INTENT_KEY = 'eltnoy:candidate-redirect-intent';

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
  // GET /api/surface-hostnames: public surfaces omit the private Admin hostname.
  const [surfaceHostnames, setSurfaceHostnames] = useState<DisclosedSurfaceHostnames | null>(null);
  const [surfaceRoutingFailed, setSurfaceRoutingFailed] = useState(false);
  // Display-only "signed in on the Institute site" hint (utils/portalHint.ts). Never a credential.
  const [portalHint, setPortalHint] = useState<PortalHint | null>(() => readPortalHintFromBrowser());

  const navigate = (path: string) => {
    window.history.pushState({}, '', path);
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
    const exam = params.get('exam')?.trim() ?? '';
    const service = params.get('service');
    const intent = /^[A-Za-z0-9._-]{1,100}$/.test(exam)
      ? { exam }
      : service === 'admit-card' || service === 'results'
        ? { service }
        : null;
    if (!intent) return;
    try {
      window.sessionStorage.setItem(CANDIDATE_REDIRECT_INTENT_KEY, JSON.stringify(intent));
    } catch {
      setSystemAlert('Your requested portal destination could not be saved for sign-in. Please open it again after signing in.');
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
            setSystemAlert(error instanceof Error ? error.message : 'Could not load approved institute forms.');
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

  const handleLogout = async (returnToMarketing = false) => {
    try {
      await apiRequest<void>('/api/auth/logout', { method: 'POST' });
      clearPortalHintInBrowser();
      setPortalHint(null);
      setLoggedInUser(null);
      if (returnToMarketing && surfaceHostnames) {
        const marketingHome = urlForSurface(`${window.location.origin}/`, 'marketing', surfaceHostnames);
        if (marketingHome) {
          window.location.assign(marketingHome);
          return;
        }
      }
      navigate('/');
    } catch (error) {
      setSystemAlert(error instanceof Error ? error.message : 'Could not sign out. Please try again.');
    }
  };

  const requireCandidateLogin = (action: () => void) => {
    if (loggedInUser?.accountRole === 'candidate') {
      action();
      return;
    }
    if (loggedInUser) {
      setSystemAlert('Please sign in with a student account to use this service.');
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
    requireCandidateLogin(() => setActiveApplyExam(exam));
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
    if (navigationPlan.action === 'redirect') window.location.assign(navigationPlan.url);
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
    if (!dashboardRole || !loggedInUser || loggedInUser.accountRole !== dashboardRole) {
      navigate(loggedInUser ? `/dashboard/${loggedInUser.accountRole}` : `/login/${dashboardRole ?? 'candidate'}`);
    }
  }, [authLoading, dashboardRole, loggedInUser, pathname, platformStaffPage]);

  useEffect(() => {
    if (!authLoading && loggedInUser && !platformStaffPage && pathname.startsWith('/login')) {
      navigate(`/dashboard/${loggedInUser.accountRole}`);
    }
  }, [authLoading, loggedInUser, pathname, platformStaffPage]);

  // Only the Institute site can see the Institute session. If it finds none (expired, signed out
  // elsewhere), the public "back to dashboard" hint is stale: remove it.
  useEffect(() => {
    if (authLoading || loggedInUser || !surfaceHostnames?.institution) return;
    if (window.location.hostname !== surfaceHostnames.institution) return;
    clearPortalHintInBrowser();
    setPortalHint(null);
  }, [authLoading, loggedInUser, surfaceHostnames]);

  // Public site: "<Institute> → dashboard" under the logo, linking to the Institute site (never to an
  // address taken from the cookie). Not shown when someone is signed in on this site itself.
  const instituteReturn = !loggedInUser && portalHint && surfaceHostnames?.institution
    && window.location.hostname !== surfaceHostnames.institution
    ? (() => {
      const dashboardHref = urlForSurface(`${window.location.origin}/dashboard/center`, 'institution', surfaceHostnames);
      const signOutHref = urlForSurface(`${window.location.origin}/sign-out/institute`, 'institution', surfaceHostnames);
      return dashboardHref && signOutHref ? { name: portalHint.name, href: dashboardHref, signOutHref } : null;
    })()
    : null;

  const handlePortalLogin = (user: { name: string; id: string; role: PortalRole; isSuperAdmin: boolean }) => {
    const roleLabels: Record<PortalRole, string> = {
      candidate: 'Registered Candidate',
      center: 'Test Center Admin',
      official: 'Assessment Official',
    };
    setLoggedInUser({ ...user, accountRole: user.role, role: roleLabels[user.role] });
    if (user.role === 'candidate' && pendingServiceAction) {
      navigate('/');
      pendingServiceAction();
      setPendingServiceAction(null);
    } else {
      navigate(`/dashboard/${user.role}`);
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
    return <PlatformStaffPortal pathname={pathname} navigate={navigate} onHome={() => navigate('/')} />;
  }

  const sitePath = pathname.match(/^\/i\/([^/]+)\/?$/);
  if (sitePath) {
    return <InstituteSitePage username={decodeURIComponent(sitePath[1])} onHome={() => navigate('/')} />;
  }

  if (/^\/verify-certificate\/?$/.test(pathname)) {
    return <CertificateCheckPage initialCode={new URLSearchParams(window.location.search).get('code') ?? ''} onHome={() => navigate('/')} />;
  }

  if (pathname === '/sign-out/institute') {
    const instituteSignOutState = instituteSignOutViewState({
      authLoading,
      hostnames: surfaceHostnames,
      currentHostname: window.location.hostname,
      accountRole: loggedInUser?.accountRole,
    });
    const marketingHome = surfaceHostnames
      ? urlForSurface(`${window.location.origin}/`, 'marketing', surfaceHostnames) ?? '/'
      : '/';
    return (
      <InstituteSignOutPage
        state={instituteSignOutState}
        accountName={loggedInUser?.name}
        marketingHome={marketingHome}
        onSignOut={() => void handleLogout(true)}
        onCancel={() => navigate('/dashboard/center')}
      />
    );
  }

  if (pathname.startsWith('/login')) {
    if (authLoading) return <main className="min-h-screen bg-eltnoy-surface-muted p-10 text-center text-slate-600">Checking secure session…</main>;
    if (loggedInUser) return <main className="min-h-screen bg-eltnoy-surface-muted p-10 text-center text-slate-600">Opening your dashboard…</main>;
    return <RoleLoginPage role={loginRole} surfaceHostnames={surfaceHostnames} onBack={() => navigate('/')} onLogin={handlePortalLogin} />;
  }

  if (pathname.startsWith('/dashboard/')) {
    if (authLoading) return <main className="min-h-screen bg-eltnoy-surface-muted p-10 text-center text-slate-600">Checking secure session…</main>;
    if (!loggedInUser || !dashboardRole || loggedInUser.accountRole !== dashboardRole) {
      return <main className="min-h-screen bg-eltnoy-surface-muted p-10 text-center text-slate-600">Redirecting to sign in…</main>;
    }
    return (
      <RoleDashboard
        user={{
          name: loggedInUser.name,
          id: loggedInUser.id,
          role: loggedInUser.accountRole,
          isSuperAdmin: loggedInUser.isSuperAdmin,
        }}
        onLogout={handleLogout}
        onHome={() => navigate('/')}
        onOpenAdmitCard={() => {
          navigate('/');
          handleOpenAdmitCard();
        }}
        onOpenResults={() => {
          navigate('/');
          handleOpenResults();
        }}
      />
    );
  }

  return (
    <div
      className={`min-h-screen flex flex-col transition-all ${getFontSizeClass()} ${
        highContrast ? 'bg-black text-amber-300' : 'bg-eltnoy-surface-muted text-slate-900'
      }`}
    >
      {/* Top Utility Bar (Dark Navy #0B2E59): Welcome | Helpdesk | Phone | Email | Language */}
      <TopUtilityBar
        fontSizeLevel={fontSizeLevel}
        onFontSizeChange={setFontSizeLevel}
        highContrast={highContrast}
        onToggleHighContrast={() => setHighContrast((prev) => !prev)}
        onOpenGrievance={handleOpenGrievance}
      />

      {/* Sticky Navbar: ELTNOY Logo, navigation links, search, and account action */}
      <StickyNavbar
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenLogin={() => navigate(loggedInUser ? `/dashboard/${loggedInUser.accountRole}` : '/login')}
        account={loggedInUser ? { name: loggedInUser.name, role: loggedInUser.accountRole } : null}
        authLoading={authLoading}
        onSignOut={() => void handleLogout()}
        onOpenAdmitCard={handleOpenAdmitCard}
        onOpenMockExam={handleOpenMockExam}
        onOpenCenterLocator={handleOpenCenterLocator}
        onOpenNoticeCategory={handleNoticeCategoryFilter}
        onSelectExamFilter={(examId) => setSelectedExamFilter(examId)}
        onOpenResultsPortal={handleOpenResults}
        onOpenAnswerKeyPortal={handleOpenAnswerKey}
        onOpenInstituteDashboard={() => navigate('/login/center')}
        instituteReturn={instituteReturn}
        examinations={publishedExams}
        activeNavTab={activeNavTab}
        setActiveNavTab={setActiveNavTab}
      />

      <div role="note" className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-950">
        {t('Preview environment: exam schedules, center details, and answer keys may contain sample content. Verify all information before accepting public applications.')}
      </div>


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

      {/* Main Page Layout */}
      <main className="flex-1">
        {/* Public homepage (ELTNOY Purple Design System). Live counts only; every tile calls an existing action. */}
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
          onCandidateEntry={() => navigate(loggedInUser ? `/dashboard/${loggedInUser.accountRole}` : '/login/candidate')}
          onInstituteEntry={() => navigate(loggedInUser?.accountRole === 'center' ? '/dashboard/center' : '/login/center')}
          onNavigate={navigate}
        />

        {/* Restored from Option 3 (origin/main) and retinted to ELTNOY Purple Design System */}
        <MetricsBanner />
        <ThreeColumnDataGrid
          examinations={publishedExams}
          notices={portalNotices}
          filterExamId={selectedExamFilter}
          isAuthenticated={Boolean(loggedInUser)}
          onOpenNotice={(notice) => setActiveNotice(notice)}
          onOpenExamApply={handleOpenExamApply}
          onQuickLinkAction={(actionId) => {
            if (actionId === 'admit-card') handleOpenAdmitCard();
            else if (actionId === 'results') handleOpenResults();
            else if (actionId === 'answer-key') handleOpenAnswerKey();
            else if (actionId === 'mock-test') handleOpenMockExam();
            else if (actionId === 'center-locator') handleOpenCenterLocator();
            else if (actionId === 'institute') navigate('/login/center');
            else if (actionId === 'candidate') navigate('/login/candidate');
            else handleOpenGrievance();
          }}
        />

        {/* FREQUENTLY ASKED QUESTIONS (FAQ) ACCORDION */}
        <FAQAccordion
          onOpenAdmitCard={handleOpenAdmitCard}
          onOpenMockExam={handleOpenMockExam}
          onOpenExamApply={() => {
            const openExam = publishedExams.find((exam) => exam.isButtonActive);
            if (openExam) handleOpenExamApply(openExam);
            else setSystemAlert('No exam applications are currently open.');
          }}
          onOpenCenterLocator={handleOpenCenterLocator}
          onOpenFeedback={handleOpenGrievance}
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
      />

      {/* Interactive Modals */}
      <AdmitCardModal
        isOpen={isAdmitCardOpen}
        onClose={() => setIsAdmitCardOpen(false)}
        publishedExams={publishedExams}
      />

      <CbtMockExamModal
        isOpen={isMockExamOpen}
        onClose={() => setIsMockExamOpen(false)}
      />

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

      <CenterLocatorModal
        isOpen={isCenterLocatorOpen}
        onClose={() => setIsCenterLocatorOpen(false)}
      />

      <NoticeDetailModal
        notice={activeNotice}
        onClose={() => setActiveNotice(null)}
      />

      <ExamApplyModal
        exam={activeApplyExam}
        onClose={() => setActiveApplyExam(null)}
        onApplicationComplete={(appNo) => {
          setSystemAlert(`Application registration successful! Generated Application No: ${appNo}`);
        }}
      />

      {/* Candidate Result & Rank Card Portal */}
      <CandidateResultModal
        isOpen={isResultOpen}
        onClose={() => setIsResultOpen(false)}
        publishedExams={publishedExams}
      />

      {/* Answer Key & Objection Tracker */}
      <AnswerKeyObjectionModal
        isOpen={isAnswerKeyOpen}
        onClose={() => setIsAnswerKeyOpen(false)}
      />

      {/* Persistent Feedback & Bug Report Slide-out Panel */}
      <FeedbackSlideOut
        isOpen={isFeedbackOpen}
        onOpen={handleOpenGrievance}
        onClose={() => setIsFeedbackOpen(false)}
        loggedInUser={loggedInUser}
      />
    </div>
  );
}
