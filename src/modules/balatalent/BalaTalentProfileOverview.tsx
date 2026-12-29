import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Award,
  BookOpen,
  Bookmark,
  Briefcase,
  Check,
  ChevronRight,
  Code2,
  Copy,
  FileCheck2,
  FileText,
  Lock,
  Pencil,
  Rocket,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
} from 'lucide-react';
import type {
  BalaTalentCapabilities,
  BalaTalentCodeSubmission,
  BalaTalentCodingChallenge,
  BalaTalentCredentialToken,
  BalaTalentEnrollmentWithPath,
  BalaTalentJobPostingWithMyApplication,
  BalaTalentLearningPathWithEnrollment,
  BalaTalentProfile,
  BalaTalentSkillVerification,
  LearnerAnalyticsSummary,
  LearnerSkillAssessmentItem,
} from './api';

export type ProfileOverviewSection = 'overview' | 'saved' | 'applications' | 'paths';

export interface BalaTalentProfileOverviewProps {
  userName: string;
  userId: string;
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
  savedItemIds: string[];
  initialSection?: ProfileOverviewSection;
  onToggleSaveItem: (itemId: string) => void;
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
  paths,
  enrollments,
  challenges,
  submissions,
  assessments,
  verifications,
  credentialTokens,
  jobs,
  savedItemIds,
  initialSection = 'overview',
  onToggleSaveItem,
  onEditSettings,
  onNavigateTab,
}: BalaTalentProfileOverviewProps) {
  const [section, setSection] = useState<ProfileOverviewSection>(initialSection);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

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

  const appliedJobs = useMemo(
    () => jobs.filter((j) => Boolean(j.myApplicationStatus)),
    [jobs],
  );

  const jobsAppliedCount = useMemo(() => {
    if (analytics?.jobApplications?.eligible) {
      return analytics.jobApplications.total;
    }
    return appliedJobs.length;
  }, [analytics, appliedJobs.length]);

  const codeSolvedCount = useMemo(() => {
    const solvedIds = new Set(
      submissions.filter((s) => s.status === 'passed').map((s) => s.challengeId),
    );
    return solvedIds.size;
  }, [submissions]);

  // Resolve real bookmarked items across live backend entities
  const savedItems = useMemo(() => {
    const savedSet = new Set(savedItemIds);
    const resolved: Array<{
      id: string;
      kindLabel: string;
      title: string;
      org: string;
      tab: string;
    }> = [];
    for (const j of jobs) {
      const key = `job-${j.id}`;
      if (savedSet.has(key)) {
        resolved.push({ id: key, kindLabel: 'Job', title: j.title, org: j.organizationName, tab: 'jobs' });
      }
    }
    for (const p of paths) {
      const key = `path-${p.id}`;
      if (savedSet.has(key)) {
        resolved.push({ id: key, kindLabel: 'Path', title: p.title, org: p.track.replace(/_/g, ' '), tab: 'learning' });
      }
    }
    for (const c of challenges) {
      const key = `code-${c.id}`;
      if (savedSet.has(key)) {
        resolved.push({ id: key, kindLabel: 'Code', title: c.title, org: `${c.difficulty} challenge`, tab: 'coding' });
      }
    }
    for (const a of assessments) {
      const key = `assessment-${a.id}`;
      if (savedSet.has(key)) {
        resolved.push({ id: key, kindLabel: 'Test', title: a.title, org: a.skillName || a.examCode, tab: 'assessments' });
      }
    }
    return resolved;
  }, [savedItemIds, jobs, paths, challenges, assessments]);

  const cellColor = (count: number, future: boolean) => {
    if (future) return 'bg-transparent';
    if (count === 0) return 'bg-[#EBEDF0] dark:bg-[#1C2128]';
    if (count === 1) return 'bg-emerald-200 dark:bg-emerald-900/70';
    if (count === 2) return 'bg-emerald-400 dark:bg-emerald-700';
    if (count <= 4) return 'bg-emerald-500 dark:bg-emerald-500';
    return 'bg-emerald-700 dark:bg-emerald-400';
  };

  const breadcrumb =
    section === 'saved'
      ? ['Careers', 'Saved Items']
      : section === 'applications'
        ? ['Careers', 'Applications']
        : section === 'paths'
          ? ['Activity', 'Enrolled Paths']
          : ['Profile', 'Overview'];

  const navBtnClass = (active: boolean) =>
    `flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
      active
        ? 'bg-[#38BDF8]/15 font-semibold text-[#0284C7] dark:text-[#38BDF8]'
        : 'text-[#1F2328] hover:bg-black/5 dark:text-[#C9D1D9] dark:hover:bg-white/5'
    }`;

  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* LEFT PROFILE CARD + SKILLMEET SIDEBAR NAV (Matches 6.29.18 & 6.29.27) */}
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
                Profile
              </button>
            </div>
          </div>
        </div>

        {/* Grouped Profile Sidebar Links (Exact SkillMeet 6.29.18 structure) */}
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
              onClick={() => setSection('overview')}
              className={navBtnClass(section === 'overview')}
            >
              <span className="inline-flex items-center gap-2">
                <User className="h-3.5 w-3.5" /> Overview
              </span>
              {section === 'overview' && <ChevronRight className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={onEditSettings}
              className={navBtnClass(false)}
            >
              <span className="inline-flex items-center gap-2">
                <FileCheck2 className="h-3.5 w-3.5 text-[#8B949E]" /> Settings &amp; Consent
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('resume')}
              className={navBtnClass(false)}
            >
              <span className="inline-flex items-center gap-2">
                <FileText className="h-3.5 w-3.5 text-[#8B949E]" /> Resume
              </span>
            </button>
          </div>

          <p className="mt-4 px-2 text-[10px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">
            Careers
          </p>
          <div className="mt-1.5 space-y-0.5">
            <button
              type="button"
              onClick={() => setSection('applications')}
              className={navBtnClass(section === 'applications')}
            >
              <span className="inline-flex items-center gap-2">
                <Briefcase className="h-3.5 w-3.5" /> Applications
              </span>
              {section === 'applications' && <ChevronRight className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setSection('saved')}
              className={navBtnClass(section === 'saved')}
            >
              <span className="inline-flex items-center gap-2">
                <Bookmark className="h-3.5 w-3.5" /> Saved Items
                {savedItems.length > 0 && (
                  <span className="rounded-full bg-[#38BDF8]/20 px-1.5 py-0.5 text-[10px] font-bold">
                    {savedItems.length}
                  </span>
                )}
              </span>
              {section === 'saved' && <ChevronRight className="h-3.5 w-3.5" />}
            </button>
          </div>

          <p className="mt-4 px-2 text-[10px] font-bold uppercase tracking-wider text-[#656D76] dark:text-[#8B949E]">
            Activity
          </p>
          <div className="mt-1.5 space-y-0.5">
            <button
              type="button"
              onClick={() => setSection('paths')}
              className={navBtnClass(section === 'paths')}
            >
              <span className="inline-flex items-center gap-2">
                <BookOpen className="h-3.5 w-3.5" /> Enrolled Paths
              </span>
              {section === 'paths' && <ChevronRight className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('portfolio')}
              className={navBtnClass(false)}
            >
              <span className="inline-flex items-center gap-2">
                <Award className="h-3.5 w-3.5 text-[#8B949E]" /> Portfolio &amp; Badges
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('coding')}
              className={navBtnClass(false)}
            >
              <span className="inline-flex items-center gap-2">
                <Code2 className="h-3.5 w-3.5 text-[#8B949E]" /> Coding Lab
              </span>
            </button>
          </div>
        </nav>
      </aside>

      {/* RIGHT CONTENT AREA */}
      {section !== 'overview' ? (
        <div className="min-w-0 space-y-4 lg:col-span-9">
          {/* Exact SkillMeet 6.29.18 Breadcrumb */}
          <p className="flex items-center gap-1.5 text-xs text-[#656D76] dark:text-[#8B949E]">
            <span>{breadcrumb[0]}</span>
            <ChevronRight className="h-3.5 w-3.5" />
            <strong className="font-semibold text-[#1F2328] dark:text-white">{breadcrumb[1]}</strong>
          </p>

          {/* SAVED ITEMS (Exact SkillMeet 6.29.18 Saved Jobs view) */}
          {section === 'saved' && (
            savedItems.length === 0 ? (
              <section className="rounded-2xl border border-[#D0D7DE] bg-white px-6 py-16 text-center dark:border-[#2D333B] dark:bg-[#161B22]">
                <h3 className="text-base font-bold text-[#1F2328] dark:text-white">No saved items yet</h3>
                <p className="mt-1.5 text-xs text-[#656D76] dark:text-[#8B949E]">
                  Click the save button on any job, learning path, coding problem, or test to bookmark it here.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateTab('dashboard')}
                  className="mt-5 rounded-lg bg-[#2EB4F0] px-5 py-2 text-xs font-bold text-[#07111A] hover:bg-[#49C2F7]"
                >
                  Go to Feed
                </button>
              </section>
            ) : (
              <div className="space-y-2.5">
                {savedItems.map((item) => (
                  <article
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D0D7DE] bg-white p-4 dark:border-[#2D333B] dark:bg-[#161B22]"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="rounded-full bg-[#38BDF8]/15 px-2 py-0.5 text-[10px] font-bold text-[#0284C7] dark:text-[#38BDF8]">
                          {item.kindLabel}
                        </span>
                        <h3 className="truncate text-sm font-bold text-[#1F2328] dark:text-white">
                          {item.title}
                        </h3>
                      </div>
                      <p className="mt-0.5 text-xs text-[#656D76] dark:text-[#8B949E]">{item.org}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onNavigateTab(item.tab)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#2EB4F0] px-3 py-1.5 text-xs font-bold text-[#07111A] hover:bg-[#49C2F7]"
                      >
                        Open <ArrowUpRight className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleSaveItem(item.id)}
                        aria-label={`Remove ${item.title}`}
                        className="grid h-8 w-8 place-items-center rounded-lg border border-[#D0D7DE] text-[#656D76] hover:border-red-400 hover:text-red-500 dark:border-[#2D333B] dark:text-[#8B949E]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )
          )}

          {/* APPLICATIONS */}
          {section === 'applications' && (
            !capabilities?.recruitmentActive ? (
              <section className="rounded-2xl border border-amber-500/40 bg-white p-8 text-center dark:bg-[#161B22]">
                <Lock className="mx-auto h-7 w-7 text-amber-500" />
                <h3 className="mt-3 text-base font-bold text-[#1F2328] dark:text-white">
                  18+ Adult Recruitment Lock Active
                </h3>
                <p className="mx-auto mt-1.5 max-w-md text-xs leading-5 text-[#656D76] dark:text-[#8B949E]">
                  Job applications are only available for verified 18+ Adult Learners who opt in under Safety &amp; Consent Settings.
                </p>
                <button
                  type="button"
                  onClick={onEditSettings}
                  className="mt-5 rounded-lg bg-[#2EB4F0] px-4 py-2 text-xs font-bold text-[#07111A] hover:bg-[#49C2F7]"
                >
                  Open Safety Settings
                </button>
              </section>
            ) : appliedJobs.length === 0 ? (
              <section className="rounded-2xl border border-[#D0D7DE] bg-white px-6 py-16 text-center dark:border-[#2D333B] dark:bg-[#161B22]">
                <h3 className="text-base font-bold text-[#1F2328] dark:text-white">No applications yet</h3>
                <p className="mt-1.5 text-xs text-[#656D76] dark:text-[#8B949E]">
                  Explore verified placement opportunities and submit your first application.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateTab('jobs')}
                  className="mt-5 rounded-lg bg-[#2EB4F0] px-5 py-2 text-xs font-bold text-[#07111A] hover:bg-[#49C2F7]"
                >
                  Browse Jobs
                </button>
              </section>
            ) : (
              <div className="space-y-2.5">
                {appliedJobs.map((job) => (
                  <article
                    key={job.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D0D7DE] bg-white p-4 dark:border-[#2D333B] dark:bg-[#161B22]"
                  >
                    <div>
                      <h3 className="text-sm font-bold text-[#1F2328] dark:text-white">{job.title}</h3>
                      <p className="mt-0.5 text-xs text-[#656D76] dark:text-[#8B949E]">
                        {job.organizationName} · {job.workMode}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold capitalize text-emerald-700 dark:text-emerald-400">
                        {(job.myApplicationStatus ?? 'submitted').replace(/_/g, ' ')}
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigateTab('jobs')}
                        className="rounded-lg border border-[#D0D7DE] px-3 py-1.5 text-xs font-semibold text-[#1F2328] hover:border-[#38BDF8] dark:border-[#2D333B] dark:text-white"
                      >
                        View
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )
          )}

          {/* ENROLLED PATHS */}
          {section === 'paths' && (
            enrollments.length === 0 ? (
              <section className="rounded-2xl border border-[#D0D7DE] bg-white px-6 py-16 text-center dark:border-[#2D333B] dark:bg-[#161B22]">
                <h3 className="text-base font-bold text-[#1F2328] dark:text-white">No enrolled learning paths yet</h3>
                <p className="mt-1.5 text-xs text-[#656D76] dark:text-[#8B949E]">
                  Pick a structured roadmap to track module completion and build verified skills.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateTab('learning')}
                  className="mt-5 rounded-lg bg-[#2EB4F0] px-5 py-2 text-xs font-bold text-[#07111A] hover:bg-[#49C2F7]"
                >
                  Explore Roadmaps
                </button>
              </section>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2">
                {enrollments.map((enr) => (
                  <article
                    key={enr.id}
                    className="rounded-2xl border border-[#D0D7DE] bg-white p-4 dark:border-[#2D333B] dark:bg-[#161B22]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#0284C7] dark:text-[#38BDF8]">
                        {enr.progressPct >= 100 ? 'COMPLETED · 100%' : `IN PROGRESS · ${enr.progressPct}%`}
                      </span>
                      <button
                        type="button"
                        onClick={() => onNavigateTab('learning')}
                        className="text-xs font-semibold text-[#0284C7] hover:underline dark:text-[#38BDF8]"
                      >
                        Continue →
                      </button>
                    </div>
                    <h3 className="mt-2 text-sm font-bold text-[#1F2328] dark:text-white">{enr.path.title}</h3>
                    <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[#EBEDF0] dark:bg-[#21262D]">
                      <div
                        className="h-full rounded-full bg-[#2EB4F0]"
                        style={{ width: `${Math.min(100, Math.max(0, enr.progressPct))}%` }}
                      />
                    </div>
                  </article>
                ))}
              </div>
            )
          )}
        </div>
      ) : (
        <>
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

            {/* PORTFOLIO STUDIO CALLOUT */}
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

          {/* RIGHT COLUMN: PUBLIC CREDENTIAL URL + SAFETY STATUS */}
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
        </>
      )}
    </div>
  );
}
