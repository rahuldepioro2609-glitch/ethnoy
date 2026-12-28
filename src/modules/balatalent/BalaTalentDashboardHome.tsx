import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Bookmark,
  Bot,
  Briefcase,
  ClipboardCheck,
  Code2,
  Flame,
  Lock,
  Share2,
  ThumbsDown,
  ThumbsUp,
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
  filterQuery: string;
  filterSort: 'recommended' | 'newest' | 'oldest';
  filterTrack: string;
  filterWorkMode: string;
  savedItemIds: string[];
  onToggleSaveItem: (itemId: string) => void;
  onOpenFeedback: () => void;
  onAskMentor: (prompt: string) => void;
  onNavigateTab: (tab: string) => void;
}

type FeedFilterTab = 'all' | 'jobs' | 'paths' | 'code' | 'assessments' | 'saved';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'BT';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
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

export function computeCodingStreak(submissions: BalaTalentCodeSubmission[]) {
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
  return { currentStreak, longestStreak, totalActiveDays: activeDays.size };
}

interface FeedCardItem {
  id: string;
  kind: 'job' | 'path' | 'code' | 'assessment';
  title: string;
  org: string;
  summary: string;
  badges: string[];
  tags: string[];
  verified: boolean;
  meta: string;
  createdAtMs: number;
  ctaLabel: string;
  tab: string;
  mentorPrompt: string;
}

export function BalaTalentDashboardHome({
  userName,
  profile,
  capabilities,
  paths,
  enrollments,
  challenges,
  submissions,
  assessments,
  verifications,
  jobs,
  loading,
  filterQuery,
  filterSort,
  filterTrack,
  filterWorkMode,
  savedItemIds,
  onToggleSaveItem,
  onOpenFeedback,
  onAskMentor,
  onNavigateTab,
}: BalaTalentDashboardHomeProps) {
  const [feedTab, setFeedTab] = useState<FeedFilterTab>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [relevanceVote, setRelevanceVote] = useState<'yes' | 'no' | null>(null);
  const recruitmentActive = Boolean(capabilities?.recruitmentActive);
  const savedSet = useMemo(() => new Set(savedItemIds), [savedItemIds]);

  const enrolledMap = useMemo(() => {
    const m = new Map<string, number>();
    for (const e of enrollments) {
      m.set(e.pathId, clampPct(e.progressPct));
    }
    return m;
  }, [enrollments]);

  const feedItems = useMemo<FeedCardItem[]>(() => {
    const items: FeedCardItem[] = [];

    if (recruitmentActive) {
      for (const j of jobs) {
        items.push({
          id: `job-${j.id}`,
          kind: 'job',
          title: j.title,
          org: j.organizationName,
          summary: j.description || `${j.jobType.replace(/_/g, ' ')} opportunity at ${j.organizationName}.`,
          badges: [
            j.workMode,
            j.jobType.replace(/_/g, ' '),
            ...(j.location ? [j.location] : []),
          ],
          tags: [j.jobType.replace(/_/g, ' '), j.workMode],
          verified: true,
          meta: j.myApplicationStatus ? `Applied · ${j.myApplicationStatus.replace(/_/g, ' ')}` : 'Live opportunity',
          createdAtMs: Date.parse(j.publishedAt || j.updatedAt || j.createdAt) || 0,
          ctaLabel: 'Apply',
          tab: 'jobs',
          mentorPrompt: `Help me prepare for the ${j.title} role at ${j.organizationName}. What skills and interview topics should I focus on?`,
        });
      }
    }

    for (const p of paths) {
      const pct = enrolledMap.get(p.id);
      items.push({
        id: `path-${p.id}`,
        kind: 'path',
        title: p.title,
        org: 'BalaTalent Learning Track',
        summary: p.summary || `Structured ${p.difficulty} learning track (${p.estimatedHours} hours).`,
        badges: [p.track.replace(/_/g, ' '), p.difficulty, `${p.estimatedHours} hrs`],
        tags: [p.track.replace(/_/g, ' '), p.difficulty],
        verified: true,
        meta: pct !== undefined ? `Enrolled · ${pct}% complete` : 'Published track',
        createdAtMs: Date.parse(p.publishedAt || p.updatedAt || p.createdAt) || 0,
        ctaLabel: pct !== undefined ? 'Continue' : 'Start Path',
        tab: 'learning',
        mentorPrompt: `Create a study plan to finish the "${p.title}" (${p.difficulty}) learning path.`,
      });
    }

    for (const c of challenges) {
      const passed = submissions.some((s) => s.challengeId === c.id && s.status === 'passed');
      items.push({
        id: `code-${c.id}`,
        kind: 'code',
        title: c.title,
        org: 'BalaTalent Coding Lab',
        summary: c.statement || `Hands-on ${c.difficulty} coding challenge.`,
        badges: [c.difficulty, ...c.allowedLanguages.slice(0, 2)],
        tags: c.allowedLanguages,
        verified: true,
        meta: passed ? 'Solved' : 'Practice challenge',
        createdAtMs: Date.parse(c.publishedAt || c.updatedAt || c.createdAt) || 0,
        ctaLabel: passed ? 'Review' : 'Solve',
        tab: 'coding',
        mentorPrompt: `Give me a structured hint and approach for the coding challenge "${c.title}" (${c.difficulty}).`,
      });
    }

    for (const a of assessments) {
      const verified = verifications.some((v) => v.assessmentId === a.id && v.status === 'verified');
      items.push({
        id: `assessment-${a.id}`,
        kind: 'assessment',
        title: a.title,
        org: a.skillName || 'Verified Skill Assessment',
        summary: a.description || `CBT assessment (${a.examCode}) with a ${a.passingPercentage}% passing threshold.`,
        badges: [a.examCode, `Pass ${a.passingPercentage}%`, ...(a.skillName ? [a.skillName] : [])],
        tags: [a.examCode, ...(a.skillName ? [a.skillName] : [])],
        verified: true,
        meta: verified ? 'Verified badge earned' : 'Live assessment',
        createdAtMs: Date.parse(a.publishedAt || a.updatedAt || a.createdAt) || 0,
        ctaLabel: verified ? 'View Badge' : 'Take Test',
        tab: 'assessments',
        mentorPrompt: `Help me prepare for the "${a.title}" (${a.examCode}) skill assessment. Passing target is ${a.passingPercentage}%.`,
      });
    }

    return items;
  }, [recruitmentActive, jobs, paths, challenges, submissions, assessments, verifications, enrolledMap]);

  const filteredItems = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    let list = feedItems.filter((item) => {
      if (feedTab === 'saved' && !savedSet.has(item.id)) return false;
      if (feedTab === 'jobs' && item.kind !== 'job') return false;
      if (feedTab === 'paths' && item.kind !== 'path') return false;
      if (feedTab === 'code' && item.kind !== 'code') return false;
      if (feedTab === 'assessments' && item.kind !== 'assessment') return false;
      if (filterTrack !== 'all') {
        const hay = [...item.badges, ...item.tags, item.title].join(' ').toLowerCase();
        if (!hay.includes(filterTrack.toLowerCase())) return false;
      }
      if (filterWorkMode !== 'all') {
        const hay = item.badges.join(' ').toLowerCase();
        if (!hay.includes(filterWorkMode.toLowerCase())) return false;
      }
      if (q) {
        const hay = `${item.title} ${item.org} ${item.summary} ${item.badges.join(' ')} ${item.tags.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (filterSort === 'newest') {
      list = [...list].sort((a, b) => b.createdAtMs - a.createdAtMs);
    } else if (filterSort === 'oldest') {
      list = [...list].sort((a, b) => a.createdAtMs - b.createdAtMs);
    }
    return list;
  }, [feedItems, feedTab, savedSet, filterQuery, filterSort, filterTrack, filterWorkMode]);

  const handleShare = (item: FeedCardItem) => {
    try {
      void navigator.clipboard?.writeText(`${item.title} — ${item.org} (BalaTalent.ai)`);
      setCopiedId(item.id);
      setTimeout(() => setCopiedId((prev) => (prev === item.id ? null : prev)), 1500);
    } catch {
      // Ignore clipboard failures
    }
  };

  const streak = useMemo(() => computeCodingStreak(submissions), [submissions]);
  const savedCount = useMemo(
    () => feedItems.filter((item) => savedSet.has(item.id)).length,
    [feedItems, savedSet],
  );

  return (
    <div className="space-y-4">
      {/* Top Feed Summary Row (exact SkillMeet "Showing X out of Y" + green badge) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[#656D76] dark:text-[#8B949E]">
          <span>
            Showing <strong className="text-[#1F2328] dark:text-[#F0F6FC]">{filteredItems.length}</strong> out of{' '}
            <strong className="text-[#1F2328] dark:text-[#F0F6FC]">{feedItems.length}</strong> live items
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
            ✦ Skill-matched
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-[#D0D7DE] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#1F2328] dark:border-[#2D333B] dark:bg-[#161B22] dark:text-[#F0F6FC]">
            <Flame className="h-3 w-3 text-[#0284C7] dark:text-[#38BDF8]" /> {streak.currentStreak}d streak
          </span>
        </div>

        {/* Feed category pills */}
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['all', 'All'],
              ['jobs', 'Jobs'],
              ['paths', 'Paths'],
              ['code', 'Code'],
              ['assessments', 'Tests'],
              ['saved', savedCount > 0 ? `Saved (${savedCount})` : 'Saved'],
            ] as Array<[FeedFilterTab, string]>
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFeedTab(id)}
              className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                feedTab === id
                  ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#0284C7] dark:text-[#38BDF8]'
                  : 'border-[#D0D7DE] bg-white text-[#656D76] hover:text-[#1F2328] dark:border-[#2D333B] dark:bg-[#161B22] dark:text-[#8B949E] dark:hover:text-[#F0F6FC]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Exact SkillMeet "Are these matches relevant to you? [Yes] [Not really]" bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#D0D7DE] bg-white px-4 py-3 dark:border-[#2D333B] dark:bg-[#161B22]">
        {relevanceVote === null ? (
          <>
            <p className="text-xs font-medium text-[#1F2328] dark:text-[#C9D1D9]">
              Are these skill matches relevant to you,{' '}
              <strong className="text-[#1F2328] dark:text-white">{userName.split(/\s+/)[0] || 'Learner'}</strong>?
              {profile?.ageBand === 'unknown' && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('profile')}
                  className="ml-2 font-semibold text-[#0284C7] hover:underline dark:text-[#38BDF8]"
                >
                  Verify age &amp; goals →
                </button>
              )}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setRelevanceVote('yes')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D0D7DE] bg-[#F6F8FA] px-3 py-1 text-[11px] font-semibold text-[#1F2328] transition hover:border-emerald-500/60 hover:text-emerald-600 dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#C9D1D9] dark:hover:text-emerald-400"
              >
                <ThumbsUp className="h-3 w-3" /> Yes
              </button>
              <button
                type="button"
                onClick={() => setRelevanceVote('no')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D0D7DE] bg-[#F6F8FA] px-3 py-1 text-[11px] font-semibold text-[#1F2328] transition hover:border-[#38BDF8] dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#C9D1D9]"
              >
                <ThumbsDown className="h-3 w-3" /> Not really
              </button>
            </div>
          </>
        ) : relevanceVote === 'yes' ? (
          <div className="flex w-full flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-emerald-700 dark:text-emerald-400">
              Thanks! We&apos;ll keep surfacing tracks and opportunities aligned with your skills.
            </span>
            <button
              type="button"
              onClick={() => setRelevanceVote(null)}
              className="text-[11px] font-semibold text-[#656D76] hover:underline dark:text-[#8B949E]"
            >
              Reset
            </button>
          </div>
        ) : (
          <div className="flex w-full flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[#656D76] dark:text-[#C9D1D9]">
              Want sharper matches? Update your headline/goals or tell us what you&apos;re looking for.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigateTab('profile')}
                className="rounded-lg border border-[#D0D7DE] bg-[#F6F8FA] px-2.5 py-1 text-[11px] font-semibold text-[#1F2328] hover:border-[#38BDF8] dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-white"
              >
                Update Profile
              </button>
              <button
                type="button"
                onClick={onOpenFeedback}
                className="rounded-lg bg-[#2EB4F0] px-2.5 py-1 text-[11px] font-bold text-[#07111A] hover:bg-[#49C2F7]"
              >
                Share Feedback
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Adult-only gate notice when browsing Jobs tab */}
      {feedTab === 'jobs' && !recruitmentActive && (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 shrink-0" />
            <span>
              Job postings require a verified 18+ Adult Learner profile with recruitment opt-in enabled.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('profile')}
            className="rounded-lg bg-[#2EB4F0] px-3 py-1.5 text-[11px] font-bold text-[#07111A] hover:bg-[#49C2F7]"
          >
            Open Privacy Settings
          </button>
        </section>
      )}

      {/* STACKED SKILLMEET FEED CARDS */}
      {loading && feedItems.length === 0 ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-40 animate-pulse rounded-2xl border border-[#D0D7DE] bg-white dark:border-[#2D333B] dark:bg-[#161B22]"
            />
          ))}
        </div>
      ) : filteredItems.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-[#D0D7DE] bg-white p-10 text-center dark:border-[#2D333B] dark:bg-[#161B22]">
          {feedTab === 'saved' ? (
            <>
              <Bookmark className="mx-auto h-7 w-7 text-[#8B949E]" />
              <h2 className="mt-3 text-sm font-bold text-[#1F2328] dark:text-[#F0F6FC]">
                No saved items yet
              </h2>
              <p className="mt-1 text-xs text-[#656D76] dark:text-[#8B949E]">
                Click the bookmark icon on any job, learning path, coding challenge, or test to save it here.
              </p>
              <button
                type="button"
                onClick={() => setFeedTab('all')}
                className="mt-4 rounded-lg bg-[#2EB4F0] px-4 py-2 text-xs font-bold text-[#07111A] hover:bg-[#49C2F7]"
              >
                Browse All Feed
              </button>
            </>
          ) : (
            <>
              <Briefcase className="mx-auto h-7 w-7 text-[#8B949E]" />
              <h2 className="mt-3 text-sm font-bold text-[#1F2328] dark:text-[#F0F6FC]">
                No matching items found
              </h2>
              <p className="mt-1 text-xs text-[#656D76] dark:text-[#8B949E]">
                Try clearing your search or track filters in the left rail to see all live BalaTalent content.
              </p>
            </>
          )}
        </section>
      ) : (
        <div className="space-y-3">
          {filteredItems.map((item) => {
            const isSaved = savedSet.has(item.id);
            const KindIcon =
              item.kind === 'job'
                ? Briefcase
                : item.kind === 'path'
                  ? BookOpen
                  : item.kind === 'code'
                    ? Code2
                    : ClipboardCheck;
            return (
              <article
                key={item.id}
                className="rounded-2xl border border-[#D0D7DE] bg-white p-5 transition hover:border-[#38BDF8]/60 dark:border-[#2D333B] dark:bg-[#161B22] dark:hover:border-[#38BDF8]/60"
              >
                {/* Card Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-[#D0D7DE] bg-[#F6F8FA] text-xs font-black text-[#1F2328] dark:border-[#2D333B] dark:bg-white dark:text-[#0E1217]">
                      {item.kind === 'job' ? getInitials(item.org) : <KindIcon className="h-5 w-5" />}
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-[15px] font-bold text-[#1F2328] dark:text-[#F0F6FC]">
                        {item.title}
                      </h3>
                      <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#656D76] dark:text-[#8B949E]">
                        <span className="truncate">{item.org}</span>
                        {item.verified && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                            ✓ Verified source
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5 text-[#8B949E]">
                    <button
                      type="button"
                      onClick={() => onToggleSaveItem(item.id)}
                      aria-label={isSaved ? `Remove ${item.title} from saved` : `Save ${item.title}`}
                      aria-pressed={isSaved}
                      title={isSaved ? 'Saved' : 'Save item'}
                      className={`grid h-7 w-7 place-items-center rounded-lg transition ${
                        isSaved
                          ? 'bg-[#38BDF8]/15 text-[#0284C7] dark:text-[#38BDF8]'
                          : 'hover:bg-black/5 hover:text-[#1F2328] dark:hover:bg-white/10 dark:hover:text-white'
                      }`}
                    >
                      <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleShare(item)}
                      aria-label={`Share ${item.title}`}
                      className="grid h-7 w-7 place-items-center rounded-lg hover:bg-black/5 hover:text-[#1F2328] dark:hover:bg-white/10 dark:hover:text-white"
                    >
                      <Share2 className="h-3.5 w-3.5" />
                    </button>
                    {copiedId === item.id && (
                      <span className="text-[10px] font-semibold text-emerald-500">Copied</span>
                    )}
                  </div>
                </div>

                {/* Metadata pills */}
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {item.badges.map((badge) => (
                    <span
                      key={badge}
                      className="rounded-full border border-[#D0D7DE] bg-[#F6F8FA] px-2.5 py-0.5 text-[11px] font-medium text-[#1F2328] dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#C9D1D9]"
                    >
                      {badge}
                    </span>
                  ))}
                </div>

                {/* Summary */}
                <p className="mt-3 line-clamp-2 text-xs leading-5 text-[#656D76] dark:text-[#8B949E]">
                  {item.summary}
                </p>

                {/* Skill tags (SkillMeet cyan/sky chips) */}
                {item.tags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {item.tags.slice(0, 5).map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-2.5 py-0.5 text-[11px] font-medium text-[#0284C7] dark:text-[#38BDF8]"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                {/* Card Footer Actions (SkillMeet "Prepare with Locus" + Sky "Apply ↗") */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#D0D7DE]/70 pt-3 dark:border-[#2D333B]">
                  <span className="text-[11px] text-[#656D76] dark:text-[#8B949E]">{item.meta}</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onAskMentor(item.mentorPrompt)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#D0D7DE] bg-[#F6F8FA] px-3 py-1.5 text-xs font-semibold text-[#1F2328] transition hover:border-[#38BDF8] dark:border-[#2D333B] dark:bg-[#1C2128] dark:text-[#F0F6FC]"
                    >
                      <Bot className="h-3.5 w-3.5" /> Prepare with AI
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateTab(item.tab)}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#2EB4F0] px-3.5 py-1.5 text-xs font-bold text-[#07111A] transition hover:bg-[#49C2F7]"
                    >
                      {item.ctaLabel} <ArrowUpRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
