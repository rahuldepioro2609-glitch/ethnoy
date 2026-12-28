import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Compass,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  fetchLearnerAnalyticsSummary,
  formatBalaTalentError,
  type BalaTalentCapabilities,
  type BalaTalentConsentRecord,
  type BalaTalentProfile,
  type LearnerAnalyticsSummary,
} from './api';

export type WorkspaceTabId =
  | 'learning'
  | 'coding'
  | 'assessments'
  | 'portfolio'
  | 'mentor'
  | 'jobs'
  | 'analytics'
  | 'profile';

export interface LearnerOnboardingChecklistProps {
  profile: BalaTalentProfile | null;
  capabilities: BalaTalentCapabilities | null;
  consents: BalaTalentConsentRecord[];
  onNavigateTab: (tab: WorkspaceTabId) => void;
}

interface OnboardingStep {
  id: string;
  title: string;
  description: string;
  complete: boolean;
  actionLabel: string;
  targetTab: WorkspaceTabId;
}

export function LearnerOnboardingChecklist({
  profile,
  capabilities,
  consents,
  onNavigateTab,
}: LearnerOnboardingChecklistProps) {
  const [summary, setSummary] = useState<LearnerAnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(true);

  const loadProgress = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchLearnerAnalyticsSummary();
      setSummary(result.summary);
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProgress();
  }, [loadProgress, profile?.updatedAt, consents.length]);

  const profileComplete = Boolean(
    profile && profile.headline.trim().length > 0 && profile.bio.trim().length > 0,
  );
  const safetyConfigured = Boolean(
    profile &&
      (profile.ageBand === 'adult_18_plus' || profile.ageBand === 'minor_under_18') &&
      consents.length > 0,
  );

  const steps: OnboardingStep[] = [
    {
      id: 'profile',
      title: 'Complete your learner profile',
      description: 'Add a short headline and learning goals bio to personalize your workspace.',
      complete: profileComplete,
      actionLabel: profileComplete ? 'Edit Profile' : 'Add Profile',
      targetTab: 'profile',
    },
    {
      id: 'safety-consent',
      title: 'Set age band & record consent',
      description: 'Confirm your youth-safety age band and record at least one consent decision.',
      complete: safetyConfigured,
      actionLabel: safetyConfigured ? 'Review Safety' : 'Configure',
      targetTab: 'profile',
    },
    {
      id: 'learning-path',
      title: 'Enroll in a learning path',
      description: 'Pick a structured skill track and begin tracking module progress.',
      complete: (summary?.learning.totalEnrollments ?? 0) > 0,
      actionLabel: (summary?.learning.totalEnrollments ?? 0) > 0 ? 'Continue' : 'Browse Paths',
      targetTab: 'learning',
    },
    {
      id: 'coding-practice',
      title: 'Submit a coding practice attempt',
      description: 'Open a coding challenge and submit your first practice solution.',
      complete: (summary?.coding.totalSubmissions ?? 0) > 0,
      actionLabel: (summary?.coding.totalSubmissions ?? 0) > 0 ? 'Practice More' : 'Start Coding',
      targetTab: 'coding',
    },
    {
      id: 'skill-badge',
      title: 'Claim a verified skill badge',
      description: 'Link a finalized Eltnoy CBT/MCQ attempt to verify a skill.',
      complete: (summary?.assessments.verifiedSkillBadges ?? 0) > 0,
      actionLabel: (summary?.assessments.verifiedSkillBadges ?? 0) > 0 ? 'View Badges' : 'Assessments',
      targetTab: 'assessments',
    },
    {
      id: 'portfolio-project',
      title: 'Add a portfolio project',
      description: 'Document a real project in your private skill portfolio.',
      complete: (summary?.portfolio.activeProjects ?? 0) > 0,
      actionLabel: (summary?.portfolio.activeProjects ?? 0) > 0 ? 'Manage' : 'Add Project',
      targetTab: 'portfolio',
    },
  ];

  const completedCount = steps.filter((step) => step.complete).length;
  const totalSteps = steps.length;
  const progressPct = Math.round((completedCount / totalSteps) * 100);
  const allComplete = completedCount === totalSteps;

  return (
    <section
      aria-labelledby="bt-onboarding-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
              allComplete ? 'bg-emerald-100 text-emerald-700' : 'bg-brand-50 text-brand-700'
            }`}
          >
            <Compass className="h-5 w-5" />
          </span>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="bt-onboarding-heading" className="text-sm font-black text-eltnoy-navy-800">
                Guided Learner Checklist
              </h2>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  allComplete
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-brand-50 text-brand-700 border border-brand-200'
                }`}
              >
                {completedCount}/{totalSteps} complete
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {allComplete
                ? 'You have completed all core BalaTalent workspace milestones.'
                : 'Follow these core steps to get started — derived live from your workspace state.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadProgress()}
            disabled={loading}
            aria-label="Refresh onboarding checklist progress"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            aria-controls="bt-onboarding-steps"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {expanded ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" /> Hide
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" /> Show
              </>
            )}
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="mt-4">
        <div
          role="progressbar"
          aria-label="Learner onboarding progress"
          aria-valuenow={completedCount}
          aria-valuemin={0}
          aria-valuemax={totalSteps}
          className="h-2 w-full overflow-hidden rounded-full bg-slate-100"
        >
          <div
            className={`h-full transition-all duration-300 ${
              allComplete ? 'bg-emerald-600' : 'bg-brand-700'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900"
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void loadProgress()}
            className="rounded-md bg-red-700 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-red-800"
          >
            Retry
          </button>
        </div>
      )}

      {expanded && (
        <div id="bt-onboarding-steps" className="mt-4 space-y-3">
          {!capabilities?.recruitmentEligible && (
            <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-800" />
              <span>
                <strong>Youth-Safe Learning Unlocked:</strong> All 6 checklist steps work for every
                Student account regardless of age band. Adult-only (18+) job applications and public
                credential share links remain locked until verified.
              </span>
            </p>
          )}

          <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
            {steps.map((step) => (
              <li
                key={step.id}
                className={`flex flex-col justify-between gap-3 rounded-xl border p-3.5 transition ${
                  step.complete
                    ? 'border-emerald-200 bg-emerald-50/40'
                    : 'border-slate-200 bg-slate-50/60'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {step.complete ? (
                    <CheckCircle2
                      aria-hidden="true"
                      className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600"
                    />
                  ) : (
                    <Circle
                      aria-hidden="true"
                      className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
                    />
                  )}
                  <div className="min-w-0">
                    <p
                      className={`text-xs font-bold ${
                        step.complete ? 'text-emerald-900' : 'text-slate-900'
                      }`}
                    >
                      {step.title}
                      <span className="sr-only">
                        {step.complete ? ' (completed)' : ' (pending)'}
                      </span>
                    </p>
                    <p className="mt-0.5 text-[11px] leading-4 text-slate-600">
                      {step.description}
                    </p>
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onNavigateTab(step.targetTab)}
                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                      step.complete
                        ? 'border border-emerald-300 bg-white text-emerald-800 hover:bg-emerald-50'
                        : 'bg-brand-700 text-white hover:bg-brand-600'
                    }`}
                  >
                    {step.actionLabel}
                    <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
