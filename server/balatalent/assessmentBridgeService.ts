import { randomUUID } from 'node:crypto';
import {
  type AuditActor,
  recordAuditEvent,
  runAuditedTransaction,
} from '../audit.js';
import { pool } from '../db.js';
import { isValidStoredScore } from '../onlineExamFinalization.js';
import type { AuthoringScope } from './authoringService.js';
import { getOrCreateBalaTalentProfile } from './profileService.js';
import type {
  AssessmentBridgeStatus,
  BalaTalentSkillAssessment,
  BalaTalentSkillVerification,
  CreateSkillAssessmentInput,
  SkillVerificationStatus,
  UpdateSkillAssessmentInput,
} from './types.js';

export class AssessmentBridgeError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'AssessmentBridgeError';
    this.status = status;
    this.code = code;
  }
}

export interface ExtractedExamScore {
  scorePct: number;
  totalScore: number;
  maxScore: number;
}

/**
 * Pure helper: validates and extracts a verified score from Eltnoy's
 * `online_exam_attempts.score` JSONB using `isValidStoredScore`.
 * Returns null if the score payload is missing, malformed, or out of range.
 */
export function extractVerifiedExamScore(scoreJson: unknown): ExtractedExamScore | null {
  if (!isValidStoredScore(scoreJson)) return null;
  const rawPct = Number(scoreJson.percentage);
  const totalScore = Number(scoreJson.totalScore);
  const maxScore = Number(scoreJson.maxScore);
  if (!Number.isFinite(rawPct) || !Number.isFinite(totalScore) || !Number.isFinite(maxScore)) {
    return null;
  }
  const clampedPct = Math.max(0, Math.min(100, Math.round(rawPct)));
  return {
    scorePct: clampedPct,
    totalScore: Math.round(totalScore * 100) / 100,
    maxScore: Math.round(maxScore * 100) / 100,
  };
}

export function evaluatePassingStatus(scorePct: number, passingPercentage: number): boolean {
  if (!Number.isFinite(scorePct) || !Number.isFinite(passingPercentage)) return false;
  return scorePct >= passingPercentage;
}

const VALID_ASSESSMENT_TRANSITIONS: Readonly<Record<AssessmentBridgeStatus, readonly AssessmentBridgeStatus[]>> = Object.freeze({
  draft: ['published', 'archived'],
  published: ['archived'],
  archived: ['draft'],
});

export function isValidAssessmentStatusTransition(
  current: AssessmentBridgeStatus,
  next: AssessmentBridgeStatus,
): boolean {
  if (current === next) return true;
  return VALID_ASSESSMENT_TRANSITIONS[current].includes(next);
}

interface AssessmentRow {
  id: string;
  slug: string;
  institution_id: string | null;
  skill_id: string;
  skill_name?: string;
  skill_slug?: string;
  path_id: string | null;
  exam_code: string;
  title: string;
  description: string;
  passing_percentage: number;
  status: AssessmentBridgeStatus;
  youth_safe: boolean;
  published_at: Date | string | null;
  created_by_user_id: string;
  created_at: Date | string;
  updated_at: Date | string;
}

interface VerificationRow {
  id: string;
  user_id: string;
  assessment_id: string;
  assessment_slug?: string;
  assessment_title?: string;
  skill_id: string;
  skill_name?: string;
  institution_id: string | null;
  exam_code: string;
  attempt_id: string;
  score_pct: number;
  total_score: string | number;
  max_score: string | number;
  passing_percentage_snapshot: number;
  passed: boolean;
  status: SkillVerificationStatus;
  verified_at: Date | string;
  revoked_at: Date | string | null;
  revoked_by_user_id: string | null;
  revoke_reason: string;
  created_at: Date | string;
  updated_at: Date | string;
}

function toIso(value: Date | string | null): string | null {
  if (value === null) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

function mapAssessment(row: AssessmentRow): BalaTalentSkillAssessment {
  const mapped: BalaTalentSkillAssessment = {
    id: row.id,
    slug: row.slug,
    institutionId: row.institution_id,
    skillId: row.skill_id,
    pathId: row.path_id,
    examCode: row.exam_code,
    title: row.title,
    description: row.description,
    passingPercentage: Number(row.passing_percentage),
    status: row.status,
    youthSafe: Boolean(row.youth_safe),
    publishedAt: toIso(row.published_at),
    createdByUserId: row.created_by_user_id,
    createdAt: toIso(row.created_at)!,
    updatedAt: toIso(row.updated_at)!,
  };
  if (row.skill_name !== undefined) mapped.skillName = row.skill_name;
  if (row.skill_slug !== undefined) mapped.skillSlug = row.skill_slug;
  return mapped;
}

function mapVerification(row: VerificationRow): BalaTalentSkillVerification {
  const mapped: BalaTalentSkillVerification = {
    id: row.id,
    userId: row.user_id,
    assessmentId: row.assessment_id,
    skillId: row.skill_id,
    institutionId: row.institution_id,
    examCode: row.exam_code,
    attemptId: row.attempt_id,
    scorePct: Number(row.score_pct),
    totalScore: Number(row.total_score),
    maxScore: Number(row.max_score),
    passingPercentageSnapshot: Number(row.passing_percentage_snapshot),
    passed: Boolean(row.passed),
    status: row.status,
    verifiedAt: toIso(row.verified_at)!,
    revokedAt: toIso(row.revoked_at),
    revokedByUserId: row.revoked_by_user_id,
    revokeReason: row.revoke_reason,
    createdAt: toIso(row.created_at)!,
    updatedAt: toIso(row.updated_at)!,
  };
  if (row.assessment_slug !== undefined) mapped.assessmentSlug = row.assessment_slug;
  if (row.assessment_title !== undefined) mapped.assessmentTitle = row.assessment_title;
  if (row.skill_name !== undefined) mapped.skillName = row.skill_name;
  return mapped;
}

function scopeInstitutionId(scope: AuthoringScope): string | null {
  return scope.kind === 'institution' ? scope.institutionId : null;
}

function scopeWhereClause(scope: AuthoringScope, paramIndex: number): { sql: string; values: unknown[] } {
  if (scope.kind === 'institution') {
    return { sql: `a.institution_id = $${paramIndex}`, values: [scope.institutionId] };
  }
  return { sql: 'a.institution_id IS NULL', values: [] };
}

// ---------------------------------------------------------------------------
// Learner (Exam surface — always unlocked regardless of age_band, ADR-002)
// ---------------------------------------------------------------------------

export interface LearnerSkillAssessmentItem extends BalaTalentSkillAssessment {
  attemptStatus: 'not_started' | 'in_progress' | 'submitted';
  attemptScorePct: number | null;
  verificationStatus: SkillVerificationStatus | null;
  verifiedAt: string | null;
}

export async function listPublishedSkillAssessments(
  userId: string,
): Promise<LearnerSkillAssessmentItem[]> {
  const profile = await getOrCreateBalaTalentProfile(userId);
  const res = await pool.query<
    AssessmentRow & {
      attempt_id: string | null;
      attempt_submitted_at: Date | string | null;
      attempt_score: unknown;
      verification_status: SkillVerificationStatus | null;
      verified_at: Date | string | null;
    }
  >(
    `SELECT a.id, a.slug, a.institution_id, a.skill_id, a.path_id, a.exam_code,
            a.title, a.description, a.passing_percentage, a.status, a.youth_safe,
            a.published_at, a.created_by_user_id, a.created_at, a.updated_at,
            s.name AS skill_name, s.slug AS skill_slug,
            att.id AS attempt_id, att.submitted_at AS attempt_submitted_at, att.score AS attempt_score,
            v.status AS verification_status, v.verified_at
       FROM balatalent_skill_assessments a
       JOIN balatalent_skills s ON s.id = a.skill_id
       LEFT JOIN online_exam_attempts att
         ON att.user_id = $1 AND att.exam_code = a.exam_code
       LEFT JOIN balatalent_skill_verifications v
         ON v.user_id = $1 AND v.assessment_id = a.id
      WHERE a.status = 'published'
        AND a.removed_at IS NULL
        AND (a.institution_id IS NULL OR ($2::text IS NOT NULL AND a.institution_id = $2::text))
      ORDER BY a.published_at DESC NULLS LAST, a.updated_at DESC
      LIMIT 100`,
    [userId, profile.institutionId],
  );

  return res.rows.map((row) => {
    const attemptStatus: LearnerSkillAssessmentItem['attemptStatus'] = !row.attempt_id
      ? 'not_started'
      : row.attempt_submitted_at
        ? 'submitted'
        : 'in_progress';
    const extracted = row.attempt_submitted_at ? extractVerifiedExamScore(row.attempt_score) : null;
    return {
      ...mapAssessment(row),
      attemptStatus,
      attemptScorePct: extracted ? extracted.scorePct : null,
      verificationStatus: row.verification_status ?? null,
      verifiedAt: toIso(row.verified_at),
    };
  });
}

export async function listLearnerSkillVerifications(
  userId: string,
): Promise<BalaTalentSkillVerification[]> {
  const res = await pool.query<VerificationRow>(
    `SELECT v.id, v.user_id, v.assessment_id, v.skill_id, v.institution_id, v.exam_code,
            v.attempt_id, v.score_pct, v.total_score, v.max_score, v.passing_percentage_snapshot,
            v.passed, v.status, v.verified_at, v.revoked_at, v.revoked_by_user_id,
            v.revoke_reason, v.created_at, v.updated_at,
            a.slug AS assessment_slug, a.title AS assessment_title, s.name AS skill_name
       FROM balatalent_skill_verifications v
       JOIN balatalent_skill_assessments a ON a.id = v.assessment_id
       JOIN balatalent_skills s ON s.id = v.skill_id
      WHERE v.user_id = $1
      ORDER BY v.verified_at DESC
      LIMIT 100`,
    [userId],
  );
  return res.rows.map(mapVerification);
}

export async function claimSkillVerificationFromAttempt(
  userId: string,
  assessmentId: string,
  actor: AuditActor,
): Promise<{ verification: BalaTalentSkillVerification; alreadyVerified: boolean }> {
  const profile = await getOrCreateBalaTalentProfile(userId);
  return runAuditedTransaction(pool, async (client) => {
    const assessmentRes = await client.query<AssessmentRow>(
      `SELECT a.id, a.slug, a.institution_id, a.skill_id, a.path_id, a.exam_code,
              a.title, a.description, a.passing_percentage, a.status, a.youth_safe,
              a.published_at, a.created_by_user_id, a.created_at, a.updated_at,
              s.name AS skill_name, s.slug AS skill_slug
         FROM balatalent_skill_assessments a
         JOIN balatalent_skills s ON s.id = a.skill_id
        WHERE a.id = $1
          AND a.status = 'published'
          AND a.removed_at IS NULL
          AND (a.institution_id IS NULL OR ($2::text IS NOT NULL AND a.institution_id = $2::text))
        LIMIT 1`,
      [assessmentId, profile.institutionId],
    );
    const assessment = assessmentRes.rows[0];
    if (!assessment) {
      throw new AssessmentBridgeError(
        404,
        'skill_assessment_not_found',
        'Skill assessment not found or not currently published.',
      );
    }

    const existingVerRes = await client.query<VerificationRow>(
      `SELECT v.id, v.user_id, v.assessment_id, v.skill_id, v.institution_id, v.exam_code,
              v.attempt_id, v.score_pct, v.total_score, v.max_score, v.passing_percentage_snapshot,
              v.passed, v.status, v.verified_at, v.revoked_at, v.revoked_by_user_id,
              v.revoke_reason, v.created_at, v.updated_at
         FROM balatalent_skill_verifications v
        WHERE v.user_id = $1 AND v.assessment_id = $2
        LIMIT 1`,
      [userId, assessmentId],
    );
    if (existingVerRes.rows[0]) {
      return {
        verification: mapVerification({
          ...existingVerRes.rows[0],
          assessment_slug: assessment.slug,
          assessment_title: assessment.title,
          skill_name: assessment.skill_name,
        }),
        alreadyVerified: true,
      };
    }

    const attemptRes = await client.query<{
      id: string;
      submitted_at: Date | string | null;
      score: unknown;
    }>(
      `SELECT id, submitted_at, score
         FROM online_exam_attempts
        WHERE user_id = $1 AND exam_code = $2
        LIMIT 1`,
      [userId, assessment.exam_code],
    );
    const attempt = attemptRes.rows[0];
    if (!attempt) {
      throw new AssessmentBridgeError(
        404,
        'attempt_not_found',
        `No CBT attempt found for exam code ${assessment.exam_code}. Complete the exam first.`,
      );
    }
    if (!attempt.submitted_at) {
      throw new AssessmentBridgeError(
        409,
        'attempt_not_finalized',
        'Your CBT attempt has not been submitted and finalized yet.',
      );
    }

    const extracted = extractVerifiedExamScore(attempt.score);
    if (!extracted) {
      throw new AssessmentBridgeError(
        409,
        'attempt_score_invalid',
        'Your submitted CBT attempt does not have a valid finalized score.',
      );
    }

    const passed = evaluatePassingStatus(extracted.scorePct, Number(assessment.passing_percentage));
    if (!passed) {
      throw new AssessmentBridgeError(
        422,
        'assessment_score_below_passing',
        `Score ${extracted.scorePct}% is below the required passing threshold of ${assessment.passing_percentage}%.`,
      );
    }

    const id = `btsv_${randomUUID()}`;
    const insertedRes = await client.query<VerificationRow>(
      `INSERT INTO balatalent_skill_verifications
         (id, user_id, assessment_id, skill_id, institution_id, exam_code, attempt_id,
          score_pct, total_score, max_score, passing_percentage_snapshot, passed, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, true, 'verified')
       RETURNING id, user_id, assessment_id, skill_id, institution_id, exam_code,
                 attempt_id, score_pct, total_score, max_score, passing_percentage_snapshot,
                 passed, status, verified_at, revoked_at, revoked_by_user_id,
                 revoke_reason, created_at, updated_at`,
      [
        id,
        userId,
        assessment.id,
        assessment.skill_id,
        assessment.institution_id,
        assessment.exam_code,
        attempt.id,
        extracted.scorePct,
        extracted.totalScore,
        extracted.maxScore,
        Number(assessment.passing_percentage),
      ],
    );

    const verification = mapVerification({
      ...insertedRes.rows[0],
      assessment_slug: assessment.slug,
      assessment_title: assessment.title,
      skill_name: assessment.skill_name,
    });

    await recordAuditEvent(client, {
      action: 'balatalent.skill_verification_claimed',
      actor,
      organizationId: assessment.institution_id,
      resourceId: verification.id,
      metadata: {
        assessment_slug: assessment.slug,
        exam_code: assessment.exam_code,
        score_pct: verification.scorePct,
        qualified: true,
      },
    });

    return { verification, alreadyVerified: false };
  });
}

// ---------------------------------------------------------------------------
// Institution & Super Admin Assessment Bridge Management
// ---------------------------------------------------------------------------

async function assertExamCodeExists(
  client: { query(text: string, values?: unknown[]): Promise<{ rows: unknown[] }> },
  examCode: string,
): Promise<void> {
  const res = await client.query(
    `SELECT 1 FROM exams WHERE code = $1
     UNION ALL
     SELECT 1 FROM online_exam_questions WHERE exam_code = $1
     LIMIT 1`,
    [examCode],
  );
  if (res.rows.length === 0) {
    throw new AssessmentBridgeError(
      400,
      'exam_code_not_found',
      `No existing Eltnoy exam or CBT question bank found for exam code "${examCode}".`,
    );
  }
}

export async function listManagedSkillAssessments(
  scope: AuthoringScope,
): Promise<BalaTalentSkillAssessment[]> {
  const clause = scopeWhereClause(scope, 1);
  const res = await pool.query<AssessmentRow>(
    `SELECT a.id, a.slug, a.institution_id, a.skill_id, a.path_id, a.exam_code,
            a.title, a.description, a.passing_percentage, a.status, a.youth_safe,
            a.published_at, a.created_by_user_id, a.created_at, a.updated_at,
            s.name AS skill_name, s.slug AS skill_slug
       FROM balatalent_skill_assessments a
       JOIN balatalent_skills s ON s.id = a.skill_id
      WHERE ${clause.sql} AND a.removed_at IS NULL
      ORDER BY a.updated_at DESC
      LIMIT 100`,
    clause.values,
  );
  return res.rows.map(mapAssessment);
}

export async function createManagedSkillAssessment(
  scope: AuthoringScope,
  input: CreateSkillAssessmentInput,
  creatorUserId: string,
  actor: AuditActor,
): Promise<BalaTalentSkillAssessment> {
  const instId = scopeInstitutionId(scope);
  return runAuditedTransaction(pool, async (client) => {
    const slugCheck = await client.query<{ id: string }>(
      'SELECT id FROM balatalent_skill_assessments WHERE slug = $1 LIMIT 1',
      [input.slug],
    );
    if (slugCheck.rows[0]) {
      throw new AssessmentBridgeError(
        409,
        'skill_assessment_slug_conflict',
        'A skill assessment with this slug already exists.',
      );
    }

    const skillRes = await client.query<{ id: string; name: string; slug: string }>(
      'SELECT id, name, slug FROM balatalent_skills WHERE id = $1 AND removed_at IS NULL LIMIT 1',
      [input.skillId],
    );
    const skill = skillRes.rows[0];
    if (!skill) {
      throw new AssessmentBridgeError(400, 'skill_not_found', 'Referenced skill does not exist.');
    }

    if (input.pathId) {
      const pathRes = await client.query<{ id: string }>(
        'SELECT id FROM balatalent_learning_paths WHERE id = $1 AND removed_at IS NULL LIMIT 1',
        [input.pathId],
      );
      if (!pathRes.rows[0]) {
        throw new AssessmentBridgeError(400, 'learning_path_not_found', 'Referenced learning path does not exist.');
      }
    }

    await assertExamCodeExists(client, input.examCode);

    const id = `btsa_${randomUUID()}`;
    const insertedRes = await client.query<AssessmentRow>(
      `INSERT INTO balatalent_skill_assessments
         (id, slug, institution_id, skill_id, path_id, exam_code, title, description,
          passing_percentage, status, youth_safe, created_by_user_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'draft', $10, $11)
       RETURNING id, slug, institution_id, skill_id, path_id, exam_code, title, description,
                 passing_percentage, status, youth_safe, published_at, created_by_user_id,
                 created_at, updated_at`,
      [
        id,
        input.slug,
        instId,
        input.skillId,
        input.pathId ?? null,
        input.examCode,
        input.title,
        input.description,
        input.passingPercentage,
        input.youthSafe,
        creatorUserId,
      ],
    );

    const assessment = mapAssessment({
      ...insertedRes.rows[0],
      skill_name: skill.name,
      skill_slug: skill.slug,
    });

    await recordAuditEvent(client, {
      action: 'balatalent.skill_assessment_created',
      actor,
      organizationId: instId,
      resourceId: assessment.id,
      metadata: {
        assessment_slug: assessment.slug,
        exam_code: assessment.examCode,
        scope: scope.kind,
      },
    });
    return assessment;
  });
}

export async function updateManagedSkillAssessment(
  scope: AuthoringScope,
  assessmentId: string,
  input: UpdateSkillAssessmentInput,
  actor: AuditActor,
): Promise<BalaTalentSkillAssessment> {
  const instId = scopeInstitutionId(scope);
  return runAuditedTransaction(pool, async (client) => {
    const clause = scopeWhereClause(scope, 2);
    const existingRes = await client.query<AssessmentRow>(
      `SELECT a.id, a.slug, a.institution_id, a.skill_id, a.path_id, a.exam_code,
              a.title, a.description, a.passing_percentage, a.status, a.youth_safe,
              a.published_at, a.created_by_user_id, a.created_at, a.updated_at
         FROM balatalent_skill_assessments a
        WHERE a.id = $1 AND ${clause.sql} AND a.removed_at IS NULL
        FOR UPDATE`,
      [assessmentId, ...clause.values],
    );
    const current = existingRes.rows[0];
    if (!current) {
      throw new AssessmentBridgeError(
        404,
        'skill_assessment_not_found',
        'Skill assessment not found in your scope.',
      );
    }

    const changedFields: string[] = [];
    const nextSkillId = input.skillId ?? current.skill_id;
    if (input.skillId !== undefined && input.skillId !== current.skill_id) {
      const skillRes = await client.query<{ id: string }>(
        'SELECT id FROM balatalent_skills WHERE id = $1 AND removed_at IS NULL LIMIT 1',
        [input.skillId],
      );
      if (!skillRes.rows[0]) {
        throw new AssessmentBridgeError(400, 'skill_not_found', 'Referenced skill does not exist.');
      }
      changedFields.push('skill_id');
    }

    const nextPathId = input.pathId !== undefined ? input.pathId : current.path_id;
    if (input.pathId !== undefined && input.pathId !== current.path_id) {
      if (input.pathId !== null) {
        const pathRes = await client.query<{ id: string }>(
          'SELECT id FROM balatalent_learning_paths WHERE id = $1 AND removed_at IS NULL LIMIT 1',
          [input.pathId],
        );
        if (!pathRes.rows[0]) {
          throw new AssessmentBridgeError(400, 'learning_path_not_found', 'Referenced learning path does not exist.');
        }
      }
      changedFields.push('path_id');
    }

    const nextExamCode = input.examCode ?? current.exam_code;
    if (input.examCode !== undefined && input.examCode !== current.exam_code) {
      await assertExamCodeExists(client, input.examCode);
      changedFields.push('exam_code');
    }

    const nextTitle = input.title ?? current.title;
    if (input.title !== undefined && input.title !== current.title) changedFields.push('title');
    const nextDesc = input.description ?? current.description;
    if (input.description !== undefined && input.description !== current.description) changedFields.push('description');
    const nextPassing = input.passingPercentage ?? Number(current.passing_percentage);
    if (input.passingPercentage !== undefined && input.passingPercentage !== Number(current.passing_percentage)) {
      changedFields.push('passing_percentage');
    }
    const nextYouthSafe = input.youthSafe ?? Boolean(current.youth_safe);
    if (input.youthSafe !== undefined && input.youthSafe !== Boolean(current.youth_safe)) {
      changedFields.push('youth_safe');
    }

    const updatedRes = await client.query<AssessmentRow>(
      `UPDATE balatalent_skill_assessments
          SET skill_id = $2,
              path_id = $3,
              exam_code = $4,
              title = $5,
              description = $6,
              passing_percentage = $7,
              youth_safe = $8,
              updated_at = now()
        WHERE id = $1
      RETURNING id, slug, institution_id, skill_id, path_id, exam_code, title, description,
                passing_percentage, status, youth_safe, published_at, created_by_user_id,
                created_at, updated_at`,
      [assessmentId, nextSkillId, nextPathId, nextExamCode, nextTitle, nextDesc, nextPassing, nextYouthSafe],
    );

    const assessment = mapAssessment(updatedRes.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.skill_assessment_updated',
      actor,
      organizationId: instId,
      resourceId: assessment.id,
      metadata: {
        assessment_slug: assessment.slug,
        changed_fields: changedFields.length > 0 ? changedFields : ['none'],
      },
    });
    return assessment;
  });
}

export async function transitionManagedSkillAssessmentStatus(
  scope: AuthoringScope,
  assessmentId: string,
  nextStatus: AssessmentBridgeStatus,
  actor: AuditActor,
): Promise<BalaTalentSkillAssessment> {
  const instId = scopeInstitutionId(scope);
  return runAuditedTransaction(pool, async (client) => {
    const clause = scopeWhereClause(scope, 2);
    const existingRes = await client.query<AssessmentRow>(
      `SELECT a.id, a.slug, a.institution_id, a.skill_id, a.path_id, a.exam_code,
              a.title, a.description, a.passing_percentage, a.status, a.youth_safe,
              a.published_at, a.created_by_user_id, a.created_at, a.updated_at
         FROM balatalent_skill_assessments a
        WHERE a.id = $1 AND ${clause.sql} AND a.removed_at IS NULL
        FOR UPDATE`,
      [assessmentId, ...clause.values],
    );
    const current = existingRes.rows[0];
    if (!current) {
      throw new AssessmentBridgeError(
        404,
        'skill_assessment_not_found',
        'Skill assessment not found in your scope.',
      );
    }
    if (!isValidAssessmentStatusTransition(current.status, nextStatus)) {
      throw new AssessmentBridgeError(
        400,
        'invalid_assessment_status_transition',
        `Cannot transition skill assessment from ${current.status} to ${nextStatus}.`,
      );
    }

    const updatedRes = await client.query<AssessmentRow>(
      `UPDATE balatalent_skill_assessments
          SET status = $2,
              published_at = CASE WHEN $2 = 'published' AND published_at IS NULL THEN now() ELSE published_at END,
              updated_at = now()
        WHERE id = $1
      RETURNING id, slug, institution_id, skill_id, path_id, exam_code, title, description,
                passing_percentage, status, youth_safe, published_at, created_by_user_id,
                created_at, updated_at`,
      [assessmentId, nextStatus],
    );
    const assessment = mapAssessment(updatedRes.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.skill_assessment_status_changed',
      actor,
      organizationId: instId,
      resourceId: assessment.id,
      metadata: {
        assessment_slug: assessment.slug,
        previous_status: current.status,
        new_status: nextStatus,
      },
    });
    return assessment;
  });
}
