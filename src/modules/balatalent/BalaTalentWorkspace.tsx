import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Briefcase,
  CheckCircle2,
  ChevronDown,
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
  Sparkles,
  Sun,
  User,
  X,
} from 'lucide-react';
import type { PortalRole } from '../../components/RolePortal';
import {
  fetchBalaTalentProfile,
  fetchCandidateOnboarding,
  formatBalaTalentError,
  updateBalaTalentProfile,
  type BalaTalentCapabilities,
  type BalaTalentProfile,
  type CandidateOnboardingRecord,
} from './api';
import { BalaTalentAuthGate } from './BalaTalentAuthGate';
import { BalaTalentFeedbackModal } from './BalaTalentFeedbackModal';
import { CareerMentorPanel } from './CareerMentorPanel';
import { CareerOnboardingModal } from './CareerOnboardingModal';
import { JobBoardPanel } from './JobBoardPanel';
import { NotificationsBell } from './NotificationsBell';
import { ResumeInterviewPanel } from './ResumeInterviewPanel';

export type WorkspaceTab = 'jobs' | 'resume' | 'mentor' | 'profile' | 'help';

export interface BalaTalentWorkspaceProps {
  loggedInUser: { name: string; role: PortalRole; id: string } | null;
  authLoading: boolean;
  onHome: () => void;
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
  { id: 'mentor', label: 'AI Assistant', icon: Bot, tabId: "bt-tab-mentor", panelId: "bt-panel-mentor" },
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
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileStatus, setProfileStatus] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);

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
    setHeadline(next.headline);
    setBio(next.bio);
  }, []);

  const loadWorkspace = useCallback(async () => {
    if (!isCandidate) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [profileRes, onboardingRes] = await Promise.all([
        fetchBalaTalentProfile(),
        fetchCandidateOnboarding().catch(() => null),
      ]);
      setProfile(profileRes.profile);
      setCapabilities(profileRes.capabilities);
      if (onboardingRes?.onboarding) {
        setOnboarding(onboardingRes.onboarding);
      }
      syncFormFromProfile(profileRes.profile);

      const onboardingIncomplete = onboardingRes?.onboarding
        ? !onboardingRes.onboarding.isCompleted
        : !profileRes.profile.headline.trim();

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
    } else if (rawTab === 'mentor' || rawTab === 'assistant') {
      setActiveTab('mentor');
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

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileStatus(null);
    try {
      const result = await updateBalaTalentProfile({
        ageBand: 'adult_18_plus',
        profileVisibility: profile?.profileVisibility ?? 'private',
        recruitmentEnabled: true,
        headline: headline.trim(),
        bio: bio.trim(),
      });
      setProfile(result.profile);
      setCapabilities(result.capabilities);
      syncFormFromProfile(result.profile);
      setProfileStatus({
        kind: 'success',
        message: 'Your BalaTalent profile was saved.',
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
                      onClick={() => navigateTab('mentor')}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-black hover:bg-black/5 dark:text-white dark:hover:bg-white/5"
                    >
                      <Bot className="h-4 w-4 text-neutral-600 dark:text-neutral-400" /> AI Assistant
                    </button>
                    <button
                      type="button"
                      onClick={() => navigateTab('profile')}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-black hover:bg-black/5 dark:text-white dark:hover:bg-white/5"
                    >
                      <User className="h-4 w-4 text-neutral-600 dark:text-neutral-400" /> Profile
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
                      <Settings className="h-3.5 w-3.5" /> Profile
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

          {/* SECONDARY PILL NAV BAR: Jobs, Resume & AI Assistant */}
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

          {activeTab === 'mentor' && (
            <div id="bt-panel-mentor" role="tabpanel" aria-labelledby="bt-tab-mentor" className="bt-mono-panels">
              <CareerMentorPanel ageBand={profile?.ageBand ?? 'adult_18_plus'} />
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
                  <h3 className="font-bold text-black dark:text-white">Getting Started</h3>
                  <p className="mt-1.5 leading-5 text-neutral-600 dark:text-neutral-400">
                    Complete your Career Onboarding to unlock personalized job matches, build your resume, and chat with the AI Assistant anytime.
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
            <div id="bt-panel-profile" role="tabpanel" aria-labelledby="bt-tab-profile" className="mx-auto max-w-3xl">
              <section
                aria-labelledby="profile-form-heading"
                className="rounded-2xl border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-[#0A0A0A]"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 pb-4 dark:border-neutral-800">
                  <div>
                    <h2 id="profile-form-heading" className="text-base font-black text-black dark:text-white">
                      Your Profile
                    </h2>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">
                      Keep your headline and career goals up to date for better job matches.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOnboardingOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-black/25 bg-black/5 px-3 py-1.5 text-xs font-bold text-black hover:bg-black/10 dark:border-white/30 dark:bg-white/10 dark:text-white dark:hover:bg-white/20"
                  >
                    <Sparkles className="h-3.5 w-3.5" /> Career Onboarding Wizard
                  </button>
                </div>

                {profileStatus && (
                  <div
                    role={profileStatus.kind === 'error' ? 'alert' : 'status'}
                    aria-live="assertive"
                    className={`mt-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                      profileStatus.kind === 'success'
                        ? 'border-neutral-300 bg-neutral-100 text-black dark:border-neutral-700 dark:bg-[#141414] dark:text-white'
                        : 'border-red-500/40 bg-red-500/10 text-red-900 dark:text-red-200'
                    }`}
                  >
                    {profileStatus.kind === 'success' ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                    )}
                    <span>{profileStatus.message}</span>
                  </div>
                )}

                <form onSubmit={(e) => void handleSaveProfile(e)} className="mt-5 space-y-4">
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
            </div>
          )}
        </main>

        <div className="bt-mono-panels">
          <CareerOnboardingModal
            open={onboardingOpen}
            defaultName={loggedInUser.name}
            initialAgeBand={profile?.ageBand ?? 'adult_18_plus'}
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
