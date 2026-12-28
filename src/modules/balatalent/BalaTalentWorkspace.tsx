import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  BarChart3,
  BookOpen,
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
  HelpCircle,
  Home,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Mic,
  Moon,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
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
import { BalaTalentDashboardHome } from './BalaTalentDashboardHome';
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
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, tabId: "bt-tab-dashboard", panelId: "bt-panel-dashboard" },
  { id: 'learning', label: 'Learning Paths', icon: BookOpen, tabId: "bt-tab-learning", panelId: "bt-panel-learning" },
  { id: 'coding', label: 'Coding Practice', icon: Code2, tabId: "bt-tab-coding", panelId: "bt-panel-coding" },
  { id: 'assessments', label: 'Skill Assessments', icon: ClipboardCheck, tabId: "bt-tab-assessments", panelId: "bt-panel-assessments" },
  { id: 'mentor', label: 'AI Career Mentor', icon: Bot, tabId: "bt-tab-mentor", panelId: "bt-panel-mentor" },
  { id: 'jobs', label: 'Jobs & Placements', icon: Briefcase, tabId: "bt-tab-jobs", panelId: "bt-panel-jobs", adultBadge: true },
  { id: 'resume', label: 'Resume & Portfolio', icon: FileText, tabId: "bt-tab-resume", panelId: "bt-panel-resume" },
  { id: 'drives', label: 'Recruitment Drives', icon: CalendarClock, tabId: "bt-tab-drives", panelId: "bt-panel-drives", adultBadge: true },
  { id: 'interviews', label: 'Interview Practice', icon: Mic, tabId: "bt-tab-interviews", panelId: "bt-panel-interviews" },
  { id: 'certificates', label: 'Certificates', icon: Award, tabId: "bt-tab-certificates", panelId: "bt-panel-certificates" },
  { id: 'analytics', label: 'My Progress', icon: BarChart3, tabId: "bt-tab-analytics", panelId: "bt-panel-analytics" },
  { id: 'profile', label: 'Profile & Settings', icon: Settings, tabId: "bt-tab-profile", panelId: "bt-panel-profile" },
  { id: 'help', label: 'Help & Support', icon: HelpCircle, tabId: "bt-tab-help", panelId: "bt-panel-help" },
];

const QUICK_PILL_TABS: Array<{
  id: WorkspaceTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'jobs', label: 'Jobs', icon: Briefcase },
  { id: 'learning', label: 'Paths', icon: BookOpen },
  { id: 'coding', label: 'Code', icon: Code2 },
  { id: 'mentor', label: 'AI Mentor', icon: Bot },
  { id: 'drives', label: 'Drives', icon: CalendarClock },
];

export function BalaTalentWorkspace({
  loggedInUser,
  authLoading,
  onHome,
}: BalaTalentWorkspaceProps) {
  const isCandidate = loggedInUser?.role === 'candidate';
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [rightSidebarOpen, setRightSidebarOpen] = useState(true);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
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
    }
  }, []);

  const handleAskMentor = useCallback((prompt: string) => {
    setMentorPrefillPrompt(prompt);
    setActiveTab('mentor');
    setMobileMenuOpen(false);
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{ id: string; title: string; type: string; tab: WorkspaceTab }> = [];
    for (const p of paths) {
      if (p.title.toLowerCase().includes(q) || p.track.toLowerCase().includes(q)) {
        results.push({ id: `p-${p.id}`, title: p.title, type: 'Course', tab: 'learning' });
      }
    }
    for (const c of challenges) {
      if (c.title.toLowerCase().includes(q) || c.difficulty.toLowerCase().includes(q)) {
        results.push({ id: `c-${c.id}`, title: c.title, type: 'Coding', tab: 'coding' });
      }
    }
    for (const a of assessments) {
      if (a.title.toLowerCase().includes(q) || (a.skillName || '').toLowerCase().includes(q)) {
        results.push({ id: `a-${a.id}`, title: a.title, type: 'Assessment', tab: 'assessments' });
      }
    }
    if (capabilities?.recruitmentActive) {
      for (const j of jobs) {
        if (j.title.toLowerCase().includes(q) || j.organizationName.toLowerCase().includes(q)) {
          results.push({ id: `j-${j.id}`, title: `${j.title} — ${j.organizationName}`, type: 'Job', tab: 'jobs' });
        }
      }
    }
    return results.slice(0, 8);
  }, [searchQuery, paths, challenges, assessments, jobs, capabilities?.recruitmentActive]);

  const liveStats = useMemo(() => {
    const solvedIds = new Set(
      submissions.filter((s) => s.status === 'passed').map((s) => s.challengeId),
    );
    const verifiedSkillsCount = verifications.filter((v) => v.status === 'verified').length;
    return {
      enrolledCount: enrollments.length,
      solvedCount: solvedIds.size,
      verifiedSkillsCount,
    };
  }, [enrollments.length, submissions, verifications]);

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
      <main className="grid min-h-screen place-items-center bg-[#0D0E12] p-8 text-zinc-300" role="status">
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

  return (
    <div className={darkMode ? 'dark' : ''}>
      <div className="min-h-screen bg-[#F7F7F8] text-zinc-950 transition-colors dark:bg-[#0D0E12] dark:text-zinc-100">
        {/* GLOBAL HEADER (SkillMeet minimalist white/black bar) */}
        <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/95 backdrop-blur-xs dark:border-[#2A2D36] dark:bg-[#111318]/95">
          <div className="flex h-16 items-center justify-between gap-3 px-3 sm:px-5">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label="Toggle navigation menu"
                className="grid h-9 w-9 place-items-center rounded-lg border border-zinc-200 text-zinc-700 hover:bg-zinc-100 lg:hidden dark:border-[#2A2D36] dark:text-zinc-300 dark:hover:bg-[#1E2028]"
              >
                {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => navigateTab('dashboard')}
                className="flex items-center gap-2.5 text-left"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-zinc-950 text-white dark:bg-white dark:text-zinc-950">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div className="leading-tight">
                  <p className="text-sm font-black tracking-tight text-zinc-950 dark:text-white">
                    BalaTalent.ai
                  </p>
                  <p className="hidden text-[10px] font-medium text-zinc-500 sm:block dark:text-zinc-400">
                    A Product by Eltnoy Technology
                  </p>
                </div>
              </button>
            </div>

            <div className="relative hidden max-w-lg flex-1 md:block">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400 dark:text-zinc-500" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => setSearchFocused(true)}
                onBlur={() => setTimeout(() => setSearchFocused(false), 180)}
                placeholder="Search skills, coding problems, jobs, courses…"
                aria-label="Global workspace search"
                className="w-full rounded-full border border-zinc-200 bg-zinc-100 py-2 pl-10 pr-4 text-xs text-zinc-950 placeholder:text-zinc-500 focus:border-zinc-500 focus:bg-white focus:outline-none dark:border-[#2A2D36] dark:bg-[#1E2028] dark:text-white dark:placeholder:text-zinc-400 dark:focus:border-zinc-500 dark:focus:bg-[#16181D]"
              />
              {searchFocused && searchQuery.trim().length > 0 && (
                <div className="absolute left-0 right-0 top-11 z-40 rounded-xl border border-zinc-200 bg-white p-2 shadow-xl dark:border-[#2A2D36] dark:bg-[#16181D]">
                  {searchResults.length === 0 ? (
                    <p className="px-3 py-2 text-xs text-zinc-500 dark:text-zinc-400">
                      No matching courses, problems, or assessments found.
                    </p>
                  ) : (
                    <ul className="space-y-1">
                      {searchResults.map((res) => (
                        <li key={res.id}>
                          <button
                            type="button"
                            onMouseDown={() => {
                              navigateTab(res.tab);
                              setSearchQuery('');
                            }}
                            className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs hover:bg-zinc-100 dark:hover:bg-[#1E2028]"
                          >
                            <span className="truncate font-semibold text-zinc-950 dark:text-white">{res.title}</span>
                            <span className="shrink-0 rounded-full border border-zinc-200 bg-zinc-50 px-2 py-0.5 text-[10px] font-semibold text-zinc-600 dark:border-[#2A2D36] dark:bg-[#0D0E12] dark:text-zinc-300">
                              {res.type}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              {/* Pill Theme Switch (Light White / Dark Black) */}
              <button
                type="button"
                role="switch"
                aria-checked={darkMode}
                onClick={() => setDarkMode((d) => !d)}
                aria-label={darkMode ? 'Switch to white light theme' : 'Switch to black dark theme'}
                className="relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border border-zinc-300 bg-zinc-200 p-0.5 transition dark:border-[#2A2D36] dark:bg-zinc-800"
              >
                <span
                  className={`grid h-6.5 w-6.5 place-items-center rounded-full bg-white text-zinc-900 shadow-xs transition-transform dark:bg-zinc-950 dark:text-white ${
                    darkMode ? 'translate-x-6' : 'translate-x-0'
                  }`}
                >
                  {darkMode ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
                </span>
              </button>

              <NotificationsBell scope="learner" onNavigateTab={navigateTab} />

              <button
                type="button"
                onClick={() => setRightSidebarOpen((v) => !v)}
                aria-label="Toggle right sidebar"
                title={rightSidebarOpen ? 'Hide side widgets' : 'Show side widgets'}
                className="hidden h-9 w-9 place-items-center rounded-full border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 xl:grid dark:border-[#2A2D36] dark:bg-[#16181D] dark:text-zinc-300 dark:hover:bg-[#1E2028]"
              >
                {rightSidebarOpen ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
              </button>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen((v) => !v)}
                  className="flex items-center gap-2 rounded-full border border-zinc-200 bg-white py-1 pl-1 pr-2.5 text-left transition hover:bg-zinc-100 dark:border-[#2A2D36] dark:bg-[#16181D] dark:hover:bg-[#1E2028]"
                >
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-zinc-950 text-[11px] font-black text-white dark:bg-white dark:text-zinc-950">
                    {getInitials(loggedInUser.name)}
                  </span>
                  <div className="hidden leading-tight sm:block">
                    <p className="max-w-[110px] truncate text-xs font-bold text-zinc-950 dark:text-white">
                      {loggedInUser.name}
                    </p>
                    <p className="text-[10px] text-zinc-500 dark:text-zinc-400">Learner</p>
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 text-zinc-400" />
                </button>
                {profileMenuOpen && (
                  <div className="absolute right-0 top-12 z-40 w-56 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-xl dark:border-[#2A2D36] dark:bg-[#16181D]">
                    <div className="border-b border-zinc-200 px-3 py-2 dark:border-[#2A2D36]">
                      <p className="truncate text-xs font-bold text-zinc-950 dark:text-white">{loggedInUser.name}</p>
                      <p className="truncate text-[10px] text-zinc-500 dark:text-zinc-400">{loggedInUser.id}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateTab('profile')}
                      className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-[#1E2028]"
                    >
                      <Settings className="h-3.5 w-3.5" /> Profile &amp; Settings
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTab('help')}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-[#1E2028]"
                    >
                      <HelpCircle className="h-3.5 w-3.5" /> Help &amp; Support
                    </button>
                    <button
                      type="button"
                      onClick={onHome}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:text-zinc-200 dark:hover:bg-[#1E2028]"
                    >
                      <Home className="h-3.5 w-3.5" /> Portal Home
                    </button>
                    <div className="my-1 border-t border-zinc-200 dark:border-[#2A2D36]" />
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                    >
                      <LogOut className="h-3.5 w-3.5" /> Sign Out
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </header>

        {/* 3-COLUMN WORKSPACE SHELL */}
        <div className="flex min-h-[calc(100vh-4rem)]">
          {mobileMenuOpen && (
            <div
              className="fixed inset-0 z-30 bg-black/50 lg:hidden"
              onClick={() => setMobileMenuOpen(false)}
              aria-hidden="true"
            />
          )}

          {/* LEFT COLLAPSIBLE SIDEBAR */}
          <aside
            aria-label="BalaTalent navigation sidebar"
            className={`fixed bottom-0 left-0 top-16 z-40 flex flex-col border-r border-zinc-200 bg-white transition-all lg:sticky lg:top-16 lg:h-[calc(100vh-4rem)] dark:border-[#2A2D36] dark:bg-[#111318] ${
              mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
            } ${sidebarCollapsed ? 'lg:w-[72px]' : 'w-60'}`}
          >
            <nav
              role="tablist"
              aria-orientation="vertical"
              aria-label="BalaTalent workspace sections"
              className="flex-1 space-y-1 overflow-y-auto p-3"
            >
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id || (item.id === 'resume' && activeTab === 'portfolio');
                const locked = item.adultBadge && !capabilities?.recruitmentActive;
                return (
                  <button
                    key={item.id}
                    id={item.tabId}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    aria-controls={item.panelId}
                    title={sidebarCollapsed ? item.label : undefined}
                    onClick={() => navigateTab(item.id)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                        : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-[#1E2028] dark:hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {!sidebarCollapsed && (
                      <>
                        <span className="flex-1 truncate text-left">{item.label}</span>
                        {locked && (
                          <Lock
                            className={`h-3 w-3 shrink-0 ${active ? 'text-zinc-400 dark:text-zinc-600' : 'text-zinc-400 dark:text-zinc-500'}`}
                            aria-label="18+ opt-in required"
                          />
                        )}
                      </>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="space-y-2 border-t border-zinc-200 p-3 dark:border-[#2A2D36]">
              {!sidebarCollapsed && (
                <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-center dark:border-[#2A2D36] dark:bg-[#16181D]">
                  <ShieldCheck className="mx-auto h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <p className="mt-1.5 text-[11px] font-bold text-zinc-950 dark:text-white">
                    {capabilities?.recruitmentActive ? '18+ Opt-In Active' : 'Youth-Safe Mode'}
                  </p>
                  <p className="mt-0.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                    Privacy enforced server-side
                  </p>
                  <button
                    type="button"
                    onClick={() => navigateTab('profile')}
                    className="mt-2 w-full rounded-lg bg-zinc-950 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                  >
                    Manage Privacy
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setSidebarCollapsed((c) => !c)}
                className="hidden w-full items-center justify-center gap-1.5 rounded-lg border border-zinc-200 py-1.5 text-[11px] font-semibold text-zinc-600 hover:bg-zinc-100 lg:flex dark:border-[#2A2D36] dark:text-zinc-400 dark:hover:bg-[#1E2028]"
              >
                {sidebarCollapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <><ChevronLeft className="h-3.5 w-3.5" /> Collapse</>}
              </button>
            </div>
          </aside>

          {/* CENTER MAIN CONTENT AREA */}
          <main className="min-w-0 flex-1 p-4 sm:p-5 lg:p-6">
            {/* FLOATING PILL BAR (SkillMeet center nav style) */}
            <div className="mb-4 flex items-center justify-center">
              <div className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-full border border-zinc-200 bg-white p-1 shadow-xs dark:border-[#2A2D36] dark:bg-[#16181D]">
                {QUICK_PILL_TABS.map((pill) => {
                  const Icon = pill.icon;
                  const active = activeTab === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      onClick={() => navigateTab(pill.id)}
                      className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                          : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-400 dark:hover:bg-[#1E2028] dark:hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{pill.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {loadError && (
              <div
                role="alert"
                className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200"
              >
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                  <span>{loadError}</span>
                </div>
                <button
                  type="button"
                  onClick={() => void loadWorkspace()}
                  className="rounded-lg bg-red-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-800"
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
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-zinc-700 hover:text-zinc-950 dark:text-zinc-300 dark:hover:text-white"
                >
                  <ChevronLeft className="h-3.5 w-3.5" /> Back to Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => void loadWorkspace()}
                  disabled={loading}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-900 hover:bg-zinc-100 disabled:opacity-50 dark:border-[#2A2D36] dark:bg-[#16181D] dark:text-zinc-200 dark:hover:bg-[#1E2028]"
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
                  onNavigateTab={navigateTab}
                />
              </div>
            )}

            {activeTab === 'learning' && (
              <div id="bt-panel-learning" role="tabpanel" aria-labelledby="bt-tab-learning">
                <LearningPathsPanel />
              </div>
            )}
            {activeTab === 'coding' && (
              <div id="bt-panel-coding" role="tabpanel" aria-labelledby="bt-tab-coding">
                <CodingPracticePanel />
              </div>
            )}
            {activeTab === 'assessments' && (
              <div id="bt-panel-assessments" role="tabpanel" aria-labelledby="bt-tab-assessments">
                <SkillAssessmentsPanel />
              </div>
            )}
            {activeTab === 'mentor' && (
              <div id="bt-panel-mentor" role="tabpanel" aria-labelledby="bt-tab-mentor">
                <CareerMentorPanel
                  ageBand={profile?.ageBand ?? 'unknown'}
                  initialPrompt={mentorPrefillPrompt}
                  onInitialPromptConsumed={() => setMentorPrefillPrompt(null)}
                />
              </div>
            )}
            {activeTab === 'jobs' && (
              <div id="bt-panel-jobs" role="tabpanel" aria-labelledby="bt-tab-jobs">
                <JobBoardPanel
                  capabilities={capabilities}
                  onOpenProfileSettings={() => navigateTab('profile')}
                />
              </div>
            )}
            {activeTab === 'drives' && (
              <div id="bt-panel-drives" role="tabpanel" aria-labelledby="bt-tab-drives">
                {!capabilities?.recruitmentActive ? (
                  <section className="rounded-2xl border border-zinc-200 bg-white p-6 dark:border-[#2A2D36] dark:bg-[#16181D]">
                    <div className="flex items-start gap-3">
                      <Lock className="mt-0.5 h-5 w-5 text-zinc-500" />
                      <div>
                        <h2 className="text-base font-black text-zinc-950 dark:text-white">Recruitment Drives (18+ Only)</h2>
                        <p className="mt-1 text-xs leading-5 text-zinc-600 dark:text-zinc-400">
                          Placement drives and interview slot booking require a verified 18+ Adult Learner profile with recruitment opt-in enabled.
                        </p>
                        <button
                          type="button"
                          onClick={() => navigateTab('profile')}
                          className="mt-3 rounded-lg bg-zinc-950 px-4 py-2 text-xs font-bold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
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
              <div id="bt-panel-resume" role="tabpanel" aria-labelledby="bt-tab-resume">
                <ResumeInterviewPanel />
              </div>
            )}
            {activeTab === 'portfolio' && (
              <div id="bt-panel-resume" role="tabpanel" aria-labelledby="bt-tab-resume">
                <PortfolioPanel
                  profile={profile}
                  capabilities={capabilities}
                  onOpenProfileSettings={() => navigateTab('profile')}
                />
              </div>
            )}
            {activeTab === 'interviews' && (
              <div id="bt-panel-interviews" role="tabpanel" aria-labelledby="bt-tab-interviews">
                <ResumeInterviewPanel />
              </div>
            )}
            {activeTab === 'certificates' && (
              <div id="bt-panel-certificates" role="tabpanel" aria-labelledby="bt-tab-certificates">
                <PortfolioPanel
                  profile={profile}
                  capabilities={capabilities}
                  onOpenProfileSettings={() => navigateTab('profile')}
                />
              </div>
            )}
            {activeTab === 'analytics' && (
              <div id="bt-panel-analytics" role="tabpanel" aria-labelledby="bt-tab-analytics">
                <LearnerAnalyticsPanel onOpenProfileSettings={() => navigateTab('profile')} />
              </div>
            )}

            {activeTab === 'help' && (
              <section
                id="bt-panel-help"
                role="tabpanel"
                aria-labelledby="bt-tab-help"
                className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6 dark:border-[#2A2D36] dark:bg-[#16181D]"
              >
                <div className="flex items-center gap-2.5 border-b border-zinc-200 pb-4 dark:border-[#2A2D36]">
                  <HelpCircle className="h-5 w-5 text-zinc-900 dark:text-white" />
                  <div>
                    <h2 className="text-base font-black text-zinc-950 dark:text-white">Help &amp; Support</h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">BalaTalent.ai — A Product by Eltnoy Technology</p>
                  </div>
                </div>
                <div className="grid gap-4 text-xs sm:grid-cols-2">
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-[#2A2D36] dark:bg-[#1E2028]">
                    <h3 className="font-bold text-zinc-950 dark:text-white">Youth-Safety &amp; Privacy</h3>
                    <p className="mt-1.5 leading-5 text-zinc-600 dark:text-zinc-400">
                      Learners under 18 or with unverified age stay in Private Learning Mode automatically. Learning paths, coding practice, assessments, and the AI study coach remain unlocked.
                    </p>
                  </div>
                  <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-[#2A2D36] dark:bg-[#1E2028]">
                    <h3 className="font-bold text-zinc-950 dark:text-white">Need Technical Help?</h3>
                    <p className="mt-1.5 leading-5 text-zinc-600 dark:text-zinc-400">
                      Use the AI Career Mentor for instant study guidance, or reach Eltnoy Technology support at <strong>support@eltnoy.com</strong> for account or credential questions.
                    </p>
                  </div>
                </div>
              </section>
            )}

            {activeTab === 'profile' && (
              <div id="bt-panel-profile" role="tabpanel" aria-labelledby="bt-tab-profile" className="grid gap-6 lg:grid-cols-12">
                <section
                  aria-labelledby="profile-form-heading"
                  className="rounded-2xl border border-zinc-200 bg-white p-6 lg:col-span-7 dark:border-[#2A2D36] dark:bg-[#16181D]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 pb-4 dark:border-[#2A2D36]">
                    <div>
                      <h2 id="profile-form-heading" className="text-base font-black text-zinc-950 dark:text-white">
                        Learner Profile &amp; Youth-Safety Settings
                      </h2>
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">
                        Enforced server-side and at the database constraint layer.
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setOnboardingOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1 text-[11px] font-bold text-zinc-900 hover:bg-zinc-100 dark:border-[#2A2D36] dark:bg-[#1E2028] dark:text-white"
                      >
                        <Sparkles className="h-3 w-3" /> Run Onboarding Quiz
                      </button>
                      {profile && (
                        <span className="rounded-md bg-zinc-100 px-2.5 py-1 text-[11px] font-semibold text-zinc-700 dark:bg-[#1E2028] dark:text-zinc-300">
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
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200'
                          : 'border-red-300 bg-red-50 text-red-900 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200'
                      }`}
                    >
                      {profileStatus.kind === 'success' ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      ) : (
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                      )}
                      <span>{profileStatus.message}</span>
                    </div>
                  )}

                  <form onSubmit={(e) => void handleSaveProfile(e)} className="mt-5 space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label htmlFor="bt-age-band" className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                          Age Band
                        </label>
                        <select
                          id="bt-age-band"
                          value={ageBand}
                          onChange={(e) => handleAgeBandChange(e.target.value as AgeBand)}
                          className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-500 focus:outline-none dark:border-[#2A2D36] dark:bg-[#0D0E12] dark:text-white"
                        >
                          {AGE_BANDS.map((band) => (
                            <option key={band} value={band}>
                              {AGE_BAND_LABELS[band]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="bt-dob" className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                          Date of Birth
                        </label>
                        <input
                          id="bt-dob"
                          type="date"
                          value={dateOfBirth}
                          onChange={(e) => setDateOfBirth(e.target.value)}
                          className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-500 focus:outline-none dark:border-[#2A2D36] dark:bg-[#0D0E12] dark:text-white"
                        />
                        <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                          Verified server-side against your Age Band.
                        </p>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between">
                        <label htmlFor="bt-headline" className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                          Learner Headline
                        </label>
                        <span className="text-[11px] text-zinc-400">{headline.length}/200</span>
                      </div>
                      <input
                        id="bt-headline"
                        type="text"
                        maxLength={200}
                        value={headline}
                        onChange={(e) => setHeadline(e.target.value)}
                        placeholder="e.g., B.Tech Computer Science Student • Python & Data Structures"
                        className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-500 focus:outline-none dark:border-[#2A2D36] dark:bg-[#0D0E12] dark:text-white"
                      />
                    </div>

                    <div>
                      <div className="flex items-center justify-between">
                        <label htmlFor="bt-bio" className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                          Learning Goals &amp; Bio
                        </label>
                        <span className="text-[11px] text-zinc-400">{bio.length}/2000</span>
                      </div>
                      <textarea
                        id="bt-bio"
                        rows={4}
                        maxLength={2000}
                        value={bio}
                        onChange={(e) => setBio(e.target.value)}
                        placeholder="Share the skills, exams, or coding tracks you are focusing on…"
                        className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-500 focus:outline-none dark:border-[#2A2D36] dark:bg-[#0D0E12] dark:text-white"
                      />
                    </div>

                    <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-[#2A2D36] dark:bg-[#1E2028]">
                      <div className="flex items-center gap-2 text-xs font-bold text-zinc-950 dark:text-white">
                        <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        <span>Privacy &amp; Recruitment Controls</span>
                      </div>

                      {!isSelectedAdult && (
                        <p
                          id="bt-youth-lock-note"
                          className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-950 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200"
                        >
                          <strong>Youth-Safety Lock Active:</strong> Because your age band is{' '}
                          <strong>{AGE_BAND_LABELS[ageBand]}</strong>, your profile visibility is locked to{' '}
                          <strong>Private</strong> and recruitment discovery is disabled. Learning, coding practice,
                          and exam preparation remain fully available.
                        </p>
                      )}

                      <div>
                        <label htmlFor="bt-visibility" className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                          Profile Visibility
                        </label>
                        <select
                          id="bt-visibility"
                          value={isSelectedAdult ? profileVisibility : 'private'}
                          disabled={!isSelectedAdult}
                          aria-describedby={!isSelectedAdult ? 'bt-youth-lock-note' : undefined}
                          onChange={(e) => setProfileVisibility(e.target.value as ProfileVisibility)}
                          className="mt-1.5 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 disabled:cursor-not-allowed disabled:bg-zinc-100 disabled:text-zinc-500 dark:border-[#2A2D36] dark:bg-[#0D0E12] dark:text-white dark:disabled:bg-zinc-900"
                        >
                          {PROFILE_VISIBILITIES.map((vis) => (
                            <option key={vis} value={vis}>
                              {VISIBILITY_LABELS[vis]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <label className="flex items-start gap-2.5 text-xs text-zinc-700 dark:text-zinc-300">
                        <input
                          type="checkbox"
                          checked={isSelectedAdult ? recruitmentEnabled : false}
                          disabled={!isSelectedAdult}
                          aria-describedby={!isSelectedAdult ? 'bt-youth-lock-note' : undefined}
                          onChange={(e) => setRecruitmentEnabled(e.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-zinc-900 focus:ring-zinc-500 disabled:cursor-not-allowed"
                        />
                        <span>
                          <strong className="block text-zinc-900 dark:text-white">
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
                        className="inline-flex items-center gap-2 rounded-lg bg-zinc-950 px-5 py-2.5 text-sm font-bold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                      >
                        {savingProfile ? 'Saving…' : 'Save Learner Profile'}
                      </button>
                    </div>
                  </form>
                </section>

                <section
                  aria-labelledby="consent-ledger-heading"
                  className="flex flex-col rounded-2xl border border-zinc-200 bg-white p-6 lg:col-span-5 dark:border-[#2A2D36] dark:bg-[#16181D]"
                >
                  <div className="border-b border-zinc-200 pb-4 dark:border-[#2A2D36]">
                    <div className="flex items-center gap-2">
                      <FileCheck2 className="h-4 w-4 text-zinc-900 dark:text-white" />
                      <h2 id="consent-ledger-heading" className="text-base font-black text-zinc-950 dark:text-white">
                        Consent Ledger (Append-Only)
                      </h2>
                    </div>
                    <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                      Every consent grant or revocation is permanently appended for auditability.
                    </p>
                  </div>

                  {consentStatus && (
                    <div
                      role={consentStatus.kind === 'error' ? 'alert' : 'status'}
                      aria-live="assertive"
                      className={`mt-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                        consentStatus.kind === 'success'
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200'
                          : 'border-red-300 bg-red-50 text-red-900 dark:border-red-900/50 dark:bg-red-950/40 dark:text-red-200'
                      }`}
                    >
                      {consentStatus.kind === 'success' ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                      ) : (
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                      )}
                      <span>{consentStatus.message}</span>
                    </div>
                  )}

                  <form onSubmit={(e) => void handleRecordConsent(e)} className="mt-4 space-y-3 border-b border-zinc-200 pb-5 dark:border-[#2A2D36]">
                    <div>
                      <label htmlFor="bt-consent-type" className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                        Consent Type
                      </label>
                      <select
                        id="bt-consent-type"
                        value={consentType}
                        onChange={(e) => setConsentType(e.target.value as ConsentType)}
                        className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-900 dark:border-[#2A2D36] dark:bg-[#0D0E12] dark:text-white"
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
                        <label htmlFor="bt-consent-decision" className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                          Decision
                        </label>
                        <select
                          id="bt-consent-decision"
                          value={decision}
                          onChange={(e) => setDecision(e.target.value as ConsentDecision)}
                          className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-900 dark:border-[#2A2D36] dark:bg-[#0D0E12] dark:text-white"
                        >
                          {CONSENT_DECISIONS.map((d) => (
                            <option key={d} value={d}>
                              {CONSENT_DECISION_LABELS[d]}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="bt-policy-version" className="block text-xs font-bold text-zinc-700 dark:text-zinc-300">
                          Policy Version
                        </label>
                        <input
                          id="bt-policy-version"
                          type="text"
                          maxLength={64}
                          value={policyVersion}
                          onChange={(e) => setPolicyVersion(e.target.value)}
                          className="mt-1 w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-xs text-zinc-900 dark:border-[#2A2D36] dark:bg-[#0D0E12] dark:text-white"
                        />
                      </div>
                    </div>

                    {requiresGuardianFields && (
                      <div className="grid gap-3 rounded-xl border border-amber-300 bg-amber-50/70 p-3 sm:grid-cols-2 dark:border-amber-900/50 dark:bg-amber-950/30">
                        <div>
                          <label htmlFor="bt-guardian-name" className="block text-[11px] font-bold text-amber-950 dark:text-amber-200">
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
                            className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-amber-800 dark:bg-[#0D0E12] dark:text-white"
                          />
                        </div>
                        <div>
                          <label htmlFor="bt-guardian-contact" className="block text-[11px] font-bold text-amber-950 dark:text-amber-200">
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
                            className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs text-zinc-900 dark:border-amber-800 dark:bg-[#0D0E12] dark:text-white"
                          />
                        </div>
                      </div>
                    )}

                    <button
                      type="submit"
                      disabled={savingConsent || loading}
                      className="w-full rounded-lg bg-zinc-950 px-4 py-2 text-xs font-bold text-white hover:bg-zinc-800 disabled:opacity-50 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                    >
                      {savingConsent ? 'Recording…' : 'Append Consent Record'}
                    </button>
                  </form>

                  <div className="mt-4 flex-1 space-y-2.5">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                      Recorded Entries ({consents.length})
                    </h3>
                    {loading && consents.length === 0 ? (
                      <p className="text-xs text-zinc-500 dark:text-zinc-400">Loading consent ledger…</p>
                    ) : consents.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50 p-4 text-center text-xs text-zinc-500 dark:border-[#2A2D36] dark:bg-[#0D0E12] dark:text-zinc-400">
                        No consent records recorded yet.
                      </p>
                    ) : (
                      <ul className="max-h-80 space-y-2 overflow-y-auto pr-1">
                        {consents.map((item) => (
                          <li
                            key={item.id}
                            className="rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-xs dark:border-[#2A2D36] dark:bg-[#1E2028]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-zinc-950 dark:text-white">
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
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                              <span>Policy: {item.policyVersion}</span>
                              <span>{formatTimestamp(item.createdAt)}</span>
                            </div>
                            {(item.guardianName || item.guardianContact) && (
                              <p className="mt-1 text-[11px] text-zinc-600 dark:text-zinc-300">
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
          </main>

          {/* RIGHT COLLAPSIBLE SIDEBAR */}
          {rightSidebarOpen && (
            <div className="hidden w-[290px] shrink-0 border-l border-zinc-200 bg-[#F7F7F8] p-4 xl:block dark:border-[#2A2D36] dark:bg-[#0D0E12]">
              <div className="sticky top-20">
                <BalaTalentRightSidebar
                  notifications={notifications}
                  liveStats={liveStats}
                  onAskMentor={handleAskMentor}
                  onNavigateTab={navigateTab}
                />
              </div>
            </div>
          )}
        </div>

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
    </div>
  );
}
