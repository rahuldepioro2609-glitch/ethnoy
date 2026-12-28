import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  GraduationCap,
  ShieldCheck,
  Sparkles,
  User,
  X,
} from 'lucide-react';
import {
  formatBalaTalentError,
  updateBalaTalentProfile,
  type AgeBand,
  type BalaTalentCapabilities,
  type BalaTalentProfile,
} from './api';

export interface CareerOnboardingModalProps {
  open: boolean;
  defaultName: string;
  initialAgeBand: AgeBand;
  onClose: () => void;
  onCompleted: (profile: BalaTalentProfile, capabilities: BalaTalentCapabilities) => void;
}

const CURRENT_STATUS_OPTIONS = [
  'School Student',
  'College Student',
  'Working Professional',
] as const;

const GOAL_OPTIONS = [
  'Learn New Skills',
  'Build Projects & Portfolio',
  'Prepare for Placements & Jobs',
  'Mock Interviews & Resume',
] as const;

const SKILL_LEVEL_OPTIONS = [
  'Beginner',
  'Intermediate',
  'Advanced',
] as const;

const TRACK_OPTIONS = [
  'Web Development',
  'Python & Data',
  'AI & Automation',
  'DSA & Coding',
  'UI/UX & Product',
  'Career Prep',
] as const;

export function CareerOnboardingModal({
  open,
  defaultName,
  initialAgeBand,
  onClose,
  onCompleted,
}: CareerOnboardingModalProps) {
  const [fullName, setFullName] = useState(defaultName);
  const [currentStatus, setCurrentStatus] = useState<string>(CURRENT_STATUS_OPTIONS[1]);
  const [primaryGoal, setPrimaryGoal] = useState<string>(GOAL_OPTIONS[0]);
  const [skillLevel, setSkillLevel] = useState<string>(SKILL_LEVEL_OPTIONS[0]);
  const [trackInterest, setTrackInterest] = useState<string>(TRACK_OPTIONS[0]);
  const [ageBand, setAgeBand] = useState<AgeBand>(
    initialAgeBand === 'adult_18_plus' || initialAgeBand === 'minor_under_18'
      ? initialAgeBand
      : 'adult_18_plus',
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    const trimmedName = fullName.trim() || defaultName || 'Learner';
    const headline = `${currentStatus} • ${trackInterest} (${skillLevel})`.slice(0, 200);
    const bio = [
      `Name: ${trimmedName}`,
      `Status: ${currentStatus}`,
      `Primary Goal: ${primaryGoal}`,
      `Skill Level: ${skillLevel}`,
      `Track Interest: ${trackInterest}`,
    ].join(' | ').slice(0, 2000);

    try {
      const result = await updateBalaTalentProfile({
        ageBand,
        profileVisibility: ageBand === 'adult_18_plus' ? 'private' : 'private',
        recruitmentEnabled: false,
        headline,
        bio,
      });
      onCompleted(result.profile, result.capabilities);
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="bt-career-onboarding-title"
      className="fixed inset-0 z-50 grid place-items-center bg-slate-900/60 p-4 backdrop-blur-xs"
    >
      <div className="relative w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl sm:p-7">
        <button
          type="button"
          onClick={onClose}
          aria-label="Skip onboarding for now"
          className="absolute right-4 top-4 rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="flex items-center gap-3 pr-8">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand-700 text-white">
            <Sparkles className="h-5 w-5" />
          </span>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700">
              Welcome to BalaTalent.ai
            </p>
            <h2
              id="bt-career-onboarding-title"
              className="text-lg font-black text-eltnoy-navy-800"
            >
              Quick Career Onboarding
            </h2>
          </div>
        </div>

        <p className="mt-2.5 text-xs leading-5 text-slate-600">
          Answer 6 quick questions so we can personalize your learning tracks, coding practice, and career readiness plan.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-5 space-y-4">
          {/* 1. Full Name */}
          <div>
            <label htmlFor="onb-full-name" className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <User className="h-3.5 w-3.5 text-brand-700" />
              1. Full Name
            </label>
            <input
              id="onb-full-name"
              type="text"
              required
              maxLength={120}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your full name"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-200"
            />
          </div>

          {/* 2. Current Status */}
          <fieldset>
            <legend className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <GraduationCap className="h-3.5 w-3.5 text-brand-700" />
              2. Current Status
            </legend>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {CURRENT_STATUS_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setCurrentStatus(option)}
                  aria-pressed={currentStatus === option}
                  className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                    currentStatus === option
                      ? 'border-brand-700 bg-brand-50 text-brand-800 ring-1 ring-brand-600'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </fieldset>

          {/* 3. Primary Goal */}
          <fieldset>
            <legend className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
              <Briefcase className="h-3.5 w-3.5 text-brand-700" />
              3. Primary Goal
            </legend>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {GOAL_OPTIONS.map((option) => (
                <button
                  key={option}
                  type="button"
                  onClick={() => setPrimaryGoal(option)}
                  aria-pressed={primaryGoal === option}
                  className={`rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${
                    primaryGoal === option
                      ? 'border-brand-700 bg-brand-50 text-brand-800 ring-1 ring-brand-600'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {option}
                </button>
              ))}
            </div>
          </fieldset>

          {/* 4. Skill Level & 5. Track Interest */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="onb-skill-level" className="block text-xs font-bold text-slate-800">
                4. Current Skill Level
              </label>
              <select
                id="onb-skill-level"
                value={skillLevel}
                onChange={(e) => setSkillLevel(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-200"
              >
                {SKILL_LEVEL_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="onb-track-interest" className="block text-xs font-bold text-slate-800">
                5. Track Interest
              </label>
              <select
                id="onb-track-interest"
                value={trackInterest}
                onChange={(e) => setTrackInterest(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-brand-600 focus:outline-none focus:ring-2 focus:ring-brand-200"
              >
                {TRACK_OPTIONS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 6. Age Band (Youth Safety) */}
          <fieldset className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
            <legend className="flex items-center gap-1.5 px-1 text-xs font-bold text-slate-800">
              <ShieldCheck className="h-3.5 w-3.5 text-brand-700" />
              6. Age Band (Safety Setting)
            </legend>
            <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setAgeBand('adult_18_plus')}
                aria-pressed={ageBand === 'adult_18_plus'}
                className={`rounded-xl border p-3 text-left text-xs transition ${
                  ageBand === 'adult_18_plus'
                    ? 'border-brand-700 bg-white text-brand-900 ring-1 ring-brand-600'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center gap-1.5 font-bold">
                  {ageBand === 'adult_18_plus' && <CheckCircle2 className="h-3.5 w-3.5 text-brand-700" />}
                  18+ Adult Learner
                </span>
                <span className="mt-0.5 block text-[11px] text-slate-500">
                  Full learning, portfolio &amp; optional jobs board access.
                </span>
              </button>
              <button
                type="button"
                onClick={() => setAgeBand('minor_under_18')}
                aria-pressed={ageBand === 'minor_under_18'}
                className={`rounded-xl border p-3 text-left text-xs transition ${
                  ageBand === 'minor_under_18'
                    ? 'border-emerald-700 bg-white text-emerald-900 ring-1 ring-emerald-600'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span className="flex items-center gap-1.5 font-bold">
                  {ageBand === 'minor_under_18' && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" />}
                  Under 18 (Youth-Safe)
                </span>
                <span className="mt-0.5 block text-[11px] text-slate-500">
                  Locked to Private; safe learning &amp; coding unlocked.
                </span>
              </button>
            </div>
          </fieldset>

          <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Skip for now
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-5 py-2 text-xs font-bold text-white hover:bg-brand-600 disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save & Start Learning'}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
