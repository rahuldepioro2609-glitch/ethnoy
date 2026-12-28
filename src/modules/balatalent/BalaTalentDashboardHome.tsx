import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Bot,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Code2,
  FileText,
  Flame,
  Lock,
  Mic,
  Play,
  ShieldCheck,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type {
  BalaTalentCapabilities,
  BalaTalentCodeSubmission,
  BalaTalentCodingChallenge,
  BalaTalentCredentialToken,
  BalaTalentEnrollmentWithPath,
  BalaTalentJobPostingWithMyApplication,
  BalaTalentLearningPathWithEnrollment,
  BalaTalentPlacementDrive,
  BalaTalentProfile,
  BalaTalentSkillVerification,
  LearnerAnalyticsSummary,
  LearnerSkillAssessmentItem,
} from './api';

export interface BalaTalentDashboardHomeProps {
  userName: string;
  profile: BalaTalentProfile | null;
  capabilities: BalaTalentCapabilities | null;
  analytics: LearnerAnalyticsSummary | null;
  paths: BalaTalentLearningPathWithEnrollment[];
  enrollments: BalaTalentEnrollmentWithPath[];
  challenges: BalaTalentCodingChallenge[];
  submissions: BalaTalentCodeSubmission[];
  assessments: LearnerSkillAssessmentItem[];
  verifications: BalaTalentSkillVerification[];
  credentialTokens: BalaTalentCredentialToken[];
  jobs: BalaTalentJobPostingWithMyApplication[];
  drives: BalaTalentPlacementDrive[];
  loading: boolean;
  onNavigateTab: (tab: string) => void;
}

type RecTab = 'courses' | 'practice' | 'jobs' | 'internships' | 'assessments';

function getFirstName(name: string): string {
  const first = name.trim().split(/\s+/)[0];
  return first || 'Learner';
}

function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function toDayKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function computeCodingStreak(submissions: BalaTalentCodeSubmission[]) {
  const activeDays = new Set<string>();
  for (const sub of submissions) {
    const dt = new Date(sub.submittedAt || sub.createdAt);
    if (Number.isFinite(dt.getTime())) {
      activeDays.add(toDayKey(dt));
    }
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  let currentStreak = 0;
  const cursor = new Date(today);
  if (!activeDays.has(toDayKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (activeDays.has(toDayKey(cursor))) {
    currentStreak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  const sorted = Array.from(activeDays).sort();
  let longestStreak = 0;
  let run = 0;
  let prevMs: number | null = null;
  for (const day of sorted) {
    const ms = Date.parse(`${day}T00:00:00`);
    if (prevMs !== null && Math.round((ms - prevMs) / 86400000) === 1) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prevMs = ms;
  }

  const dayOfWeek = today.getDay();
  const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(today);
  monday.setDate(today.getDate() + diffToMon);
  const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const week = labels.map((label, idx) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + idx);
    return {
      label,
      active: activeDays.has(toDayKey(d)),
    };
  });

  return { currentStreak, longestStreak, week, totalActiveDays: activeDays.size };
}

function CircularProgressRing({ value }: { value: number }) {
  const pct = clampPct(value);
  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (pct / 100) * circumference;
  return (
    <div className="relative grid h-28 w-28 shrink-0 place-items-center">
      <svg className="h-28 w-28 -rotate-90" viewBox="0 0 108 108" aria-hidden="true">
        <circle
          cx="54"
          cy="54"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="8"
          className="text-zinc-200 dark:text-[#2A2D36]"
        />
        <circle
          cx="54"
          cy="54"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="text-zinc-950 transition-all duration-500 dark:text-white"
        />
      </svg>
      <div className="absolute text-center">
        <p className="text-xl font-black text-zinc-950 dark:text-white">{pct}%</p>
        <p className="text-[10px] font-semibold uppercase tracking-wide text-zinc-500 dark:text-zinc-400">Overall</p>
      </div>
    </div>
  );
}

export function BalaTalentDashboardHome({
  userName,
  profile,
  capabilities,
  analytics,
  paths,
  enrollments,
  challenges,
  submissions,
  assessments,
  verifications,
  credentialTokens,
  jobs,
  drives,
  loading,
  onNavigateTab,
}: BalaTalentDashboardHomeProps) {
  const [recTab, setRecTab] = useState<RecTab>('courses');
  const firstName = getFirstName(userName);
  const recruitmentActive = Boolean(capabilities?.recruitmentActive);

  const setupChecks = useMemo(() => {
    const items = [
      Boolean(profile?.headline.trim()),
      profile?.ageBand !== undefined && profile.ageBand !== 'unknown',
      enrollments.length > 0,
      submissions.length > 0,
      verifications.length > 0 || (analytics?.portfolio.activeProjects ?? 0) > 0,
    ];
    const done = items.filter(Boolean).length;
    return { done, total: items.length, pct: Math.round((done / items.length) * 100) };
  }, [profile, enrollments.length, submissions.length, verifications.length, analytics?.portfolio.activeProjects]);

  const learningPct = useMemo(() => {
    if (analytics?.learning.averageProgressPct !== null && analytics?.learning.averageProgressPct !== undefined) {
      return clampPct(analytics.learning.averageProgressPct);
    }
    if (enrollments.length === 0) return 0;
    const sum = enrollments.reduce((acc, e) => acc + e.progressPct, 0);
    return clampPct(sum / enrollments.length);
  }, [analytics?.learning.averageProgressPct, enrollments]);

  const codingPct = useMemo(() => {
    if (challenges.length === 0) return 0;
    const solvedIds = new Set(
      submissions.filter((s) => s.status === 'passed').map((s) => s.challengeId),
    );
    return clampPct((solvedIds.size / challenges.length) * 100);
  }, [challenges.length, submissions]);

  const assessmentPct = useMemo(() => {
    if (assessments.length === 0) return 0;
    const verifiedCount = verifications.filter((v) => v.status === 'verified').length;
    return clampPct((verifiedCount / assessments.length) * 100);
  }, [assessments.length, verifications]);

  const projectsPct = useMemo(() => {
    const activeProjects = analytics?.portfolio.activeProjects ?? 0;
    return clampPct((activeProjects / 3) * 100);
  }, [analytics?.portfolio.activeProjects]);

  const overallPct = clampPct((learningPct + codingPct + assessmentPct + projectsPct) / 4);

  const activeEnrollment = useMemo(() => {
    const sorted = [...enrollments].sort((a, b) =>
      Date.parse(b.lastActivityAt || b.updatedAt) - Date.parse(a.lastActivityAt || a.updatedAt),
    );
    return sorted[0] ?? null;
  }, [enrollments]);

  const streak = useMemo(() => computeCodingStreak(submissions), [submissions]);

  const activeTokens = useMemo(
    () => credentialTokens.filter((t) => t.status === 'active'),
    [credentialTokens],
  );
  const verifiedBadges = useMemo(
    () => verifications.filter((v) => v.status === 'verified'),
    [verifications],
  );

  const quickCards = [
    {
      id: 'learning',
      title: 'Learning Paths',
      subtitle: `${paths.length} structured ${paths.length === 1 ? 'track' : 'tracks'}`,
      icon: BookOpen,
    },
    {
      id: 'coding',
      title: 'Coding Practice',
      subtitle: `${challenges.length} live ${challenges.length === 1 ? 'problem' : 'problems'}`,
      icon: Code2,
    },
    {
      id: 'mentor',
      title: 'AI Mentor',
      subtitle: 'Live guidance',
      icon: Bot,
    },
    {
      id: 'jobs',
      title: 'Jobs & Internships',
      subtitle: recruitmentActive ? `${jobs.length} open ${jobs.length === 1 ? 'role' : 'roles'}` : '18+ opt-in required',
      icon: Briefcase,
    },
    {
      id: 'resume',
      title: 'Resume Builder',
      subtitle: 'Structured JSON export',
      icon: FileText,
    },
    {
      id: 'interviews',
      title: 'Interview Studio',
      subtitle: 'Rubric-guided prep',
      icon: Mic,
    },
  ];

  const internships = useMemo(
    () => jobs.filter((j) => j.jobType === 'internship' || j.jobType === 'apprenticeship'),
    [jobs],
  );

  return (
    <div className="space-y-4">
      {/* CLEAN MONOCHROME HERO CARD */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-5 sm:p-6 dark:border-[#2A2D36] dark:bg-[#16181D]">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-[11px] font-semibold text-zinc-700 dark:border-[#2A2D36] dark:bg-[#1E2028] dark:text-zinc-300">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              {recruitmentActive ? '18+ Career Mode Active' : 'Youth-Safe Learning Mode'}
            </div>
            <h1 className="mt-3 text-2xl font-black tracking-tight text-zinc-950 sm:text-3xl dark:text-white">
              Welcome back, {firstName}
            </h1>
            <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-400">
              Continue learning, practice coding, and build verified skills with BalaTalent.ai.
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onNavigateTab('learning')}
                className="inline-flex items-center gap-2 rounded-xl bg-zinc-950 px-5 py-2.5 text-xs font-bold text-white transition hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                {activeEnrollment ? 'Resume Learning' : 'Browse Learning Paths'}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('mentor')}
                className="inline-flex items-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-xs font-bold text-zinc-900 transition hover:bg-zinc-50 dark:border-[#2A2D36] dark:bg-[#1E2028] dark:text-zinc-100 dark:hover:bg-[#262933]"
              >
                <Sparkles className="h-3.5 w-3.5" /> Ask AI Mentor
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 text-xs font-semibold text-zinc-700 sm:min-w-[230px] dark:border-[#2A2D36] dark:bg-[#1E2028] dark:text-zinc-300">
            {['Learn', 'Practice', 'Build', recruitmentActive ? 'Get Hired' : 'Career Prep'].map((item) => (
              <div key={item} className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-zinc-950 dark:text-white" />
                <span>{item}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* COMPACT SETUP PROGRESS BAR */}
      {setupChecks.pct < 100 && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200 bg-white px-4 py-3 dark:border-[#2A2D36] dark:bg-[#16181D]">
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-zinc-950 dark:text-white">
                Workspace Setup ({setupChecks.done}/{setupChecks.total} steps complete)
              </span>
              <span className="font-bold text-zinc-700 dark:text-zinc-300">{setupChecks.pct}%</span>
            </div>
            <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-[#2A2D36]">
              <div
                className="h-full rounded-full bg-zinc-950 transition-all duration-300 dark:bg-white"
                style={{ width: `${setupChecks.pct}%` }}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('profile')}
            className="shrink-0 rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs font-semibold text-zinc-900 hover:bg-zinc-100 dark:border-[#2A2D36] dark:bg-[#1E2028] dark:text-white dark:hover:bg-[#262933]"
          >
            Complete Profile
          </button>
        </section>
      )}

      {/* 6 QUICK-ACCESS MODULE CARDS */}
      <section aria-label="Quick access modules" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {quickCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => onNavigateTab(card.id)}
              className="group flex flex-col items-start rounded-2xl border border-zinc-200 bg-white p-3.5 text-left transition hover:border-zinc-400 dark:border-[#2A2D36] dark:bg-[#16181D] dark:hover:border-zinc-500"
            >
              <span className="grid h-8 w-8 place-items-center rounded-lg border border-zinc-200 bg-zinc-50 text-zinc-900 dark:border-[#2A2D36] dark:bg-[#1E2028] dark:text-zinc-100">
                <Icon className="h-4 w-4" />
              </span>
              <span className="mt-2.5 text-xs font-bold text-zinc-950 dark:text-white">{card.title}</span>
              <span className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">{card.subtitle}</span>
            </button>
          );
        })}
      </section>

      {/* MIDDLE ROW: LEARNING PROGRESS + CONTINUE LEARNING + UPCOMING */}
      <div className="grid gap-4 lg:grid-cols-12">
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 lg:col-span-5 dark:border-[#2A2D36] dark:bg-[#16181D]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-zinc-950 dark:text-white">My Learning Progress</h2>
            <button
              type="button"
              onClick={() => onNavigateTab('analytics')}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
            >
              Details <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row">
            <CircularProgressRing value={overallPct} />
            <div className="w-full space-y-2.5 text-xs">
              {[
                { label: 'Learning', pct: learningPct },
                { label: 'Coding', pct: codingPct },
                { label: 'Assessments', pct: assessmentPct },
                { label: 'Projects (of 3)', pct: projectsPct },
              ].map((bar) => (
                <div key={bar.label}>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-zinc-700 dark:text-zinc-300">{bar.label}</span>
                    <span className="font-bold text-zinc-950 dark:text-white">{bar.pct}%</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-[#2A2D36]">
                    <div
                      className="h-full rounded-full bg-zinc-950 dark:bg-white"
                      style={{ width: `${bar.pct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="flex flex-col rounded-2xl border border-zinc-200 bg-white p-5 lg:col-span-4 dark:border-[#2A2D36] dark:bg-[#16181D]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-zinc-950 dark:text-white">Continue Learning</h2>
            <button
              type="button"
              onClick={() => onNavigateTab('learning')}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
            >
              All <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          {loading && !activeEnrollment ? (
            <p className="mt-4 text-xs text-zinc-500 dark:text-zinc-400">Loading your active learning path…</p>
          ) : activeEnrollment ? (
            <div className="mt-4 flex flex-1 flex-col justify-between rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-[#2A2D36] dark:bg-[#1E2028]">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                  {activeEnrollment.path.track.replace(/_/g, ' ')}
                </p>
                <h3 className="mt-1 text-sm font-bold text-zinc-950 dark:text-white">
                  {activeEnrollment.path.title}
                </h3>
                <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                  {activeEnrollment.path.difficulty} · {activeEnrollment.path.estimatedHours} hrs
                </p>
                <div className="mt-3 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-200 dark:bg-[#2A2D36]">
                    <div
                      className="h-full rounded-full bg-zinc-950 dark:bg-white"
                      style={{ width: `${clampPct(activeEnrollment.progressPct)}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-bold text-zinc-950 dark:text-white">
                    {clampPct(activeEnrollment.progressPct)}%
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab('learning')}
                className="mt-4 inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-zinc-950 px-4 py-2 text-xs font-bold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                <Play className="h-3.5 w-3.5" /> Continue
              </button>
            </div>
          ) : (
            <div className="mt-4 flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-zinc-200 bg-zinc-50 p-5 text-center dark:border-[#2A2D36] dark:bg-[#0D0E12]">
              <BookOpen className="h-6 w-6 text-zinc-400 dark:text-zinc-500" />
              <p className="mt-2 text-xs font-semibold text-zinc-900 dark:text-zinc-200">No active enrollments yet</p>
              <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                Pick a published track to start tracking real progress.
              </p>
              <button
                type="button"
                onClick={() => onNavigateTab('learning')}
                className="mt-3 rounded-lg bg-zinc-950 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
              >
                Explore Paths
              </button>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-5 lg:col-span-3 dark:border-[#2A2D36] dark:bg-[#16181D]">
          <h2 className="text-sm font-bold text-zinc-950 dark:text-white">Upcoming</h2>
          <div className="mt-3 space-y-2">
            {drives.slice(0, 2).map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => onNavigateTab('drives')}
                className="flex w-full items-start gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-left transition hover:border-zinc-400 dark:border-[#2A2D36] dark:bg-[#1E2028] dark:hover:border-zinc-500"
              >
                <CalendarClock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-700 dark:text-zinc-300" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-zinc-950 dark:text-white">{d.title}</p>
                  <p className="truncate text-[10px] text-zinc-500 dark:text-zinc-400">{d.organizationName}</p>
                </div>
              </button>
            ))}
            {assessments.slice(0, drives.length > 0 ? 1 : 2).map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => onNavigateTab('assessments')}
                className="flex w-full items-start gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-left transition hover:border-zinc-400 dark:border-[#2A2D36] dark:bg-[#1E2028] dark:hover:border-zinc-500"
              >
                <ClipboardCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-700 dark:text-zinc-300" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-zinc-950 dark:text-white">{a.title}</p>
                  <p className="truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                    Pass target: {a.passingPercentage}%
                  </p>
                </div>
              </button>
            ))}
            {recruitmentActive && jobs.slice(0, 1).map((j) => (
              <button
                key={j.id}
                type="button"
                onClick={() => onNavigateTab('jobs')}
                className="flex w-full items-start gap-2.5 rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-left transition hover:border-zinc-400 dark:border-[#2A2D36] dark:bg-[#1E2028] dark:hover:border-zinc-500"
              >
                <Briefcase className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-700 dark:text-zinc-300" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-zinc-950 dark:text-white">{j.title}</p>
                  <p className="truncate text-[10px] text-zinc-500 dark:text-zinc-400">{j.organizationName}</p>
                </div>
              </button>
            ))}
            {drives.length === 0 && assessments.length === 0 && (!recruitmentActive || jobs.length === 0) && (
              <p className="rounded-xl border border-dashed border-zinc-200 bg-zinc-50 p-3 text-center text-[11px] text-zinc-500 dark:border-[#2A2D36] dark:bg-[#0D0E12] dark:text-zinc-400">
                No upcoming drives or assessments published yet.
              </p>
            )}
          </div>
        </section>
      </div>

      {/* LOWER ROW: SKILL PATHS + CODING STREAK + BADGES */}
      <div className="grid gap-4 lg:grid-cols-12">
        <section className="rounded-2xl border border-zinc-200 bg-white p-5 lg:col-span-5 dark:border-[#2A2D36] dark:bg-[#16181D]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-zinc-950 dark:text-white">
              My Skill Paths <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400">({enrollments.length})</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('learning')}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
            >
              View All <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          {enrollments.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-zinc-200 bg-zinc-50 p-4 text-center text-xs text-zinc-500 dark:border-[#2A2D36] dark:bg-[#0D0E12] dark:text-zinc-400">
              Enroll in a learning path to track progress here.
            </p>
          ) : (
            <div className="mt-3 space-y-2.5">
              {enrollments.slice(0, 3).map((en) => (
                <button
                  key={en.id}
                  type="button"
                  onClick={() => onNavigateTab('learning')}
                  className="w-full rounded-xl border border-zinc-200 bg-zinc-50 p-3 text-left transition hover:border-zinc-400 dark:border-[#2A2D36] dark:bg-[#1E2028] dark:hover:border-zinc-500"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-zinc-950 dark:text-white">{en.path.title}</span>
                    <span className="text-[11px] font-bold text-zinc-950 dark:text-white">
                      {clampPct(en.progressPct)}%
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                    {en.path.difficulty} · {en.path.estimatedHours} hrs
                  </p>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200 dark:bg-[#2A2D36]">
                    <div
                      className="h-full rounded-full bg-zinc-950 dark:bg-white"
                      style={{ width: `${clampPct(en.progressPct)}%` }}
                    />
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-5 lg:col-span-3 dark:border-[#2A2D36] dark:bg-[#16181D]">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-zinc-900 dark:text-white" />
            <h2 className="text-sm font-bold text-zinc-950 dark:text-white">Coding Streak</h2>
          </div>
          <p className="mt-2 text-2xl font-black text-zinc-950 dark:text-white">
            {streak.currentStreak} <span className="text-xs font-normal text-zinc-500 dark:text-zinc-400">days</span>
          </p>
          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
            Longest: {streak.longestStreak} · Active: {streak.totalActiveDays}
          </p>
          <div className="mt-4 grid grid-cols-7 gap-1 text-center">
            {streak.week.map((day) => (
              <div key={day.label} className="flex flex-col items-center gap-1">
                <span
                  className={`grid h-7 w-7 place-items-center rounded-full text-[11px] font-bold ${
                    day.active
                      ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                      : 'border border-zinc-200 bg-zinc-50 text-zinc-400 dark:border-[#2A2D36] dark:bg-[#1E2028] dark:text-zinc-500'
                  }`}
                  title={day.active ? `${day.label}: submission recorded` : `${day.label}: no submission`}
                >
                  {day.active ? '✓' : '·'}
                </span>
                <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">{day.label}</span>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-2xl border border-zinc-200 bg-white p-5 lg:col-span-4 dark:border-[#2A2D36] dark:bg-[#16181D]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-zinc-950 dark:text-white">Badges &amp; Certificates</h2>
            <button
              type="button"
              onClick={() => onNavigateTab('certificates')}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white"
            >
              All <ArrowRight className="h-3 w-3" />
            </button>
          </div>
          {verifiedBadges.length === 0 && activeTokens.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-zinc-200 bg-zinc-50 p-4 text-center dark:border-[#2A2D36] dark:bg-[#0D0E12]">
              <Trophy className="mx-auto h-5 w-5 text-zinc-400 dark:text-zinc-500" />
              <p className="mt-1.5 text-xs font-semibold text-zinc-900 dark:text-zinc-200">No verified badges yet</p>
              <p className="mt-0.5 text-[11px] text-zinc-500 dark:text-zinc-400">
                Complete a skill assessment to earn your first verified badge.
              </p>
            </div>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-2.5">
              {verifiedBadges.slice(0, 3).map((b) => (
                <div
                  key={b.id}
                  className="rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-center dark:border-[#2A2D36] dark:bg-[#1E2028]"
                >
                  <Award className="mx-auto h-4 w-4 text-zinc-900 dark:text-white" />
                  <p className="mt-1 truncate text-[11px] font-bold text-zinc-950 dark:text-white">
                    {b.skillName || b.assessmentTitle || b.examCode}
                  </p>
                  <p className="text-[10px] text-zinc-500 dark:text-zinc-400">{b.scorePct}% verified</p>
                </div>
              ))}
              {activeTokens.slice(0, 1).map((tok) => (
                <div
                  key={tok.id}
                  className="rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 text-center dark:border-[#2A2D36] dark:bg-[#1E2028]"
                >
                  <ShieldCheck className="mx-auto h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <p className="mt-1 truncate text-[11px] font-bold text-zinc-950 dark:text-white">{tok.label}</p>
                  <p className="text-[10px] text-zinc-500 dark:text-zinc-400">Public link active</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* RECOMMENDED FOR YOU — SKILLMEET CLEAN FEED CARDS */}
      <section className="rounded-2xl border border-zinc-200 bg-white p-5 dark:border-[#2A2D36] dark:bg-[#16181D]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-zinc-950 dark:text-white">Recommended for You</h2>
          <div className="flex flex-wrap gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 p-1 dark:border-[#2A2D36] dark:bg-[#0D0E12]">
            {(
              [
                ['courses', 'Courses'],
                ['practice', 'Practice'],
                ['jobs', 'Jobs'],
                ['internships', 'Internships'],
                ['assessments', 'Assessments'],
              ] as Array<[RecTab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setRecTab(id)}
                className={`rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                  recTab === id
                    ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                    : 'text-zinc-600 hover:text-zinc-950 dark:text-zinc-400 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4">
          {recTab === 'courses' && (
            paths.length === 0 ? (
              <p className="rounded-xl border border-dashed border-zinc-200 p-4 text-center text-xs text-zinc-500 dark:border-[#2A2D36] dark:text-zinc-400">
                No published learning paths available yet.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {paths.slice(0, 4).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onNavigateTab('learning')}
                    className="flex flex-col justify-between rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-left transition hover:border-zinc-400 dark:border-[#2A2D36] dark:bg-[#1E2028] dark:hover:border-zinc-500"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 text-[10px] font-semibold uppercase text-zinc-600 dark:border-[#2A2D36] dark:bg-[#16181D] dark:text-zinc-300">
                          {p.track.replace(/_/g, ' ')}
                        </span>
                        <span className="text-[10px] font-medium text-zinc-500 dark:text-zinc-400">
                          {p.estimatedHours} hrs
                        </span>
                      </div>
                      <h3 className="mt-2.5 text-sm font-bold text-zinc-950 dark:text-white">{p.title}</h3>
                      <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">{p.difficulty}</p>
                    </div>
                    <span className="mt-3 inline-flex items-center gap-1 text-[11px] font-semibold text-zinc-900 dark:text-white">
                      Open Path <ArrowRight className="h-3 w-3" />
                    </span>
                  </button>
                ))}
              </div>
            )
          )}

          {recTab === 'practice' && (
            challenges.length === 0 ? (
              <p className="rounded-xl border border-dashed border-zinc-200 p-4 text-center text-xs text-zinc-500 dark:border-[#2A2D36] dark:text-zinc-400">
                No published coding challenges available yet.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {challenges.slice(0, 4).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onNavigateTab('coding')}
                    className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-left transition hover:border-zinc-400 dark:border-[#2A2D36] dark:bg-[#1E2028] dark:hover:border-zinc-500"
                  >
                    <span className="rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 text-[10px] font-semibold uppercase text-zinc-700 dark:border-[#2A2D36] dark:bg-[#16181D] dark:text-zinc-300">
                      {c.difficulty}
                    </span>
                    <h3 className="mt-2 text-sm font-bold text-zinc-950 dark:text-white">{c.title}</h3>
                    <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                      {c.allowedLanguages.join(' · ')}
                    </p>
                  </button>
                ))}
              </div>
            )
          )}

          {(recTab === 'jobs' || recTab === 'internships') && (
            !recruitmentActive ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-xs text-zinc-700 dark:border-[#2A2D36] dark:bg-[#1E2028] dark:text-zinc-300">
                <div className="flex items-center gap-2">
                  <Lock className="h-4 w-4 shrink-0 text-zinc-500" />
                  <span>
                    Jobs and internships require a verified 18+ Adult Learner profile with recruitment opt-in enabled.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateTab('profile')}
                  className="rounded-lg bg-zinc-950 px-3 py-1.5 text-[11px] font-bold text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950 dark:hover:bg-zinc-200"
                >
                  Open Privacy Settings
                </button>
              </div>
            ) : (recTab === 'jobs' ? jobs : internships).length === 0 ? (
              <p className="rounded-xl border border-dashed border-zinc-200 p-4 text-center text-xs text-zinc-500 dark:border-[#2A2D36] dark:text-zinc-400">
                No published {recTab} available right now.
              </p>
            ) : (
              <div className="space-y-2.5">
                {(recTab === 'jobs' ? jobs : internships).slice(0, 4).map((j) => (
                  <button
                    key={j.id}
                    type="button"
                    onClick={() => onNavigateTab('jobs')}
                    className="flex w-full flex-col justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-left transition hover:border-zinc-400 sm:flex-row sm:items-center dark:border-[#2A2D36] dark:bg-[#1E2028] dark:hover:border-zinc-500"
                  >
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-zinc-950 dark:text-white">{j.title}</h3>
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                          ✓ Verified source
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">{j.organizationName}</p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <span className="rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 text-[10px] font-medium text-zinc-700 dark:border-[#2A2D36] dark:bg-[#16181D] dark:text-zinc-300">
                          {j.workMode}
                        </span>
                        <span className="rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 text-[10px] font-medium text-zinc-700 dark:border-[#2A2D36] dark:bg-[#16181D] dark:text-zinc-300">
                          {j.jobType.replace(/_/g, ' ')}
                        </span>
                      </div>
                    </div>
                    <span className="inline-flex shrink-0 items-center justify-center rounded-lg bg-zinc-950 px-3.5 py-1.5 text-xs font-bold text-white dark:bg-white dark:text-zinc-950">
                      View Role ↗
                    </span>
                  </button>
                ))}
              </div>
            )
          )}

          {recTab === 'assessments' && (
            assessments.length === 0 ? (
              <p className="rounded-xl border border-dashed border-zinc-200 p-4 text-center text-xs text-zinc-500 dark:border-[#2A2D36] dark:text-zinc-400">
                No published skill assessments available yet.
              </p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {assessments.slice(0, 4).map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => onNavigateTab('assessments')}
                    className="rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-left transition hover:border-zinc-400 dark:border-[#2A2D36] dark:bg-[#1E2028] dark:hover:border-zinc-500"
                  >
                    <span className="rounded-full border border-zinc-200 bg-white px-2.5 py-0.5 text-[10px] font-semibold uppercase text-zinc-700 dark:border-[#2A2D36] dark:bg-[#16181D] dark:text-zinc-300">
                      {a.examCode}
                    </span>
                    <h3 className="mt-2 text-sm font-bold text-zinc-950 dark:text-white">{a.title}</h3>
                    <p className="mt-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                      Pass target: {a.passingPercentage}%
                    </p>
                  </button>
                ))}
              </div>
            )
          )}
        </div>
      </section>
    </div>
  );
}
