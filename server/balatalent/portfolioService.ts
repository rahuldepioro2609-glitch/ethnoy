import { randomBytes, randomUUID } from 'node:crypto';
import {
  type AuditActor,
  recordAuditEvent,
  runAuditedTransaction,
} from '../audit.js';
import { pool } from '../db.js';
import { getOrCreateBalaTalentProfile } from './profileService.js';
import type {
  AgeBand,
  BalaTalentCredentialToken,
  BalaTalentPortfolioProject,
  CreateCredentialTokenInput,
  CreatePortfolioProjectInput,
  CredentialTokenStatus,
  PortfolioProjectStatus,
  ProfileVisibility,
  PublicCredentialVerificationPayload,
  PublicPortfolioProjectCard,
  PublicVerifiedSkillBadge,
  UpdatePortfolioProjectInput,
} from './types.js';

export class PortfolioError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'PortfolioError';
    this.status = status;
    this.code = code;
  }
}

export const CREDENTIAL_CODE_RE = /^BT-CRED-[A-F0-9]{12}$/;
const MAX_ACTIVE_PROJECTS_PER_LEARNER = 50;
const MAX_ACTIVE_TOKENS_PER_LEARNER = 10;

/**
 * Pure helper (ADR-002): public credential sharing is strictly restricted to verified
 * 18+ adult learners who have explicitly set `profileVisibility = 'public'`.
 */
export function isPublicCredentialEligible(profile: {
  ageBand: AgeBand;
  profileVisibility: ProfileVisibility;
}): boolean {
  return profile.ageBand === 'adult_18_plus' && profile.profileVisibility === 'public';
}

/**
 * Pure helper: validates that a portfolio URL is strictly https:// without embedded credentials.
 */
export function sanitizeSafeHttpUrl(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = raw.trim();
  if (trimmed.length === 0) return null;
  if (trimmed.length > 500) {
    throw new PortfolioError(400, 'invalid_portfolio_url', 'URL must be 500 characters or fewer.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new PortfolioError(400, 'invalid_portfolio_url', 'URL is malformed.');
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    throw new PortfolioError(
      400,
      'invalid_portfolio_url',
      'Only https:// URLs without embedded credentials are permitted.',
    );
  }
  return trimmed;
}

export function generateCredentialCode(): string {
  return `BT-CRED-${randomBytes(6).toString('hex').toUpperCase()}`;
}

export function isValidCredentialCode(code: string): boolean {
  return CREDENTIAL_CODE_RE.test(code);
}

export function isCredentialTokenActive(
  token: { status: CredentialTokenStatus; expiresAt: string | null },
  now: Date = new Date(),
): boolean {
  if (token.status !== 'active') return false;
  if (token.expiresAt === null) return true;
  const expiryMs = new Date(token.expiresAt).getTime();
  return Number.isFinite(expiryMs) && expiryMs > now.getTime();
}

export function buildZeroPiiPublicCredentialPayload(input: {
  credentialCode: string;
  label: string;
  issuedAt: string;
  expiresAt: string | null;
  headline: string;
  bio: string;
  verifiedSkills: PublicVerifiedSkillBadge[];
  featuredProjects: PublicPortfolioProjectCard[];
}): PublicCredentialVerificationPayload {
  return {
    credentialCode: input.credentialCode,
    label: input.label,
    verified: true,
    issuedAt: input.issuedAt,
    expiresAt: input.expiresAt,
    profile: {
      headline: input.headline,
      bio: input.bio,
    },
    verifiedSkills: input.verifiedSkills.map((skill) => ({
      skillId: skill.skillId,
      skillName: skill.skillName,
      assessmentTitle: skill.assessmentTitle,
      examCode: skill.examCode,
      scorePct: skill.scorePct,
      verifiedAt: skill.verifiedAt,
    })),
    featuredProjects: input.featuredProjects.map((project) => ({
      slug: project.slug,
      title: project.title,
      summary: project.summary,
      techStack: [...project.techStack],
      repoUrl: project.repoUrl,
      demoUrl: project.demoUrl,
    })),
  };
}

interface PortfolioProjectRow {
  id: string;
  user_id: string;
  institution_id: string | null;
  slug: string;
  title: string;
  summary: string;
  tech_stack: unknown;
  repo_url: string | null;
  demo_url: string | null;
  skill_ids: unknown;
  is_featured: boolean;
  status: PortfolioProjectStatus;
  created_at: Date | string;
  updated_at: Date | string;
}

interface CredentialTokenRow {
  id: string;
  user_id: string;
  institution_id: string | null;
  credential_code: string;
  label: string;
  age_band_snapshot: 'adult_18_plus';
  include_projects: boolean;
  include_verifications: boolean;
  status: CredentialTokenStatus;
  expires_at: Date | string | null;
  revoked_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

function toIso(value: Date | string | null): string | null {
  if (value === null) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

function mapProject(row: PortfolioProjectRow): BalaTalentPortfolioProject {
  return {
    id: row.id,
    userId: row.user_id,
    institutionId: row.institution_id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    techStack: toStringArray(row.tech_stack),
    repoUrl: row.repo_url,
    demoUrl: row.demo_url,
    skillIds: toStringArray(row.skill_ids),
    isFeatured: Boolean(row.is_featured),
    status: row.status,
    createdAt: toIso(row.created_at)!,
    updatedAt: toIso(row.updated_at)!,
  };
}

function mapToken(row: CredentialTokenRow): BalaTalentCredentialToken {
  return {
    id: row.id,
    userId: row.user_id,
    institutionId: row.institution_id,
    credentialCode: row.credential_code,
    label: row.label,
    ageBandSnapshot: row.age_band_snapshot,
    includeProjects: Boolean(row.include_projects),
    includeVerifications: Boolean(row.include_verifications),
    status: row.status,
    expiresAt: toIso(row.expires_at),
    revokedAt: toIso(row.revoked_at),
    createdAt: toIso(row.created_at)!,
    updatedAt: toIso(row.updated_at)!,
  };
}

// ---------------------------------------------------------------------------
// Personal Portfolio Projects (always unlocked for all learners, ADR-002)
// ---------------------------------------------------------------------------

export async function listLearnerPortfolioProjects(
  userId: string,
): Promise<BalaTalentPortfolioProject[]> {
  const res = await pool.query<PortfolioProjectRow>(
    `SELECT id, user_id, institution_id, slug, title, summary, tech_stack,
            repo_url, demo_url, skill_ids, is_featured, status, created_at, updated_at
       FROM balatalent_portfolio_projects
      WHERE user_id = $1 AND removed_at IS NULL
      ORDER BY is_featured DESC, updated_at DESC
      LIMIT 100`,
    [userId],
  );
  return res.rows.map(mapProject);
}

export async function createPortfolioProject(
  userId: string,
  input: CreatePortfolioProjectInput,
  actor: AuditActor,
): Promise<BalaTalentPortfolioProject> {
  const profile = await getOrCreateBalaTalentProfile(userId);
  const safeRepoUrl = sanitizeSafeHttpUrl(input.repoUrl);
  const safeDemoUrl = sanitizeSafeHttpUrl(input.demoUrl);

  return runAuditedTransaction(pool, async (client) => {
    const slugCheck = await client.query<{ id: string }>(
      'SELECT id FROM balatalent_portfolio_projects WHERE user_id = $1 AND slug = $2 LIMIT 1',
      [userId, input.slug],
    );
    if (slugCheck.rows[0]) {
      throw new PortfolioError(
        409,
        'portfolio_project_slug_conflict',
        'You already have a portfolio project with this slug.',
      );
    }

    const countRes = await client.query<{ active_count: string }>(
      `SELECT count(*)::text AS active_count
         FROM balatalent_portfolio_projects
        WHERE user_id = $1 AND status = 'active' AND removed_at IS NULL`,
      [userId],
    );
    if (Number(countRes.rows[0]?.active_count ?? 0) >= MAX_ACTIVE_PROJECTS_PER_LEARNER) {
      throw new PortfolioError(
        400,
        'portfolio_project_limit_reached',
        `You can have at most ${MAX_ACTIVE_PROJECTS_PER_LEARNER} active portfolio projects.`,
      );
    }

    const id = `btpp_${randomUUID()}`;
    const insertedRes = await client.query<PortfolioProjectRow>(
      `INSERT INTO balatalent_portfolio_projects
         (id, user_id, institution_id, slug, title, summary, tech_stack,
          repo_url, demo_url, skill_ids, is_featured, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10::jsonb, $11, 'active')
       RETURNING id, user_id, institution_id, slug, title, summary, tech_stack,
                 repo_url, demo_url, skill_ids, is_featured, status, created_at, updated_at`,
      [
        id,
        userId,
        profile.institutionId,
        input.slug,
        input.title,
        input.summary,
        JSON.stringify(input.techStack),
        safeRepoUrl,
        safeDemoUrl,
        JSON.stringify(input.skillIds),
        input.isFeatured,
      ],
    );

    const project = mapProject(insertedRes.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.portfolio_project_created',
      actor,
      organizationId: profile.institutionId,
      resourceId: project.id,
      metadata: {
        project_slug: project.slug,
        is_featured: project.isFeatured,
      },
    });
    return project;
  });
}

export async function updatePortfolioProject(
  userId: string,
  projectId: string,
  input: UpdatePortfolioProjectInput,
  actor: AuditActor,
): Promise<BalaTalentPortfolioProject> {
  const safeRepoUrl = input.repoUrl !== undefined ? sanitizeSafeHttpUrl(input.repoUrl) : undefined;
  const safeDemoUrl = input.demoUrl !== undefined ? sanitizeSafeHttpUrl(input.demoUrl) : undefined;

  return runAuditedTransaction(pool, async (client) => {
    const existingRes = await client.query<PortfolioProjectRow>(
      `SELECT id, user_id, institution_id, slug, title, summary, tech_stack,
              repo_url, demo_url, skill_ids, is_featured, status, created_at, updated_at
         FROM balatalent_portfolio_projects
        WHERE id = $1 AND user_id = $2 AND removed_at IS NULL
        FOR UPDATE`,
      [projectId, userId],
    );
    const current = existingRes.rows[0];
    if (!current) {
      throw new PortfolioError(404, 'portfolio_project_not_found', 'Portfolio project not found.');
    }
    if (current.status === 'archived') {
      throw new PortfolioError(
        409,
        'portfolio_project_archived',
        'Archived portfolio projects cannot be edited.',
      );
    }

    const changedFields: string[] = [];
    const nextTitle = input.title ?? current.title;
    if (input.title !== undefined && input.title !== current.title) changedFields.push('title');
    const nextSummary = input.summary ?? current.summary;
    if (input.summary !== undefined && input.summary !== current.summary) changedFields.push('summary');
    const nextTechStack = input.techStack ?? toStringArray(current.tech_stack);
    if (input.techStack !== undefined) changedFields.push('tech_stack');
    const nextRepoUrl = safeRepoUrl !== undefined ? safeRepoUrl : current.repo_url;
    if (safeRepoUrl !== undefined && safeRepoUrl !== current.repo_url) changedFields.push('repo_url');
    const nextDemoUrl = safeDemoUrl !== undefined ? safeDemoUrl : current.demo_url;
    if (safeDemoUrl !== undefined && safeDemoUrl !== current.demo_url) changedFields.push('demo_url');
    const nextSkillIds = input.skillIds ?? toStringArray(current.skill_ids);
    if (input.skillIds !== undefined) changedFields.push('skill_ids');
    const nextFeatured = input.isFeatured ?? Boolean(current.is_featured);
    if (input.isFeatured !== undefined && input.isFeatured !== Boolean(current.is_featured)) {
      changedFields.push('is_featured');
    }

    const updatedRes = await client.query<PortfolioProjectRow>(
      `UPDATE balatalent_portfolio_projects
          SET title = $3,
              summary = $4,
              tech_stack = $5::jsonb,
              repo_url = $6,
              demo_url = $7,
              skill_ids = $8::jsonb,
              is_featured = $9,
              updated_at = now()
        WHERE id = $1 AND user_id = $2
      RETURNING id, user_id, institution_id, slug, title, summary, tech_stack,
                repo_url, demo_url, skill_ids, is_featured, status, created_at, updated_at`,
      [
        projectId,
        userId,
        nextTitle,
        nextSummary,
        JSON.stringify(nextTechStack),
        nextRepoUrl,
        nextDemoUrl,
        JSON.stringify(nextSkillIds),
        nextFeatured,
      ],
    );

    const project = mapProject(updatedRes.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.portfolio_project_updated',
      actor,
      organizationId: current.institution_id,
      resourceId: project.id,
      metadata: {
        project_slug: project.slug,
        changed_fields: changedFields.length > 0 ? changedFields : ['none'],
      },
    });
    return project;
  });
}

export async function archivePortfolioProject(
  userId: string,
  projectId: string,
  actor: AuditActor,
): Promise<BalaTalentPortfolioProject> {
  return runAuditedTransaction(pool, async (client) => {
    const existingRes = await client.query<PortfolioProjectRow>(
      `SELECT id, user_id, institution_id, slug, title, summary, tech_stack,
              repo_url, demo_url, skill_ids, is_featured, status, created_at, updated_at
         FROM balatalent_portfolio_projects
        WHERE id = $1 AND user_id = $2 AND removed_at IS NULL
        FOR UPDATE`,
      [projectId, userId],
    );
    const current = existingRes.rows[0];
    if (!current) {
      throw new PortfolioError(404, 'portfolio_project_not_found', 'Portfolio project not found.');
    }
    if (current.status === 'archived') {
      return mapProject(current);
    }

    const updatedRes = await client.query<PortfolioProjectRow>(
      `UPDATE balatalent_portfolio_projects
          SET status = 'archived',
              is_featured = false,
              updated_at = now()
        WHERE id = $1 AND user_id = $2
      RETURNING id, user_id, institution_id, slug, title, summary, tech_stack,
                repo_url, demo_url, skill_ids, is_featured, status, created_at, updated_at`,
      [projectId, userId],
    );

    const project = mapProject(updatedRes.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.portfolio_project_archived',
      actor,
      organizationId: current.institution_id,
      resourceId: project.id,
      metadata: {
        project_slug: project.slug,
      },
    });
    return project;
  });
}

// ---------------------------------------------------------------------------
// Public Credential Share Tokens (strictly 18+ adult + public visibility, ADR-002)
// ---------------------------------------------------------------------------

export async function listLearnerCredentialTokens(
  userId: string,
): Promise<BalaTalentCredentialToken[]> {
  const res = await pool.query<CredentialTokenRow>(
    `SELECT id, user_id, institution_id, credential_code, label, age_band_snapshot,
            include_projects, include_verifications, status, expires_at, revoked_at,
            created_at, updated_at
       FROM balatalent_credential_tokens
      WHERE user_id = $1
      ORDER BY created_at DESC
      LIMIT 50`,
    [userId],
  );
  return res.rows.map(mapToken);
}

export async function createCredentialToken(
  userId: string,
  input: CreateCredentialTokenInput,
  actor: AuditActor,
): Promise<BalaTalentCredentialToken> {
  const profile = await getOrCreateBalaTalentProfile(userId);
  if (!isPublicCredentialEligible(profile)) {
    throw new PortfolioError(
      403,
      'PUBLIC_PORTFOLIO_NOT_ALLOWED',
      'Public credential verification links require a verified 18+ adult profile with Public visibility enabled.',
    );
  }

  return runAuditedTransaction(pool, async (client) => {
    const countRes = await client.query<{ active_count: string }>(
      `SELECT count(*)::text AS active_count
         FROM balatalent_credential_tokens
        WHERE user_id = $1 AND status = 'active'`,
      [userId],
    );
    if (Number(countRes.rows[0]?.active_count ?? 0) >= MAX_ACTIVE_TOKENS_PER_LEARNER) {
      throw new PortfolioError(
        400,
        'credential_token_limit_reached',
        `You can have at most ${MAX_ACTIVE_TOKENS_PER_LEARNER} active credential verification links at a time. Revoke an older link first.`,
      );
    }

    const id = `btct_${randomUUID()}`;
    const credentialCode = generateCredentialCode();
    const expiresAt = input.expiresInDays
      ? new Date(Date.now() + input.expiresInDays * 24 * 60 * 60 * 1000).toISOString()
      : null;

    const insertedRes = await client.query<CredentialTokenRow>(
      `INSERT INTO balatalent_credential_tokens
         (id, user_id, institution_id, credential_code, label, age_band_snapshot,
          include_projects, include_verifications, status, expires_at)
       VALUES ($1, $2, $3, $4, $5, 'adult_18_plus', $6, $7, 'active', $8::timestamptz)
       RETURNING id, user_id, institution_id, credential_code, label, age_band_snapshot,
                 include_projects, include_verifications, status, expires_at, revoked_at,
                 created_at, updated_at`,
      [
        id,
        userId,
        profile.institutionId,
        credentialCode,
        input.label,
        input.includeProjects,
        input.includeVerifications,
        expiresAt,
      ],
    );

    const token = mapToken(insertedRes.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.credential_share_created',
      actor,
      organizationId: profile.institutionId,
      resourceId: token.id,
      metadata: {
        age_band: 'adult_18_plus',
        include_projects: token.includeProjects,
        include_verifications: token.includeVerifications,
      },
    });
    return token;
  });
}

export async function revokeCredentialToken(
  userId: string,
  tokenId: string,
  actor: AuditActor,
): Promise<BalaTalentCredentialToken> {
  return runAuditedTransaction(pool, async (client) => {
    const existingRes = await client.query<CredentialTokenRow>(
      `SELECT id, user_id, institution_id, credential_code, label, age_band_snapshot,
              include_projects, include_verifications, status, expires_at, revoked_at,
              created_at, updated_at
         FROM balatalent_credential_tokens
        WHERE id = $1 AND user_id = $2
        FOR UPDATE`,
      [tokenId, userId],
    );
    const current = existingRes.rows[0];
    if (!current) {
      throw new PortfolioError(404, 'credential_token_not_found', 'Credential link not found.');
    }
    if (current.status === 'revoked') {
      return mapToken(current);
    }

    const updatedRes = await client.query<CredentialTokenRow>(
      `UPDATE balatalent_credential_tokens
          SET status = 'revoked',
              revoked_at = now(),
              updated_at = now()
        WHERE id = $1 AND user_id = $2
      RETURNING id, user_id, institution_id, credential_code, label, age_band_snapshot,
                include_projects, include_verifications, status, expires_at, revoked_at,
                created_at, updated_at`,
      [tokenId, userId],
    );

    const token = mapToken(updatedRes.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.credential_share_revoked',
      actor,
      organizationId: current.institution_id,
      resourceId: token.id,
      metadata: {
        previous_status: current.status,
      },
    });
    return token;
  });
}

// ---------------------------------------------------------------------------
// Anonymous Public Credential Verification (Zero-PII, Live ADR-002 Re-Check)
// ---------------------------------------------------------------------------

export async function verifyPublicCredentialByCode(
  rawCode: string,
): Promise<PublicCredentialVerificationPayload> {
  const normalizedCode = rawCode.trim().toUpperCase();
  if (!isValidCredentialCode(normalizedCode)) {
    throw new PortfolioError(
      404,
      'credential_not_found',
      'Credential link is invalid, expired, revoked, or no longer public.',
    );
  }

  const res = await pool.query<
    CredentialTokenRow & {
      profile_age_band: AgeBand;
      profile_visibility: ProfileVisibility;
      profile_headline: string;
      profile_bio: string;
      profile_removed_at: Date | string | null;
    }
  >(
    `SELECT t.id, t.user_id, t.institution_id, t.credential_code, t.label, t.age_band_snapshot,
            t.include_projects, t.include_verifications, t.status, t.expires_at, t.revoked_at,
            t.created_at, t.updated_at,
            p.age_band AS profile_age_band,
            p.profile_visibility AS profile_visibility,
            p.headline AS profile_headline,
            p.bio AS profile_bio,
            p.removed_at AS profile_removed_at
       FROM balatalent_credential_tokens t
       JOIN balatalent_profiles p ON p.user_id = t.user_id
      WHERE t.credential_code = $1
      LIMIT 1`,
    [normalizedCode],
  );

  const row = res.rows[0];
  if (!row) {
    throw new PortfolioError(
      404,
      'credential_not_found',
      'Credential link is invalid, expired, revoked, or no longer public.',
    );
  }

  const token = mapToken(row);
  const liveEligible = row.profile_removed_at === null && isPublicCredentialEligible({
    ageBand: row.profile_age_band,
    profileVisibility: row.profile_visibility,
  });

  if (!isCredentialTokenActive(token) || !liveEligible) {
    throw new PortfolioError(
      404,
      'credential_not_found',
      'Credential link is invalid, expired, revoked, or no longer public.',
    );
  }

  let verifiedSkills: PublicVerifiedSkillBadge[] = [];
  if (token.includeVerifications) {
    const skillsRes = await pool.query<{
      skill_id: string;
      skill_name: string;
      assessment_title: string;
      exam_code: string;
      score_pct: number;
      verified_at: Date | string;
    }>(
      `SELECT v.skill_id, s.name AS skill_name, a.title AS assessment_title,
              v.exam_code, v.score_pct, v.verified_at
         FROM balatalent_skill_verifications v
         JOIN balatalent_skills s ON s.id = v.skill_id
         JOIN balatalent_skill_assessments a ON a.id = v.assessment_id
        WHERE v.user_id = $1 AND v.status = 'verified' AND v.passed = true
        ORDER BY v.verified_at DESC
        LIMIT 50`,
      [token.userId],
    );
    verifiedSkills = skillsRes.rows.map((skillRow) => ({
      skillId: skillRow.skill_id,
      skillName: skillRow.skill_name,
      assessmentTitle: skillRow.assessment_title,
      examCode: skillRow.exam_code,
      scorePct: Number(skillRow.score_pct),
      verifiedAt: toIso(skillRow.verified_at)!,
    }));
  }

  let featuredProjects: PublicPortfolioProjectCard[] = [];
  if (token.includeProjects) {
    const projectsRes = await pool.query<{
      slug: string;
      title: string;
      summary: string;
      tech_stack: unknown;
      repo_url: string | null;
      demo_url: string | null;
    }>(
      `SELECT slug, title, summary, tech_stack, repo_url, demo_url
         FROM balatalent_portfolio_projects
        WHERE user_id = $1 AND status = 'active' AND removed_at IS NULL AND is_featured = true
        ORDER BY updated_at DESC
        LIMIT 20`,
      [token.userId],
    );
    featuredProjects = projectsRes.rows.map((projRow) => ({
      slug: projRow.slug,
      title: projRow.title,
      summary: projRow.summary,
      techStack: toStringArray(projRow.tech_stack),
      repoUrl: projRow.repo_url,
      demoUrl: projRow.demo_url,
    }));
  }

  return buildZeroPiiPublicCredentialPayload({
    credentialCode: token.credentialCode,
    label: token.label,
    issuedAt: token.createdAt,
    expiresAt: token.expiresAt,
    headline: row.profile_headline,
    bio: row.profile_bio,
    verifiedSkills,
    featuredProjects,
  });
}
