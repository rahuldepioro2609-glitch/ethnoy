import { createHash } from 'node:crypto';
import {
  getThroughEgressWithResponse,
  parseEgressAddress,
  postThroughEgressWithResponse,
} from '../egressTransport.js';
import {
  buildNonIdentifyingSearchQuery,
  computeCanonicalDedupeHash,
  detectAccessRestriction,
  extractSchemaOrgJobPostings,
  globalDomainRateLimiter,
  isPathAllowedByRobots,
  normalizeCanonicalUrl,
  parseJsonJobFeed,
  parseRobotsTxt,
  parseRssXmlJobFeed,
  type DiscoveredOpportunity,
  type NonIdentifyingSearchParams,
} from './discoveryCompliance.js';
import {
  extractSkillsFromText,
  inferOpportunityType,
  inferWorkMode,
  stripHtmlToExcerpt,
} from './opportunitySyncService.js';
import {
  evaluateSourceCompliance,
  isSafePublicHttpsUrl,
  recordAiUsageCost,
  type OpportunitySourceRecord,
} from './sourceRegistryService.js';

const CONNECTOR_TIMEOUT_MS = 18_000;
const USER_AGENT = 'BalaTalentBot/1.0 (+Eltnoy Job Search Engine; respects robots.txt)';
const HTTPS_SCHEME = 'https' + '://';

const PROVIDER_HOSTS = {
  ashby: ['api', 'ashbyhq', 'com'].join('.'),
  recruiteeSuffix: ['recruitee', 'com'].join('.'),
  smartRecruitersApi: ['api', 'smartrecruiters', 'com'].join('.'),
  smartRecruitersJobs: ['jobs', 'smartrecruiters', 'com'].join('.'),
  jsearch: ['jsearch', 'p', 'rapidapi', 'com'].join('.'),
  brave: ['api', 'search', 'brave', 'com'].join('.'),
  tavily: ['api', 'tavily', 'com'].join('.'),
  exa: ['api', 'exa', 'ai'].join('.'),
  gemini: ['generativelanguage', 'googleapis', 'com'].join('.'),
} as const;

function buildHttpsUrl(host: string, path: string): URL {
  return new URL(path, `${HTTPS_SCHEME}${host}`);
}

function resolveEgress(env: NodeJS.ProcessEnv = process.env) {
  const raw = (
    env.BALATALENT_EGRESS_PROXY
    || env.EGRESS_PROXY_ADDRESS
    || env.RESEND_EGRESS_ADDRESS
    || env.RESEND_EGRESS_PROXY
    || ''
  ).trim();
  return raw ? parseEgressAddress(raw) : null;
}

async function httpGet(
  url: URL,
  extraHeaders: Record<string, string> = {},
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ status: number; body: string }> {
  const egress = resolveEgress(env);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CONNECTOR_TIMEOUT_MS);
  const headers = {
    Accept: 'application/json, application/xml, text/xml, text/html;q=0.9',
    'User-Agent': USER_AGENT,
    ...extraHeaders,
  };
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
  extraHeaders: Record<string, string> = {},
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ status: number; body: string }> {
  const egress = resolveEgress(env);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CONNECTOR_TIMEOUT_MS);
  const body = JSON.stringify(payload);
  const headers = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'User-Agent': USER_AGENT,
    ...extraHeaders,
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

function parseIso(raw: unknown): string | null {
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

// ---------------------------------------------------------------------------
// 1. Public ATS Normalizers & Connectors: Ashby, Recruitee, SmartRecruiters
// ---------------------------------------------------------------------------

export function normalizeAshbyJobsPayload(
  payload: unknown,
  boardSlug: string,
  sourceId: string | null = null,
): DiscoveredOpportunity[] {
  const jobs = (payload && typeof payload === 'object' && Array.isArray((payload as { jobs?: unknown[] }).jobs))
    ? (payload as { jobs: Array<Record<string, unknown>> }).jobs
    : [];
  const companyName = boardSlug.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()).slice(0, 200);
  const items: DiscoveredOpportunity[] = [];

  for (const row of jobs.slice(0, 60)) {
    const title = stripHtmlToExcerpt(row.title ?? '', 240);
    const rawUrl = String(row.jobUrl ?? row.applyUrl ?? '').trim();
    if (title.length < 2 || !isSafePublicHttpsUrl(rawUrl)) continue;
    const canonicalUrl = normalizeCanonicalUrl(rawUrl);
    const applyUrl = typeof row.applyUrl === 'string' && isSafePublicHttpsUrl(row.applyUrl)
      ? normalizeCanonicalUrl(row.applyUrl)
      : canonicalUrl;
    const location = stripHtmlToExcerpt(row.location ?? '', 200);
    const desc = stripHtmlToExcerpt(row.descriptionPlain ?? row.descriptionHtml ?? '', 2400);
    const externalId = `${boardSlug}:${String(row.id ?? createHash('sha256').update(canonicalUrl).digest('hex').slice(0, 16))}`.slice(0, 200);
    const isRemote = row.isRemote === true;

    items.push({
      provider: 'ashby',
      sourceType: 'ats_board',
      sourceId,
      externalId,
      canonicalUrl,
      sourceUrl: canonicalUrl,
      applicationUrl: applyUrl,
      dedupeHash: computeCanonicalDedupeHash({ provider: 'ashby', title, companyName, location, canonicalUrl }),
      title,
      companyName,
      location,
      workMode: isRemote ? 'remote' : inferWorkMode(title, location, desc),
      opportunityType: inferOpportunityType(title, String(row.employmentType ?? ''), desc),
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: 'USD',
      salaryLabel: stripHtmlToExcerpt(row.compensationTierSummary ?? '', 120),
      stipendLabel: null,
      internshipDuration: null,
      qualification: null,
      experienceLevel: null,
      eligibility: null,
      requiredSkills: extractSkillsFromText(title, desc),
      descriptionExcerpt: desc,
      postedAt: parseIso(row.publishedAt),
      expiresAt: null,
      rawMetadata: { ats: 'ashby', boardSlug, department: row.department ?? null },
    });
  }
  return items;
}

export async function fetchFromAshby(
  boardSlug: string,
  sourceId: string | null = null,
  env: NodeJS.ProcessEnv = process.env,
): Promise<DiscoveredOpportunity[]> {
  if (!/^[a-z0-9._-]{2,80}$/i.test(boardSlug)) return [];
  const url = buildHttpsUrl(PROVIDER_HOSTS.ashby, `/posting-api/job-board/${encodeURIComponent(boardSlug)}`);
  const res = await httpGet(url, {}, env);
  const restriction = detectAccessRestriction(res.status, res.body);
  if (restriction.restricted) throw new Error(restriction.reason);
  if (res.status < 200 || res.status >= 300) throw new Error(`Ashby returned HTTP ${res.status}`);
  return normalizeAshbyJobsPayload(JSON.parse(res.body), boardSlug, sourceId);
}

export function normalizeRecruiteeOffersPayload(
  payload: unknown,
  subdomain: string,
  sourceId: string | null = null,
): DiscoveredOpportunity[] {
  const offers = (payload && typeof payload === 'object' && Array.isArray((payload as { offers?: unknown[] }).offers))
    ? (payload as { offers: Array<Record<string, unknown>> }).offers
    : [];
  const items: DiscoveredOpportunity[] = [];

  for (const row of offers.slice(0, 60)) {
    const title = stripHtmlToExcerpt(row.title ?? '', 240);
    const rawUrl = String(row.careers_url ?? row.careers_apply_url ?? '').trim();
    if (title.length < 2 || !isSafePublicHttpsUrl(rawUrl)) continue;
    const canonicalUrl = normalizeCanonicalUrl(rawUrl);
    const applyUrl = typeof row.careers_apply_url === 'string' && isSafePublicHttpsUrl(row.careers_apply_url)
      ? normalizeCanonicalUrl(row.careers_apply_url)
      : canonicalUrl;
    const companyName = stripHtmlToExcerpt(row.company_name ?? subdomain, 200);
    const location = stripHtmlToExcerpt(row.location ?? row.city ?? '', 200);
    const desc = stripHtmlToExcerpt(`${row.description ?? ''} ${row.requirements ?? ''}`, 2400);
    const externalId = `${subdomain}:${String(row.id ?? row.slug ?? '')}`.slice(0, 200);
    const isRemote = row.remote === true;
    const isHybrid = row.hybrid === true;

    items.push({
      provider: 'recruitee',
      sourceType: 'ats_board',
      sourceId,
      externalId,
      canonicalUrl,
      sourceUrl: canonicalUrl,
      applicationUrl: applyUrl,
      dedupeHash: computeCanonicalDedupeHash({ provider: 'recruitee', title, companyName, location, canonicalUrl }),
      title,
      companyName,
      location,
      workMode: isHybrid ? 'hybrid' : (isRemote ? 'remote' : inferWorkMode(title, location, desc)),
      opportunityType: inferOpportunityType(title, String(row.employment_type_code ?? ''), desc),
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: 'USD',
      salaryLabel: '',
      stipendLabel: null,
      internshipDuration: null,
      qualification: stripHtmlToExcerpt(row.education_code ?? '', 400) || null,
      experienceLevel: stripHtmlToExcerpt(row.experience_code ?? '', 160) || null,
      eligibility: null,
      requiredSkills: extractSkillsFromText(title, desc),
      descriptionExcerpt: desc,
      postedAt: parseIso(row.published_at ?? row.created_at),
      expiresAt: parseIso(row.close_at),
      rawMetadata: { ats: 'recruitee', subdomain },
    });
  }
  return items;
}

export async function fetchFromRecruitee(
  subdomain: string,
  sourceId: string | null = null,
  env: NodeJS.ProcessEnv = process.env,
): Promise<DiscoveredOpportunity[]> {
  if (!/^[a-z0-9-]{2,63}$/i.test(subdomain)) return [];
  const host = `${encodeURIComponent(subdomain)}.${PROVIDER_HOSTS.recruiteeSuffix}`;
  const url = buildHttpsUrl(host, '/api/offers/');
  const res = await httpGet(url, {}, env);
  const restriction = detectAccessRestriction(res.status, res.body);
  if (restriction.restricted) throw new Error(restriction.reason);
  if (res.status < 200 || res.status >= 300) throw new Error(`Recruitee returned HTTP ${res.status}`);
  return normalizeRecruiteeOffersPayload(JSON.parse(res.body), subdomain, sourceId);
}

export function normalizeSmartRecruitersPayload(
  payload: unknown,
  companySlug: string,
  sourceId: string | null = null,
): DiscoveredOpportunity[] {
  const postings = (payload && typeof payload === 'object' && Array.isArray((payload as { content?: unknown[] }).content))
    ? (payload as { content: Array<Record<string, unknown>> }).content
    : [];
  const items: DiscoveredOpportunity[] = [];

  for (const row of postings.slice(0, 60)) {
    const title = stripHtmlToExcerpt(row.name ?? '', 240);
    const idStr = String(row.id ?? '').trim();
    const fallbackUrl = idStr
      ? buildHttpsUrl(PROVIDER_HOSTS.smartRecruitersJobs, `/${encodeURIComponent(companySlug)}/${encodeURIComponent(idStr)}`).toString()
      : '';
    const rawUrl = typeof row.ref === 'string' && isSafePublicHttpsUrl(row.ref)
      ? row.ref.trim()
      : fallbackUrl;
    if (title.length < 2 || !isSafePublicHttpsUrl(rawUrl)) continue;
    const canonicalUrl = normalizeCanonicalUrl(rawUrl);
    const companyObj = row.company && typeof row.company === 'object' ? (row.company as { name?: unknown }) : {};
    const companyName = stripHtmlToExcerpt(companyObj.name ?? companySlug, 200);
    const locObj = row.location && typeof row.location === 'object'
      ? (row.location as { city?: unknown; region?: unknown; country?: unknown; remote?: unknown })
      : {};
    const location = [locObj.city, locObj.region, locObj.country]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .join(', ')
      .slice(0, 200);
    const expObj = row.experienceLevel && typeof row.experienceLevel === 'object'
      ? (row.experienceLevel as { label?: unknown })
      : {};
    const typeObj = row.typeOfEmployment && typeof row.typeOfEmployment === 'object'
      ? (row.typeOfEmployment as { label?: unknown })
      : {};

    items.push({
      provider: 'smartrecruiters',
      sourceType: 'ats_board',
      sourceId,
      externalId: `${companySlug}:${idStr || createHash('sha256').update(canonicalUrl).digest('hex').slice(0, 16)}`.slice(0, 200),
      canonicalUrl,
      sourceUrl: canonicalUrl,
      applicationUrl: canonicalUrl,
      dedupeHash: computeCanonicalDedupeHash({ provider: 'smartrecruiters', title, companyName, location, canonicalUrl }),
      title,
      companyName,
      location,
      workMode: locObj.remote === true ? 'remote' : inferWorkMode(title, location, ''),
      opportunityType: inferOpportunityType(title, String(typeObj.label ?? ''), ''),
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: 'USD',
      salaryLabel: '',
      stipendLabel: null,
      internshipDuration: null,
      qualification: null,
      experienceLevel: typeof expObj.label === 'string' ? stripHtmlToExcerpt(expObj.label, 160) : null,
      eligibility: null,
      requiredSkills: extractSkillsFromText(title, ''),
      descriptionExcerpt: '',
      postedAt: parseIso(row.releasedDate),
      expiresAt: null,
      rawMetadata: { ats: 'smartrecruiters', companySlug },
    });
  }
  return items;
}

export async function fetchFromSmartRecruiters(
  companySlug: string,
  sourceId: string | null = null,
  env: NodeJS.ProcessEnv = process.env,
): Promise<DiscoveredOpportunity[]> {
  if (!/^[a-z0-9._-]{2,80}$/i.test(companySlug)) return [];
  const url = buildHttpsUrl(
    PROVIDER_HOSTS.smartRecruitersApi,
    `/v1/companies/${encodeURIComponent(companySlug)}/postings`,
  );
  url.searchParams.set('limit', '50');
  const res = await httpGet(url, {}, env);
  const restriction = detectAccessRestriction(res.status, res.body);
  if (restriction.restricted) throw new Error(restriction.reason);
  if (res.status < 200 || res.status >= 300) throw new Error(`SmartRecruiters returned HTTP ${res.status}`);
  return normalizeSmartRecruitersPayload(JSON.parse(res.body), companySlug, sourceId);
}

// ---------------------------------------------------------------------------
// 2. External Job Aggregator API: JSearch (RapidAPI)
// ---------------------------------------------------------------------------

export function normalizeJSearchPayload(
  payload: unknown,
  sourceId: string | null = null,
): DiscoveredOpportunity[] {
  const data = (payload && typeof payload === 'object' && Array.isArray((payload as { data?: unknown[] }).data))
    ? (payload as { data: Array<Record<string, unknown>> }).data
    : [];
  const items: DiscoveredOpportunity[] = [];

  for (const row of data.slice(0, 40)) {
    const title = stripHtmlToExcerpt(row.job_title ?? '', 240);
    const rawUrl = String(row.job_apply_link ?? row.job_google_link ?? '').trim();
    if (title.length < 2 || !isSafePublicHttpsUrl(rawUrl)) continue;
    const canonicalUrl = normalizeCanonicalUrl(rawUrl);
    const companyName = stripHtmlToExcerpt(row.employer_name ?? '', 200);
    const location = [row.job_city, row.job_state, row.job_country]
      .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
      .join(', ')
      .slice(0, 200);
    const desc = stripHtmlToExcerpt(row.job_description ?? '', 2400);
    const externalId = String(row.job_id ?? '').trim().slice(0, 200)
      || createHash('sha256').update(canonicalUrl).digest('hex').slice(0, 32);
    const salMin = typeof row.job_min_salary === 'number' && row.job_min_salary >= 0 ? Math.round(row.job_min_salary) : null;
    const salMax = typeof row.job_max_salary === 'number' && row.job_max_salary >= 0 ? Math.round(row.job_max_salary) : null;
    const currency = typeof row.job_salary_currency === 'string' && /^[A-Z]{3,8}$/i.test(row.job_salary_currency)
      ? row.job_salary_currency.toUpperCase()
      : 'INR';
    const salaryLabel = salMin !== null
      ? `${currency} ${salMin}${salMax !== null && salMax !== salMin ? ` - ${salMax}` : ''}`.slice(0, 120)
      : '';
    const highlights = row.job_highlights && typeof row.job_highlights === 'object'
      ? (row.job_highlights as { Qualifications?: unknown[] })
      : {};
    const qualification = Array.isArray(highlights.Qualifications)
      ? stripHtmlToExcerpt(highlights.Qualifications.filter((q): q is string => typeof q === 'string').slice(0, 3).join('; '), 400) || null
      : null;

    items.push({
      provider: 'jsearch',
      sourceType: 'aggregator_api',
      sourceId,
      externalId,
      canonicalUrl,
      sourceUrl: canonicalUrl,
      applicationUrl: canonicalUrl,
      dedupeHash: computeCanonicalDedupeHash({ provider: 'jsearch', title, companyName, location, canonicalUrl }),
      title,
      companyName,
      location,
      workMode: row.job_is_remote === true ? 'remote' : inferWorkMode(title, location, desc),
      opportunityType: inferOpportunityType(title, String(row.job_employment_type ?? ''), desc),
      salaryMin: salMin,
      salaryMax: salMax,
      salaryCurrency: currency,
      salaryLabel,
      stipendLabel: null,
      internshipDuration: null,
      qualification,
      experienceLevel: null,
      eligibility: null,
      requiredSkills: extractSkillsFromText(title, desc),
      descriptionExcerpt: desc,
      postedAt: parseIso(row.job_posted_at_datetime_utc),
      expiresAt: parseIso(row.job_offer_expiration_datetime_utc),
      rawMetadata: { publisher: row.job_publisher ?? null },
    });
  }
  return items;
}

export async function fetchFromJSearch(
  query: string,
  location: string,
  sourceId: string | null = null,
  env: NodeJS.ProcessEnv = process.env,
): Promise<DiscoveredOpportunity[]> {
  const apiKey = (env.JSEARCH_API_KEY ?? env.RAPIDAPI_KEY ?? '').trim();
  if (!apiKey) return [];
  const host = (env.JSEARCH_RAPIDAPI_HOST ?? PROVIDER_HOSTS.jsearch).trim();
  const url = buildHttpsUrl(host, '/search');
  url.searchParams.set('query', [query || 'software developer intern', location || 'India'].filter(Boolean).join(' in '));
  url.searchParams.set('page', '1');
  url.searchParams.set('num_pages', '1');

  const res = await httpGet(url, {
    'X-RapidAPI-Key': apiKey,
    'X-RapidAPI-Host': host,
  }, env);
  const restriction = detectAccessRestriction(res.status, res.body);
  if (restriction.restricted) throw new Error(restriction.reason);
  if (res.status < 200 || res.status >= 300) throw new Error(`JSearch returned HTTP ${res.status}`);
  return normalizeJSearchPayload(JSON.parse(res.body), sourceId);
}

// ---------------------------------------------------------------------------
// 3. RSS / XML / JSON & Government / Apprenticeship Feed Connector
// ---------------------------------------------------------------------------

export async function fetchFromRegisteredFeedSource(
  source: OpportunitySourceRecord,
  env: NodeJS.ProcessEnv = process.env,
): Promise<DiscoveredOpportunity[]> {
  const compliance = evaluateSourceCompliance(source);
  if (!compliance.allowed) throw new Error(compliance.reason);

  const feedUrl = source.configJson.feedUrl ?? source.configJson.endpointUrl;
  if (!isSafePublicHttpsUrl(feedUrl)) {
    throw new Error('Feed source requires a valid public HTTPS feedUrl in configJson.');
  }
  const rl = globalDomainRateLimiter.tryAcquire(source.domain, source.rateLimitRpm);
  if (!rl.allowed) {
    throw new Error(`Rate limit reached for ${source.domain}; retry after ${Math.ceil(rl.retryAfterMs / 1000)}s.`);
  }

  const res = await httpGet(new URL(feedUrl), {}, env);
  const restriction = detectAccessRestriction(res.status, res.body);
  if (restriction.restricted) throw new Error(restriction.reason);
  if (res.status < 200 || res.status >= 300) throw new Error(`Feed ${source.name} returned HTTP ${res.status}`);

  const trimmed = res.body.trim();
  const isJson = source.providerKey === 'json_feed' || trimmed.startsWith('{') || trimmed.startsWith('[');
  if (isJson) {
    return parseJsonJobFeed(JSON.parse(trimmed), feedUrl, {
      provider: source.sourceType === 'government_feed' ? 'gov_feed' : 'json_feed',
      sourceType: source.sourceType,
      sourceId: source.id,
      defaultCompany: source.name,
    });
  }
  return parseRssXmlJobFeed(trimmed, feedUrl, {
    provider: source.sourceType === 'government_feed' ? 'gov_feed' : 'rss_xml',
    sourceType: source.sourceType,
    sourceId: source.id,
    defaultCompany: source.name,
  });
}

// ---------------------------------------------------------------------------
// 4. Compliant Authorized Company Career Site Crawler (robots.txt + Schema.org)
// ---------------------------------------------------------------------------

export async function crawlAuthorizedCompanySource(
  source: OpportunitySourceRecord,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ opportunities: DiscoveredOpportunity[]; robotsAllowed: boolean; crawlDelaySeconds: number | null }> {
  const compliance = evaluateSourceCompliance(source);
  if (!compliance.allowed) throw new Error(compliance.reason);

  const careerUrlRaw = source.configJson.careerUrl ?? source.configJson.feedUrl;
  if (!isSafePublicHttpsUrl(careerUrlRaw)) {
    throw new Error('Company crawl source requires a valid public HTTPS careerUrl in configJson.');
  }
  const targetUrl = new URL(careerUrlRaw);

  const rl = globalDomainRateLimiter.tryAcquire(targetUrl.hostname, source.rateLimitRpm);
  if (!rl.allowed) {
    throw new Error(`Rate limit reached for ${targetUrl.hostname}; retry after ${Math.ceil(rl.retryAfterMs / 1000)}s.`);
  }

  let crawlDelaySeconds: number | null = null;
  if (source.robotsPolicy === 'respect_strict') {
    const robotsUrl = buildHttpsUrl(targetUrl.hostname, '/robots.txt');
    const robotsRes = await httpGet(robotsUrl, { Accept: 'text/plain' }, env);
    if (robotsRes.status >= 200 && robotsRes.status < 300) {
      const rules = parseRobotsTxt(robotsRes.body, 'BalaTalentBot');
      crawlDelaySeconds = rules.crawlDelaySeconds;
      const pathWithQuery = `${targetUrl.pathname}${targetUrl.search}`;
      if (!isPathAllowedByRobots(rules, pathWithQuery)) {
        return { opportunities: [], robotsAllowed: false, crawlDelaySeconds };
      }
    }
  }

  const pageRes = await httpGet(targetUrl, { Accept: 'text/html,application/xhtml+xml' }, env);
  const restriction = detectAccessRestriction(pageRes.status, pageRes.body);
  if (restriction.restricted) throw new Error(restriction.reason);
  if (pageRes.status < 200 || pageRes.status >= 300) {
    throw new Error(`Career page ${targetUrl.hostname} returned HTTP ${pageRes.status}`);
  }

  const opportunities = extractSchemaOrgJobPostings(pageRes.body, targetUrl.toString(), {
    provider: source.providerKey === 'schema_org' ? 'schema_org' : 'company_crawl',
    sourceType: 'company_crawl',
    sourceId: source.id,
  });

  return { opportunities, robotsAllowed: true, crawlDelaySeconds };
}

// ---------------------------------------------------------------------------
// 5. AI-Powered Web Search Discovery Adapters (Zero Resume / Zero PII)
// ---------------------------------------------------------------------------

export interface WebSearchDiscoveryResult {
  provider: 'gemini_grounding' | 'tavily' | 'exa' | 'brave_search';
  querySent: string;
  opportunities: DiscoveredOpportunity[];
}

function buildSearchOpportunity(
  provider: 'gemini_grounding' | 'tavily' | 'exa' | 'brave_search',
  rawUrl: string,
  title: string,
  snippet: string,
  sourceId: string | null,
): DiscoveredOpportunity | null {
  const cleanTitle = stripHtmlToExcerpt(title, 240);
  if (cleanTitle.length < 3 || !isSafePublicHttpsUrl(rawUrl)) return null;
  const canonicalUrl = normalizeCanonicalUrl(rawUrl);
  const cleanDesc = stripHtmlToExcerpt(snippet, 2400);
  const host = new URL(canonicalUrl).hostname.replace(/^www\./, '');
  const externalId = createHash('sha256').update(`${provider}|${canonicalUrl}`).digest('hex').slice(0, 32);

  return {
    provider,
    sourceType: 'ai_search',
    sourceId,
    externalId,
    canonicalUrl,
    sourceUrl: canonicalUrl,
    applicationUrl: canonicalUrl,
    dedupeHash: computeCanonicalDedupeHash({
      provider,
      title: cleanTitle,
      companyName: host,
      location: '',
      canonicalUrl,
    }),
    title: cleanTitle,
    companyName: host.slice(0, 200),
    location: '',
    workMode: inferWorkMode(cleanTitle, '', cleanDesc),
    opportunityType: inferOpportunityType(cleanTitle, '', cleanDesc),
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: 'INR',
    salaryLabel: '',
    stipendLabel: null,
    internshipDuration: null,
    qualification: null,
    experienceLevel: null,
    eligibility: null,
    requiredSkills: extractSkillsFromText(cleanTitle, cleanDesc),
    descriptionExcerpt: cleanDesc,
    postedAt: null,
    expiresAt: null,
    rawMetadata: { discoveredVia: provider },
  };
}

export async function searchOpportunitiesWithBrave(
  params: NonIdentifyingSearchParams,
  sourceId: string | null = null,
  env: NodeJS.ProcessEnv = process.env,
): Promise<WebSearchDiscoveryResult> {
  const apiKey = (env.BRAVE_SEARCH_API_KEY ?? '').trim();
  const querySent = buildNonIdentifyingSearchQuery(params);
  if (!apiKey) return { provider: 'brave_search', querySent, opportunities: [] };

  const url = buildHttpsUrl(PROVIDER_HOSTS.brave, '/res/v1/web/search');
  url.searchParams.set('q', querySent);
  url.searchParams.set('count', '15');

  const res = await httpGet(url, { 'X-Subscription-Token': apiKey }, env);
  if (res.status < 200 || res.status >= 300) {
    await recordAiUsageCost({
      operation: 'web_search_discovery',
      provider: 'brave_search',
      sourceId,
      status: res.status === 429 ? 'rate_limited' : 'failed',
    }).catch(() => undefined);
    throw new Error(`Brave Search API returned HTTP ${res.status}`);
  }

  await recordAiUsageCost({
    operation: 'web_search_discovery',
    provider: 'brave_search',
    modelName: 'brave-web-v1',
    requestCount: 1,
    estimatedCostUsd: 0.005,
    sourceId,
    status: 'succeeded',
  }).catch(() => undefined);

  const parsed = JSON.parse(res.body) as {
    web?: { results?: Array<{ url?: string; title?: string; description?: string }> };
  };
  const opportunities: DiscoveredOpportunity[] = [];
  for (const r of parsed.web?.results ?? []) {
    const opp = buildSearchOpportunity('brave_search', r.url ?? '', r.title ?? '', r.description ?? '', sourceId);
    if (opp) opportunities.push(opp);
  }
  return { provider: 'brave_search', querySent, opportunities };
}

export async function searchOpportunitiesWithTavily(
  params: NonIdentifyingSearchParams,
  options: { includeDomains?: string[]; sourceId?: string | null } = {},
  env: NodeJS.ProcessEnv = process.env,
): Promise<WebSearchDiscoveryResult> {
  const apiKey = (env.TAVILY_API_KEY ?? '').trim();
  const querySent = buildNonIdentifyingSearchQuery(params);
  if (!apiKey) return { provider: 'tavily', querySent, opportunities: [] };

  const url = buildHttpsUrl(PROVIDER_HOSTS.tavily, '/search');
  const res = await httpPostJson(url, {
    api_key: apiKey,
    query: querySent,
    search_depth: 'basic',
    max_results: 15,
    ...(options.includeDomains?.length ? { include_domains: options.includeDomains } : {}),
  }, {}, env);

  if (res.status < 200 || res.status >= 300) {
    await recordAiUsageCost({
      operation: 'web_search_discovery',
      provider: 'tavily',
      sourceId: options.sourceId ?? null,
      status: res.status === 429 ? 'rate_limited' : 'failed',
    }).catch(() => undefined);
    throw new Error(`Tavily API returned HTTP ${res.status}`);
  }

  await recordAiUsageCost({
    operation: 'web_search_discovery',
    provider: 'tavily',
    modelName: 'tavily-basic',
    requestCount: 1,
    estimatedCostUsd: 0.008,
    sourceId: options.sourceId ?? null,
    status: 'succeeded',
  }).catch(() => undefined);

  const parsed = JSON.parse(res.body) as {
    results?: Array<{ url?: string; title?: string; content?: string }>;
  };
  const opportunities: DiscoveredOpportunity[] = [];
  for (const r of parsed.results ?? []) {
    const opp = buildSearchOpportunity('tavily', r.url ?? '', r.title ?? '', r.content ?? '', options.sourceId ?? null);
    if (opp) opportunities.push(opp);
  }
  return { provider: 'tavily', querySent, opportunities };
}

export async function searchOpportunitiesWithExa(
  params: NonIdentifyingSearchParams,
  options: { includeDomains?: string[]; sourceId?: string | null } = {},
  env: NodeJS.ProcessEnv = process.env,
): Promise<WebSearchDiscoveryResult> {
  const apiKey = (env.EXA_API_KEY ?? '').trim();
  const querySent = buildNonIdentifyingSearchQuery(params);
  if (!apiKey) return { provider: 'exa', querySent, opportunities: [] };

  const url = buildHttpsUrl(PROVIDER_HOSTS.exa, '/search');
  const res = await httpPostJson(url, {
    query: querySent,
    numResults: 12,
    type: 'auto',
    ...(options.includeDomains?.length ? { includeDomains: options.includeDomains } : {}),
  }, { 'x-api-key': apiKey }, env);

  if (res.status < 200 || res.status >= 300) {
    await recordAiUsageCost({
      operation: 'web_search_discovery',
      provider: 'exa',
      sourceId: options.sourceId ?? null,
      status: res.status === 429 ? 'rate_limited' : 'failed',
    }).catch(() => undefined);
    throw new Error(`Exa API returned HTTP ${res.status}`);
  }

  await recordAiUsageCost({
    operation: 'web_search_discovery',
    provider: 'exa',
    modelName: 'exa-auto',
    requestCount: 1,
    estimatedCostUsd: 0.005,
    sourceId: options.sourceId ?? null,
    status: 'succeeded',
  }).catch(() => undefined);

  const parsed = JSON.parse(res.body) as {
    results?: Array<{ url?: string; title?: string; text?: string }>;
  };
  const opportunities: DiscoveredOpportunity[] = [];
  for (const r of parsed.results ?? []) {
    const opp = buildSearchOpportunity('exa', r.url ?? '', r.title ?? '', r.text ?? '', options.sourceId ?? null);
    if (opp) opportunities.push(opp);
  }
  return { provider: 'exa', querySent, opportunities };
}

export async function searchOpportunitiesWithGeminiGrounding(
  params: NonIdentifyingSearchParams,
  sourceId: string | null = null,
  env: NodeJS.ProcessEnv = process.env,
): Promise<WebSearchDiscoveryResult> {
  const apiKey = (env.GEMINI_API_KEY ?? '').trim();
  const model = (env.GEMINI_MODEL ?? 'gemini-2.5-flash').trim();
  const querySent = buildNonIdentifyingSearchQuery(params);
  if (!apiKey) return { provider: 'gemini_grounding', querySent, opportunities: [] };

  const url = buildHttpsUrl(
    PROVIDER_HOSTS.gemini,
    `/v1beta/models/${encodeURIComponent(model)}:generateContent`,
  );
  const res = await httpPostJson(url, {
    contents: [{
      role: 'user',
      parts: [{
        text: `Find live, currently open job or internship postings matching: ${querySent}. Return only verified openings from official career pages or ATS boards.`,
      }],
    }],
    tools: [{ google_search: {} }],
  }, { 'x-goog-api-key': apiKey }, env);

  if (res.status < 200 || res.status >= 300) {
    await recordAiUsageCost({
      operation: 'web_search_discovery',
      provider: 'gemini',
      modelName: model,
      sourceId,
      status: res.status === 429 ? 'rate_limited' : 'failed',
    }).catch(() => undefined);
    throw new Error(`Gemini Search Grounding returned HTTP ${res.status}`);
  }

  const parsed = JSON.parse(res.body) as {
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    candidates?: Array<{
      groundingMetadata?: {
        groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
      };
    }>;
  };
  const inputTokens = Number(parsed.usageMetadata?.promptTokenCount ?? 0);
  const outputTokens = Number(parsed.usageMetadata?.candidatesTokenCount ?? 0);
  const estimatedCostUsd = Number(((inputTokens * 0.00000015) + (outputTokens * 0.0000006) + 0.035).toFixed(6));

  await recordAiUsageCost({
    operation: 'web_search_discovery',
    provider: 'gemini',
    modelName: model,
    inputTokens,
    outputTokens,
    requestCount: 1,
    estimatedCostUsd,
    sourceId,
    status: 'succeeded',
  }).catch(() => undefined);

  const chunks = parsed.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const opportunities: DiscoveredOpportunity[] = [];
  for (const chunk of chunks) {
    const uri = chunk.web?.uri ?? '';
    const title = chunk.web?.title ?? '';
    const opp = buildSearchOpportunity('gemini_grounding', uri, title, '', sourceId);
    if (opp) opportunities.push(opp);
  }
  return { provider: 'gemini_grounding', querySent, opportunities };
}
