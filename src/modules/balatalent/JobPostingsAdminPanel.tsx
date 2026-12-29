import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Briefcase,
  Building2,
  CheckCircle2,
  Cpu,
  Database,
  Globe,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import {
  EXPERIENCE_LEVELS,
  JOB_TYPES,
  OPPORTUNITY_PROVIDERS,
  REVIEWABLE_JOB_APPLICATION_STATUSES,
  WORK_MODES,
  type BalaTalentJobApplication,
  type BalaTalentJobPosting,
  type ExperienceLevel,
  type JobApplicationStatus,
  type JobPostingStatus,
  type JobType,
  type OpportunityProvider,
  type OpportunityProviderStatus,
  type ReviewableJobApplicationStatus,
  type WorkMode,
} from './api';
import {
  OPPORTUNITY_PROVIDER_KEYS,
  OPPORTUNITY_SOURCE_TYPES,
  RECRUITER_VERIFICATION_STATUSES,
  SOURCE_PERMISSION_STATUSES,
  SOURCE_ROBOTS_POLICIES,
  archiveAdminDiscoverySource,
  createAdminDiscoverySource,
  createManagedJobPosting,
  enqueueAdminDiscoveryJob,
  enqueueAdminDueSourceSyncs,
  fetchAdminDiscoveryJobs,
  fetchAdminDiscoveryOverview,
  fetchAdminDiscoverySources,
  fetchAdminOpportunitySyncRuns,
  fetchAdminRecruiterProfiles,
  fetchDiscoverableTalent,
  fetchManagedJobPostings,
  fetchMyRecruiterProfile,
  fetchPostingApplications,
  formatAuthoringError,
  retryAdminDiscoveryJob,
  reviewAdminRecruiterProfile,
  reviewPostingApplication,
  runAdminDiscoveryDedupeSweep,
  runAdminDiscoveryExpireSweep,
  saveMyRecruiterProfile,
  transitionManagedJobPostingStatus,
  triggerAdminOpportunitySync,
  updateAdminDiscoverySource,
  updateManagedJobPosting,
  type AiUsageCostSummary,
  type AuthoringMode,
  type DiscoverableTalentItem,
  type DiscoveryJobRecord,
  type DiscoveryQueueStats,
  type OpportunityProviderKey,
  type OpportunitySourceRecord,
  type OpportunitySourceType,
  type OpportunitySyncRunRecord,
  type RecruiterProfileRecord,
  type RecruiterVerificationStatus,
  type SourcePermissionStatus,
  type SourceRobotsPolicy,
} from './authoringApi';

export interface JobPostingsAdminPanelProps {
  mode: AuthoringMode;
  onCountChange?: (count: number) => void;
}

type PanelView = 'postings' | 'recruiter' | 'sync' | 'discovery';

const POSTING_STATUS_BADGE: Record<JobPostingStatus, string> = {
  draft: 'bg-neutral-100 text-neutral-800 border-neutral-300',
  published: 'bg-black text-white border-black',
  closed: 'bg-neutral-200 text-neutral-900 border-neutral-400',
  archived: 'bg-neutral-100 text-neutral-500 border-neutral-200',
};

const APP_STATUS_BADGE: Record<JobApplicationStatus, string> = {
  submitted: 'bg-neutral-100 text-neutral-900 border-neutral-300',
  under_review: 'bg-neutral-200 text-neutral-900 border-neutral-400',
  shortlisted: 'bg-black text-white border-black',
  offered: 'bg-black text-white border-black',
  rejected: 'bg-white text-neutral-600 border-neutral-300',
  withdrawn: 'bg-neutral-100 text-neutral-500 border-neutral-200',
};

const VERIFICATION_BADGE: Record<RecruiterVerificationStatus, string> = {
  pending: 'bg-neutral-100 text-neutral-800 border-neutral-300',
  verified: 'bg-black text-white border-black',
  suspended: 'bg-white text-neutral-600 border-neutral-400',
};

function formatLabel(value: string): string {
  return value.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

export function JobPostingsAdminPanel({ mode, onCountChange }: JobPostingsAdminPanelProps) {
  const isAdmin = mode === 'admin';
  const [activeView, setActiveView] = useState<PanelView>('postings');

  const [postings, setPostings] = useState<BalaTalentJobPosting[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Create posting form state
  const [slug, setSlug] = useState('');
  const [title, setTitle] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [jobType, setJobType] = useState<JobType>('internship');
  const [workMode, setWorkMode] = useState<WorkMode>('hybrid');
  const [location, setLocation] = useState('');
  const [stipendOrSalaryLabel, setStipendOrSalaryLabel] = useState('');
  const [applicationDeadline, setApplicationDeadline] = useState('');
  const [requiredSkillsText, setRequiredSkillsText] = useState('');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editOrganization, setEditOrganization] = useState('');
  const [editLocation, setEditLocation] = useState('');
  const [editStipend, setEditStipend] = useState('');
  const [editDeadline, setEditDeadline] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [savingAction, setSavingAction] = useState(false);

  // Applicant review drawer state
  const [reviewPostingId, setReviewPostingId] = useState<string | null>(null);
  const [applicationsByPosting, setApplicationsByPosting] = useState<
    Record<string, BalaTalentJobApplication[]>
  >({});
  const [loadingApps, setLoadingApps] = useState(false);
  const [reviewStatusByApp, setReviewStatusByApp] = useState<
    Record<string, ReviewableJobApplicationStatus>
  >({});
  const [reviewNoteByApp, setReviewNoteByApp] = useState<Record<string, string>>({});

  // Phase 09: Recruiter Profile (Institution) & Verification Queue (Admin)
  const [myRecruiterProfile, setMyRecruiterProfile] = useState<RecruiterProfileRecord | null>(null);
  const [recCompanyName, setRecCompanyName] = useState('');
  const [recCompanyDomain, setRecCompanyDomain] = useState('');
  const [recCompanyWebsite, setRecCompanyWebsite] = useState('');
  const [recIndustry, setRecIndustry] = useState('');
  const [recCity, setRecCity] = useState('');
  const [savingRecruiter, setSavingRecruiter] = useState(false);

  const [adminRecruiters, setAdminRecruiters] = useState<RecruiterProfileRecord[]>([]);
  const [reviewRecStatusById, setReviewRecStatusById] = useState<
    Record<string, RecruiterVerificationStatus>
  >({});
  const [reviewRecQuotaById, setReviewRecQuotaById] = useState<Record<string, string>>({});
  const [loadingRecruiters, setLoadingRecruiters] = useState(false);

  // Phase 09: 18+ Opted-In Talent Discovery
  const [talentList, setTalentList] = useState<DiscoverableTalentItem[]>([]);
  const [talentTotal, setTalentTotal] = useState(0);
  const [talentLoading, setTalentLoading] = useState(false);
  const [talentError, setTalentError] = useState<string | null>(null);
  const [talentQuery, setTalentQuery] = useState('');
  const [talentSkill, setTalentSkill] = useState('');
  const [talentWorkMode, setTalentWorkMode] = useState<WorkMode | ''>('');
  const [talentExpLevel, setTalentExpLevel] = useState<ExperienceLevel | ''>('');

  // Phase 09: Super Admin External Opportunity Sync
  const [syncRuns, setSyncRuns] = useState<OpportunitySyncRunRecord[]>([]);
  const [syncProviders, setSyncProviders] = useState<OpportunityProviderStatus[]>([]);
  const [syncLoading, setSyncLoading] = useState(false);
  const [syncRunning, setSyncRunning] = useState(false);
  const [selectedSyncProvider, setSelectedSyncProvider] = useState<OpportunityProvider | 'all'>('all');
  const [syncQuery, setSyncQuery] = useState('');
  const [syncLocation, setSyncLocation] = useState('');

  // Phase 5: Hybrid Discovery Engine Admin Dashboard (Registry, Queue, Costs & Maintenance)
  const [discoveryStats, setDiscoveryStats] = useState<DiscoveryQueueStats | null>(null);
  const [aiCostSummary, setAiCostSummary] = useState<AiUsageCostSummary | null>(null);
  const [costWindowDays, setCostWindowDays] = useState<number>(30);
  const [discoverySources, setDiscoverySources] = useState<OpportunitySourceRecord[]>([]);
  const [discoveryJobs, setDiscoveryJobs] = useState<DiscoveryJobRecord[]>([]);
  const [discoveryLoading, setDiscoveryLoading] = useState(false);
  const [discoveryActionBusy, setDiscoveryActionBusy] = useState(false);
  const [sourceTypeFilter, setSourceTypeFilter] = useState<OpportunitySourceType | ''>('');
  const [permissionFilter, setPermissionFilter] = useState<SourcePermissionStatus | ''>('');

  // Create Opportunity Source form state
  const [srcName, setSrcName] = useState('');
  const [srcDomain, setSrcDomain] = useState('');
  const [srcType, setSrcType] = useState<OpportunitySourceType>('ats_board');
  const [srcProviderKey, setSrcProviderKey] = useState<OpportunityProviderKey>('greenhouse');
  const [srcPermission, setSrcPermission] = useState<SourcePermissionStatus>('pending_review');
  const [srcRobotsPolicy, setSrcRobotsPolicy] = useState<SourceRobotsPolicy>('respect_strict');
  const [srcAllowPlaywright, setSrcAllowPlaywright] = useState(false);
  const [srcSyncFreq, setSrcSyncFreq] = useState('360');
  const [srcRateLimit, setSrcRateLimit] = useState('30');
  const [srcLicensing, setSrcLicensing] = useState('');
  const [srcFeedUrl, setSrcFeedUrl] = useState('');
  const [srcBoardToken, setSrcBoardToken] = useState('');
  const [srcQuery, setSrcQuery] = useState('');
  const [srcEnabled, setSrcEnabled] = useState(false);

  const loadPostings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchManagedJobPostings(mode);
      setPostings(res.postings);
      onCountChange?.(res.postings.length);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setLoading(false);
    }
  }, [mode, onCountChange]);

  const loadRecruiterData = useCallback(async () => {
    setLoadingRecruiters(true);
    setError(null);
    try {
      if (isAdmin) {
        const res = await fetchAdminRecruiterProfiles();
        setAdminRecruiters(res.profiles);
        const statuses: Record<string, RecruiterVerificationStatus> = {};
        const quotas: Record<string, string> = {};
        for (const p of res.profiles) {
          statuses[p.id] = p.verificationStatus;
          quotas[p.id] = String(p.allowedPostingQuota);
        }
        setReviewRecStatusById(statuses);
        setReviewRecQuotaById(quotas);
      } else {
        const res = await fetchMyRecruiterProfile();
        setMyRecruiterProfile(res.profile);
        if (res.profile) {
          setRecCompanyName(res.profile.companyName);
          setRecCompanyDomain(res.profile.companyDomain);
          setRecCompanyWebsite(res.profile.companyWebsite);
          setRecIndustry(res.profile.industry);
          setRecCity(res.profile.headquartersCity);
        }
      }
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setLoadingRecruiters(false);
    }
  }, [isAdmin]);

  const loadTalent = useCallback(async () => {
    setTalentLoading(true);
    setTalentError(null);
    try {
      const res = await fetchDiscoverableTalent(mode, {
        q: talentQuery.trim() || undefined,
        skill: talentSkill.trim() || undefined,
        workMode: talentWorkMode || undefined,
        experienceLevel: talentExpLevel || undefined,
        limit: 30,
      });
      setTalentList(res.candidates);
      setTalentTotal(res.totalCount);
    } catch (err) {
      setTalentError(formatAuthoringError(err));
      setTalentList([]);
      setTalentTotal(0);
    } finally {
      setTalentLoading(false);
    }
  }, [mode, talentQuery, talentSkill, talentWorkMode, talentExpLevel]);

  const loadSyncRuns = useCallback(async () => {
    if (!isAdmin) return;
    setSyncLoading(true);
    setError(null);
    try {
      const res = await fetchAdminOpportunitySyncRuns(30);
      setSyncRuns(res.runs);
      setSyncProviders(res.providers);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setSyncLoading(false);
    }
  }, [isAdmin]);

  const loadDiscoveryDashboard = useCallback(async () => {
    if (!isAdmin) return;
    setDiscoveryLoading(true);
    setError(null);
    try {
      const [overviewRes, sourcesRes, jobsRes] = await Promise.all([
        fetchAdminDiscoveryOverview(costWindowDays),
        fetchAdminDiscoverySources({
          sourceType: sourceTypeFilter || undefined,
          permissionStatus: permissionFilter || undefined,
        }),
        fetchAdminDiscoveryJobs(40),
      ]);
      setDiscoveryStats(overviewRes.stats);
      setAiCostSummary(overviewRes.aiCosts);
      setDiscoverySources(sourcesRes.sources);
      setDiscoveryJobs(jobsRes.jobs);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setDiscoveryLoading(false);
    }
  }, [isAdmin, costWindowDays, sourceTypeFilter, permissionFilter]);

  useEffect(() => {
    void loadPostings();
  }, [loadPostings]);

  useEffect(() => {
    if (activeView === 'recruiter') {
      void loadRecruiterData();
      void loadTalent();
    } else if (activeView === 'sync' && isAdmin) {
      void loadSyncRuns();
    } else if (activeView === 'discovery' && isAdmin) {
      void loadDiscoveryDashboard();
    }
  }, [activeView, isAdmin, loadRecruiterData, loadTalent, loadSyncRuns, loadDiscoveryDashboard]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    setNotice(null);
    try {
      const requiredSkills = requiredSkillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const { posting } = await createManagedJobPosting(mode, {
        slug: slug.trim().toLowerCase(),
        title: title.trim(),
        organizationName: organizationName.trim(),
        jobType,
        workMode,
        location: location.trim(),
        description: description.trim(),
        requiredSkills,
        stipendOrSalaryLabel: stipendOrSalaryLabel.trim(),
        applicationDeadline: applicationDeadline.trim() ? applicationDeadline.trim() : null,
      });
      setPostings((prev) => {
        const next = [posting, ...prev];
        onCountChange?.(next.length);
        return next;
      });
      setSlug('');
      setTitle('');
      setOrganizationName('');
      setLocation('');
      setStipendOrSalaryLabel('');
      setApplicationDeadline('');
      setRequiredSkillsText('');
      setDescription('');
      setNotice(`Draft 18+ job posting "${posting.title}" created. Publish it when ready for adult learners.`);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setCreating(false);
    }
  };

  const handleSaveEdit = async (postingId: string) => {
    setSavingAction(true);
    setError(null);
    setNotice(null);
    try {
      const { posting } = await updateManagedJobPosting(mode, postingId, {
        title: editTitle.trim(),
        organizationName: editOrganization.trim(),
        location: editLocation.trim(),
        stipendOrSalaryLabel: editStipend.trim(),
        applicationDeadline: editDeadline.trim() ? editDeadline.trim() : null,
        description: editDescription.trim(),
      });
      setPostings((prev) => prev.map((item) => (item.id === posting.id ? { ...item, ...posting } : item)));
      setEditingId(null);
      setNotice(`Updated job posting "${posting.title}".`);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setSavingAction(false);
    }
  };

  const handleTransitionStatus = async (postingId: string, nextStatus: JobPostingStatus) => {
    setSavingAction(true);
    setError(null);
    setNotice(null);
    try {
      const { posting } = await transitionManagedJobPostingStatus(mode, postingId, nextStatus);
      setPostings((prev) => prev.map((item) => (item.id === posting.id ? { ...item, ...posting } : item)));
      setNotice(`Job posting "${posting.title}" is now ${posting.status}.`);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setSavingAction(false);
    }
  };

  const handleToggleApplicants = async (postingId: string) => {
    if (reviewPostingId === postingId) {
      setReviewPostingId(null);
      return;
    }
    setReviewPostingId(postingId);
    setLoadingApps(true);
    setError(null);
    try {
      const { applications } = await fetchPostingApplications(mode, postingId);
      setApplicationsByPosting((prev) => ({ ...prev, [postingId]: applications }));
      const nextStatuses: Record<string, ReviewableJobApplicationStatus> = {};
      const nextNotes: Record<string, string> = {};
      for (const app of applications) {
        nextStatuses[app.id] =
          app.status === 'shortlisted' || app.status === 'rejected' || app.status === 'offered'
            ? app.status
            : 'under_review';
        nextNotes[app.id] = app.reviewerNote ?? '';
      }
      setReviewStatusByApp((prev) => ({ ...prev, ...nextStatuses }));
      setReviewNoteByApp((prev) => ({ ...prev, ...nextNotes }));
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setLoadingApps(false);
    }
  };

  const handleReviewApplication = async (postingId: string, applicationId: string) => {
    setSavingAction(true);
    setError(null);
    setNotice(null);
    try {
      const status = reviewStatusByApp[applicationId] ?? 'under_review';
      const reviewerNote = (reviewNoteByApp[applicationId] ?? '').trim();
      const { application } = await reviewPostingApplication(mode, postingId, applicationId, {
        status,
        reviewerNote,
      });
      setApplicationsByPosting((prev) => ({
        ...prev,
        [postingId]: (prev[postingId] ?? []).map((item) =>
          item.id === application.id ? application : item,
        ),
      }));
      setNotice(`Application marked as ${formatLabel(application.status)}.`);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setSavingAction(false);
    }
  };

  const handleSaveRecruiterProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRecruiter(true);
    setError(null);
    setNotice(null);
    try {
      const { profile } = await saveMyRecruiterProfile({
        companyName: recCompanyName.trim(),
        companyDomain: recCompanyDomain.trim(),
        companyWebsite: recCompanyWebsite.trim(),
        industry: recIndustry.trim(),
        headquartersCity: recCity.trim(),
      });
      setMyRecruiterProfile(profile);
      setNotice(
        profile.verificationStatus === 'verified'
          ? `Recruiter profile for "${profile.companyName}" updated.`
          : `Recruiter profile for "${profile.companyName}" saved (status: ${profile.verificationStatus}).`,
      );
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setSavingRecruiter(false);
    }
  };

  const handleReviewRecruiter = async (profileId: string) => {
    setSavingRecruiter(true);
    setError(null);
    setNotice(null);
    try {
      const verificationStatus = reviewRecStatusById[profileId] ?? 'pending';
      const parsedQuota = Number(reviewRecQuotaById[profileId]);
      const { profile } = await reviewAdminRecruiterProfile(profileId, {
        verificationStatus,
        allowedPostingQuota: Number.isFinite(parsedQuota) ? Math.max(0, Math.min(500, Math.floor(parsedQuota))) : undefined,
      });
      setAdminRecruiters((prev) => prev.map((item) => (item.id === profile.id ? profile : item)));
      setNotice(`Recruiter "${profile.companyName}" updated to ${profile.verificationStatus} (quota: ${profile.allowedPostingQuota}).`);
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setSavingRecruiter(false);
    }
  };

  const handleRunOpportunitySync = async (e: React.FormEvent) => {
    e.preventDefault();
    setSyncRunning(true);
    setError(null);
    setNotice(null);
    try {
      const payload: {
        providers?: OpportunityProvider[];
        query?: string;
        location?: string;
      } = {};
      if (selectedSyncProvider !== 'all') {
        payload.providers = [selectedSyncProvider];
      }
      if (syncQuery.trim()) payload.query = syncQuery.trim();
      if (syncLocation.trim()) payload.location = syncLocation.trim();
      const { runs } = await triggerAdminOpportunitySync(payload);
      const totalUpserted = runs.reduce((acc, r) => acc + r.upsertedCount, 0);
      setNotice(
        `Sync completed across ${runs.length} provider${runs.length === 1 ? '' : 's'} (${totalUpserted} opportunities upserted).`,
      );
      await loadSyncRuns();
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setSyncRunning(false);
    }
  };

  const handleCreateDiscoverySource = async (e: React.FormEvent) => {
    e.preventDefault();
    setDiscoveryActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      const configJson: Record<string, unknown> = {};
      if (srcFeedUrl.trim()) {
        if (srcType === 'company_crawl') {
          configJson.careerUrl = srcFeedUrl.trim();
        } else {
          configJson.feedUrl = srcFeedUrl.trim();
        }
      }
      if (srcBoardToken.trim()) configJson.boardToken = srcBoardToken.trim();
      if (srcQuery.trim()) configJson.query = srcQuery.trim();
      const parsedFreq = Number(srcSyncFreq);
      const parsedRpm = Number(srcRateLimit);
      const { source } = await createAdminDiscoverySource({
        name: srcName.trim(),
        domain: srcDomain.trim().toLowerCase(),
        sourceType: srcType,
        providerKey: srcProviderKey,
        permissionStatus: srcPermission,
        robotsPolicy: srcRobotsPolicy,
        allowPlaywright: srcType === 'company_crawl' ? srcAllowPlaywright : false,
        syncFrequencyMinutes: Number.isFinite(parsedFreq) ? Math.max(15, Math.min(10080, Math.floor(parsedFreq))) : 360,
        rateLimitRpm: Number.isFinite(parsedRpm) ? Math.max(1, Math.min(600, Math.floor(parsedRpm))) : 30,
        licensingConditions: srcLicensing.trim(),
        configJson,
        enabled: srcPermission === 'authorized' ? srcEnabled : false,
      });
      setSrcName('');
      setSrcDomain('');
      setSrcLicensing('');
      setSrcFeedUrl('');
      setSrcBoardToken('');
      setSrcQuery('');
      setSrcAllowPlaywright(false);
      setSrcEnabled(false);
      setNotice(`Registered opportunity source "${source.name}" (${source.domain}).`);
      await loadDiscoveryDashboard();
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setDiscoveryActionBusy(false);
    }
  };

  const handleUpdateSourceQuick = async (
    sourceId: string,
    patch: {
      permissionStatus?: SourcePermissionStatus;
      enabled?: boolean;
      allowPlaywright?: boolean;
    },
    label: string,
  ) => {
    setDiscoveryActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      await updateAdminDiscoverySource(sourceId, patch);
      setNotice(label);
      await loadDiscoveryDashboard();
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setDiscoveryActionBusy(false);
    }
  };

  const handleArchiveSource = async (source: OpportunitySourceRecord) => {
    setDiscoveryActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      await archiveAdminDiscoverySource(source.id);
      setNotice(`Archived opportunity source "${source.name}".`);
      await loadDiscoveryDashboard();
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setDiscoveryActionBusy(false);
    }
  };

  const handleEnqueueSourceSync = async (source: OpportunitySourceRecord) => {
    setDiscoveryActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      await enqueueAdminDiscoveryJob({ jobType: 'source_sync', sourceId: source.id });
      setNotice(`Enqueued sync job for "${source.name}".`);
      await loadDiscoveryDashboard();
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setDiscoveryActionBusy(false);
    }
  };

  const handleEnqueueDueSyncs = async () => {
    setDiscoveryActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      const { enqueuedCount } = await enqueueAdminDueSourceSyncs();
      setNotice(`Enqueued ${enqueuedCount} due source sync job${enqueuedCount === 1 ? '' : 's'}.`);
      await loadDiscoveryDashboard();
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setDiscoveryActionBusy(false);
    }
  };

  const handleEnqueueAiClassify = async () => {
    setDiscoveryActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      await enqueueAdminDiscoveryJob({ jobType: 'ai_classify', payloadJson: { batchSize: 15 } });
      setNotice('Enqueued AI job classification & skill extraction batch (up to 15 listings).');
      await loadDiscoveryDashboard();
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setDiscoveryActionBusy(false);
    }
  };

  const handleRunDedupeSweep = async () => {
    setDiscoveryActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await runAdminDiscoveryDedupeSweep();
      setNotice(`Deduplication sweep scanned ${res.scanned} active listings and merged ${res.duplicatesMarked} duplicate${res.duplicatesMarked === 1 ? '' : 's'}.`);
      await loadDiscoveryDashboard();
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setDiscoveryActionBusy(false);
    }
  };

  const handleRunExpireSweep = async () => {
    setDiscoveryActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await runAdminDiscoveryExpireSweep(45);
      setNotice(`Expired listings sweep deactivated ${res.expiredCount} stale or past-deadline listing${res.expiredCount === 1 ? '' : 's'}.`);
      await loadDiscoveryDashboard();
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setDiscoveryActionBusy(false);
    }
  };

  const handleRetryDiscoveryJob = async (jobId: string) => {
    setDiscoveryActionBusy(true);
    setError(null);
    setNotice(null);
    try {
      await retryAdminDiscoveryJob(jobId);
      setNotice('Discovery job re-queued for immediate retry.');
      await loadDiscoveryDashboard();
    } catch (err) {
      setError(formatAuthoringError(err));
    } finally {
      setDiscoveryActionBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Monochrome Sub-View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-neutral-200 bg-white p-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveView('postings')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              activeView === 'postings'
                ? 'bg-black text-white'
                : 'border border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-100'
            }`}
          >
            <Briefcase className="h-3.5 w-3.5" />
            Job Postings &amp; Applicants ({postings.length})
          </button>

          <button
            type="button"
            onClick={() => setActiveView('recruiter')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
              activeView === 'recruiter'
                ? 'bg-black text-white'
                : 'border border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-100'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            {isAdmin ? 'Recruiter Verification & 18+ Talent' : 'Recruiter Profile & 18+ Talent'}
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => setActiveView('sync')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                activeView === 'sync'
                  ? 'bg-black text-white'
                  : 'border border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-100'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              External Opportunity Sync
            </button>
          )}

          {isAdmin && (
            <button
              type="button"
              onClick={() => setActiveView('discovery')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                activeView === 'discovery'
                  ? 'bg-black text-white'
                  : 'border border-neutral-300 bg-white text-neutral-800 hover:bg-neutral-100'
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              Discovery Engine &amp; Sources
            </button>
          )}
        </div>

        <span className="inline-flex items-center gap-1 rounded-full border border-neutral-300 bg-neutral-50 px-2.5 py-1 text-[11px] font-bold text-neutral-800">
          <ShieldCheck className="h-3.5 w-3.5" />
          ADR-002 18+ Enforced
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-neutral-900 bg-neutral-100 px-4 py-3 text-xs font-medium text-neutral-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-black" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-xl border border-neutral-300 bg-neutral-50 px-4 py-3 text-xs font-medium text-neutral-900"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-black" />
          <span>{notice}</span>
        </div>
      )}

      {/* ================================================================== */}
      {/* VIEW 1: INTERNAL JOB POSTINGS & APPLICANTS                         */}
      {/* ================================================================== */}
      {activeView === 'postings' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-neutral-200 bg-neutral-50 px-4 py-3 text-xs text-neutral-800">
            <p className="leading-5">
              <strong>Adult-Only (18+) Internal Placement Board:</strong> All postings authored here enforce{' '}
              <code>adult_only = true</code> and <code>source_kind = &apos;internal&apos;</code>. Only verified 18+
              learners who opted into recruitment can view or apply.
            </p>
            <button
              type="button"
              onClick={() => void loadPostings()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-bold text-neutral-900 hover:bg-neutral-100 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh Postings
            </button>
          </div>

          {/* Create Draft Job Posting Form */}
          <form
            onSubmit={(e) => void handleCreate(e)}
            className="rounded-2xl border border-neutral-200 bg-white p-5"
          >
            <h2 className="flex items-center gap-2 text-base font-black text-black">
              <Plus className="h-4 w-4 text-black" />
              Create Draft 18+ Job / Placement Posting
            </h2>
            <p className="mt-1 text-xs text-neutral-600">
              New postings start in <strong>draft</strong> status. Publish when ready to accept verified adult applications.
            </p>

            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className="block text-xs font-bold text-neutral-800">
                Slug (lowercase, hyphens)
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={80}
                  placeholder="junior-fullstack-intern-2026"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm font-normal"
                />
              </label>

              <label className="block text-xs font-bold text-neutral-800">
                Role Title
                <input
                  type="text"
                  required
                  minLength={3}
                  maxLength={160}
                  placeholder="Junior Full-Stack Engineering Intern"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm font-normal"
                />
              </label>

              <label className="block text-xs font-bold text-neutral-800">
                Organisation / Employer Name
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={160}
                  placeholder="Acme Systems Pvt. Ltd."
                  value={organizationName}
                  onChange={(e) => setOrganizationName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm font-normal"
                />
              </label>

              <label className="block text-xs font-bold text-neutral-800">
                Job Type
                <select
                  value={jobType}
                  onChange={(e) => setJobType(e.target.value as JobType)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-normal"
                >
                  {JOB_TYPES.map((jt) => (
                    <option key={jt} value={jt}>
                      {formatLabel(jt)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-bold text-neutral-800">
                Work Mode
                <select
                  value={workMode}
                  onChange={(e) => setWorkMode(e.target.value as WorkMode)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-normal"
                >
                  {WORK_MODES.map((wm) => (
                    <option key={wm} value={wm}>
                      {formatLabel(wm)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-bold text-neutral-800">
                Location
                <input
                  type="text"
                  maxLength={160}
                  placeholder="Indore, MP / Remote"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm font-normal"
                />
              </label>

              <label className="block text-xs font-bold text-neutral-800">
                Stipend or Salary Label
                <input
                  type="text"
                  maxLength={120}
                  placeholder="INR 20,000 / month"
                  value={stipendOrSalaryLabel}
                  onChange={(e) => setStipendOrSalaryLabel(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm font-normal"
                />
              </label>

              <label className="block text-xs font-bold text-neutral-800">
                Application Deadline (optional)
                <input
                  type="date"
                  value={applicationDeadline}
                  onChange={(e) => setApplicationDeadline(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm font-normal"
                />
              </label>

              <label className="block text-xs font-bold text-neutral-800">
                Required Skills (comma-separated)
                <input
                  type="text"
                  placeholder="TypeScript, React, PostgreSQL"
                  value={requiredSkillsText}
                  onChange={(e) => setRequiredSkillsText(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm font-normal"
                />
              </label>
            </div>

            <label className="mt-4 block text-xs font-bold text-neutral-800">
              Role Description (min 20 characters)
              <textarea
                required
                minLength={20}
                maxLength={10000}
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe responsibilities, eligibility, selection rounds, and learning/placement outcomes."
                className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm font-normal"
              />
            </label>

            <div className="mt-4">
              <button
                type="submit"
                disabled={creating}
                className="rounded-lg bg-black px-4 py-2 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-60"
              >
                {creating ? 'Creating Draft…' : 'Create Draft Posting'}
              </button>
            </div>
          </form>

          {/* Managed Postings List */}
          <div className="space-y-4">
            {postings.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-neutral-300 bg-white p-8 text-center text-sm text-neutral-600">
                <Briefcase className="mx-auto mb-2 h-6 w-6 text-neutral-400" />
                No placement postings authored in this scope yet. Create your first draft posting above.
              </div>
            ) : (
              postings.map((posting) => {
                const isEditing = editingId === posting.id;
                const isReviewing = reviewPostingId === posting.id;
                const apps = applicationsByPosting[posting.id] ?? [];

                return (
                  <article
                    key={posting.id}
                    className="rounded-2xl border border-neutral-200 bg-white p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-black text-black">{posting.title}</h3>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                              POSTING_STATUS_BADGE[posting.status]
                            }`}
                          >
                            {posting.status}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full border border-neutral-300 bg-neutral-50 px-2.5 py-0.5 text-[11px] font-bold text-neutral-800">
                            <ShieldCheck className="h-3 w-3" />
                            18+ Adult Only
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-neutral-600">
                          <code>{posting.slug}</code> · {posting.organizationName} · {formatLabel(posting.jobType)} ·{' '}
                          {formatLabel(posting.workMode)}
                          {posting.location ? ` · ${posting.location}` : ''} ·{' '}
                          <strong>{posting.applicationCount ?? 0}</strong> application
                          {(posting.applicationCount ?? 0) === 1 ? '' : 's'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (isEditing) {
                              setEditingId(null);
                            } else {
                              setEditingId(posting.id);
                              setEditTitle(posting.title);
                              setEditOrganization(posting.organizationName);
                              setEditLocation(posting.location);
                              setEditStipend(posting.stipendOrSalaryLabel);
                              setEditDeadline(posting.applicationDeadline ?? '');
                              setEditDescription(posting.description);
                            }
                          }}
                          className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-bold text-neutral-800 hover:bg-neutral-100"
                        >
                          {isEditing ? 'Cancel Edit' : 'Edit'}
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleToggleApplicants(posting.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-neutral-900 bg-white px-3 py-1.5 text-xs font-bold text-black hover:bg-neutral-100"
                        >
                          <Users className="h-3.5 w-3.5" />
                          {isReviewing ? 'Hide Applicants' : `Applicants (${posting.applicationCount ?? 0})`}
                        </button>

                        {(posting.status === 'draft' || posting.status === 'closed') && (
                          <button
                            type="button"
                            disabled={savingAction}
                            onClick={() => void handleTransitionStatus(posting.id, 'published')}
                            className="rounded-lg bg-black px-3 py-1.5 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-60"
                          >
                            Publish
                          </button>
                        )}

                        {posting.status === 'published' && (
                          <button
                            type="button"
                            disabled={savingAction}
                            onClick={() => void handleTransitionStatus(posting.id, 'closed')}
                            className="rounded-lg border border-neutral-400 bg-neutral-100 px-3 py-1.5 text-xs font-bold text-neutral-900 hover:bg-neutral-200 disabled:opacity-60"
                          >
                            Close
                          </button>
                        )}

                        {posting.status === 'archived' && (
                          <button
                            type="button"
                            disabled={savingAction}
                            onClick={() => void handleTransitionStatus(posting.id, 'draft')}
                            className="rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-1.5 text-xs font-bold text-neutral-900 hover:bg-neutral-100 disabled:opacity-60"
                          >
                            Restore Draft
                          </button>
                        )}

                        {posting.status !== 'archived' && (
                          <button
                            type="button"
                            disabled={savingAction}
                            onClick={() => void handleTransitionStatus(posting.id, 'archived')}
                            className="rounded-lg border border-neutral-300 px-3 py-1.5 text-xs font-bold text-neutral-600 hover:bg-neutral-100 disabled:opacity-60"
                          >
                            Archive
                          </button>
                        )}
                      </div>
                    </div>

                    {isEditing && (
                      <div className="mt-4 space-y-3 rounded-xl border border-neutral-200 bg-neutral-50 p-4">
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          <label className="block text-xs font-bold text-neutral-800">
                            Role Title
                            <input
                              type="text"
                              value={editTitle}
                              onChange={(e) => setEditTitle(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm font-normal"
                            />
                          </label>
                          <label className="block text-xs font-bold text-neutral-800">
                            Organisation
                            <input
                              type="text"
                              value={editOrganization}
                              onChange={(e) => setEditOrganization(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm font-normal"
                            />
                          </label>
                          <label className="block text-xs font-bold text-neutral-800">
                            Location
                            <input
                              type="text"
                              value={editLocation}
                              onChange={(e) => setEditLocation(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm font-normal"
                            />
                          </label>
                          <label className="block text-xs font-bold text-neutral-800">
                            Stipend / Salary
                            <input
                              type="text"
                              value={editStipend}
                              onChange={(e) => setEditStipend(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm font-normal"
                            />
                          </label>
                          <label className="block text-xs font-bold text-neutral-800">
                            Deadline
                            <input
                              type="date"
                              value={editDeadline}
                              onChange={(e) => setEditDeadline(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm font-normal"
                            />
                          </label>
                        </div>
                        <label className="block text-xs font-bold text-neutral-800">
                          Description
                          <textarea
                            rows={3}
                            value={editDescription}
                            onChange={(e) => setEditDescription(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm font-normal"
                          />
                        </label>
                        <button
                          type="button"
                          disabled={savingAction}
                          onClick={() => void handleSaveEdit(posting.id)}
                          className="rounded-lg bg-black px-4 py-1.5 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-60"
                        >
                          Save Changes
                        </button>
                      </div>
                    )}

                    {isReviewing && (
                      <div className="mt-4 space-y-3 rounded-xl border border-neutral-300 bg-neutral-50 p-4">
                        <h4 className="text-xs font-black uppercase tracking-wide text-black">
                          Applications for {posting.title}
                        </h4>

                        {loadingApps ? (
                          <p className="text-xs text-neutral-600">Loading applications…</p>
                        ) : apps.length === 0 ? (
                          <p className="text-xs text-neutral-600">No applications received for this posting yet.</p>
                        ) : (
                          <ul className="space-y-3">
                            {apps.map((app) => {
                              const isWithdrawn = app.status === 'withdrawn';
                              return (
                                <li
                                  key={app.id}
                                  className="space-y-2 rounded-xl border border-neutral-200 bg-white p-3.5 text-xs"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="font-bold text-neutral-900">
                                      Applicant: <code>{app.userId}</code> · Verified {app.ageBandSnapshot}
                                    </span>
                                    <span
                                      className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                                        APP_STATUS_BADGE[app.status]
                                      }`}
                                    >
                                      {formatLabel(app.status)}
                                    </span>
                                  </div>
                                  {app.coverNote && (
                                    <p className="whitespace-pre-wrap text-neutral-700">{app.coverNote}</p>
                                  )}
                                  {app.portfolioRef && (
                                    <p className="text-neutral-600">
                                      Portfolio Ref: <code>{app.portfolioRef}</code>
                                    </p>
                                  )}

                                  {!isWithdrawn && (
                                    <div className="grid gap-2 border-t border-neutral-200 pt-2 sm:grid-cols-12">
                                      <select
                                        aria-label={`Review status for ${app.userId}`}
                                        value={reviewStatusByApp[app.id] ?? 'under_review'}
                                        onChange={(e) =>
                                          setReviewStatusByApp((prev) => ({
                                            ...prev,
                                            [app.id]: e.target.value as ReviewableJobApplicationStatus,
                                          }))
                                        }
                                        className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-3"
                                      >
                                        {REVIEWABLE_JOB_APPLICATION_STATUSES.map((st) => (
                                          <option key={st} value={st}>
                                            {formatLabel(st)}
                                          </option>
                                        ))}
                                      </select>
                                      <input
                                        type="text"
                                        maxLength={1000}
                                        aria-label={`Reviewer note for ${app.userId}`}
                                        placeholder="Optional reviewer note visible to applicant"
                                        value={reviewNoteByApp[app.id] ?? ''}
                                        onChange={(e) =>
                                          setReviewNoteByApp((prev) => ({
                                            ...prev,
                                            [app.id]: e.target.value,
                                          }))
                                        }
                                        className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-7"
                                      />
                                      <button
                                        type="button"
                                        disabled={savingAction}
                                        onClick={() => void handleReviewApplication(posting.id, app.id)}
                                        className="rounded-lg bg-black px-3 py-1.5 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-50 sm:col-span-2"
                                      >
                                        Save Review
                                      </button>
                                    </div>
                                  )}
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </div>
                    )}
                  </article>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ================================================================== */}
      {/* VIEW 2: RECRUITER PROFILE / VERIFICATION & 18+ TALENT DISCOVERY    */}
      {/* ================================================================== */}
      {activeView === 'recruiter' && (
        <div className="space-y-6">
          {!isAdmin ? (
            <form
              onSubmit={(e) => void handleSaveRecruiterProfile(e)}
              className="rounded-2xl border border-neutral-200 bg-white p-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-black text-black">
                    <Building2 className="h-4 w-4 text-black" />
                    Institution Recruiter Profile
                  </h2>
                  <p className="mt-1 text-xs text-neutral-600">
                    Complete your organization details for Super Admin verification. Verified recruiters unlock 18+ opted-in talent discovery.
                  </p>
                </div>
                {myRecruiterProfile && (
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                        VERIFICATION_BADGE[myRecruiterProfile.verificationStatus]
                      }`}
                    >
                      {myRecruiterProfile.verificationStatus}
                    </span>
                    <span className="rounded-full border border-neutral-300 bg-neutral-50 px-2.5 py-0.5 text-[11px] font-bold text-neutral-800">
                      Quota: {myRecruiterProfile.allowedPostingQuota} postings
                    </span>
                  </div>
                )}
              </div>

              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className="block text-xs font-bold text-neutral-800">
                  Company / Placement Cell Name
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={160}
                    value={recCompanyName}
                    onChange={(e) => setRecCompanyName(e.target.value)}
                    placeholder="Eltnoy Partner Tech Pvt. Ltd."
                    className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-neutral-800">
                  Company Domain
                  <input
                    type="text"
                    maxLength={160}
                    value={recCompanyDomain}
                    onChange={(e) => setRecCompanyDomain(e.target.value)}
                    placeholder="company.com"
                    className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-neutral-800">
                  Company Website (https://)
                  <input
                    type="url"
                    maxLength={300}
                    value={recCompanyWebsite}
                    onChange={(e) => setRecCompanyWebsite(e.target.value)}
                    placeholder="https://company.com"
                    className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-neutral-800">
                  Industry
                  <input
                    type="text"
                    maxLength={120}
                    value={recIndustry}
                    onChange={(e) => setRecIndustry(e.target.value)}
                    placeholder="Software & IT Services"
                    className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm font-normal"
                  />
                </label>
                <label className="block text-xs font-bold text-neutral-800">
                  Headquarters City
                  <input
                    type="text"
                    maxLength={120}
                    value={recCity}
                    onChange={(e) => setRecCity(e.target.value)}
                    placeholder="Indore, MP"
                    className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm font-normal"
                  />
                </label>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  disabled={savingRecruiter}
                  className="rounded-lg bg-black px-4 py-2 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-60"
                >
                  {savingRecruiter ? 'Saving Profile…' : 'Save Recruiter Profile'}
                </button>
                <button
                  type="button"
                  onClick={() => void loadRecruiterData()}
                  disabled={loadingRecruiters}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs font-bold text-neutral-800 hover:bg-neutral-100 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingRecruiters ? 'animate-spin' : ''}`} />
                  Refresh Status
                </button>
              </div>
            </form>
          ) : (
            <section className="rounded-2xl border border-neutral-200 bg-white p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 text-base font-black text-black">
                    <Building2 className="h-4 w-4 text-black" />
                    Recruiter Verification Queue ({adminRecruiters.length})
                  </h2>
                  <p className="mt-1 text-xs text-neutral-600">
                    Approve or suspend institutional recruiter profiles and control posting quotas.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadRecruiterData()}
                  disabled={loadingRecruiters}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-bold text-neutral-900 hover:bg-neutral-100 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingRecruiters ? 'animate-spin' : ''}`} />
                  Refresh Queue
                </button>
              </div>

              {adminRecruiters.length === 0 ? (
                <p className="mt-4 rounded-xl border border-dashed border-neutral-300 p-6 text-center text-xs text-neutral-600">
                  No recruiter profiles submitted yet.
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {adminRecruiters.map((rec) => (
                    <li
                      key={rec.id}
                      className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="text-sm font-black text-black">{rec.companyName}</span>
                          <span className="ml-2 text-neutral-600">
                            {rec.industry || 'General'} {rec.headquartersCity ? `· ${rec.headquartersCity}` : ''}
                          </span>
                          <p className="mt-0.5 text-[11px] text-neutral-500">
                            Institution Account: <code>{rec.userId}</code>
                            {rec.companyDomain ? ` · ${rec.companyDomain}` : ''}
                            {rec.companyWebsite ? ` · ${rec.companyWebsite}` : ''}
                          </p>
                        </div>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold uppercase ${
                            VERIFICATION_BADGE[rec.verificationStatus]
                          }`}
                        >
                          {rec.verificationStatus}
                        </span>
                      </div>

                      <div className="mt-3 flex flex-wrap items-end gap-3 border-t border-neutral-200 pt-3">
                        <label className="text-[11px] font-bold text-neutral-700">
                          Status
                          <select
                            aria-label={`Verification status for ${rec.companyName}`}
                            value={reviewRecStatusById[rec.id] ?? rec.verificationStatus}
                            onChange={(e) =>
                              setReviewRecStatusById((prev) => ({
                                ...prev,
                                [rec.id]: e.target.value as RecruiterVerificationStatus,
                              }))
                            }
                            className="mt-1 block rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-normal"
                          >
                            {RECRUITER_VERIFICATION_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {formatLabel(st)}
                              </option>
                            ))}
                          </select>
                        </label>

                        <label className="text-[11px] font-bold text-neutral-700">
                          Posting Quota (0–500)
                          <input
                            type="number"
                            min={0}
                            max={500}
                            aria-label={`Posting quota for ${rec.companyName}`}
                            value={reviewRecQuotaById[rec.id] ?? String(rec.allowedPostingQuota)}
                            onChange={(e) =>
                              setReviewRecQuotaById((prev) => ({
                                ...prev,
                                [rec.id]: e.target.value,
                              }))
                            }
                            className="mt-1 block w-28 rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-normal"
                          />
                        </label>

                        <button
                          type="button"
                          disabled={savingRecruiter}
                          onClick={() => void handleReviewRecruiter(rec.id)}
                          className="rounded-lg bg-black px-3.5 py-1.5 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-50"
                        >
                          Save Decision
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          {/* 18+ Opted-In Talent Discovery */}
          <section className="rounded-2xl border border-neutral-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-black text-black">
                  <Search className="h-4 w-4 text-black" />
                  18+ Opted-In Talent Discovery ({talentTotal})
                </h2>
                <p className="mt-1 text-xs text-neutral-600">
                  Strictly filtered to verified <code>adult_18_plus</code> learners with{' '}
                  <code>recruitment_enabled = true</code>. Zero raw email/phone/DOB exposed.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadTalent()}
                disabled={talentLoading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-bold text-neutral-900 hover:bg-neutral-100 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${talentLoading ? 'animate-spin' : ''}`} />
                Search Talent
              </button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input
                type="text"
                aria-label="Search candidates by role, city, or headline"
                placeholder="Role, city, or keyword…"
                value={talentQuery}
                onChange={(e) => setTalentQuery(e.target.value)}
                className="rounded-lg border border-neutral-300 px-3 py-2 text-xs"
              />
              <input
                type="text"
                aria-label="Filter candidates by skill"
                placeholder="Filter by skill (e.g. React, Python)"
                value={talentSkill}
                onChange={(e) => setTalentSkill(e.target.value)}
                className="rounded-lg border border-neutral-300 px-3 py-2 text-xs"
              />
              <select
                aria-label="Filter candidates by work mode"
                value={talentWorkMode}
                onChange={(e) => setTalentWorkMode(e.target.value as WorkMode | '')}
                className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs"
              >
                <option value="">All Work Modes</option>
                {WORK_MODES.map((wm) => (
                  <option key={wm} value={wm}>
                    {formatLabel(wm)}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter candidates by experience level"
                value={talentExpLevel}
                onChange={(e) => setTalentExpLevel(e.target.value as ExperienceLevel | '')}
                className="rounded-lg border border-neutral-300 bg-white px-3 py-2 text-xs"
              >
                <option value="">All Experience Levels</option>
                {EXPERIENCE_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {formatLabel(lvl)}
                  </option>
                ))}
              </select>
            </div>

            {talentError ? (
              <div className="mt-4 rounded-xl border border-neutral-900 bg-neutral-100 px-4 py-3 text-xs text-neutral-900">
                {talentError}
              </div>
            ) : talentLoading ? (
              <p className="mt-4 text-xs text-neutral-600">Searching verified 18+ talent…</p>
            ) : talentList.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-neutral-300 p-6 text-center text-xs text-neutral-600">
                No opted-in 18+ candidates matched your current filters.
              </p>
            ) : (
              <div className="mt-4 grid gap-4 md:grid-cols-2">
                {talentList.map((cand) => (
                  <article
                    key={cand.profileId}
                    className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-black text-black">{cand.displayName}</h3>
                        <p className="text-neutral-700">
                          {cand.headline || cand.preferredCareerDomain || 'Career Intelligence Profile'}
                        </p>
                      </div>
                      <span className="rounded-full bg-black px-2.5 py-0.5 text-[10px] font-bold text-white">
                        {cand.verifiedSkillCount} Verified Skill{cand.verifiedSkillCount === 1 ? '' : 's'}
                      </span>
                    </div>

                    <p className="mt-2 text-[11px] text-neutral-600">
                      {formatLabel(cand.experienceLevel)}
                      {cand.currentCity ? ` · ${cand.currentCity}` : ''}
                      {cand.workModes.length > 0 ? ` · ${cand.workModes.map(formatLabel).join(', ')}` : ''}
                      {' · '}
                      Visibility: {formatLabel(cand.profileVisibility)}
                    </p>

                    {cand.preferredJobRoles.length > 0 && (
                      <p className="mt-1.5 text-[11px] text-neutral-700">
                        <strong>Target Roles:</strong> {cand.preferredJobRoles.slice(0, 4).join(', ')}
                      </p>
                    )}

                    {cand.skills.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {cand.skills.slice(0, 10).map((sk) => (
                          <span
                            key={`${cand.profileId}-${sk.skillName}`}
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                              sk.sourceKind === 'assessment_verified'
                                ? 'border-black bg-black text-white'
                                : 'border-neutral-300 bg-white text-neutral-800'
                            }`}
                          >
                            {sk.skillName}
                            {sk.sourceKind === 'assessment_verified' ? ' ✓' : ''}
                          </span>
                        ))}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ================================================================== */}
      {/* VIEW 3: SUPER ADMIN EXTERNAL OPPORTUNITY SYNC CONTROLS             */}
      {/* ================================================================== */}
      {activeView === 'sync' && isAdmin && (
        <div className="space-y-6">
          {/* Provider Configuration Strip */}
          <section className="rounded-2xl border border-neutral-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-black text-black">
                  <Globe className="h-4 w-4 text-black" />
                  External Opportunity Provider Status (ADR-004)
                </h2>
                <p className="mt-1 text-xs text-neutral-600">
                  Live provider readiness from server environment variables. Unconfigured providers are safely skipped.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadSyncRuns()}
                disabled={syncLoading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-bold text-neutral-900 hover:bg-neutral-100 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncLoading ? 'animate-spin' : ''}`} />
                Refresh Status
              </button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              {syncProviders.map((prov) => (
                <div
                  key={prov.provider}
                  className="rounded-xl border border-neutral-200 bg-neutral-50 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-black uppercase text-black">{prov.provider}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        prov.configured
                          ? 'bg-black text-white'
                          : 'border border-neutral-300 bg-white text-neutral-600'
                      }`}
                    >
                      {prov.configured ? 'Ready' : 'Off'}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[11px] text-neutral-600">{prov.detail}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Manual Sync Trigger Form */}
          <form
            onSubmit={(e) => void handleRunOpportunitySync(e)}
            className="rounded-2xl border border-neutral-200 bg-white p-5"
          >
            <h2 className="flex items-center gap-2 text-base font-black text-black">
              <Play className="h-4 w-4 text-black" />
              Trigger External Opportunity Sync
            </h2>
            <p className="mt-1 text-xs text-neutral-600">
              Pulls live listings, normalizes skills and work modes, deduplicates by SHA-256 hash, and expires stale listings.
            </p>

            <div className="mt-4 grid gap-4 sm:grid-cols-3">
              <label className="block text-xs font-bold text-neutral-800">
                Provider Scope
                <select
                  value={selectedSyncProvider}
                  onChange={(e) =>
                    setSelectedSyncProvider(e.target.value as OpportunityProvider | 'all')
                  }
                  className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-normal"
                >
                  <option value="all">All Configured Providers</option>
                  {OPPORTUNITY_PROVIDERS.map((p) => (
                    <option key={p} value={p}>
                      {formatLabel(p)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-xs font-bold text-neutral-800">
                Optional Role / Skill Query
                <input
                  type="text"
                  maxLength={120}
                  placeholder="software engineer intern"
                  value={syncQuery}
                  onChange={(e) => setSyncQuery(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm font-normal"
                />
              </label>

              <label className="block text-xs font-bold text-neutral-800">
                Optional Location
                <input
                  type="text"
                  maxLength={120}
                  placeholder="India / Bengaluru / Remote"
                  value={syncLocation}
                  onChange={(e) => setSyncLocation(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm font-normal"
                />
              </label>
            </div>

            <div className="mt-4">
              <button
                type="submit"
                disabled={syncRunning}
                className="inline-flex items-center gap-1.5 rounded-lg bg-black px-4 py-2 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-60"
              >
                <Play className="h-3.5 w-3.5" />
                {syncRunning ? 'Running Sync…' : 'Run Opportunity Sync'}
              </button>
            </div>
          </form>

          {/* Recent Sync Runs Audit Table */}
          <section className="rounded-2xl border border-neutral-200 bg-white p-5">
            <h2 className="text-base font-black text-black">Recent Sync Runs ({syncRuns.length})</h2>
            {syncRuns.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-neutral-300 p-6 text-center text-xs text-neutral-600">
                No external opportunity sync runs recorded yet.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-neutral-200 text-[11px] font-bold uppercase text-neutral-600">
                      <th className="py-2 pr-3">Provider</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Query</th>
                      <th className="py-2 pr-3">Fetched</th>
                      <th className="py-2 pr-3">Upserted</th>
                      <th className="py-2 pr-3">Expired</th>
                      <th className="py-2 pr-3">Duration</th>
                      <th className="py-2">Notes / Error</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {syncRuns.map((run) => (
                      <tr key={run.id}>
                        <td className="py-2.5 pr-3 font-bold uppercase text-black">{run.provider}</td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              run.status === 'succeeded'
                                ? 'bg-black text-white'
                                : 'border border-neutral-300 bg-neutral-100 text-neutral-800'
                            }`}
                          >
                            {run.status}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 text-neutral-700">{run.querySummary || '—'}</td>
                        <td className="py-2.5 pr-3 font-mono">{run.fetchedCount}</td>
                        <td className="py-2.5 pr-3 font-mono">{run.upsertedCount}</td>
                        <td className="py-2.5 pr-3 font-mono">{run.expiredCount}</td>
                        <td className="py-2.5 pr-3 font-mono">
                          {run.durationMs !== null ? `${run.durationMs}ms` : '—'}
                        </td>
                        <td className="py-2.5 text-neutral-600">{run.errorMessage || 'OK'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ================================================================== */}
      {/* VIEW 4: SUPER ADMIN HYBRID DISCOVERY ENGINE & SOURCE REGISTRY      */}
      {/* ================================================================== */}
      {activeView === 'discovery' && isAdmin && (
        <div className="space-y-6">
          {/* KPI & Queue Health Strip */}
          <section className="rounded-2xl border border-neutral-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="flex items-center gap-2 text-base font-black text-black">
                  <Database className="h-4 w-4 text-black" />
                  Hybrid Opportunity Discovery Engine
                </h2>
                <p className="mt-1 text-xs text-neutral-600">
                  Central Opportunity Source Registry, compliant crawling controls, retry queue, deduplication, expiry sweeps, and AI cost ledger.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void loadDiscoveryDashboard()}
                disabled={discoveryLoading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-xs font-bold text-neutral-900 hover:bg-neutral-100 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${discoveryLoading ? 'animate-spin' : ''}`} />
                Refresh Dashboard
              </button>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wide text-neutral-500">Active Listings</p>
                <p className="mt-1 text-2xl font-black text-black">{discoveryStats?.activeOpportunities ?? 0}</p>
                <p className="mt-0.5 text-[11px] text-neutral-600">
                  {discoveryStats?.unclassifiedOpportunities ?? 0} awaiting AI classification
                </p>
              </div>
              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wide text-neutral-500">Duplicates Merged</p>
                <p className="mt-1 text-2xl font-black text-black">{discoveryStats?.duplicateOpportunities ?? 0}</p>
                <p className="mt-0.5 text-[11px] text-neutral-600">Cross-source canonical links</p>
              </div>
              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wide text-neutral-500">Expired / Inactive</p>
                <p className="mt-1 text-2xl font-black text-black">{discoveryStats?.expiredOpportunities ?? 0}</p>
                <p className="mt-0.5 text-[11px] text-neutral-600">Soft-deactivated (zero DELETE)</p>
              </div>
              <div className="rounded-xl border border-neutral-200 bg-neutral-50 p-3">
                <p className="text-[10px] font-bold uppercase tracking-wide text-neutral-500">Retry Queue</p>
                <p className="mt-1 text-2xl font-black text-black">
                  {(discoveryStats?.queued ?? 0) + (discoveryStats?.running ?? 0)}
                </p>
                <p className="mt-0.5 text-[11px] text-neutral-600">
                  Failed: {discoveryStats?.failed ?? 0} · Dead-Letter: {discoveryStats?.deadLetter ?? 0}
                </p>
              </div>
              <div className="rounded-xl border border-neutral-900 bg-black p-3 text-white">
                <p className="text-[10px] font-bold uppercase tracking-wide text-neutral-300">
                  AI Cost ({aiCostSummary?.windowDays ?? costWindowDays}d)
                </p>
                <p className="mt-1 text-2xl font-black">
                  ${(aiCostSummary?.totalEstimatedCostUsd ?? 0).toFixed(4)}
                </p>
                <p className="mt-0.5 text-[11px] text-neutral-300">
                  {aiCostSummary?.totalRequests ?? 0} req · {((aiCostSummary?.totalInputTokens ?? 0) + (aiCostSummary?.totalOutputTokens ?? 0)).toLocaleString()} tok
                </p>
              </div>
            </div>

            {/* Quick Scheduler & Maintenance Controls */}
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-neutral-200 pt-4">
              <button
                type="button"
                disabled={discoveryActionBusy}
                onClick={() => void handleEnqueueDueSyncs()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-black px-3.5 py-2 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                Enqueue Due Source Syncs
              </button>
              <button
                type="button"
                disabled={discoveryActionBusy}
                onClick={() => void handleEnqueueAiClassify()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-900 bg-white px-3.5 py-2 text-xs font-bold text-black hover:bg-neutral-100 disabled:opacity-50"
              >
                <Cpu className="h-3.5 w-3.5" />
                Enqueue AI Classification Batch
              </button>
              <button
                type="button"
                disabled={discoveryActionBusy}
                onClick={() => void handleRunDedupeSweep()}
                className="rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-xs font-bold text-neutral-900 hover:bg-neutral-100 disabled:opacity-50"
              >
                Run Dedupe Sweep
              </button>
              <button
                type="button"
                disabled={discoveryActionBusy}
                onClick={() => void handleRunExpireSweep()}
                className="rounded-lg border border-neutral-300 bg-white px-3.5 py-2 text-xs font-bold text-neutral-900 hover:bg-neutral-100 disabled:opacity-50"
              >
                Run Expired Listings Sweep (45d)
              </button>
            </div>
          </section>

          {/* Register New Opportunity Source Form */}
          <form
            onSubmit={(e) => void handleCreateDiscoverySource(e)}
            className="rounded-2xl border border-neutral-200 bg-white p-5"
          >
            <h2 className="flex items-center gap-2 text-base font-black text-black">
              <Plus className="h-4 w-4 text-black" />
              Register Opportunity Source
            </h2>
            <p className="mt-1 text-xs text-neutral-600">
              Add an authorized ATS board, RSS/XML/JSON feed, government apprenticeship portal, AI search provider, or compliant company career domain.
            </p>

            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <label className="block text-xs font-bold text-neutral-800">
                Source Name
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={160}
                  placeholder="Stripe Greenhouse Careers"
                  value={srcName}
                  onChange={(e) => setSrcName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-neutral-800">
                Public Domain (no https://)
                <input
                  type="text"
                  required
                  maxLength={200}
                  placeholder="boards-api.greenhouse.io"
                  value={srcDomain}
                  onChange={(e) => setSrcDomain(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-neutral-800">
                Source Type
                <select
                  value={srcType}
                  onChange={(e) => {
                    const next = e.target.value as OpportunitySourceType;
                    setSrcType(next);
                    if (next !== 'company_crawl') setSrcAllowPlaywright(false);
                  }}
                  className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-normal"
                >
                  {OPPORTUNITY_SOURCE_TYPES.map((st) => (
                    <option key={st} value={st}>
                      {formatLabel(st)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-bold text-neutral-800">
                Provider Key
                <select
                  value={srcProviderKey}
                  onChange={(e) => setSrcProviderKey(e.target.value as OpportunityProviderKey)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-normal"
                >
                  {OPPORTUNITY_PROVIDER_KEYS.map((pk) => (
                    <option key={pk} value={pk}>
                      {formatLabel(pk)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-bold text-neutral-800">
                Permission Status
                <select
                  value={srcPermission}
                  onChange={(e) => {
                    const next = e.target.value as SourcePermissionStatus;
                    setSrcPermission(next);
                    if (next !== 'authorized') setSrcEnabled(false);
                  }}
                  className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-normal"
                >
                  {SOURCE_PERMISSION_STATUSES.map((ps) => (
                    <option key={ps} value={ps}>
                      {formatLabel(ps)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-bold text-neutral-800">
                Robots / Access Policy
                <select
                  value={srcRobotsPolicy}
                  onChange={(e) => setSrcRobotsPolicy(e.target.value as SourceRobotsPolicy)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-normal"
                >
                  {SOURCE_ROBOTS_POLICIES.map((rp) => (
                    <option key={rp} value={rp}>
                      {formatLabel(rp)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-bold text-neutral-800">
                Sync Frequency (minutes)
                <input
                  type="number"
                  min={15}
                  max={10080}
                  value={srcSyncFreq}
                  onChange={(e) => setSrcSyncFreq(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-neutral-800">
                Rate Limit (RPM)
                <input
                  type="number"
                  min={1}
                  max={600}
                  value={srcRateLimit}
                  onChange={(e) => setSrcRateLimit(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-neutral-800 sm:col-span-2">
                Feed / Career HTTPS URL (optional)
                <input
                  type="url"
                  placeholder="https://careers.example.com/jobs.xml"
                  value={srcFeedUrl}
                  onChange={(e) => setSrcFeedUrl(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-neutral-800">
                ATS Board Token / Slug (optional)
                <input
                  type="text"
                  placeholder="stripe / vercel / linear"
                  value={srcBoardToken}
                  onChange={(e) => setSrcBoardToken(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-neutral-800">
                Default Query (optional)
                <input
                  type="text"
                  placeholder="software engineering intern"
                  value={srcQuery}
                  onChange={(e) => setSrcQuery(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm font-normal"
                />
              </label>
              <label className="block text-xs font-bold text-neutral-800 sm:col-span-2 lg:col-span-4">
                Licensing &amp; Attribution Conditions
                <input
                  type="text"
                  maxLength={1000}
                  placeholder="Public ATS job board API; retain original company application link and attribution."
                  value={srcLicensing}
                  onChange={(e) => setSrcLicensing(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm font-normal"
                />
              </label>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-5 text-xs">
              <label className="inline-flex items-center gap-2 font-bold text-neutral-800">
                <input
                  type="checkbox"
                  checked={srcEnabled}
                  disabled={srcPermission !== 'authorized'}
                  onChange={(e) => setSrcEnabled(e.target.checked)}
                  className="h-4 w-4 rounded border-neutral-400 accent-black"
                />
                Enable scheduled syncing (requires Authorized status)
              </label>

              {srcType === 'company_crawl' && (
                <label className="inline-flex items-center gap-2 font-bold text-neutral-800">
                  <input
                    type="checkbox"
                    checked={srcAllowPlaywright}
                    onChange={(e) => setSrcAllowPlaywright(e.target.checked)}
                    className="h-4 w-4 rounded border-neutral-400 accent-black"
                  />
                  Permit Playwright browser rendering (only if explicitly authorized)
                </label>
              )}
            </div>

            <div className="mt-4">
              <button
                type="submit"
                disabled={discoveryActionBusy}
                className="rounded-lg bg-black px-4 py-2 text-xs font-bold text-white hover:bg-neutral-800 disabled:opacity-50"
              >
                {discoveryActionBusy ? 'Saving Source…' : 'Register Source'}
              </button>
            </div>
          </form>

          {/* Central Opportunity Source Registry List */}
          <section className="rounded-2xl border border-neutral-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-black text-black">
                Central Opportunity Source Registry ({discoverySources.length})
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter registry by source type"
                  value={sourceTypeFilter}
                  onChange={(e) => setSourceTypeFilter(e.target.value as OpportunitySourceType | '')}
                  className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">All Source Types</option>
                  {OPPORTUNITY_SOURCE_TYPES.map((st) => (
                    <option key={st} value={st}>
                      {formatLabel(st)}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter registry by permission status"
                  value={permissionFilter}
                  onChange={(e) => setPermissionFilter(e.target.value as SourcePermissionStatus | '')}
                  className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  <option value="">All Permissions</option>
                  {SOURCE_PERMISSION_STATUSES.map((ps) => (
                    <option key={ps} value={ps}>
                      {formatLabel(ps)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {discoverySources.length === 0 ? (
              <p className="mt-4 rounded-xl border border-dashed border-neutral-300 p-6 text-center text-xs text-neutral-600">
                No opportunity sources match the current filter.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {discoverySources.map((src) => (
                  <article
                    key={src.id}
                    className="rounded-xl border border-neutral-200 bg-neutral-50 p-4 text-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-black text-black">{src.name}</h3>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase ${
                              src.permissionStatus === 'authorized'
                                ? 'border-black bg-black text-white'
                                : 'border-neutral-300 bg-white text-neutral-700'
                            }`}
                          >
                            {formatLabel(src.permissionStatus)}
                          </span>
                          <span className="rounded-full border border-neutral-300 bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-neutral-800">
                            {src.enabled ? 'Enabled' : 'Disabled'}
                          </span>
                          <span className="rounded-full border border-neutral-300 bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-neutral-700">
                            Health: {src.healthStatus}
                          </span>
                          {src.allowPlaywright && (
                            <span className="rounded-full border border-black bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-black">
                              Playwright Allowed
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[11px] text-neutral-600">
                          <code>{src.domain}</code> · {formatLabel(src.sourceType)} · Provider:{' '}
                          <strong>{src.providerKey}</strong> · Policy: {formatLabel(src.robotsPolicy)} · Every{' '}
                          {src.syncFrequencyMinutes}m · {src.rateLimitRpm} RPM
                        </p>
                        {src.licensingConditions && (
                          <p className="mt-1 text-[11px] text-neutral-700">
                            <strong>Licensing:</strong> {src.licensingConditions}
                          </p>
                        )}
                        <p className="mt-1 text-[11px] text-neutral-500">
                          Last success: {src.lastSuccessfulFetchAt ? new Date(src.lastSuccessfulFetchAt).toLocaleString() : 'Never'}
                          {src.consecutiveFailures > 0 ? ` · Failures: ${src.consecutiveFailures}` : ''}
                          {src.lastErrorMessage ? ` · Error: ${src.lastErrorMessage}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {src.permissionStatus !== 'authorized' ? (
                          <button
                            type="button"
                            disabled={discoveryActionBusy}
                            onClick={() =>
                              void handleUpdateSourceQuick(
                                src.id,
                                { permissionStatus: 'authorized', enabled: true },
                                `Authorized and enabled "${src.name}".`,
                              )
                            }
                            className="rounded-lg bg-black px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-neutral-800 disabled:opacity-50"
                          >
                            Authorize &amp; Enable
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={discoveryActionBusy}
                            onClick={() =>
                              void handleUpdateSourceQuick(
                                src.id,
                                { enabled: !src.enabled },
                                `${src.enabled ? 'Paused' : 'Enabled'} "${src.name}".`,
                              )
                            }
                            className="rounded-lg border border-neutral-400 bg-white px-2.5 py-1.5 text-[11px] font-bold text-neutral-900 hover:bg-neutral-100 disabled:opacity-50"
                          >
                            {src.enabled ? 'Disable' : 'Enable'}
                          </button>
                        )}

                        {src.sourceType === 'company_crawl' && (
                          <button
                            type="button"
                            disabled={discoveryActionBusy}
                            onClick={() =>
                              void handleUpdateSourceQuick(
                                src.id,
                                { allowPlaywright: !src.allowPlaywright },
                                `${src.allowPlaywright ? 'Disabled' : 'Enabled'} Playwright for "${src.name}".`,
                              )
                            }
                            className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-neutral-800 hover:bg-neutral-100 disabled:opacity-50"
                          >
                            {src.allowPlaywright ? 'Disable Playwright' : 'Allow Playwright'}
                          </button>
                        )}

                        {src.permissionStatus === 'authorized' && src.enabled && (
                          <button
                            type="button"
                            disabled={discoveryActionBusy}
                            onClick={() => void handleEnqueueSourceSync(src)}
                            className="inline-flex items-center gap-1 rounded-lg border border-black bg-white px-2.5 py-1.5 text-[11px] font-bold text-black hover:bg-neutral-100 disabled:opacity-50"
                          >
                            <Play className="h-3 w-3" />
                            Sync Now
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={discoveryActionBusy}
                          onClick={() => void handleArchiveSource(src)}
                          className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-neutral-600 hover:bg-neutral-100 disabled:opacity-50"
                        >
                          Archive
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>

          {/* Retry Queue & Discovery Jobs Table */}
          <section className="rounded-2xl border border-neutral-200 bg-white p-5">
            <h2 className="text-base font-black text-black">
              Discovery Queue &amp; Failed Requests ({discoveryJobs.length})
            </h2>
            {discoveryJobs.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-neutral-300 p-6 text-center text-xs text-neutral-600">
                No discovery jobs queued or executed yet.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-neutral-200 text-[11px] font-bold uppercase text-neutral-600">
                      <th className="py-2 pr-3">Job Type</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Attempts</th>
                      <th className="py-2 pr-3">Duration</th>
                      <th className="py-2 pr-3">Last Error</th>
                      <th className="py-2">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {discoveryJobs.map((job) => (
                      <tr key={job.id}>
                        <td className="py-2.5 pr-3 font-bold text-black">
                          {formatLabel(job.jobType)}
                          {job.sourceId && (
                            <span className="ml-1.5 font-mono text-[10px] font-normal text-neutral-500">
                              ({job.sourceId})
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                              job.status === 'succeeded'
                                ? 'bg-black text-white'
                                : 'border border-neutral-300 bg-neutral-100 text-neutral-800'
                            }`}
                          >
                            {formatLabel(job.status)}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 font-mono">
                          {job.attempts}/{job.maxAttempts}
                        </td>
                        <td className="py-2.5 pr-3 font-mono">
                          {job.durationMs !== null ? `${job.durationMs}ms` : '—'}
                        </td>
                        <td className="py-2.5 pr-3 text-neutral-600">{job.lastError || 'OK'}</td>
                        <td className="py-2.5">
                          {(job.status === 'failed' || job.status === 'dead_letter') ? (
                            <button
                              type="button"
                              disabled={discoveryActionBusy}
                              onClick={() => void handleRetryDiscoveryJob(job.id)}
                              className="inline-flex items-center gap-1 rounded-lg bg-black px-2.5 py-1 text-[11px] font-bold text-white hover:bg-neutral-800 disabled:opacity-50"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Retry
                            </button>
                          ) : (
                            <span className="text-neutral-400">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* AI Processing Cost Ledger */}
          <section className="rounded-2xl border border-neutral-200 bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-base font-black text-black">AI Processing Cost Ledger</h2>
              <select
                aria-label="AI cost ledger window"
                value={costWindowDays}
                onChange={(e) => setCostWindowDays(Number(e.target.value))}
                className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs"
              >
                <option value={7}>Last 7 Days</option>
                <option value={30}>Last 30 Days</option>
                <option value={90}>Last 90 Days</option>
              </select>
            </div>
            {!aiCostSummary || aiCostSummary.byProvider.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-neutral-300 p-6 text-center text-xs text-neutral-600">
                No AI classification or web-search discovery usage recorded in the last {costWindowDays} days.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-neutral-200 text-[11px] font-bold uppercase text-neutral-600">
                      <th className="py-2 pr-3">Provider</th>
                      <th className="py-2 pr-3">Operation</th>
                      <th className="py-2 pr-3">Requests</th>
                      <th className="py-2 pr-3">Input Tokens</th>
                      <th className="py-2 pr-3">Output Tokens</th>
                      <th className="py-2">Est. Cost (USD)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200">
                    {aiCostSummary.byProvider.map((row) => (
                      <tr key={`${row.provider}-${row.operation}`}>
                        <td className="py-2.5 pr-3 font-bold uppercase text-black">{row.provider}</td>
                        <td className="py-2.5 pr-3 text-neutral-800">{formatLabel(row.operation)}</td>
                        <td className="py-2.5 pr-3 font-mono">{row.requests.toLocaleString()}</td>
                        <td className="py-2.5 pr-3 font-mono">{row.inputTokens.toLocaleString()}</td>
                        <td className="py-2.5 pr-3 font-mono">{row.outputTokens.toLocaleString()}</td>
                        <td className="py-2.5 font-mono font-bold text-black">${row.estimatedCostUsd.toFixed(6)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
