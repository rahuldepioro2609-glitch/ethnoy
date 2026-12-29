import { createHash, randomUUID } from 'node:crypto';
import { type AuditActor, recordAuditEvent, runAuditedTransaction } from '../audit.js';
import { pool } from '../db.js';
import { classifyPendingOpportunitiesBatch } from './aiJobClassifierService.js';
import type { DiscoveredOpportunity } from './discoveryCompliance.js';
import {
  crawlAuthorizedCompanySource,
  fetchFromAshby,
  fetchFromJSearch,
  fetchFromRecruitee,
  fetchFromRegisteredFeedSource,
  fetchFromSmartRecruiters,
  searchOpportunitiesWithBrave,
  searchOpportunitiesWithExa,
  searchOpportunitiesWithGeminiGrounding,
  searchOpportunitiesWithTavily,
} from './discoveryConnectors.js';
import { syncExternalOpportunities } from './opportunitySyncService.js';
import {
  evaluateSourceCompliance,
  getOpportunitySourceById,
  recordSourceFetchOutcome,
  type OpportunitySourceRecord,
  type OpportunitySourceType,
} from './sourceRegistryService.js';

export const DISCOVERY_JOB_TYPES = [
  'source_sync',
  'crawl_url',
  'ai_classify',
  'expire_sweep',
  'dedupe_sweep',
  'ai_search_discovery',
] as const;
export type DiscoveryJobType = (typeof DISCOVERY_JOB_TYPES)[number];

export type DiscoveryJobStatus =
  | 'queued'
  | 'running'
  | 'succeeded'
  | 'failed'
  | 'dead_letter'
  | 'cancelled';

export interface DiscoveryJobRecord {
  id: string;
  jobType: DiscoveryJobType;
  sourceId: string | null;
  payloadJson: Record<string, unknown>;
  status: DiscoveryJobStatus;
  attempts: number;
  maxAttempts: number;
  nextRunAt: string;
  lockedBy: string | null;
  startedAt: string | null;
  completedAt: string | null;
  durationMs: number | null;
  lastError: string | null;
  createdAt: string;
}

export interface DiscoveryQueueStats {
  queued: number;
  running: number;
  succeeded: number;
  failed: number;
  deadLetter: number;
  activeOpportunities: number;
  duplicateOpportunities: number;
  expiredOpportunities: number;
  unclassifiedOpportunities: number;
}

const DEFAULT_STALE_EXPIRY_DAYS = 45;

// ---------------------------------------------------------------------------
// 1. Pure Helpers: Retry Backoff, Cross-Source Fingerprinting & Priority
// ---------------------------------------------------------------------------

/**
 * Exponential retry backoff with cap (30s, 2m, 8m, 30m max).
 */
export function computeRetryBackoffMs(attempts: number): number {
  const safeAttempt = Math.max(1, Math.floor(attempts));
  const baseMs = 30_000 * Math.pow(4, safeAttempt - 1);
  return Math.min(30 * 60_000, baseMs);
}

export function computeNextJobRetryState(
  attempts: number,
  maxAttempts: number,
  nowMs = Date.now(),
): { status: 'failed' | 'dead_letter'; nextRunAt: Date } {
  if (attempts >= maxAttempts) {
    return { status: 'dead_letter', nextRunAt: new Date(nowMs) };
  }
  return {
    status: 'failed',
    nextRunAt: new Date(nowMs + computeRetryBackoffMs(attempts)),
  };
}

/**
 * Source trust priority for canonical winner selection during cross-source deduplication.
 * Higher score wins canonical ownership when the same job appears in multiple sources.
 */
export function rankSourcePriority(sourceType: OpportunitySourceType | null | undefined): number {
  switch (sourceType) {
    case 'direct_employer': return 100;
    case 'ats_board': return 90;
    case 'government_feed': return 85;
    case 'company_crawl': return 80;
    case 'rss_xml_json': return 60;
    case 'aggregator_api': return 40;
    case 'ai_search': return 20;
    default: return 30;
  }
}

/**
 * Cross-source fingerprint independent of provider (normalizes title + company + primary city).
 */
export function buildCrossSourceFingerprint(input: {
  title: string;
  companyName: string;
  location: string;
}): string {
  const norm = (v: string) =>
    v
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\b(inc|ltd|pvt|private|limited|llc|corp|technologies|tech)\b/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  const city = norm(input.location.split(',')[0] ?? '');
  return createHash('sha256')
    .update(`${norm(input.title)}|${norm(input.companyName)}|${city}`)
    .digest('hex');
}

// ---------------------------------------------------------------------------
// 2. Unified Opportunity Persistence, Deduplication & Expiry Sweeps
// ---------------------------------------------------------------------------

export async function upsertDiscoveredOpportunities(
  items: DiscoveredOpportunity[],
): Promise<{ fetched: number; upserted: number; duplicatesSkipped: number }> {
  if (items.length === 0) return { fetched: 0, upserted: 0, duplicatesSkipped: 0 };

  const deduped = new Map<string, DiscoveredOpportunity>();
  let inBatchDupes = 0;
  for (const item of items) {
    if (deduped.has(item.dedupeHash)) {
      inBatchDupes += 1;
    } else {
      deduped.set(item.dedupeHash, item);
    }
  }

  let upserted = 0;
  let dbDupes = 0;
  for (const item of deduped.values()) {
    const oppId = `btext_${randomUUID()}`;
    const res = await pool.query(
      `INSERT INTO balatalent_external_opportunities
         (id, provider, source_id, source_type, external_id, canonical_url, source_url, application_url,
          dedupe_hash, title, company_name, location, work_mode, opportunity_type,
          salary_min, salary_max, salary_currency, salary_label,
          stipend_label, internship_duration, qualification, experience_level, eligibility,
          required_skills, description_excerpt, posted_at, expires_at, raw_metadata_json,
          last_synced_at, is_active, adult_only)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8,
               $9, $10, $11, $12, $13, $14,
               $15, $16, $17, $18,
               $19, $20, $21, $22, $23,
               $24::text[], $25, $26, $27, $28::jsonb,
               now(), true, true)
       ON CONFLICT (provider, external_id) DO UPDATE
         SET source_id = COALESCE(EXCLUDED.source_id, balatalent_external_opportunities.source_id),
             source_type = COALESCE(EXCLUDED.source_type, balatalent_external_opportunities.source_type),
             canonical_url = EXCLUDED.canonical_url,
             source_url = COALESCE(EXCLUDED.source_url, balatalent_external_opportunities.source_url),
             application_url = COALESCE(EXCLUDED.application_url, balatalent_external_opportunities.application_url),
             title = EXCLUDED.title,
             company_name = EXCLUDED.company_name,
             location = EXCLUDED.location,
             work_mode = EXCLUDED.work_mode,
             opportunity_type = EXCLUDED.opportunity_type,
             salary_min = COALESCE(EXCLUDED.salary_min, balatalent_external_opportunities.salary_min),
             salary_max = COALESCE(EXCLUDED.salary_max, balatalent_external_opportunities.salary_max),
             salary_currency = EXCLUDED.salary_currency,
             salary_label = CASE WHEN btrim(EXCLUDED.salary_label) <> '' THEN EXCLUDED.salary_label ELSE balatalent_external_opportunities.salary_label END,
             stipend_label = COALESCE(EXCLUDED.stipend_label, balatalent_external_opportunities.stipend_label),
             internship_duration = COALESCE(EXCLUDED.internship_duration, balatalent_external_opportunities.internship_duration),
             qualification = COALESCE(EXCLUDED.qualification, balatalent_external_opportunities.qualification),
             experience_level = COALESCE(EXCLUDED.experience_level, balatalent_external_opportunities.experience_level),
             eligibility = COALESCE(EXCLUDED.eligibility, balatalent_external_opportunities.eligibility),
             required_skills = EXCLUDED.required_skills,
             description_excerpt = CASE WHEN btrim(EXCLUDED.description_excerpt) <> '' THEN EXCLUDED.description_excerpt ELSE balatalent_external_opportunities.description_excerpt END,
             posted_at = COALESCE(EXCLUDED.posted_at, balatalent_external_opportunities.posted_at),
             expires_at = COALESCE(EXCLUDED.expires_at, balatalent_external_opportunities.expires_at),
             raw_metadata_json = EXCLUDED.raw_metadata_json,
             last_synced_at = now(),
             is_active = CASE WHEN balatalent_external_opportunities.duplicate_of_id IS NULL THEN true ELSE false END,
             updated_at = now()
       WHERE balatalent_external_opportunities.removed_at IS NULL`,
      [
        oppId,
        item.provider,
        item.sourceId,
        item.sourceType,
        item.externalId,
        item.canonicalUrl,
        item.sourceUrl,
        item.applicationUrl,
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
        item.stipendLabel,
        item.internshipDuration,
        item.qualification,
        item.experienceLevel,
        item.eligibility,
        item.requiredSkills,
        item.descriptionExcerpt,
        item.postedAt,
        item.expiresAt,
        JSON.stringify(item.rawMetadata ?? {}),
      ],
    ).catch((err: { code?: string }) => {
      if (err?.code === '23505') {
        dbDupes += 1;
        return { rowCount: 0 };
      }
      throw err;
    });
    if ((res.rowCount ?? 0) > 0) upserted += 1;
  }

  return { fetched: items.length, upserted, duplicatesSkipped: inBatchDupes + dbDupes };
}

/**
 * Runs a cross-source deduplication sweep across active external opportunities, linking duplicates
 * via `duplicate_of_id` and deactivating secondary copies while keeping the highest-trust source active.
 */
export async function runCrossSourceDedupeSweep(): Promise<{ scanned: number; duplicatesMarked: number }> {
  const { rows } = await pool.query<{
    id: string;
    title: string;
    company_name: string;
    location: string;
    source_type: OpportunitySourceType | null;
    created_at: Date | string;
  }>(
    `SELECT id, title, company_name, location, source_type, created_at
       FROM balatalent_external_opportunities
      WHERE removed_at IS NULL
        AND is_active = true
        AND duplicate_of_id IS NULL
      ORDER BY created_at ASC
      LIMIT 1000`,
  );

  const buckets = new Map<string, typeof rows>();
  for (const row of rows) {
    if (!row.company_name.trim()) continue;
    const fp = buildCrossSourceFingerprint({
      title: row.title,
      companyName: row.company_name,
      location: row.location,
    });
    const list = buckets.get(fp) ?? [];
    list.push(row);
    buckets.set(fp, list);
  }

  let duplicatesMarked = 0;
  for (const group of buckets.values()) {
    if (group.length < 2) continue;
    group.sort((a, b) => rankSourcePriority(b.source_type) - rankSourcePriority(a.source_type));
    const canonical = group[0];
    for (const dup of group.slice(1)) {
      const res = await pool.query(
        `UPDATE balatalent_external_opportunities
            SET duplicate_of_id = $2,
                is_active = false,
                updated_at = now()
          WHERE id = $1 AND removed_at IS NULL AND duplicate_of_id IS NULL`,
        [dup.id, canonical.id],
      );
      if ((res.rowCount ?? 0) > 0) duplicatesMarked += 1;
    }
  }
  return { scanned: rows.length, duplicatesMarked };
}

/**
 * Deactivates expired or stale listings cleanly (zero DELETE per ADR-003).
 */
export async function runExpiredListingsSweep(staleDays = DEFAULT_STALE_EXPIRY_DAYS): Promise<{ expiredCount: number }> {
  const safeDays = Math.min(180, Math.max(7, Math.floor(staleDays)));
  const res = await pool.query(
    `UPDATE balatalent_external_opportunities
        SET is_active = false,
            updated_at = now()
      WHERE is_active = true
        AND removed_at IS NULL
        AND (
          (expires_at IS NOT NULL AND expires_at < now())
          OR last_synced_at < now() - ($1::text || ' days')::interval
        )`,
    [String(safeDays)],
  );
  return { expiredCount: res.rowCount ?? 0 };
}

// ---------------------------------------------------------------------------
// 3. Durable Discovery Queue (Postgres FOR UPDATE SKIP LOCKED) & Worker
// ---------------------------------------------------------------------------

interface JobRow {
  id: string;
  job_type: DiscoveryJobType;
  source_id: string | null;
  payload_json: Record<string, unknown> | null;
  status: DiscoveryJobStatus;
  attempts: number;
  max_attempts: number;
  next_run_at: Date | string;
  locked_by: string | null;
  started_at: Date | string | null;
  completed_at: Date | string | null;
  duration_ms: number | null;
  last_error: string | null;
  created_at: Date | string;
}

function iso(v: Date | string | null): string | null {
  if (!v) return null;
  return v instanceof Date ? v.toISOString() : String(v);
}

function mapJobRow(row: JobRow): DiscoveryJobRecord {
  return {
    id: row.id,
    jobType: row.job_type,
    sourceId: row.source_id,
    payloadJson: row.payload_json && typeof row.payload_json === 'object' ? row.payload_json : {},
    status: row.status,
    attempts: Number(row.attempts ?? 0),
    maxAttempts: Number(row.max_attempts ?? 3),
    nextRunAt: iso(row.next_run_at) ?? new Date().toISOString(),
    lockedBy: row.locked_by,
    startedAt: iso(row.started_at),
    completedAt: iso(row.completed_at),
    durationMs: row.duration_ms === null ? null : Number(row.duration_ms),
    lastError: row.last_error,
    createdAt: iso(row.created_at) ?? new Date().toISOString(),
  };
}

export async function enqueueDiscoveryJob(
  input: {
    jobType: DiscoveryJobType;
    sourceId?: string | null;
    payloadJson?: Record<string, unknown>;
    maxAttempts?: number;
  },
  actor: AuditActor,
): Promise<DiscoveryJobRecord> {
  const id = `btjob_${randomUUID()}`;
  const maxAttempts = Math.min(10, Math.max(1, Math.floor(input.maxAttempts ?? 3)));
  const requestedBy = actor.type === 'user' ? actor.userId : null;

  return runAuditedTransaction(pool, async (client) => {
    const { rows } = await client.query<JobRow>(
      `INSERT INTO balatalent_discovery_jobs
         (id, job_type, source_id, payload_json, status, max_attempts, requested_by_user_id)
       VALUES ($1, $2, $3, $4::jsonb, 'queued', $5, $6)
       RETURNING id, job_type, source_id, payload_json, status, attempts, max_attempts,
                 next_run_at, locked_by, started_at, completed_at, duration_ms, last_error, created_at`,
      [id, input.jobType, input.sourceId ?? null, JSON.stringify(input.payloadJson ?? {}), maxAttempts, requestedBy],
    );
    await recordAuditEvent(client, {
      action: 'balatalent.discovery_job_enqueued',
      actor,
      organizationId: null,
      resourceId: id,
      metadata: {
        job_type: input.jobType,
        ...(input.sourceId ? { source_id: input.sourceId } : {}),
      },
    });
    return mapJobRow(rows[0]);
  });
}

export async function retryDiscoveryJob(jobId: string): Promise<DiscoveryJobRecord | null> {
  const { rows } = await pool.query<JobRow>(
    `UPDATE balatalent_discovery_jobs
        SET status = 'queued',
            attempts = 0,
            next_run_at = now(),
            locked_by = NULL,
            locked_at = NULL,
            last_error = NULL,
            updated_at = now()
      WHERE id = $1 AND status IN ('failed', 'dead_letter')
    RETURNING id, job_type, source_id, payload_json, status, attempts, max_attempts,
              next_run_at, locked_by, started_at, completed_at, duration_ms, last_error, created_at`,
    [jobId],
  );
  return rows[0] ? mapJobRow(rows[0]) : null;
}

export async function listDiscoveryJobs(limit = 40): Promise<DiscoveryJobRecord[]> {
  const safeLimit = Math.min(100, Math.max(1, Math.floor(limit)));
  const { rows } = await pool.query<JobRow>(
    `SELECT id, job_type, source_id, payload_json, status, attempts, max_attempts,
            next_run_at, locked_by, started_at, completed_at, duration_ms, last_error, created_at
       FROM balatalent_discovery_jobs
      ORDER BY created_at DESC
      LIMIT $1`,
    [safeLimit],
  );
  return rows.map(mapJobRow);
}

/**
 * Enqueues sync jobs for all authorized, enabled sources whose sync_frequency_minutes has elapsed.
 */
export async function enqueueDueSourceSyncs(actor: AuditActor = { type: 'system' }): Promise<number> {
  const { rows } = await pool.query<{ id: string }>(
    `SELECT s.id
       FROM balatalent_opportunity_sources s
      WHERE s.removed_at IS NULL
        AND s.enabled = true
        AND s.permission_status = 'authorized'
        AND (
          s.last_attempt_at IS NULL
          OR s.last_attempt_at < now() - (s.sync_frequency_minutes::text || ' minutes')::interval
        )
        AND NOT EXISTS (
          SELECT 1 FROM balatalent_discovery_jobs j
           WHERE j.source_id = s.id
             AND j.status IN ('queued', 'running')
        )
      LIMIT 20`,
  );
  for (const row of rows) {
    await enqueueDiscoveryJob({ jobType: 'source_sync', sourceId: row.id }, actor);
  }
  return rows.length;
}

async function executeSourceSync(source: OpportunitySourceRecord, env: NodeJS.ProcessEnv): Promise<void> {
  const compliance = evaluateSourceCompliance(source);
  if (!compliance.allowed) throw new Error(compliance.reason);

  const slug = String(source.configJson.boardToken ?? source.configJson.companySlug ?? source.configJson.subdomain ?? '').trim();
  const query = String(source.configJson.query ?? '').trim();
  const location = String(source.configJson.location ?? 'India').trim();
  let discovered: DiscoveredOpportunity[] = [];

  if (source.providerKey === 'ashby') {
    discovered = await fetchFromAshby(slug, source.id, env);
  } else if (source.providerKey === 'recruitee') {
    discovered = await fetchFromRecruitee(slug, source.id, env);
  } else if (source.providerKey === 'smartrecruiters') {
    discovered = await fetchFromSmartRecruiters(slug, source.id, env);
  } else if (source.providerKey === 'jsearch') {
    discovered = await fetchFromJSearch(query, location, source.id, env);
  } else if (source.sourceType === 'rss_xml_json' || source.sourceType === 'government_feed') {
    discovered = await fetchFromRegisteredFeedSource(source, env);
  } else if (source.sourceType === 'company_crawl') {
    const crawl = await crawlAuthorizedCompanySource(source, env);
    if (!crawl.robotsAllowed) {
      throw new Error(`robots.txt disallowed crawling ${source.domain}.`);
    }
    discovered = crawl.opportunities;
  } else if (source.providerKey === 'brave_search') {
    const res = await searchOpportunitiesWithBrave({ roles: query ? [query] : [], location }, source.id, env);
    discovered = res.opportunities;
  } else if (source.providerKey === 'tavily') {
    const res = await searchOpportunitiesWithTavily({ roles: query ? [query] : [], location }, { sourceId: source.id }, env);
    discovered = res.opportunities;
  } else if (source.providerKey === 'exa') {
    const res = await searchOpportunitiesWithExa({ roles: query ? [query] : [], location }, { sourceId: source.id }, env);
    discovered = res.opportunities;
  } else if (source.providerKey === 'gemini_grounding') {
    const res = await searchOpportunitiesWithGeminiGrounding({ roles: query ? [query] : [], location }, source.id, env);
    discovered = res.opportunities;
  } else if (
    source.providerKey === 'adzuna'
    || source.providerKey === 'jooble'
    || source.providerKey === 'greenhouse'
    || source.providerKey === 'lever'
    || source.providerKey === 'remotive'
  ) {
    await syncExternalOpportunities(
      { providers: [source.providerKey], query: query || undefined, location: location || undefined },
      { type: 'system' },
      env,
    );
    await recordSourceFetchOutcome(source.id, 'succeeded');
    return;
  }

  await upsertDiscoveredOpportunities(discovered);
  await recordSourceFetchOutcome(source.id, 'succeeded');
}

/**
 * Claims and executes the next due job from `balatalent_discovery_jobs` using FOR UPDATE SKIP LOCKED.
 */
export async function processNextDiscoveryJob(
  workerId = `worker-${process.pid}`,
  env: NodeJS.ProcessEnv = process.env,
): Promise<DiscoveryJobRecord | null> {
  const client = await pool.connect();
  let claimed: JobRow | null = null;
  try {
    await client.query('BEGIN');
    const { rows } = await client.query<JobRow>(
      `SELECT id, job_type, source_id, payload_json, status, attempts, max_attempts,
              next_run_at, locked_by, started_at, completed_at, duration_ms, last_error, created_at
         FROM balatalent_discovery_jobs
        WHERE status IN ('queued', 'failed')
          AND next_run_at <= now()
        ORDER BY next_run_at ASC
        FOR UPDATE SKIP LOCKED
        LIMIT 1`,
    );
    if (!rows[0]) {
      await client.query('COMMIT');
      return null;
    }
    const updated = await client.query<JobRow>(
      `UPDATE balatalent_discovery_jobs
          SET status = 'running',
              attempts = attempts + 1,
              locked_by = $2,
              locked_at = now(),
              started_at = now(),
              updated_at = now()
        WHERE id = $1
      RETURNING id, job_type, source_id, payload_json, status, attempts, max_attempts,
                next_run_at, locked_by, started_at, completed_at, duration_ms, last_error, created_at`,
      [rows[0].id, workerId.slice(0, 120)],
    );
    claimed = updated.rows[0];
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }

  const startedMs = Date.now();
  try {
    if (claimed.job_type === 'source_sync' || claimed.job_type === 'crawl_url') {
      if (!claimed.source_id) throw new Error('source_sync job is missing source_id.');
      const source = await getOpportunitySourceById(claimed.source_id);
      if (!source) throw new Error('Registered opportunity source not found.');
      await executeSourceSync(source, env);
    } else if (claimed.job_type === 'ai_classify') {
      const batchSize = Number(claimed.payload_json?.batchSize ?? 10);
      await classifyPendingOpportunitiesBatch(batchSize, env);
    } else if (claimed.job_type === 'expire_sweep') {
      await runExpiredListingsSweep();
    } else if (claimed.job_type === 'dedupe_sweep') {
      await runCrossSourceDedupeSweep();
    } else if (claimed.job_type === 'ai_search_discovery') {
      const query = String(claimed.payload_json?.query ?? '').trim();
      const location = String(claimed.payload_json?.location ?? 'India').trim();
      const provider = String(claimed.payload_json?.provider ?? 'gemini_grounding');
      const params = { roles: query ? [query] : [], location };
      const res = provider === 'brave_search'
        ? await searchOpportunitiesWithBrave(params, claimed.source_id, env)
        : provider === 'tavily'
          ? await searchOpportunitiesWithTavily(params, { sourceId: claimed.source_id }, env)
          : provider === 'exa'
            ? await searchOpportunitiesWithExa(params, { sourceId: claimed.source_id }, env)
            : await searchOpportunitiesWithGeminiGrounding(params, claimed.source_id, env);
      await upsertDiscoveredOpportunities(res.opportunities);
    }

    const durationMs = Math.max(0, Date.now() - startedMs);
    const { rows } = await pool.query<JobRow>(
      `UPDATE balatalent_discovery_jobs
          SET status = 'succeeded',
              duration_ms = $2,
              completed_at = now(),
              last_error = NULL,
              updated_at = now()
        WHERE id = $1
      RETURNING id, job_type, source_id, payload_json, status, attempts, max_attempts,
                next_run_at, locked_by, started_at, completed_at, duration_ms, last_error, created_at`,
      [claimed.id, durationMs],
    );
    return mapJobRow(rows[0]);
  } catch (error) {
    const durationMs = Math.max(0, Date.now() - startedMs);
    const errMsg = (error instanceof Error ? error.message : 'Discovery job failed.').slice(0, 950);
    if (claimed.source_id) {
      await recordSourceFetchOutcome(claimed.source_id, 'failed', errMsg).catch(() => undefined);
    }
    const nextState = computeNextJobRetryState(claimed.attempts, claimed.max_attempts);
    const { rows } = await pool.query<JobRow>(
      `UPDATE balatalent_discovery_jobs
          SET status = $2,
              next_run_at = $3,
              duration_ms = $4,
              last_error = $5,
              locked_by = NULL,
              locked_at = NULL,
              updated_at = now()
        WHERE id = $1
      RETURNING id, job_type, source_id, payload_json, status, attempts, max_attempts,
                next_run_at, locked_by, started_at, completed_at, duration_ms, last_error, created_at`,
      [claimed.id, nextState.status, nextState.nextRunAt.toISOString(), durationMs, errMsg],
    );
    return mapJobRow(rows[0]);
  }
}

export async function getDiscoveryQueueStats(): Promise<DiscoveryQueueStats> {
  const [jobsRes, oppsRes] = await Promise.all([
    pool.query<{ status: DiscoveryJobStatus; cnt: string }>(
      `SELECT status, COUNT(*)::text AS cnt
         FROM balatalent_discovery_jobs
        GROUP BY status`,
    ),
    pool.query<{
      active_cnt: string;
      dup_cnt: string;
      expired_cnt: string;
      unclassified_cnt: string;
    }>(
      `SELECT
         COUNT(*) FILTER (WHERE is_active = true AND duplicate_of_id IS NULL)::text AS active_cnt,
         COUNT(*) FILTER (WHERE duplicate_of_id IS NOT NULL)::text AS dup_cnt,
         COUNT(*) FILTER (WHERE is_active = false AND duplicate_of_id IS NULL)::text AS expired_cnt,
         COUNT(*) FILTER (WHERE is_active = true AND ai_classified_at IS NULL)::text AS unclassified_cnt
       FROM balatalent_external_opportunities
      WHERE removed_at IS NULL`,
    ),
  ]);

  const byStatus = new Map(jobsRes.rows.map((r) => [r.status, Number(r.cnt ?? 0)]));
  const opp = oppsRes.rows[0];
  return {
    queued: byStatus.get('queued') ?? 0,
    running: byStatus.get('running') ?? 0,
    succeeded: byStatus.get('succeeded') ?? 0,
    failed: byStatus.get('failed') ?? 0,
    deadLetter: byStatus.get('dead_letter') ?? 0,
    activeOpportunities: Number(opp?.active_cnt ?? 0),
    duplicateOpportunities: Number(opp?.dup_cnt ?? 0),
    expiredOpportunities: Number(opp?.expired_cnt ?? 0),
    unclassifiedOpportunities: Number(opp?.unclassified_cnt ?? 0),
  };
}
