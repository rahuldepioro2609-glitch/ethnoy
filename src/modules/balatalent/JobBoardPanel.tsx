import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { PlacementDrivesPanel } from './PlacementDrivesPanel';
import {
  AlertCircle,
  Archive,
  Bookmark,
  Briefcase,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Globe,
  Layers,
  Lock,
  MapPin,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Undo2,
} from 'lucide-react';
import {
  BOOKMARK_STAGES,
  JOB_TYPES,
  NORMALIZED_OPPORTUNITY_TYPES,
  OPPORTUNITY_PROVIDERS,
  WORK_MODES,
  archiveOpportunityBookmark,
  fetchCandidateBookmarks,
  fetchJobPostingDetail,
  fetchJobPostings,
  fetchLearnerJobApplications,
  fetchPersonalizedOpportunitiesFeed,
  formatBalaTalentError,
  submitJobApplication,
  upsertOpportunityBookmark,
  withdrawJobApplication,
  type BalaTalentCapabilities,
  type BalaTalentJobApplication,
  type BalaTalentJobPosting,
  type BalaTalentJobPostingWithMyApplication,
  type BalaTalentLearnerJobApplication,
  type BookmarkStage,
  type JobApplicationStatus,
  type JobType,
  type MatchScoreBreakdown,
  type MatchedOpportunityItem,
  type NormalizedOpportunityType,
  type OpportunityBookmarkRecord,
  type OpportunityProvider,
  type OpportunityProviderStatus,
  type OpportunitySearchMode,
  type OpportunitySortBy,
  type WorkMode,
} from './api';

export interface JobBoardPanelProps {
  capabilities: BalaTalentCapabilities | null;
  searchQuery?: string;
  onOpenProfileSettings: () => void;
}

type BoardView = 'feed' | 'tracker' | 'internal' | 'applications';
type FeedSourceFilter = 'all' | 'internal' | 'external';
type InternalStatusFilter = 'all' | 'applied' | 'not_applied';

const JOB_TYPE_LABELS: Record<JobType, string> = {
  full_time: 'Full-Time',
  internship: 'Internship',
  apprenticeship: 'Apprenticeship',
  contract: 'Contract',
};

const OPPORTUNITY_TYPE_LABELS: Record<NormalizedOpportunityType, string> = {
  full_time: 'Full-Time',
  part_time: 'Part-Time',
  internship: 'Internship',
  apprenticeship: 'Apprenticeship',
  contract: 'Contract',
  freelance: 'Freelance',
};

const WORK_MODE_LABELS: Record<WorkMode, string> = {
  onsite: 'On-Site',
  remote: 'Remote',
  hybrid: 'Hybrid',
};

const PROVIDER_LABELS: Record<'internal' | OpportunityProvider, string> = {
  internal: 'Internal Placement',
  adzuna: 'Adzuna',
  jooble: 'Jooble',
  jsearch: 'JSearch',
  remotive: 'Remotive',
  greenhouse: 'Greenhouse',
  lever: 'Lever',
  ashby: 'Ashby',
  recruitee: 'Recruitee',
  smartrecruiters: 'SmartRecruiters',
  rss_xml: 'RSS / XML Feed',
  json_feed: 'JSON Feed',
  schema_org: 'Schema.org',
  company_crawl: 'Company Careers',
  gov_feed: 'Government Feed',
  gemini_grounding: 'Gemini Search',
  tavily: 'Tavily Search',
  exa: 'Exa Search',
  brave_search: 'Brave Search',
};

const BOOKMARK_STAGE_LABELS: Record<BookmarkStage, string> = {
  saved: 'Saved',
  applied: 'Applied',
  interviewing: 'Interviewing',
  offer: 'Offer',
  rejected: 'Rejected',
  dismissed: 'Dismissed',
};

const APP_STATUS_BADGE: Record<JobApplicationStatus, string> = {
  submitted: 'bg-neutral-100 text-black border-neutral-300 dark:bg-neutral-900 dark:text-white dark:border-neutral-700',
  under_review: 'bg-neutral-100 text-black border-neutral-300 dark:bg-neutral-900 dark:text-white dark:border-neutral-700',
  shortlisted: 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white',
  offered: 'bg-black text-white border-black dark:bg-white dark:text-black dark:border-white',
  rejected: 'bg-neutral-200 text-neutral-700 border-neutral-400 dark:bg-neutral-800 dark:text-neutral-300 dark:border-neutral-600',
  withdrawn: 'bg-neutral-100 text-neutral-600 border-neutral-300 dark:bg-neutral-900 dark:text-neutral-400 dark:border-neutral-700',
};

const BREAKDOWN_FACTORS: ReadonlyArray<{
  key: keyof Pick<
    MatchScoreBreakdown,
    | 'skillOverlapScore'
    | 'roleAlignmentScore'
    | 'opportunityTypeScore'
    | 'workModeLocationScore'
    | 'experienceFitScore'
    | 'compensationScore'
    | 'freshnessQualityScore'
  >;
  label: string;
  max: number;
}> = [
  { key: 'skillOverlapScore', label: 'Skill Overlap', max: 35 },
  { key: 'roleAlignmentScore', label: 'Role & Domain Alignment', max: 20 },
  { key: 'opportunityTypeScore', label: 'Opportunity Type Fit', max: 15 },
  { key: 'workModeLocationScore', label: 'Work Mode & Location', max: 10 },
  { key: 'experienceFitScore', label: 'Experience Level Fit', max: 8 },
  { key: 'compensationScore', label: 'Compensation Alignment', max: 7 },
  { key: 'freshnessQualityScore', label: 'Freshness & Source Quality', max: 5 },
];

function formatLabel(value: string): string {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

function formatDate(iso: string | null): string {
  if (!iso) return 'Open until closed';
  const parsed = new Date(iso);
  if (!Number.isFinite(parsed.getTime())) return iso;
  return parsed.toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

function canWithdrawApplication(status: JobApplicationStatus): boolean {
  return status === 'submitted' || status === 'under_review' || status === 'shortlisted';
}

export function JobBoardPanel({ capabilities, searchQuery = '', onOpenProfileSettings }: JobBoardPanelProps) {
  const recruitmentActive = Boolean(capabilities?.recruitmentActive);
  const recruitmentEligible = Boolean(capabilities?.recruitmentEligible);

  const [activeView, setActiveView] = useState<BoardView>('feed');

  // Shared error / notice banners
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Phase 08 & Search Engine: Personalized Matched Feed + Independent Manual Search state
  const [feedSearchMode, setFeedSearchMode] = useState<OpportunitySearchMode>('ai_matched');
  const [feedSortBy, setFeedSortBy] = useState<OpportunitySortBy>('match_score');
  const [feedSearch, setFeedSearch] = useState('');
  const [feedLocation, setFeedLocation] = useState('');
  const [feedSourceFilter, setFeedSourceFilter] = useState<FeedSourceFilter>('all');
  const [feedProviderFilter, setFeedProviderFilter] = useState<OpportunityProvider | ''>('');
  const [feedTypeFilter, setFeedTypeFilter] = useState<NormalizedOpportunityType | ''>('');
  const [feedWorkModeFilter, setFeedWorkModeFilter] = useState<WorkMode | ''>('');
  const [feedMinScore, setFeedMinScore] = useState<number>(0);
  const [feedItems, setFeedItems] = useState<MatchedOpportunityItem[]>([]);
  const [feedTotalCount, setFeedTotalCount] = useState(0);
  const [providers, setProviders] = useState<OpportunityProviderStatus[]>([]);
  const [loadingFeed, setLoadingFeed] = useState(false);
  const [expandedBreakdownIds, setExpandedBreakdownIds] = useState<Record<string, boolean>>({});
  const [savingBookmarkKey, setSavingBookmarkKey] = useState<string | null>(null);

  // Phase 08: DB-Backed Saved & Tracked Bookmarks state
  const [bookmarks, setBookmarks] = useState<OpportunityBookmarkRecord[]>([]);
  const [trackerStageFilter, setTrackerStageFilter] = useState<BookmarkStage | 'all'>('all');
  const [editingNotes, setEditingNotes] = useState<Record<string, string>>({});
  const [savingTrackerId, setSavingTrackerId] = useState<string | null>(null);
  const [archivingBookmarkId, setArchivingBookmarkId] = useState<string | null>(null);

  // Internal Placement Board & Applications state
  const [jobTypeFilter, setJobTypeFilter] = useState<JobType | ''>('');
  const [workModeFilter, setWorkModeFilter] = useState<WorkMode | ''>('');
  const [localSearch, setLocalSearch] = useState('');
  const [internalStatusFilter, setInternalStatusFilter] = useState<InternalStatusFilter>('all');
  const [postings, setPostings] = useState<BalaTalentJobPostingWithMyApplication[]>([]);
  const [applications, setApplications] = useState<BalaTalentLearnerJobApplication[]>([]);
  const [loadingInternal, setLoadingInternal] = useState(false);

  const [selectedPostingId, setSelectedPostingId] = useState<string | null>(null);
  const [detailPosting, setDetailPosting] = useState<BalaTalentJobPosting | null>(null);
  const [detailApplication, setDetailApplication] = useState<BalaTalentJobApplication | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [coverNote, setCoverNote] = useState('');
  const [portfolioRef, setPortfolioRef] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [withdrawingId, setWithdrawingId] = useState<string | null>(null);

  const toggleBreakdown = useCallback((itemKey: string) => {
    setExpandedBreakdownIds((prev) => ({ ...prev, [itemKey]: !prev[itemKey] }));
  }, []);

  const handleSearchModeChange = useCallback((nextMode: OpportunitySearchMode) => {
    setFeedSearchMode(nextMode);
    if (nextMode === 'manual') {
      setFeedSortBy((prev) => (prev === 'match_score' ? 'latest' : prev));
    } else {
      setFeedSortBy('match_score');
    }
  }, []);

  const loadMatchedFeed = useCallback(async () => {
    if (!recruitmentActive) return;
    setLoadingFeed(true);
    setError(null);
    try {
      const effectiveQ = (feedSearch.trim() || searchQuery.trim()) || undefined;
      const effectiveLocation = feedLocation.trim() || undefined;
      const [feedRes, bmRes] = await Promise.all([
        fetchPersonalizedOpportunitiesFeed({
          sourceType: feedSourceFilter,
          ...(feedProviderFilter ? { provider: feedProviderFilter } : {}),
          ...(feedTypeFilter ? { opportunityType: feedTypeFilter } : {}),
          ...(feedWorkModeFilter ? { workMode: feedWorkModeFilter } : {}),
          ...(effectiveQ ? { q: effectiveQ } : {}),
          ...(effectiveLocation ? { location: effectiveLocation } : {}),
          searchMode: feedSearchMode,
          sortBy: feedSortBy,
          minScore: feedSearchMode === 'manual' ? 0 : feedMinScore,
          limit: 60,
        }),
        fetchCandidateBookmarks(),
      ]);
      setFeedItems(feedRes.items);
      setFeedTotalCount(feedRes.totalCount);
      setProviders(feedRes.providers);
      setBookmarks(bmRes.bookmarks);
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setLoadingFeed(false);
    }
  }, [
    recruitmentActive,
    feedSearch,
    searchQuery,
    feedLocation,
    feedSourceFilter,
    feedProviderFilter,
    feedTypeFilter,
    feedWorkModeFilter,
    feedSearchMode,
    feedSortBy,
    feedMinScore,
  ]);

  const loadInternalBoard = useCallback(async () => {
    if (!recruitmentActive) return;
    setLoadingInternal(true);
    setError(null);
    try {
      const [postingsRes, appsRes] = await Promise.all([
        fetchJobPostings({
          ...(jobTypeFilter ? { jobType: jobTypeFilter } : {}),
          ...(workModeFilter ? { workMode: workModeFilter } : {}),
          includeExternal: false,
        }),
        fetchLearnerJobApplications(),
      ]);
      setPostings(postingsRes.postings);
      setApplications(appsRes.applications);
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setLoadingInternal(false);
    }
  }, [recruitmentActive, jobTypeFilter, workModeFilter]);

  useEffect(() => {
    if (recruitmentActive) {
      void loadMatchedFeed();
    }
  }, [recruitmentActive, loadMatchedFeed]);

  useEffect(() => {
    if (recruitmentActive) {
      void loadInternalBoard();
    }
  }, [recruitmentActive, loadInternalBoard]);

  const openPostingDetail = useCallback(async (postingId: string) => {
    setSelectedPostingId(postingId);
    setLoadingDetail(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetchJobPostingDetail(postingId);
      setDetailPosting(res.posting);
      setDetailApplication(res.myApplication);
      setCoverNote('');
      setPortfolioRef('');
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  const handleFeedStageChange = useCallback(
    async (item: MatchedOpportunityItem, stage: BookmarkStage) => {
      const key = `${item.sourceType}:${item.id}`;
      setSavingBookmarkKey(key);
      setError(null);
      setNotice(null);
      try {
        const { bookmark } = await upsertOpportunityBookmark({
          sourceType: item.sourceType,
          ...(item.sourceType === 'internal'
            ? { internalPostingId: item.id }
            : { externalOpportunityId: item.id }),
          stage,
        });
        setNotice(
          stage === 'dismissed'
            ? `Dismissed "${item.title}" from your matched feed.`
            : `Updated "${item.title}" tracker stage to ${BOOKMARK_STAGE_LABELS[stage]}.`,
        );
        setFeedItems((prev) =>
          stage === 'dismissed'
            ? prev.filter((x) => !(x.sourceType === item.sourceType && x.id === item.id))
            : prev.map((x) =>
                x.sourceType === item.sourceType && x.id === item.id
                  ? { ...x, bookmarkId: bookmark.id, bookmarkStage: bookmark.stage }
                  : x,
              ),
        );
        const bmRes = await fetchCandidateBookmarks();
        setBookmarks(bmRes.bookmarks);
      } catch (err) {
        setError(formatBalaTalentError(err));
      } finally {
        setSavingBookmarkKey(null);
      }
    },
    [],
  );

  const handleTrackerUpdate = useCallback(
    async (bm: OpportunityBookmarkRecord, nextStage: BookmarkStage, nextNotes?: string) => {
      setSavingTrackerId(bm.id);
      setError(null);
      setNotice(null);
      try {
        await upsertOpportunityBookmark({
          sourceType: bm.sourceType,
          ...(bm.sourceType === 'internal'
            ? { internalPostingId: bm.internalPostingId ?? undefined }
            : { externalOpportunityId: bm.externalOpportunityId ?? undefined }),
          stage: nextStage,
          notes: nextNotes !== undefined ? nextNotes : bm.notes,
        });
        const bmRes = await fetchCandidateBookmarks();
        setBookmarks(bmRes.bookmarks);
        setNotice(`Saved tracker update for "${bm.opportunityTitle || 'opportunity'}".`);
      } catch (err) {
        setError(formatBalaTalentError(err));
      } finally {
        setSavingTrackerId(null);
      }
    },
    [],
  );

  const handleArchiveBookmark = useCallback(async (bm: OpportunityBookmarkRecord) => {
    setArchivingBookmarkId(bm.id);
    setError(null);
    setNotice(null);
    try {
      await archiveOpportunityBookmark(bm.id);
      setBookmarks((prev) => prev.filter((item) => item.id !== bm.id));
      setFeedItems((prev) =>
        prev.map((item) =>
          item.bookmarkId === bm.id ? { ...item, bookmarkId: null, bookmarkStage: null } : item,
        ),
      );
      setNotice(`Archived "${bm.opportunityTitle || 'opportunity'}" from your tracker.`);
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setArchivingBookmarkId(null);
    }
  }, []);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detailPosting) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const { application } = await submitJobApplication(detailPosting.id, {
        coverNote: coverNote.trim(),
        portfolioRef: portfolioRef.trim() ? portfolioRef.trim() : null,
      });
      setDetailApplication(application);
      setCoverNote('');
      setPortfolioRef('');
      setNotice(`Application submitted for "${detailPosting.title}" at ${detailPosting.organizationName}.`);
      await loadInternalBoard();
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleWithdraw = async (applicationId: string, postingId: string) => {
    setWithdrawingId(applicationId);
    setError(null);
    setNotice(null);
    try {
      const { application } = await withdrawJobApplication(applicationId);
      setApplications((prev) =>
        prev.map((item) => (item.id === application.id ? { ...item, status: application.status } : item)),
      );
      if (detailPosting?.id === postingId) {
        setDetailApplication(application);
      }
      setPostings((prev) =>
        prev.map((p) => (p.id === postingId ? { ...p, myApplicationStatus: application.status } : p)),
      );
      setNotice('Your application was soft-withdrawn and recorded in the placement audit ledger.');
    } catch (err) {
      setError(formatBalaTalentError(err));
    } finally {
      setWithdrawingId(null);
    }
  };

  const kpis = useMemo(() => {
    const topMatches = feedItems.filter((item) => item.match.totalScore >= 70).length;
    const activeTracked = bookmarks.filter((b) => b.stage !== 'dismissed').length;
    const activeApps = applications.filter((a) => a.status !== 'withdrawn').length;
    return {
      matchedTotal: feedTotalCount,
      topMatches,
      activeTracked,
      activeApps,
    };
  }, [feedItems, feedTotalCount, bookmarks, applications]);

  const trackerCounts = useMemo(() => {
    const counts: Record<BookmarkStage | 'all', number> = {
      all: bookmarks.length,
      saved: 0,
      applied: 0,
      interviewing: 0,
      offer: 0,
      rejected: 0,
      dismissed: 0,
    };
    for (const bm of bookmarks) {
      counts[bm.stage] += 1;
    }
    return counts;
  }, [bookmarks]);

  const filteredBookmarks = useMemo(() => {
    if (trackerStageFilter === 'all') return bookmarks;
    return bookmarks.filter((b) => b.stage === trackerStageFilter);
  }, [bookmarks, trackerStageFilter]);

  const internalCounts = useMemo(() => {
    const applied = postings.filter(
      (p) => Boolean(p.myApplicationStatus && p.myApplicationStatus !== 'withdrawn'),
    ).length;
    return { all: postings.length, applied, not_applied: postings.length - applied };
  }, [postings]);

  const effectiveInternalQuery = (localSearch.trim() || searchQuery.trim()).toLowerCase();
  const filteredPostings = useMemo(() => {
    return postings.filter((p) => {
      const isApplied = Boolean(p.myApplicationStatus && p.myApplicationStatus !== 'withdrawn');
      if (internalStatusFilter === 'applied' && !isApplied) return false;
      if (internalStatusFilter === 'not_applied' && isApplied) return false;
      if (!effectiveInternalQuery) return true;
      const haystack = [
        p.title,
        p.organizationName,
        p.location ?? '',
        JOB_TYPE_LABELS[p.jobType],
        WORK_MODE_LABELS[p.workMode],
        ...p.requiredSkills,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(effectiveInternalQuery);
    });
  }, [postings, internalStatusFilter, effectiveInternalQuery]);

  const configuredProvidersCount = useMemo(
    () => providers.filter((p) => p.configured).length,
    [providers],
  );

  if (!recruitmentActive) {
    return (
      <section
        aria-labelledby="bt-jobs-locked-heading"
        className="rounded-2xl border border-neutral-300 bg-white p-6 shadow-xs dark:border-neutral-700 dark:bg-[#0A0A0A]"
      >
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-neutral-300 bg-neutral-100 text-black dark:border-neutral-700 dark:bg-[#141414] dark:text-white">
            <Lock className="h-5 w-5" />
          </span>
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 id="bt-jobs-locked-heading" className="text-base font-black text-black dark:text-white">
                Adult-Only (18+) Job &amp; Opportunity Board Locked
              </h2>
              <span className="rounded-full border border-neutral-300 bg-neutral-100 px-2.5 py-0.5 text-[11px] font-bold text-black dark:border-neutral-700 dark:bg-[#141414] dark:text-white">
                ADR-002 Youth-Safety Gate
              </span>
            </div>

            {recruitmentEligible ? (
              <p className="text-sm leading-6 text-neutral-600 dark:text-neutral-400">
                Your account is verified as <strong className="text-black dark:text-white">18+ Adult Learner</strong>, but recruitment opt-in is currently{' '}
                <strong className="text-black dark:text-white">turned off</strong>. Enable{' '}
                <strong className="text-black dark:text-white">Opt in to Recruitment &amp; Employer Discovery (18+ only)</strong> in your Profile settings to access
                AI-matched opportunities, internal placement postings, and application tracking.
              </p>
            ) : (
              <p className="text-sm leading-6 text-neutral-600 dark:text-neutral-400">
                Under BalaTalent youth-safety policy, job browsing, external opportunity feeds, and employer applications are restricted to verified{' '}
                <strong className="text-black dark:text-white">18+ adult learners</strong> who explicitly opt in. Your profile remains{' '}
                <strong className="text-black dark:text-white">Private</strong>, while your Learning Paths, Coding Practice, and Resume Builder stay fully unlocked.
              </p>
            )}

            <div className="pt-2">
              <button
                type="button"
                onClick={onOpenProfileSettings}
                className="inline-flex items-center gap-2 rounded-lg bg-black px-4 py-2 text-xs font-bold text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
              >
                <ShieldCheck className="h-4 w-4" />
                Open Profile &amp; Youth-Safety Settings
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  return (
    <div className="space-y-5">
      {/* 4-Card KPI Strip (100% Real DB Data, Pure Black & White) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
            Matched Opportunities
          </p>
          <p className="mt-1 text-2xl font-black text-black dark:text-white">{kpis.matchedTotal}</p>
        </div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
            Top Matches (70%+)
          </p>
          <p className="mt-1 text-2xl font-black text-black dark:text-white">{kpis.topMatches}</p>
        </div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
            Saved &amp; Tracked
          </p>
          <p className="mt-1 text-2xl font-black text-black dark:text-white">{kpis.activeTracked}</p>
        </div>
        <div className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]">
          <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
            Internal Applications
          </p>
          <p className="mt-1 text-2xl font-black text-black dark:text-white">{kpis.activeApps}</p>
        </div>
      </div>

      {/* View Switcher Bar */}
      <nav
        aria-label="Opportunities workspace views"
        className="flex flex-wrap items-center gap-2 rounded-2xl border border-neutral-200 bg-white p-2 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]"
      >
        {(
          [
            ['feed', `AI Matched Feed (${feedTotalCount})`],
            ['tracker', `Saved & Tracked (${kpis.activeTracked})`],
            ['internal', `Internal Placement Board (${postings.length})`],
            ['applications', `My Applications (${applications.length})`],
          ] as const
        ).map(([viewId, label]) => (
          <button
            key={viewId}
            type="button"
            onClick={() => setActiveView(viewId)}
            className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              activeView === viewId
                ? 'bg-black text-white dark:bg-white dark:text-black'
                : 'text-neutral-600 hover:bg-neutral-100 hover:text-black dark:text-neutral-400 dark:hover:bg-[#141414] dark:hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </nav>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-black/40 bg-neutral-100 px-4 py-3 text-xs font-medium text-black dark:border-white/40 dark:bg-[#141414] dark:text-white"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-neutral-300 bg-neutral-100 px-4 py-3 text-xs font-medium text-black dark:border-neutral-700 dark:bg-[#141414] dark:text-white"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* VIEW 1: AI MATCHED OPPORTUNITY FEED */}
      {activeView === 'feed' && (
        <div className="space-y-4">
          {/* Honest External Provider Status Strip (ADR-004) */}
          <section
            aria-label="Opportunity provider status"
            className="rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-black dark:text-white" />
                <h2 className="text-xs font-black uppercase tracking-wider text-black dark:text-white">
                  Live Source Coverage (Internal + {configuredProvidersCount}/{providers.length || 5} External Providers Configured)
                </h2>
              </div>
              <span className="text-[11px] text-neutral-600 dark:text-neutral-400">
                7-Factor deterministic match score · Zero synthetic listings
              </span>
            </div>
            {providers.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-black bg-black px-2.5 py-1 text-[11px] font-bold text-white dark:border-white dark:bg-white dark:text-black">
                  Internal Placement · Active
                </span>
                {providers.map((p) => (
                  <span
                    key={p.provider}
                    title={p.detail}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                      p.configured
                        ? 'border-neutral-900 bg-neutral-100 text-black dark:border-neutral-200 dark:bg-[#141414] dark:text-white'
                        : 'border-neutral-200 bg-white text-neutral-500 dark:border-neutral-800 dark:bg-[#0A0A0A] dark:text-neutral-500'
                    }`}
                  >
                    {PROVIDER_LABELS[p.provider]} · {p.configured ? 'Configured' : 'Not Configured'}
                  </span>
                ))}
              </div>
            )}
          </section>

          {/* Feed Filters & Search Mode Toggle */}
          <section
            aria-label="Opportunity search and filters"
            className="space-y-3 rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 pb-3 dark:border-neutral-800">
              <div className="inline-flex rounded-xl border border-neutral-200 bg-neutral-100 p-1 dark:border-neutral-800 dark:bg-[#141414]">
                <button
                  type="button"
                  onClick={() => handleSearchModeChange('ai_matched')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    feedSearchMode === 'ai_matched'
                      ? 'bg-black text-white dark:bg-white dark:text-black'
                      : 'text-neutral-600 hover:text-black dark:text-neutral-400 dark:hover:text-white'
                  }`}
                >
                  AI Matched Ranking
                </button>
                <button
                  type="button"
                  onClick={() => handleSearchModeChange('manual')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    feedSearchMode === 'manual'
                      ? 'bg-black text-white dark:bg-white dark:text-black'
                      : 'text-neutral-600 hover:text-black dark:text-neutral-400 dark:hover:text-white'
                  }`}
                >
                  Manual Search (All Listings)
                </button>
              </div>
              <span className="text-[11px] text-neutral-600 dark:text-neutral-400">
                {feedSearchMode === 'manual'
                  ? 'Independent manual search — bypasses AI match threshold gating'
                  : 'Ranked by 7-factor skill, role, location & freshness match'}
              </span>
            </div>

            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
                <div className="sm:col-span-2">
                  <label htmlFor="bt-feed-search" className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                    {feedSearchMode === 'manual' ? 'Manual Keyword Search' : 'Search Matched Feed'}
                  </label>
                  <div className="relative mt-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
                    <input
                      id="bt-feed-search"
                      type="search"
                      value={feedSearch}
                      onChange={(e) => setFeedSearch(e.target.value)}
                      placeholder="Role, company, skill, qualification…"
                      className="w-full rounded-lg border border-neutral-200 bg-neutral-100 py-1.5 pl-8 pr-3 text-xs text-black placeholder:text-neutral-500 focus:border-black focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white dark:focus:border-white"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="bt-feed-location" className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                    Location
                  </label>
                  <input
                    id="bt-feed-location"
                    type="text"
                    value={feedLocation}
                    onChange={(e) => setFeedLocation(e.target.value)}
                    placeholder="City, state, or Remote"
                    className="mt-1 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-2.5 py-1.5 text-xs text-black placeholder:text-neutral-500 focus:border-black focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white dark:focus:border-white"
                  />
                </div>

                <div>
                  <label htmlFor="bt-feed-source" className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                    Source
                  </label>
                  <select
                    id="bt-feed-source"
                    value={feedSourceFilter}
                    onChange={(e) => setFeedSourceFilter(e.target.value as FeedSourceFilter)}
                    className="mt-1 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-2.5 py-1.5 text-xs font-medium text-black focus:border-black focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white dark:focus:border-white"
                  >
                    <option value="all">All Sources</option>
                    <option value="internal">Internal Only</option>
                    <option value="external">External Only</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="bt-feed-provider" className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                    Provider
                  </label>
                  <select
                    id="bt-feed-provider"
                    value={feedProviderFilter}
                    onChange={(e) => setFeedProviderFilter(e.target.value as OpportunityProvider | '')}
                    className="mt-1 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-2.5 py-1.5 text-xs font-medium text-black focus:border-black focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white dark:focus:border-white"
                  >
                    <option value="">All Providers</option>
                    {OPPORTUNITY_PROVIDERS.map((prov) => (
                      <option key={prov} value={prov}>
                        {PROVIDER_LABELS[prov]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="bt-feed-type" className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                    Type
                  </label>
                  <select
                    id="bt-feed-type"
                    value={feedTypeFilter}
                    onChange={(e) => setFeedTypeFilter(e.target.value as NormalizedOpportunityType | '')}
                    className="mt-1 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-2.5 py-1.5 text-xs font-medium text-black focus:border-black focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white dark:focus:border-white"
                  >
                    <option value="">All Types</option>
                    {NORMALIZED_OPPORTUNITY_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {OPPORTUNITY_TYPE_LABELS[t]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-end gap-2">
                <div>
                  <label htmlFor="bt-feed-mode" className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                    Work Mode
                  </label>
                  <select
                    id="bt-feed-mode"
                    value={feedWorkModeFilter}
                    onChange={(e) => setFeedWorkModeFilter(e.target.value as WorkMode | '')}
                    className="mt-1 rounded-lg border border-neutral-200 bg-neutral-100 px-2.5 py-1.5 text-xs font-medium text-black focus:border-black focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white dark:focus:border-white"
                  >
                    <option value="">All Modes</option>
                    {WORK_MODES.map((wm) => (
                      <option key={wm} value={wm}>
                        {WORK_MODE_LABELS[wm]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="bt-feed-sort" className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                    Sort By
                  </label>
                  <select
                    id="bt-feed-sort"
                    value={feedSortBy}
                    onChange={(e) => setFeedSortBy(e.target.value as OpportunitySortBy)}
                    className="mt-1 rounded-lg border border-neutral-200 bg-neutral-100 px-2.5 py-1.5 text-xs font-medium text-black focus:border-black focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white dark:focus:border-white"
                  >
                    <option value="match_score">Best Match</option>
                    <option value="latest">Latest Posted</option>
                    <option value="salary_high">Highest Salary</option>
                  </select>
                </div>

                {feedSearchMode === 'ai_matched' && (
                  <div>
                    <label htmlFor="bt-feed-min-score" className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                      Min Match
                    </label>
                    <select
                      id="bt-feed-min-score"
                      value={String(feedMinScore)}
                      onChange={(e) => setFeedMinScore(Number(e.target.value))}
                      className="mt-1 rounded-lg border border-neutral-200 bg-neutral-100 px-2.5 py-1.5 text-xs font-medium text-black focus:border-black focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white dark:focus:border-white"
                    >
                      <option value="0">Any (0%+)</option>
                      <option value="40">40%+</option>
                      <option value="60">60%+</option>
                      <option value="80">80%+</option>
                    </select>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => void loadMatchedFeed()}
                  disabled={loadingFeed}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-bold text-black hover:border-black disabled:opacity-50 dark:border-neutral-800 dark:bg-[#141414] dark:text-white dark:hover:border-white"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingFeed ? 'animate-spin' : ''}`} />
                  Refresh Feed
                </button>
              </div>
            </div>
          </section>

          {/* Ranked Matched Cards */}
          {loadingFeed && feedItems.length === 0 ? (
            <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center text-xs text-neutral-600 dark:border-neutral-800 dark:bg-[#0A0A0A] dark:text-neutral-400">
              {feedSearchMode === 'manual'
                ? 'Searching active opportunities across all connected sources…'
                : 'Scoring and ranking opportunities against your Career Intelligence profile…'}
            </div>
          ) : feedItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-neutral-300 bg-white p-8 text-center dark:border-neutral-700 dark:bg-[#0A0A0A]">
              <Sparkles className="mx-auto h-7 w-7 text-neutral-500" />
              <h3 className="mt-2 text-sm font-black text-black dark:text-white">
                No Opportunities Found
              </h3>
              <p className="mx-auto mt-1 max-w-md text-xs text-neutral-600 dark:text-neutral-400">
                Try switching to Manual Search, lowering the minimum match score, or clearing filters. External listings appear once your
                administrator enables and syncs registered sources (ATS boards, RSS/JSON feeds, Schema.org career pages, government feeds, aggregators, or AI web search).
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {feedItems.map((item) => {
                const itemKey = `${item.sourceType}:${item.id}`;
                const breakdownOpen = Boolean(expandedBreakdownIds[itemKey]);
                const isSaving = savingBookmarkKey === itemKey;
                const highMatch = item.match.totalScore >= 70;

                return (
                  <article
                    key={itemKey}
                    className="rounded-2xl border border-neutral-200 bg-white p-5 shadow-xs transition hover:border-black/50 dark:border-neutral-800 dark:bg-[#0A0A0A] dark:hover:border-white/50"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-black text-black dark:text-white">{item.title}</h3>
                          <span className="rounded-full border border-neutral-300 bg-neutral-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-black dark:border-neutral-700 dark:bg-[#141414] dark:text-white">
                            {PROVIDER_LABELS[item.provider]}
                          </span>
                          {item.bookmarkStage && (
                            <span className="rounded-full border border-black bg-black px-2.5 py-0.5 text-[10px] font-bold uppercase text-white dark:border-white dark:bg-white dark:text-black">
                              {BOOKMARK_STAGE_LABELS[item.bookmarkStage]}
                            </span>
                          )}
                        </div>
                        <p className="flex items-center gap-1.5 text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                          <Building2 className="h-3.5 w-3.5 shrink-0" />
                          <span>{item.companyName}</span>
                        </p>
                      </div>

                      {/* Match Score Badge */}
                      <div
                        className={`flex shrink-0 flex-col items-end rounded-xl border px-3 py-1.5 ${
                          highMatch
                            ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                            : 'border-neutral-300 bg-neutral-100 text-black dark:border-neutral-700 dark:bg-[#141414] dark:text-white'
                        }`}
                      >
                        <span className="text-lg font-black leading-none">{item.match.totalScore}%</span>
                        <span className="mt-0.5 text-[10px] font-bold uppercase tracking-wider opacity-80">
                          Match Score
                        </span>
                      </div>
                    </div>

                    {/* Metadata chips (only non-null extracted fields; zero fabricated data) */}
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-neutral-600 dark:text-neutral-400">
                      <span className="rounded-md bg-neutral-100 px-2 py-0.5 font-semibold text-black dark:bg-[#141414] dark:text-neutral-200">
                        {OPPORTUNITY_TYPE_LABELS[item.opportunityType]}
                      </span>
                      <span className="rounded-md bg-neutral-100 px-2 py-0.5 font-semibold text-black dark:bg-[#141414] dark:text-neutral-200">
                        {WORK_MODE_LABELS[item.workMode]}
                      </span>
                      {item.location && (
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3 w-3" />
                          {item.location}
                        </span>
                      )}
                      {item.salaryLabel && (
                        <span className="font-bold text-black dark:text-white">{item.salaryLabel}</span>
                      )}
                      {item.stipendLabel && item.stipendLabel !== item.salaryLabel && (
                        <span className="rounded-md border border-neutral-300 px-2 py-0.5 font-semibold text-black dark:border-neutral-700 dark:text-neutral-200">
                          Stipend: {item.stipendLabel}
                        </span>
                      )}
                      {item.internshipDuration && (
                        <span className="rounded-md border border-neutral-200 px-2 py-0.5 text-neutral-700 dark:border-neutral-800 dark:text-neutral-300">
                          Duration: {item.internshipDuration}
                        </span>
                      )}
                      {item.experienceLevel && (
                        <span className="rounded-md border border-neutral-200 px-2 py-0.5 text-neutral-700 dark:border-neutral-800 dark:text-neutral-300">
                          Exp: {item.experienceLevel}
                        </span>
                      )}
                      {item.qualification && (
                        <span className="rounded-md border border-neutral-200 px-2 py-0.5 text-neutral-700 dark:border-neutral-800 dark:text-neutral-300">
                          Qual: {item.qualification}
                        </span>
                      )}
                      {item.eligibility && (
                        <span className="rounded-md border border-neutral-200 px-2 py-0.5 text-neutral-700 dark:border-neutral-800 dark:text-neutral-300">
                          Eligibility: {item.eligibility}
                        </span>
                      )}
                      {item.postedAt && (
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3 w-3" />
                          Posted {formatDate(item.postedAt)}
                        </span>
                      )}
                      {item.expiresAt && (
                        <span className="inline-flex items-center gap-1 font-medium text-black dark:text-neutral-200">
                          <Calendar className="h-3 w-3" />
                          Deadline {formatDate(item.expiresAt)}
                        </span>
                      )}
                    </div>

                    {/* Description excerpt */}
                    {item.descriptionExcerpt && (
                      <p className="mt-3 line-clamp-3 text-xs leading-5 text-neutral-600 dark:text-neutral-400">
                        {item.descriptionExcerpt}
                      </p>
                    )}

                    {/* Match Reasons */}
                    {item.match.reasons.length > 0 && (
                      <ul className="mt-3 flex flex-wrap gap-1.5">
                        {item.match.reasons.map((reason, idx) => (
                          <li
                            key={idx}
                            className="inline-flex items-center gap-1 rounded-md border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-[11px] font-medium text-black dark:border-neutral-800 dark:bg-[#141414] dark:text-neutral-200"
                          >
                            <CheckCircle2 className="h-3 w-3 shrink-0" />
                            <span>{reason}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    {/* Matched & Missing Skills */}
                    {(item.match.matchedSkills.length > 0 || item.match.missingSkills.length > 0) && (
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        {item.match.matchedSkills.map((skill) => (
                          <span
                            key={`m-${skill}`}
                            className="rounded-full border border-black bg-black px-2.5 py-0.5 text-[11px] font-semibold text-white dark:border-white dark:bg-white dark:text-black"
                          >
                            ✓ {skill}
                          </span>
                        ))}
                        {item.match.missingSkills.map((skill) => (
                          <span
                            key={`g-${skill}`}
                            className="rounded-full border border-dashed border-neutral-400 bg-white px-2.5 py-0.5 text-[11px] font-medium text-neutral-600 dark:border-neutral-600 dark:bg-[#0A0A0A] dark:text-neutral-400"
                          >
                            Gap: {skill}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Expandable 7-Factor Breakdown */}
                    {breakdownOpen && (
                      <div className="mt-4 rounded-xl border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-800 dark:bg-[#141414]">
                        <div className="flex items-center justify-between gap-2 border-b border-neutral-200 pb-2 dark:border-neutral-800">
                          <span className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-black dark:text-white">
                            <SlidersHorizontal className="h-3.5 w-3.5" />
                            7-Factor Hybrid Match Breakdown
                          </span>
                          <span className="text-xs font-black text-black dark:text-white">
                            {item.match.totalScore} / 100 pts
                          </span>
                        </div>
                        <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                          {BREAKDOWN_FACTORS.map((factor) => {
                            const val = item.match[factor.key];
                            const pct = Math.min(100, Math.round((val / factor.max) * 100));
                            return (
                              <div key={factor.key} className="space-y-1">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span className="font-semibold text-black dark:text-neutral-200">
                                    {factor.label}
                                  </span>
                                  <span className="font-bold text-black dark:text-white">
                                    {val} / {factor.max}
                                  </span>
                                </div>
                                <div className="h-1.5 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-800">
                                  <div
                                    className="h-full rounded-full bg-black dark:bg-white"
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Action Bar */}
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-neutral-200 pt-3 dark:border-neutral-800">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => toggleBreakdown(itemKey)}
                          className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-black hover:border-black dark:border-neutral-700 dark:bg-[#141414] dark:text-white dark:hover:border-white"
                        >
                          {breakdownOpen ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                          {breakdownOpen ? 'Hide Score Breakdown' : '7-Factor Breakdown'}
                        </button>

                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => void handleFeedStageChange(item, 'saved')}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition disabled:opacity-50 ${
                            item.bookmarkStage === 'saved'
                              ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                              : 'border-neutral-300 text-black hover:border-black dark:border-neutral-700 dark:text-white dark:hover:border-white'
                          }`}
                        >
                          <Bookmark className="h-3 w-3" />
                          Save
                        </button>

                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => void handleFeedStageChange(item, 'applied')}
                          className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-bold transition disabled:opacity-50 ${
                            item.bookmarkStage === 'applied'
                              ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                              : 'border-neutral-300 text-black hover:border-black dark:border-neutral-700 dark:text-white dark:hover:border-white'
                          }`}
                        >
                          Mark Applied
                        </button>

                        <button
                          type="button"
                          disabled={isSaving}
                          onClick={() => void handleFeedStageChange(item, 'dismissed')}
                          className="rounded-lg border border-neutral-200 px-2.5 py-1.5 text-[11px] font-semibold text-neutral-600 hover:border-black hover:text-black disabled:opacity-50 dark:border-neutral-800 dark:text-neutral-400 dark:hover:border-white dark:hover:text-white"
                        >
                          Dismiss
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {item.sourceType === 'external' &&
                          item.sourceUrl &&
                          item.sourceUrl !== (item.applicationUrl || item.canonicalUrl) && (
                            <a
                              href={item.sourceUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-bold text-black hover:border-black dark:border-neutral-700 dark:bg-[#141414] dark:text-white dark:hover:border-white"
                            >
                              Source Page
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                        {item.sourceType === 'internal' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveView('internal');
                              void openPostingDetail(item.id);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-black px-3.5 py-1.5 text-xs font-bold text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
                          >
                            <Send className="h-3.5 w-3.5" />
                            View &amp; Apply Internally
                          </button>
                        ) : item.applicationUrl || item.canonicalUrl ? (
                          <a
                            href={item.applicationUrl || item.canonicalUrl || undefined}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg bg-black px-3.5 py-1.5 text-xs font-bold text-white hover:bg-neutral-800 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
                          >
                            Apply on {PROVIDER_LABELS[item.provider]}
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        ) : null}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* VIEW 2: SAVED & TRACKED OPPORTUNITIES (DB-BACKED BOOKMARK PIPELINE) */}
      {activeView === 'tracker' && (
        <section
          aria-labelledby="bt-tracker-heading"
          className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 pb-3 dark:border-neutral-800">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-black dark:text-white" />
              <h2 id="bt-tracker-heading" className="text-sm font-black text-black dark:text-white">
                Saved &amp; Tracked Opportunities ({filteredBookmarks.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={() => void loadMatchedFeed()}
              disabled={loadingFeed}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-bold text-black hover:border-black disabled:opacity-50 dark:border-neutral-800 dark:bg-[#141414] dark:text-white dark:hover:border-white"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingFeed ? 'animate-spin' : ''}`} />
              Refresh Tracker
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTrackerStageFilter('all')}
              className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                trackerStageFilter === 'all'
                  ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                  : 'border-neutral-200 text-neutral-600 hover:text-black dark:border-neutral-800 dark:text-neutral-400 dark:hover:text-white'
              }`}
            >
              All ({trackerCounts.all})
            </button>
            {BOOKMARK_STAGES.map((stage) => (
              <button
                key={stage}
                type="button"
                onClick={() => setTrackerStageFilter(stage)}
                className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                  trackerStageFilter === stage
                    ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                    : 'border-neutral-200 text-neutral-600 hover:text-black dark:border-neutral-800 dark:text-neutral-400 dark:hover:text-white'
                }`}
              >
                {BOOKMARK_STAGE_LABELS[stage]} ({trackerCounts[stage]})
              </button>
            ))}
          </div>

          {filteredBookmarks.length === 0 ? (
            <p className="py-6 text-center text-xs text-neutral-600 dark:text-neutral-400">
              No tracked opportunities in this stage yet. Save or mark opportunities from the AI Matched Feed.
            </p>
          ) : (
            <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
              {filteredBookmarks.map((bm) => {
                const draftNote = editingNotes[bm.id] !== undefined ? editingNotes[bm.id] : bm.notes;
                const isSaving = savingTrackerId === bm.id;
                const isArchiving = archivingBookmarkId === bm.id;
                return (
                  <li key={bm.id} className="space-y-3 py-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-black text-black dark:text-white">
                            {bm.opportunityTitle || 'Tracked Opportunity'}
                          </span>
                          <span className="rounded-full border border-neutral-300 bg-neutral-100 px-2 py-0.5 text-[10px] font-bold uppercase text-black dark:border-neutral-700 dark:bg-[#141414] dark:text-white">
                            {bm.provider ? formatLabel(bm.provider) : bm.sourceType}
                          </span>
                        </div>
                        <p className="text-xs text-neutral-600 dark:text-neutral-400">
                          {bm.companyName || 'Organization'}
                          {bm.location ? ` · ${bm.location}` : ''}
                          {bm.appliedAt ? ` · Applied ${formatDate(bm.appliedAt)}` : ` · Updated ${formatDate(bm.updatedAt)}`}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          aria-label={`Tracker stage for ${bm.opportunityTitle || bm.id}`}
                          value={bm.stage}
                          disabled={isSaving}
                          onChange={(e) =>
                            void handleTrackerUpdate(bm, e.target.value as BookmarkStage, draftNote)
                          }
                          className="rounded-lg border border-neutral-300 bg-neutral-100 px-2.5 py-1.5 text-xs font-bold text-black focus:border-black focus:outline-none dark:border-neutral-700 dark:bg-[#141414] dark:text-white dark:focus:border-white"
                        >
                          {BOOKMARK_STAGES.map((st) => (
                            <option key={st} value={st}>
                              {BOOKMARK_STAGE_LABELS[st]}
                            </option>
                          ))}
                        </select>

                        {bm.sourceType === 'internal' && bm.internalPostingId && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveView('internal');
                              void openPostingDetail(bm.internalPostingId!);
                            }}
                            className="rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs font-bold text-black hover:border-black dark:border-neutral-700 dark:text-white dark:hover:border-white"
                          >
                            Open Posting
                          </button>
                        )}

                        {bm.sourceType === 'external' && bm.canonicalUrl && (
                          <a
                            href={bm.canonicalUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs font-bold text-black hover:border-black dark:border-neutral-700 dark:text-white dark:hover:border-white"
                          >
                            Open Link
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        )}

                        <button
                          type="button"
                          disabled={isArchiving}
                          onClick={() => void handleArchiveBookmark(bm)}
                          className="inline-flex items-center gap-1 rounded-lg border border-neutral-300 px-2.5 py-1.5 text-xs font-semibold text-neutral-600 hover:border-black hover:text-black disabled:opacity-50 dark:border-neutral-700 dark:text-neutral-400 dark:hover:border-white dark:hover:text-white"
                        >
                          <Archive className="h-3.5 w-3.5" />
                          {isArchiving ? 'Archiving…' : 'Archive'}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-end gap-2">
                      <div className="min-w-[240px] flex-1">
                        <label
                          htmlFor={`bt-bm-note-${bm.id}`}
                          className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400"
                        >
                          Personal Notes (interview dates, contacts, follow-ups)
                        </label>
                        <input
                          id={`bt-bm-note-${bm.id}`}
                          type="text"
                          maxLength={1500}
                          value={draftNote}
                          onChange={(e) =>
                            setEditingNotes((prev) => ({ ...prev, [bm.id]: e.target.value }))
                          }
                          placeholder="Add private notes for this opportunity…"
                          className="mt-1 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-1.5 text-xs text-black placeholder:text-neutral-500 focus:border-black focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white dark:focus:border-white"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={isSaving || draftNote === bm.notes}
                        onClick={() => void handleTrackerUpdate(bm, bm.stage, draftNote)}
                        className="rounded-lg bg-black px-3 py-1.5 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-40 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
                      >
                        {isSaving ? 'Saving…' : 'Save Note'}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      {/* VIEW 3: INTERNAL PLACEMENT BOARD */}
      {activeView === 'internal' && (
        <div className="space-y-4">
          <section
            aria-label="Internal job board filters"
            className="space-y-3 rounded-2xl border border-neutral-200 bg-white p-4 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]"
          >
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div className="flex flex-1 flex-wrap items-end gap-3">
                <div className="min-w-[200px] flex-1">
                  <label htmlFor="bt-job-search-filter" className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                    Search Internal Placement Postings
                  </label>
                  <div className="relative mt-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
                    <input
                      id="bt-job-search-filter"
                      type="search"
                      value={localSearch}
                      onChange={(e) => setLocalSearch(e.target.value)}
                      placeholder="Role, organization, location, or skill…"
                      className="w-full rounded-lg border border-neutral-200 bg-neutral-100 py-1.5 pl-8 pr-3 text-xs text-black placeholder:text-neutral-500 focus:border-black focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white dark:focus:border-white"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="bt-job-type-filter" className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                    Opportunity Type
                  </label>
                  <select
                    id="bt-job-type-filter"
                    value={jobTypeFilter}
                    onChange={(e) => setJobTypeFilter(e.target.value as JobType | '')}
                    className="mt-1 rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-1.5 text-xs font-medium text-black focus:border-black focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white dark:focus:border-white"
                  >
                    <option value="">All Types</option>
                    {JOB_TYPES.map((jt) => (
                      <option key={jt} value={jt}>
                        {JOB_TYPE_LABELS[jt]}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="bt-work-mode-filter" className="block text-[11px] font-bold text-neutral-600 dark:text-neutral-400">
                    Work Mode
                  </label>
                  <select
                    id="bt-work-mode-filter"
                    value={workModeFilter}
                    onChange={(e) => setWorkModeFilter(e.target.value as WorkMode | '')}
                    className="mt-1 rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-1.5 text-xs font-medium text-black focus:border-black focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white dark:focus:border-white"
                  >
                    <option value="">All Modes</option>
                    {WORK_MODES.map((wm) => (
                      <option key={wm} value={wm}>
                        {WORK_MODE_LABELS[wm]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="button"
                onClick={() => void loadInternalBoard()}
                disabled={loadingInternal}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-bold text-black hover:border-black disabled:opacity-50 dark:border-neutral-800 dark:bg-[#141414] dark:text-white dark:hover:border-white"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loadingInternal ? 'animate-spin' : ''}`} />
                Refresh Board
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 border-t border-neutral-200 pt-3 dark:border-neutral-800">
              {(
                [
                  ['all', 'All'],
                  ['not_applied', 'Not Applied'],
                  ['applied', 'Applied'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setInternalStatusFilter(id)}
                  className={`rounded-full border px-3 py-1 text-[11px] font-semibold transition ${
                    internalStatusFilter === id
                      ? 'border-black bg-black text-white dark:border-white dark:bg-white dark:text-black'
                      : 'border-neutral-200 text-neutral-600 hover:text-black dark:border-neutral-800 dark:text-neutral-400 dark:hover:text-white'
                  }`}
                >
                  {label} ({internalCounts[id]})
                </button>
              ))}
            </div>
          </section>

          <div className="grid gap-6 lg:grid-cols-12">
            <section aria-labelledby="bt-open-postings-heading" className="space-y-3 lg:col-span-5">
              <h2 id="bt-open-postings-heading" className="text-sm font-black text-black dark:text-white">
                Internal Placement Postings ({filteredPostings.length})
              </h2>

              {loadingInternal && postings.length === 0 ? (
                <div className="rounded-2xl border border-neutral-200 bg-white p-6 text-center text-xs text-neutral-600 dark:border-neutral-800 dark:bg-[#0A0A0A] dark:text-neutral-400">
                  Loading internal placement opportunities…
                </div>
              ) : filteredPostings.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-neutral-200 bg-white p-6 text-center text-xs text-neutral-600 dark:border-neutral-800 dark:bg-[#0A0A0A] dark:text-neutral-400">
                  No published internal postings match your current filters yet.
                </div>
              ) : (
                <ul className="space-y-3">
                  {filteredPostings.map((posting) => {
                    const isSelected = selectedPostingId === posting.id;
                    return (
                      <li key={posting.id}>
                        <div
                          className={`rounded-2xl border p-4 transition ${
                            isSelected
                              ? 'border-black bg-neutral-100 ring-1 ring-black/20 dark:border-white dark:bg-[#141414] dark:ring-white/30'
                              : 'border-neutral-200 bg-white hover:border-black/60 dark:border-neutral-800 dark:bg-[#0A0A0A] dark:hover:border-white/60'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => void openPostingDetail(posting.id)}
                              className="min-w-0 flex-1 text-left"
                            >
                              <h3 className="text-sm font-black text-black dark:text-white">{posting.title}</h3>
                              <p className="mt-0.5 flex items-center gap-1 text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                                <Building2 className="h-3.5 w-3.5 shrink-0" />
                                <span className="truncate">{posting.organizationName}</span>
                              </p>
                            </button>

                            {posting.myApplicationStatus && (
                              <span
                                className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                                  APP_STATUS_BADGE[posting.myApplicationStatus]
                                }`}
                              >
                                {formatLabel(posting.myApplicationStatus)}
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => void openPostingDetail(posting.id)}
                            className="mt-2.5 block w-full text-left"
                          >
                            <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-600 dark:text-neutral-400">
                              <span className="rounded-md bg-neutral-100 px-2 py-0.5 font-semibold text-black dark:bg-[#141414] dark:text-neutral-200">
                                {JOB_TYPE_LABELS[posting.jobType]}
                              </span>
                              <span className="rounded-md bg-neutral-100 px-2 py-0.5 font-semibold text-black dark:bg-[#141414] dark:text-neutral-200">
                                {WORK_MODE_LABELS[posting.workMode]}
                              </span>
                              {posting.location && (
                                <span className="inline-flex items-center gap-1">
                                  <MapPin className="h-3 w-3" />
                                  {posting.location}
                                </span>
                              )}
                            </div>

                            {posting.stipendOrSalaryLabel && (
                              <p className="mt-2 text-xs font-bold text-black dark:text-white">
                                {posting.stipendOrSalaryLabel}
                              </p>
                            )}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section
              aria-labelledby="bt-posting-detail-heading"
              className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A] lg:col-span-7"
            >
              {loadingDetail ? (
                <p className="text-xs text-neutral-600 dark:text-neutral-400">Loading posting details…</p>
              ) : !detailPosting ? (
                <div className="grid min-h-[260px] place-items-center text-center">
                  <div className="space-y-2">
                    <Briefcase className="mx-auto h-8 w-8 text-neutral-500" />
                    <h2 id="bt-posting-detail-heading" className="text-sm font-black text-black dark:text-white">
                      Select an Internal Posting to View Details &amp; Apply
                    </h2>
                    <p className="max-w-sm text-xs text-neutral-600 dark:text-neutral-400">
                      Choose any published internal placement opportunity on the left to inspect required skills,
                      compensation, deadline, and submit your application.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="border-b border-neutral-200 pb-4 dark:border-neutral-800">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 id="bt-posting-detail-heading" className="text-lg font-black text-black dark:text-white">
                        {detailPosting.title}
                      </h2>
                      <span className="rounded-full border border-neutral-300 bg-neutral-100 px-2.5 py-0.5 text-[11px] font-bold text-black dark:border-neutral-700 dark:bg-[#141414] dark:text-white">
                        18+ Verified Only
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-semibold text-neutral-600 dark:text-neutral-400">
                      {detailPosting.organizationName} · {JOB_TYPE_LABELS[detailPosting.jobType]} ·{' '}
                      {WORK_MODE_LABELS[detailPosting.workMode]}
                      {detailPosting.location ? ` · ${detailPosting.location}` : ''}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-4 text-xs text-neutral-600 dark:text-neutral-400">
                      {detailPosting.stipendOrSalaryLabel && (
                        <span className="font-bold text-black dark:text-white">
                          {detailPosting.stipendOrSalaryLabel}
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        Deadline: {formatDate(detailPosting.applicationDeadline)}
                      </span>
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                      Role Description
                    </h3>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-black dark:text-neutral-200">
                      {detailPosting.description}
                    </p>
                  </div>

                  {detailPosting.requiredSkills.length > 0 && (
                    <div>
                      <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-400">
                        Required Skills
                      </h3>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {detailPosting.requiredSkills.map((skill) => (
                          <span
                            key={skill}
                            className="rounded-full border border-neutral-200 bg-neutral-100 px-2.5 py-0.5 text-xs font-semibold text-black dark:border-neutral-800 dark:bg-[#141414] dark:text-neutral-200"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="border-t border-neutral-200 pt-4 dark:border-neutral-800">
                    {detailApplication ? (
                      <div className="space-y-2 rounded-xl border border-neutral-200 bg-neutral-100 p-4 dark:border-neutral-800 dark:bg-[#141414]">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-black text-black dark:text-white">Your Application Status</span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                              APP_STATUS_BADGE[detailApplication.status]
                            }`}
                          >
                            {formatLabel(detailApplication.status)}
                          </span>
                        </div>
                        <p className="text-xs text-neutral-600 dark:text-neutral-400">
                          Submitted on {formatDate(detailApplication.submittedAt)}
                        </p>
                        {detailApplication.reviewerNote && (
                          <p className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs text-black dark:border-neutral-700 dark:bg-[#0A0A0A] dark:text-neutral-200">
                            <strong>Reviewer Note:</strong> {detailApplication.reviewerNote}
                          </p>
                        )}
                        {canWithdrawApplication(detailApplication.status) && (
                          <div className="pt-1">
                            <button
                              type="button"
                              disabled={withdrawingId === detailApplication.id}
                              onClick={() => void handleWithdraw(detailApplication.id, detailPosting.id)}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-400 bg-white px-3 py-1.5 text-xs font-bold text-black hover:border-black disabled:opacity-50 dark:border-neutral-600 dark:bg-[#0A0A0A] dark:text-white dark:hover:border-white"
                            >
                              <Undo2 className="h-3.5 w-3.5" />
                              {withdrawingId === detailApplication.id ? 'Withdrawing…' : 'Withdraw Application'}
                            </button>
                          </div>
                        )}
                      </div>
                    ) : (
                      <form onSubmit={(e) => void handleApply(e)} className="space-y-3">
                        <h3 className="text-sm font-black text-black dark:text-white">Submit Application</h3>
                        <div>
                          <label htmlFor="bt-apply-cover-note" className="block text-xs font-bold text-black dark:text-neutral-200">
                            Cover Note (optional, max 3000 characters)
                          </label>
                          <textarea
                            id="bt-apply-cover-note"
                            rows={4}
                            maxLength={3000}
                            value={coverNote}
                            onChange={(e) => setCoverNote(e.target.value)}
                            placeholder="Highlight relevant projects, coursework, or coding experience for this role…"
                            className="mt-1 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-2 text-sm text-black focus:border-black focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white dark:focus:border-white"
                          />
                        </div>
                        <div>
                          <label htmlFor="bt-apply-portfolio" className="block text-xs font-bold text-black dark:text-neutral-200">
                            Portfolio / GitHub / Resume Reference (optional)
                          </label>
                          <input
                            id="bt-apply-portfolio"
                            type="text"
                            maxLength={240}
                            value={portfolioRef}
                            onChange={(e) => setPortfolioRef(e.target.value)}
                            placeholder="Link or reference ID to your public project portfolio"
                            className="mt-1 w-full rounded-lg border border-neutral-200 bg-neutral-100 px-3 py-2 text-sm text-black focus:border-black focus:outline-none dark:border-neutral-800 dark:bg-[#141414] dark:text-white dark:focus:border-white"
                          />
                        </div>
                        <button
                          type="submit"
                          disabled={submitting}
                          className="inline-flex items-center gap-2 rounded-lg bg-black px-4 py-2 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-black dark:hover:bg-neutral-200"
                        >
                          <Send className="h-3.5 w-3.5" />
                          {submitting ? 'Submitting…' : 'Submit Application'}
                        </button>
                      </form>
                    )}
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* VIEW 4: MY INTERNAL APPLICATIONS LEDGER */}
      {activeView === 'applications' && (
        <section
          aria-labelledby="bt-my-apps-heading"
          className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-xs dark:border-neutral-800 dark:bg-[#0A0A0A]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-neutral-200 pb-3 dark:border-neutral-800">
            <h2 id="bt-my-apps-heading" className="text-sm font-black text-black dark:text-white">
              My Placement Applications ({applications.length})
            </h2>
          </div>

          {applications.length === 0 ? (
            <p className="mt-4 text-xs text-neutral-600 dark:text-neutral-400">
              You have not submitted any internal placement applications yet.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-neutral-200 dark:divide-neutral-800">
              {applications.map((app) => (
                <li key={app.id} className="flex flex-wrap items-start justify-between gap-3 py-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-black dark:text-white">{app.postingTitle}</span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                          APP_STATUS_BADGE[app.status]
                        }`}
                      >
                        {formatLabel(app.status)}
                      </span>
                    </div>
                    <p className="text-xs text-neutral-600 dark:text-neutral-400">
                      {app.organizationName} · Posting: {formatLabel(app.postingStatus)} · Submitted{' '}
                      {formatDate(app.submittedAt)}
                    </p>
                    {app.portfolioRef && (
                      <p className="inline-flex items-center gap-1 text-[11px] text-neutral-600 dark:text-neutral-400">
                        <ExternalLink className="h-3 w-3" />
                        Portfolio Ref: {app.portfolioRef}
                      </p>
                    )}
                    {app.reviewerNote && (
                      <p className="text-xs text-black dark:text-neutral-200">
                        <strong>Reviewer Note:</strong> {app.reviewerNote}
                      </p>
                    )}
                  </div>

                  {canWithdrawApplication(app.status) && (
                    <button
                      type="button"
                      disabled={withdrawingId === app.id}
                      onClick={() => void handleWithdraw(app.id, app.postingId)}
                      className="inline-flex items-center gap-1 rounded-lg border border-neutral-400 bg-white px-3 py-1.5 text-xs font-bold text-black hover:border-black disabled:opacity-50 dark:border-neutral-600 dark:bg-[#141414] dark:text-white dark:hover:border-white"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      {withdrawingId === app.id ? 'Withdrawing…' : 'Withdraw'}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <PlacementDrivesPanel />
    </div>
  );
}
