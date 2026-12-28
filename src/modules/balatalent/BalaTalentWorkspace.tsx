import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BarChart3,
  BookOpen,
  Bot,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  FileCheck2,
  FileText,
  FolderKanban,
  Home,
  LayoutDashboard,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Unlock,
  UserCheck,
} from 'lucide-react';
import type { PortalRole } from '../../components/RolePortal';
import {
  AGE_BANDS,
  CONSENT_DECISIONS,
  CONSENT_TYPES,
  PROFILE_VISIBILITIES,
  fetchBalaTalentConsents,
  fetchBalaTalentProfile,
  formatBalaTalentError,
  recordBalaTalentConsent,
  updateBalaTalentProfile,
  type AgeBand,
  type BalaTalentCapabilities,
  type BalaTalentConsentRecord,
  type BalaTalentProfile,
  type ConsentDecision,
  type ConsentType,
  type ProfileVisibility,
} from './api';
import { CareerMentorPanel } from './CareerMentorPanel';
import { CareerOnboardingModal } from './CareerOnboardingModal';
import { CodingPracticePanel } from './CodingPracticePanel';
import { JobBoardPanel } from './JobBoardPanel';
import { LearnerAnalyticsPanel } from './LearnerAnalyticsPanel';
import { LearnerOnboardingChecklist } from './LearnerOnboardingChecklist';
import { LearningPathsPanel } from './LearningPathsPanel';
import { NotificationsBell } from './NotificationsBell';
import { PortfolioPanel } from './PortfolioPanel';
import { ResumeInterviewPanel } from './ResumeInterviewPanel';
import { SkillAssessmentsPanel } from './SkillAssessmentsPanel';

export interface BalaTalentWorkspaceProps {
  loggedInUser: { name: string; role: PortalRole; id: string } | null;
  authLoading: boolean;
  onHome: () => void;
  onCandidateLogin: () => void;
  onOpenDashboard: () => void;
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

export function BalaTalentWorkspace({
  loggedInUser,
  authLoading,
  onHome,
  onCandidateLogin,
  onOpenDashboard,
}: BalaTalentWorkspaceProps) {
  const isCandidate = loggedInUser?.role === 'candidate';
  const [activeTab, setActiveTab] = useState<'learning' | 'coding' | 'assessments' | 'portfolio' | 'mentor' | 'jobs' | 'resume' | 'analytics' | 'profile'>('learning');

  const [profile, setProfile] = useState<BalaTalentProfile | null>(null);
  const [capabilities, setCapabilities] = useState<BalaTalentCapabilities | null>(null);
  const [consents, setConsents] = useState<BalaTalentConsentRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Profile editor state
  const [ageBand, setAgeBand] = useState<AgeBand>('unknown');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [profileVisibility, setProfileVisibility] = useState<ProfileVisibility>('private');
  const [recruitmentEnabled, setRecruitmentEnabled] = useState(false);
  const [headline, setHeadline] = useState('');
  const [bio, setBio] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileStatus, setProfileStatus] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);

  // Consent form state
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
      // Re-fetch profile & capabilities in case guardian consent status changed server-side.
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

  if (authLoading) {
    return (
      <main className="grid min-h-screen place-items-center bg-eltnoy-surface-muted p-8" role="status">
        <div className="text-center">
          <p className="text-sm font-semibold text-slate-600">Checking your Student session…</p>
        </div>
      </main>
    );
  }

  if (!isCandidate) {
    return (
      <main className="grid min-h-screen place-items-center bg-eltnoy-surface-muted p-6">
        <section className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-700 text-white">
              <ShieldCheck className="h-6 w-6" />
            </span>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-brand-700">BalaTalent.ai</p>
              <h1 className="text-xl font-black text-eltnoy-navy-800">
                {loggedInUser ? 'Student Sign-In Required' : 'Sign In / Sign Up with Gmail'}
              </h1>
            </div>
          </div>

          {googleErrorParam === 'failed' && (
            <div
              role="alert"
              className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
              <span>Google sign-in could not be completed. Please try again or sign in with your Student account.</span>
            </div>
          )}

          <p className="mt-4 text-sm leading-6 text-slate-600">
            {loggedInUser
              ? `You are currently signed in as ${loggedInUser.name} (${loggedInUser.role}). The BalaTalent Learner Workspace is restricted to registered Student (candidate) accounts on the Exam surface.`
              : 'Continue with your Gmail account to start instantly — new learners are automatically set up with a quick 6-step career onboarding.'}
          </p>

          <div className="mt-6 flex flex-wrap gap-3">
            {!loggedInUser ? (
              <>
                <a
                  href="/api/auth/google/balatalent/start"
                  className="inline-flex items-center gap-2.5 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-bold text-slate-800 shadow-xs transition hover:bg-slate-50"
                >
                  <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4">
                    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.56-1.14 2.75-2.4 3.6v3h3.86c2.26-2.09 3.58-5.17 3.58-8.04z"/>
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.25 1.15-4.07 1.15-3.11 0-4.63-1.49-4.63-3.71-2.55 0-4.5-1.1-4.6-2.91H2.18v3.07C4.1 21.6 8.6 24 12 24z"/>
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.6-.67-1.1-1.12-1.72-.48 0-.89-1.05-1.12-1.72V7.58H2.18C1.43 8.55 1 9.75 1 12s.43 3.45 1.18 4.42l3.66-2.33z"/>
                    <path fill="#EA4335" d="M12 5.38c1.62 1.7 0 4.6 0 6.53 0 1.88 1.1-3.1 0 3.1-4.07 0-7.2 0-7.2 0 1.88 0 2.9 0 1.8 0 5.47 0 7.2-1.58 0-3.5-1.7-3.5-3.5-3.5 0-1.62 1.7-3.5 3.5-3.5 0 1.8 0 3.5 0 3.5 0 1.8 1.1 3.1 3.1 3.1 1.6 0 3.1-1.1 3.1-3.1z"/>
                  </svg>
                  Continue with Gmail
                </a>
                <button
                  type="button"
                  onClick={onCandidateLogin}
                  className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-600"
                >
                  <UserCheck className="h-4 w-4" /> Sign in as Student
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onOpenDashboard}
                className="inline-flex items-center gap-2 rounded-lg bg-eltnoy-navy-800 px-5 py-2.5 text-sm font-bold text-white hover:bg-eltnoy-navy-900"
              >
                <LayoutDashboard className="h-4 w-4" /> Open My Dashboard
              </button>
            )}
            <button
              type="button"
              onClick={onHome}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Home className="h-4 w-4" /> Back to Home
            </button>
          </div>
        </section>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-eltnoy-surface-muted text-slate-900">
      {/* Top Workspace Header */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-700 text-white shadow-xs">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-black tracking-tight text-eltnoy-navy-800">BalaTalent.ai</h1>
                <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-[11px] font-bold text-brand-700 border border-brand-200">
                  Learner Workspace
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Signed in as <strong className="text-slate-700">{loggedInUser.name}</strong> ({loggedInUser.id})
              </p>
            </div>
          </div>

          <nav aria-label="Workspace navigation" className="flex flex-wrap items-center gap-2">
            <NotificationsBell
              scope="learner"
              onNavigateTab={(tab) => {
                if (
                  tab === 'learning'
                  || tab === 'coding'
                  || tab === 'assessments'
                  || tab === 'portfolio'
                  || tab === 'mentor'
                  || tab === 'jobs'
                  || tab === 'resume'
                  || tab === 'analytics'
                  || tab === 'profile'
                ) {
                  setActiveTab(tab);
                }
              }}
            />
            <button
              type="button"
              onClick={() => void loadWorkspace()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
            <button
              type="button"
              onClick={onOpenDashboard}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Student Dashboard
            </button>
            <button
              type="button"
              onClick={onHome}
              className="inline-flex items-center gap-1.5 rounded-lg bg-eltnoy-navy-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-eltnoy-navy-900"
            >
              <Home className="h-3.5 w-3.5" /> Portal Home
            </button>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
        {loadError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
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

        {/* Capability & Youth-Safety Separation Overview */}
        <section aria-labelledby="capabilities-heading" className="grid gap-4 md:grid-cols-2">
          <h2 id="capabilities-heading" className="sr-only">
            Learning and Recruitment Capabilities
          </h2>

          {/* Learning & Practice Card */}
          <article className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-xs">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-lg bg-emerald-100 text-emerald-700">
                  <BookOpen className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-eltnoy-navy-800">Learning &amp; Skill Practice</h3>
                  <p className="text-xs text-slate-500">Always open for all verified Student accounts</p>
                </div>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[11px] font-bold text-emerald-800">
                <Unlock className="h-3 w-3" /> Active
              </span>
            </div>

            <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-slate-50 p-2.5">
                <dt className="text-[11px] font-semibold text-slate-500">Learning</dt>
                <dd className="mt-1 text-xs font-bold text-emerald-700">
                  {capabilities?.learningEnabled ? 'Enabled' : '—'}
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-2.5">
                <dt className="text-[11px] font-semibold text-slate-500 flex items-center justify-center gap-1">
                  <Code2 className="h-3 w-3" /> Coding
                </dt>
                <dd className="mt-1 text-xs font-bold text-emerald-700">
                  {capabilities?.codingPracticeEnabled ? 'Enabled' : '—'}
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-2.5">
                <dt className="text-[11px] font-semibold text-slate-500">AI Mentor</dt>
                <dd className="mt-1 text-xs font-bold text-emerald-700">
                  {capabilities?.aiCareerMentorEnabled ? 'Enabled' : '—'}
                </dd>
              </div>
            </dl>
          </article>

          {/* Recruitment & Public Portfolio Card */}
          <article
            className={`rounded-2xl border bg-white p-5 shadow-xs ${
              capabilities?.recruitmentEligible ? 'border-sky-200' : 'border-amber-200'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  className={`grid h-9 w-9 place-items-center rounded-lg ${
                    capabilities?.recruitmentEligible
                      ? 'bg-sky-100 text-sky-700'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  <Briefcase className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-sm font-black text-eltnoy-navy-800">Recruitment &amp; Public Portfolio</h3>
                  <p className="text-xs text-slate-500">
                    {capabilities?.recruitmentEligible
                      ? 'Adult (18+) eligibility verified — opt-in controlled below'
                      : 'Age-gated and locked to Private for learners under 18 or unverified'}
                  </p>
                </div>
              </div>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${
                  capabilities?.recruitmentActive
                    ? 'bg-sky-100 text-sky-800'
                    : 'bg-amber-100 text-amber-900'
                }`}
              >
                {capabilities?.recruitmentActive ? (
                  <>
                    <Unlock className="h-3 w-3" /> Opted In
                  </>
                ) : (
                  <>
                    <Lock className="h-3 w-3" /> {capabilities?.recruitmentEligible ? 'Opt-In Off' : 'Locked'}
                  </>
                )}
              </span>
            </div>

            <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-slate-50 p-2.5">
                <dt className="text-[11px] font-semibold text-slate-500">Age Band</dt>
                <dd className="mt-1 text-xs font-bold text-slate-800">
                  {capabilities ? AGE_BAND_LABELS[capabilities.ageBand].split(' ')[0] : '—'}
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-2.5">
                <dt className="text-[11px] font-semibold text-slate-500">Public Portfolio</dt>
                <dd className="mt-1 text-xs font-bold text-slate-800">
                  {capabilities?.publicPortfolioAllowed ? 'Allowed' : 'Locked'}
                </dd>
              </div>
              <div className="rounded-xl bg-slate-50 p-2.5">
                <dt className="text-[11px] font-semibold text-slate-500">Employer Discovery</dt>
                <dd className="mt-1 text-xs font-bold text-slate-800">
                  {capabilities?.employerDiscoveryAllowed ? 'Active' : 'Disabled'}
                </dd>
              </div>
            </dl>
          </article>
        </section>

        {/* Phase 027: Guided Learner Onboarding Checklist (Live, Zero Migrations) */}
        <LearnerOnboardingChecklist
          profile={profile}
          capabilities={capabilities}
          consents={consents}
          onNavigateTab={setActiveTab}
        />

        {/* Workspace Section Tabs */}
        <div
          role="tablist"
          aria-label="BalaTalent workspace sections"
          className="flex flex-wrap gap-2 border-b border-slate-200 pb-3"
        >
          <button
            id="bt-tab-learning"
            type="button"
            role="tab"
            aria-selected={activeTab === 'learning'}
            aria-controls="bt-panel-learning"
            onClick={() => setActiveTab('learning')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition ${
              activeTab === 'learning'
                ? 'bg-brand-700 text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <BookOpen className="h-4 w-4" /> Learning Paths &amp; Progress
          </button>
          <button
            id="bt-tab-coding"
            type="button"
            role="tab"
            aria-selected={activeTab === 'coding'}
            aria-controls="bt-panel-coding"
            onClick={() => setActiveTab('coding')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition ${
              activeTab === 'coding'
                ? 'bg-brand-700 text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Code2 className="h-4 w-4" /> Coding Practice
          </button>
          <button
            id="bt-tab-assessments"
            type="button"
            role="tab"
            aria-selected={activeTab === 'assessments'}
            aria-controls="bt-panel-assessments"
            onClick={() => setActiveTab('assessments')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition ${
              activeTab === 'assessments'
                ? 'bg-brand-700 text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <ClipboardCheck className="h-4 w-4" /> Skill Assessments
          </button>
          <button
            id="bt-tab-portfolio"
            type="button"
            role="tab"
            aria-selected={activeTab === 'portfolio'}
            aria-controls="bt-panel-portfolio"
            onClick={() => setActiveTab('portfolio')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition ${
              activeTab === 'portfolio'
                ? 'bg-brand-700 text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <FolderKanban className="h-4 w-4" /> Portfolio &amp; Credentials
          </button>
          <button
            id="bt-tab-mentor"
            type="button"
            role="tab"
            aria-selected={activeTab === 'mentor'}
            aria-controls="bt-panel-mentor"
            onClick={() => setActiveTab('mentor')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition ${
              activeTab === 'mentor'
                ? 'bg-brand-700 text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Bot className="h-4 w-4" /> AI Career Mentor
          </button>
          <button
            id="bt-tab-jobs"
            type="button"
            role="tab"
            aria-selected={activeTab === 'jobs'}
            aria-controls="bt-panel-jobs"
            onClick={() => setActiveTab('jobs')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition ${
              activeTab === 'jobs'
                ? 'bg-brand-700 text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Briefcase className="h-4 w-4" /> Jobs &amp; Placements (18+)
          </button>
          <button
            id="bt-tab-resume"
            type="button"
            role="tab"
            aria-selected={activeTab === 'resume'}
            aria-controls="bt-panel-resume"
            onClick={() => setActiveTab('resume')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition ${
              activeTab === 'resume'
                ? 'bg-brand-700 text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <FileText className="h-4 w-4" /> Resume &amp; Interviews
          </button>
          <button
            id="bt-tab-analytics"
            type="button"
            role="tab"
            aria-selected={activeTab === 'analytics'}
            aria-controls="bt-panel-analytics"
            onClick={() => setActiveTab('analytics')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition ${
              activeTab === 'analytics'
                ? 'bg-brand-700 text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <BarChart3 className="h-4 w-4" /> Progress &amp; Analytics
          </button>
          <button
            id="bt-tab-profile"
            type="button"
            role="tab"
            aria-selected={activeTab === 'profile'}
            aria-controls="bt-panel-profile"
            onClick={() => setActiveTab('profile')}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition ${
              activeTab === 'profile'
                ? 'bg-brand-700 text-white shadow-xs'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <ShieldCheck className="h-4 w-4" /> Profile, Youth-Safety &amp; Consent
          </button>
        </div>

        {activeTab === 'learning' ? (
          <div id="bt-panel-learning" role="tabpanel" aria-labelledby="bt-tab-learning">
            <LearningPathsPanel />
          </div>
        ) : activeTab === 'coding' ? (
          <div id="bt-panel-coding" role="tabpanel" aria-labelledby="bt-tab-coding">
            <CodingPracticePanel />
          </div>
        ) : activeTab === 'assessments' ? (
          <div id="bt-panel-assessments" role="tabpanel" aria-labelledby="bt-tab-assessments">
            <SkillAssessmentsPanel onOpenDashboard={onOpenDashboard} />
          </div>
        ) : activeTab === 'portfolio' ? (
          <div id="bt-panel-portfolio" role="tabpanel" aria-labelledby="bt-tab-portfolio">
            <PortfolioPanel
              profile={profile}
              capabilities={capabilities}
              onOpenProfileSettings={() => setActiveTab('profile')}
            />
          </div>
        ) : activeTab === 'mentor' ? (
          <div id="bt-panel-mentor" role="tabpanel" aria-labelledby="bt-tab-mentor">
            <CareerMentorPanel ageBand={profile?.ageBand ?? 'unknown'} />
          </div>
        ) : activeTab === 'jobs' ? (
          <div id="bt-panel-jobs" role="tabpanel" aria-labelledby="bt-tab-jobs">
            <JobBoardPanel
              capabilities={capabilities}
              onOpenProfileSettings={() => setActiveTab('profile')}
            />
          </div>
        ) : activeTab === 'resume' ? (
          <div id="bt-panel-resume" role="tabpanel" aria-labelledby="bt-tab-resume">
            <ResumeInterviewPanel />
          </div>
        ) : activeTab === 'analytics' ? (
          <div id="bt-panel-analytics" role="tabpanel" aria-labelledby="bt-tab-analytics">
            <LearnerAnalyticsPanel
              onOpenProfileSettings={() => setActiveTab('profile')}
            />
          </div>
        ) : (
        <div id="bt-panel-profile" role="tabpanel" aria-labelledby="bt-tab-profile" className="grid gap-6 lg:grid-cols-12">
          {/* Learner Profile & Youth-Safety Controls */}
          <section
            aria-labelledby="profile-form-heading"
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div>
                <h2 id="profile-form-heading" className="text-base font-black text-eltnoy-navy-800">
                  Learner Profile &amp; Youth-Safety Settings
                </h2>
                <p className="text-xs text-slate-500">
                  Enforced server-side and at the database constraint layer.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOnboardingOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-brand-200 bg-brand-50 px-2.5 py-1 text-[11px] font-bold text-brand-700 hover:bg-brand-100"
                >
                  <Sparkles className="h-3 w-3" /> Run Onboarding Quiz
                </button>
                {profile && (
                  <span className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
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
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-red-200 bg-red-50 text-red-900'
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
                  <label htmlFor="bt-age-band" className="block text-xs font-bold text-slate-700">
                    Age Band
                  </label>
                  <select
                    id="bt-age-band"
                    value={ageBand}
                    onChange={(e) => handleAgeBandChange(e.target.value as AgeBand)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-200"
                  >
                    {AGE_BANDS.map((band) => (
                      <option key={band} value={band}>
                        {AGE_BAND_LABELS[band]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="bt-dob" className="block text-xs font-bold text-slate-700">
                    Date of Birth
                  </label>
                  <input
                    id="bt-dob"
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-200"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Verified server-side against your Age Band.
                  </p>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="bt-headline" className="block text-xs font-bold text-slate-700">
                    Learner Headline
                  </label>
                  <span className="text-[11px] text-slate-400">{headline.length}/200</span>
                </div>
                <input
                  id="bt-headline"
                  type="text"
                  maxLength={200}
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="e.g., B.Tech Computer Science Student • Python & Data Structures"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-200"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="bt-bio" className="block text-xs font-bold text-slate-700">
                    Learning Goals &amp; Bio
                  </label>
                  <span className="text-[11px] text-slate-400">{bio.length}/2000</span>
                </div>
                <textarea
                  id="bt-bio"
                  rows={4}
                  maxLength={2000}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Share the skills, exams, or coding tracks you are focusing on…"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-200"
                />
              </div>

              {/* Youth-Safety Protected Visibility & Recruitment Controls */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-eltnoy-navy-800">
                  <ShieldCheck className="h-4 w-4 text-brand-700" />
                  <span>Privacy &amp; Recruitment Controls</span>
                </div>

                {!isSelectedAdult && (
                  <p
                    id="bt-youth-lock-note"
                    className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-950"
                  >
                    <strong>Youth-Safety Lock Active:</strong> Because your age band is{' '}
                    <strong>{AGE_BAND_LABELS[ageBand]}</strong>, your profile visibility is locked to{' '}
                    <strong>Private</strong> and recruitment discovery is disabled. Learning, coding practice,
                    and exam preparation remain fully available.
                  </p>
                )}

                <div>
                  <label htmlFor="bt-visibility" className="block text-xs font-bold text-slate-700">
                    Profile Visibility
                  </label>
                  <select
                    id="bt-visibility"
                    value={isSelectedAdult ? profileVisibility : 'private'}
                    disabled={!isSelectedAdult}
                    aria-describedby={!isSelectedAdult ? 'bt-youth-lock-note' : undefined}
                    onChange={(e) => setProfileVisibility(e.target.value as ProfileVisibility)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500"
                  >
                    {PROFILE_VISIBILITIES.map((vis) => (
                      <option key={vis} value={vis}>
                        {VISIBILITY_LABELS[vis]}
                      </option>
                    ))}
                  </select>
                </div>

                <label className="flex items-start gap-2.5 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={isSelectedAdult ? recruitmentEnabled : false}
                    disabled={!isSelectedAdult}
                    aria-describedby={!isSelectedAdult ? 'bt-youth-lock-note' : undefined}
                    onChange={(e) => setRecruitmentEnabled(e.target.checked)}
                    className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-700 focus:ring-brand-600 disabled:cursor-not-allowed"
                  />
                  <span>
                    <strong className="block text-slate-800">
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
                  className="inline-flex items-center gap-2 rounded-lg bg-brand-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-600 disabled:opacity-50"
                >
                  {savingProfile ? 'Saving…' : 'Save Learner Profile'}
                </button>
              </div>
            </form>
          </section>

          {/* Append-Only Consent Ledger */}
          <section
            aria-labelledby="consent-ledger-heading"
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5 flex flex-col"
          >
            <div className="border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2">
                <FileCheck2 className="h-4 w-4 text-brand-700" />
                <h2 id="consent-ledger-heading" className="text-base font-black text-eltnoy-navy-800">
                  Consent Ledger (Append-Only)
                </h2>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Every consent grant or revocation is permanently appended for auditability.
              </p>
            </div>

            {consentStatus && (
              <div
                role={consentStatus.kind === 'error' ? 'alert' : 'status'}
                aria-live="assertive"
                className={`mt-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                  consentStatus.kind === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : 'border-red-200 bg-red-50 text-red-900'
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

            <form onSubmit={(e) => void handleRecordConsent(e)} className="mt-4 space-y-3 border-b border-slate-100 pb-5">
              <div>
                <label htmlFor="bt-consent-type" className="block text-xs font-bold text-slate-700">
                  Consent Type
                </label>
                <select
                  id="bt-consent-type"
                  value={consentType}
                  onChange={(e) => setConsentType(e.target.value as ConsentType)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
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
                  <label htmlFor="bt-consent-decision" className="block text-xs font-bold text-slate-700">
                    Decision
                  </label>
                  <select
                    id="bt-consent-decision"
                    value={decision}
                    onChange={(e) => setDecision(e.target.value as ConsentDecision)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
                  >
                    {CONSENT_DECISIONS.map((d) => (
                      <option key={d} value={d}>
                        {CONSENT_DECISION_LABELS[d]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="bt-policy-version" className="block text-xs font-bold text-slate-700">
                    Policy Version
                  </label>
                  <input
                    id="bt-policy-version"
                    type="text"
                    maxLength={64}
                    value={policyVersion}
                    onChange={(e) => setPolicyVersion(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800"
                  />
                </div>
              </div>

              {requiresGuardianFields && (
                <div className="grid gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3 sm:grid-cols-2">
                  <div>
                    <label htmlFor="bt-guardian-name" className="block text-[11px] font-bold text-amber-950">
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
                      className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                    />
                  </div>
                  <div>
                    <label htmlFor="bt-guardian-contact" className="block text-[11px] font-bold text-amber-950">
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
                      className="mt-1 w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={savingConsent || loading}
                className="w-full rounded-lg bg-eltnoy-navy-800 px-4 py-2 text-xs font-bold text-white hover:bg-eltnoy-navy-900 disabled:opacity-50"
              >
                {savingConsent ? 'Recording…' : 'Append Consent Record'}
              </button>
            </form>

            {/* Recorded History */}
            <div className="mt-4 flex-1 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Recorded Entries ({consents.length})
                </h3>
              </div>

              {loading && consents.length === 0 ? (
                <p className="text-xs text-slate-500">Loading consent ledger…</p>
              ) : consents.length === 0 ? (
                <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                  No consent records recorded yet.
                </p>
              ) : (
                <ul className="space-y-2 max-h-80 overflow-y-auto pr-1">
                  {consents.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-800">
                          {CONSENT_TYPE_LABELS[item.consentType]}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            item.decision === 'granted'
                              ? 'bg-emerald-100 text-emerald-800'
                              : item.decision === 'revoked'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {CONSENT_DECISION_LABELS[item.decision]}
                        </span>
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500">
                        <span>Policy: {item.policyVersion}</span>
                        <span>{formatTimestamp(item.createdAt)}</span>
                      </div>
                      {(item.guardianName || item.guardianContact) && (
                        <p className="mt-1 text-[11px] text-slate-600">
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
  );
}
