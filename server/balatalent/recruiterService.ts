import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { type AuditActor, recordAuditEvent, runAuditedTransaction } from '../audit.js';
import { pool } from '../db.js';
import { EXPERIENCE_LEVELS, type ExperienceLevel } from './onboardingService.js';
import type { SkillSourceKind } from './skillProfileService.js';

export class RecruiterServiceError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'RecruiterServiceError';
    this.status = status;
    this.code = code;
  }
}

export const RECRUITER_VERIFICATION_STATUSES = ['pending', 'verified', 'suspended'] as const;
export type RecruiterVerificationStatus = (typeof RECRUITER_VERIFICATION_STATUSES)[number];

function isValidHttpsUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    return Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export const upsertRecruiterProfileSchema = z.object({
  companyName: z.string().trim().min(2).max(160),
  companyDomain: z.string().trim().max(160).default(''),
  companyWebsite: z.string().trim().max(300).default(''),
  industry: z.string().trim().max(120).default(''),
  headquartersCity: z.string().trim().max(120).default(''),
}).strict().superRefine((val, ctx) => {
  if (val.companyWebsite && !isValidHttpsUrl(val.companyWebsite)) {
    ctx.addIssue({
      code: 'custom',
      message: 'Company website must be a valid https:// URL without embedded credentials.',
      path: ['companyWebsite'],
    });
  }
});

export type UpsertRecruiterProfileInput = z.infer<typeof upsertRecruiterProfileSchema>;

export const reviewRecruiterProfileSchema = z.object({
  verificationStatus: z.enum(RECRUITER_VERIFICATION_STATUSES),
  allowedPostingQuota: z.coerce.number().int().min(0).max(500).optional(),
}).strict();

export type ReviewRecruiterProfileInput = z.infer<typeof reviewRecruiterProfileSchema>;

export const talentDiscoveryQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  skill: z.string().trim().max(80).optional(),
  workMode: z.enum(['onsite', 'remote', 'hybrid']).optional(),
  experienceLevel: z.enum(EXPERIENCE_LEVELS).optional(),
  limit: z.coerce.number().int().min(1).max(60).default(30),
});

export type TalentDiscoveryQuery = z.infer<typeof talentDiscoveryQuerySchema>;

export interface RecruiterProfileRecord {
  id: string;
  userId: string;
  companyName: string;
  companyDomain: string;
  companyWebsite: string;
  industry: string;
  headquartersCity: string;
  verificationStatus: RecruiterVerificationStatus;
  verifiedByUserId: string | null;
  verifiedAt: string | null;
  allowedPostingQuota: number;
  createdAt: string;
  updatedAt: string;
}

export interface DiscoverableTalentSkill {
  skillName: string;
  sourceKind: SkillSourceKind;
  proficiency: string;
}

export interface DiscoverableTalentItem {
  profileId: string;
  userId: string;
  displayName: string;
  headline: string;
  currentCity: string;
  experienceLevel: ExperienceLevel;
  preferredCareerDomain: string;
  workModes: string[];
  preferredJobRoles: string[];
  profileVisibility: 'institution_only' | 'public';
  verifiedSkillCount: number;
  skills: DiscoverableTalentSkill[];
  updatedAt: string;
}

interface RecruiterRow {
  id: string;
  user_id: string;
  company_name: string;
  company_domain: string;
  company_website: string;
  industry: string;
  headquarters_city: string;
  verification_status: RecruiterVerificationStatus;
  verified_by_user_id: string | null;
  verified_at: Date | string | null;
  allowed_posting_quota: number;
  created_at: Date | string;
  updated_at: Date | string;
}

function toIso(value: Date | string | null): string | null {
  if (value === null || value === undefined) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

function mapRecruiterRow(row: RecruiterRow): RecruiterProfileRecord {
  return {
    id: row.id,
    userId: row.user_id,
    companyName: row.company_name,
    companyDomain: row.company_domain,
    companyWebsite: row.company_website,
    industry: row.industry,
    headquartersCity: row.headquarters_city,
    verificationStatus: row.verification_status,
    verifiedByUserId: row.verified_by_user_id,
    verifiedAt: toIso(row.verified_at),
    allowedPostingQuota: Number(row.allowed_posting_quota ?? 5),
    createdAt: toIso(row.created_at)!,
    updatedAt: toIso(row.updated_at)!,
  };
}

export async function getRecruiterProfileForUser(
  userId: string,
): Promise<RecruiterProfileRecord | null> {
  const { rows } = await pool.query<RecruiterRow>(
    `SELECT id, user_id, company_name, company_domain, company_website, industry,
            headquarters_city, verification_status, verified_by_user_id, verified_at,
            allowed_posting_quota, created_at, updated_at
       FROM balatalent_recruiter_profiles
      WHERE user_id = $1 AND removed_at IS NULL
      LIMIT 1`,
    [userId],
  );
  return rows[0] ? mapRecruiterRow(rows[0]) : null;
}

export async function upsertRecruiterProfile(
  userId: string,
  input: UpsertRecruiterProfileInput,
  actor: AuditActor,
): Promise<RecruiterProfileRecord> {
  return runAuditedTransaction(pool, async (client) => {
    const existing = await client.query<{ id: string }>(
      `SELECT id FROM balatalent_recruiter_profiles WHERE user_id = $1 AND removed_at IS NULL LIMIT 1`,
      [userId],
    );

    let saved: RecruiterRow;
    if (existing.rows[0]) {
      const { rows } = await client.query<RecruiterRow>(
        `UPDATE balatalent_recruiter_profiles
            SET company_name = $2,
                company_domain = $3,
                company_website = $4,
                industry = $5,
                headquarters_city = $6,
                updated_at = now()
          WHERE id = $1 AND user_id = $7 AND removed_at IS NULL
        RETURNING id, user_id, company_name, company_domain, company_website, industry,
                  headquarters_city, verification_status, verified_by_user_id, verified_at,
                  allowed_posting_quota, created_at, updated_at`,
        [
          existing.rows[0].id,
          input.companyName,
          input.companyDomain,
          input.companyWebsite,
          input.industry,
          input.headquartersCity,
          userId,
        ],
      );
      saved = rows[0];
    } else {
      const id = `btrec_${randomUUID()}`;
      const { rows } = await client.query<RecruiterRow>(
        `INSERT INTO balatalent_recruiter_profiles
           (id, user_id, company_name, company_domain, company_website, industry, headquarters_city)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id, user_id, company_name, company_domain, company_website, industry,
                   headquarters_city, verification_status, verified_by_user_id, verified_at,
                   allowed_posting_quota, created_at, updated_at`,
        [
          id,
          userId,
          input.companyName,
          input.companyDomain,
          input.companyWebsite,
          input.industry,
          input.headquartersCity,
        ],
      );
      saved = rows[0];
    }

    await recordAuditEvent(client, {
      action: 'balatalent.recruiter_profile_saved',
      actor,
      organizationId: userId,
      resourceId: saved.id,
      metadata: {
        company_name: saved.company_name,
        verification_status: saved.verification_status,
      },
    });
    return mapRecruiterRow(saved);
  });
}

export async function listRecruiterProfilesForAdmin(): Promise<RecruiterProfileRecord[]> {
  const { rows } = await pool.query<RecruiterRow>(
    `SELECT id, user_id, company_name, company_domain, company_website, industry,
            headquarters_city, verification_status, verified_by_user_id, verified_at,
            allowed_posting_quota, created_at, updated_at
       FROM balatalent_recruiter_profiles
      WHERE removed_at IS NULL
      ORDER BY updated_at DESC
      LIMIT 150`,
  );
  return rows.map(mapRecruiterRow);
}

export async function reviewRecruiterProfile(
  profileId: string,
  input: ReviewRecruiterProfileInput,
  actor: AuditActor,
): Promise<RecruiterProfileRecord> {
  return runAuditedTransaction(pool, async (client) => {
    const isVerified = input.verificationStatus === 'verified';
    const reviewerUserId = actor.type === 'user' ? actor.userId : null;
    const { rows } = await client.query<RecruiterRow>(
      `UPDATE balatalent_recruiter_profiles
          SET verification_status = $2,
              allowed_posting_quota = COALESCE($3, allowed_posting_quota),
              verified_by_user_id = CASE WHEN $4 THEN $5 ELSE verified_by_user_id END,
              verified_at = CASE WHEN $4 THEN now() ELSE verified_at END,
              updated_at = now()
        WHERE id = $1 AND removed_at IS NULL
      RETURNING id, user_id, company_name, company_domain, company_website, industry,
                headquarters_city, verification_status, verified_by_user_id, verified_at,
                allowed_posting_quota, created_at, updated_at`,
      [
        profileId,
        input.verificationStatus,
        input.allowedPostingQuota ?? null,
        isVerified,
        reviewerUserId,
      ],
    );
    if (!rows[0]) {
      throw new RecruiterServiceError(404, 'recruiter_profile_not_found', 'Recruiter profile not found.');
    }

    const updated = mapRecruiterRow(rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.recruiter_profile_reviewed',
      actor,
      organizationId: updated.userId,
      resourceId: updated.id,
      metadata: {
        verification_status: updated.verificationStatus,
        allowed_posting_quota: updated.allowedPostingQuota,
      },
    });
    return updated;
  });
}

/**
 * Adult-only (18+) opted-in talent discovery (ADR-002 + Zero Raw PII).
 * Strictly filters to age_band = 'adult_18_plus', recruitment_enabled = true,
 * and profile_visibility IN ('public', 'institution_only').
 */
export async function discoverAdultOptedInTalent(
  scope: { mode: 'institution'; institutionUserId: string } | { mode: 'platform' },
  query: TalentDiscoveryQuery,
): Promise<{
  candidates: DiscoverableTalentItem[];
  totalCount: number;
}> {
  if (scope.mode === 'institution') {
    const recProfile = await getRecruiterProfileForUser(scope.institutionUserId);
    if (!recProfile || recProfile.verificationStatus !== 'verified') {
      throw new RecruiterServiceError(
        403,
        'RECRUITER_NOT_VERIFIED',
        'Recruiter verification required: complete your Recruiter Profile and wait for Super Admin verification before searching opted-in 18+ talent.',
      );
    }
  }

  const params: unknown[] = [];
  const whereClauses: string[] = [
    `p.age_band = 'adult_18_plus'`,
    `p.recruitment_enabled = true`,
    `p.profile_visibility IN ('public', 'institution_only')`,
    `p.removed_at IS NULL`,
  ];

  if (scope.mode === 'institution') {
    params.push(scope.institutionUserId);
    whereClauses.push(`(p.institution_id = $${params.length} OR p.profile_visibility = 'public')`);
  }

  if (query.experienceLevel) {
    params.push(query.experienceLevel);
    whereClauses.push(`o.experience_level = $${params.length}`);
  }

  const { rows: profileRows } = await pool.query<{
    profile_id: string;
    user_id: string;
    headline: string;
    profile_visibility: 'institution_only' | 'public';
    updated_at: Date | string;
    full_name: string | null;
    current_city: string | null;
    experience_level: ExperienceLevel | null;
    preferred_career_domain: string | null;
    work_modes: string[] | null;
    preferred_job_roles: string[] | null;
  }>(
    `SELECT p.id AS profile_id,
            p.user_id,
            p.headline,
            p.profile_visibility,
            p.updated_at,
            o.full_name,
            o.current_city,
            o.experience_level,
            o.preferred_career_domain,
            o.work_modes,
            o.preferred_job_roles
       FROM balatalent_profiles p
       LEFT JOIN balatalent_candidate_onboarding o
         ON o.user_id = p.user_id AND o.removed_at IS NULL
      WHERE ${whereClauses.join(' AND ')}
      ORDER BY p.updated_at DESC
      LIMIT 150`,
    params,
  );

  if (profileRows.length === 0) {
    return { candidates: [], totalCount: 0 };
  }

  const userIds = profileRows.map((r) => r.user_id);
  const { rows: skillRows } = await pool.query<{
    user_id: string;
    skill_name: string;
    source_kind: SkillSourceKind;
    proficiency: string;
  }>(
    `SELECT user_id, skill_name, source_kind, proficiency
       FROM balatalent_candidate_skills
      WHERE user_id = ANY($1::text[]) AND removed_at IS NULL
      ORDER BY CASE source_kind
                 WHEN 'assessment_verified' THEN 1
                 WHEN 'candidate_confirmed' THEN 2
                 WHEN 'explicit' THEN 3
                 ELSE 4
               END,
               updated_at DESC`,
    [userIds],
  );

  const skillsByUser = new Map<string, DiscoverableTalentSkill[]>();
  for (const sr of skillRows) {
    const list = skillsByUser.get(sr.user_id) ?? [];
    list.push({
      skillName: sr.skill_name,
      sourceKind: sr.source_kind,
      proficiency: sr.proficiency,
    });
    skillsByUser.set(sr.user_id, list);
  }

  const qLower = query.q?.trim().toLowerCase() ?? '';
  const skillLower = query.skill?.trim().toLowerCase() ?? '';

  const filtered: DiscoverableTalentItem[] = [];
  for (const row of profileRows) {
    const userSkills = skillsByUser.get(row.user_id) ?? [];
    const workModes = Array.isArray(row.work_modes) ? row.work_modes : [];
    const preferredJobRoles = Array.isArray(row.preferred_job_roles) ? row.preferred_job_roles : [];

    if (query.workMode && !workModes.includes(query.workMode)) continue;
    if (skillLower && !userSkills.some((s) => s.skillName.toLowerCase().includes(skillLower))) {
      continue;
    }

    const displayName = (row.full_name || '').trim() || 'Verified 18+ Candidate';
    const currentCity = (row.current_city || '').trim();
    const preferredCareerDomain = (row.preferred_career_domain || '').trim();

    if (qLower) {
      const hay = [
        displayName,
        row.headline || '',
        currentCity,
        preferredCareerDomain,
        ...preferredJobRoles,
        ...userSkills.map((s) => s.skillName),
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(qLower)) continue;
    }

    const verifiedSkillCount = userSkills.filter((s) => s.sourceKind === 'assessment_verified').length;

    filtered.push({
      profileId: row.profile_id,
      userId: row.user_id,
      displayName,
      headline: row.headline || '',
      currentCity,
      experienceLevel: row.experience_level ?? 'student',
      preferredCareerDomain,
      workModes,
      preferredJobRoles,
      profileVisibility: row.profile_visibility,
      verifiedSkillCount,
      skills: userSkills.slice(0, 15),
      updatedAt: toIso(row.updated_at)!,
    });
  }

  filtered.sort((a, b) => {
    if (b.verifiedSkillCount !== a.verifiedSkillCount) {
      return b.verifiedSkillCount - a.verifiedSkillCount;
    }
    return b.skills.length - a.skills.length;
  });

  return {
    candidates: filtered.slice(0, query.limit),
    totalCount: filtered.length,
  };
}
