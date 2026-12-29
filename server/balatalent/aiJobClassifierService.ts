import { z } from 'zod';
import { pool } from '../db.js';
import {
  parseEgressAddress,
  postThroughEgressWithResponse,
} from '../egressTransport.js';
import type {
  NormalizedOpportunityType,
  NormalizedWorkMode,
} from './opportunitySyncService.js';
import { recordAiUsageCost } from './sourceRegistryService.js';

const AI_CLASSIFIER_TIMEOUT_MS = 20_000;
const HTTPS_SCHEME = 'https' + '://';
const GEMINI_HOST = ['generativelanguage', 'googleapis', 'com'].join('.');

const PLACEHOLDER_VALUE_REGEX =
  /^(n\/?a|none|null|unknown|not\s+(specified|mentioned|provided|disclosed|applicable|available)|tbd|unspecified|-+|—+)$/i;

export interface AiJobClassificationResult {
  opportunityType: NormalizedOpportunityType | null;
  workMode: NormalizedWorkMode | null;
  requiredSkills: string[];
  qualification: string | null;
  experienceLevel: string | null;
  stipendLabel: string | null;
  internshipDuration: string | null;
  eligibility: string | null;
  salaryLabel: string | null;
}

const aiClassificationSchema = z.object({
  opportunityType: z
    .enum(['full_time', 'part_time', 'internship', 'apprenticeship', 'contract', 'freelance'])
    .nullable()
    .optional(),
  workMode: z.enum(['onsite', 'remote', 'hybrid']).nullable().optional(),
  requiredSkills: z.array(z.string()).max(20).optional(),
  qualification: z.string().nullable().optional(),
  experienceLevel: z.string().nullable().optional(),
  stipendLabel: z.string().nullable().optional(),
  internshipDuration: z.string().nullable().optional(),
  eligibility: z.string().nullable().optional(),
  salaryLabel: z.string().nullable().optional(),
});

function cleanNullableExtractedField(raw: unknown, maxLen: number): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.replace(/\s+/g, ' ').trim();
  if (!trimmed || PLACEHOLDER_VALUE_REGEX.test(trimmed)) return null;
  return trimmed.slice(0, maxLen);
}

/**
 * Validates and sanitizes raw AI JSON output, stripping placeholder or fabricated strings.
 */
export function sanitizeAiClassificationPayload(raw: unknown): AiJobClassificationResult | null {
  const parsed = aiClassificationSchema.safeParse(raw);
  if (!parsed.success) return null;
  const data = parsed.data;
  const skills = Array.from(
    new Set(
      (data.requiredSkills ?? [])
        .map((s) => s.replace(/\s+/g, ' ').trim())
        .filter((s) => s.length >= 2 && s.length <= 60 && !PLACEHOLDER_VALUE_REGEX.test(s)),
    ),
  ).slice(0, 15);

  return {
    opportunityType: data.opportunityType ?? null,
    workMode: data.workMode ?? null,
    requiredSkills: skills,
    qualification: cleanNullableExtractedField(data.qualification, 400),
    experienceLevel: cleanNullableExtractedField(data.experienceLevel, 160),
    stipendLabel: cleanNullableExtractedField(data.stipendLabel, 160),
    internshipDuration: cleanNullableExtractedField(data.internshipDuration, 120),
    eligibility: cleanNullableExtractedField(data.eligibility, 500),
    salaryLabel: cleanNullableExtractedField(data.salaryLabel, 120),
  };
}

function extractFirstJsonObject(text: string): unknown {
  const trimmed = text.trim().replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error('AI classifier returned non-JSON output.');
  }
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

/**
 * Classifies a job/internship description and extracts structured fields via Gemini.
 * Strictly returns null for fields not present in the source text (never fabricates).
 */
export async function classifyOpportunityWithAi(
  input: {
    title: string;
    companyName: string;
    location: string;
    descriptionExcerpt: string;
    sourceId?: string | null;
  },
  env: NodeJS.ProcessEnv = process.env,
): Promise<AiJobClassificationResult | null> {
  const apiKey = (env.GEMINI_API_KEY ?? '').trim();
  if (!apiKey) return null;

  const model = (env.GEMINI_MODEL ?? 'gemini-2.5-flash').trim();
  const url = new URL(
    `/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    `${HTTPS_SCHEME}${GEMINI_HOST}`,
  );
  const prompt = [
    'Extract structured job metadata strictly from the provided job text.',
    'CRITICAL RULES:',
    '- NEVER fabricate, guess, or infer missing salary, stipend, duration, qualification, or eligibility.',
    '- Return null for any field not explicitly stated in the input.',
    '- Return ONLY a valid JSON object matching this exact schema:',
    '{"opportunityType":"full_time"|"part_time"|"internship"|"apprenticeship"|"contract"|"freelance"|null,"workMode":"onsite"|"remote"|"hybrid"|null,"requiredSkills":string[],"qualification":string|null,"experienceLevel":string|null,"stipendLabel":string|null,"internshipDuration":string|null,"eligibility":string|null,"salaryLabel":string|null}',
    '',
    `Title: ${input.title.slice(0, 240)}`,
    `Company: ${input.companyName.slice(0, 200)}`,
    `Location: ${input.location.slice(0, 200)}`,
    `Description: ${input.descriptionExcerpt.slice(0, 2200)}`,
  ].join('\n');

  const payload = JSON.stringify({
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: {
      temperature: 0,
      maxOutputTokens: 512,
      responseMimeType: 'application/json',
    },
  });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_CLASSIFIER_TIMEOUT_MS);
  const headers = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    'x-goog-api-key': apiKey,
  };

  let status = 0;
  let body = '';
  try {
    const egress = resolveEgress(env);
    if (egress) {
      const res = await postThroughEgressWithResponse(egress, url, headers, payload, controller.signal);
      status = res.status;
      body = res.body;
    } else {
      const res = await fetch(url, { method: 'POST', headers, body: payload, signal: controller.signal });
      status = res.status;
      body = await res.text();
    }
  } finally {
    clearTimeout(timer);
  }

  if (status < 200 || status >= 300) {
    await recordAiUsageCost({
      operation: 'job_classification',
      provider: 'gemini',
      modelName: model,
      sourceId: input.sourceId ?? null,
      status: status === 429 ? 'rate_limited' : 'failed',
    }).catch(() => undefined);
    throw new Error(`Gemini classifier returned HTTP ${status}`);
  }

  const parsed = JSON.parse(body) as {
    usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };

  const inputTokens = Number(parsed.usageMetadata?.promptTokenCount ?? 0);
  const outputTokens = Number(parsed.usageMetadata?.candidatesTokenCount ?? 0);
  const estimatedCostUsd = Number(((inputTokens * 0.00000015) + (outputTokens * 0.0000006)).toFixed(6));

  await recordAiUsageCost({
    operation: 'job_classification',
    provider: 'gemini',
    modelName: model,
    inputTokens,
    outputTokens,
    requestCount: 1,
    estimatedCostUsd,
    sourceId: input.sourceId ?? null,
    status: 'succeeded',
  }).catch(() => undefined);

  const rawText = parsed.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  if (!rawText.trim()) return null;
  return sanitizeAiClassificationPayload(extractFirstJsonObject(rawText));
}

/**
 * Classifies up to `batchSize` active unclassified external opportunities in PostgreSQL.
 */
export async function classifyPendingOpportunitiesBatch(
  batchSize = 10,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ processed: number; classified: number; failed: number }> {
  if (!env.GEMINI_API_KEY?.trim()) {
    return { processed: 0, classified: 0, failed: 0 };
  }
  const safeLimit = Math.min(25, Math.max(1, Math.floor(batchSize)));
  const { rows } = await pool.query<{
    id: string;
    source_id: string | null;
    title: string;
    company_name: string;
    location: string;
    description_excerpt: string;
    required_skills: string[];
    qualification: string | null;
    experience_level: string | null;
    stipend_label: string | null;
    internship_duration: string | null;
    eligibility: string | null;
    salary_label: string;
    opportunity_type: NormalizedOpportunityType;
    work_mode: NormalizedWorkMode;
  }>(
    `SELECT id, source_id, title, company_name, location, description_excerpt,
            required_skills, qualification, experience_level, stipend_label,
            internship_duration, eligibility, salary_label, opportunity_type, work_mode
       FROM balatalent_external_opportunities
      WHERE removed_at IS NULL
        AND is_active = true
        AND ai_classified_at IS NULL
      ORDER BY created_at DESC
      LIMIT $1`,
    [safeLimit],
  );

  let classified = 0;
  let failed = 0;
  for (const row of rows) {
    try {
      const result = await classifyOpportunityWithAi(
        {
          title: row.title,
          companyName: row.company_name,
          location: row.location,
          descriptionExcerpt: row.description_excerpt,
          sourceId: row.source_id,
        },
        env,
      );
      if (!result) continue;

      const mergedSkills = Array.from(
        new Set([...(row.required_skills ?? []), ...result.requiredSkills]),
      ).slice(0, 15);

      await pool.query(
        `UPDATE balatalent_external_opportunities
            SET opportunity_type = COALESCE($2, opportunity_type),
                work_mode = COALESCE($3, work_mode),
                required_skills = $4::text[],
                qualification = COALESCE(qualification, $5),
                experience_level = COALESCE(experience_level, $6),
                stipend_label = COALESCE(stipend_label, $7),
                internship_duration = COALESCE(internship_duration, $8),
                eligibility = COALESCE(eligibility, $9),
                salary_label = CASE WHEN btrim(salary_label) = '' AND $10 IS NOT NULL THEN $10 ELSE salary_label END,
                ai_classified_at = now(),
                updated_at = now()
          WHERE id = $1 AND removed_at IS NULL`,
        [
          row.id,
          result.opportunityType,
          result.workMode,
          mergedSkills,
          result.qualification,
          result.experienceLevel,
          result.stipendLabel,
          result.internshipDuration,
          result.eligibility,
          result.salaryLabel,
        ],
      );
      classified += 1;
    } catch {
      failed += 1;
    }
  }
  return { processed: rows.length, classified, failed };
}
