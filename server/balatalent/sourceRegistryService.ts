import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { type AuditActor, recordAuditEvent, runAuditedTransaction } from '../audit.js';
import { pool } from '../db.js';

export const OPPORTUNITY_SOURCE_TYPES = [
  'ai_search',
  'company_crawl',
  'ats_board',
  'rss_xml_json',
  'aggregator_api',
  'government_feed',
  'direct_employer',
] as const;
export type OpportunitySourceType = (typeof OPPORTUNITY_SOURCE_TYPES)[number];

export const OPPORTUNITY_PROVIDER_KEYS = [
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
  'direct_employer',
] as const;
export type OpportunityProviderKey = (typeof OPPORTUNITY_PROVIDER_KEYS)[number];

export const SOURCE_PERMISSION_STATUSES = [
  'pending_review',
  'authorized',
  'paused',
  'revoked',
] as const;
export type SourcePermissionStatus = (typeof SOURCE_PERMISSION_STATUSES)[number];

export const SOURCE_ROBOTS_POLICIES = [
  'respect_strict',
  'api_authorized',
  'feed_public',
] as const;
export type SourceRobotsPolicy = (typeof SOURCE_ROBOTS_POLICIES)[number];

export const SOURCE_HEALTH_STATUSES = [
  'healthy',
  'degraded',
  'failing',
  'unknown',
] as const;
export type SourceHealthStatus = (typeof SOURCE_HEALTH_STATUSES)[number];

export const AI_USAGE_OPERATIONS = [
  'job_classification',
  'skill_extraction',
  'web_search_discovery',
  'resume_parsing',
  'career_recommendation',
  'mentor_chat',
] as const;
export type AiUsageOperation = (typeof AI_USAGE_OPERATIONS)[number];

export const AI_USAGE_PROVIDERS = [
  'gemini',
  'tavily',
  'exa',
  'brave_search',
] as const;
export type AiUsageProvider = (typeof AI_USAGE_PROVIDERS)[number];

export interface OpportunitySourceRecord {
  id: string;
  name: string;
  domain: string;
  sourceType: OpportunitySourceType;
  providerKey: OpportunityProviderKey;
  permissionStatus: SourcePermissionStatus;
  licensingConditions: string;
  robotsPolicy: SourceRobotsPolicy;
  allowPlaywright: boolean;
  syncFrequencyMinutes: number;
  rateLimitRpm: number;
  lastSuccessfulFetchAt: string | null;
  lastAttemptAt: string | null;
  healthStatus: SourceHealthStatus;
  consecutiveFailures: number;
  lastErrorMessage: string | null;
  configJson: Record<string, unknown>;
  enabled: boolean;
  createdByUserId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AiUsageCostSummary {
  windowDays: number;
  totalRequests: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  totalEstimatedCostUsd: number;
  byProvider: Array<{
    provider: AiUsageProvider;
    operation: AiUsageOperation;
    requests: number;
    inputTokens: number;
    outputTokens: number;
    estimatedCostUsd: number;
  }>;
}

const PRIVATE_OR_LOCAL_HOST_REGEX =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|169\.254\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|0\.0\.0\.0|\[?::1\]?|.*\.local|.*\.internal)$/i;

/**
 * Validates that a source domain is a public, non-SSRF hostname (no scheme, path, IP literal, or loopback).
 */
export function isSafePublicDomain(raw: string): boolean {
  const domain = raw.trim().toLowerCase();
  if (domain.length < 3 || domain.length > 200) return false;
  if (domain.includes('://') || domain.includes('/') || domain.includes('@') || domain.includes(':')) {
    return false;
  }
  if (PRIVATE_OR_LOCAL_HOST_REGEX.test(domain)) return false;
  return /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(domain);
}

/**
 * Validates that a target URL is HTTPS and resolves to a public non-SSRF hostname.
 */
export function isSafePublicHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (trimmed.length < 10 || trimmed.length > 1000) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    return isSafePublicDomain(parsed.hostname);
  } catch {
    return false;
  }
}

const domainSchema = z
  .string()
  .trim()
  .toLowerCase()
  .refine(isSafePublicDomain, 'Domain must be a valid public hostname (no protocol, path, or private/local IP).');

export const createOpportunitySourceSchema = z.object({
  name: z.string().trim().min(2).max(160),
  domain: domainSchema,
  sourceType: z.enum(OPPORTUNITY_SOURCE_TYPES),
  providerKey: z.enum(OPPORTUNITY_PROVIDER_KEYS),
  permissionStatus: z.enum(SOURCE_PERMISSION_STATUSES).default('pending_review'),
  licensingConditions: z.string().trim().max(1000).default(''),
  robotsPolicy: z.enum(SOURCE_ROBOTS_POLICIES).default('respect_strict'),
  allowPlaywright: z.boolean().default(false),
  syncFrequencyMinutes: z.number().int().min(15).max(10_080).default(360),
  rateLimitRpm: z.number().int().min(1).max(600).default(30),
  configJson: z.record(z.string(), z.unknown()).default({}),
  enabled: z.boolean().default(false),
}).strict().superRefine((val, ctx) => {
  if (val.allowPlaywright && val.sourceType !== 'company_crawl') {
    ctx.addIssue({
      code: 'custom',
      path: ['allowPlaywright'],
      message: 'Playwright rendering is only permitted for authorized company_crawl sources.',
    });
  }
  if (val.enabled && val.permissionStatus !== 'authorized') {
    ctx.addIssue({
      code: 'custom',
      path: ['enabled'],
      message: 'A source cannot be enabled until permissionStatus is set to authorized.',
    });
  }
  const feedUrl = val.configJson.feedUrl ?? val.configJson.careerUrl ?? val.configJson.endpointUrl;
  if (feedUrl !== undefined && !isSafePublicHttpsUrl(feedUrl)) {
    ctx.addIssue({
      code: 'custom',
      path: ['configJson'],
      message: 'Configured feedUrl, careerUrl, or endpointUrl must be a valid public HTTPS URL.',
    });
  }
});

export const updateOpportunitySourceSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  domain: domainSchema.optional(),
  permissionStatus: z.enum(SOURCE_PERMISSION_STATUSES).optional(),
  licensingConditions: z.string().trim().max(1000).optional(),
  robotsPolicy: z.enum(SOURCE_ROBOTS_POLICIES).optional(),
  allowPlaywright: z.boolean().optional(),
  syncFrequencyMinutes: z.number().int().min(15).max(10_080).optional(),
  rateLimitRpm: z.number().int().min(1).max(600).optional(),
  configJson: z.record(z.string(), z.unknown()).optional(),
  enabled: z.boolean().optional(),
}).strict();

export type CreateOpportunitySourceInput = z.infer<typeof createOpportunitySourceSchema>;
export type UpdateOpportunitySourceInput = z.infer<typeof updateOpportunitySourceSchema>;

export interface SourceComplianceCheckResult {
  allowed: boolean;
  reason?: string;
}

/**
 * Pure compliance gate evaluated before any crawler, ATS, API, or feed sync executes.
 */
export function evaluateSourceCompliance(
  source: Pick<
    OpportunitySourceRecord,
    'permissionStatus' | 'enabled' | 'domain' | 'sourceType' | 'allowPlaywright' | 'robotsPolicy'
  >,
  options: { requiresPlaywright?: boolean } = {},
): SourceComplianceCheckResult {
  if (!source.enabled) {
    return { allowed: false, reason: 'Source is disabled in the Opportunity Source Registry.' };
  }
  if (source.permissionStatus !== 'authorized') {
    return {
      allowed: false,
      reason: `Source permissionStatus is "${source.permissionStatus}"; only "authorized" sources may run.`,
    };
  }
  if (!isSafePublicDomain(source.domain)) {
    return { allowed: false, reason: 'Source domain failed public hostname / SSRF validation.' };
  }
  if (options.requiresPlaywright) {
    if (!source.allowPlaywright || source.sourceType !== 'company_crawl') {
      return {
        allowed: false,
        reason: 'Playwright browser rendering is not authorized for this source.',
      };
    }
  }
  return { allowed: true };
}

/**
 * Deterministic health-status state machine for source monitoring.
 */
export function computeNextSourceHealth(
  previousFailures: number,
  outcome: 'succeeded' | 'failed',
): { healthStatus: SourceHealthStatus; consecutiveFailures: number } {
  if (outcome === 'succeeded') {
    return { healthStatus: 'healthy', consecutiveFailures: 0 };
  }
  const nextFailures = Math.max(0, Math.floor(previousFailures)) + 1;
  return {
    healthStatus: nextFailures >= 3 ? 'failing' : 'degraded',
    consecutiveFailures: nextFailures,
  };
}

interface SourceRow {
  id: string;
  name: string;
  domain: string;
  source_type: OpportunitySourceType;
  provider_key: OpportunityProviderKey;
  permission_status: SourcePermissionStatus;
  licensing_conditions: string;
  robots_policy: SourceRobotsPolicy;
  allow_playwright: boolean;
  sync_frequency_minutes: number;
  rate_limit_rpm: number;
  last_successful_fetch_at: Date | string | null;
  last_attempt_at: Date | string | null;
  health_status: SourceHealthStatus;
  consecutive_failures: number;
  last_error_message: string | null;
  config_json: Record<string, unknown> | null;
  enabled: boolean;
  created_by_user_id: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

function toIso(val: Date | string | null): string | null {
  if (!val) return null;
  return val instanceof Date ? val.toISOString() : String(val);
}

function mapSourceRow(row: SourceRow): OpportunitySourceRecord {
  return {
    id: row.id,
    name: row.name,
    domain: row.domain,
    sourceType: row.source_type,
    providerKey: row.provider_key,
    permissionStatus: row.permission_status,
    licensingConditions: row.licensing_conditions ?? '',
    robotsPolicy: row.robots_policy,
    allowPlaywright: Boolean(row.allow_playwright),
    syncFrequencyMinutes: Number(row.sync_frequency_minutes),
    rateLimitRpm: Number(row.rate_limit_rpm),
    lastSuccessfulFetchAt: toIso(row.last_successful_fetch_at),
    lastAttemptAt: toIso(row.last_attempt_at),
    healthStatus: row.health_status,
    consecutiveFailures: Number(row.consecutive_failures ?? 0),
    lastErrorMessage: row.last_error_message,
    configJson: row.config_json && typeof row.config_json === 'object' ? row.config_json : {},
    enabled: Boolean(row.enabled),
    createdByUserId: row.created_by_user_id,
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
    updatedAt: toIso(row.updated_at) ?? new Date().toISOString(),
  };
}

const SOURCE_SELECT_COLUMNS = `
  id, name, domain, source_type, provider_key, permission_status, licensing_conditions,
  robots_policy, allow_playwright, sync_frequency_minutes, rate_limit_rpm,
  last_successful_fetch_at, last_attempt_at, health_status, consecutive_failures,
  last_error_message, config_json, enabled, created_by_user_id, created_at, updated_at
`;

export async function listOpportunitySources(filters?: {
  sourceType?: OpportunitySourceType;
  permissionStatus?: SourcePermissionStatus;
  enabledOnly?: boolean;
}): Promise<OpportunitySourceRecord[]> {
  const clauses: string[] = ['removed_at IS NULL'];
  const params: unknown[] = [];

  if (filters?.sourceType) {
    params.push(filters.sourceType);
    clauses.push(`source_type = $${params.length}`);
  }
  if (filters?.permissionStatus) {
    params.push(filters.permissionStatus);
    clauses.push(`permission_status = $${params.length}`);
  }
  if (filters?.enabledOnly) {
    clauses.push('enabled = true');
  }

  const { rows } = await pool.query<SourceRow>(
    `SELECT ${SOURCE_SELECT_COLUMNS}
       FROM balatalent_opportunity_sources
      WHERE ${clauses.join(' AND ')}
      ORDER BY enabled DESC, source_type ASC, name ASC`,
    params,
  );
  return rows.map(mapSourceRow);
}

export async function getOpportunitySourceById(sourceId: string): Promise<OpportunitySourceRecord | null> {
  const { rows } = await pool.query<SourceRow>(
    `SELECT ${SOURCE_SELECT_COLUMNS}
       FROM balatalent_opportunity_sources
      WHERE id = $1 AND removed_at IS NULL`,
    [sourceId],
  );
  return rows[0] ? mapSourceRow(rows[0]) : null;
}

export async function createOpportunitySource(
  input: CreateOpportunitySourceInput,
  actor: AuditActor,
): Promise<OpportunitySourceRecord> {
  const parsed = createOpportunitySourceSchema.parse(input);
  const id = `btsrc_${randomUUID()}`;
  const creatorId = actor.type === 'user' ? actor.userId : null;

  return runAuditedTransaction(pool, async (client) => {
    const { rows } = await client.query<SourceRow>(
      `INSERT INTO balatalent_opportunity_sources
         (id, name, domain, source_type, provider_key, permission_status, licensing_conditions,
          robots_policy, allow_playwright, sync_frequency_minutes, rate_limit_rpm,
          config_json, enabled, created_by_user_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13, $14)
       RETURNING ${SOURCE_SELECT_COLUMNS}`,
      [
        id,
        parsed.name,
        parsed.domain,
        parsed.sourceType,
        parsed.providerKey,
        parsed.permissionStatus,
        parsed.licensingConditions,
        parsed.robotsPolicy,
        parsed.allowPlaywright,
        parsed.syncFrequencyMinutes,
        parsed.rateLimitRpm,
        JSON.stringify(parsed.configJson),
        parsed.enabled,
        creatorId,
      ],
    );
    await recordAuditEvent(client, {
      action: 'balatalent.opportunity_source_created',
      actor,
      organizationId: null,
      resourceId: id,
      metadata: {
        source_type: parsed.sourceType,
        provider_key: parsed.providerKey,
        permission_status: parsed.permissionStatus,
        domain: parsed.domain,
      },
    });
    return mapSourceRow(rows[0]);
  });
}

export async function updateOpportunitySource(
  sourceId: string,
  input: UpdateOpportunitySourceInput,
  actor: AuditActor,
): Promise<OpportunitySourceRecord | null> {
  const parsed = updateOpportunitySourceSchema.parse(input);
  const existing = await getOpportunitySourceById(sourceId);
  if (!existing) return null;

  const nextPermission = parsed.permissionStatus ?? existing.permissionStatus;
  const nextEnabled = parsed.enabled ?? existing.enabled;
  const nextAllowPlaywright = parsed.allowPlaywright ?? existing.allowPlaywright;

  if (nextEnabled && nextPermission !== 'authorized') {
    throw new Error('Cannot enable a source whose permissionStatus is not authorized.');
  }
  if (nextAllowPlaywright && existing.sourceType !== 'company_crawl') {
    throw new Error('Playwright rendering is only permitted for company_crawl sources.');
  }
  if (parsed.configJson) {
    const urlCandidate = parsed.configJson.feedUrl ?? parsed.configJson.careerUrl ?? parsed.configJson.endpointUrl;
    if (urlCandidate !== undefined && !isSafePublicHttpsUrl(urlCandidate)) {
      throw new Error('Configured feedUrl, careerUrl, or endpointUrl must be a valid public HTTPS URL.');
    }
  }

  const changedFields: string[] = [];
  if (parsed.name !== undefined) changedFields.push('name');
  if (parsed.domain !== undefined) changedFields.push('domain');
  if (parsed.permissionStatus !== undefined) changedFields.push('permission_status');
  if (parsed.licensingConditions !== undefined) changedFields.push('licensing_conditions');
  if (parsed.robotsPolicy !== undefined) changedFields.push('robots_policy');
  if (parsed.allowPlaywright !== undefined) changedFields.push('allow_playwright');
  if (parsed.syncFrequencyMinutes !== undefined) changedFields.push('sync_frequency_minutes');
  if (parsed.rateLimitRpm !== undefined) changedFields.push('rate_limit_rpm');
  if (parsed.configJson !== undefined) changedFields.push('config_json');
  if (parsed.enabled !== undefined) changedFields.push('enabled');

  if (changedFields.length === 0) return existing;

  // Automatically disable source if permission is paused or revoked.
  const effectiveEnabled = nextPermission === 'authorized' ? nextEnabled : false;

  return runAuditedTransaction(pool, async (client) => {
    const { rows } = await client.query<SourceRow>(
      `UPDATE balatalent_opportunity_sources
          SET name = $2,
              domain = $3,
              permission_status = $4,
              licensing_conditions = $5,
              robots_policy = $6,
              allow_playwright = $7,
              sync_frequency_minutes = $8,
              rate_limit_rpm = $9,
              config_json = $10::jsonb,
              enabled = $11,
              updated_at = now()
        WHERE id = $1 AND removed_at IS NULL
      RETURNING ${SOURCE_SELECT_COLUMNS}`,
      [
        sourceId,
        parsed.name ?? existing.name,
        parsed.domain ?? existing.domain,
        nextPermission,
        parsed.licensingConditions ?? existing.licensingConditions,
        parsed.robotsPolicy ?? existing.robotsPolicy,
        nextAllowPlaywright,
        parsed.syncFrequencyMinutes ?? existing.syncFrequencyMinutes,
        parsed.rateLimitRpm ?? existing.rateLimitRpm,
        JSON.stringify(parsed.configJson ?? existing.configJson),
        effectiveEnabled,
      ],
    );
    if (!rows[0]) return null;
    await recordAuditEvent(client, {
      action: 'balatalent.opportunity_source_updated',
      actor,
      organizationId: null,
      resourceId: sourceId,
      metadata: {
        provider_key: existing.providerKey,
        permission_status: nextPermission,
        enabled: effectiveEnabled,
        changed_fields: changedFields,
      },
    });
    return mapSourceRow(rows[0]);
  });
}

export async function archiveOpportunitySource(
  sourceId: string,
  actor: AuditActor,
): Promise<boolean> {
  const existing = await getOpportunitySourceById(sourceId);
  if (!existing) return false;

  return runAuditedTransaction(pool, async (client) => {
    const res = await client.query(
      `UPDATE balatalent_opportunity_sources
          SET enabled = false,
              permission_status = 'revoked',
              removed_at = now(),
              updated_at = now()
        WHERE id = $1 AND removed_at IS NULL`,
      [sourceId],
    );
    if ((res.rowCount ?? 0) === 0) return false;
    await recordAuditEvent(client, {
      action: 'balatalent.opportunity_source_archived',
      actor,
      organizationId: null,
      resourceId: sourceId,
      metadata: {
        provider_key: existing.providerKey,
        domain: existing.domain,
      },
    });
    return true;
  });
}

export async function recordSourceFetchOutcome(
  sourceId: string,
  outcome: 'succeeded' | 'failed',
  errorMessage?: string | null,
): Promise<void> {
  const existing = await getOpportunitySourceById(sourceId);
  if (!existing) return;
  const { healthStatus, consecutiveFailures } = computeNextSourceHealth(
    existing.consecutiveFailures,
    outcome,
  );
  const safeError = outcome === 'failed'
    ? (errorMessage ?? 'Source fetch failed.').slice(0, 950)
    : null;

  await pool.query(
    `UPDATE balatalent_opportunity_sources
        SET last_attempt_at = now(),
            last_successful_fetch_at = CASE WHEN $2 = 'succeeded' THEN now() ELSE last_successful_fetch_at END,
            health_status = $3,
            consecutive_failures = $4,
            last_error_message = $5,
            updated_at = now()
      WHERE id = $1 AND removed_at IS NULL`,
    [sourceId, outcome, healthStatus, consecutiveFailures, safeError],
  );
}

export async function recordAiUsageCost(entry: {
  operation: AiUsageOperation;
  provider: AiUsageProvider;
  modelName?: string;
  inputTokens?: number;
  outputTokens?: number;
  requestCount?: number;
  estimatedCostUsd?: number;
  userId?: string | null;
  sourceId?: string | null;
  status?: 'succeeded' | 'failed' | 'rate_limited';
}): Promise<void> {
  const id = `btai_${randomUUID()}`;
  await pool.query(
    `INSERT INTO balatalent_ai_usage_ledger
       (id, operation, provider, model_name, input_tokens, output_tokens, request_count,
        estimated_cost_usd, user_id, source_id, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [
      id,
      entry.operation,
      entry.provider,
      (entry.modelName ?? '').slice(0, 120),
      Math.max(0, Math.floor(entry.inputTokens ?? 0)),
      Math.max(0, Math.floor(entry.outputTokens ?? 0)),
      Math.max(1, Math.floor(entry.requestCount ?? 1)),
      Math.max(0, Number(entry.estimatedCostUsd ?? 0)),
      entry.userId ?? null,
      entry.sourceId ?? null,
      entry.status ?? 'succeeded',
    ],
  );
}

export async function getAiUsageCostSummary(windowDays = 30): Promise<AiUsageCostSummary> {
  const safeDays = Math.min(365, Math.max(1, Math.floor(windowDays)));
  const { rows } = await pool.query<{
    provider: AiUsageProvider;
    operation: AiUsageOperation;
    requests: string;
    input_tokens: string;
    output_tokens: string;
    estimated_cost_usd: string;
  }>(
    `SELECT provider,
            operation,
            COALESCE(SUM(request_count), 0)::text AS requests,
            COALESCE(SUM(input_tokens), 0)::text AS input_tokens,
            COALESCE(SUM(output_tokens), 0)::text AS output_tokens,
            COALESCE(SUM(estimated_cost_usd), 0)::text AS estimated_cost_usd
       FROM balatalent_ai_usage_ledger
      WHERE created_at >= now() - ($1::text || ' days')::interval
      GROUP BY provider, operation
      ORDER BY SUM(estimated_cost_usd) DESC, provider ASC`,
    [String(safeDays)],
  );

  let totalRequests = 0;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalEstimatedCostUsd = 0;

  const byProvider = rows.map((row) => {
    const requests = Number(row.requests ?? 0);
    const inputTokens = Number(row.input_tokens ?? 0);
    const outputTokens = Number(row.output_tokens ?? 0);
    const estimatedCostUsd = Number(row.estimated_cost_usd ?? 0);
    totalRequests += requests;
    totalInputTokens += inputTokens;
    totalOutputTokens += outputTokens;
    totalEstimatedCostUsd += estimatedCostUsd;
    return {
      provider: row.provider,
      operation: row.operation,
      requests,
      inputTokens,
      outputTokens,
      estimatedCostUsd: Number(estimatedCostUsd.toFixed(6)),
    };
  });

  return {
    windowDays: safeDays,
    totalRequests,
    totalInputTokens,
    totalOutputTokens,
    totalEstimatedCostUsd: Number(totalEstimatedCostUsd.toFixed(6)),
    byProvider,
  };
}
