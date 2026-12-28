import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  BarChart3,
  BookOpen,
  Bookmark,
  Bot,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Code2,
  FileCheck2,
  FileText,
  GitBranch,
  HelpCircle,
  Home,
  Info,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Mic,
  Moon,
  RefreshCw,
  Rocket,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  Trophy,
  User,
  X,
} from 'lucide-react';
import type { PortalRole } from '../../components/RolePortal';
import {
  AGE_BANDS,
  CONSENT_DECISIONS,
  CONSENT_TYPES,
  PROFILE_VISIBILITIES,
  fetchBalaTalentConsents,
  fetchBalaTalentProfile,
  fetchCodingChallenges,
  fetchCredentialTokens,
  fetchJobPostings,
  fetchLearnerAnalyticsSummary,
  fetchLearnerCodeSubmissions,
  fetchLearnerEnrollments,
  fetchLearnerNotifications,
  fetchLearnerSkillVerifications,
  fetchLearningPaths,
  fetchPublishedPlacementDrives,
  fetchSkillAssessments,
  formatBalaTalentError,
  recordBalaTalentConsent,
  updateBalaTalentProfile,
  type AgeBand,
  type BalaTalentCapabilities,
  type BalaTalentCodeSubmission,
  type BalaTalentCodingChallenge,
  type BalaTalentConsentRecord,
  type BalaTalentCredentialToken,
  type BalaTalentEnrollmentWithPath,
  type BalaTalentJobPostingWithMyApplication,
  type BalaTalentLearningPathWithEnrollment,
  type BalaTalentNotification,
  type BalaTalentPlacementDrive,
  type BalaTalentProfile,
  type BalaTalentSkillVerification,
  type ConsentDecision,
  type ConsentType,
  type LearnerAnalyticsSummary,
  type LearnerSkillAssessmentItem,
  type ProfileVisibility,
} from './api';
import { BalaTalentAuthGate } from './BalaTalentAuthGate';
import { BalaTalentDashboardHome, computeCodingStreak } from './BalaTalentDashboardHome';
import { BalaTalentFeedbackModal } from './BalaTalentFeedbackModal';
import { BalaTalentProfileOverview, type ProfileOverviewSection } from './BalaTalentProfileOverview';
import { BalaTalentRightSidebar } from './BalaTalentRightSidebar';
import { CareerMentorPanel } from './CareerMentorPanel';
import { CareerOnboardingModal } from './CareerOnboardingModal';
import { CodingPracticePanel } from './CodingPracticePanel';
import { JobBoardPanel } from './JobBoardPanel';
import { LearnerAnalyticsPanel } from './LearnerAnalyticsPanel';
import { LearningPathsPanel } from './LearningPathsPanel';
import { NotificationsBell } from './NotificationsBell';
import { PlacementDrivesPanel } from './PlacementDrivesPanel';
import { PortfolioPanel } from './PortfolioPanel';
import { ResumeInterviewPanel } from './ResumeInterviewPanel';
import { SkillAssessmentsPanel } from './SkillAssessmentsPanel';

export type WorkspaceTab =
  | 'dashboard'
  | 'learning'
  | 'coding'
  | 'assessments'
  | 'mentor'
  | 'jobs'
  | 'resume'
  | 'portfolio'
  | 'drives'
  | 'interviews'
  | 'certificates'
  | 'analytics'
  | 'profile'
  | 'help';

export interface BalaTalentWorkspaceProps {
  loggedInUser: { name: string; role: PortalRole; id: string } | null;
  authLoading: boolean;
  onHome: () => void;
}

const AGE_BAND_LABELS: Record<AgeBand, string> = {
  unknown: 'Unverified (Default Safe Mode)',
  minor_under_18: 'Under 18 (Youth-Safe Learning Mode)',
  adult_18_plus: '18+ Adult Learner',
};

const VISIBILITY_LABELS: Record<ProfileVisibility, string> = {
  private: 'Private (Only you)',
  institution_only: 'Institution Only (Verified school/college)',
  public: 'Public Portfolio',
};

const CONSENT_TYPE_LABELS: Record<ConsentType, string> = {
  guardian_learning: 'Guardian Learning Consent',
  guardian_internship: 'Guardian Internship Consent',
  adult_recruitment: 'Adult Recruitment & Employer Discovery',
  public_portfolio: 'Public Portfolio Visibility',
  ai_processing: 'AI Career Mentor Processing',
};

const CONSENT_DECISION_LABELS: Record<ConsentDecision, string> = {
  granted: 'Granted',
  revoked: 'Revoked',
  pending: 'Pending Verification',
};

function formatTimestamp(iso: string): string {
  const parsed = new Date(iso);
  if (!Number.isFinite(parsed.getTime())) return iso;
  return parsed.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BT';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  tabId: string;
  panelId: string;
  adultBadge?: boolean;
}> = [
  { id: 'dashboard', label: 'Feed', icon: LayoutDashboard, tabId: "bt-tab-dashboard", panelId: "bt-panel-dashboard" },
  { id: 'learning', label: 'Paths', icon: BookOpen, tabId: "bt-tab-learning", panelId: "bt-panel-learning" },
  { id: 'coding', label: 'Code', icon: Code2, tabId: "bt-tab-coding", panelId: "bt-panel-coding" },
  { id: 'assessments', label: 'Tests', icon: ClipboardCheck, tabId: "bt-tab-assessments", panelId: "bt-panel-assessments" },
  { id: 'mentor', label: 'AI Mentor', icon: Bot, tabId: "bt-tab-mentor", panelId: "bt-panel-mentor" },
  { id: 'jobs', label: 'Jobs', icon: Briefcase, tabId: "bt-tab-jobs", panelId: "bt-panel-jobs", adultBadge: true },
  { id: 'resume', label: 'Resume', icon: FileText, tabId: "bt-tab-resume", panelId: "bt-panel-resume" },
  { id: 'drives', label: 'Drives', icon: CalendarClock, tabId: "bt-tab-drives", panelId: "bt-panel-drives", adultBadge: true },
  { id: 'interviews', label: 'Interviews', icon: Mic, tabId: "bt-tab-interviews", panelId: "bt-panel-interviews" },
  { id: 'certificates', label: 'Certificates', icon: Award, tabId: "bt-tab-certificates", panelId: "bt-panel-certificates" },
  { id: 'analytics', label: 'Progress', icon: BarChart3, tabId: "bt-tab-analytics", panelId: "bt-panel-analytics" },
  { id: 'profile', label: 'Profile', icon: Settings, tabId: "bt-tab-profile", panelId: "bt-panel-profile" },
  { id: 'help', label: 'Help', icon: HelpCircle, tabId: "bt-tab-help", panelId: "bt-panel-help" },
];

export function BalaTalentWorkspace({
  loggedInUser,
  authLoading,
  onHome,
}: BalaTalentWorkspaceProps) {
  const isCandidate = loggedInUser?.role === 'candidate';
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [hamburgerOpen, setHamburgerOpen] = useState(false);
  const [companyOpen, setCompanyOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [profileSubView, setProfileSubView] = useState<'overview' | 'settings'>('overview');
  const [profileOverviewSection, setProfileOverviewSection] = useState<ProfileOverviewSection>('overview');
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [domainSearch, setDomainSearch] = useState('');
  const [filterSort, setFilterSort] = useState<'recommended' | 'newest' | 'oldest'>('recommended');
  const [filterTrack, setFilterTrack] = useState('all');
  const [filterWorkMode, setFilterWorkMode] = useState('all');
  const savedStorageKey = `balatalent:saved:${loggedInUser?.id ?? 'anon'}`;
  const [savedItemIds, setSavedItemIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(`balatalent:saved:${loggedInUser?.id ?? 'anon'}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(savedStorageKey);
      const parsed = raw ? JSON.parse(raw) : [];
      setSavedItemIds(Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []);
    } catch {
      setSavedItemIds([]);
    }
  }, [savedStorageKey]);

  const handleToggleSaveItem = useCallback((itemId: string) => {
    setSavedItemIds((prev) => {
      const next = prev.includes(itemId) ? prev.filter((id) => id !== itemId) : [itemId, ...prev];
      try {
        window.localStorage.setItem(savedStorageKey, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, [savedStorageKey]);
  const [mentorPrefillPrompt, setMentorPrefillPrompt] = useState<string | null>(null);
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('balatalent:theme');
      if (saved === 'light') return false;
      return true;
    } catch {
      return true;
    }
  });

  const [profile, setProfile] = useState<BalaTalentProfile | null>(null);
  const [capabilities, setCapabilities] = useState<BalaTalentCapabilities | null>(null);
  const [consents, setConsents] = useState<BalaTalentConsentRecord[]>([]);
  const [analytics, setAnalytics] = useState<LearnerAnalyticsSummary | null>(null);
  const [paths, setPaths] = useState<BalaTalentLearningPathWithEnrollment[]>([]);
  const [enrollments, setEnrollments] = useState<BalaTalentEnrollmentWithPath[]>([]);
  const [challenges, setChallenges] = useState<BalaTalentCodingChallenge[]>([]);
  const [submissions, setSubmissions] = useState<BalaTalentCodeSubmission[]>([]);
  const [assessments, setAssessments] = useState<LearnerSkillAssessmentItem[]>([]);
  const [verifications, setVerifications] = useState<BalaTalentSkillVerification[]>([]);
  const [credentialTokens, setCredentialTokens] = useState<BalaTalentCredentialToken[]>([]);
  const [jobs, setJobs] = useState<BalaTalentJobPostingWithMyApplication[]>([]);
  const [drives, setDrives] = useState<BalaTalentPlacementDrive[]>([]);
  const [notifications, setNotifications] = useState<BalaTalentNotification[]>([]);

  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [ageBand, setAgeBand] = useState<AgeBand>('unknown');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [profileVisibility, setProfileVisibility] = useState<ProfileVisibility>('private');
  const [recruitmentEnabled, setRecruitmentEnabled] = useState(false);
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileStatus, setProfileStatus] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);

  const [consentType, setConsentType] = useState<ConsentType>('ai_processing');
  const [decision, setDecision] = useState<ConsentDecision>('granted');
  const [guardianName, setGuardianName] = useState('');
  const [guardianContact, setGuardianContact] = useState('');
  const [policyVersion, setPolicyVersion] = useState('2026-12-v1');
  const [savingConsent, setSavingConsent] = useState(false);
  const [consentStatus, setConsentStatus] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [onboardingDismissed, setOnboardingDismissed] = useState(false);

  const googleErrorParam = typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search).get('google')
    : null;

  useEffect(() => {
    try {
      window.localStorage.setItem('balatalent:theme', darkMode ? 'dark' : 'light');
    } catch {
      // Ignore storage errors
    }
  }, [darkMode]);

  const syncFormFromProfile = useCallback((next: BalaTalentProfile) => {
    setAgeBand(next.ageBand);
    setDateOfBirth(next.dateOfBirth ?? '');
    setProfileVisibility(next.profileVisibility);
    setRecruitmentEnabled(next.recruitmentEnabled);
    setHeadline(next.headline);
    setBio(next.bio);
  }, []);

  const loadWorkspace = useCallback(async () => {
    if (!isCandidate) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [profileRes, consentsRes] = await Promise.all([
        fetchBalaTalentProfile(),
        fetchBalaTalentConsents(),
      ]);
      setProfile(profileRes.profile);
      setCapabilities(profileRes.capabilities);
      setConsents(consentsRes.consents);
      syncFormFromProfile(profileRes.profile);

      if (
        !onboardingDismissed &&
        (!profileRes.profile.headline.trim() || profileRes.profile.ageBand === 'unknown')
      ) {
        setOnboardingOpen(true);
      }

      const [
        analyticsRes,
        pathsRes,
        enrollRes,
        challengesRes,
        submissionsRes,
        assessmentsRes,
        verifsRes,
        tokensRes,
        notifsRes,
      ] = await Promise.allSettled([
        fetchLearnerAnalyticsSummary(),
        fetchLearningPaths(),
        fetchLearnerEnrollments(),
        fetchCodingChallenges(),
        fetchLearnerCodeSubmissions(),
        fetchSkillAssessments(),
        fetchLearnerSkillVerifications(),
        fetchCredentialTokens(),
        fetchLearnerNotifications(8),
      ]);

      if (analyticsRes.status === 'fulfilled') setAnalytics(analyticsRes.value.summary);
      if (pathsRes.status === 'fulfilled') setPaths(pathsRes.value.paths);
      if (enrollRes.status === 'fulfilled') setEnrollments(enrollRes.value.enrollments);
      if (challengesRes.status === 'fulfilled') setChallenges(challengesRes.value.challenges);
      if (submissionsRes.status === 'fulfilled') setSubmissions(submissionsRes.value.submissions);
      if (assessmentsRes.status === 'fulfilled') setAssessments(assessmentsRes.value.assessments);
      if (verifsRes.status === 'fulfilled') setVerifications(verifsRes.value.verifications);
      if (tokensRes.status === 'fulfilled') setCredentialTokens(tokensRes.value.tokens);
      if (notifsRes.status === 'fulfilled') setNotifications(notifsRes.value.notifications);

      if (profileRes.capabilities.recruitmentActive) {
        const [jobsRes, drivesRes] = await Promise.allSettled([
          fetchJobPostings(),
          fetchPublishedPlacementDrives(),
        ]);
        if (jobsRes.status === 'fulfilled') setJobs(jobsRes.value.postings);
        if (drivesRes.status === 'fulfilled') setDrives(drivesRes.value.drives);
      } else {
        setJobs([]);
        setDrives([]);
      }
    } catch (error) {
      setLoadError(formatBalaTalentError(error));
    } finally {
      setLoading(false);
    }
  }, [isCandidate, onboardingDismissed, syncFormFromProfile]);

  useEffect(() => {
    if (!authLoading && isCandidate) {
      void loadWorkspace();
    }
  }, [authLoading, isCandidate, loadWorkspace]);

  const navigateTab = useCallback((rawTab: string) => {
    const allowed: WorkspaceTab[] = [
      'dashboard',
      'learning',
      'coding',
      'assessments',
      'mentor',
      'jobs',
      'resume',
      'portfolio',
      'drives',
      'interviews',
      'certificates',
      'analytics',
      'profile',
      'help',
    ];
    if (allowed.includes(rawTab as WorkspaceTab)) {
      setActiveTab(rawTab as WorkspaceTab);
      setMobileMenuOpen(false);
      setProfileMenuOpen(false);
      setHamburgerOpen(false);
    }
  }, []);

  const handleAskMentor = useCallback((prompt: string) => {
    setMentorPrefillPrompt(prompt);
    setActiveTab('mentor');
    setMobileMenuOpen(false);
  }, []);

  const availableTracks = useMemo(() => {
    const set = new Set<string>();
    for (const p of paths) {
      set.add(p.track.replace(/_/g, ' '));
    }
    for (const a of assessments) {
      if (a.skillName) set.add(a.skillName);
    }
    for (const c of challenges) {
      for (const l of c.allowedLanguages) set.add(l);
    }
    return Array.from(set).slice(0, 8);
  }, [paths, assessments, challenges]);

  const trendingSkills = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of challenges) {
      for (const lang of c.allowedLanguages) {
        counts.set(lang, (counts.get(lang) ?? 0) + 1);
      }
    }
    for (const a of assessments) {
      if (a.skillName) counts.set(a.skillName, (counts.get(a.skillName) ?? 0) + 1);
    }
    for (const p of paths) {
      const label = p.track.replace(/_/g, ' ');
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name]) => name)
      .slice(0, 12);
  }, [challenges, assessments, paths]);

  const liveStats = useMemo(() => {
    const streak = computeCodingStreak(submissions);
    return {
      pathsLive: paths.length,
      problemsLive: challenges.length,
      currentStreak: streak.currentStreak,
      maxStreak: streak.longestStreak,
    };
  }, [paths.length, challenges.length, submissions]);

  const isSelectedAdult = ageBand === 'adult_18_plus';
  const requiresGuardianFields = consentType === 'guardian_learning' || consentType === 'guardian_internship';

  const handleAgeBandChange = (nextBand: AgeBand) => {
    setAgeBand(nextBand);
    if (nextBand !== 'adult_18_plus') {
      setProfileVisibility('private');
      setRecruitmentEnabled(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileStatus(null);
    try {
      const result = await updateBalaTalentProfile({
        ageBand,
        dateOfBirth: dateOfBirth.trim() ? dateOfBirth.trim() : null,
        profileVisibility: isSelectedAdult ? profileVisibility : 'private',
        recruitmentEnabled: isSelectedAdult ? recruitmentEnabled : false,
        headline: headline.trim(),
        bio: bio.trim(),
      });
      setProfile(result.profile);
      setCapabilities(result.capabilities);
      syncFormFromProfile(result.profile);
      setProfileStatus({
        kind: 'success',
        message: 'Your BalaTalent learner profile and safety settings were saved.',
      });
    } catch (error) {
      setProfileStatus({
        kind: 'error',
        message: formatBalaTalentError(error),
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleRecordConsent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConsent(true);
    setConsentStatus(null);
    try {
      const payload = {
        consentType,
        decision,
        policyVersion: policyVersion.trim() || '2026-12-v1',
        ...(guardianName.trim() ? { guardianName: guardianName.trim() } : {}),
        ...(guardianContact.trim() ? { guardianContact: guardianContact.trim() } : {}),
      };
      const { consent } = await recordBalaTalentConsent(payload);
      setConsents((prev) => [consent, ...prev]);
      setGuardianName('');
      setGuardianContact('');
      setConsentStatus({
        kind: 'success',
        message: `Recorded ${CONSENT_TYPE_LABELS[consent.consentType]} (${CONSENT_DECISION_LABELS[consent.decision]}) in your immutable consent ledger.`,
      });
      const refreshed = await fetchBalaTalentProfile();
      setProfile(refreshed.profile);
      setCapabilities(refreshed.capabilities);
    } catch (error) {
      setConsentStatus({
        kind: 'error',
        message: formatBalaTalentError(error),
      });
    } finally {
      setSavingConsent(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    } finally {
      window.location.replace('/balatalent/app');
    }
  };

  if (authLoading) {
    return (
      <main className="grid min-h-screen place-items-center bg-[#0E1217] p-8 text-[#C9D1D9]" role="status">
        <p className="text-sm font-semibold">Checking your BalaTalent.ai session…</p>
      </main>
    );
  }

  if (!isCandidate) {
    return (
      <BalaTalentAuthGate
        loggedInUser={loggedInUser}
        onHome={onHome}
        googleErrorParam={googleErrorParam}
      />
    );
  }

  const pillNavItems = NAV_ITEMS.slice(0, 7);
  const isFeedView = activeTab === 'dashboard';

  return (
    <div className={darkMode ? 'bt-mono-theme dark' : 'bt-mono-theme'}>
      <div className="min-h-screen bg-[#F6F8FA] text-[#1F2328] transition-colors dark:bg-[#0E1217] dark:text-[#F0F6FC]">
        {(hamburgerOpen || profileMenuOpen) && (
          <div
            className="fixed inset-0 z-30"
            onClick={() => {
              setHamburgerOpen(false);
              setProfileMenuOpen(false);
            }}
            aria-hidden="true"
          />
        )}

        {/* TOP HEADER BAR (Exact SkillMeet layout) */}
        <header className="sticky top-0 z-40 border-b border-[#D0D7DE] bg-white dark:border-[#2D333B] dark:bg-[#161B22]">
          <div className="flex h-14 items-center justify-between gap-3 px-3 sm:px-5">
            <div className="relative flex shrink-0 items-center gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  setHamburgerOpen((v) => !v);
                }}
                aria-label="Open main menu"
                aria-expanded={hamburgerOpen}
                className="grid h-8 w-8 place-items-center rounded-lg text-[#656D76] hover:bg-black/5 hover:text-[#1F2328] dark:text-[#C9D1D9] dark:hover:bg-white/10 dark:hover:text-white"
              >
                {hamburgerOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => navigateTab('dashboard')}
                className="flex items-center gap-1.5 text-left"
              >
                <span className="text-base font-black tracking-tight text-[#1F2328] dark:text-white">
                  balatalent
                  <span className="text-[#0284C7] dark:text-[#38BDF8]">.ai</span>
                </span>
              </button>

              {/* SkillMeet-style Top-Left Popover Menu */}
              {hamburgerOpen && (
                <div className="absolute left-0 top-11 z-50 w-64 rounded-2xl border border-[#D0D7DE] bg-white p-2 shadow-2xl dark:border-[#2D333B] dark:bg-[#161B22]">
                  <div className="border-b border-[#D0D7DE] px-3 py-2.5 dark:border-[#2D333B]">
                    <p className="truncate text-sm font-bold text-[#1F2328] dark:text-white">{loggedInUser.name}</p>
                    <p className="truncate text-[11px] text-[#656D76] dark:text-[#8B949E]">{loggedInUser.id}</p>
                  </div>
                  <div className="mt-1 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setProfileSubView('overview');
                        setProfileOverviewSection('overview');
                        navigateTab('profile');
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#1F2328] hover:bg-black/5 dark:text-[#F0F6FC] dark:hover:bg-white/5"
                    >
                      <User className="h-4 w-4 text-[#656D76] dark:text-[#8B949E]" /> My Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTab('portfolio')}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#1F2328] hover:bg-black/5 dark:text-[#F0F6FC] dark:hover:bg-white/5"
                    >
                      <Rocket className="h-4 w-4 text-[#656D76] dark:text-[#8B949E]" /> Portfolio Studio
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setProfileSubView('overview');
                        setProfileOverviewSection('saved');
                        navigateTab('profile');
                      }}
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[#1F2328] hover:bg-black/5 dark:text-[#F0F6FC] dark:hover:bg-white/5"
                    >
                      <span className="inline-flex items-center gap-2.5">
                        <Bookmark className="h-4 w-4 text-[#656D76] dark:text-[#8B949E]" /> Saved Items
                      </span>
                      {savedItemIds.length > 0 && (
                        <span className="rounded-full bg-[#38BDF8]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#0284C7] dark:text-[#38BDF8]">
                          {savedItemIds.length}
                        </span>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHamburgerOpen(false);
                        setFeedbackOpen(true);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#1F2328] hover:bg-black/5 dark:text-[#F0F6FC] dark:hover:bg-white/5"
                    >
                      <MessageSquare className="h-4 w-4 text-[#656D76] dark:text-[#8B949E]" /> Feedback
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-500/10 dark:text-red-400"
                    >
                      <LogOut className="h-4 w-4" /> Sign Out
                    </button>
                  </div>

                  <div className="my-1.5 border-t border-[#D0D7DE] dark:border-[#2D333B]" />

                  {/* Company Accordion */}
                  <button
                    type="button"
                    onClick={() => setCompanyOpen((v) => !v)}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-[#1F2328] hover:bg-black/5 dark:text-[#F0F6FC] dark:hover:bg-white/5"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Info className="h-4 w-4 text-[#656D76] dark:text-[#8B949E]" /> Company
                    </span>
                    <ChevronDown className={`h-3.5 w-3.5 text-[#8B949E] transition-transform ${companyOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {companyOpen && (
                    <div className="mt-0.5 space-y-0.5 rounded-lg bg-[#F6F8FA] p-1.5 dark:bg-[#1C2128]">
                      <button
                        type="button"
                        onClick={onHome}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-[11px] font-medium text-[#1F2328] hover:bg-black/5 dark:text-[#C9D1D9] dark:hover:bg-white/5"
                      >
                        <Home className="h-3.5 w-3.5" /> Know BalaTalent
                      </button>
                      <button
                        type="button"
                        onClick={() => navigateTab('help')}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-[11px] font-medium text-[#1F2328] hover:bg-black/5 dark:text-[#C9D1D9] dark:hover:bg-white/5"
                      >
                        <HelpCircle className="h-3.5 w-3.5" /> Help &amp; Support
                      </button>
                    </div>
                  )}

                  {/* Terms & Privacy Accordion */}
                  <button
                    type="button"
                    onClick={() => setTermsOpen((v) => !v)}
                    className="mt-0.5 flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-[#1F2328] hover:bg-black/5 dark:text-[#F0F6FC] dark:hover:bg-white/5"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <ShieldCheck className="h-4 w-4 text-[#656D76] dark:text-[#8B949E]" /> Terms &amp; Privacy
                    </span>
                    <ChevronDown className={`h-3.5 w-3.5 text-[#8B949E] transition-transform ${termsOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {termsOpen && (
                    <div className="mt-0.5 space-y-0.5 rounded-lg bg-[#F6F8FA] p-1.5 dark:bg-[#1C2128]">
                      <button
                        type="button"
                        onClick={() => {
                          setProfileSubView('settings');
                          navigateTab('profile');
                        }}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-[11px] font-medium text-[#1F2328] hover:bg-black/5 dark:text-[#C9D1D9] dark:hover:bg-white/5"
                      >
                        <FileCheck2 className="h-3.5 w-3.5" /> Safety &amp; Consent Ledger
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="relative hidden max-w-xl flex-1 md:block">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#656D76] dark:text-[#8B949E]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeTab !== 'dashboard') setActiveTab('dashboard');
                }}
                placeholder="Search paths, coding problems, jobs, assessments…"
                aria-label="Global workspace search"
                className="w-full rounded-full border border-[#D0D7DE] bg-[#F6F8FA] py-1.5 pl-10 pr-4 text-xs text-[#1F2328] placeholder:text-[#656D76] focus:border-[#38BDF8] focus:outline-none dark:border-[#2D333B] dark:bg-[#21262D] dark:text-[#F0F6FC] dark:placeholder:text-[#8B949E]"
              />
            </div>

            <div className="flex shrink-0 items-center gap-2.5">
              {/* Sky-blue Pill Moon/Sun Toggle Switch (SkillMeet style) */}
              <button
                type="button"
                role="switch"
                aria-checked={darkMode}
                onClick={() => setDarkMode((d) => !d)}
                aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition ${
                  darkMode ? 'bg-[#2EB4F0]' : 'bg-[#D0D7DE]'
                }`}
              >
                <span
                  className={`grid h-6 w-6 place-items-center rounded-full bg-white text-[#1F2328] shadow-xs transition-transform ${
                    darkMode ? 'translate-x-5' : 'translate-x-0'
                  }`}
                >
                  {darkMode ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
                </span>
              </button>

              <div className="bt-mono-panels">
                <NotificationsBell scope="learner" onNavigateTab={navigateTab} />
              </div>
            </div>
          </div>

          {/* SECONDARY FLOATING PILL NAV BAR (Exact SkillMeet center pill capsule) */}
          <div className="border-t border-[#D0D7DE]/70 bg-[#F6F8FA] px-3 py-2 dark:border-[#2D333B]/70 dark:bg-[#0E1217] sm:px-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex shrink-0 items-center gap-1.5">
                {isFeedView ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setMobileMenuOpen((v) => !v)}
                      aria-label="Toggle filters"
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#D0D7DE] bg-white px-2.5 text-xs font-semibold text-[#1F2328] lg:hidden dark:border-[#2D333B] dark:bg-[#161B22] dark:text-[#F0F6FC]"
                    >
                      Filters
                    </button>
                    <button
                      type="button"
                      onClick={() => setSidebarOpen((v) => !v)}
                      aria-label="Toggle filter sidebar"
                      title={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
                      className="hidden h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#D0D7DE] bg-white text-[#656D76] hover:text-[#1F2328] lg:grid dark:border-[#2D333B] dark:bg-[#161B22] dark:text-[#8B949E] dark:hover:text-white"
                    >
                      {sidebarOpen ? <ChevronLeft className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    </button>
                  </>
                ) : (
                  <span className="hidden h-8 w-8 shrink-0 lg:block" aria-hidden="true" />
                )}
              </div>

              <nav
                role="tablist"
                aria-label="BalaTalent workspace sections"
                className="mx-auto flex min-w-0 max-w-full items-center gap-1 overflow-x-auto rounded-full border border-[#D0D7DE] bg-white p-1 dark:border-[#2D333B] dark:bg-[#161B22]"
              >
                {pillNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id || (item.id === 'resume' && activeTab === 'portfolio');
                  return (
                    <button
                      key={item.id}
                      id={item.tabId}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-controls={item.panelId}
                      onClick={() => navigateTab(item.id)}
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'border border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#0284C7] dark:text-[#38BDF8]'
                          : 'border border-transparent text-[#656D76] hover:bg-black/5 hover:text-[#1F2328] dark:text-[#C9D1D9] dark:hover:bg-white/5 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
                {/* Remaining screen-reader tab stubs so every panel keeps its ARIA tab/panel pairing without crowding the pill bar */}
                {NAV_ITEMS.slice(7).map((item) => {
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      id={item.tabId}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-controls={item.panelId}
                      onClick={() => navigateTab(item.id)}
                      className="sr-only"
                    >
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => navigateTab('learning')}
                  aria-label="Learning Roadmaps"
                  title="Learning Roadmaps"
                  className={`hidden h-8 w-8 place-items-center rounded-lg border transition sm:grid ${
                    activeTab === 'learning'
                      ? 'border-[#2EB4F0] bg-[#2EB4F0]/10 text-[#0284C7] dark:text-[#38BDF8]'
                      : 'border-transparent text-[#656D76] hover:bg-black/5 hover:text-[#1F2328] dark:text-[#C9D1D9] dark:hover:bg-white/10'
                  }`}
                >
                  <GitBranch className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigateTab('certificates')}
                  aria-label="Badges and Certificates"
                  title="Badges &amp; Certificates"
                  className={`hidden h-8 w-8 place-items-center rounded-lg border transition sm:grid ${
                    activeTab === 'certificates'
                      ? 'border-[#2EB4F0] bg-[#2EB4F0]/10 text-amber-500'
                      : 'border-transparent text-[#656D76] hover:bg-black/5 hover:text-[#1F2328] dark:text-[#C9D1D9] dark:hover:bg-white/10'
                  }`}
                >
                  <Trophy className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigateTab('analytics')}
                  aria-label="My Progress"
                  title="My Progress"
                  className={`hidden h-8 w-8 place-items-center rounded-lg border transition sm:grid ${
                    activeTab === 'analytics'
                      ? 'border-[#2EB4F0] bg-[#2EB4F0]/10 text-[#0284C7] dark:text-[#38BDF8]'
                      : 'border-transparent text-[#656D76] hover:bg-black/5 hover:text-[#1F2328] dark:text-[#C9D1D9] dark:hover:bg-white/10'
                  }`}
                >
                  <BarChart3 className="h-4 w-4" />
                </button>

                <div className="relative">
                  <button
                    type="button"
                    onClick={() => {
                      setHamburgerOpen(false);
                      setProfileMenuOpen((v) => !v);
                    }}
                    aria-label="Account menu"
                    className="flex items-center gap-1.5 rounded-full border border-[#D0D7DE] bg-white p-0.5 pr-2 transition hover:border-[#38BDF8] dark:border-[#2D333B] dark:bg-[#161B22]"
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-full bg-[#2EB4F0] text-[11px] font-black text-[#07111A]">
                      {getInitials(loggedInUser.name)}
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 text-[#8B949E]" />
                  </button>
                  {profileMenuOpen && (
                    <div className="absolute right-0 top-10 z-50 w-56 rounded-xl border border-[#D0D7DE] bg-white p-1.5 shadow-xl dark:border-[#2D333B] dark:bg-[#161B22]">
                      <div className="border-b border-[#D0D7DE] px-3 py-2 dark:border-[#2D333B]">
                        <p className="truncate text-xs font-bold text-[#1F2328] dark:text-white">{loggedInUser.name}</p>
                        <p className="truncate text-[10px] text-[#656D76] dark:text-[#8B949E]">{loggedInUser.id}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => navigateTab('profile')}
                        className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[#1F2328] hover:bg-black/5 dark:text-[#F0F6FC] dark:hover:bg-white/5"
                      >
                        <Settings className="h-3.5 w-3.5" /> My Profile
                      </button>
                      <button
                        type="button"
                        onClick={() => navigateTab('help')}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[#1F2328] hover:bg-black/5 dark:text-[#F0F6FC] dark:hover:bg-white/5"
                      >
                        <HelpCircle className="h-3.5 w-3.5" /> Help &amp; Support
                      </button>
                      <button
                        type="button"
                        onClick={onHome}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-[#1F2328] hover:bg-black/5 dark:text-[#F0F6FC] dark:hover:bg-white/5"
                      >
                        <Home className="h-3.5 w-3.5" /> Portal Home
                      </button>
                      <div className="my-1 border-t border-[#D0D7DE] dark:border-[#2D333B]" />
                      <button
                        type="button"
                        onClick={() => void handleSignOut()}
                        className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-500/10 dark:text-red-400"
                      >
                        <LogOut className="h-3.5 w-3.5" /> Sign Out
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* WORKSPACE SHELL (3-column on Feed, full centered width on all other tabs) */}
        <div className="flex min-h-[calc(100vh-6.75rem)]">
          {isFeedView && mobileMenuOpen && (
            <div
              className="fixed inset-0 z-40 bg-black/50 lg:hidden"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
          )}

          {/* LEFT FILTER RAIL (Feed tab only, matching SkillMeet) */}
          {isFeedView && (sidebarOpen || mobileMenuOpen) && (
            <aside
              aria-label="BalaTalent filter sidebar"
              className={`fixed bottom-0 left-0 top-14 z-50 w-64 shrink-0 overflow-y-auto border-r border-[#D0D7DE] bg-white p-4 transition-transform lg:sticky lg:top-[6.75rem] lg:z-20 lg:h-[calc(100vh-6.75rem)] dark:border-[#2D333B] dark:bg-[#11151B] ${
                mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
              }`}
            >
              <div className="space-y-5">
                {/* SEARCH */}
                <div>
                  <label htmlFor="bt-left-search" className="block text-[10px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">
                    Search
                  </label>
                  <input
                    id="bt-left-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => {
                      setSearchQuery(e.target.value);
                      if (activeTab !== 'dashboard') setActiveTab('dashboard');
                    }}
                    placeholder="Title, skill, track…"
                    className="mt-2 w-full rounded-lg border border-[#D0D7DE] bg-[#F6F8FA] px-3 py-2 text-xs text-[#1F2328] placeholder:text-[#656D76] focus:border-[#38BDF8] focus:outline-none dark:border-[#2D333B] dark:bg-[#161B22] dark:text-[#F0F6FC] dark:placeholder:text-[#8B949E]"
                  />
                </div>

                {/* SORT BY */}
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">
                    Sort By
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {(
                      [
                        ['newest', 'Newest'],
                        ['oldest', 'Oldest'],
                        ['recommended', 'Recommended'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          setFilterSort(id);
                          if (activeTab !== 'dashboard') setActiveTab('dashboard');
                        }}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                          filterSort === id
                            ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#0284C7] dark:text-[#38BDF8]'
                            : 'border-[#D0D7DE] bg-transparent text-[#656D76] hover:text-[#1F2328] dark:border-[#2D333B] dark:text-[#C9D1D9] dark:hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* DOMAIN / TRACK */}
                <div>
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">
                      Domain &amp; Skills
                    </p>
                    {(filterTrack !== 'all' || domainSearch.trim()) && (
                      <button
                        type="button"
                        onClick={() => {
                          setFilterTrack('all');
                          setDomainSearch('');
                        }}
                        className="text-[10px] font-semibold text-[#0284C7] dark:text-[#38BDF8]"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <input
                    type="search"
                    value={domainSearch}
                    onChange={(e) => setDomainSearch(e.target.value)}
                    placeholder="Search domains…"
                    aria-label="Search domains"
                    className="mt-2 w-full rounded-lg border border-[#D0D7DE] bg-[#F6F8FA] px-2.5 py-1.5 text-[11px] text-[#1F2328] placeholder:text-[#656D76] focus:border-[#38BDF8] focus:outline-none dark:border-[#2D333B] dark:bg-[#161B22] dark:text-[#F0F6FC] dark:placeholder:text-[#8B949E]"
                  />
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setFilterTrack('all');
                        if (activeTab !== 'dashboard') setActiveTab('dashboard');
                      }}
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                        filterTrack === 'all'
                          ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#0284C7] dark:text-[#38BDF8]'
                          : 'border-[#D0D7DE] text-[#656D76] hover:text-[#1F2328] dark:border-[#2D333B] dark:text-[#C9D1D9] dark:hover:text-white'
                      }`}
                    >
                      All
                    </button>
                    {availableTracks
                      .filter((track) => !domainSearch.trim() || track.toLowerCase().includes(domainSearch.trim().toLowerCase()))
                      .map((track) => (
                        <button
                          key={track}
                          type="button"
                          onClick={() => {
                            setFilterTrack(track);
                            if (activeTab !== 'dashboard') setActiveTab('dashboard');
                          }}
                          className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
                            filterTrack === track
                              ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#0284C7] dark:text-[#38BDF8]'
                              : 'border-[#D0D7DE] text-[#656D76] hover:text-[#1F2328] dark:border-[#2D333B] dark:text-[#C9D1D9] dark:hover:text-white'
                          }`}
                        >
                          {track}
                        </button>
                      ))}
                    {domainSearch.trim() &&
                      availableTracks.filter((t) => t.toLowerCase().includes(domainSearch.trim().toLowerCase())).length === 0 && (
                        <span className="text-[11px] text-[#656D76] dark:text-[#8B949E]">No matching domains</span>
                      )}
                  </div>
                </div>

                {/* WORK MODE */}
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">
                    Work Mode
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {['all', 'remote', 'hybrid', 'onsite'].map((mode) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setFilterWorkMode(mode);
                          if (activeTab !== 'dashboard') setActiveTab('dashboard');
                        }}
                        className={`rounded-full border px-2.5 py-1 text-[11px] font-medium capitalize transition ${
                          filterWorkMode === mode
                            ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#0284C7] dark:text-[#38BDF8]'
                            : 'border-[#D0D7DE] text-[#656D76] hover:text-[#1F2328] dark:border-[#2D333B] dark:text-[#C9D1D9] dark:hover:text-white'
                        }`}
                      >
                        {mode === 'all' ? 'All' : mode === 'onsite' ? 'On-site' : mode}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Quick workspace links */}
                <div className="border-t border-[#D0D7DE] pt-4 dark:border-[#2D333B]">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">
                    Workspace
                  </p>
                  <div className="mt-2 space-y-1">
                    {NAV_ITEMS.slice(7).map((item) => {
                      const Icon = item.icon;
                      const active = activeTab === item.id;
                      const locked = item.adultBadge && !capabilities?.recruitmentActive;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => navigateTab(item.id)}
                          className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                            active
                              ? 'bg-[#38BDF8]/15 text-[#0284C7] dark:text-[#38BDF8]'
                              : 'text-[#656D76] hover:bg-black/5 hover:text-[#1F2328] dark:text-[#C9D1D9] dark:hover:bg-white/5 dark:hover:text-white'
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" />
                          <span className="flex-1 text-left">{item.label}</span>
                          {locked && <Lock className="h-3 w-3 text-[#8B949E]" aria-label="18+ opt-in required" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </aside>
          )}

          {/* CENTER MAIN CONTENT */}
          <main className={isFeedView ? 'min-w-0 flex-1 p-4 sm:p-5' : 'mx-auto w-full max-w-7xl min-w-0 flex-1 p-4 sm:p-6'}>
            {loadError && (
              <div
                role="alert"
                className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-400/50 bg-red-500/10 px-4 py-3 text-sm text-red-900 dark:text-red-200"
              >
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-500" />
                  <span>{loadError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void loadWorkspace()}
                  className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700"
                >
                  Retry
                </button>
              </div>
            )}

            {activeTab !== 'dashboard' && (
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => navigateTab('dashboard')}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0284C7] hover:underline dark:text-[#38BDF8]"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Back to Feed
                </button>
                <button
                  type="button"
                  onClick={() => void loadWorkspace()}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D7DE] bg-white px-3 py-1.5 text-xs font-semibold text-[#1F2328] hover:border-[#38BDF8] disabled:opacity-50 dark:border-[#2D333B] dark:bg-[#161B22] dark:text-[#F0F6FC]"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
                </button>
              </div>
            )}

            {activeTab === 'dashboard' && (
              <div id="bt-panel-dashboard" role="tabpanel" aria-labelledby="bt-tab-dashboard">
                <BalaTalentDashboardHome
                  userName={loggedInUser.name}
                  profile={profile}
                  capabilities={capabilities}
                  analytics={analytics}
                  paths={paths}
                  enrollments={enrollments}
                  challenges={challenges}
                  submissions={submissions}
                  assessments={assessments}
                  verifications={verifications}
                  credentialTokens={credentialTokens}
                  jobs={jobs}
                  drives={drives}
                  loading={loading}
                  filterQuery={searchQuery}
                  filterSort={filterSort}
                  filterTrack={filterTrack}
                  filterWorkMode={filterWorkMode}
                  savedItemIds={savedItemIds}
                  onToggleSaveItem={handleToggleSaveItem}
                  onOpenFeedback={() => setFeedbackOpen(true)}
                  onAskMentor={handleAskMentor}
                  onNavigateTab={navigateTab}
                />
              </div>
            )}

            {activeTab === 'learning' && (
              <div id="bt-panel-learning" role="tabpanel" aria-labelledby="bt-tab-learning" className="bt-mono-panels">
                <LearningPathsPanel />
              </div>
            )}
            {activeTab === 'coding' && (
              <div id="bt-panel-coding" role="tabpanel" aria-labelledby="bt-tab-coding" className="bt-mono-panels">
                <CodingPracticePanel />
              </div>
            )}
            {activeTab === 'assessments' && (
              <div id="bt-panel-assessments" role="tabpanel" aria-labelledby="bt-tab-assessments" className="bt-mono-panels">
                <SkillAssessmentsPanel />
              </div>
            )}
            {activeTab === 'mentor' && (
              <div id="bt-panel-mentor" role="tabpanel" aria-labelledby="bt-tab-mentor" className="bt-mono-panels">
                <CareerMentorPanel
                  ageBand={profile?.ageBand ?? 'unknown'}
                  initialPrompt={mentorPrefillPrompt}
                  onInitialPromptConsumed={() => setMentorPrefillPrompt(null)}
                />
              </div>
            )}
            {activeTab === 'jobs' && (
              <div id="bt-panel-jobs" role="tabpanel" aria-labelledby="bt-tab-jobs" className="bt-mono-panels">
                <JobBoardPanel
                  capabilities={capabilities}
                  onOpenProfileSettings={() => navigateTab('profile')}
                />
              </div>
            )}
            {activeTab === 'drives' && (
              <div id="bt-panel-drives" role="tabpanel" aria-labelledby="bt-tab-drives" className="bt-mono-panels">
                {!capabilities?.recruitmentActive ? (
                  <section className="rounded-2xl border border-[#D0D7DE] bg-white p-6 dark:border-[#2D333B] dark:bg-[#161B22]">
                    <div className="flex items-start gap-3">
                      <Lock className="mt-0.5 h-5 w-5 text-[#8B949E]" />
                      <div>
                        <h2 className="text-base font-black text-[#1F2328] dark:text-white">Recruitment Drives (18+ Only)</h2>
                        <p className="mt-1 text-xs leading-5 text-[#656D76] dark:text-[#8B949E]">
                          Placement drives and interview slot booking require a verified 18+ Adult Learner profile with recruitment opt-in enabled.
                        </p>
                        <button
                          type="button"
                          onClick={() => navigateTab('profile')}
                          className="mt-3 rounded-lg bg-[#2EB4F0] px-4 py-2 text-xs font-bold text-[#07111A] hover:bg-[#49C2F7]"
                        >
                          Configure Age &amp; Consent
                        </button>
                      </div>
                    </div>
                  </section>
                ) : (
                  <PlacementDrivesPanel />
                )}
              </div>
            )}
            {activeTab === 'resume' && (
              <div id="bt-panel-resume" role="tabpanel" aria-labelledby="bt-tab-resume" className="bt-mono-panels">
                <ResumeInterviewPanel />
              </div>
            )}
            {activeTab === 'portfolio' && (
              <div id="bt-panel-resume" role="tabpanel" aria-labelledby="bt-tab-resume" className="bt-mono-panels">
                <PortfolioPanel
                  profile={profile}
                  capabilities={capabilities}
                  onOpenProfileSettings={() => navigateTab('profile')}
                />
              </div>
            )}
            {activeTab === 'interviews' && (
              <div id="bt-panel-interviews" role="tabpanel" aria-labelledby="bt-tab-interviews" className="bt-mono-panels">
                <ResumeInterviewPanel />
              </div>
            )}
            {activeTab === 'certificates' && (
              <div id="bt-panel-certificates" role="tabpanel" aria-labelledby="bt-tab-certificates" className="bt-mono-panels">
                <PortfolioPanel
                  profile={profile}
                  capabilities={capabilities}
                  onOpenProfileSettings={() => navigateTab('profile')}
                />
              </div>
            )}
            {activeTab === 'analytics' && (
              <div id="bt-panel-analytics" role="tabpanel" aria-labelledby="bt-tab-analytics" className="bt-mono-panels">
                <LearnerAnalyticsPanel onOpenProfileSettings={() => navigateTab('profile')} />
              </div>
            )}

            {activeTab === 'help' && (
              <section
                id="bt-panel-help"
                role="tabpanel"
                aria-labelledby="bt-tab-help"
                className="space-y-4 rounded-2xl border border-[#D0D7DE] bg-white p-6 dark:border-[#2D333B] dark:bg-[#161B22]"
              >
                <div className="flex items-center gap-2.5 border-b border-[#D0D7DE] pb-4 dark:border-[#2D333B]">
                  <HelpCircle className="h-5 w-5 text-[#38BDF8]" />
                  <div>
                    <h2 className="text-base font-black text-[#1F2328] dark:text-white">Help &amp; Support</h2>
                    <p className="text-xs text-[#656D76] dark:text-[#8B949E]">BalaTalent.ai — A Product by Eltnoy Technology</p>
                  </div>
                </div>
                <div className="grid gap-4 text-xs sm:grid-cols-2">
                  <div className="rounded-xl border border-[#D0D7DE] bg-[#F6F8FA] p-4 dark:border-[#2D333B] dark:bg-[#1C2128]">
                    <h3 className="font-bold text-[#1F2328] dark:text-white">Youth-Safety &amp; Privacy</h3>
                    <p className="mt-1.5 leading-5 text-[#656D76] dark:text-[#8B949E]">
                      Learners under 18 or with unverified age stay in Private Learning Mode automatically. Learning paths, coding practice, assessments, and the AI study coach remain unlocked.
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#D0D7DE] bg-[#F6F8FA] p-4 dark:border-[#2D333B] dark:bg-[#1C2128]">
                    <h3 className="font-bold text-[#1F2328] dark:text-white">Need Technical Help?</h3>
                    <p className="mt-1.5 leading-5 text-[#656D76] dark:text-[#8B949E]">
                      Use the AI Career Mentor for instant study guidance, or reach Eltnoy Technology support at <strong>support@eltnoy.com</strong> for account or credential questions.
                    </p>
                  </div>
                </div>
              </section>
            )}

            {activeTab === 'profile' && (
              <div id="bt-panel-profile" role="tabpanel" aria-labelledby="bt-tab-profile" className="space-y-5">
                {/* Sub-view switcher: SkillMeet Profile Overview vs Safety & Consent Settings */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="inline-flex rounded-xl border border-[#D0D7DE] bg-white p-1 dark:border-[#2D333B] dark:bg-[#161B22]">
                    <button
                      type="button"
                      onClick={() => setProfileSubView('overview')}
                      className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                        profileSubView === 'overview'
                          ? 'bg-[#2EB4F0] text-[#07111A]'
                          : 'text-[#656D76] hover:text-[#1F2328] dark:text-[#8B949E] dark:hover:text-white'
                      }`}
                    >
                      Profile Overview
                    </button>
                    <button
                      type="button"
                      onClick={() => setProfileSubView('settings')}
                      className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                        profileSubView === 'settings'
                          ? 'bg-[#2EB4F0] text-[#07111A]'
                          : 'text-[#656D76] hover:text-[#1F2328] dark:text-[#8B949E] dark:hover:text-white'
                      }`}
                    >
                      Safety, Privacy &amp; Consent Settings
                    </button>
                  </div>
                </div>

                {profileSubView === 'overview' && (
                  <BalaTalentProfileOverview
                    userName={loggedInUser.name}
                    userId={loggedInUser.id}
                    profile={profile}
                    capabilities={capabilities}
                    analytics={analytics}
                    paths={paths}
                    enrollments={enrollments}
                    challenges={challenges}
                    submissions={submissions}
                    assessments={assessments}
                    verifications={verifications}
                    credentialTokens={credentialTokens}
                    jobs={jobs}
                    savedItemIds={savedItemIds}
                    initialSection={profileOverviewSection}
                    onToggleSaveItem={handleToggleSaveItem}
                    onEditSettings={() => setProfileSubView('settings')}
                    onNavigateTab={navigateTab}
                  />
                )}

                {profileSubView === 'settings' && (
                <div className="grid gap-6 lg:grid-cols-12">
                <section
                  aria-labelledby="profile-form-heading"
                  className="rounded-2xl border border-[#D0D7DE] bg-white p-6 lg:col-span-7 dark:border-[#2D333B] dark:bg-[#161B22]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#D0D7DE] pb-4 dark:border-[#2D333B]">
                    <div>
                      <h2 id="profile-form-heading" className="text-base font-black text-[#1F2328] dark:text-white">
                        Learner Profile &amp; Youth-Safety Settings
                      </h2>
                      <p className="text-xs text-[#656D76] dark:text-[#8B949E]">
                        Enforced server-side and at the database constraint layer.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setOnboardingOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#38BDF8]/40 bg-[#38BDF8]/10 px-2.5 py-1 text-[11px] font-bold text-[#0284C7] hover:bg-[#38BDF8]/20 dark:text-[#38BDF8]"
                      >
                        <Sparkles className="h-3 w-3" /> Run Onboarding Quiz
                      </button>
                      {profile && (
                        <span className="rounded-md bg-[#F6F8FA] px-2.5 py-1 text-[11px] font-semibold text-[#656D76] dark:bg-[#1C2128] dark:text-[#C9D1D9]">
                          Guardian consent: {profile.guardianConsentStatus.replace('_', ' ')}
                        </span>
                      )}
                    </div>
                  </div>

                  {profileStatus && (
                    <div
                      role={profileStatus.kind === 'error' ? 'alert' : 'status'}
                      aria-live="assertive"
                      className={`mt-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                        profileStatus.kind === 'success'
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
                          : 'border-red-500/40 bg-red-500/10 text-red-900 dark:text-red-200'
                      }`}
                    >
                      {profileStatus.kind === 'success' ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                      ) : (
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                      )}
                      <span>{profileStatus.message}</span>
                    </div>
                  )}

                  <form onSubmit={(e) => void handleSaveProfile(e)} className="mt-5 space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="bt-age-band" className="block text-xs font-bold text-[#1F2328] dark:text-[#C9D1D9]">
                          Age Band
                        </label>
                        <select
                          id="bt-age-band"
                          value={ageBand}
                          onChange={(e) => handleAgeBandChange(e.target.value as AgeBand)}
                          className="mt-1.5 w-full rounded-lg border border-[#D0D7DE] bg-[#F6F8FA] px-3 py-2 text-sm text-[#1F2328] focus:border-[#38BDF8] focus:outline-none dark:border-[#2D333B] dark:bg-[#0E1217] dark:text-white"
                        >
                          {AGE_BANDS.map((band) => (
                            <option key={band} value={band}>
                              {AGE_BAND_LABELS[band]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="bt-dob" className="block text-xs font-bold text-[#1F2328] dark:text-[#C9D1D9]">
                          Date of Birth
                        </label>
                        <input
                          id="bt-dob"
                          type="date"
                          value={dateOfBirth}
                          onChange={(e) => setDateOfBirth(e.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-[#D0D7DE] bg-[#F6F8FA] px-3 py-2 text-sm text-[#1F2328] focus:border-[#38BDF8] focus:outline-none dark:border-[#2D333B] dark:bg-[#0E1217] dark:text-white"
                        />
                        <p className="mt-1 text-[11px] text-[#656D76] dark:text-[#8B949E]">
                          Verified server-side against your Age Band.
                        </p>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between">
                        <label htmlFor="bt-headline" className="block text-xs font-bold text-[#1F2328] dark:text-[#C9D1D9]">
                          Learner Headline
                        </label>
                        <span className="text-[11px] text-[#8B949E]">{headline.length}/200</span>
                      </div>
                      <input
                        id="bt-headline"
                        type="text"
                        maxLength={200}
                        value={headline}
                        onChange={(e) => setHeadline(e.target.value)}
                        placeholder="e.g., B.Tech Computer Science Student • Python & Data Structures"
                        className="mt-1.5 w-full rounded-lg border border-[#D0D7DE] bg-[#F6F8FA] px-3 py-2 text-sm text-[#1F2328] focus:border-[#38BDF8] focus:outline-none dark:border-[#2D333B] dark:bg-[#0E1217] dark:text-white"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between">
                        <label htmlFor="bt-bio" className="block text-xs font-bold text-[#1F2328] dark:text-[#C9D1D9]">
                          Learning Goals &amp; Bio
                        </label>
                        <span className="text-[11px] text-[#8B949E]">{bio.length}/2000</span>
                      </div>
                      <textarea
                        id="bt-bio"
                        rows={4}
                        maxLength={2000}
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        placeholder="Share the skills, exams, or coding tracks you are focusing on…"
                        className="mt-1.5 w-full rounded-lg border border-[#D0D7DE] bg-[#F6F8FA] px-3 py-2 text-sm text-[#1F2328] focus:border-[#38BDF8] focus:outline-none dark:border-[#2D333B] dark:bg-[#0E1217] dark:text-white"
                      />
                    </div>

                    <div className="space-y-3 rounded-xl border border-[#D0D7DE] bg-[#F6F8FA] p-4 dark:border-[#2D333B] dark:bg-[#1C2128]">
                      <div className="flex items-center gap-2 text-xs font-bold text-[#1F2328] dark:text-white">
                        <ShieldCheck className="h-4 w-4 text-emerald-500" />
                        <span>Privacy &amp; Recruitment Controls</span>
                      </div>

                      {!isSelectedAdult && (
                        <p
                          id="bt-youth-lock-note"
                          className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs leading-5 text-amber-900 dark:text-amber-200"
                        >
                          <strong>Youth-Safety Lock Active:</strong> Because your age band is{' '}
                          <strong>{AGE_BAND_LABELS[ageBand]}</strong>, your profile visibility is locked to{' '}
                          <strong>Private</strong> and recruitment discovery is disabled. Learning, coding practice,
                          and exam preparation remain fully available.
                        </p>
                      )}

                      <div>
                        <label htmlFor="bt-visibility" className="block text-xs font-bold text-[#1F2328] dark:text-[#C9D1D9]">
                          Profile Visibility
                        </label>
                        <select
                          id="bt-visibility"
                          value={isSelectedAdult ? profileVisibility : 'private'}
                          disabled={!isSelectedAdult}
                          aria-describedby={!isSelectedAdult ? 'bt-youth-lock-note' : undefined}
                          onChange={(e) => setProfileVisibility(e.target.value as ProfileVisibility)}
                          className="mt-1.5 w-full rounded-lg border border-[#D0D7DE] bg-white px-3 py-2 text-sm text-[#1F2328] disabled:cursor-not-allowed disabled:opacity-60 dark:border-[#2D333B] dark:bg-[#0E1217] dark:text-white"
                        >
                          {PROFILE_VISIBILITIES.map((vis) => (
                            <option key={vis} value={vis}>
                              {VISIBILITY_LABELS[vis]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <label className="flex items-start gap-2.5 text-xs text-[#656D76] dark:text-[#C9D1D9]">
                        <input
                          type="checkbox"
                          checked={isSelectedAdult ? recruitmentEnabled : false}
                          disabled={!isSelectedAdult}
                          aria-describedby={!isSelectedAdult ? 'bt-youth-lock-note' : undefined}
                          onChange={(e) => setRecruitmentEnabled(e.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded border-[#D0D7DE] text-[#2EB4F0] focus:ring-[#38BDF8] disabled:cursor-not-allowed"
                        />
                        <span>
                          <strong className="block text-[#1F2328] dark:text-white">
                            Opt in to Recruitment &amp; Employer Discovery (18+ only)
                          </strong>
                          Allow verified placement cells and employers to match your profile once adult eligibility is confirmed.
                        </span>
                      </label>
                    </div>

                    <div className="flex items-center justify-end gap-3 pt-2">
                      <button
                        type="submit"
                        disabled={savingProfile || loading}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#2EB4F0] px-5 py-2.5 text-sm font-bold text-[#07111A] hover:bg-[#49C2F7] disabled:opacity-50"
                      >
                        {savingProfile ? 'Saving…' : 'Save Learner Profile'}
                      </button>
                    </div>
                  </form>
                </section>

                <section
                  aria-labelledby="consent-ledger-heading"
                  className="flex flex-col rounded-2xl border border-[#D0D7DE] bg-white p-6 lg:col-span-5 dark:border-[#2D333B] dark:bg-[#161B22]"
                >
                  <div className="border-b border-[#D0D7DE] pb-4 dark:border-[#2D333B]">
                    <div className="flex items-center gap-2">
                      <FileCheck2 className="h-4 w-4 text-[#38BDF8]" />
                      <h2 id="consent-ledger-heading" className="text-base font-black text-[#1F2328] dark:text-white">
                        Consent Ledger (Append-Only)
                      </h2>
                    </div>
                    <p className="mt-1 text-xs text-[#656D76] dark:text-[#8B949E]">
                      Every consent grant or revocation is permanently appended for auditability.
                    </p>
                  </div>

                  {consentStatus && (
                    <div
                      role={consentStatus.kind === 'error' ? 'alert' : 'status'}
                      aria-live="assertive"
                      className={`mt-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                        consentStatus.kind === 'success'
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200'
                          : 'border-red-500/40 bg-red-500/10 text-red-900 dark:text-red-200'
                      }`}
                    >
                      {consentStatus.kind === 'success' ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                      ) : (
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                      )}
                      <span>{consentStatus.message}</span>
                    </div>
                  )}

                  <form onSubmit={(e) => void handleRecordConsent(e)} className="mt-4 space-y-3 border-b border-[#D0D7DE] pb-5 dark:border-[#2D333B]">
                    <div>
                      <label htmlFor="bt-consent-type" className="block text-xs font-bold text-[#1F2328] dark:text-[#C9D1D9]">
                        Consent Type
                      </label>
                      <select
                        id="bt-consent-type"
                        value={consentType}
                        onChange={(e) => setConsentType(e.target.value as ConsentType)}
                        className="mt-1 w-full rounded-lg border border-[#D0D7DE] bg-[#F6F8FA] px-3 py-2 text-xs font-medium text-[#1F2328] dark:border-[#2D333B] dark:bg-[#0E1217] dark:text-white"
                      >
                        {CONSENT_TYPES.map((ct) => (
                          <option key={ct} value={ct}>
                            {CONSENT_TYPE_LABELS[ct]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="bt-consent-decision" className="block text-xs font-bold text-[#1F2328] dark:text-[#C9D1D9]">
                          Decision
                        </label>
                        <select
                          id="bt-consent-decision"
                          value={decision}
                          onChange={(e) => setDecision(e.target.value as ConsentDecision)}
                          className="mt-1 w-full rounded-lg border border-[#D0D7DE] bg-[#F6F8FA] px-3 py-2 text-xs font-medium text-[#1F2328] dark:border-[#2D333B] dark:bg-[#0E1217] dark:text-white"
                        >
                          {CONSENT_DECISIONS.map((d) => (
                            <option key={d} value={d}>
                              {CONSENT_DECISION_LABELS[d]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="bt-policy-version" className="block text-xs font-bold text-[#1F2328] dark:text-[#C9D1D9]">
                          Policy Version
                        </label>
                        <input
                          id="bt-policy-version"
                          type="text"
                          maxLength={64}
                          value={policyVersion}
                          onChange={(e) => setPolicyVersion(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-[#D0D7DE] bg-[#F6F8FA] px-3 py-2 text-xs text-[#1F2328] dark:border-[#2D333B] dark:bg-[#0E1217] dark:text-white"
                        />
                      </div>
                    </div>

                    {requiresGuardianFields && (
                      <div className="grid gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 sm:grid-cols-2">
                        <div>
                          <label htmlFor="bt-guardian-name" className="block text-[11px] font-bold text-amber-900 dark:text-amber-200">
                            Guardian Full Name
                          </label>
                          <input
                            id="bt-guardian-name"
                            type="text"
                            required
                            minLength={2}
                            maxLength={120}
                            value={guardianName}
                            onChange={(e) => setGuardianName(e.target.value)}
                            placeholder="Parent / Guardian name"
                            className="mt-1 w-full rounded-lg border border-amber-500/40 bg-white px-2.5 py-1.5 text-xs text-[#1F2328] dark:bg-[#0E1217] dark:text-white"
                          />
                        </div>
                        <div>
                          <label htmlFor="bt-guardian-contact" className="block text-[11px] font-bold text-amber-900 dark:text-amber-200">
                            Guardian Email or Phone
                          </label>
                          <input
                            id="bt-guardian-contact"
                            type="text"
                            required
                            minLength={5}
                            maxLength={160}
                            value={guardianContact}
                            onChange={(e) => setGuardianContact(e.target.value)}
                            placeholder="Email or mobile number"
                            className="mt-1 w-full rounded-lg border border-amber-500/40 bg-white px-2.5 py-1.5 text-xs text-[#1F2328] dark:bg-[#0E1217] dark:text-white"
                          />
                        </div>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={savingConsent || loading}
                      className="w-full rounded-lg bg-[#2EB4F0] px-4 py-2 text-xs font-bold text-[#07111A] hover:bg-[#49C2F7] disabled:opacity-50"
                    >
                      {savingConsent ? 'Recording…' : 'Append Consent Record'}
                    </button>
                  </form>

                  <div className="mt-4 flex-1 space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">
                      Recorded Entries ({consents.length})
                    </h3>
                    {loading && consents.length === 0 ? (
                      <p className="text-xs text-[#656D76] dark:text-[#8B949E]">Loading consent ledger…</p>
                    ) : consents.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-[#D0D7DE] bg-[#F6F8FA] p-4 text-center text-xs text-[#656D76] dark:border-[#2D333B] dark:bg-[#0E1217] dark:text-[#8B949E]">
                        No consent records recorded yet.
                      </p>
                    ) : (
                      <ul className="max-h-80 space-y-2 overflow-y-auto pr-1">
                        {consents.map((item) => (
                          <li
                            key={item.id}
                            className="rounded-xl border border-[#D0D7DE] bg-[#F6F8FA] p-3 text-xs dark:border-[#2D333B] dark:bg-[#1C2128]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-[#1F2328] dark:text-white">
                                {CONSENT_TYPE_LABELS[item.consentType]}
                              </span>
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                  item.decision === 'granted'
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                                    : item.decision === 'revoked'
                                      ? 'bg-red-500/15 text-red-700 dark:text-red-400'
                                      : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                }`}
                              >
                                {CONSENT_DECISION_LABELS[item.decision]}
                              </span>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[#656D76] dark:text-[#8B949E]">
                              <span>Policy: {item.policyVersion}</span>
                              <span>{formatTimestamp(item.createdAt)}</span>
                            </div>
                            {(item.guardianName || item.guardianContact) && (
                              <p className="mt-1 text-[11px] text-[#656D76] dark:text-[#C9D1D9]">
                                Guardian: {item.guardianName ?? '—'}
                                {item.guardianContact ? ` (${item.guardianContact})` : ''}
                              </p>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </section>
                </div>
                )}
              </div>
            )}
          </main>

          {/* RIGHT SIDEBAR (Feed tab only, matching SkillMeet) */}
          {isFeedView && (
            <div className="hidden w-[290px] shrink-0 border-l border-[#D0D7DE] bg-[#F6F8FA] p-4 xl:block dark:border-[#2D333B] dark:bg-[#0E1217]">
              <div className="sticky top-[6.75rem] max-h-[calc(100vh-7.75rem)] overflow-y-auto pr-1">
                <BalaTalentRightSidebar
                  notifications={notifications}
                  liveStats={liveStats}
                  trendingSkills={trendingSkills}
                  onAskMentor={handleAskMentor}
                  onSelectSkill={(skill) => {
                    setFilterTrack(skill);
                    setActiveTab('dashboard');
                  }}
                  onNavigateTab={navigateTab}
                />
              </div>
            </div>
          )}
        </div>

        <div className="bt-mono-panels">
          <CareerOnboardingModal
            open={onboardingOpen}
            defaultName={loggedInUser.name}
            initialAgeBand={profile?.ageBand ?? 'unknown'}
            onClose={() => {
              setOnboardingOpen(false);
              setOnboardingDismissed(true);
            }}
            onCompleted={(nextProfile, nextCaps) => {
              setProfile(nextProfile);
              setCapabilities(nextCaps);
              syncFormFromProfile(nextProfile);
              setOnboardingOpen(false);
              setOnboardingDismissed(true);
            }}
          />
        </div>

        <BalaTalentFeedbackModal
          open={feedbackOpen}
          userId={loggedInUser.id}
          onClose={() => setFeedbackOpen(false)}
        />
      </div>
    </div>
  );
}
