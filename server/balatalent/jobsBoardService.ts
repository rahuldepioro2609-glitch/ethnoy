import { randomUUID } from 'node:crypto';
import {
  type AuditActor,
  recordAuditEvent,
  runAuditedTransaction,
} from '../audit.js';
import { pool } from '../db.js';
import {
  getThroughEgressWithResponse,
  parseEgressAddress,
  postThroughEgressWithResponse,
} from '../egressTransport.js';
import type { AuthoringScope } from './authoringService.js';
import { getOrCreateBalaTalentProfile } from './profileService.js';
import type {
  BalaTalentExternalConnectorStatus,
  BalaTalentExternalJobListing,
  BalaTalentJobApplication,
  BalaTalentJobPosting,
  CreateJobPostingInput,
  JobApplicationStatus,
  JobPostingStatus,
  JobType,
  ReviewJobApplicationInput,
  ReviewableJobApplicationStatus,
  SubmitJobApplicationInput,
  UpdateJobPostingInput,
  WorkMode,
} from './types.js';

export class JobsBoardError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'JobsBoardError';
    this.status = status;
    this.code = code;
  }
}

const ADZUNA_HOST = 'api.adzuna.com';
const JOOBLE_HOST = 'jooble.org';
const EXTERNAL_CACHE_TTL_MS = 30 * 60 * 1000;
const EXTERNAL_CACHE_MAX_ENTRIES = 50;
const EXTERNAL_TIMEOUT_MS = 8_000;

interface ExternalJobsCacheEntry {
  expiresAt: number;
  jobs: BalaTalentExternalJobListing[];
}

const adzunaCache = new Map<string, ExternalJobsCacheEntry>();
const joobleCache = new Map<string, ExternalJobsCacheEntry>();

function getAdzunaConfig(env: NodeJS.ProcessEnv = process.env): {
  appId: string;
  appKey: string;
  country: string;
} | null {
  const appId = env.ADZUNA_APP_ID?.trim() ?? '';
  const appKey = env.ADZUNA_APP_KEY?.trim() ?? '';
  if (!appId || !appKey) return null;
  const rawCountry = (env.ADZUNA_COUNTRY?.trim() || 'in').toLowerCase();
  const country = /^[a-z]{2}$/.test(rawCountry) ? rawCountry : 'in';
  return { appId, appKey, country };
}

function getJoobleConfig(env: NodeJS.ProcessEnv = process.env): {
  apiKey: string;
  defaultLocation: string;
} | null {
  const apiKey = env.JOOBLE_API_KEY?.trim() ?? '';
  if (!apiKey) return null;
  const defaultLocation = env.JOOBLE_DEFAULT_LOCATION?.trim() || 'India';
  return { apiKey, defaultLocation };
}

function resolveEgressAddress(env: NodeJS.ProcessEnv = process.env): string {
  return (
    env.BALATALENT_EGRESS_PROXY ||
    env.EGRESS_PROXY_ADDRESS ||
    env.RESEND_EGRESS_ADDRESS ||
    env.RESEND_EGRESS_PROXY ||
    ''
  ).trim();
}

function stripHtml(raw: string): string {
  return raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
}

function sanitizeExternalUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function formatAdzunaSalary(min: unknown, max: unknown, country: string): string {
  const lo = typeof min === 'number' && Number.isFinite(min) && min > 0 ? Math.round(min) : null;
  const hi = typeof max === 'number' && Number.isFinite(max) && max > 0 ? Math.round(max) : null;
  if (!lo && !hi) return '';
  const currency = country === 'in' ? '₹' : country === 'gb' ? '£' : country === 'us' ? '$' : '';
  const fmt = (val: number) => {
    if (country === 'in' && val >= 100_000) {
      return `${currency}${(val / 100_000).toFixed(1).replace(/\.0$/, '')}L`;
    }
    return `${currency}${val.toLocaleString(country === 'in' ? 'en-IN' : 'en-US')}`;
  };
  if (lo && hi && lo !== hi) return `${fmt(lo)} – ${fmt(hi)} / yr`;
  return `${fmt(lo ?? hi!)} / yr`;
}

function formatAdzunaJobType(contractTime: unknown, contractType: unknown): string {
  const parts: string[] = [];
  if (typeof contractTime === 'string' && contractTime.trim()) {
    parts.push(contractTime.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()));
  }
  if (typeof contractType === 'string' && contractType.trim()) {
    parts.push(contractType.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()));
  }
  return parts.join(' · ') || 'Full Time';
}

/**
 * ADR-004: External job-board connectors remain disabled behind feature flags until
 * explicitly provisioned, egress-allowlisted, and approved.
 */
export function getExternalConnectorsStatus(
  env: NodeJS.ProcessEnv = process.env,
): BalaTalentExternalConnectorStatus {
  const adzuna = getAdzunaConfig(env);
  const jooble = getJoobleConfig(env);
  const active: ('adzuna' | 'jooble')[] = [];
  if (jooble) active.push('jooble');
  if (adzuna) active.push('adzuna');

  if (active.length > 0) {
    const reason =
      jooble && adzuna
        ? ('external_live' as const)
        : jooble
          ? ('jooble_live' as const)
          : ('adzuna_live' as const);
    return Object.freeze({
      enabled: true,
      connectors: Object.freeze(['jooble', 'adzuna', 'greenhouse', 'lever', 'ashby'] as const),
      activeConnectors: Object.freeze(active),
      country: adzuna?.country ?? 'in',
      reason,
    });
  }
  return Object.freeze({
    enabled: false,
    connectors: Object.freeze(['jooble', 'adzuna', 'greenhouse', 'lever', 'ashby'] as const),
    activeConnectors: Object.freeze([] as const),
    reason: 'external_connectors_disabled_by_policy' as const,
  });
}

interface AdzunaRawResult {
  id?: string | number;
  title?: string;
  description?: string;
  redirect_url?: string;
  created?: string;
  salary_min?: number;
  salary_max?: number;
  contract_time?: string;
  contract_type?: string;
  company?: { display_name?: string };
  location?: { display_name?: string };
  category?: { label?: string };
}

export async function fetchAdzunaExternalJobs(
  options: { query?: string; location?: string; resultsPerPage?: number } = {},
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ jobs: BalaTalentExternalJobListing[]; cached: boolean; error: string | null }> {
  const config = getAdzunaConfig(env);
  if (!config) {
    return { jobs: [], cached: false, error: null };
  }

  const query = (options.query ?? '').trim();
  const location = (options.location ?? '').trim();
  const resultsPerPage = Math.min(Math.max(Math.floor(options.resultsPerPage ?? 12), 1), 20);
  const cacheKey = `${config.country}|${query.toLowerCase()}|${location.toLowerCase()}|${resultsPerPage}`;

  const now = Date.now();
  const existing = adzunaCache.get(cacheKey);
  if (existing && existing.expiresAt > now) {
    return { jobs: existing.jobs, cached: true, error: null };
  }

  const url = new URL(`https://${ADZUNA_HOST}/v1/api/jobs/${encodeURIComponent(config.country)}/search/1`);
  url.searchParams.set('app_id', config.appId);
  url.searchParams.set('app_key', config.appKey);
  url.searchParams.set('results_per_page', String(resultsPerPage));
  url.searchParams.set('content-type', 'application/json');
  if (query) url.searchParams.set('what', query);
  if (location) url.searchParams.set('where', location);

  const rawEgress = resolveEgressAddress(env);
  const egress = rawEgress ? parseEgressAddress(rawEgress) : null;
  if (rawEgress && !egress) {
    return { jobs: [], cached: false, error: 'Adzuna egress proxy configuration is invalid.' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), EXTERNAL_TIMEOUT_MS);
  const headers: Record<string, string> = { Accept: 'application/json' };

  let statusCode = 0;
  let responseBody = '';
  try {
    if (egress) {
      const res = await getThroughEgressWithResponse(egress, url, headers, controller.signal);
      statusCode = res.status;
      responseBody = res.body;
    } else {
      const res = await fetch(url, { method: 'GET', headers, signal: controller.signal });
      statusCode = res.status;
      responseBody = await res.text();
    }
  } catch (err) {
    const isAbort = err instanceof Error && (err.name === 'AbortError' || err.message === 'aborted');
    return {
      jobs: [],
      cached: false,
      error: isAbort
        ? 'Live Adzuna job search timed out. Try refreshing shortly.'
        : 'Could not reach the live Adzuna jobs service right now.',
    };
  } finally {
    clearTimeout(timer);
  }

  if (statusCode === 429) {
    return {
      jobs: [],
      cached: false,
      error: 'Adzuna API call quota limit reached for the current billing/test window.',
    };
  }
  if (statusCode === 401 || statusCode === 403) {
    return {
      jobs: [],
      cached: false,
      error: 'Adzuna API credentials were rejected by upstream. Verify ADZUNA_APP_ID and ADZUNA_APP_KEY.',
    };
  }
  if (statusCode < 200 || statusCode >= 300) {
    return {
      jobs: [],
      cached: false,
      error: `Adzuna jobs service returned HTTP ${statusCode}.`,
    };
  }

  let parsed: { results?: AdzunaRawResult[] };
  try {
    parsed = JSON.parse(responseBody) as { results?: AdzunaRawResult[] };
  } catch {
    return { jobs: [], cached: false, error: 'Received an unexpected response from Adzuna.' };
  }

  const rawList = Array.isArray(parsed.results) ? parsed.results : [];
  const jobs: BalaTalentExternalJobListing[] = [];
  for (const item of rawList) {
    const redirectUrl = sanitizeExternalUrl(item.redirect_url);
    const title = typeof item.title === 'string' ? stripHtml(item.title) : '';
    if (!redirectUrl || !title) continue;
    jobs.push({
      id: `adzuna_${String(item.id ?? randomUUID())}`,
      source: 'adzuna',
      title,
      organizationName: (item.company?.display_name || 'Hiring Organization').trim(),
      location: (item.location?.display_name || config.country.toUpperCase()).trim(),
      description: typeof item.description === 'string' ? stripHtml(item.description).slice(0, 600) : '',
      salaryLabel: formatAdzunaSalary(item.salary_min, item.salary_max, config.country),
      jobTypeLabel: formatAdzunaJobType(item.contract_time, item.contract_type),
      categoryLabel: (item.category?.label || 'General').trim(),
      redirectUrl,
      createdAt: typeof item.created === 'string' && item.created ? item.created : null,
    });
  }

  if (adzunaCache.size >= EXTERNAL_CACHE_MAX_ENTRIES) {
    const oldestKey = adzunaCache.keys().next().value;
    if (oldestKey) adzunaCache.delete(oldestKey);
  }
  adzunaCache.set(cacheKey, { expiresAt: now + EXTERNAL_CACHE_TTL_MS, jobs });

  return { jobs, cached: false, error: null };
}

interface JoobleRawJob {
  id?: string | number;
  title?: string;
  location?: string;
  snippet?: string;
  salary?: string;
  source?: string;
  type?: string;
  link?: string;
  company?: string;
  updated?: string;
}

export async function fetchJoobleExternalJobs(
  options: { query?: string; location?: string; resultsPerPage?: number } = {},
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ jobs: BalaTalentExternalJobListing[]; cached: boolean; error: string | null }> {
  const config = getJoobleConfig(env);
  if (!config) {
    return { jobs: [], cached: false, error: null };
  }

  const query = (options.query ?? '').trim();
  const location = (options.location ?? '').trim() || config.defaultLocation;
  const resultsPerPage = Math.min(Math.max(Math.floor(options.resultsPerPage ?? 12), 1), 20);
  const cacheKey = `${query.toLowerCase()}|${location.toLowerCase()}|${resultsPerPage}`;

  const now = Date.now();
  const existing = joobleCache.get(cacheKey);
  if (existing && existing.expiresAt > now) {
    return { jobs: existing.jobs, cached: true, error: null };
  }

  const url = new URL(`https://${JOOBLE_HOST}/api/${encodeURIComponent(config.apiKey)}`);
  const payload = JSON.stringify({
    keywords: query,
    location,
    page: '1',
    ResultOnPage: String(resultsPerPage),
  });

  const rawEgress = resolveEgressAddress(env);
  const egress = rawEgress ? parseEgressAddress(rawEgress) : null;
  if (rawEgress && !egress) {
    return { jobs: [], cached: false, error: 'Jooble egress proxy configuration is invalid.' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), EXTERNAL_TIMEOUT_MS);
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };

  let statusCode = 0;
  let responseBody = '';
  try {
    if (egress) {
      const res = await postThroughEgressWithResponse(egress, url, headers, payload, controller.signal);
      statusCode = res.status;
      responseBody = res.body;
    } else {
      const res = await fetch(url, { method: 'POST', headers, body: payload, signal: controller.signal });
      statusCode = res.status;
      responseBody = await res.text();
    }
  } catch (err) {
    const isAbort = err instanceof Error && (err.name === 'AbortError' || err.message === 'aborted');
    return {
      jobs: [],
      cached: false,
      error: isAbort
        ? 'Live Jooble job search timed out. Try refreshing shortly.'
        : 'Could not reach the live Jooble jobs service right now.',
    };
  } finally {
    clearTimeout(timer);
  }

  if (statusCode === 429) {
    return {
      jobs: [],
      cached: false,
      error: 'Jooble API daily request limit reached. Try again later.',
    };
  }
  if (statusCode === 401 || statusCode === 403) {
    return {
      jobs: [],
      cached: false,
      error: 'Jooble API key was rejected by upstream. Verify JOOBLE_API_KEY.',
    };
  }
  if (statusCode < 200 || statusCode >= 300) {
    return {
      jobs: [],
      cached: false,
      error: `Jooble jobs service returned HTTP ${statusCode}.`,
    };
  }

  let parsed: { jobs?: JoobleRawJob[] };
  try {
    parsed = JSON.parse(responseBody) as { jobs?: JoobleRawJob[] };
  } catch {
    return { jobs: [], cached: false, error: 'Received an unexpected response from Jooble.' };
  }

  const rawList = Array.isArray(parsed.jobs) ? parsed.jobs : [];
  const jobs: BalaTalentExternalJobListing[] = [];
  for (const item of rawList) {
    const redirectUrl = sanitizeExternalUrl(item.link);
    const title = typeof item.title === 'string' ? stripHtml(item.title) : '';
    if (!redirectUrl || !title) continue;
    jobs.push({
      id: `jooble_${String(item.id ?? randomUUID())}`,
      source: 'jooble',
      title,
      organizationName: (typeof item.company === 'string' && item.company.trim()) ? item.company.trim() : 'Hiring Organization',
      location: (typeof item.location === 'string' && item.location.trim()) ? item.location.trim() : location,
      description: typeof item.snippet === 'string' ? stripHtml(item.snippet).slice(0, 600) : '',
      salaryLabel: typeof item.salary === 'string' ? item.salary.trim() : '',
      jobTypeLabel: (typeof item.type === 'string' && item.type.trim()) ? item.type.trim() : 'Full Time',
      categoryLabel: (typeof item.source === 'string' && item.source.trim()) ? `via ${item.source.trim()}` : 'Jooble',
      redirectUrl,
      createdAt: typeof item.updated === 'string' && item.updated ? item.updated : null,
    });
  }

  if (joobleCache.size >= EXTERNAL_CACHE_MAX_ENTRIES) {
    const oldestKey = joobleCache.keys().next().value;
    if (oldestKey) joobleCache.delete(oldestKey);
  }
  joobleCache.set(cacheKey, { expiresAt: now + EXTERNAL_CACHE_TTL_MS, jobs });

  return { jobs, cached: false, error: null };
}

export async function fetchExternalJobs(
  options: { query?: string; location?: string; resultsPerPage?: number } = {},
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ jobs: BalaTalentExternalJobListing[]; cached: boolean; error: string | null }> {
  const hasJooble = Boolean(getJoobleConfig(env));
  const hasAdzuna = Boolean(getAdzunaConfig(env));
  if (!hasJooble && !hasAdzuna) {
    return { jobs: [], cached: false, error: null };
  }

  const tasks: Array<Promise<{ jobs: BalaTalentExternalJobListing[]; cached: boolean; error: string | null }>> = [];
  if (hasJooble) tasks.push(fetchJoobleExternalJobs(options, env));
  if (hasAdzuna) tasks.push(fetchAdzunaExternalJobs(options, env));

  const results = await Promise.all(tasks);
  const seenUrls = new Set<string>();
  const merged: BalaTalentExternalJobListing[] = [];
  const errors: string[] = [];
  let allCached = true;

  for (const res of results) {
    if (!res.cached) allCached = false;
    if (res.error) errors.push(res.error);
    for (const job of res.jobs) {
      if (seenUrls.has(job.redirectUrl)) continue;
      seenUrls.add(job.redirectUrl);
      merged.push(job);
    }
  }

  return {
    jobs: merged,
    cached: allCached && merged.length > 0,
    error: errors.length > 0 ? errors.join(' ') : null,
  };
}

const VALID_POSTING_TRANSITIONS: Readonly<Record<JobPostingStatus, readonly JobPostingStatus[]>> = Object.freeze({
  draft: ['published', 'archived'],
  published: ['closed', 'archived'],
  closed: ['published', 'archived'],
  archived: ['draft'],
});

export function isValidPostingTransition(current: JobPostingStatus, next: JobPostingStatus): boolean {
  if (current === next) return true;
  return VALID_POSTING_TRANSITIONS[current].includes(next);
}

export function isValidApplicationReviewStatus(
  current: JobApplicationStatus,
  next: ReviewableJobApplicationStatus,
): boolean {
  if (current === 'withdrawn') return false;
  return ['under_review', 'shortlisted', 'rejected', 'offered'].includes(next);
}

interface PostingRow {
  id: string;
  slug: string;
  institution_id: string | null;
  title: string;
  organization_name: string;
  job_type: JobType;
  work_mode: WorkMode;
  location: string;
  description: string;
  required_skills: string[];
  stipend_or_salary_label: string;
  application_deadline: Date | string | null;
  source_kind: 'internal';
  status: JobPostingStatus;
  adult_only: boolean;
  application_count?: string | number;
  published_at: Date | string | null;
  closed_at: Date | string | null;
  created_by_user_id: string;
  created_at: Date | string;
  updated_at: Date | string;
}

interface ApplicationRow {
  id: string;
  posting_id: string;
  user_id: string;
  institution_id: string | null;
  age_band_snapshot: 'adult_18_plus';
  cover_note: string;
  portfolio_ref: string | null;
  status: JobApplicationStatus;
  reviewer_note: string;
  reviewed_by_user_id: string | null;
  reviewed_at: Date | string | null;
  submitted_at: Date | string;
  updated_at: Date | string;
}

function toIso(value: Date | string | null): string | null {
  if (value === null) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

function toDateOnly(value: Date | string | null): string | null {
  if (value === null) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function mapPosting(row: PostingRow): BalaTalentJobPosting {
  const mapped: BalaTalentJobPosting = {
    id: row.id,
    slug: row.slug,
    institutionId: row.institution_id,
    title: row.title,
    organizationName: row.organization_name,
    jobType: row.job_type,
    workMode: row.work_mode,
    location: row.location,
    description: row.description,
    requiredSkills: Array.isArray(row.required_skills) ? row.required_skills : [],
    stipendOrSalaryLabel: row.stipend_or_salary_label,
    applicationDeadline: toDateOnly(row.application_deadline),
    sourceKind: 'internal',
    status: row.status,
    adultOnly: true,
    publishedAt: toIso(row.published_at),
    closedAt: toIso(row.closed_at),
    createdByUserId: row.created_by_user_id,
    createdAt: toIso(row.created_at)!,
    updatedAt: toIso(row.updated_at)!,
  };
  if (row.application_count !== undefined) {
    mapped.applicationCount = Number(row.application_count);
  }
  return mapped;
}

function mapApplication(row: ApplicationRow): BalaTalentJobApplication {
  return {
    id: row.id,
    postingId: row.posting_id,
    userId: row.user_id,
    institutionId: row.institution_id,
    ageBandSnapshot: row.age_band_snapshot,
    coverNote: row.cover_note,
    portfolioRef: row.portfolio_ref,
    status: row.status,
    reviewerNote: row.reviewer_note,
    reviewedByUserId: row.reviewed_by_user_id,
    reviewedAt: toIso(row.reviewed_at),
    submittedAt: toIso(row.submitted_at)!,
    updatedAt: toIso(row.updated_at)!,
  };
}

function scopeInstitutionId(scope: AuthoringScope): string | null {
  return scope.kind === 'institution' ? scope.institutionId : null;
}

function scopeWhereClause(scope: AuthoringScope, paramIndex: number): { sql: string; values: unknown[] } {
  if (scope.kind === 'institution') {
    return { sql: `institution_id = $${paramIndex}`, values: [scope.institutionId] };
  }
  return { sql: 'institution_id IS NULL', values: [] };
}

// ---------------------------------------------------------------------------
// Adult Learner (18+ Exam surface) Flows
// ---------------------------------------------------------------------------

export async function listPublishedJobPostings(
  userId: string,
  filters: { jobType?: JobType; workMode?: WorkMode; q?: string; location?: string; includeExternal?: boolean },
): Promise<{
  postings: Array<BalaTalentJobPosting & { myApplicationStatus: JobApplicationStatus | null }>;
  externalJobs: BalaTalentExternalJobListing[];
  externalCached: boolean;
  externalError: string | null;
  externalConnectors: BalaTalentExternalConnectorStatus;
}> {
  const profile = await getOrCreateBalaTalentProfile(userId);
  const values: unknown[] = [userId, profile.institutionId];
  const conditions: string[] = [
    "p.status = 'published'",
    'p.removed_at IS NULL',
    '(p.institution_id IS NULL OR ($2::text IS NOT NULL AND p.institution_id = $2::text))',
  ];

  if (filters.jobType) {
    values.push(filters.jobType);
    conditions.push(`p.job_type = $${values.length}`);
  }
  if (filters.workMode) {
    values.push(filters.workMode);
    conditions.push(`p.work_mode = $${values.length}`);
  }

  const externalConnectors = getExternalConnectorsStatus();
  const shouldFetchExternal = externalConnectors.enabled && filters.includeExternal !== false;

  const [res, externalRes] = await Promise.all([
    pool.query<PostingRow & { my_application_status: JobApplicationStatus | null }>(
      `SELECT p.id, p.slug, p.institution_id, p.title, p.organization_name, p.job_type,
              p.work_mode, p.location, p.description, p.required_skills, p.stipend_or_salary_label,
              p.application_deadline, p.source_kind, p.status, p.adult_only, p.published_at,
              p.closed_at, p.created_by_user_id, p.created_at, p.updated_at,
              a.status AS my_application_status
         FROM balatalent_job_postings p
         LEFT JOIN balatalent_job_applications a
           ON a.posting_id = p.id AND a.user_id = $1
        WHERE ${conditions.join(' AND ')}
        ORDER BY p.published_at DESC NULLS LAST, p.updated_at DESC
        LIMIT 100`,
      values,
    ),
    shouldFetchExternal
      ? fetchExternalJobs({
          query: filters.q,
          location: filters.location,
          resultsPerPage: 12,
        })
      : Promise.resolve({ jobs: [] as BalaTalentExternalJobListing[], cached: false, error: null }),
  ]);

  return {
    postings: res.rows.map((row) => ({
      ...mapPosting(row),
      myApplicationStatus: row.my_application_status ?? null,
    })),
    externalJobs: externalRes.jobs,
    externalCached: externalRes.cached,
    externalError: externalRes.error,
    externalConnectors,
  };
}

export async function getPublishedJobPostingDetail(
  userId: string,
  postingId: string,
): Promise<{
  posting: BalaTalentJobPosting;
  myApplication: BalaTalentJobApplication | null;
  externalConnectors: BalaTalentExternalConnectorStatus;
}> {
  const profile = await getOrCreateBalaTalentProfile(userId);
  const postingRes = await pool.query<PostingRow>(
    `SELECT id, slug, institution_id, title, organization_name, job_type, work_mode,
            location, description, required_skills, stipend_or_salary_label,
            application_deadline, source_kind, status, adult_only, published_at,
            closed_at, created_by_user_id, created_at, updated_at
       FROM balatalent_job_postings
      WHERE id = $1
        AND status = 'published'
        AND removed_at IS NULL
        AND (institution_id IS NULL OR ($2::text IS NOT NULL AND institution_id = $2::text))
      LIMIT 1`,
    [postingId, profile.institutionId],
  );
  const postingRow = postingRes.rows[0];
  if (!postingRow) {
    throw new JobsBoardError(404, 'job_posting_not_found', 'Job posting not found or no longer published.');
  }

  const appRes = await pool.query<ApplicationRow>(
    `SELECT id, posting_id, user_id, institution_id, age_band_snapshot, cover_note,
            portfolio_ref, status, reviewer_note, reviewed_by_user_id, reviewed_at,
            submitted_at, updated_at
       FROM balatalent_job_applications
      WHERE posting_id = $1 AND user_id = $2
      LIMIT 1`,
    [postingId, userId],
  );

  return {
    posting: mapPosting(postingRow),
    myApplication: appRes.rows[0] ? mapApplication(appRes.rows[0]) : null,
    externalConnectors: getExternalConnectorsStatus(),
  };
}

export async function submitJobApplication(
  userId: string,
  postingId: string,
  input: SubmitJobApplicationInput,
  actor: AuditActor,
): Promise<BalaTalentJobApplication> {
  const profile = await getOrCreateBalaTalentProfile(userId);
  if (profile.ageBand !== 'adult_18_plus' || !profile.recruitmentEnabled) {
    throw new JobsBoardError(
      403,
      'RECRUITMENT_AGE_GATE_BLOCKED',
      'Job applications are restricted to verified 18+ learners who have opted into recruitment.',
    );
  }

  return runAuditedTransaction(pool, async (client) => {
    const postingRes = await client.query<PostingRow>(
      `SELECT id, slug, institution_id, title, organization_name, job_type, work_mode,
              location, description, required_skills, stipend_or_salary_label,
              application_deadline, source_kind, status, adult_only, published_at,
              closed_at, created_by_user_id, created_at, updated_at
         FROM balatalent_job_postings
        WHERE id = $1
          AND status = 'published'
          AND removed_at IS NULL
          AND (institution_id IS NULL OR ($2::text IS NOT NULL AND institution_id = $2::text))
        LIMIT 1`,
      [postingId, profile.institutionId],
    );
    const posting = postingRes.rows[0];
    if (!posting) {
      throw new JobsBoardError(404, 'job_posting_not_found', 'Job posting not found or not open for applications.');
    }

    const dupRes = await client.query<{ id: string }>(
      `SELECT id FROM balatalent_job_applications WHERE posting_id = $1 AND user_id = $2 LIMIT 1`,
      [postingId, userId],
    );
    if (dupRes.rows[0]) {
      throw new JobsBoardError(409, 'job_already_applied', 'You have already applied to this job posting.');
    }

    const id = `btja_${randomUUID()}`;
    const inserted = await client.query<ApplicationRow>(
      `INSERT INTO balatalent_job_applications
         (id, posting_id, user_id, institution_id, age_band_snapshot, cover_note, portfolio_ref, status)
       VALUES ($1, $2, $3, $4, 'adult_18_plus', $5, $6, 'submitted')
       RETURNING id, posting_id, user_id, institution_id, age_band_snapshot, cover_note,
                 portfolio_ref, status, reviewer_note, reviewed_by_user_id, reviewed_at,
                 submitted_at, updated_at`,
      [id, postingId, userId, posting.institution_id, input.coverNote, input.portfolioRef ?? null],
    );

    const app = mapApplication(inserted.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.job_application_submitted',
      actor,
      organizationId: posting.institution_id,
      resourceId: app.id,
      metadata: {
        posting_slug: posting.slug,
        age_band: 'adult_18_plus',
      },
    });
    return app;
  });
}

export async function listLearnerJobApplications(
  userId: string,
): Promise<Array<BalaTalentJobApplication & { postingTitle: string; organizationName: string; postingStatus: JobPostingStatus }>> {
  const res = await pool.query<
    ApplicationRow & { posting_title: string; organization_name: string; posting_status: JobPostingStatus }
  >(
    `SELECT a.id, a.posting_id, a.user_id, a.institution_id, a.age_band_snapshot, a.cover_note,
            a.portfolio_ref, a.status, a.reviewer_note, a.reviewed_by_user_id, a.reviewed_at,
            a.submitted_at, a.updated_at,
            p.title AS posting_title, p.organization_name, p.status AS posting_status
       FROM balatalent_job_applications a
       JOIN balatalent_job_postings p ON p.id = a.posting_id
      WHERE a.user_id = $1
      ORDER BY a.submitted_at DESC
      LIMIT 100`,
    [userId],
  );
  return res.rows.map((row) => ({
    ...mapApplication(row),
    postingTitle: row.posting_title,
    organizationName: row.organization_name,
    postingStatus: row.posting_status,
  }));
}

export async function withdrawJobApplication(
  userId: string,
  applicationId: string,
  actor: AuditActor,
): Promise<BalaTalentJobApplication> {
  return runAuditedTransaction(pool, async (client) => {
    const existingRes = await client.query<ApplicationRow>(
      `SELECT id, posting_id, user_id, institution_id, age_band_snapshot, cover_note,
              portfolio_ref, status, reviewer_note, reviewed_by_user_id, reviewed_at,
              submitted_at, updated_at
         FROM balatalent_job_applications
        WHERE id = $1 AND user_id = $2
        FOR UPDATE`,
      [applicationId, userId],
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new JobsBoardError(404, 'job_application_not_found', 'Job application not found.');
    }
    if (existing.status === 'withdrawn') {
      return mapApplication(existing);
    }

    const updatedRes = await client.query<ApplicationRow>(
      `UPDATE balatalent_job_applications
          SET status = 'withdrawn',
              updated_at = now()
        WHERE id = $1
      RETURNING id, posting_id, user_id, institution_id, age_band_snapshot, cover_note,
                portfolio_ref, status, reviewer_note, reviewed_by_user_id, reviewed_at,
                submitted_at, updated_at`,
      [applicationId],
    );
    const app = mapApplication(updatedRes.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.job_application_status_changed',
      actor,
      organizationId: app.institutionId,
      resourceId: app.id,
      metadata: {
        previous_status: existing.status,
        new_status: 'withdrawn',
      },
    });
    return app;
  });
}

// ---------------------------------------------------------------------------
// Institution (Placement Cell) & Super Admin Management Flows
// ---------------------------------------------------------------------------

export async function listManagedJobPostings(
  scope: AuthoringScope,
): Promise<BalaTalentJobPosting[]> {
  const clause = scopeWhereClause(scope, 1);
  const res = await pool.query<PostingRow>(
    `SELECT p.id, p.slug, p.institution_id, p.title, p.organization_name, p.job_type,
            p.work_mode, p.location, p.description, p.required_skills, p.stipend_or_salary_label,
            p.application_deadline, p.source_kind, p.status, p.adult_only, p.published_at,
            p.closed_at, p.created_by_user_id, p.created_at, p.updated_at,
            (SELECT count(*) FROM balatalent_job_applications a WHERE a.posting_id = p.id) AS application_count
       FROM balatalent_job_postings p
      WHERE ${clause.sql} AND p.removed_at IS NULL
      ORDER BY p.updated_at DESC
      LIMIT 100`,
    clause.values,
  );
  return res.rows.map(mapPosting);
}

export async function createManagedJobPosting(
  scope: AuthoringScope,
  input: CreateJobPostingInput,
  creatorUserId: string,
  actor: AuditActor,
): Promise<BalaTalentJobPosting> {
  const instId = scopeInstitutionId(scope);
  return runAuditedTransaction(pool, async (client) => {
    const slugCheck = await client.query<{ id: string }>(
      'SELECT id FROM balatalent_job_postings WHERE slug = $1 LIMIT 1',
      [input.slug],
    );
    if (slugCheck.rows[0]) {
      throw new JobsBoardError(409, 'job_posting_slug_conflict', 'A job posting with this slug already exists.');
    }

    const id = `btjp_${randomUUID()}`;
    const inserted = await client.query<PostingRow>(
      `INSERT INTO balatalent_job_postings
         (id, slug, institution_id, title, organization_name, job_type, work_mode, location,
          description, required_skills, stipend_or_salary_label, application_deadline,
          source_kind, status, adult_only, created_by_user_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::text[], $11, $12::date, 'internal', 'draft', true, $13)
       RETURNING id, slug, institution_id, title, organization_name, job_type, work_mode,
                 location, description, required_skills, stipend_or_salary_label,
                 application_deadline, source_kind, status, adult_only, published_at,
                 closed_at, created_by_user_id, created_at, updated_at`,
      [
        id,
        input.slug,
        instId,
        input.title,
        input.organizationName,
        input.jobType,
        input.workMode,
        input.location,
        input.description,
        input.requiredSkills,
        input.stipendOrSalaryLabel,
        input.applicationDeadline ?? null,
        creatorUserId,
      ],
    );
    const posting = mapPosting(inserted.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.job_posting_created',
      actor,
      organizationId: instId,
      resourceId: posting.id,
      metadata: {
        posting_slug: posting.slug,
        job_type: posting.jobType,
        scope: scope.kind,
      },
    });
    return posting;
  });
}

export async function updateManagedJobPosting(
  scope: AuthoringScope,
  postingId: string,
  input: UpdateJobPostingInput,
  actor: AuditActor,
): Promise<BalaTalentJobPosting> {
  const instId = scopeInstitutionId(scope);
  return runAuditedTransaction(pool, async (client) => {
    const clause = scopeWhereClause(scope, 2);
    const existingRes = await client.query<PostingRow>(
      `SELECT id, slug, institution_id, title, organization_name, job_type, work_mode,
              location, description, required_skills, stipend_or_salary_label,
              application_deadline, source_kind, status, adult_only, published_at,
              closed_at, created_by_user_id, created_at, updated_at
         FROM balatalent_job_postings
        WHERE id = $1 AND ${clause.sql} AND removed_at IS NULL
        FOR UPDATE`,
      [postingId, ...clause.values],
    );
    const current = existingRes.rows[0];
    if (!current) {
      throw new JobsBoardError(404, 'job_posting_not_found', 'Job posting not found in your scope.');
    }

    const changedFields: string[] = [];
    const nextTitle = input.title ?? current.title;
    if (input.title !== undefined && input.title !== current.title) changedFields.push('title');
    const nextOrg = input.organizationName ?? current.organization_name;
    if (input.organizationName !== undefined && input.organizationName !== current.organization_name) {
      changedFields.push('organization_name');
    }
    const nextType = input.jobType ?? current.job_type;
    if (input.jobType !== undefined && input.jobType !== current.job_type) changedFields.push('job_type');
    const nextMode = input.workMode ?? current.work_mode;
    if (input.workMode !== undefined && input.workMode !== current.work_mode) changedFields.push('work_mode');
    const nextLoc = input.location ?? current.location;
    if (input.location !== undefined && input.location !== current.location) changedFields.push('location');
    const nextDesc = input.description ?? current.description;
    if (input.description !== undefined && input.description !== current.description) changedFields.push('description');
    const nextSkills = input.requiredSkills ?? current.required_skills;
    if (input.requiredSkills !== undefined) changedFields.push('required_skills');
    const nextStipend = input.stipendOrSalaryLabel ?? current.stipend_or_salary_label;
    if (input.stipendOrSalaryLabel !== undefined && input.stipendOrSalaryLabel !== current.stipend_or_salary_label) {
      changedFields.push('stipend_or_salary_label');
    }
    const nextDeadline = input.applicationDeadline !== undefined
      ? input.applicationDeadline
      : toDateOnly(current.application_deadline);
    if (input.applicationDeadline !== undefined) changedFields.push('application_deadline');

    const updatedRes = await client.query<PostingRow>(
      `UPDATE balatalent_job_postings
          SET title = $2,
              organization_name = $3,
              job_type = $4,
              work_mode = $5,
              location = $6,
              description = $7,
              required_skills = $8::text[],
              stipend_or_salary_label = $9,
              application_deadline = $10::date,
              updated_at = now()
        WHERE id = $1
      RETURNING id, slug, institution_id, title, organization_name, job_type, work_mode,
                location, description, required_skills, stipend_or_salary_label,
                application_deadline, source_kind, status, adult_only, published_at,
                closed_at, created_by_user_id, created_at, updated_at`,
      [
        postingId,
        nextTitle,
        nextOrg,
        nextType,
        nextMode,
        nextLoc,
        nextDesc,
        nextSkills,
        nextStipend,
        nextDeadline,
      ],
    );
    const posting = mapPosting(updatedRes.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.job_posting_updated',
      actor,
      organizationId: instId,
      resourceId: posting.id,
      metadata: {
        posting_slug: posting.slug,
        changed_fields: changedFields.length > 0 ? changedFields : ['none'],
      },
    });
    return posting;
  });
}

export async function transitionManagedJobPostingStatus(
  scope: AuthoringScope,
  postingId: string,
  nextStatus: JobPostingStatus,
  actor: AuditActor,
): Promise<BalaTalentJobPosting> {
  const instId = scopeInstitutionId(scope);
  return runAuditedTransaction(pool, async (client) => {
    const clause = scopeWhereClause(scope, 2);
    const existingRes = await client.query<PostingRow>(
      `SELECT id, slug, institution_id, title, organization_name, job_type, work_mode,
              location, description, required_skills, stipend_or_salary_label,
              application_deadline, source_kind, status, adult_only, published_at,
              closed_at, created_by_user_id, created_at, updated_at
         FROM balatalent_job_postings
        WHERE id = $1 AND ${clause.sql} AND removed_at IS NULL
        FOR UPDATE`,
      [postingId, ...clause.values],
    );
    const current = existingRes.rows[0];
    if (!current) {
      throw new JobsBoardError(404, 'job_posting_not_found', 'Job posting not found in your scope.');
    }
    if (!isValidPostingTransition(current.status, nextStatus)) {
      throw new JobsBoardError(
        400,
        'invalid_posting_status_transition',
        `Cannot transition job posting from ${current.status} to ${nextStatus}.`,
      );
    }

    const updatedRes = await client.query<PostingRow>(
      `UPDATE balatalent_job_postings
          SET status = $2,
              published_at = CASE WHEN $2 = 'published' AND published_at IS NULL THEN now() ELSE published_at END,
              closed_at = CASE WHEN $2 = 'closed' THEN now() ELSE closed_at END,
              updated_at = now()
        WHERE id = $1
      RETURNING id, slug, institution_id, title, organization_name, job_type, work_mode,
                location, description, required_skills, stipend_or_salary_label,
                application_deadline, source_kind, status, adult_only, published_at,
                closed_at, created_by_user_id, created_at, updated_at`,
      [postingId, nextStatus],
    );
    const posting = mapPosting(updatedRes.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.job_posting_status_changed',
      actor,
      organizationId: instId,
      resourceId: posting.id,
      metadata: {
        posting_slug: posting.slug,
        previous_status: current.status,
        new_status: nextStatus,
      },
    });
    return posting;
  });
}

export async function listPostingApplications(
  scope: AuthoringScope,
  postingId: string,
): Promise<BalaTalentJobApplication[]> {
  const clause = scopeWhereClause(scope, 2);
  const postingRes = await pool.query<{ id: string }>(
    `SELECT id FROM balatalent_job_postings WHERE id = $1 AND ${clause.sql} AND removed_at IS NULL LIMIT 1`,
    [postingId, ...clause.values],
  );
  if (!postingRes.rows[0]) {
    throw new JobsBoardError(404, 'job_posting_not_found', 'Job posting not found in your scope.');
  }

  const res = await pool.query<ApplicationRow>(
    `SELECT id, posting_id, user_id, institution_id, age_band_snapshot, cover_note,
            portfolio_ref, status, reviewer_note, reviewed_by_user_id, reviewed_at,
            submitted_at, updated_at
       FROM balatalent_job_applications
      WHERE posting_id = $1
      ORDER BY submitted_at DESC
      LIMIT 200`,
    [postingId],
  );
  return res.rows.map(mapApplication);
}

export async function reviewPostingApplication(
  scope: AuthoringScope,
  postingId: string,
  applicationId: string,
  input: ReviewJobApplicationInput,
  reviewerUserId: string,
  actor: AuditActor,
): Promise<BalaTalentJobApplication> {
  const instId = scopeInstitutionId(scope);
  return runAuditedTransaction(pool, async (client) => {
    const clause = scopeWhereClause(scope, 2);
    const postingRes = await client.query<{ id: string }>(
      `SELECT id FROM balatalent_job_postings WHERE id = $1 AND ${clause.sql} AND removed_at IS NULL LIMIT 1`,
      [postingId, ...clause.values],
    );
    if (!postingRes.rows[0]) {
      throw new JobsBoardError(404, 'job_posting_not_found', 'Job posting not found in your scope.');
    }

    const appRes = await client.query<ApplicationRow>(
      `SELECT id, posting_id, user_id, institution_id, age_band_snapshot, cover_note,
              portfolio_ref, status, reviewer_note, reviewed_by_user_id, reviewed_at,
              submitted_at, updated_at
         FROM balatalent_job_applications
        WHERE id = $1 AND posting_id = $2
        FOR UPDATE`,
      [applicationId, postingId],
    );
    const current = appRes.rows[0];
    if (!current) {
      throw new JobsBoardError(404, 'job_application_not_found', 'Job application not found.');
    }
    if (!isValidApplicationReviewStatus(current.status, input.status)) {
      throw new JobsBoardError(
        400,
        'invalid_application_status_transition',
        `Cannot review an application currently in ${current.status} status.`,
      );
    }

    const updatedRes = await client.query<ApplicationRow>(
      `UPDATE balatalent_job_applications
          SET status = $2,
              reviewer_note = $3,
              reviewed_by_user_id = $4,
              reviewed_at = now(),
              updated_at = now()
        WHERE id = $1
      RETURNING id, posting_id, user_id, institution_id, age_band_snapshot, cover_note,
                portfolio_ref, status, reviewer_note, reviewed_by_user_id, reviewed_at,
                submitted_at, updated_at`,
      [applicationId, input.status, input.reviewerNote, reviewerUserId],
    );
    const app = mapApplication(updatedRes.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.job_application_status_changed',
      actor,
      organizationId: instId,
      resourceId: app.id,
      metadata: {
        previous_status: current.status,
        new_status: input.status,
      },
    });
    return app;
  });
}
