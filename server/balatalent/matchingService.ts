import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { type AuditActor, recordAuditEvent, runAuditedTransaction } from '../audit.js';
import { pool } from '../db.js';
import { listCareerRoleRecommendations, type CareerRoleRecommendation } from './careerRecommendationService.js';
import { getOrCreateCandidateOnboarding, type CandidateOnboardingRecord } from './onboardingService.js';
import { getOpportunityProvidersStatus, syncExternalOpportunities, type NormalizedOpportunityType, type NormalizedWorkMode, type OpportunityProvider } from './opportunitySyncService.js';
import { getOrCreateBalaTalentProfile } from './profileService.js';
import { listCandidateSkills, type CandidateSkillRecord } from './skillProfileService.js';
import { type OpportunitySourceType } from './sourceRegistryService.js';

export class MatchingError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'MatchingError';
    this.status = status;
    this.code = code;
  }
}

export const EXTERNAL_OPPORTUNITY_PROVIDERS = [
  'adzuna',
  'jooble',
  'jsearch',
  'remotive',
  'greenhouse',
  'lever',
  'ashby',
  'recruitee',
  'smartrecruiters',
  'rss_xml',
  'json_feed',
  'schema_org',
  'company_crawl',
  'gov_feed',
  'gemini_grounding',
  'tavily',
  'exa',
  'brave_search',
] as const;
export type ExternalOpportunityProvider = (typeof EXTERNAL_OPPORTUNITY_PROVIDERS)[number];
export type FeedOpportunityProvider = 'internal' | ExternalOpportunityProvider;

export const OPPORTUNITY_SEARCH_MODES = ['ai_matched', 'manual'] as const;
export type OpportunitySearchMode = (typeof OPPORTUNITY_SEARCH_MODES)[number];

export const OPPORTUNITY_SORT_OPTIONS = ['match_score', 'latest', 'salary_high'] as const;
export type OpportunitySortBy = (typeof OPPORTUNITY_SORT_OPTIONS)[number];

export const BOOKMARK_STAGES = [
  'saved',
  'applied',
  'interviewing',
  'offer',
  'rejected',
  'dismissed',
] as const;
export type BookmarkStage = (typeof BOOKMARK_STAGES)[number];

export const upsertBookmarkSchema = z.object({
  sourceType: z.enum(['internal', 'external']),
  internalPostingId: z.string().trim().min(3).max(120).optional(),
  externalOpportunityId: z.string().trim().min(3).max(120).optional(),
  stage: z.enum(BOOKMARK_STAGES).default('saved'),
  notes: z.string().trim().max(1500).optional(),
}).strict().superRefine((val, ctx) => {
  if (val.sourceType === 'internal' && (!val.internalPostingId || val.externalOpportunityId)) {
    ctx.addIssue({
      code: 'custom',
      message: 'internalPostingId is required when sourceType is internal.',
      path: ['internalPostingId'],
    });
  }
  if (val.sourceType === 'external' && (!val.externalOpportunityId || val.internalPostingId)) {
    ctx.addIssue({
      code: 'custom',
      message: 'externalOpportunityId is required when sourceType is external.',
      path: ['externalOpportunityId'],
    });
  }
});

export type UpsertBookmarkInput = z.infer<typeof upsertBookmarkSchema>;

export const opportunityFeedQuerySchema = z.object({
  sourceType: z.enum(['all', 'internal', 'external']).default('all'),
  provider: z.enum(EXTERNAL_OPPORTUNITY_PROVIDERS).optional(),
  workMode: z.enum(['onsite', 'remote', 'hybrid']).optional(),
  opportunityType: z.enum(['full_time', 'part_time', 'internship', 'apprenticeship', 'contract', 'freelance']).optional(),
  q: z.string().trim().max(120).optional(),
  location: z.string().trim().max(100).optional(),
  searchMode: z.enum(OPPORTUNITY_SEARCH_MODES).default('ai_matched'),
  sortBy: z.enum(OPPORTUNITY_SORT_OPTIONS).optional(),
  minScore: z.coerce.number().int().min(0).max(100).default(0),
  includeDismissed: z.boolean().default(false),
  limit: z.coerce.number().int().min(1).max(100).default(40),
});

export type OpportunityFeedQuery = z.infer<typeof opportunityFeedQuerySchema>;

export interface MatchScoreBreakdown {
  totalScore: number; // 0..100
  skillOverlapScore: number; // 0..35
  roleAlignmentScore: number; // 0..20
  opportunityTypeScore: number; // 0..15
  workModeLocationScore: number; // 0..10
  experienceFitScore: number; // 0..8
  compensationScore: number; // 0..7
  freshnessQualityScore: number; // 0..5
  matchedSkills: string[];
  missingSkills: string[];
  reasons: string[];
}

export interface MatchedOpportunityItem {
  id: string;
  sourceType: 'internal' | 'external';
  discoverySourceType: OpportunitySourceType | null;
  provider: FeedOpportunityProvider;
  title: string;
  companyName: string;
  location: string;
  workMode: NormalizedWorkMode;
  opportunityType: NormalizedOpportunityType;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string;
  salaryLabel: string;
  stipendLabel: string | null;
  internshipDuration: string | null;
  qualification: string | null;
  experienceLevel: string | null;
  eligibility: string | null;
  requiredSkills: string[];
  descriptionExcerpt: string;
  canonicalUrl: string | null;
  sourceUrl: string | null;
  applicationUrl: string | null;
  postedAt: string | null;
  expiresAt: string | null;
  bookmarkId: string | null;
  bookmarkStage: BookmarkStage | null;
  match: MatchScoreBreakdown;
}

export interface OpportunityBookmarkRecord {
  id: string;
  userId: string;
  institutionId: string | null;
  sourceType: 'internal' | 'external';
  internalPostingId: string | null;
  externalOpportunityId: string | null;
  stage: BookmarkStage;
  notes: string;
  appliedAt: string | null;
  createdAt: string;
  updatedAt: string;
  opportunityTitle?: string;
  companyName?: string;
  location?: string;
  canonicalUrl?: string | null;
  provider?: string;
}

interface CandidateMatchContext {
  onboarding: CandidateOnboardingRecord;
  skills: CandidateSkillRecord[];
  roles: CareerRoleRecommendation[];
}

export interface RawOpportunityCandidate {
  id: string;
  sourceType: 'internal' | 'external';
  discoverySourceType: OpportunitySourceType | null;
  provider: FeedOpportunityProvider;
  title: string;
  companyName: string;
  location: string;
  workMode: NormalizedWorkMode;
  opportunityType: NormalizedOpportunityType;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string;
  salaryLabel: string;
  stipendLabel: string | null;
  internshipDuration: string | null;
  qualification: string | null;
  experienceLevel: string | null;
  eligibility: string | null;
  requiredSkills: string[];
  descriptionExcerpt: string;
  canonicalUrl: string | null;
  sourceUrl: string | null;
  applicationUrl: string | null;
  postedAt: string | null;
  expiresAt: string | null;
}

function normalizeToken(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function mapOnboardingOpportunityTypes(types: readonly string[]): Set<NormalizedOpportunityType> {
  const mapped = new Set<NormalizedOpportunityType>();
  for (const t of types) {
    if (t === 'full_time_jobs' || t === 'campus_placements' || t === 'government_jobs' || t === 'walk_in_interviews' || t === 'remote_jobs' || t === 'work_from_home_jobs') {
      mapped.add('full_time');
    }
    if (t === 'part_time_jobs') mapped.add('part_time');
    if (t === 'internships' || t === 'paid_internships' || t === 'unpaid_internships') mapped.add('internship');
    if (t === 'apprenticeships') mapped.add('apprenticeship');
    if (t === 'freelance_opportunities') {
      mapped.add('freelance');
      mapped.add('contract');
    }
  }
  return mapped;
}

/**
 * Pure 7-Factor Weighted Hybrid Matching Engine (0–100 points).
 * Transparent, deterministic, auditable, and zero-fabrication (ADR-004).
 */
export function computeHybridMatchScore(
  opp: RawOpportunityCandidate,
  ctx: CandidateMatchContext,
): MatchScoreBreakdown {
  const reasons: string[] = [];
  const titleLower = opp.title.toLowerCase();
  const descLower = opp.descriptionExcerpt.toLowerCase();
  const combinedText = `${titleLower} ${descLower}`;

  // 1. Skill Overlap (0–35 pts)
  const candidateSkillsMap = new Map<string, CandidateSkillRecord>();
  for (const s of ctx.skills) {
    candidateSkillsMap.set(normalizeToken(s.skillName), s);
  }
  const oppSkills = Array.from(new Set(opp.requiredSkills.map((s) => s.trim()).filter(Boolean)));
  const matchedSkills: string[] = [];
  const missingSkills: string[] = [];
  let weightedHits = 0;

  if (oppSkills.length > 0) {
    for (const req of oppSkills) {
      const norm = normalizeToken(req);
      const hit = candidateSkillsMap.get(norm);
      if (hit) {
        matchedSkills.push(req);
        const weight = hit.sourceKind === 'assessment_verified'
          ? 1.15
          : hit.sourceKind === 'candidate_confirmed' || hit.sourceKind === 'explicit'
            ? 1.0
            : 0.75;
        weightedHits += weight;
      } else {
        missingSkills.push(req);
      }
    }
  } else {
    // Fallback token check against title/description when provider omitted structured skills
    for (const s of ctx.skills) {
      const norm = normalizeToken(s.skillName);
      if (norm.length >= 2 && combinedText.includes(norm)) {
        matchedSkills.push(s.skillName);
        weightedHits += s.sourceKind === 'ai_inferred' ? 0.75 : 1.0;
      }
    }
  }

  let skillOverlapScore = 0;
  if (oppSkills.length > 0) {
    const ratio = Math.min(1, weightedHits / oppSkills.length);
    skillOverlapScore = Math.round(ratio * 35);
  } else if (matchedSkills.length > 0) {
    skillOverlapScore = Math.min(28, Math.round(weightedHits * 7));
  } else if (ctx.skills.length === 0) {
    skillOverlapScore = 10; // Neutral baseline before skills are added
  }
  if (matchedSkills.length > 0) {
    reasons.push(`Matches ${matchedSkills.length} of your skills (${matchedSkills.slice(0, 3).join(', ')})`);
  }

  // 2. Role & Domain Alignment (0–20 pts)
  const targetRolePhrases = [
    ...ctx.roles
      .filter((r) => r.candidateDecision === 'approved' || r.candidateDecision === 'modified')
      .map((r) => (r.customTitle || r.roleTitle).toLowerCase()),
    ...ctx.onboarding.preferredJobRoles.map((r) => r.toLowerCase()),
  ].filter(Boolean);
  const domainLower = ctx.onboarding.preferredCareerDomain.trim().toLowerCase();

  let roleAlignmentScore = 0;
  if (targetRolePhrases.some((phrase) => titleLower.includes(phrase) || phrase.includes(titleLower))) {
    roleAlignmentScore = 20;
    reasons.push('Directly aligns with your target career role');
  } else {
    const roleWords = Array.from(
      new Set(
        [...targetRolePhrases, domainLower]
          .join(' ')
          .split(/[^a-z0-9]+/)
          .filter((w) => w.length >= 3),
      ),
    );
    const hits = roleWords.filter((w) => titleLower.includes(w) || descLower.includes(w));
    roleAlignmentScore = Math.min(18, hits.length * 4);
    if (domainLower && combinedText.includes(domainLower)) {
      roleAlignmentScore = Math.min(20, roleAlignmentScore + 6);
      reasons.push(`Fits your preferred domain (${ctx.onboarding.preferredCareerDomain})`);
    }
  }

  // 3. Opportunity Type Fit (0–15 pts)
  const desiredTypes = mapOnboardingOpportunityTypes(ctx.onboarding.opportunityTypes);
  let opportunityTypeScore = 8;
  if (desiredTypes.size > 0) {
    if (desiredTypes.has(opp.opportunityType)) {
      opportunityTypeScore = 15;
      reasons.push(`Matches your preferred opportunity type (${opp.opportunityType.replace('_', ' ')})`);
    } else {
      opportunityTypeScore = 3;
    }
  }

  // 4. Work Mode & Location Fit (0–10 pts)
  let workModeLocationScore = 0;
  const preferredModes = new Set(ctx.onboarding.workModes);
  if (preferredModes.size === 0 || preferredModes.has(opp.workMode)) {
    workModeLocationScore += 5;
  }
  const locLower = opp.location.toLowerCase();
  const preferredLocs = [
    ...ctx.onboarding.preferredLocations,
    ctx.onboarding.currentCity,
  ]
    .map((l) => l.trim().toLowerCase())
    .filter(Boolean);

  if (opp.workMode === 'remote' && (preferredModes.has('remote') || preferredLocs.includes('remote'))) {
    workModeLocationScore += 5;
    reasons.push('Remote-friendly match');
  } else if (preferredLocs.some((loc) => locLower.includes(loc))) {
    workModeLocationScore += 5;
    reasons.push(`Located in your preferred area (${opp.location})`);
  } else if (ctx.onboarding.willingToRelocate) {
    workModeLocationScore += 3;
  } else if (preferredLocs.length === 0) {
    workModeLocationScore += 3;
  }

  // 5. Experience Level Fit (0–8 pts)
  const exp = ctx.onboarding.experienceLevel;
  const isSeniorRole = /\b(senior|sr\.?|staff|principal|lead|director|vp|head of|architect)\b/.test(titleLower);
  const isEntryRole = /\b(intern|internship|fresher|junior|jr\.?|entry|trainee|graduate|apprentice)\b/.test(titleLower)
    || opp.opportunityType === 'internship'
    || opp.opportunityType === 'apprenticeship';

  let experienceFitScore = 5;
  if ((exp === 'student' || exp === 'entry' || exp === 'junior') && isEntryRole) {
    experienceFitScore = 8;
  } else if ((exp === 'student' || exp === 'entry') && isSeniorRole) {
    experienceFitScore = 1;
  } else if ((exp === 'senior' || exp === 'lead') && isSeniorRole) {
    experienceFitScore = 8;
  } else if (exp === 'mid' && !isSeniorRole && !isEntryRole) {
    experienceFitScore = 8;
  }

  // 6. Compensation Alignment (0–7 pts)
  let compensationScore = 4; // Neutral when salary is undisclosed
  const expectedFloor = opp.opportunityType === 'internship'
    ? ctx.onboarding.expectedStipendMin
    : ctx.onboarding.expectedSalaryMin;
  if (expectedFloor !== null && (opp.salaryMax !== null || opp.salaryMin !== null)) {
    const offeredTop = opp.salaryMax ?? opp.salaryMin ?? 0;
    if (offeredTop >= expectedFloor) {
      compensationScore = 7;
      reasons.push('Meets your compensation expectation');
    } else if (offeredTop >= expectedFloor * 0.8) {
      compensationScore = 4;
    } else {
      compensationScore = 1;
    }
  }

  // 7. Freshness & Source Quality (0–5 pts)
  let freshnessQualityScore = opp.sourceType === 'internal' ? 5 : 2;
  if (opp.postedAt) {
    const ageDays = (Date.now() - new Date(opp.postedAt).getTime()) / (1000 * 60 * 60 * 24);
    if (ageDays <= 7) freshnessQualityScore = 5;
    else if (ageDays <= 21) freshnessQualityScore = Math.max(freshnessQualityScore, 3);
    else freshnessQualityScore = Math.max(1, opp.sourceType === 'internal' ? 3 : 1);
  }

  const totalScore = Math.min(
    100,
    Math.max(
      0,
      skillOverlapScore
        + roleAlignmentScore
        + opportunityTypeScore
        + workModeLocationScore
        + experienceFitScore
        + compensationScore
        + freshnessQualityScore,
    ),
  );

  return {
    totalScore,
    skillOverlapScore,
    roleAlignmentScore,
    opportunityTypeScore,
    workModeLocationScore,
    experienceFitScore,
    compensationScore,
    freshnessQualityScore,
    matchedSkills: matchedSkills.slice(0, 10),
    missingSkills: missingSkills.slice(0, 8),
    reasons: reasons.slice(0, 4),
  };
}

function toIso(value: Date | string | null): string | null {
  if (value === null || value === undefined) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

const AUTO_SYNC_COOLDOWN_MS = 5 * 60 * 1000;
const AUTO_SYNC_STALE_MS = 6 * 60 * 60 * 1000;
let inFlightAutoSync: Promise<void> | null = null;
let lastAutoSyncAttemptMs = 0;

function triggerExternalAutoSync(providers: OpportunityProvider[]): Promise<void> {
  if (inFlightAutoSync) return inFlightAutoSync;
  lastAutoSyncAttemptMs = Date.now();
  inFlightAutoSync = syncExternalOpportunities(
    { providers, query: '', location: '' },
    { type: 'system' },
  )
    .then(() => undefined)
    .catch(() => undefined)
    .finally(() => {
      inFlightAutoSync = null;
    });
  return inFlightAutoSync;
}

async function ensureExternalOpportunitiesFresh(): Promise<void> {
  const configuredProviders = getOpportunityProvidersStatus()
    .filter((entry) => entry.configured)
    .map((entry) => entry.provider);
  if (configuredProviders.length === 0) return;

  if (inFlightAutoSync) {
    await inFlightAutoSync;
    return;
  }
  if (Date.now() - lastAutoSyncAttemptMs < AUTO_SYNC_COOLDOWN_MS) return;

  const { rows } = await pool.query<{
    active_count: number;
    latest_synced_at: Date | string | null;
  }>(
    `SELECT COUNT(*)::int AS active_count, MAX(last_synced_at) AS latest_synced_at
       FROM balatalent_external_opportunities
      WHERE is_active = true AND adult_only = true AND removed_at IS NULL`,
  );
  const activeCount = Number(rows[0]?.active_count ?? 0);
  const latestIso = toIso(rows[0]?.latest_synced_at ?? null);

  if (activeCount === 0) {
    await triggerExternalAutoSync(configuredProviders);
    return;
  }
  if (!latestIso || Date.now() - new Date(latestIso).getTime() > AUTO_SYNC_STALE_MS) {
    void triggerExternalAutoSync(configuredProviders);
  }
}

export function filterOpportunityCandidate(
  opp: RawOpportunityCandidate,
  query: Pick<OpportunityFeedQuery, 'provider' | 'workMode' | 'opportunityType' | 'q' | 'location'>,
): boolean {
  if (query.workMode && opp.workMode !== query.workMode) return false;
  if (query.opportunityType && opp.opportunityType !== query.opportunityType) return false;
  if (query.provider && opp.provider !== query.provider) return false;

  const locLower = query.location?.trim().toLowerCase() ?? '';
  if (locLower) {
    const oppLoc = `${opp.location} ${opp.workMode === 'remote' ? 'remote' : ''}`.toLowerCase();
    if (!oppLoc.includes(locLower)) return false;
  }

  const qLower = query.q?.trim().toLowerCase() ?? '';
  if (qLower) {
    const hay = [
      opp.title,
      opp.companyName,
      opp.location,
      opp.requiredSkills.join(' '),
      opp.qualification ?? '',
      opp.experienceLevel ?? '',
      opp.eligibility ?? '',
      opp.stipendLabel ?? '',
      opp.descriptionExcerpt,
    ]
      .join(' ')
      .toLowerCase();
    if (!hay.includes(qLower)) return false;
  }

  return true;
}

export function sortOpportunityItems(
  items: MatchedOpportunityItem[],
  sortBy: OpportunitySortBy,
): MatchedOpportunityItem[] {
  return [...items].sort((a, b) => {
    const ta = a.postedAt ? new Date(a.postedAt).getTime() : 0;
    const tb = b.postedAt ? new Date(b.postedAt).getTime() : 0;
    if (sortBy === 'latest') {
      if (tb !== ta) return tb - ta;
      return b.match.totalScore - a.match.totalScore;
    }
    if (sortBy === 'salary_high') {
      const sa = a.salaryMax ?? a.salaryMin ?? -1;
      const sb = b.salaryMax ?? b.salaryMin ?? -1;
      if (sb !== sa) return sb - sa;
      if (b.match.totalScore !== a.match.totalScore) return b.match.totalScore - a.match.totalScore;
      return tb - ta;
    }
    if (b.match.totalScore !== a.match.totalScore) {
      return b.match.totalScore - a.match.totalScore;
    }
    return tb - ta;
  });
}

export async function getPersonalizedOpportunitiesFeed(
  userId: string,
  query: OpportunityFeedQuery,
): Promise<{
  items: MatchedOpportunityItem[];
  totalCount: number;
  searchMode: OpportunitySearchMode;
  sortBy: OpportunitySortBy;
  providers: ReturnType<typeof getOpportunityProvidersStatus>;
}> {
  const [profile, onboarding, skills, roles] = await Promise.all([
    getOrCreateBalaTalentProfile(userId),
    getOrCreateCandidateOnboarding(userId),
    listCandidateSkills(userId),
    listCareerRoleRecommendations(userId),
  ]);

  if (profile.ageBand !== 'adult_18_plus' || !profile.recruitmentEnabled) {
    throw new MatchingError(
      403,
      'RECRUITMENT_AGE_GATE_BLOCKED',
      'Adult-only (18+) policy: verify your 18+ age band and enable recruitment opt-in before accessing matched opportunities.',
    );
  }

  const searchMode: OpportunitySearchMode = query.searchMode ?? 'ai_matched';
  const effectiveSortBy: OpportunitySortBy =
    query.sortBy ?? (searchMode === 'manual' ? 'latest' : 'match_score');
  const effectiveMinScore = searchMode === 'manual' ? 0 : query.minScore;

  const { rows: bookmarkRows } = await pool.query<{
    id: string;
    source_type: 'internal' | 'external';
    internal_posting_id: string | null;
    external_opportunity_id: string | null;
    stage: BookmarkStage;
  }>(
    `SELECT id, source_type, internal_posting_id, external_opportunity_id, stage
       FROM balatalent_opportunity_bookmarks
      WHERE user_id = $1 AND removed_at IS NULL`,
    [userId],
  );
  const internalBookmarkMap = new Map<string, { id: string; stage: BookmarkStage }>();
  const externalBookmarkMap = new Map<string, { id: string; stage: BookmarkStage }>();
  for (const bm of bookmarkRows) {
    if (bm.source_type === 'internal' && bm.internal_posting_id) {
      internalBookmarkMap.set(bm.internal_posting_id, { id: bm.id, stage: bm.stage });
    } else if (bm.source_type === 'external' && bm.external_opportunity_id) {
      externalBookmarkMap.set(bm.external_opportunity_id, { id: bm.id, stage: bm.stage });
    }
  }

  const candidates: RawOpportunityCandidate[] = [];

  if (query.sourceType === 'all' || query.sourceType === 'internal') {
    const { rows: internalRows } = await pool.query<{
      id: string;
      title: string;
      organization_name: string;
      job_type: string;
      work_mode: NormalizedWorkMode;
      location: string;
      description: string;
      required_skills: string[];
      stipend_or_salary_label: string;
      application_deadline: Date | string | null;
      published_at: Date | string | null;
    }>(
      `SELECT id, title, organization_name, job_type, work_mode, location, description,
              required_skills, stipend_or_salary_label, application_deadline, published_at
         FROM balatalent_job_postings
        WHERE status = 'published'
          AND adult_only = true
          AND (institution_id IS NULL OR institution_id = $1)
        ORDER BY published_at DESC NULLS LAST
        LIMIT 80`,
      [profile.institutionId],
    );
    for (const row of internalRows) {
      const oppType: NormalizedOpportunityType =
        row.job_type === 'internship' || row.job_type === 'apprenticeship' || row.job_type === 'contract'
          ? row.job_type
          : 'full_time';
      candidates.push({
        id: row.id,
        sourceType: 'internal',
        discoverySourceType: 'direct_employer',
        provider: 'internal',
        title: row.title,
        companyName: row.organization_name,
        location: row.location,
        workMode: row.work_mode,
        opportunityType: oppType,
        salaryMin: null,
        salaryMax: null,
        salaryCurrency: 'INR',
        salaryLabel: row.stipend_or_salary_label || '',
        stipendLabel: oppType === 'internship' && row.stipend_or_salary_label ? row.stipend_or_salary_label : null,
        internshipDuration: null,
        qualification: null,
        experienceLevel: null,
        eligibility: null,
        requiredSkills: Array.isArray(row.required_skills) ? row.required_skills : [],
        descriptionExcerpt: (row.description || '').slice(0, 2400),
        canonicalUrl: null,
        sourceUrl: null,
        applicationUrl: null,
        postedAt: toIso(row.published_at),
        expiresAt: toIso(row.application_deadline),
      });
    }
  }

  if (query.sourceType === 'all' || query.sourceType === 'external') {
    await ensureExternalOpportunitiesFresh();
    const params: unknown[] = [];
    const conditions: string[] = [
      'is_active = true',
      'adult_only = true',
      'removed_at IS NULL',
      'duplicate_of_id IS NULL',
    ];
    if (query.provider) {
      params.push(query.provider);
      conditions.push(`provider = $${params.length}`);
    }
    if (query.workMode) {
      params.push(query.workMode);
      conditions.push(`work_mode = $${params.length}`);
    }
    if (query.opportunityType) {
      params.push(query.opportunityType);
      conditions.push(`opportunity_type = $${params.length}`);
    }
    const { rows: extRows } = await pool.query<{
      id: string;
      provider: ExternalOpportunityProvider;
      source_type: OpportunitySourceType | null;
      canonical_url: string;
      source_url: string | null;
      application_url: string | null;
      title: string;
      company_name: string;
      location: string;
      work_mode: NormalizedWorkMode;
      opportunity_type: NormalizedOpportunityType;
      salary_min: number | null;
      salary_max: number | null;
      salary_currency: string;
      salary_label: string;
      stipend_label: string | null;
      internship_duration: string | null;
      qualification: string | null;
      experience_level: string | null;
      eligibility: string | null;
      required_skills: string[];
      description_excerpt: string;
      posted_at: Date | string | null;
      expires_at: Date | string | null;
    }>(
      `SELECT id, provider, source_type, canonical_url, source_url, application_url,
              title, company_name, location, work_mode, opportunity_type,
              salary_min, salary_max, salary_currency, salary_label,
              stipend_label, internship_duration, qualification, experience_level, eligibility,
              required_skills, description_excerpt, posted_at, expires_at
         FROM balatalent_external_opportunities
        WHERE ${conditions.join(' AND ')}
        ORDER BY posted_at DESC NULLS LAST, last_synced_at DESC
        LIMIT 200`,
      params,
    );
    for (const row of extRows) {
      candidates.push({
        id: row.id,
        sourceType: 'external',
        discoverySourceType: row.source_type ?? null,
        provider: row.provider,
        title: row.title,
        companyName: row.company_name,
        location: row.location,
        workMode: row.work_mode,
        opportunityType: row.opportunity_type,
        salaryMin: row.salary_min === null ? null : Number(row.salary_min),
        salaryMax: row.salary_max === null ? null : Number(row.salary_max),
        salaryCurrency: row.salary_currency,
        salaryLabel: row.salary_label,
        stipendLabel: row.stipend_label ?? null,
        internshipDuration: row.internship_duration ?? null,
        qualification: row.qualification ?? null,
        experienceLevel: row.experience_level ?? null,
        eligibility: row.eligibility ?? null,
        requiredSkills: Array.isArray(row.required_skills) ? row.required_skills : [],
        descriptionExcerpt: row.description_excerpt,
        canonicalUrl: row.canonical_url,
        sourceUrl: row.source_url ?? null,
        applicationUrl: row.application_url ?? row.canonical_url,
        postedAt: toIso(row.posted_at),
        expiresAt: toIso(row.expires_at),
      });
    }
  }

  const matchCtx: CandidateMatchContext = { onboarding, skills, roles };

  const scored: MatchedOpportunityItem[] = [];
  for (const opp of candidates) {
    if (!filterOpportunityCandidate(opp, query)) continue;

    const bm = opp.sourceType === 'internal'
      ? internalBookmarkMap.get(opp.id)
      : externalBookmarkMap.get(opp.id);
    if (!query.includeDismissed && bm?.stage === 'dismissed') continue;

    const match = computeHybridMatchScore(opp, matchCtx);
    if (match.totalScore < effectiveMinScore) continue;

    scored.push({
      ...opp,
      bookmarkId: bm?.id ?? null,
      bookmarkStage: bm?.stage ?? null,
      match,
    });
  }

  const sorted = sortOpportunityItems(scored, effectiveSortBy);

  return {
    items: sorted.slice(0, query.limit),
    totalCount: sorted.length,
    searchMode,
    sortBy: effectiveSortBy,
    providers: getOpportunityProvidersStatus(),
  };
}

interface BookmarkRow {
  id: string;
  user_id: string;
  institution_id: string | null;
  source_type: 'internal' | 'external';
  internal_posting_id: string | null;
  external_opportunity_id: string | null;
  stage: BookmarkStage;
  notes: string;
  applied_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
  opportunity_title?: string | null;
  company_name?: string | null;
  location?: string | null;
  canonical_url?: string | null;
  provider?: string | null;
}

function mapBookmarkRow(row: BookmarkRow): OpportunityBookmarkRecord {
  return {
    id: row.id,
    userId: row.user_id,
    institutionId: row.institution_id,
    sourceType: row.source_type,
    internalPostingId: row.internal_posting_id,
    externalOpportunityId: row.external_opportunity_id,
    stage: row.stage,
    notes: row.notes,
    appliedAt: toIso(row.applied_at),
    createdAt: toIso(row.created_at)!,
    updatedAt: toIso(row.updated_at)!,
    ...(row.opportunity_title ? { opportunityTitle: row.opportunity_title } : {}),
    ...(row.company_name ? { companyName: row.company_name } : {}),
    ...(row.location ? { location: row.location } : {}),
    ...(row.canonical_url !== undefined ? { canonicalUrl: row.canonical_url } : {}),
    ...(row.provider ? { provider: row.provider } : {}),
  };
}

export async function listCandidateBookmarks(
  userId: string,
  stage?: BookmarkStage,
): Promise<OpportunityBookmarkRecord[]> {
  const params: unknown[] = [userId];
  let stageFilter = '';
  if (stage) {
    params.push(stage);
    stageFilter = `AND b.stage = $${params.length}`;
  }
  const { rows } = await pool.query<BookmarkRow>(
    `SELECT b.id, b.user_id, b.institution_id, b.source_type, b.internal_posting_id,
            b.external_opportunity_id, b.stage, b.notes, b.applied_at, b.created_at, b.updated_at,
            COALESCE(p.title, e.title) AS opportunity_title,
            COALESCE(p.organization_name, e.company_name) AS company_name,
            COALESCE(p.location, e.location) AS location,
            e.canonical_url AS canonical_url,
            COALESCE(e.provider, 'internal') AS provider
       FROM balatalent_opportunity_bookmarks b
       LEFT JOIN balatalent_job_postings p ON p.id = b.internal_posting_id
       LEFT JOIN balatalent_external_opportunities e ON e.id = b.external_opportunity_id
      WHERE b.user_id = $1 AND b.removed_at IS NULL ${stageFilter}
      ORDER BY b.updated_at DESC
      LIMIT 150`,
    params,
  );
  return rows.map(mapBookmarkRow);
}

export async function upsertOpportunityBookmark(
  userId: string,
  input: UpsertBookmarkInput,
  actor: AuditActor,
): Promise<OpportunityBookmarkRecord> {
  const profile = await getOrCreateBalaTalentProfile(userId);
  if (profile.ageBand !== 'adult_18_plus' || !profile.recruitmentEnabled) {
    throw new MatchingError(
      403,
      'RECRUITMENT_AGE_GATE_BLOCKED',
      'Adult-only (18+) policy: verify your 18+ age band and enable recruitment opt-in before bookmarking opportunities.',
    );
  }

  return runAuditedTransaction(pool, async (client) => {
    if (input.sourceType === 'internal') {
      const checkRes = await client.query<{ id: string }>(
        `SELECT id FROM balatalent_job_postings WHERE id = $1 AND status = 'published' LIMIT 1`,
        [input.internalPostingId],
      );
      if (!checkRes.rows[0]) {
        throw new MatchingError(404, 'opportunity_not_found', 'Internal job posting not found.');
      }
    } else {
      const checkRes = await client.query<{ id: string }>(
        `SELECT id FROM balatalent_external_opportunities WHERE id = $1 AND removed_at IS NULL LIMIT 1`,
        [input.externalOpportunityId],
      );
      if (!checkRes.rows[0]) {
        throw new MatchingError(404, 'opportunity_not_found', 'External opportunity not found.');
      }
    }

    const existing = await client.query<BookmarkRow>(
      input.sourceType === 'internal'
        ? `SELECT id, user_id, institution_id, source_type, internal_posting_id, external_opportunity_id,
                  stage, notes, applied_at, created_at, updated_at
             FROM balatalent_opportunity_bookmarks
            WHERE user_id = $1 AND internal_posting_id = $2 AND removed_at IS NULL
            LIMIT 1`
        : `SELECT id, user_id, institution_id, source_type, internal_posting_id, external_opportunity_id,
                  stage, notes, applied_at, created_at, updated_at
             FROM balatalent_opportunity_bookmarks
            WHERE user_id = $1 AND external_opportunity_id = $2 AND removed_at IS NULL
            LIMIT 1`,
      [userId, input.sourceType === 'internal' ? input.internalPostingId : input.externalOpportunityId],
    );

    const markApplied = input.stage === 'applied';
    let savedRow: BookmarkRow;

    if (existing.rows[0]) {
      const { rows } = await client.query<BookmarkRow>(
        `UPDATE balatalent_opportunity_bookmarks
            SET stage = $2,
                notes = COALESCE($3, notes),
                applied_at = CASE WHEN $4 THEN COALESCE(applied_at, now()) ELSE applied_at END,
                updated_at = now()
          WHERE id = $1 AND user_id = $5 AND removed_at IS NULL
        RETURNING id, user_id, institution_id, source_type, internal_posting_id, external_opportunity_id,
                  stage, notes, applied_at, created_at, updated_at`,
        [existing.rows[0].id, input.stage, input.notes ?? null, markApplied, userId],
      );
      savedRow = rows[0];
    } else {
      const id = `btbm_${randomUUID()}`;
      const { rows } = await client.query<BookmarkRow>(
        `INSERT INTO balatalent_opportunity_bookmarks
           (id, user_id, institution_id, age_band_snapshot, source_type, internal_posting_id,
            external_opportunity_id, stage, notes, applied_at)
         VALUES ($1, $2, $3, 'adult_18_plus', $4, $5, $6, $7, $8, CASE WHEN $9 THEN now() ELSE NULL END)
         RETURNING id, user_id, institution_id, source_type, internal_posting_id, external_opportunity_id,
                   stage, notes, applied_at, created_at, updated_at`,
        [
          id,
          userId,
          profile.institutionId,
          input.sourceType,
          input.sourceType === 'internal' ? input.internalPostingId : null,
          input.sourceType === 'external' ? input.externalOpportunityId : null,
          input.stage,
          input.notes ?? '',
          markApplied,
        ],
      );
      savedRow = rows[0];
    }

    await recordAuditEvent(client, {
      action: 'balatalent.opportunity_bookmark_saved',
      actor,
      organizationId: profile.institutionId,
      resourceId: savedRow.id,
      metadata: {
        source_type: savedRow.source_type,
        stage: savedRow.stage,
      },
    });
    return mapBookmarkRow(savedRow);
  });
}

export async function archiveOpportunityBookmark(
  userId: string,
  bookmarkId: string,
  actor: AuditActor,
): Promise<OpportunityBookmarkRecord> {
  return runAuditedTransaction(pool, async (client) => {
    const { rows } = await client.query<BookmarkRow>(
      `UPDATE balatalent_opportunity_bookmarks
          SET removed_at = now(),
              updated_at = now()
        WHERE id = $1 AND user_id = $2 AND removed_at IS NULL
      RETURNING id, user_id, institution_id, source_type, internal_posting_id, external_opportunity_id,
                stage, notes, applied_at, created_at, updated_at`,
      [bookmarkId, userId],
    );
    if (!rows[0]) {
      throw new MatchingError(404, 'bookmark_not_found', 'Opportunity bookmark not found.');
    }
    const archived = mapBookmarkRow(rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.opportunity_bookmark_archived',
      actor,
      organizationId: archived.institutionId,
      resourceId: archived.id,
      metadata: {
        source_type: archived.sourceType,
      },
    });
    return archived;
  });
}
