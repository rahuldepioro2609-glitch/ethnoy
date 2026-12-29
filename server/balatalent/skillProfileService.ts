import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { type AuditActor, recordAuditEvent, runAuditedTransaction } from '../audit.js';
import { pool } from '../db.js';
import { getOrCreateBalaTalentProfile } from './profileService.js';

export class SkillProfileError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'SkillProfileError';
    this.status = status;
    this.code = code;
  }
}

export const SKILL_CATEGORIES = [
  'programming_development',
  'artificial_intelligence',
  'data_science',
  'cybersecurity',
  'cloud_computing',
  'design_ui_ux',
  'digital_marketing',
  'sales',
  'human_resources',
  'finance',
  'accounting',
  'teaching',
  'engineering',
  'operations',
  'communication',
  'management',
  'other',
] as const;
export type SkillCategory = (typeof SKILL_CATEGORIES)[number];

export const SKILL_PROFICIENCIES = ['beginner', 'intermediate', 'advanced', 'expert'] as const;
export type SkillProficiency = (typeof SKILL_PROFICIENCIES)[number];

export const SKILL_SOURCE_KINDS = [
  'explicit',
  'ai_inferred',
  'candidate_confirmed',
  'assessment_verified',
] as const;
export type SkillSourceKind = (typeof SKILL_SOURCE_KINDS)[number];

/** Candidates may only submit explicit or confirmed skills (never self-assert assessment_verified). */
const candidateWritableSourceSchema = z.enum(['explicit', 'candidate_confirmed']);

export const upsertCandidateSkillItemSchema = z.object({
  skillName: z.string().trim().min(1).max(100),
  category: z.enum(SKILL_CATEGORIES).default('other'),
  sourceKind: candidateWritableSourceSchema.default('candidate_confirmed'),
  proficiency: z.enum(SKILL_PROFICIENCIES).default('beginner'),
  yearsExperience: z.number().min(0).max(60).default(0),
}).strict();

export const upsertCandidateSkillsSchema = z.object({
  skills: z.array(upsertCandidateSkillItemSchema).min(1).max(60),
}).strict();

export type UpsertCandidateSkillItem = z.infer<typeof upsertCandidateSkillItemSchema>;

export interface CandidateSkillRecord {
  id: string;
  userId: string;
  institutionId: string | null;
  skillId: string | null;
  skillName: string;
  normalizedName: string;
  category: SkillCategory;
  sourceKind: SkillSourceKind;
  proficiency: SkillProficiency;
  yearsExperience: number;
  verificationId: string | null;
  resumeFileId: string | null;
  createdAt: string;
  updatedAt: string;
}

interface CandidateSkillRow {
  id: string;
  user_id: string;
  institution_id: string | null;
  skill_id: string | null;
  skill_name: string;
  normalized_name: string;
  category: SkillCategory;
  source_kind: SkillSourceKind;
  proficiency: SkillProficiency;
  years_experience: string | number;
  verification_id: string | null;
  resume_file_id: string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

function toIso(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : String(value);
}

export function normalizeSkillName(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 100);
}

function mapSkillRow(row: CandidateSkillRow): CandidateSkillRecord {
  return {
    id: row.id,
    userId: row.user_id,
    institutionId: row.institution_id,
    skillId: row.skill_id,
    skillName: row.skill_name,
    normalizedName: row.normalized_name,
    category: row.category,
    sourceKind: row.source_kind,
    proficiency: row.proficiency,
    yearsExperience: Number(row.years_experience ?? 0),
    verificationId: row.verification_id,
    resumeFileId: row.resume_file_id,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

export async function listCandidateSkills(userId: string): Promise<CandidateSkillRecord[]> {
  const { rows } = await pool.query<CandidateSkillRow>(
    `SELECT id, user_id, institution_id, skill_id, skill_name, normalized_name, category,
            source_kind, proficiency, years_experience, verification_id, resume_file_id,
            created_at, updated_at
       FROM balatalent_candidate_skills
      WHERE user_id = $1 AND removed_at IS NULL
      ORDER BY
        CASE source_kind
          WHEN 'assessment_verified' THEN 1
          WHEN 'candidate_confirmed' THEN 2
          WHEN 'explicit' THEN 3
          ELSE 4
        END,
        skill_name ASC
      LIMIT 150`,
    [userId],
  );
  return rows.map(mapSkillRow);
}

export async function upsertCandidateSkills(
  userId: string,
  items: readonly UpsertCandidateSkillItem[],
  actor: AuditActor,
): Promise<CandidateSkillRecord[]> {
  const profile = await getOrCreateBalaTalentProfile(userId);

  return runAuditedTransaction(pool, async (client) => {
    const deduped = new Map<string, UpsertCandidateSkillItem>();
    for (const item of items) {
      const normalized = normalizeSkillName(item.skillName);
      if (normalized) {
        deduped.set(normalized, item);
      }
    }

    for (const [normalized, item] of deduped.entries()) {
      const id = `btcsk_${randomUUID()}`;
      const roundedYears = Math.round(item.yearsExperience * 10) / 10;
      await client.query(
        `INSERT INTO balatalent_candidate_skills
           (id, user_id, institution_id, skill_name, normalized_name, category, source_kind, proficiency, years_experience)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         ON CONFLICT (user_id, normalized_name) DO UPDATE
           SET skill_name = EXCLUDED.skill_name,
               category = EXCLUDED.category,
               source_kind = CASE
                 WHEN balatalent_candidate_skills.source_kind = 'assessment_verified'
                  AND balatalent_candidate_skills.verification_id IS NOT NULL
                   THEN 'assessment_verified'
                 ELSE EXCLUDED.source_kind
               END,
               proficiency = EXCLUDED.proficiency,
               years_experience = EXCLUDED.years_experience,
               removed_at = NULL,
               updated_at = now()`,
        [
          id,
          userId,
          profile.institutionId,
          item.skillName.trim(),
          normalized,
          item.category,
          item.sourceKind,
          item.proficiency,
          roundedYears,
        ],
      );
    }

    await recordAuditEvent(client, {
      action: 'balatalent.skill_profile_updated',
      actor,
      organizationId: profile.institutionId,
      resourceId: profile.id,
      metadata: {
        upserted_count: deduped.size,
      },
    });

    const { rows } = await client.query<CandidateSkillRow>(
      `SELECT id, user_id, institution_id, skill_id, skill_name, normalized_name, category,
              source_kind, proficiency, years_experience, verification_id, resume_file_id,
              created_at, updated_at
         FROM balatalent_candidate_skills
        WHERE user_id = $1 AND removed_at IS NULL
        ORDER BY skill_name ASC
        LIMIT 150`,
      [userId],
    );
    return rows.map(mapSkillRow);
  });
}

/**
 * Inserts AI-inferred skills from a parsed resume. Never overwrites existing confirmed
 * or assessment-verified skills, and strictly labels new entries as `ai_inferred`.
 */
export async function recordAiInferredSkills(
  userId: string,
  resumeFileId: string,
  inferred: ReadonlyArray<{ skillName: string; category: SkillCategory }>,
): Promise<number> {
  const profile = await getOrCreateBalaTalentProfile(userId);
  let insertedOrRefreshed = 0;
  for (const item of inferred.slice(0, 50)) {
    const normalized = normalizeSkillName(item.skillName);
    if (!normalized) continue;
    const id = `btcsk_${randomUUID()}`;
    const res = await pool.query(
      `INSERT INTO balatalent_candidate_skills
         (id, user_id, institution_id, skill_name, normalized_name, category, source_kind, proficiency, years_experience, resume_file_id)
       VALUES ($1, $2, $3, $4, $5, $6, 'ai_inferred', 'beginner', 0, $7)
       ON CONFLICT (user_id, normalized_name) DO NOTHING`,
      [id, userId, profile.institutionId, item.skillName.trim(), normalized, item.category, resumeFileId],
    );
    if ((res.rowCount ?? 0) > 0) insertedOrRefreshed += 1;
  }
  return insertedOrRefreshed;
}

export async function archiveCandidateSkill(
  userId: string,
  skillRowId: string,
  actor: AuditActor,
): Promise<CandidateSkillRecord> {
  return runAuditedTransaction(pool, async (client) => {
    const { rows } = await client.query<CandidateSkillRow>(
      `UPDATE balatalent_candidate_skills
          SET removed_at = now(),
              updated_at = now()
        WHERE id = $1 AND user_id = $2 AND removed_at IS NULL
      RETURNING id, user_id, institution_id, skill_id, skill_name, normalized_name, category,
                source_kind, proficiency, years_experience, verification_id, resume_file_id,
                created_at, updated_at`,
      [skillRowId, userId],
    );
    if (!rows[0]) {
      throw new SkillProfileError(404, 'candidate_skill_not_found', 'Skill entry not found.');
    }
    const archived = mapSkillRow(rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.skill_profile_updated',
      actor,
      organizationId: archived.institutionId,
      resourceId: archived.id,
      metadata: {
        upserted_count: 0,
        archived: true,
      },
    });
    return archived;
  });
}
