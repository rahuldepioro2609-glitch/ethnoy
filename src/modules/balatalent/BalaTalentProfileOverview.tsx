import React, { useMemo, useState } from 'react';
import {
  Award,
  Briefcase,
  Check,
  Code2,
  Copy,
  FileCheck2,
  FileText,
  Lock,
  Pencil,
  Rocket,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import type {
  BalaTalentCapabilities,
  BalaTalentCodeSubmission,
  BalaTalentCredentialToken,
  BalaTalentEnrollmentWithPath,
  BalaTalentJobPostingWithMyApplication,
  BalaTalentProfile,
  BalaTalentSkillVerification,
  LearnerAnalyticsSummary,
} from './api';

export interface BalaTalentProfileOverviewProps {
  userName: string;
  userId: string;
  profile: BalaTalentProfile | null;
  capabilities: BalaTalentCapabilities | null;
  analytics: LearnerAnalyticsSummary | null;
  enrollments: BalaTalentEnrollmentWithPath[];
  submissions: BalaTalentCodeSubmission[];
  verifications: BalaTalentSkillVerification[];
  credentialTokens: BalaTalentCredentialToken[];
  jobs: BalaTalentJobPostingWithMyApplication[];
  onEditSettings: () => void;
  onNavigateTab: (tab: string) => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BT';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function toDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function BalaTalentProfileOverview({
  userName,
  userId,
  profile,
  capabilities,
  analytics,
  enrollments,
  submissions,
  verifications,
  credentialTokens,
  jobs,
  onEditSettings,
  onNavigateTab,
}: BalaTalentProfileOverviewProps) {
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Build 9-month (39 weeks x 7 days) real submission heatmap
  const heatmap = useMemo(() => {
    const counts = new Map<string, number>();
    for (const sub of submissions) {
      const dt = new Date(sub.submittedAt || sub.createdAt);
      if (Number.isFinite(dt.getTime())) {
        const key = toDayKey(dt);
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }

    const totalWeeks = 39;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    // Align start to Sunday 39 weeks ago
    const endDay = new Date(today);
    const startDay = new Date(today);
    startDay.setDate(startDay.getDate() - (totalWeeks * 7 - 1) - startDay.getDay());

    const weeks: Array<{
      monthLabel: string | null;
      days: Array<{ key: string; count: number; isToday: boolean; future: boolean }>;
    }> = [];

    let lastMonth = -1;
    let totalInWindow = 0;
    const todayKey = toDayKey(today);

    const cursor = new Date(startDay);
    for (let w = 0; w < totalWeeks; w++) {
      let monthLabel: string | null = null;
      const days: Array<{ key: string; count: number; isToday: boolean; future: boolean }> = [];
      for (let d = 0; d < 7; d++) {
        const key = toDayKey(cursor);
        const future = cursor > endDay;
        const count = future ? 0 : (counts.get(key) ?? 0);
        if (!future) totalInWindow += count;
        if (d === 0 && cursor.getMonth() !== lastMonth) {
          monthLabel = cursor.toLocaleString(undefined, { month: 'short' });
          lastMonth = cursor.getMonth();
        }
        days.push({ key, count, isToday: key === todayKey, future });
        cursor.setDate(cursor.getDate() + 1);
      }
      weeks.push({ monthLabel, days });
    }

    return { weeks, totalInWindow };
  }, [submissions]);

  const activeToken = useMemo(
    () => credentialTokens.find((t) => t.status === 'active') ?? null,
    [credentialTokens],
  );

  const publicVerifyUrl =
    activeToken && typeof window !== 'undefined'
      ? `${window.location.origin}/balatalent/verify/${activeToken.credentialCode}`
      : null;

  const handleCopyUrl = () => {
    if (!publicVerifyUrl) return;
    try {
      void navigator.clipboard?.writeText(publicVerifyUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const verifiedSkills = useMemo(
    () => verifications.filter((v) => v.status === 'verified'),
    [verifications],
  );

  const practicedLanguages = useMemo(() => {
    const set = new Set<string>();
    for (const sub of submissions) {
      if (sub.language) set.add(sub.language);
    }
    return Array.from(set);
  }, [submissions]);

  const jobsAppliedCount = useMemo(() => {
    if (analytics?.jobApplications?.eligible) {
      return analytics.jobApplications.total;
    }
    return jobs.filter((j) => Boolean(j.myApplicationStatus)).length;
  }, [analytics, jobs]);

  const codeSolvedCount = useMemo(() => {
    const solvedIds = new Set(
      submissions.filter((s) => s.status === 'passed').map((s) => s.challengeId),
    );
    return solvedIds.size;
  }, [submissions]);

  const cellColor = (count: number, future: boolean) => {
    if (future) return 'bg-transparent';
    if (count === 0) return 'bg-[#EBEDF0] dark:bg-[#1C2128]';
    if (count === 1) return 'bg-emerald-200 dark:bg-emerald-900/70';
    if (count === 2) return 'bg-emerald-400 dark:bg-emerald-700';
    if (count <= 4) return 'bg-emerald-500 dark:bg-emerald-500';
    return 'bg-emerald-700 dark:bg-emerald-400';
  };

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* LEFT PROFILE CARD + QUICK NAV (Matches SkillMeet 6.29.27 & 6.29.46) */}
      <aside className="space-y-4 lg:col-span-3">
        <div className="overflow-hidden rounded-2xl border border-[#D0D7DE] bg-white dark:border-[#2D333B] dark:bg-[#161B22]">
          <div className="h-16 bg-gradient-to-r from-[#0EA5E9] to-[#2563EB]" />
          <div className="px-4 pb-4">
            <div className="-mt-8 flex items-end justify-between">
              <span className="grid h-16 w-16 place-items-center rounded-full border-4 border-white bg-[#2EB4F0] text-lg font-black text-[#07111A] shadow-xs dark:border-[#161B22]">
                {getInitials(userName)}
              </span>
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                {capabilities?.recruitmentActive ? '18+ Active' : 'Youth-Safe'}
              </span>
            </div>
            <h2 className="mt-3 text-base font-black text-[#1F2328] dark:text-white">{userName}</h2>
            <p className="mt-0.5 text-xs text-[#656D76] dark:text-[#8B949E]">
              {profile?.headline || 'BalaTalent Learner'}
            </p>
            <p className="mt-1 truncate font-mono text-[10px] text-[#656D76] dark:text-[#8B949E]">
              {userId}
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onNavigateTab('jobs')}
                className="rounded-lg border border-[#D0D7DE] bg-[#F6F8FA] px-2.5 py-1.5 text-xs font-semibold text-[#1F2328] hover:border-[#38BDF8] dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#F0F6FC]"
              >
                Jobs
              </button>
              <button
                type="button"
                onClick={onEditSettings}
                className="rounded-lg border border-[#38BDF8] bg-[#38BDF8]/15 px-2.5 py-1.5 text-xs font-semibold text-[#0284C7] hover:bg-[#38BDF8]/25 dark:text-[#38BDF8]"
              >
                Edit Profile
              </button>
            </div>
          </div>
        </div>

        {/* Grouped Profile Sidebar Links (matches SkillMeet 6.29.46) */}
        <nav
          aria-label="Profile quick navigation"
          className="rounded-2xl border border-[#D0D7DE] bg-white p-3 dark:border-[#2D333B] dark:bg-[#161B22]"
        >
          <p className="px-2 text-[10px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">
            Profile Details
          </p>
          <div className="mt-1.5 space-y-0.5">
            <button
              type="button"
              onClick={onEditSettings}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#1F2328] hover:bg-black/5 dark:text-[#C9D1D9] dark:hover:bg-white/5"
            >
              <User className="h-3.5 w-3.5 text-[#8B949E]" /> Personal &amp; Safety Settings
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('resume')}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#1F2328] hover:bg-black/5 dark:text-[#C9D1D9] dark:hover:bg-white/5"
            >
              <FileText className="h-3.5 w-3.5 text-[#8B949E]" /> Resume &amp; Interviews
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('portfolio')}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#1F2328] hover:bg-black/5 dark:text-[#C9D1D9] dark:hover:bg-white/5"
            >
              <Award className="h-3.5 w-3.5 text-[#8B949E]" /> Portfolio &amp; Badges
            </button>
          </div>

          <p className="mt-4 px-2 text-[10px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">
            Careers &amp; Safety
          </p>
          <div className="mt-1.5 space-y-0.5">
            <button
              type="button"
              onClick={() => onNavigateTab('jobs')}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#1F2328] hover:bg-black/5 dark:text-[#C9D1D9] dark:hover:bg-white/5"
            >
              <Briefcase className="h-3.5 w-3.5 text-[#8B949E]" /> Applications &amp; Jobs
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('coding')}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#1F2328] hover:bg-black/5 dark:text-[#C9D1D9] dark:hover:bg-white/5"
            >
              <Code2 className="h-3.5 w-3.5 text-[#8B949E]" /> Coding Lab
            </button>
            <button
              type="button"
              onClick={onEditSettings}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[#1F2328] hover:bg-black/5 dark:text-[#C9D1D9] dark:hover:bg-white/5"
            >
              <FileCheck2 className="h-3.5 w-3.5 text-[#8B949E]" /> Consent Ledger
            </button>
          </div>
        </nav>
      </aside>

      {/* CENTER COLUMN: ABOUT + CODING ACTIVITY HEATMAP + PORTFOLIO CTA + STATS + SKILLS */}
      <div className="min-w-0 space-y-4 lg:col-span-6">
        {/* ABOUT */}
        <section className="rounded-2xl border border-[#D0D7DE] bg-white p-5 dark:border-[#2D333B] dark:bg-[#161B22]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">
              About
            </h3>
            <button
              type="button"
              onClick={onEditSettings}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#656D76] hover:text-[#0284C7] dark:text-[#8B949E] dark:hover:text-[#38BDF8]"
            >
              <Pencil className="h-3 w-3" /> Edit
            </button>
          </div>
          <p className="mt-2.5 text-sm leading-6 text-[#1F2328] dark:text-[#F0F6FC]">
            {profile?.bio?.trim() ||
              profile?.headline?.trim() ||
              'Add your learning goals, target role, and bio in Profile Settings.'}
          </p>
        </section>

        {/* CODING ACTIVITY 9-MONTH HEATMAP */}
        <section className="rounded-2xl border border-[#D0D7DE] bg-white p-5 dark:border-[#2D333B] dark:bg-[#161B22]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">
              Coding Activity
            </h3>
            <span className="text-[11px] text-[#656D76] dark:text-[#8B949E]">
              {heatmap.totalInWindow} submissions · 9 months
            </span>
          </div>

          <div className="mt-3 overflow-x-auto pb-1">
            <div className="inline-flex flex-col gap-1">
              <div className="flex gap-[3px] text-[10px] text-[#656D76] dark:text-[#8B949E]">
                {heatmap.weeks.map((week, idx) => (
                  <span key={idx} className="w-[11px] shrink-0 text-left">
                    {week.monthLabel ?? ''}
                  </span>
                ))}
              </div>
              <div className="flex gap-[3px]">
                {heatmap.weeks.map((week, wIdx) => (
                  <div key={wIdx} className="flex flex-col gap-[3px]">
                    {week.days.map((day) => (
                      <span
                        key={day.key}
                        title={
                          day.future
                            ? ''
                            : `${day.key}: ${day.count} submission${day.count === 1 ? '' : 's'}`
                        }
                        className={`h-[11px] w-[11px] rounded-[2px] ${cellColor(day.count, day.future)} ${
                          day.isToday ? 'ring-1 ring-[#0284C7] dark:ring-[#38BDF8]' : ''
                        }`}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-3 flex items-center gap-1.5 text-[10px] text-[#656D76] dark:text-[#8B949E]">
            <span>Less</span>
            <span className="h-2.5 w-2.5 rounded-[2px] bg-[#EBEDF0] dark:bg-[#1C2128]" />
            <span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-200 dark:bg-emerald-900/70" />
            <span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-400 dark:bg-emerald-700" />
            <span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-500" />
            <span className="h-2.5 w-2.5 rounded-[2px] bg-emerald-700 dark:bg-emerald-400" />
            <span>More</span>
          </div>
        </section>

        {/* PORTFOLIO STUDIO CALLOUT (Matches SkillMeet "Open Studio" dashed box) */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-dashed border-[#D0D7DE] bg-white px-4 py-3.5 dark:border-[#2D333B] dark:bg-[#161B22]">
          <div className="flex items-start gap-2.5 text-xs text-[#656D76] dark:text-[#8B949E]">
            <Rocket className="mt-0.5 h-4 w-4 shrink-0 text-[#0284C7] dark:text-[#38BDF8]" />
            <span>
              Show what you&apos;ve built: add verified projects and credentials to your portfolio.
              <span className="block text-[11px]">Only you can see this note.</span>
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('portfolio')}
            className="rounded-lg border border-[#D0D7DE] bg-[#F6F8FA] px-3 py-1.5 text-xs font-bold text-[#1F2328] hover:border-[#38BDF8] dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-white"
          >
            Open Portfolio
          </button>
        </div>

        {/* YOUR STATS (5-CARD GRID — 100% REAL BACKEND COUNTS) */}
        <section className="rounded-2xl border border-[#D0D7DE] bg-white p-5 dark:border-[#2D333B] dark:bg-[#161B22]">
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">
            Your Stats
          </h3>
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 xl:grid-cols-5">
            {[
              { value: enrollments.length, label: 'Paths', sub: 'enrolled' },
              { value: jobsAppliedCount, label: 'Jobs', sub: 'applied' },
              { value: codeSolvedCount, label: 'Code', sub: 'solved' },
              { value: verifiedSkills.length, label: 'Badges', sub: 'verified' },
              { value: analytics?.mentor.totalSessions ?? 0, label: 'Mentor', sub: 'sessions' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-[#D0D7DE] bg-[#F6F8FA] p-3 dark:border-[#2D333B] dark:bg-[#1C2128]"
              >
                <p className="text-xl font-black text-[#1F2328] dark:text-white">{stat.value}</p>
                <p className="mt-0.5 text-xs font-bold text-[#1F2328] dark:text-[#F0F6FC]">{stat.label}</p>
                <p className="text-[10px] text-[#656D76] dark:text-[#8B949E]">{stat.sub}</p>
              </div>
            ))}
          </div>
        </section>

        {/* VERIFIED SKILLS & LANGUAGES */}
        <section className="rounded-2xl border border-[#D0D7DE] bg-white p-5 dark:border-[#2D333B] dark:bg-[#161B22]">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">
              Skills &amp; Verifications
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('assessments')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0284C7] hover:underline dark:text-[#38BDF8]"
            >
              <Sparkles className="h-3 w-3" /> Take Assessment
            </button>
          </div>

          <div className="mt-3 space-y-3">
            <div>
              <p className="text-xs font-bold text-[#1F2328] dark:text-white">Verified Skill Badges</p>
              {verifiedSkills.length === 0 ? (
                <p className="mt-1 text-xs text-[#656D76] dark:text-[#8B949E]">
                  Complete a CBT skill assessment to earn your first verified badge.
                </p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {verifiedSkills.map((v) => (
                    <span
                      key={v.id}
                      className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400"
                    >
                      ✓ {v.skillName || v.assessmentTitle || v.examCode} ({v.scorePct}%)
                    </span>
                  ))}
                </div>
              )}
            </div>

            {practicedLanguages.length > 0 && (
              <div>
                <p className="text-xs font-bold text-[#1F2328] dark:text-white">Practiced Languages</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {practicedLanguages.map((lang) => (
                    <span
                      key={lang}
                      className="rounded-full border border-[#D0D7DE] bg-[#F6F8FA] px-3 py-1 text-xs font-medium capitalize text-[#1F2328] dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#F0F6FC]"
                    >
                      {lang}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* RIGHT COLUMN: PUBLIC CREDENTIAL URL + SAFETY STATUS (Matches SkillMeet 6.29.27 right column) */}
      <aside className="space-y-4 lg:col-span-3">
        <section className="rounded-2xl border border-[#D0D7DE] bg-white p-4 dark:border-[#2D333B] dark:bg-[#161B22]">
          <h3 className="text-xs font-bold text-[#1F2328] dark:text-white">Public Credential URL</h3>
          {capabilities?.publicPortfolioAllowed && publicVerifyUrl ? (
            <div className="mt-2 space-y-2">
              <p className="break-all font-mono text-[11px] text-[#0284C7] dark:text-[#38BDF8]">
                {publicVerifyUrl}
              </p>
              <button
                type="button"
                onClick={handleCopyUrl}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#D0D7DE] bg-[#F6F8FA] px-3 py-1.5 text-xs font-semibold text-[#1F2328] hover:border-[#38BDF8] dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-white"
              >
                {copiedUrl ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                {copiedUrl ? 'Copied!' : 'Copy Credential Link'}
              </button>
            </div>
          ) : capabilities?.publicPortfolioAllowed ? (
            <div className="mt-2 space-y-2 text-xs text-[#656D76] dark:text-[#8B949E]">
              <p>Create a revocable public verification link in your Portfolio tab to share with employers.</p>
              <button
                type="button"
                onClick={() => onNavigateTab('portfolio')}
                className="w-full rounded-lg bg-[#2EB4F0] px-3 py-1.5 text-xs font-bold text-[#07111A] hover:bg-[#49C2F7]"
              >
                Create Public Link
              </button>
            </div>
          ) : (
            <div className="mt-2 flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] text-amber-900 dark:text-amber-200">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Youth-Safe Lock: Public portfolio links require a verified 18+ Adult Learner profile with Public visibility.
              </span>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-[#D0D7DE] bg-white p-4 dark:border-[#2D333B] dark:bg-[#161B22]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-500" />
            <h3 className="text-xs font-bold text-[#1F2328] dark:text-white">Privacy &amp; Safety</h3>
          </div>
          <dl className="mt-2.5 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#656D76] dark:text-[#8B949E]">Visibility</dt>
              <dd className="font-semibold capitalize text-[#1F2328] dark:text-white">
                {(profile?.profileVisibility ?? 'private').replace(/_/g, ' ')}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#656D76] dark:text-[#8B949E]">Recruitment</dt>
              <dd className="font-semibold text-[#1F2328] dark:text-white">
                {capabilities?.recruitmentActive ? 'Enabled (18+)' : 'Locked'}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-[#656D76] dark:text-[#8B949E]">Guardian Consent</dt>
              <dd className="font-semibold capitalize text-[#1F2328] dark:text-white">
                {(profile?.guardianConsentStatus ?? 'not_required').replace(/_/g, ' ')}
              </dd>
            </div>
          </dl>
          <button
            type="button"
            onClick={onEditSettings}
            className="mt-3 w-full rounded-lg border border-[#D0D7DE] bg-[#F6F8FA] px-3 py-1.5 text-xs font-semibold text-[#1F2328] hover:border-[#38BDF8] dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-white"
          >
            Manage Safety &amp; Consent
          </button>
        </section>
      </aside>
    </div>
  );
}
