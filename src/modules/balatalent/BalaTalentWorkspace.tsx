import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  FileCheck2,
  FileText,
  HelpCircle,
  Home,
  Info,
  LogOut,
  Menu,
  MessageSquare,
  Moon,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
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
  fetchCandidateOnboarding,
  formatBalaTalentError,
  recordBalaTalentConsent,
  updateBalaTalentProfile,
  type AgeBand,
  type BalaTalentCapabilities,
  type BalaTalentConsentRecord,
  type BalaTalentProfile,
  type CandidateOnboardingRecord,
  type ConsentDecision,
  type ConsentType,
  type ProfileVisibility,
} from './api';
import { BalaTalentAuthGate } from './BalaTalentAuthGate';
import { BalaTalentFeedbackModal } from './BalaTalentFeedbackModal';
import { CareerOnboardingModal } from './CareerOnboardingModal';
import { JobBoardPanel } from './JobBoardPanel';
import { NotificationsBell } from './NotificationsBell';
import { ResumeInterviewPanel } from './ResumeInterviewPanel';

export type WorkspaceTab = 'jobs' | 'resume' | 'profile' | 'help';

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

const PRIMARY_NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  tabId: string;
  panelId: string;
}> = [
  { id: 'jobs', label: 'Jobs', icon: Briefcase, tabId: "bt-tab-jobs", panelId: "bt-panel-jobs" },
  { id: 'resume', label: 'Resume', icon: FileText, tabId: "bt-tab-resume", panelId: "bt-panel-resume" },
];

const SECONDARY_NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  tabId: string;
  panelId: string;
}> = [
  { id: 'profile', label: 'Profile', tabId: "bt-tab-profile", panelId: "bt-panel-profile" },
  { id: 'help', label: 'Help', tabId: "bt-tab-help", panelId: "bt-panel-help" },
];

export function BalaTalentWorkspace({
  loggedInUser,
  authLoading,
  onHome,
}: BalaTalentWorkspaceProps) {
  const isCandidate = loggedInUser?.role === 'candidate';
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('jobs');
  const [hamburgerOpen, setHamburgerOpen] = useState(false);
  const [companyOpen, setCompanyOpen] = useState(false);
  const [termsOpen, setTermsOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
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

  const [consentType, setConsentType] = useState<ConsentType>('adult_recruitment');
  const [decision, setDecision] = useState<ConsentDecision>('granted');
  const [guardianName, setGuardianName] = useState('');
  const [guardianContact, setGuardianContact] = useState('');
  const [policyVersion, setPolicyVersion] = useState('2026-12-v1');
  const [savingConsent, setSavingConsent] = useState(false);
  const [consentStatus, setConsentStatus] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);
  const [onboarding, setOnboarding] = useState<CandidateOnboardingRecord | null>(null);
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
      const [profileRes, consentsRes, onboardingRes] = await Promise.all([
        fetchBalaTalentProfile(),
        fetchBalaTalentConsents(),
        fetchCandidateOnboarding().catch(() => null),
      ]);
      setProfile(profileRes.profile);
      setCapabilities(profileRes.capabilities);
      setConsents(consentsRes.consents);
      if (onboardingRes?.onboarding) {
        setOnboarding(onboardingRes.onboarding);
      }
      syncFormFromProfile(profileRes.profile);

      const onboardingIncomplete = onboardingRes?.onboarding
        ? !onboardingRes.onboarding.isCompleted
        : (!profileRes.profile.headline.trim() || profileRes.profile.ageBand === 'unknown');

      if (!onboardingDismissed && onboardingIncomplete) {
        setOnboardingOpen(true);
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
    if (rawTab === 'resume' || rawTab === 'interviews') {
      setActiveTab('resume');
    } else if (rawTab === 'profile') {
      setActiveTab('profile');
    } else if (rawTab === 'help') {
      setActiveTab('help');
    } else {
      setActiveTab('jobs');
    }
    setProfileMenuOpen(false);
    setHamburgerOpen(false);
  }, []);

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
        message: 'Your BalaTalent profile and safety settings were saved.',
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
      <main className="grid min-h-screen place-items-center bg-black p-8 text-neutral-300" role="status">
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
    <div className={darkMode ? 'bt-mono-theme dark' : 'bt-mono-theme'}>
      <div className="min-h-screen bg-neutral-100 text-black transition-colors dark:bg-black dark:text-white">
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

        {/* TOP HEADER BAR */}
        <header className="sticky top-0 z-40 border-b border-neutral-200 bg-white dark:border-neutral-800 dark:bg-[#0A0A0A]">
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
                className="grid h-8 w-8 place-items-center rounded-lg text-neutral-600 hover:bg-black/5 hover:text-black dark:text-neutral-300 dark:hover:bg-white/10 dark:hover:text-white"
              >
                {hamburgerOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => navigateTab('jobs')}
                className="flex items-center gap-1.5 text-left"
              >
                <span className="text-base font-black tracking-tight text-black dark:text-white">
                  balatalent
                  <span className="text-black dark:text-white">.ai</span>
                </span>
              </button>

              {hamburgerOpen && (
                <div className="absolute left-0 top-11 z-50 w-64 rounded-2xl border border-neutral-200 bg-white p-2 shadow-2xl dark:border-neutral-800 dark:bg-[#0A0A0A]">
                  <div className="border-b border-neutral-200 px-3 py-2.5 dark:border-neutral-800">
                    <p className="truncate text-sm font-bold text-black dark:text-white">{loggedInUser.name}</p>
                    <p className="truncate text-[11px] text-neutral-600 dark:text-neutral-400">{loggedInUser.id}</p>
                  </div>
                  <div className="mt-1 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => navigateTab('jobs')}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-black hover:bg-black/5 dark:text-white dark:hover:bg-white/5"
                    >
                      <Briefcase className="h-4 w-4 text-neutral-600 dark:text-neutral-400" /> Jobs
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTab('resume')}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-black hover:bg-black/5 dark:text-white dark:hover:bg-white/5"
                    >
                      <FileText className="h-4 w-4 text-neutral-600 dark:text-neutral-400" /> Resume
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTab('profile')}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-black hover:bg-black/5 dark:text-white dark:hover:bg-white/5"
                    >
                      <User className="h-4 w-4 text-neutral-600 dark:text-neutral-400" /> Profile &amp; Safety
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHamburgerOpen(false);
                        setFeedbackOpen(true);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-black hover:bg-black/5 dark:text-white dark:hover:bg-white/5"
                    >
                      <MessageSquare className="h-4 w-4 text-neutral-600 dark:text-neutral-400" /> Feedback
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-500/10 dark:text-red-400"
                    >
                      <LogOut className="h-4 w-4" /> Sign Out
                    </button>
                  </div>

                  <div className="my-1.5 border-t border-neutral-200 dark:border-neutral-800" />

                  <button
                    type="button"
                    onClick={() => setCompanyOpen((v) => !v)}
                    className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-black hover:bg-black/5 dark:text-white dark:hover:bg-white/5"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Info className="h-4 w-4 text-neutral-600 dark:text-neutral-400" /> Company
                    </span>
                    <ChevronDown className={`h-3.5 w-3.5 text-neutral-500 transition-transform ${companyOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {companyOpen && (
                    <div className="mt-0.5 space-y-0.5 rounded-lg bg-neutral-100 p-1.5 dark:bg-[#141414]">
                      <button
                        type="button"
                        onClick={onHome}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-[11px] font-medium text-black hover:bg-black/5 dark:text-neutral-300 dark:hover:bg-white/5"
                      >
                        <Home className="h-3.5 w-3.5" /> Know BalaTalent
                      </button>
                      <button
                        type="button"
                        onClick={() => navigateTab('help')}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-[11px] font-medium text-black hover:bg-black/5 dark:text-neutral-300 dark:hover:bg-white/5"
                      >
                        <HelpCircle className="h-3.5 w-3.5" /> Help &amp; Support
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() => setTermsOpen((v) => !v)}
                    className="mt-0.5 flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium text-black hover:bg-black/5 dark:text-white dark:hover:bg-white/5"
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <ShieldCheck className="h-4 w-4 text-neutral-600 dark:text-neutral-400" /> Terms &amp; Privacy
                    </span>
                    <ChevronDown className={`h-3.5 w-3.5 text-neutral-500 transition-transform ${termsOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {termsOpen && (
                    <div className="mt-0.5 space-y-0.5 rounded-lg bg-neutral-100 p-1.5 dark:bg-[#141414]">
                      <button
                        type="button"
                        onClick={() => navigateTab('profile')}
                        className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-[11px] font-medium text-black hover:bg-black/5 dark:text-neutral-300 dark:hover:bg-white/5"
                      >
                        <FileCheck2 className="h-3.5 w-3.5" /> Safety &amp; Consent Ledger
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="relative hidden max-w-xl flex-1 md:block">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-600 dark:text-neutral-400" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  if (activeTab !== 'jobs') setActiveTab('jobs');
                }}
                placeholder="Search jobs, roles, organizations, or skills…"
                aria-label="Search jobs"
                className="w-full rounded-full border border-neutral-200 bg-neutral-100 py-1.5 pl-10 pr-4 text-xs text-black placeholder:text-neutral-600 focus:border-black dark:focus:border-white focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white dark:placeholder:text-neutral-500"
              />
            </div>

            <div className="flex shrink-0 items-center gap-2.5">
              <button
                type="button"
                role="switch"
                aria-checked={darkMode}
                onClick={() => setDarkMode((d) => !d)}
                aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
                className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition ${
                  darkMode ? 'bg-white' : 'bg-neutral-300'
                }`}
              >
                <span
                  className={`grid h-6 w-6 place-items-center rounded-full bg-white text-black shadow-xs transition-transform dark:bg-black dark:text-white ${
                    darkMode ? 'translate-x-5' : 'translate-x-0'
                  }`}
                >
                  {darkMode ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}
                </span>
              </button>

              <div className="bt-mono-panels">
                <NotificationsBell scope="learner" onNavigateTab={navigateTab} />
              </div>

              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setHamburgerOpen(false);
                    setProfileMenuOpen((v) => !v);
                  }}
                  aria-label="Account menu"
                  className="flex items-center gap-1.5 rounded-full border border-neutral-200 bg-white p-0.5 pr-2 transition hover:border-black dark:hover:border-white dark:border-neutral-800 dark:bg-[#0A0A0A]"
                >
                  <span className="grid h-7 w-7 place-items-center rounded-full bg-black dark:bg-white text-[11px] font-black text-white dark:text-black">
                    {getInitials(loggedInUser.name)}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-neutral-500" />
                </button>
                {profileMenuOpen && (
                  <div className="absolute right-0 top-10 z-50 w-56 rounded-xl border border-neutral-200 bg-white p-1.5 shadow-xl dark:border-neutral-800 dark:bg-[#0A0A0A]">
                    <div className="border-b border-neutral-200 px-3 py-2 dark:border-neutral-800">
                      <p className="truncate text-xs font-bold text-black dark:text-white">{loggedInUser.name}</p>
                      <p className="truncate text-[10px] text-neutral-600 dark:text-neutral-400">{loggedInUser.id}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateTab('profile')}
                      className="mt-1 flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-black hover:bg-black/5 dark:text-white dark:hover:bg-white/5"
                    >
                      <Settings className="h-3.5 w-3.5" /> Profile &amp; Safety
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTab('help')}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-black hover:bg-black/5 dark:text-white dark:hover:bg-white/5"
                    >
                      <HelpCircle className="h-3.5 w-3.5" /> Help &amp; Support
                    </button>
                    <button
                      type="button"
                      onClick={onHome}
                      className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-black hover:bg-black/5 dark:text-white dark:hover:bg-white/5"
                    >
                      <Home className="h-3.5 w-3.5" /> Portal Home
                    </button>
                    <div className="my-1 border-t border-neutral-200 dark:border-neutral-800" />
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

          {/* SECONDARY PILL NAV BAR: Jobs & Resume Only */}
          <div className="border-t border-neutral-200 bg-neutral-100 px-3 py-2 dark:border-neutral-800 dark:bg-black sm:px-5">
            <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
              <span className="hidden w-20 sm:block" aria-hidden="true" />

              <nav
                role="tablist"
                aria-label="BalaTalent workspace sections"
                className="mx-auto flex min-w-0 max-w-full items-center gap-1 rounded-full border border-neutral-200 bg-white p-1 dark:border-neutral-800 dark:bg-[#0A0A0A]"
              >
                {PRIMARY_NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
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
                      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-5 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'border border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                          : 'border border-transparent text-neutral-600 hover:bg-black/5 hover:text-black dark:text-neutral-300 dark:hover:bg-white/5 dark:hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
                {SECONDARY_NAV_ITEMS.map((item) => {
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

              <button
                type="button"
                onClick={() => void loadWorkspace()}
                disabled={loading}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-black hover:border-black dark:hover:border-white disabled:opacity-50 dark:border-neutral-800 dark:bg-[#0A0A0A] dark:text-white"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Refresh</span>
              </button>
            </div>
          </div>
        </header>

        {/* MAIN CONTENT */}
        <main className="mx-auto w-full max-w-7xl min-w-0 p-4 sm:p-6">
          {onboarding && !onboarding.isCompleted && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-xs dark:border-neutral-800 dark:bg-[#0A0A0A]">
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-black text-white dark:bg-white dark:text-black">
                  <Sparkles className="h-4 w-4" />
                </span>
                <div>
                  <p className="font-black text-black dark:text-white">
                    Complete your Career Onboarding (Step {Math.min(6, Math.max(1, onboarding.currentStep))} of 6)
                  </p>
                  <p className="text-[11px] text-neutral-600 dark:text-neutral-400">
                    Finish your preferences, private resume, skills, and AI career roles to unlock personalized matches.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOnboardingOpen(true)}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-black px-3.5 py-2 text-xs font-bold text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
              >
                Resume Career Onboarding
              </button>
            </div>
          )}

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

          {activeTab === 'jobs' && (
            <div id="bt-panel-jobs" role="tabpanel" aria-labelledby="bt-tab-jobs" className="bt-mono-panels">
              <JobBoardPanel
                capabilities={capabilities}
                searchQuery={searchQuery}
                onOpenProfileSettings={() => navigateTab('profile')}
              />
            </div>
          )}

          {activeTab === 'resume' && (
            <div id="bt-panel-resume" role="tabpanel" aria-labelledby="bt-tab-resume" className="bt-mono-panels">
              <ResumeInterviewPanel />
            </div>
          )}

          {activeTab === 'help' && (
            <section
              id="bt-panel-help"
              role="tabpanel"
              aria-labelledby="bt-tab-help"
              className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#0A0A0A]"
            >
              <div className="flex items-center gap-2.5 border-b border-neutral-200 pb-4 dark:border-neutral-800">
                <HelpCircle className="h-5 w-5 text-black dark:text-white" />
                <div>
                  <h2 className="text-base font-black text-black dark:text-white">Help &amp; Support</h2>
                  <p className="text-xs text-neutral-600 dark:text-neutral-400">BalaTalent.ai — A Product by Eltnoy Technology</p>
                </div>
              </div>
              <div className="grid gap-4 text-xs sm:grid-cols-2">
                <div className="rounded-xl border border-neutral-200 bg-neutral-100 p-4 dark:border-neutral-800 dark:bg-[#141414]">
                  <h3 className="font-bold text-black dark:text-white">Youth-Safety &amp; Privacy</h3>
                  <p className="mt-1.5 leading-5 text-neutral-600 dark:text-neutral-400">
                    Learners under 18 or with unverified age stay in Private Mode automatically. Verify 18+ Adult Learner status and opt in under Profile &amp; Safety to browse jobs and apply.
                  </p>
                </div>
                <div className="rounded-xl border border-neutral-200 bg-neutral-100 p-4 dark:border-neutral-800 dark:bg-[#141414]">
                  <h3 className="font-bold text-black dark:text-white">Need Technical Help?</h3>
                  <p className="mt-1.5 leading-5 text-neutral-600 dark:text-neutral-400">
                    Reach Eltnoy Technology support at <strong>support@eltnoy.com</strong> for account, job application, or resume questions.
                  </p>
                </div>
              </div>
            </section>
          )}

          {activeTab === 'profile' && (
            <div id="bt-panel-profile" role="tabpanel" aria-labelledby="bt-tab-profile" className="grid gap-6 lg:grid-cols-12">
              <section
                aria-labelledby="profile-form-heading"
                className="rounded-2xl border border-neutral-200 bg-white p-6 lg:col-span-7 dark:border-neutral-800 dark:bg-[#0A0A0A]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 pb-4 dark:border-neutral-800">
                  <div>
                    <h2 id="profile-form-heading" className="text-base font-black text-black dark:text-white">
                      Profile &amp; Youth-Safety Settings
                    </h2>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">
                      Enforced server-side and at the database constraint layer.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setOnboardingOpen(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-black/25 dark:border-white/30 bg-black/5 dark:bg-white/10 px-2.5 py-1 text-[11px] font-bold text-black dark:text-white hover:bg-black/10 dark:hover:bg-white/20"
                    >
                      <Sparkles className="h-3 w-3" /> Career Onboarding Wizard
                    </button>
                    {profile && (
                      <span className="rounded-md bg-neutral-100 px-2.5 py-1 text-[11px] font-semibold text-neutral-600 dark:bg-[#141414] dark:text-neutral-300">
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
                      <label htmlFor="bt-age-band" className="block text-xs font-bold text-black dark:text-neutral-300">
                        Age Band
                      </label>
                      <select
                        id="bt-age-band"
                        value={ageBand}
                        onChange={(e) => handleAgeBandChange(e.target.value as AgeBand)}
                        className="mt-1.5 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-2 text-sm text-black focus:border-black dark:focus:border-white focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white"
                      >
                        {AGE_BANDS.map((band) => (
                          <option key={band} value={band}>
                            {AGE_BAND_LABELS[band]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="bt-dob" className="block text-xs font-bold text-black dark:text-neutral-300">
                        Date of Birth
                      </label>
                      <input
                        id="bt-dob"
                        type="date"
                        value={dateOfBirth}
                        onChange={(e) => setDateOfBirth(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-2 text-sm text-black focus:border-black dark:focus:border-white focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white"
                      />
                      <p className="mt-1 text-[11px] text-neutral-600 dark:text-neutral-400">
                        Verified server-side against your Age Band.
                      </p>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="bt-headline" className="block text-xs font-bold text-black dark:text-neutral-300">
                        Headline
                      </label>
                      <span className="text-[11px] text-neutral-500">{headline.length}/200</span>
                    </div>
                    <input
                      id="bt-headline"
                      type="text"
                      maxLength={200}
                      value={headline}
                      onChange={(e) => setHeadline(e.target.value)}
                      placeholder="e.g., B.Tech Computer Science Student • Full-Stack Developer"
                      className="mt-1.5 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-2 text-sm text-black focus:border-black dark:focus:border-white focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <label htmlFor="bt-bio" className="block text-xs font-bold text-black dark:text-neutral-300">
                        Bio &amp; Career Goals
                      </label>
                      <span className="text-[11px] text-neutral-500">{bio.length}/2000</span>
                    </div>
                    <textarea
                      id="bt-bio"
                      rows={4}
                      maxLength={2000}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Share the roles, skills, or opportunities you are targeting…"
                      className="mt-1.5 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-2 text-sm text-black focus:border-black dark:focus:border-white focus:outline-none dark:border-neutral-800 dark:bg-black dark:text-white"
                    />
                  </div>

                  <div className="space-y-3 rounded-xl border border-neutral-200 bg-neutral-100 p-4 dark:border-neutral-800 dark:bg-[#141414]">
                    <div className="flex items-center gap-2 text-xs font-bold text-black dark:text-white">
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
                        <strong>Private</strong> and recruitment discovery is disabled. Resume tools remain fully available.
                      </p>
                    )}

                    <div>
                      <label htmlFor="bt-visibility" className="block text-xs font-bold text-black dark:text-neutral-300">
                        Profile Visibility
                      </label>
                      <select
                        id="bt-visibility"
                        value={isSelectedAdult ? profileVisibility : 'private'}
                        disabled={!isSelectedAdult}
                        aria-describedby={!isSelectedAdult ? 'bt-youth-lock-note' : undefined}
                        onChange={(e) => setProfileVisibility(e.target.value as ProfileVisibility)}
                        className="mt-1.5 w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-black disabled:cursor-not-allowed disabled:opacity-60 dark:border-neutral-800 dark:bg-black dark:text-white"
                      >
                        {PROFILE_VISIBILITIES.map((vis) => (
                          <option key={vis} value={vis}>
                            {VISIBILITY_LABELS[vis]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <label className="flex items-start gap-2.5 text-xs text-neutral-600 dark:text-neutral-300">
                      <input
                        type="checkbox"
                        checked={isSelectedAdult ? recruitmentEnabled : false}
                        disabled={!isSelectedAdult}
                        aria-describedby={!isSelectedAdult ? 'bt-youth-lock-note' : undefined}
                        onChange={(e) => setRecruitmentEnabled(e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-neutral-200 text-black dark:text-white focus:ring-black dark:focus:ring-white disabled:cursor-not-allowed"
                      />
                      <span>
                        <strong className="block text-black dark:text-white">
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
                      className="inline-flex items-center gap-2 rounded-lg bg-black dark:bg-white px-5 py-2.5 text-sm font-bold text-white dark:text-black hover:bg-neutral-800 dark:hover:bg-neutral-200 disabled:opacity-50"
                    >
                      {savingProfile ? 'Saving…' : 'Save Profile'}
                    </button>
                  </div>
                </form>
              </section>

              <section
                aria-labelledby="consent-ledger-heading"
                className="flex flex-col rounded-2xl border border-neutral-200 bg-white p-6 lg:col-span-5 dark:border-neutral-800 dark:bg-[#0A0A0A]"
              >
                <div className="border-b border-neutral-200 pb-4 dark:border-neutral-800">
                  <div className="flex items-center gap-2">
                    <FileCheck2 className="h-4 w-4 text-black dark:text-white" />
                    <h2 id="consent-ledger-heading" className="text-base font-black text-black dark:text-white">
                      Consent Ledger (Append-Only)
                    </h2>
                  </div>
                  <p className="mt-1 text-xs text-neutral-600 dark:text-neutral-400">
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

                <form onSubmit={(e) => void handleRecordConsent(e)} className="mt-4 space-y-3 border-b border-neutral-200 pb-5 dark:border-neutral-800">
                  <div>
                    <label htmlFor="bt-consent-type" className="block text-xs font-bold text-black dark:text-neutral-300">
                      Consent Type
                    </label>
                    <select
                      id="bt-consent-type"
                      value={consentType}
                      onChange={(e) => setConsentType(e.target.value as ConsentType)}
                      className="mt-1 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-2 text-xs font-medium text-black dark:border-neutral-800 dark:bg-black dark:text-white"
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
                      <label htmlFor="bt-consent-decision" className="block text-xs font-bold text-black dark:text-neutral-300">
                        Decision
                      </label>
                      <select
                        id="bt-consent-decision"
                        value={decision}
                        onChange={(e) => setDecision(e.target.value as ConsentDecision)}
                        className="mt-1 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-2 text-xs font-medium text-black dark:border-neutral-800 dark:bg-black dark:text-white"
                      >
                        {CONSENT_DECISIONS.map((d) => (
                          <option key={d} value={d}>
                            {CONSENT_DECISION_LABELS[d]}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="bt-policy-version" className="block text-xs font-bold text-black dark:text-neutral-300">
                        Policy Version
                      </label>
                      <input
                        id="bt-policy-version"
                        type="text"
                        maxLength={64}
                        value={policyVersion}
                        onChange={(e) => setPolicyVersion(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-2 text-xs text-black dark:border-neutral-800 dark:bg-black dark:text-white"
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
                          className="mt-1 w-full rounded-lg border border-amber-500/40 bg-white px-2.5 py-1.5 text-xs text-black dark:bg-black dark:text-white"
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
                          className="mt-1 w-full rounded-lg border border-amber-500/40 bg-white px-2.5 py-1.5 text-xs text-black dark:bg-black dark:text-white"
                        />
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={savingConsent || loading}
                    className="w-full rounded-lg bg-black dark:bg-white px-4 py-2 text-xs font-bold text-white dark:text-black hover:bg-neutral-800 dark:hover:bg-neutral-200 disabled:opacity-50"
                  >
                    {savingConsent ? 'Recording…' : 'Append Consent Record'}
                  </button>
                </form>

                <div className="mt-4 flex-1 space-y-2.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                    Recorded Entries ({consents.length})
                  </h3>
                  {loading && consents.length === 0 ? (
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">Loading consent ledger…</p>
                  ) : consents.length === 0 ? (
                    <p className="rounded-xl border border-dashed border-neutral-200 bg-neutral-100 p-4 text-center text-xs text-neutral-600 dark:border-neutral-800 dark:bg-black dark:text-neutral-400">
                      No consent records recorded yet.
                    </p>
                  ) : (
                    <ul className="max-h-80 space-y-2 overflow-y-auto pr-1">
                      {consents.map((item) => (
                        <li
                          key={item.id}
                          className="rounded-xl border border-neutral-200 bg-neutral-100 p-3 text-xs dark:border-neutral-800 dark:bg-[#141414]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-black dark:text-white">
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
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-neutral-600 dark:text-neutral-400">
                            <span>Policy: {item.policyVersion}</span>
                            <span>{formatTimestamp(item.createdAt)}</span>
                          </div>
                          {(item.guardianName || item.guardianContact) && (
                            <p className="mt-1 text-[11px] text-neutral-600 dark:text-neutral-300">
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

        <div className="bt-mono-panels">
          <CareerOnboardingModal
            open={onboardingOpen}
            defaultName={loggedInUser.name}
            initialAgeBand={profile?.ageBand ?? 'unknown'}
            onClose={() => {
              setOnboardingOpen(false);
              setOnboardingDismissed(true);
            }}
            onOnboardingUpdated={(nextOnboarding) => {
              setOnboarding(nextOnboarding);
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
