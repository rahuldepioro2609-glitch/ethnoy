import { createHash, randomUUID } from 'node:crypto';
import { z } from 'zod';
import { type AuditActor, recordAuditEvent, runAuditedTransaction } from '../audit.js';
import { pool } from '../db.js';
import {
  getThroughEgressWithResponse,
  parseEgressAddress,
  postThroughEgressWithResponse,
} from '../egressTransport.js';

export const OPPORTUNITY_PROVIDERS = [
  'adzuna',
  'jooble',
  'greenhouse',
  'lever',
  'remotive',
] as const;
export type OpportunityProvider = (typeof OPPORTUNITY_PROVIDERS)[number];

export type NormalizedWorkMode = 'onsite' | 'remote' | 'hybrid';
export type NormalizedOpportunityType =
  | 'full_time'
  | 'part_time'
  | 'internship'
  | 'apprenticeship'
  | 'contract'
  | 'freelance';

export interface OpportunityProviderStatus {
  provider: OpportunityProvider;
  configured: boolean;
  viaEgressProxy: boolean;
  detail: string;
}

export interface ProviderSyncRunRecord {
  id: string;
  provider: OpportunityProvider;
  status: 'running' | 'succeeded' | 'failed' | 'skipped';
  querySummary: string;
  fetchedCount: number;
  upsertedCount: number;
  expiredCount: number;
  durationMs: number | null;
  errorMessage: string | null;
  startedAt: string;
  completedAt: string | null;
}

export interface NormalizedExternalOpportunity {
  provider: OpportunityProvider;
  externalId: string;
  canonicalUrl: string;
  dedupeHash: string;
  title: string;
  companyName: string;
  location: string;
  workMode: NormalizedWorkMode;
  opportunityType: NormalizedOpportunityType;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string;
  salaryLabel: string;
  requiredSkills: string[];
  descriptionExcerpt: string;
  postedAt: string | null;
  expiresAt: string | null;
}

export const syncOpportunitiesSchema = z.object({
  providers: z.array(z.enum(OPPORTUNITY_PROVIDERS)).min(1).max(5).optional(),
  query: z.string().trim().max(120).optional(),
  location: z.string().trim().max(120).optional(),
}).strict();

export type SyncOpportunitiesInput = z.infer<typeof syncOpportunitiesSchema>;

const PROVIDER_TIMEOUT_MS = 15_000;
const STALE_LISTING_DAYS = 45;

const KNOWN_SKILL_KEYWORDS = [
  'JavaScript', 'TypeScript', 'Python', 'Java', 'C++', 'C#', 'Go', 'Rust', 'SQL',
  'React', 'Next.js', 'Angular', 'Vue', 'Node.js', 'Express', 'Django', 'Flask', 'FastAPI',
  'Spring Boot', 'PostgreSQL', 'MySQL', 'MongoDB', 'Redis', 'GraphQL', 'REST',
  'Docker', 'Kubernetes', 'AWS', 'Azure', 'GCP', 'Terraform', 'Linux', 'Git',
  'Machine Learning', 'Deep Learning', 'Data Science', 'NLP', 'LLM', 'TensorFlow', 'PyTorch',
  'Pandas', 'NumPy', 'Power BI', 'Tableau', 'Excel', 'Figma', 'UI/UX', 'Product Management',
  'Cybersecurity', 'DevOps', 'CI/CD', 'HTML', 'CSS', 'Tailwind', 'Flutter', 'React Native',
  'Android', 'iOS', 'Swift', 'Kotlin', 'Sales', 'Digital Marketing', 'SEO', 'Accounting', 'Finance',
] as const;

function resolveRawEgressAddress(env: NodeJS.ProcessEnv = process.env): string {
  return (
    env.BALATALENT_EGRESS_PROXY
    || env.EGRESS_PROXY_ADDRESS
    || env.RESEND_EGRESS_ADDRESS
    || env.RESEND_EGRESS_PROXY
    || ''
  ).trim();
}

function parseCsvEnv(raw: string | undefined): string[] {
  if (!raw) return [];
  return Array.from(
    new Set(
      raw
        .split(',')
        .map((s) => s.trim())
        .filter((s) => /^[a-z0-9._-]{2,80}$/i.test(s)),
    ),
  ).slice(0, 15);
}

export function getOpportunityProvidersStatus(
  env: NodeJS.ProcessEnv = process.env,
): OpportunityProviderStatus[] {
  const rawEgress = resolveRawEgressAddress(env);
  const viaEgressProxy = parseEgressAddress(rawEgress) !== null;

  const adzunaOk = Boolean(env.ADZUNA_APP_ID?.trim() && env.ADZUNA_APP_KEY?.trim());
  const joobleOk = Boolean(env.JOOBLE_API_KEY?.trim());
  const ghBoards = parseCsvEnv(env.GREENHOUSE_BOARD_TOKENS);
  const leverCompanies = parseCsvEnv(env.LEVER_COMPANY_SLUGS);
  const remotiveEnabled = env.REMOTIVE_ENABLED?.trim().toLowerCase() !== 'false';

  return [
    {
      provider: 'adzuna',
      configured: adzunaOk,
      viaEgressProxy,
      detail: adzunaOk
        ? `Configured (${(env.ADZUNA_COUNTRY?.trim() || 'in').toUpperCase()} market)`
        : 'Requires ADZUNA_APP_ID and ADZUNA_APP_KEY',
    },
    {
      provider: 'jooble',
      configured: joobleOk,
      viaEgressProxy,
      detail: joobleOk ? 'Configured' : 'Requires JOOBLE_API_KEY',
    },
    {
      provider: 'greenhouse',
      configured: ghBoards.length > 0,
      viaEgressProxy,
      detail: ghBoards.length > 0
        ? `Configured (${ghBoards.length} board token(s))`
        : 'Requires GREENHOUSE_BOARD_TOKENS (comma-separated)',
    },
    {
      provider: 'lever',
      configured: leverCompanies.length > 0,
      viaEgressProxy,
      detail: leverCompanies.length > 0
        ? `Configured (${leverCompanies.length} company slug(s))`
        : 'Requires LEVER_COMPANY_SLUGS (comma-separated)',
    },
    {
      provider: 'remotive',
      configured: remotiveEnabled,
      viaEgressProxy,
      detail: remotiveEnabled ? 'Public remote jobs feed enabled' : 'Disabled via REMOTIVE_ENABLED=false',
    },
  ];
}

export function stripHtmlToExcerpt(raw: unknown, maxLen = 2400): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function isValidCanonicalHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (trimmed.length < 10 || trimmed.length > 1000) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function inferWorkMode(title: string, location: string, description: string): NormalizedWorkMode {
  const combined = `${title} ${location} ${description}`.toLowerCase();
  if (/\bhybrid\b/.test(combined)) return 'hybrid';
  if (/\b(remote|work from home|wfh|worldwide|anywhere)\b/.test(combined)) return 'remote';
  return 'onsite';
}

export function inferOpportunityType(title: string, rawType: string, description: string): NormalizedOpportunityType {
  const combined = `${title} ${rawType} ${description.slice(0, 400)}`.toLowerCase();
  if (/\b(intern|internship)\b/.test(combined)) return 'internship';
  if (/\bapprentice(ship)?\b/.test(combined)) return 'apprenticeship';
  if (/\bfreelance\b/.test(combined)) return 'freelance';
  if (/\b(part[- ]?time)\b/.test(combined)) return 'part_time';
  if (/\b(contract|contractor|temporary)\b/.test(combined)) return 'contract';
  return 'full_time';
}

export function extractSkillsFromText(title: string, description: string): string[] {
  const haystack = `${title} ${description}`;
  const found: string[] = [];
  for (const skill of KNOWN_SKILL_KEYWORDS) {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = /^[a-z0-9]+$/i.test(skill)
      ? new RegExp(`\\b${escaped}\\b`, 'i')
      : new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
    if (regex.test(haystack)) {
      found.push(skill);
    }
    if (found.length >= 15) break;
  }
  return found;
}

export function computeDedupeHash(
  provider: OpportunityProvider,
  title: string,
  companyName: string,
  location: string,
  canonicalUrl: string,
): string {
  const key = [
    provider,
    title.trim().toLowerCase().replace(/\s+/g, ' '),
    companyName.trim().toLowerCase().replace(/\s+/g, ' '),
    location.trim().toLowerCase().replace(/\s+/g, ' '),
    canonicalUrl.trim().toLowerCase().split('?')[0],
  ].join('|');
  return createHash('sha256').update(key).digest('hex');
}

function parseSafeIsoDate(raw: unknown): string | null {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const d = new Date(raw > 1e12 ? raw : raw * 1000);
    return Number.isFinite(d.getTime()) ? d.toISOString() : null;
  }
  if (typeof raw === 'string' && raw.trim()) {
    const d = new Date(raw.trim());
    return Number.isFinite(d.getTime()) ? d.toISOString() : null;
  }
  return null;
}

function safeNonNegInt(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
    return Math.round(value);
  }
  return null;
}

async function httpGetJson(url: URL, env: NodeJS.ProcessEnv): Promise<{ status: number; body: string }> {
  const rawEgress = resolveRawEgressAddress(env);
  const egress = rawEgress ? parseEgressAddress(rawEgress) : null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS);
  const headers = { Accept: 'application/json', 'User-Agent': 'BalaTalent-Eltnoy/1.0' };
  try {
    if (egress) {
      return await getThroughEgressWithResponse(egress, url, headers, controller.signal);
    }
    const res = await fetch(url, { method: 'GET', headers, signal: controller.signal });
    return { status: res.status, body: await res.text() };
  } finally {
    clearTimeout(timer);
  }
}

async function httpPostJson(
  url: URL,
  payload: unknown,
  env: NodeJS.ProcessEnv,
): Promise<{ status: number; body: string }> {
  const rawEgress = resolveRawEgressAddress(env);
  const egress = rawEgress ? parseEgressAddress(rawEgress) : null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROVIDER_TIMEOUT_MS);
  const body = JSON.stringify(payload);
  const headers = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'User-Agent': 'BalaTalent-Eltnoy/1.0',
  };
  try {
    if (egress) {
      return await postThroughEgressWithResponse(egress, url, headers, body, controller.signal);
    }
    const res = await fetch(url, { method: 'POST', headers, body, signal: controller.signal });
    return { status: res.status, body: await res.text() };
  } finally {
    clearTimeout(timer);
  }
}

async function fetchFromAdzuna(
  query: string,
  location: string,
  env: NodeJS.ProcessEnv,
): Promise<NormalizedExternalOpportunity[]> {
  const appId = env.ADZUNA_APP_ID?.trim() ?? '';
  const appKey = env.ADZUNA_APP_KEY?.trim() ?? '';
  if (!appId || !appKey) return [];
  const country = (env.ADZUNA_COUNTRY?.trim() || 'in').toLowerCase();
  const currency = country === 'in' ? 'INR' : country === 'gb' ? 'GBP' : 'USD';
  const url = new URL(`https://api.adzuna.com/v1/api/jobs/${encodeURIComponent(country)}/search/1`);
  url.searchParams.set('app_id', appId);
  url.searchParams.set('app_key', appKey);
  url.searchParams.set('results_per_page', '25');
  url.searchParams.set('content-type', 'application/json');
  if (query) url.searchParams.set('what', query);
  if (location) url.searchParams.set('where', location);

  const res = await httpGetJson(url, env);
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Adzuna returned HTTP ${res.status}`);
  }
  const parsed = JSON.parse(res.body) as {
    results?: Array<{
      id?: string | number;
      title?: string;
      company?: { display_name?: string };
      location?: { display_name?: string };
      description?: string;
      redirect_url?: string;
      salary_min?: number;
      salary_max?: number;
      contract_type?: string;
      contract_time?: string;
      created?: string;
    }>;
  };
  const items: NormalizedExternalOpportunity[] = [];
  for (const row of parsed.results ?? []) {
    const title = stripHtmlToExcerpt(row.title ?? '', 240);
    const canonicalUrl = row.redirect_url?.trim() ?? '';
    if (title.length < 2 || !isValidCanonicalHttpsUrl(canonicalUrl)) continue;
    const externalId = String(row.id ?? '').trim().slice(0, 200) || createHash('sha256').update(canonicalUrl).digest('hex').slice(0, 32);
    const companyName = stripHtmlToExcerpt(row.company?.display_name ?? '', 200);
    const loc = stripHtmlToExcerpt(row.location?.display_name ?? '', 200);
    const desc = stripHtmlToExcerpt(row.description ?? '', 2400);
    const salMin = safeNonNegInt(row.salary_min);
    const salMax = safeNonNegInt(row.salary_max);
    const salaryLabel = salMin || salMax
      ? `${currency} ${salMin ?? salMax}${salMax && salMin && salMax !== salMin ? ` – ${salMax}` : ''}`.slice(0, 120)
      : '';
    items.push({
      provider: 'adzuna',
      externalId,
      canonicalUrl,
      dedupeHash: computeDedupeHash('adzuna', title, companyName, loc, canonicalUrl),
      title,
      companyName,
      location: loc,
      workMode: inferWorkMode(title, loc, desc),
      opportunityType: inferOpportunityType(title, `${row.contract_type ?? ''} ${row.contract_time ?? ''}`, desc),
      salaryMin: salMin,
      salaryMax: salMax,
      salaryCurrency: currency,
      salaryLabel,
      requiredSkills: extractSkillsFromText(title, desc),
      descriptionExcerpt: desc,
      postedAt: parseSafeIsoDate(row.created),
      expiresAt: null,
    });
  }
  return items;
}

async function fetchFromJooble(
  query: string,
  location: string,
  env: NodeJS.ProcessEnv,
): Promise<NormalizedExternalOpportunity[]> {
  const apiKey = env.JOOBLE_API_KEY?.trim() ?? '';
  if (!apiKey) return [];
  const url = new URL(`https://jooble.org/api/${encodeURIComponent(apiKey)}`);
  const res = await httpPostJson(url, {
    keywords: query || 'software developer intern',
    location: location || 'India',
    page: 1,
  }, env);
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Jooble returned HTTP ${res.status}`);
  }
  const parsed = JSON.parse(res.body) as {
    jobs?: Array<{
      id?: string | number;
      title?: string;
      company?: string;
      location?: string;
      snippet?: string;
      salary?: string;
      type?: string;
      link?: string;
      updated?: string;
    }>;
  };
  const items: NormalizedExternalOpportunity[] = [];
  for (const row of parsed.jobs ?? []) {
    const title = stripHtmlToExcerpt(row.title ?? '', 240);
    const canonicalUrl = row.link?.trim() ?? '';
    if (title.length < 2 || !isValidCanonicalHttpsUrl(canonicalUrl)) continue;
    const externalId = String(row.id ?? '').trim().slice(0, 200) || createHash('sha256').update(canonicalUrl).digest('hex').slice(0, 32);
    const companyName = stripHtmlToExcerpt(row.company ?? '', 200);
    const loc = stripHtmlToExcerpt(row.location ?? '', 200);
    const desc = stripHtmlToExcerpt(row.snippet ?? '', 2400);
    const salaryLabel = stripHtmlToExcerpt(row.salary ?? '', 120);
    items.push({
      provider: 'jooble',
      externalId,
      canonicalUrl,
      dedupeHash: computeDedupeHash('jooble', title, companyName, loc, canonicalUrl),
      title,
      companyName,
      location: loc,
      workMode: inferWorkMode(title, loc, desc),
      opportunityType: inferOpportunityType(title, row.type ?? '', desc),
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: 'INR',
      salaryLabel,
      requiredSkills: extractSkillsFromText(title, desc),
      descriptionExcerpt: desc,
      postedAt: parseSafeIsoDate(row.updated),
      expiresAt: null,
    });
  }
  return items;
}

async function fetchFromGreenhouse(
  query: string,
  env: NodeJS.ProcessEnv,
): Promise<NormalizedExternalOpportunity[]> {
  const tokens = parseCsvEnv(env.GREENHOUSE_BOARD_TOKENS);
  if (tokens.length === 0) return [];
  const qLower = query.trim().toLowerCase();
  const items: NormalizedExternalOpportunity[] = [];

  for (const token of tokens) {
    const url = new URL(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(token)}/jobs`);
    url.searchParams.set('content', 'true');
    const res = await httpGetJson(url, env);
    if (res.status < 200 || res.status >= 300) continue;
    const parsed = JSON.parse(res.body) as {
      jobs?: Array<{
        id?: string | number;
        title?: string;
        absolute_url?: string;
        location?: { name?: string };
        content?: string;
        updated_at?: string;
      }>;
    };
    for (const row of (parsed.jobs ?? []).slice(0, 40)) {
      const title = stripHtmlToExcerpt(row.title ?? '', 240);
      const canonicalUrl = row.absolute_url?.trim() ?? '';
      if (title.length < 2 || !isValidCanonicalHttpsUrl(canonicalUrl)) continue;
      const desc = stripHtmlToExcerpt(row.content ?? '', 2400);
      if (qLower && !`${title} ${desc}`.toLowerCase().includes(qLower)) continue;
      const loc = stripHtmlToExcerpt(row.location?.name ?? '', 200);
      const companyName = token.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 200);
      const externalId = `${token}:${String(row.id ?? '')}`.slice(0, 200);
      items.push({
        provider: 'greenhouse',
        externalId,
        canonicalUrl,
        dedupeHash: computeDedupeHash('greenhouse', title, companyName, loc, canonicalUrl),
        title,
        companyName,
        location: loc,
        workMode: inferWorkMode(title, loc, desc),
        opportunityType: inferOpportunityType(title, '', desc),
        salaryMin: null,
        salaryMax: null,
        salaryCurrency: 'USD',
        salaryLabel: '',
        requiredSkills: extractSkillsFromText(title, desc),
        descriptionExcerpt: desc,
        postedAt: parseSafeIsoDate(row.updated_at),
        expiresAt: null,
      });
    }
  }
  return items;
}

async function fetchFromLever(
  query: string,
  env: NodeJS.ProcessEnv,
): Promise<NormalizedExternalOpportunity[]> {
  const slugs = parseCsvEnv(env.LEVER_COMPANY_SLUGS);
  if (slugs.length === 0) return [];
  const qLower = query.trim().toLowerCase();
  const items: NormalizedExternalOpportunity[] = [];

  for (const slug of slugs) {
    const url = new URL(`https://api.lever.co/v0/postings/${encodeURIComponent(slug)}`);
    url.searchParams.set('mode', 'json');
    const res = await httpGetJson(url, env);
    if (res.status < 200 || res.status >= 300) continue;
    const parsed = JSON.parse(res.body) as Array<{
      id?: string;
      text?: string;
      hostedUrl?: string;
      descriptionPlain?: string;
      workplaceType?: string;
      createdAt?: number;
      categories?: { location?: string; commitment?: string };
    }>;
    if (!Array.isArray(parsed)) continue;
    for (const row of parsed.slice(0, 40)) {
      const title = stripHtmlToExcerpt(row.text ?? '', 240);
      const canonicalUrl = row.hostedUrl?.trim() ?? '';
      if (title.length < 2 || !isValidCanonicalHttpsUrl(canonicalUrl)) continue;
      const desc = stripHtmlToExcerpt(row.descriptionPlain ?? '', 2400);
      if (qLower && !`${title} ${desc}`.toLowerCase().includes(qLower)) continue;
      const loc = stripHtmlToExcerpt(row.categories?.location ?? '', 200);
      const companyName = slug.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 200);
      const externalId = `${slug}:${String(row.id ?? '')}`.slice(0, 200);
      items.push({
        provider: 'lever',
        externalId,
        canonicalUrl,
        dedupeHash: computeDedupeHash('lever', title, companyName, loc, canonicalUrl),
        title,
        companyName,
        location: loc,
        workMode: inferWorkMode(title, `${row.workplaceType ?? ''} ${loc}`, desc),
        opportunityType: inferOpportunityType(title, row.categories?.commitment ?? '', desc),
        salaryMin: null,
        salaryMax: null,
        salaryCurrency: 'USD',
        salaryLabel: '',
        requiredSkills: extractSkillsFromText(title, desc),
        descriptionExcerpt: desc,
        postedAt: parseSafeIsoDate(row.createdAt),
        expiresAt: null,
      });
    }
  }
  return items;
}

async function fetchFromRemotive(
  query: string,
  env: NodeJS.ProcessEnv,
): Promise<NormalizedExternalOpportunity[]> {
  if (env.REMOTIVE_ENABLED?.trim().toLowerCase() === 'false') return [];
  const url = new URL('https://remotive.com/api/remote-jobs');
  url.searchParams.set('limit', '30');
  if (query) url.searchParams.set('search', query);

  const res = await httpGetJson(url, env);
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Remotive returned HTTP ${res.status}`);
  }
  const parsed = JSON.parse(res.body) as {
    jobs?: Array<{
      id?: string | number;
      url?: string;
      title?: string;
      company_name?: string;
      job_type?: string;
      publication_date?: string;
      candidate_required_location?: string;
      salary?: string;
      description?: string;
      tags?: string[];
    }>;
  };
  const items: NormalizedExternalOpportunity[] = [];
  for (const row of (parsed.jobs ?? []).slice(0, 30)) {
    const title = stripHtmlToExcerpt(row.title ?? '', 240);
    const canonicalUrl = row.url?.trim() ?? '';
    if (title.length < 2 || !isValidCanonicalHttpsUrl(canonicalUrl)) continue;
    const externalId = String(row.id ?? '').trim().slice(0, 200) || createHash('sha256').update(canonicalUrl).digest('hex').slice(0, 32);
    const companyName = stripHtmlToExcerpt(row.company_name ?? '', 200);
    const loc = stripHtmlToExcerpt(row.candidate_required_location ?? 'Remote', 200);
    const desc = stripHtmlToExcerpt(row.description ?? '', 2400);
    const tagSkills = Array.isArray(row.tags)
      ? row.tags.filter((t): t is string => typeof t === 'string' && t.trim().length > 0).map((t) => t.trim().slice(0, 60))
      : [];
    const mergedSkills = Array.from(new Set([...tagSkills, ...extractSkillsFromText(title, desc)])).slice(0, 15);
    items.push({
      provider: 'remotive',
      externalId,
      canonicalUrl,
      dedupeHash: computeDedupeHash('remotive', title, companyName, loc, canonicalUrl),
      title,
      companyName,
      location: loc,
      workMode: 'remote',
      opportunityType: inferOpportunityType(title, row.job_type ?? '', desc),
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: 'USD',
      salaryLabel: stripHtmlToExcerpt(row.salary ?? '', 120),
      requiredSkills: mergedSkills,
      descriptionExcerpt: desc,
      postedAt: parseSafeIsoDate(row.publication_date),
      expiresAt: null,
    });
  }
  return items;
}

interface SyncRunRow {
  id: string;
  provider: OpportunityProvider;
  status: 'running' | 'succeeded' | 'failed' | 'skipped';
  query_summary: string;
  fetched_count: number;
  upserted_count: number;
  expired_count: number;
  duration_ms: number | null;
  error_message: string | null;
  started_at: Date | string;
  completed_at: Date | string | null;
}

function mapSyncRunRow(row: SyncRunRow): ProviderSyncRunRecord {
  return {
    id: row.id,
    provider: row.provider,
    status: row.status,
    querySummary: row.query_summary,
    fetchedCount: Number(row.fetched_count ?? 0),
    upsertedCount: Number(row.upserted_count ?? 0),
    expiredCount: Number(row.expired_count ?? 0),
    durationMs: row.duration_ms === null ? null : Number(row.duration_ms),
    errorMessage: row.error_message,
    startedAt: row.started_at instanceof Date ? row.started_at.toISOString() : String(row.started_at),
    completedAt: row.completed_at
      ? (row.completed_at instanceof Date ? row.completed_at.toISOString() : String(row.completed_at))
      : null,
  };
}

export async function listRecentSyncRuns(limit = 25): Promise<ProviderSyncRunRecord[]> {
  const safeLimit = Math.min(100, Math.max(1, Math.floor(limit)));
  const { rows } = await pool.query<SyncRunRow>(
    `SELECT id, provider, status, query_summary, fetched_count, upserted_count, expired_count,
            duration_ms, error_message, started_at, completed_at
       FROM balatalent_provider_sync_runs
      ORDER BY started_at DESC
      LIMIT $1`,
    [safeLimit],
  );
  return rows.map(mapSyncRunRow);
}

async function runSingleProviderSync(
  provider: OpportunityProvider,
  query: string,
  location: string,
  actor: AuditActor,
  env: NodeJS.ProcessEnv,
): Promise<ProviderSyncRunRecord> {
  const runId = `btsync_${randomUUID()}`;
  const querySummary = [query, location].filter(Boolean).join(' @ ').slice(0, 240);
  const startedMs = Date.now();

  const statusEntry = getOpportunityProvidersStatus(env).find((s) => s.provider === provider);
  if (!statusEntry?.configured) {
    return runAuditedTransaction(pool, async (client) => {
      const { rows } = await client.query<SyncRunRow>(
        `INSERT INTO balatalent_provider_sync_runs
           (id, provider, status, query_summary, fetched_count, upserted_count, expired_count, duration_ms, error_message, completed_at)
         VALUES ($1, $2, 'skipped', $3, 0, 0, 0, 0, $4, now())
         RETURNING id, provider, status, query_summary, fetched_count, upserted_count, expired_count,
                   duration_ms, error_message, started_at, completed_at`,
        [runId, provider, querySummary, statusEntry?.detail ?? 'Provider not configured.'],
      );
      await recordAuditEvent(client, {
        action: 'balatalent.opportunity_sync_run',
        actor,
        organizationId: null,
        resourceId: runId,
        metadata: { provider, status: 'skipped', fetched_count: 0, upserted_count: 0 },
      });
      return mapSyncRunRow(rows[0]);
    });
  }

  await pool.query(
    `INSERT INTO balatalent_provider_sync_runs (id, provider, status, query_summary)
     VALUES ($1, $2, 'running', $3)`,
    [runId, provider, querySummary],
  );

  let fetched: NormalizedExternalOpportunity[] = [];
  try {
    if (provider === 'adzuna') fetched = await fetchFromAdzuna(query, location, env);
    else if (provider === 'jooble') fetched = await fetchFromJooble(query, location, env);
    else if (provider === 'greenhouse') fetched = await fetchFromGreenhouse(query, env);
    else if (provider === 'lever') fetched = await fetchFromLever(query, env);
    else if (provider === 'remotive') fetched = await fetchFromRemotive(query, env);
  } catch (error) {
    const durationMs = Math.max(0, Date.now() - startedMs);
    const errMsg = (error instanceof Error ? error.message : 'Upstream provider fetch failed.').slice(0, 900);
    return runAuditedTransaction(pool, async (client) => {
      const { rows } = await client.query<SyncRunRow>(
        `UPDATE balatalent_provider_sync_runs
            SET status = 'failed',
                duration_ms = $2,
                error_message = $3,
                completed_at = now()
          WHERE id = $1
        RETURNING id, provider, status, query_summary, fetched_count, upserted_count, expired_count,
                  duration_ms, error_message, started_at, completed_at`,
        [runId, durationMs, errMsg],
      );
      await recordAuditEvent(client, {
        action: 'balatalent.opportunity_sync_run',
        actor,
        organizationId: null,
        resourceId: runId,
        metadata: { provider, status: 'failed', fetched_count: 0, upserted_count: 0 },
      });
      return mapSyncRunRow(rows[0]);
    });
  }

  const dedupedByHash = new Map<string, NormalizedExternalOpportunity>();
  for (const item of fetched) {
    dedupedByHash.set(item.dedupeHash, item);
  }

  return runAuditedTransaction(pool, async (client) => {
    let upsertedCount = 0;
    for (const item of dedupedByHash.values()) {
      const oppId = `btext_${randomUUID()}`;
      const res = await client.query(
        `INSERT INTO balatalent_external_opportunities
           (id, provider, external_id, canonical_url, dedupe_hash, title, company_name, location,
            work_mode, opportunity_type, salary_min, salary_max, salary_currency, salary_label,
            required_skills, description_excerpt, posted_at, expires_at, last_synced_at, is_active, adult_only)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::text[], $16, $17, $18, now(), true, true)
         ON CONFLICT (provider, external_id) DO UPDATE
           SET canonical_url = EXCLUDED.canonical_url,
               title = EXCLUDED.title,
               company_name = EXCLUDED.company_name,
               location = EXCLUDED.location,
               work_mode = EXCLUDED.work_mode,
               opportunity_type = EXCLUDED.opportunity_type,
               salary_min = EXCLUDED.salary_min,
               salary_max = EXCLUDED.salary_max,
               salary_currency = EXCLUDED.salary_currency,
               salary_label = EXCLUDED.salary_label,
               required_skills = EXCLUDED.required_skills,
               description_excerpt = EXCLUDED.description_excerpt,
               posted_at = COALESCE(EXCLUDED.posted_at, balatalent_external_opportunities.posted_at),
               expires_at = EXCLUDED.expires_at,
               last_synced_at = now(),
               is_active = true,
               updated_at = now()
         WHERE balatalent_external_opportunities.removed_at IS NULL`,
        [
          oppId,
          item.provider,
          item.externalId,
          item.canonicalUrl,
          item.dedupeHash,
          item.title,
          item.companyName,
          item.location,
          item.workMode,
          item.opportunityType,
          item.salaryMin,
          item.salaryMax,
          item.salaryCurrency,
          item.salaryLabel,
          item.requiredSkills,
          item.descriptionExcerpt,
          item.postedAt,
          item.expiresAt,
        ],
      ).catch((err: { code?: string }) => {
        // Skip secondary dedupe_hash collisions cleanly without aborting the batch.
        if (err?.code === '23505') return { rowCount: 0 };
        throw err;
      });
      if ((res.rowCount ?? 0) > 0) upsertedCount += 1;
    }

    const expireRes = await client.query(
      `UPDATE balatalent_external_opportunities
          SET is_active = false,
              updated_at = now()
        WHERE provider = $1
          AND is_active = true
          AND removed_at IS NULL
          AND (
            (expires_at IS NOT NULL AND expires_at < now())
            OR last_synced_at < now() - ($2::text || ' days')::interval
          )`,
      [provider, String(STALE_LISTING_DAYS)],
    );
    const expiredCount = expireRes.rowCount ?? 0;
    const durationMs = Math.max(0, Date.now() - startedMs);

    const { rows } = await client.query<SyncRunRow>(
      `UPDATE balatalent_provider_sync_runs
          SET status = 'succeeded',
              fetched_count = $2,
              upserted_count = $3,
              expired_count = $4,
              duration_ms = $5,
              completed_at = now()
        WHERE id = $1
      RETURNING id, provider, status, query_summary, fetched_count, upserted_count, expired_count,
                duration_ms, error_message, started_at, completed_at`,
      [runId, fetched.length, upsertedCount, expiredCount, durationMs],
    );

    await recordAuditEvent(client, {
      action: 'balatalent.opportunity_sync_run',
      actor,
      organizationId: null,
      resourceId: runId,
      metadata: {
        provider,
        status: 'succeeded',
        fetched_count: fetched.length,
        upserted_count: upsertedCount,
      },
    });
    return mapSyncRunRow(rows[0]);
  });
}

export async function syncExternalOpportunities(
  input: SyncOpportunitiesInput,
  actor: AuditActor,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ runs: ProviderSyncRunRecord[] }> {
  const providers = input.providers && input.providers.length > 0
    ? input.providers
    : [...OPPORTUNITY_PROVIDERS];
  const query = input.query?.trim() ?? '';
  const location = input.location?.trim() ?? '';

  const runs: ProviderSyncRunRecord[] = [];
  for (const provider of providers) {
    const run = await runSingleProviderSync(provider, query, location, actor, env);
    runs.push(run);
  }
  return { runs };
}
