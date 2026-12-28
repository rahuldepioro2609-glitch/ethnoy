import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { type AuditActor, recordAuditEvent, runAuditedTransaction } from '../audit.js';
import { pool } from '../db.js';
import type { AuthoringScope } from './authoringService.js';
import type {
  BalaTalentChallengeTestCase,
  BalaTalentCodeSubmission,
  BalaTalentCodingChallenge,
  CodingLanguage,
  CreateChallengeTestCaseInput,
  CreateCodeSubmissionInput,
  CreateCodingChallengeInput,
  PathStatus,
  SkillLevel,
  SubmissionStatus,
  UpdateCodingChallengeInput,
} from './types.js';

export const EXECUTION_BACKEND_PENDING = 'pending_sandbox_provisioning';

export class CodingResourceError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'CodingResourceError';
    this.status = status;
    this.code = code;
  }
}

export function canPublishCodingChallenge(
  activeTestCaseCount: number,
  nextStatus: PathStatus,
): { allowed: boolean; reason?: string } {
  if (nextStatus === 'published' && activeTestCaseCount < 1) {
    return {
      allowed: false,
      reason: 'A coding challenge must have at least one active test case before it can be published.',
    };
  }
  return { allowed: true };
}

export function isLanguageAllowedForChallenge(
  language: CodingLanguage,
  allowedLanguages: readonly CodingLanguage[],
): boolean {
  return allowedLanguages.includes(language);
}

interface ChallengeRow {
  id: string;
  slug: string;
  title: string;
  statement: string;
  difficulty: SkillLevel;
  allowed_languages: CodingLanguage[] | string;
  starter_code_json: Record<string, string> | string;
  time_limit_ms: number;
  memory_limit_mb: number;
  skill_id: string | null;
  institution_id: string | null;
  status: PathStatus;
  youth_safe: boolean;
  sample_case_count?: string | number;
  published_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface TestCaseRow {
  id: string;
  challenge_id: string;
  position: number;
  input_text: string;
  expected_output: string;
  is_sample: boolean;
  weight: number;
  created_at: Date | string;
  updated_at: Date | string;
}

interface SubmissionRow {
  id: string;
  user_id: string;
  challenge_id: string;
  institution_id: string | null;
  language: CodingLanguage;
  source_code: string;
  status: SubmissionStatus;
  execution_backend: string;
  passed_cases: number;
  total_cases: number;
  runtime_ms: number | null;
  result_summary_json: Record<string, unknown> | string;
  job_id: string | null;
  submitted_at: Date | string;
  completed_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

function toIso(value: Date | string | null): string | null {
  if (value === null) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

function mapChallenge(row: ChallengeRow): BalaTalentCodingChallenge {
  const allowedLanguages = Array.isArray(row.allowed_languages)
    ? row.allowed_languages
    : (JSON.parse(row.allowed_languages || '[]') as CodingLanguage[]);
  const starterCode = typeof row.starter_code_json === 'string'
    ? (JSON.parse(row.starter_code_json || '{}') as Record<string, string>)
    : (row.starter_code_json ?? {});
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    statement: row.statement,
    difficulty: row.difficulty,
    allowedLanguages,
    starterCode,
    timeLimitMs: row.time_limit_ms,
    memoryLimitMb: row.memory_limit_mb,
    skillId: row.skill_id,
    institutionId: row.institution_id,
    status: row.status,
    youthSafe: row.youth_safe,
    ...(row.sample_case_count !== undefined ? { sampleCaseCount: Number(row.sample_case_count) } : {}),
    publishedAt: toIso(row.published_at),
    createdAt: toIso(row.created_at)!,
    updatedAt: toIso(row.updated_at)!,
  };
}

function mapTestCase(row: TestCaseRow): BalaTalentChallengeTestCase {
  return {
    id: row.id,
    challengeId: row.challenge_id,
    position: row.position,
    inputText: row.input_text,
    expectedOutput: row.expected_output,
    isSample: row.is_sample,
    weight: row.weight,
    createdAt: toIso(row.created_at)!,
    updatedAt: toIso(row.updated_at)!,
  };
}

function mapSubmission(row: SubmissionRow): BalaTalentCodeSubmission {
  const resultSummary = typeof row.result_summary_json === 'string'
    ? (JSON.parse(row.result_summary_json || '{}') as Record<string, unknown>)
    : (row.result_summary_json ?? {});
  return {
    id: row.id,
    userId: row.user_id,
    challengeId: row.challenge_id,
    institutionId: row.institution_id,
    language: row.language,
    sourceCode: row.source_code,
    status: row.status,
    executionBackend: row.execution_backend,
    passedCases: row.passed_cases,
    totalCases: row.total_cases,
    runtimeMs: row.runtime_ms,
    resultSummary,
    jobId: row.job_id,
    submittedAt: toIso(row.submitted_at)!,
    completedAt: toIso(row.completed_at),
    createdAt: toIso(row.created_at)!,
    updatedAt: toIso(row.updated_at)!,
  };
}

function isPgUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: string }).code === '23505';
}

async function resolveLearnerInstitutionId(userId: string, client?: PoolClient): Promise<string | null> {
  const runner = client ?? pool;
  const result = await runner.query<{ institution_id: string | null }>(
    `SELECT institution_id FROM balatalent_profiles WHERE user_id = $1 AND removed_at IS NULL LIMIT 1`,
    [userId],
  );
  return result.rows[0]?.institution_id ?? null;
}

function scopeWhereClause(scope: AuthoringScope, startIndex: number): { sql: string; values: unknown[] } {
  if (scope.kind === 'institution') {
    return { sql: `institution_id = $${startIndex}`, values: [scope.institutionId] };
  }
  return { sql: 'institution_id IS NULL', values: [] };
}

// ---------------------------------------------------------------------------
// Learner (Exam surface) flows — always unlocked regardless of age_band
// ---------------------------------------------------------------------------

export async function listPublishedCodingChallenges(
  userId: string,
  filters: { difficulty?: SkillLevel; language?: CodingLanguage },
): Promise<BalaTalentCodingChallenge[]> {
  const institutionId = await resolveLearnerInstitutionId(userId);
  const values: unknown[] = [institutionId];
  const conditions = [
    `c.removed_at IS NULL`,
    `c.status = 'published'`,
    `(c.institution_id IS NULL OR ($1::text IS NOT NULL AND c.institution_id = $1))`,
  ];
  if (filters.difficulty) {
    values.push(filters.difficulty);
    conditions.push(`c.difficulty = $${values.length}`);
  }
  if (filters.language) {
    values.push(JSON.stringify([filters.language]));
    conditions.push(`c.allowed_languages @> $${values.length}::jsonb`);
  }
  const result = await pool.query<ChallengeRow>(
    `SELECT c.*,
            (SELECT count(*)::int FROM balatalent_challenge_test_cases t
              WHERE t.challenge_id = c.id AND t.removed_at IS NULL AND t.is_sample = true) AS sample_case_count
       FROM balatalent_coding_challenges c
      WHERE ${conditions.join(' AND ')}
      ORDER BY c.published_at DESC NULLS LAST, c.created_at DESC
      LIMIT 100`,
    values,
  );
  return result.rows.map(mapChallenge);
}

export async function getPublishedCodingChallengeDetail(
  userId: string,
  challengeId: string,
): Promise<{
  challenge: BalaTalentCodingChallenge;
  sampleTestCases: BalaTalentChallengeTestCase[];
  recentSubmissions: BalaTalentCodeSubmission[];
}> {
  const institutionId = await resolveLearnerInstitutionId(userId);
  const challengeResult = await pool.query<ChallengeRow>(
    `SELECT * FROM balatalent_coding_challenges
      WHERE id = $1
        AND removed_at IS NULL
        AND status = 'published'
        AND (institution_id IS NULL OR ($2::text IS NOT NULL AND institution_id = $2))
      LIMIT 1`,
    [challengeId, institutionId],
  );
  const challengeRow = challengeResult.rows[0];
  if (!challengeRow) {
    throw new CodingResourceError(404, 'challenge_not_found', 'Published coding challenge not found.');
  }

  // Hidden test cases (is_sample = false) are NEVER disclosed to learners.
  const samplesResult = await pool.query<TestCaseRow>(
    `SELECT * FROM balatalent_challenge_test_cases
      WHERE challenge_id = $1 AND removed_at IS NULL AND is_sample = true
      ORDER BY position ASC`,
    [challengeId],
  );
  const submissionsResult = await pool.query<SubmissionRow>(
    `SELECT * FROM balatalent_code_submissions
      WHERE user_id = $1 AND challenge_id = $2
      ORDER BY submitted_at DESC
      LIMIT 20`,
    [userId, challengeId],
  );

  return {
    challenge: mapChallenge(challengeRow),
    sampleTestCases: samplesResult.rows.map(mapTestCase),
    recentSubmissions: submissionsResult.rows.map(mapSubmission),
  };
}

export async function listLearnerCodeSubmissions(
  userId: string,
  challengeId?: string,
): Promise<BalaTalentCodeSubmission[]> {
  const values: unknown[] = [userId];
  let filter = '';
  if (challengeId) {
    values.push(challengeId);
    filter = ` AND challenge_id = $${values.length}`;
  }
  const result = await pool.query<SubmissionRow>(
    `SELECT * FROM balatalent_code_submissions
      WHERE user_id = $1${filter}
      ORDER BY submitted_at DESC
      LIMIT 50`,
    values,
  );
  return result.rows.map(mapSubmission);
}

export async function submitPracticeCode(
  userId: string,
  challengeId: string,
  input: CreateCodeSubmissionInput,
  actor: AuditActor,
): Promise<BalaTalentCodeSubmission> {
  return runAuditedTransaction(pool, async (client) => {
    const institutionId = await resolveLearnerInstitutionId(userId, client);
    const challengeResult = await client.query<ChallengeRow>(
      `SELECT * FROM balatalent_coding_challenges
        WHERE id = $1
          AND removed_at IS NULL
          AND status = 'published'
          AND (institution_id IS NULL OR ($2::text IS NOT NULL AND institution_id = $2))
        LIMIT 1`,
      [challengeId, institutionId],
    );
    const challengeRow = challengeResult.rows[0];
    if (!challengeRow) {
      throw new CodingResourceError(404, 'challenge_not_found', 'Published coding challenge not found.');
    }

    const challenge = mapChallenge(challengeRow);
    if (!isLanguageAllowedForChallenge(input.language, challenge.allowedLanguages)) {
      throw new CodingResourceError(
        400,
        'language_not_allowed',
        `Language "${input.language}" is not enabled for this challenge.`,
      );
    }

    const testCountResult = await client.query<{ count: string }>(
      `SELECT count(*)::text AS count
         FROM balatalent_challenge_test_cases
        WHERE challenge_id = $1 AND removed_at IS NULL`,
      [challengeId],
    );
    const totalCases = Number(testCountResult.rows[0]?.count ?? 0);

    const jobId = `btjob_${randomUUID()}`;
    const submissionId = `btsub_${randomUUID()}`;

    await client.query(
      `INSERT INTO balatalent_jobs
         (id, job_type, status, owner_user_id, institution_id, payload_json, max_attempts)
       VALUES ($1, 'coding_submission_eval', 'queued', $2, $3, $4::jsonb, 3)`,
      [
        jobId,
        userId,
        challenge.institutionId,
        JSON.stringify({
          submissionId,
          challengeId,
          language: input.language,
          executionBackend: EXECUTION_BACKEND_PENDING,
        }),
      ],
    );

    const summary = {
      queued: true,
      executionBackend: EXECUTION_BACKEND_PENDING,
      note: 'Submission saved and queued for isolated sandbox evaluation once the dedicated execution host is provisioned.',
    };

    const insertResult = await client.query<SubmissionRow>(
      `INSERT INTO balatalent_code_submissions
         (id, user_id, challenge_id, institution_id, language, source_code, status,
          execution_backend, passed_cases, total_cases, result_summary_json, job_id)
       VALUES ($1, $2, $3, $4, $5, $6, 'queued', $7, 0, $8, $9::jsonb, $10)
       RETURNING *`,
      [
        submissionId,
        userId,
        challengeId,
        challenge.institutionId,
        input.language,
        input.sourceCode,
        EXECUTION_BACKEND_PENDING,
        totalCases,
        JSON.stringify(summary),
        jobId,
      ],
    );

    await recordAuditEvent(client, {
      action: 'balatalent.code_submission_queued',
      actor,
      organizationId: challenge.institutionId,
      resourceId: submissionId,
      metadata: {
        language: input.language,
        status: 'queued',
        execution_backend: EXECUTION_BACKEND_PENDING,
      },
    });

    return mapSubmission(insertResult.rows[0]);
  });
}

// ---------------------------------------------------------------------------
// Institution & Super Admin Authoring flows
// ---------------------------------------------------------------------------

export async function listAuthoredCodingChallenges(scope: AuthoringScope): Promise<BalaTalentCodingChallenge[]> {
  const clause = scopeWhereClause(scope, 1);
  const result = await pool.query<ChallengeRow>(
    `SELECT c.*,
            (SELECT count(*)::int FROM balatalent_challenge_test_cases t
              WHERE t.challenge_id = c.id AND t.removed_at IS NULL AND t.is_sample = true) AS sample_case_count
       FROM balatalent_coding_challenges c
      WHERE c.removed_at IS NULL AND ${clause.sql}
      ORDER BY c.updated_at DESC
      LIMIT 200`,
    clause.values,
  );
  return result.rows.map(mapChallenge);
}

export async function createAuthoredCodingChallenge(
  scope: AuthoringScope,
  input: CreateCodingChallengeInput,
  actor: AuditActor,
): Promise<BalaTalentCodingChallenge> {
  const id = `btch_${randomUUID()}`;
  const institutionId = scope.kind === 'institution' ? scope.institutionId : null;
  try {
    return await runAuditedTransaction(pool, async (client) => {
      const insert = await client.query<ChallengeRow>(
        `INSERT INTO balatalent_coding_challenges
           (id, slug, title, statement, difficulty, allowed_languages, starter_code_json,
            time_limit_ms, memory_limit_mb, skill_id, institution_id, status, youth_safe)
         VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::jsonb, $8, $9, $10, $11, 'draft', $12)
         RETURNING *`,
        [
          id,
          input.slug,
          input.title,
          input.statement,
          input.difficulty,
          JSON.stringify(Array.from(new Set(input.allowedLanguages))),
          JSON.stringify(input.starterCode),
          input.timeLimitMs,
          input.memoryLimitMb,
          input.skillId ?? null,
          institutionId,
          input.youthSafe,
        ],
      );
      await recordAuditEvent(client, {
        action: 'balatalent.coding_challenge_created',
        actor,
        organizationId: institutionId,
        resourceId: id,
        metadata: {
          challenge_slug: input.slug,
          difficulty: input.difficulty,
          scope: scope.kind,
        },
      });
      return mapChallenge(insert.rows[0]);
    });
  } catch (error) {
    if (isPgUniqueViolation(error)) {
      throw new CodingResourceError(409, 'challenge_slug_conflict', `Coding challenge slug "${input.slug}" already exists.`);
    }
    throw error;
  }
}

export async function updateAuthoredCodingChallenge(
  scope: AuthoringScope,
  challengeId: string,
  input: UpdateCodingChallengeInput,
  actor: AuditActor,
): Promise<BalaTalentCodingChallenge> {
  return runAuditedTransaction(pool, async (client) => {
    const clause = scopeWhereClause(scope, 2);
    const existingResult = await client.query<ChallengeRow>(
      `SELECT * FROM balatalent_coding_challenges
        WHERE id = $1 AND removed_at IS NULL AND ${clause.sql}
        FOR UPDATE`,
      [challengeId, ...clause.values],
    );
    const existing = existingResult.rows[0];
    if (!existing) {
      throw new CodingResourceError(404, 'challenge_not_found', 'Coding challenge not found in your scope.');
    }

    const sets: string[] = [];
    const values: unknown[] = [];
    const changedFields: string[] = [];

    const pushField = (col: string, val: unknown, fieldName: string, cast = '') => {
      values.push(val);
      sets.push(`${col} = $${values.length}${cast}`);
      changedFields.push(fieldName);
    };

    if (input.title !== undefined) pushField('title', input.title, 'title');
    if (input.statement !== undefined) pushField('statement', input.statement, 'statement');
    if (input.difficulty !== undefined) pushField('difficulty', input.difficulty, 'difficulty');
    if (input.allowedLanguages !== undefined) {
      pushField('allowed_languages', JSON.stringify(Array.from(new Set(input.allowedLanguages))), 'allowedLanguages', '::jsonb');
    }
    if (input.starterCode !== undefined) {
      pushField('starter_code_json', JSON.stringify(input.starterCode), 'starterCode', '::jsonb');
    }
    if (input.timeLimitMs !== undefined) pushField('time_limit_ms', input.timeLimitMs, 'timeLimitMs');
    if (input.memoryLimitMb !== undefined) pushField('memory_limit_mb', input.memoryLimitMb, 'memoryLimitMb');
    if (input.skillId !== undefined) pushField('skill_id', input.skillId, 'skillId');
    if (input.youthSafe !== undefined) pushField('youth_safe', input.youthSafe, 'youthSafe');

    if (sets.length === 0) {
      return mapChallenge(existing);
    }

    sets.push('updated_at = now()');
    values.push(challengeId);
    const updated = await client.query<ChallengeRow>(
      `UPDATE balatalent_coding_challenges
          SET ${sets.join(', ')}
        WHERE id = $${values.length}
        RETURNING *`,
      values,
    );

    await recordAuditEvent(client, {
      action: 'balatalent.coding_challenge_updated',
      actor,
      organizationId: existing.institution_id,
      resourceId: challengeId,
      metadata: {
        challenge_slug: existing.slug,
        changed_fields: changedFields,
      },
    });

    return mapChallenge(updated.rows[0]);
  });
}

export async function transitionAuthoredCodingChallengeStatus(
  scope: AuthoringScope,
  challengeId: string,
  nextStatus: PathStatus,
  actor: AuditActor,
): Promise<BalaTalentCodingChallenge> {
  return runAuditedTransaction(pool, async (client) => {
    const clause = scopeWhereClause(scope, 2);
    const existingResult = await client.query<ChallengeRow>(
      `SELECT * FROM balatalent_coding_challenges
        WHERE id = $1 AND removed_at IS NULL AND ${clause.sql}
        FOR UPDATE`,
      [challengeId, ...clause.values],
    );
    const existing = existingResult.rows[0];
    if (!existing) {
      throw new CodingResourceError(404, 'challenge_not_found', 'Coding challenge not found in your scope.');
    }

    const caseCountResult = await client.query<{ count: string }>(
      `SELECT count(*)::text AS count
         FROM balatalent_challenge_test_cases
        WHERE challenge_id = $1 AND removed_at IS NULL`,
      [challengeId],
    );
    const gate = canPublishCodingChallenge(Number(caseCountResult.rows[0]?.count ?? 0), nextStatus);
    if (!gate.allowed) {
      throw new CodingResourceError(400, 'challenge_empty_test_cases', gate.reason!);
    }

    const updated = await client.query<ChallengeRow>(
      `UPDATE balatalent_coding_challenges
          SET status = $1,
              published_at = CASE WHEN $1 = 'published' AND published_at IS NULL THEN now() ELSE published_at END,
              updated_at = now()
        WHERE id = $2
        RETURNING *`,
      [nextStatus, challengeId],
    );

    await recordAuditEvent(client, {
      action: 'balatalent.coding_challenge_status_changed',
      actor,
      organizationId: existing.institution_id,
      resourceId: challengeId,
      metadata: {
        challenge_slug: existing.slug,
        previous_status: existing.status,
        new_status: nextStatus,
      },
    });

    return mapChallenge(updated.rows[0]);
  });
}

export async function addTestCaseToAuthoredChallenge(
  scope: AuthoringScope,
  challengeId: string,
  input: CreateChallengeTestCaseInput,
  actor: AuditActor,
): Promise<BalaTalentChallengeTestCase> {
  const testCaseId = `bttc_${randomUUID()}`;
  try {
    return await runAuditedTransaction(pool, async (client) => {
      const clause = scopeWhereClause(scope, 2);
      const existingResult = await client.query<ChallengeRow>(
        `SELECT * FROM balatalent_coding_challenges
          WHERE id = $1 AND removed_at IS NULL AND ${clause.sql}
          FOR UPDATE`,
        [challengeId, ...clause.values],
      );
      const existing = existingResult.rows[0];
      if (!existing) {
        throw new CodingResourceError(404, 'challenge_not_found', 'Coding challenge not found in your scope.');
      }

      const inserted = await client.query<TestCaseRow>(
        `INSERT INTO balatalent_challenge_test_cases
           (id, challenge_id, position, input_text, expected_output, is_sample, weight)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING *`,
        [
          testCaseId,
          challengeId,
          input.position,
          input.inputText,
          input.expectedOutput,
          input.isSample,
          input.weight,
        ],
      );

      await recordAuditEvent(client, {
        action: 'balatalent.coding_test_case_added',
        actor,
        organizationId: existing.institution_id,
        resourceId: testCaseId,
        metadata: {
          position: input.position,
          is_sample: input.isSample,
          weight: input.weight,
        },
      });

      return mapTestCase(inserted.rows[0]);
    });
  } catch (error) {
    if (isPgUniqueViolation(error)) {
      throw new CodingResourceError(
        409,
        'test_case_position_conflict',
        `Test case position ${input.position} is already occupied for this challenge.`,
      );
    }
    throw error;
  }
}
