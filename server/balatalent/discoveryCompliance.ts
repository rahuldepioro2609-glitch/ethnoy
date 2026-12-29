import { createHash } from 'node:crypto';
import type {
  NormalizedOpportunityType,
  NormalizedWorkMode,
} from './opportunitySyncService.js';
import {
  extractSkillsFromText,
  inferOpportunityType,
  inferWorkMode,
  stripHtmlToExcerpt,
} from './opportunitySyncService.js';
import {
  isSafePublicHttpsUrl,
  type OpportunityProviderKey,
  type OpportunitySourceType,
} from './sourceRegistryService.js';

export interface DiscoveredOpportunity {
  provider: Exclude<OpportunityProviderKey, 'direct_employer'>;
  sourceType: OpportunitySourceType;
  sourceId: string | null;
  externalId: string;
  canonicalUrl: string;
  sourceUrl: string | null;
  applicationUrl: string | null;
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
  stipendLabel: string | null;
  internshipDuration: string | null;
  qualification: string | null;
  experienceLevel: string | null;
  eligibility: string | null;
  requiredSkills: string[];
  descriptionExcerpt: string;
  postedAt: string | null;
  expiresAt: string | null;
  rawMetadata: Record<string, unknown>;
}

/**
 * Computes a cross-source canonical deduplication hash from normalized title, company, location, and canonical URL path.
 */
export function computeCanonicalDedupeHash(input: {
  provider: string;
  title: string;
  companyName: string;
  location: string;
  canonicalUrl: string;
}): string {
  const normalizedUrl = normalizeCanonicalUrl(input.canonicalUrl);
  const key = [
    input.provider.trim().toLowerCase(),
    input.title.trim().toLowerCase().replace(/\s+/g, ' '),
    input.companyName.trim().toLowerCase().replace(/\s+/g, ' '),
    input.location.trim().toLowerCase().replace(/\s+/g, ' '),
    normalizedUrl,
  ].join('|');
  return createHash('sha256').update(key).digest('hex');
}

/**
 * Strips tracking query parameters (utm_*, fbclid, gclid, ref) and trailing slashes to normalize canonical job URLs.
 */
export function normalizeCanonicalUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl.trim());
    const trackingParams = [
      'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content',
      'fbclid', 'gclid', 'mc_cid', 'mc_eid', 'ref', 'referrer', 'gh_src', 'lever-source',
    ];
    for (const p of trackingParams) {
      parsed.searchParams.delete(p);
    }
    parsed.hash = '';
    const pathname = parsed.pathname.replace(/\/+$/, '') || '/';
    const query = parsed.searchParams.toString();
    return `${parsed.protocol}//${parsed.hostname.toLowerCase()}${pathname}${query ? `?${query}` : ''}`;
  } catch {
    return rawUrl.trim().toLowerCase();
  }
}

// ---------------------------------------------------------------------------
// 1. RFC 9309 robots.txt Parser & Enforcer
// ---------------------------------------------------------------------------

export interface RobotsRuleSet {
  allows: string[];
  disallows: string[];
  crawlDelaySeconds: number | null;
}

export function parseRobotsTxt(robotsContent: string, userAgent = 'BalaTalentBot'): RobotsRuleSet {
  const targetUa = userAgent.toLowerCase();
  const specific: RobotsRuleSet = { allows: [], disallows: [], crawlDelaySeconds: null };
  const wildcard: RobotsRuleSet = { allows: [], disallows: [], crawlDelaySeconds: null };

  let currentTargets: Array<'specific' | 'wildcard'> = [];
  let seenRuleInGroup = false;

  for (const rawLine of robotsContent.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) {
      currentTargets = [];
      seenRuleInGroup = false;
      continue;
    }
    const colonIdx = line.indexOf(':');
    if (colonIdx <= 0) continue;
    const directive = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (directive === 'user-agent') {
      if (seenRuleInGroup) {
        currentTargets = [];
        seenRuleInGroup = false;
      }
      const ua = value.toLowerCase();
      if (ua === '*') {
        if (!currentTargets.includes('wildcard')) currentTargets.push('wildcard');
      } else if (ua === targetUa || targetUa.includes(ua)) {
        if (!currentTargets.includes('specific')) currentTargets.push('specific');
      }
      continue;
    }

    if (currentTargets.length === 0) continue;
    seenRuleInGroup = true;

    for (const bucketName of currentTargets) {
      const bucket = bucketName === 'specific' ? specific : wildcard;
      if (directive === 'disallow' && value.length > 0) {
        bucket.disallows.push(value);
      } else if (directive === 'allow' && value.length > 0) {
        bucket.allows.push(value);
      } else if (directive === 'crawl-delay') {
        const parsed = Number.parseFloat(value);
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 120) {
          bucket.crawlDelaySeconds = parsed;
        }
      }
    }
  }

  const hasSpecific = specific.allows.length > 0 || specific.disallows.length > 0 || specific.crawlDelaySeconds !== null;
  return hasSpecific ? specific : wildcard;
}

function robotsPatternMatches(pattern: string, path: string): boolean {
  const anchoredEnd = pattern.endsWith('$');
  const clean = anchoredEnd ? pattern.slice(0, -1) : pattern;
  const escaped = clean
    .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\*/g, '.*');
  const regex = new RegExp(`^${escaped}${anchoredEnd ? '$' : ''}`);
  return regex.test(path);
}

/**
 * Evaluates whether a URL path is permitted under RFC 9309 longest-match precedence.
 */
export function isPathAllowedByRobots(rules: RobotsRuleSet, pathWithQuery: string): boolean {
  const path = pathWithQuery.startsWith('/') ? pathWithQuery : `/${pathWithQuery}`;
  let longestAllow = -1;
  let longestDisallow = -1;

  for (const allow of rules.allows) {
    if (robotsPatternMatches(allow, path)) {
      longestAllow = Math.max(longestAllow, allow.length);
    }
  }
  for (const disallow of rules.disallows) {
    if (robotsPatternMatches(disallow, path)) {
      longestDisallow = Math.max(longestDisallow, disallow.length);
    }
  }

  if (longestDisallow === -1) return true;
  return longestAllow >= longestDisallow;
}

// ---------------------------------------------------------------------------
// 2. Per-Domain Rate Limiter
// ---------------------------------------------------------------------------

export class DomainRateLimiter {
  private readonly hits = new Map<string, number[]>();

  /**
   * Returns true if a request to `domain` is within `maxRpm` requests per 60-second window.
   */
  tryAcquire(domain: string, maxRpm: number, nowMs = Date.now()): { allowed: boolean; retryAfterMs: number } {
    const key = domain.trim().toLowerCase();
    const limit = Math.max(1, Math.floor(maxRpm));
    const windowStart = nowMs - 60_000;
    const recent = (this.hits.get(key) ?? []).filter((ts) => ts > windowStart);

    if (recent.length >= limit) {
      const oldest = recent[0];
      const retryAfterMs = Math.max(1_000, oldest + 60_000 - nowMs);
      this.hits.set(key, recent);
      return { allowed: false, retryAfterMs };
    }

    recent.push(nowMs);
    this.hits.set(key, recent);
    return { allowed: true, retryAfterMs: 0 };
  }
}

export const globalDomainRateLimiter = new DomainRateLimiter();

// ---------------------------------------------------------------------------
// 3. CAPTCHA / Auth / Rate-Limit Refusal Detector (Never Bypass)
// ---------------------------------------------------------------------------

export interface AccessRestrictionResult {
  restricted: boolean;
  kind?: 'rate_limited' | 'auth_required' | 'captcha_challenge' | 'forbidden';
  reason?: string;
}

export function detectAccessRestriction(status: number, body: string): AccessRestrictionResult {
  if (status === 429) {
    return { restricted: true, kind: 'rate_limited', reason: 'Upstream returned HTTP 429 Too Many Requests.' };
  }
  if (status === 401) {
    return { restricted: true, kind: 'auth_required', reason: 'Upstream requires authentication (HTTP 401).' };
  }
  const sample = body.slice(0, 12_000).toLowerCase();
  if (
    /g-recaptcha|h-captcha|cf-turnstile|captcha-delivery|challenge-platform|just a moment\.\.\./i.test(sample)
  ) {
    return {
      restricted: true,
      kind: 'captcha_challenge',
      reason: 'CAPTCHA or anti-bot challenge detected; BalaTalent never bypasses CAPTCHA protections.',
    };
  }
  if (status === 403) {
    return { restricted: true, kind: 'forbidden', reason: 'Upstream refused automated access (HTTP 403).' };
  }
  return { restricted: false };
}

// ---------------------------------------------------------------------------
// 4. Schema.org JobPosting Structured Data Extractor
// ---------------------------------------------------------------------------

function parseSafeIso(raw: unknown): string | null {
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

function asCleanText(raw: unknown, maxLen: number): string | null {
  if (typeof raw === 'string') {
    const cleaned = stripHtmlToExcerpt(raw, maxLen);
    return cleaned.length > 0 ? cleaned : null;
  }
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (typeof obj.name === 'string') return asCleanText(obj.name, maxLen);
    if (typeof obj.description === 'string') return asCleanText(obj.description, maxLen);
    if (typeof obj.monthsOfExperience === 'number') {
      return `${Math.round(obj.monthsOfExperience / 12)} year(s) experience`;
    }
  }
  return null;
}

function extractLocationFromSchemaOrg(jobLocation: unknown): string {
  const first = Array.isArray(jobLocation) ? jobLocation[0] : jobLocation;
  if (!first || typeof first !== 'object') return '';
  const loc = first as Record<string, unknown>;
  const addr = (loc.address && typeof loc.address === 'object' ? loc.address : loc) as Record<string, unknown>;
  const parts = [
    addr.addressLocality,
    addr.addressRegion,
    addr.addressCountry,
  ]
    .map((p) => (typeof p === 'string' ? p.trim() : (p && typeof p === 'object' && typeof (p as { name?: unknown }).name === 'string' ? String((p as { name: string }).name).trim() : '')))
    .filter(Boolean);
  return parts.join(', ').slice(0, 200);
}

function extractSalaryFromSchemaOrg(baseSalary: unknown): {
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string;
  salaryLabel: string;
} {
  if (!baseSalary || typeof baseSalary !== 'object') {
    return { salaryMin: null, salaryMax: null, salaryCurrency: 'INR', salaryLabel: '' };
  }
  const s = baseSalary as Record<string, unknown>;
  const currency = typeof s.currency === 'string' && /^[A-Z]{3,8}$/i.test(s.currency.trim())
    ? s.currency.trim().toUpperCase()
    : 'INR';
  const val = (s.value && typeof s.value === 'object' ? s.value : s) as Record<string, unknown>;
  const minRaw = typeof val.minValue === 'number' ? val.minValue : (typeof val.value === 'number' ? val.value : null);
  const maxRaw = typeof val.maxValue === 'number' ? val.maxValue : minRaw;
  const salaryMin = minRaw !== null && Number.isFinite(minRaw) && minRaw >= 0 ? Math.round(minRaw) : null;
  const salaryMax = maxRaw !== null && Number.isFinite(maxRaw) && maxRaw >= 0 ? Math.round(maxRaw) : null;
  const unit = typeof val.unitText === 'string' ? `/${val.unitText.toLowerCase()}` : '';
  const salaryLabel = salaryMin !== null
    ? `${currency} ${salaryMin}${salaryMax !== null && salaryMax !== salaryMin ? ` - ${salaryMax}` : ''}${unit}`.slice(0, 120)
    : '';
  return { salaryMin, salaryMax, salaryCurrency: currency, salaryLabel };
}

function collectJobPostingNodes(node: unknown, out: Array<Record<string, unknown>>): void {
  if (!node) return;
  if (Array.isArray(node)) {
    for (const item of node) collectJobPostingNodes(item, out);
    return;
  }
  if (typeof node !== 'object') return;
  const obj = node as Record<string, unknown>;
  const typeField = obj['@type'];
  const isJobPosting =
    typeField === 'JobPosting' ||
    (Array.isArray(typeField) && typeField.includes('JobPosting'));
  if (isJobPosting) {
    out.push(obj);
    return;
  }
  if (Array.isArray(obj['@graph'])) {
    collectJobPostingNodes(obj['@graph'], out);
  }
}

/**
 * Extracts Schema.org JobPosting JSON-LD blocks from an HTML page without fabricating missing fields.
 */
export function extractSchemaOrgJobPostings(
  html: string,
  pageUrl: string,
  options: {
    provider?: Exclude<OpportunityProviderKey, 'direct_employer'>;
    sourceType?: OpportunitySourceType;
    sourceId?: string | null;
  } = {},
): DiscoveredOpportunity[] {
  const provider = options.provider ?? 'schema_org';
  const sourceType = options.sourceType ?? 'company_crawl';
  const sourceId = options.sourceId ?? null;

  const scriptRegex = /<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  const nodes: Array<Record<string, unknown>> = [];
  let match: RegExpExecArray | null;
  while ((match = scriptRegex.exec(html)) !== null) {
    const rawJson = match[1].trim();
    if (!rawJson) continue;
    try {
      const parsed: unknown = JSON.parse(rawJson);
      collectJobPostingNodes(parsed, nodes);
    } catch {
      // Skip malformed JSON-LD blocks without aborting extraction.
    }
  }

  const results: DiscoveredOpportunity[] = [];
  for (const node of nodes) {
    const title = asCleanText(node.title, 240);
    if (!title || title.length < 2) continue;

    const rawUrl = typeof node.url === 'string' && isSafePublicHttpsUrl(node.url)
      ? node.url.trim()
      : (isSafePublicHttpsUrl(pageUrl) ? pageUrl.trim() : '');
    if (!rawUrl) continue;

    const companyName = asCleanText(node.hiringOrganization, 200) ?? '';
    const location = extractLocationFromSchemaOrg(node.jobLocation);
    const description = asCleanText(node.description, 2400) ?? '';
    const employmentType = Array.isArray(node.employmentType)
      ? node.employmentType.filter((v): v is string => typeof v === 'string').join(' ')
      : (typeof node.employmentType === 'string' ? node.employmentType : '');
    const isTelecommute = typeof node.jobLocationType === 'string' && /telecommute/i.test(node.jobLocationType);
    const workMode: NormalizedWorkMode = isTelecommute ? 'remote' : inferWorkMode(title, location, description);
    const opportunityType = inferOpportunityType(title, employmentType, description);
    const { salaryMin, salaryMax, salaryCurrency, salaryLabel } = extractSalaryFromSchemaOrg(node.baseSalary);
    const qualification = asCleanText(node.qualifications ?? node.educationRequirements, 400);
    const experienceLevel = asCleanText(node.experienceRequirements, 160);
    const skillsText = asCleanText(node.skills, 600) ?? '';
    const requiredSkills = extractSkillsFromText(title, `${skillsText} ${description}`);
    const identifierObj = node.identifier && typeof node.identifier === 'object'
      ? (node.identifier as { value?: unknown }).value
      : node.identifier;
    const externalId = (typeof identifierObj === 'string' || typeof identifierObj === 'number')
      ? String(identifierObj).trim().slice(0, 200)
      : createHash('sha256').update(`${rawUrl}|${title}`).digest('hex').slice(0, 32);

    const canonicalUrl = normalizeCanonicalUrl(rawUrl);
    results.push({
      provider,
      sourceType,
      sourceId,
      externalId,
      canonicalUrl,
      sourceUrl: isSafePublicHttpsUrl(pageUrl) ? pageUrl.trim() : canonicalUrl,
      applicationUrl: canonicalUrl,
      dedupeHash: computeCanonicalDedupeHash({ provider, title, companyName, location, canonicalUrl }),
      title,
      companyName,
      location,
      workMode,
      opportunityType,
      salaryMin,
      salaryMax,
      salaryCurrency,
      salaryLabel,
      stipendLabel: opportunityType === 'internship' && salaryLabel ? salaryLabel : null,
      internshipDuration: null,
      qualification,
      experienceLevel,
      eligibility: null,
      requiredSkills,
      descriptionExcerpt: description,
      postedAt: parseSafeIso(node.datePosted),
      expiresAt: parseSafeIso(node.validThrough),
      rawMetadata: { schemaOrgType: 'JobPosting' },
    });
  }
  return results;
}

// ---------------------------------------------------------------------------
// 5. RSS / Atom XML & JSON Job Feed Parsers
// ---------------------------------------------------------------------------

function decodeXmlEntities(text: string): string {
  return text
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'");
}

function readXmlTag(block: string, tagName: string): string {
  const regex = new RegExp(`<${tagName}\\b[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = regex.exec(block);
  return m ? decodeXmlEntities(m[1]).trim() : '';
}

function readAtomLink(block: string): string {
  const hrefMatch = /<link\b[^>]*href=["']([^"']+)["'][^>]*\/?>/i.exec(block);
  if (hrefMatch) return decodeXmlEntities(hrefMatch[1]).trim();
  return readXmlTag(block, 'link');
}

export function parseRssXmlJobFeed(
  xml: string,
  feedUrl: string,
  options: {
    provider?: 'rss_xml' | 'gov_feed';
    sourceType?: OpportunitySourceType;
    sourceId?: string | null;
    defaultCompany?: string;
  } = {},
): DiscoveredOpportunity[] {
  const provider = options.provider ?? 'rss_xml';
  const sourceType = options.sourceType ?? 'rss_xml_json';
  const sourceId = options.sourceId ?? null;
  const blocks: string[] = [];

  const itemRegex = /<(?:item|entry)\b[^>]*>([\s\S]*?)<\/(?:item|entry)>/gi;
  let m: RegExpExecArray | null;
  while ((m = itemRegex.exec(xml)) !== null) {
    blocks.push(m[1]);
    if (blocks.length >= 100) break;
  }

  const results: DiscoveredOpportunity[] = [];
  for (const block of blocks) {
    const title = stripHtmlToExcerpt(readXmlTag(block, 'title'), 240);
    const rawLink = readAtomLink(block);
    if (title.length < 2 || !isSafePublicHttpsUrl(rawLink)) continue;

    const description = stripHtmlToExcerpt(
      readXmlTag(block, 'description') || readXmlTag(block, 'summary') || readXmlTag(block, 'content'),
      2400,
    );
    const companyName = stripHtmlToExcerpt(
      readXmlTag(block, 'company') || readXmlTag(block, 'author') || readXmlTag(block, 'dc:creator') || options.defaultCompany || '',
      200,
    );
    const location = stripHtmlToExcerpt(readXmlTag(block, 'location') || readXmlTag(block, 'region') || '', 200);
    const pubDate = readXmlTag(block, 'pubDate') || readXmlTag(block, 'published') || readXmlTag(block, 'updated');
    const guid = readXmlTag(block, 'guid') || readXmlTag(block, 'id');
    const canonicalUrl = normalizeCanonicalUrl(rawLink);
    const externalId = (guid || createHash('sha256').update(canonicalUrl).digest('hex').slice(0, 32)).slice(0, 200);

    results.push({
      provider,
      sourceType,
      sourceId,
      externalId,
      canonicalUrl,
      sourceUrl: isSafePublicHttpsUrl(feedUrl) ? feedUrl : canonicalUrl,
      applicationUrl: canonicalUrl,
      dedupeHash: computeCanonicalDedupeHash({ provider, title, companyName, location, canonicalUrl }),
      title,
      companyName,
      location,
      workMode: inferWorkMode(title, location, description),
      opportunityType: inferOpportunityType(title, '', description),
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: 'INR',
      salaryLabel: '',
      stipendLabel: null,
      internshipDuration: null,
      qualification: null,
      experienceLevel: null,
      eligibility: null,
      requiredSkills: extractSkillsFromText(title, description),
      descriptionExcerpt: description,
      postedAt: parseSafeIso(pubDate),
      expiresAt: null,
      rawMetadata: { feedFormat: 'rss_xml' },
    });
  }
  return results;
}

export function parseJsonJobFeed(
  payload: unknown,
  feedUrl: string,
  options: {
    provider?: 'json_feed' | 'gov_feed';
    sourceType?: OpportunitySourceType;
    sourceId?: string | null;
    defaultCompany?: string;
  } = {},
): DiscoveredOpportunity[] {
  const provider = options.provider ?? 'json_feed';
  const sourceType = options.sourceType ?? 'rss_xml_json';
  const sourceId = options.sourceId ?? null;

  const list = Array.isArray(payload)
    ? payload
    : (payload && typeof payload === 'object'
        ? ((payload as Record<string, unknown>).items
          ?? (payload as Record<string, unknown>).jobs
          ?? (payload as Record<string, unknown>).data
          ?? (payload as Record<string, unknown>).results
          ?? [])
        : []);
  if (!Array.isArray(list)) return [];

  const results: DiscoveredOpportunity[] = [];
  for (const entry of list.slice(0, 100)) {
    if (!entry || typeof entry !== 'object') continue;
    const row = entry as Record<string, unknown>;
    const title = stripHtmlToExcerpt(row.title ?? row.name ?? row.position ?? '', 240);
    const rawUrl = String(row.url ?? row.apply_url ?? row.application_url ?? row.link ?? '').trim();
    if (title.length < 2 || !isSafePublicHttpsUrl(rawUrl)) continue;

    const companyName = stripHtmlToExcerpt(
      row.company ?? row.company_name ?? row.organization ?? options.defaultCompany ?? '',
      200,
    );
    const location = stripHtmlToExcerpt(row.location ?? row.city ?? '', 200);
    const description = stripHtmlToExcerpt(row.description ?? row.content_text ?? row.summary ?? '', 2400);
    const canonicalUrl = normalizeCanonicalUrl(rawUrl);
    const externalId = String(row.id ?? row.guid ?? '').trim().slice(0, 200)
      || createHash('sha256').update(canonicalUrl).digest('hex').slice(0, 32);
    const rawSkills = Array.isArray(row.skills)
      ? row.skills.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).map((s) => s.trim().slice(0, 60))
      : [];
    const requiredSkills = Array.from(new Set([...rawSkills, ...extractSkillsFromText(title, description)])).slice(0, 15);

    results.push({
      provider,
      sourceType,
      sourceId,
      externalId,
      canonicalUrl,
      sourceUrl: isSafePublicHttpsUrl(feedUrl) ? feedUrl : canonicalUrl,
      applicationUrl: canonicalUrl,
      dedupeHash: computeCanonicalDedupeHash({ provider, title, companyName, location, canonicalUrl }),
      title,
      companyName,
      location,
      workMode: inferWorkMode(title, location, description),
      opportunityType: inferOpportunityType(title, String(row.type ?? row.job_type ?? ''), description),
      salaryMin: null,
      salaryMax: null,
      salaryCurrency: typeof row.currency === 'string' && /^[A-Z]{3,8}$/i.test(row.currency) ? row.currency.toUpperCase() : 'INR',
      salaryLabel: stripHtmlToExcerpt(row.salary ?? row.stipend ?? '', 120),
      stipendLabel: typeof row.stipend === 'string' && row.stipend.trim() ? stripHtmlToExcerpt(row.stipend, 160) : null,
      internshipDuration: typeof row.duration === 'string' && row.duration.trim() ? stripHtmlToExcerpt(row.duration, 120) : null,
      qualification: typeof row.qualification === 'string' && row.qualification.trim() ? stripHtmlToExcerpt(row.qualification, 400) : null,
      experienceLevel: typeof row.experience === 'string' && row.experience.trim() ? stripHtmlToExcerpt(row.experience, 160) : null,
      eligibility: typeof row.eligibility === 'string' && row.eligibility.trim() ? stripHtmlToExcerpt(row.eligibility, 500) : null,
      requiredSkills,
      descriptionExcerpt: description,
      postedAt: parseSafeIso(row.date_published ?? row.posted_at ?? row.created_at),
      expiresAt: parseSafeIso(row.expires_at ?? row.deadline ?? row.valid_through),
      rawMetadata: { feedFormat: 'json_feed' },
    });
  }
  return results;
}

// ---------------------------------------------------------------------------
// 6. Privacy-Safe Non-Identifying Search Query Builder (Zero Resume / Zero PII)
// ---------------------------------------------------------------------------

export interface NonIdentifyingSearchParams {
  roles?: string[];
  skills?: string[];
  opportunityType?: string;
  location?: string;
  workMode?: string;
}

const PII_TOKEN_REGEX = /([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|\+?\d[\d\s\-()]{7,}\d|https?:\/\/\S+|www\.\S+)/gi;

function cleanNonPiiTerm(raw: string, maxLen = 50): string {
  return raw
    .replace(PII_TOKEN_REGEX, ' ')
    .replace(/[^a-z0-9+#./&\-\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

/**
 * Builds a concise, non-identifying search query string safe to send to external web search APIs.
 * Never accepts or forwards raw resume text, candidate names, emails, phone numbers, or addresses.
 */
export function buildNonIdentifyingSearchQuery(params: NonIdentifyingSearchParams): string {
  const parts: string[] = [];

  const roles = (params.roles ?? []).map((r) => cleanNonPiiTerm(r, 45)).filter(Boolean).slice(0, 2);
  const skills = (params.skills ?? []).map((s) => cleanNonPiiTerm(s, 30)).filter(Boolean).slice(0, 4);
  const oppType = params.opportunityType ? cleanNonPiiTerm(params.opportunityType.replace(/_/g, ' '), 25) : '';
  const workMode = params.workMode && params.workMode !== 'onsite' ? cleanNonPiiTerm(params.workMode, 15) : '';
  const location = params.location ? cleanNonPiiTerm(params.location, 40) : '';

  if (roles.length > 0) parts.push(roles.join(' OR '));
  if (skills.length > 0) parts.push(skills.join(' '));
  if (oppType) parts.push(oppType);
  if (workMode) parts.push(workMode);
  if (location) parts.push(location);

  const joined = parts.join(' ').replace(/\s+/g, ' ').trim();
  return joined.length > 0 ? `${joined} hiring apply`.slice(0, 180) : 'software developer internship India hiring';
}
