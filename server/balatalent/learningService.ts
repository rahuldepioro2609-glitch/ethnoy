import { randomUUID } from 'node:crypto';
import { type AuditActor, recordAuditEvent, runAuditedTransaction } from '../audit.js';
import { pool } from '../db.js';
import { getOrCreateBalaTalentProfile } from './profileService.js';
import type {
  BalaTalentEnrollment,
  BalaTalentLearningPath,
  BalaTalentLearningPathDetail,
  BalaTalentModuleProgress,
  BalaTalentPathModule,
  EnrollmentStatus,
  LearningTrack,
  ModuleProgressStatus,
  ModuleType,
  PathStatus,
  SkillLevel,
  UpdateModuleProgressInput,
} from './types.js';

export class LearningResourceError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: 'LEARNING_PATH_NOT_FOUND' | 'LEARNING_MODULE_NOT_FOUND' | 'ENROLLMENT_REQUIRED',
    message: string,
  ) {
    super(message);
    this.name = 'LearningResourceError';
  }
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value ?? '');
}

function toNullableIso(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return toIso(value);
}

function mapPathRow(row: Record<string, unknown>): BalaTalentLearningPath {
  return {
    id: String(row.id),
    slug: String(row.slug),
    title: String(row.title),
    summary: String(row.summary ?? ''),
    track: String(row.track) as LearningTrack,
    difficulty: String(row.difficulty) as SkillLevel,
    estimatedHours: Number(row.estimated_hours ?? 10),
    skillIds: Array.isArray(row.skill_ids) ? row.skill_ids.map(String) : [],
    institutionId: row.institution_id ? String(row.institution_id) : null,
    status: String(row.status) as PathStatus,
    youthSafe: row.youth_safe !== false,
    moduleCount: row.module_count !== undefined ? Number(row.module_count) : undefined,
    publishedAt: toNullableIso(row.published_at),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapModuleRow(row: Record<string, unknown>): BalaTalentPathModule {
  return {
    id: String(row.id),
    pathId: String(row.path_id),
    position: Number(row.position),
    title: String(row.title),
    moduleType: String(row.module_type) as ModuleType,
    summary: String(row.summary ?? ''),
    estimatedMinutes: Number(row.estimated_minutes ?? 30),
    skillId: row.skill_id ? String(row.skill_id) : null,
    contentRef: row.content_ref ? String(row.content_ref) : null,
    isRequired: row.is_required !== false,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapEnrollmentRow(row: Record<string, unknown>): BalaTalentEnrollment {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    pathId: String(row.path_id),
    institutionId: row.institution_id ? String(row.institution_id) : null,
    status: String(row.status) as EnrollmentStatus,
    progressPct: Number(row.progress_pct ?? 0),
    enrolledAt: toIso(row.enrolled_at),
    completedAt: toNullableIso(row.completed_at),
    lastActivityAt: toIso(row.last_activity_at),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapProgressRow(row: Record<string, unknown>): BalaTalentModuleProgress {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    enrollmentId: String(row.enrollment_id),
    pathId: String(row.path_id),
    moduleId: String(row.module_id),
    status: String(row.status) as ModuleProgressStatus,
    scorePct: row.score_pct === null || row.score_pct === undefined ? null : Number(row.score_pct),
    timeSpentSeconds: Number(row.time_spent_seconds ?? 0),
    completedAt: toNullableIso(row.completed_at),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

/**
 * Pure progress calculator for a learner enrollment across required modules.
 * If a path has no required modules, completion is 0% until at least one module exists.
 */
export function computeEnrollmentProgress(
  requiredModuleIds: readonly string[],
  completedModuleIds: ReadonlySet<string>,
): { progressPct: number; completed: boolean } {
  if (requiredModuleIds.length === 0) {
    return { progressPct: 0, completed: false };
  }
  let completedCount = 0;
  for (const id of requiredModuleIds) {
    if (completedModuleIds.has(id)) completedCount += 1;
  }
  const progressPct = Math.min(100, Math.round((completedCount / requiredModuleIds.length) * 100));
  return {
    progressPct,
    completed: completedCount >= requiredModuleIds.length,
  };
}

export async function listPublishedLearningPaths(
  userId: string,
  filters: { track?: LearningTrack; difficulty?: SkillLevel } = {},
): Promise<Array<BalaTalentLearningPath & { enrollment: BalaTalentEnrollment | null }>> {
  const profile = await getOrCreateBalaTalentProfile(userId);
  const values: unknown[] = [profile.institutionId];
  const conditions: string[] = [
    "p.removed_at IS NULL",
    "p.status = 'published'",
    "(p.institution_id IS NULL OR p.institution_id = $1)",
  ];
  if (filters.track) {
    values.push(filters.track);
    conditions.push(`p.track = $${values.length}`);
  }
  if (filters.difficulty) {
    values.push(filters.difficulty);
    conditions.push(`p.difficulty = $${values.length}`);
  }

  const { rows: pathRows } = await pool.query(
    `SELECT p.id, p.slug, p.title, p.summary, p.track, p.difficulty, p.estimated_hours,
            p.skill_ids, p.institution_id, p.status, p.youth_safe, p.published_at,
            p.created_at, p.updated_at,
            (SELECT count(*)::int FROM balatalent_path_modules m
              WHERE m.path_id = p.id AND m.removed_at IS NULL) AS module_count
       FROM balatalent_learning_paths p
      WHERE ${conditions.join(' AND ')}
      ORDER BY p.published_at DESC NULLS LAST, p.created_at DESC
      LIMIT 100`,
    values,
  );

  const paths = pathRows.map(mapPathRow);
  if (paths.length === 0) return [];

  const pathIds = paths.map((item) => item.id);
  const { rows: enrollmentRows } = await pool.query(
    `SELECT id, user_id, path_id, institution_id, status, progress_pct,
            enrolled_at, completed_at, last_activity_at, created_at, updated_at
       FROM balatalent_learner_enrollments
      WHERE user_id = $1 AND path_id = ANY($2::text[]) AND removed_at IS NULL`,
    [userId, pathIds],
  );
  const enrollmentByPath = new Map<string, BalaTalentEnrollment>();
  for (const row of enrollmentRows) {
    const enrollment = mapEnrollmentRow(row);
    enrollmentByPath.set(enrollment.pathId, enrollment);
  }

  return paths.map((item) => ({
    ...item,
    enrollment: enrollmentByPath.get(item.id) ?? null,
  }));
}

export async function getLearningPathDetail(
  userId: string,
  pathId: string,
): Promise<BalaTalentLearningPathDetail> {
  const profile = await getOrCreateBalaTalentProfile(userId);
  const { rows: pathRows } = await pool.query(
    `SELECT id, slug, title, summary, track, difficulty, estimated_hours,
            skill_ids, institution_id, status, youth_safe, published_at, created_at, updated_at
       FROM balatalent_learning_paths
      WHERE id = $1
        AND removed_at IS NULL
        AND status = 'published'
        AND (institution_id IS NULL OR institution_id = $2)
      LIMIT 1`,
    [pathId, profile.institutionId],
  );
  if (!pathRows[0]) {
    throw new LearningResourceError(404, 'LEARNING_PATH_NOT_FOUND', 'Learning path not found.');
  }
  const path = mapPathRow(pathRows[0]);

  const [{ rows: moduleRows }, { rows: enrollmentRows }] = await Promise.all([
    pool.query(
      `SELECT id, path_id, position, title, module_type, summary, estimated_minutes,
              skill_id, content_ref, is_required, created_at, updated_at
         FROM balatalent_path_modules
        WHERE path_id = $1 AND removed_at IS NULL
        ORDER BY position ASC`,
      [path.id],
    ),
    pool.query(
      `SELECT id, user_id, path_id, institution_id, status, progress_pct,
              enrolled_at, completed_at, last_activity_at, created_at, updated_at
         FROM balatalent_learner_enrollments
        WHERE user_id = $1 AND path_id = $2 AND removed_at IS NULL
        LIMIT 1`,
      [userId, path.id],
    ),
  ]);

  const enrollment = enrollmentRows[0] ? mapEnrollmentRow(enrollmentRows[0]) : null;
  let moduleProgress: BalaTalentModuleProgress[] = [];
  if (enrollment) {
    const { rows: progressRows } = await pool.query(
      `SELECT id, user_id, enrollment_id, path_id, module_id, status,
              score_pct, time_spent_seconds, completed_at, created_at, updated_at
         FROM balatalent_module_progress
        WHERE enrollment_id = $1 AND user_id = $2`,
      [enrollment.id, userId],
    );
    moduleProgress = progressRows.map(mapProgressRow);
  }

  return {
    path: { ...path, moduleCount: moduleRows.length },
    modules: moduleRows.map(mapModuleRow),
    enrollment,
    moduleProgress,
  };
}

export async function listLearnerEnrollments(
  userId: string,
): Promise<Array<BalaTalentEnrollment & { path: BalaTalentLearningPath }>> {
  const { rows } = await pool.query(
    `SELECT e.id AS e_id, e.user_id, e.path_id, e.institution_id AS e_institution_id,
            e.status AS e_status, e.progress_pct, e.enrolled_at, e.completed_at,
            e.last_activity_at, e.created_at AS e_created_at, e.updated_at AS e_updated_at,
            p.id AS p_id, p.slug, p.title, p.summary, p.track, p.difficulty, p.estimated_hours,
            p.skill_ids, p.institution_id AS p_institution_id, p.status AS p_status,
            p.youth_safe, p.published_at, p.created_at AS p_created_at, p.updated_at AS p_updated_at
       FROM balatalent_learner_enrollments e
       JOIN balatalent_learning_paths p ON p.id = e.path_id
      WHERE e.user_id = $1
        AND e.removed_at IS NULL
        AND p.removed_at IS NULL
      ORDER BY e.last_activity_at DESC
      LIMIT 100`,
    [userId],
  );

  return rows.map((row) => ({
    id: String(row.e_id),
    userId: String(row.user_id),
    pathId: String(row.path_id),
    institutionId: row.e_institution_id ? String(row.e_institution_id) : null,
    status: String(row.e_status) as EnrollmentStatus,
    progressPct: Number(row.progress_pct ?? 0),
    enrolledAt: toIso(row.enrolled_at),
    completedAt: toNullableIso(row.completed_at),
    lastActivityAt: toIso(row.last_activity_at),
    createdAt: toIso(row.e_created_at),
    updatedAt: toIso(row.e_updated_at),
    path: {
      id: String(row.p_id),
      slug: String(row.slug),
      title: String(row.title),
      summary: String(row.summary ?? ''),
      track: String(row.track) as LearningTrack,
      difficulty: String(row.difficulty) as SkillLevel,
      estimatedHours: Number(row.estimated_hours ?? 10),
      skillIds: Array.isArray(row.skill_ids) ? row.skill_ids.map(String) : [],
      institutionId: row.p_institution_id ? String(row.p_institution_id) : null,
      status: String(row.p_status) as PathStatus,
      youthSafe: row.youth_safe !== false,
      publishedAt: toNullableIso(row.published_at),
      createdAt: toIso(row.p_created_at),
      updatedAt: toIso(row.p_updated_at),
    },
  }));
}

export async function enrollInLearningPath(
  userId: string,
  pathId: string,
  actor: AuditActor,
): Promise<{ enrollment: BalaTalentEnrollment; alreadyEnrolled: boolean }> {
  const profile = await getOrCreateBalaTalentProfile(userId);
  return runAuditedTransaction(pool, async (client) => {
    const { rows: pathRows } = await client.query(
      `SELECT id, slug, track, institution_id
         FROM balatalent_learning_paths
        WHERE id = $1
          AND removed_at IS NULL
          AND status = 'published'
          AND (institution_id IS NULL OR institution_id = $2)
        LIMIT 1`,
      [pathId, profile.institutionId],
    );
    if (!pathRows[0]) {
      throw new LearningResourceError(404, 'LEARNING_PATH_NOT_FOUND', 'Learning path not found.');
    }
    const targetPath = pathRows[0];

    const { rows: existing } = await client.query(
      `SELECT id, user_id, path_id, institution_id, status, progress_pct,
              enrolled_at, completed_at, last_activity_at, created_at, updated_at
         FROM balatalent_learner_enrollments
        WHERE user_id = $1 AND path_id = $2 AND removed_at IS NULL
        FOR UPDATE`,
      [userId, pathId],
    );
    if (existing[0]) {
      return { enrollment: mapEnrollmentRow(existing[0]), alreadyEnrolled: true };
    }

    const enrollmentId = randomUUID();
    const { rows: inserted } = await client.query(
      `INSERT INTO balatalent_learner_enrollments (id, user_id, path_id, institution_id)
       VALUES ($1, $2, $3, $4)
       RETURNING id, user_id, path_id, institution_id, status, progress_pct,
                 enrolled_at, completed_at, last_activity_at, created_at, updated_at`,
      [enrollmentId, userId, pathId, profile.institutionId],
    );

    await recordAuditEvent(client, {
      action: 'balatalent.path_enrolled',
      actor,
      organizationId: profile.institutionId,
      resourceId: enrollmentId,
      metadata: {
        path_slug: String(targetPath.slug),
        track: String(targetPath.track),
      },
    });

    return { enrollment: mapEnrollmentRow(inserted[0]), alreadyEnrolled: false };
  });
}

export async function recordModuleProgress(
  userId: string,
  pathId: string,
  moduleId: string,
  input: UpdateModuleProgressInput,
  actor: AuditActor,
): Promise<{ progress: BalaTalentModuleProgress; enrollment: BalaTalentEnrollment }> {
  return runAuditedTransaction(pool, async (client) => {
    const { rows: enrollmentRows } = await client.query(
      `SELECT id, user_id, path_id, institution_id, status, progress_pct,
              enrolled_at, completed_at, last_activity_at, created_at, updated_at
         FROM balatalent_learner_enrollments
        WHERE user_id = $1 AND path_id = $2 AND removed_at IS NULL
        FOR UPDATE`,
      [userId, pathId],
    );
    if (!enrollmentRows[0]) {
      throw new LearningResourceError(
        409,
        'ENROLLMENT_REQUIRED',
        'Enroll in this learning path before recording module progress.',
      );
    }
    const enrollment = mapEnrollmentRow(enrollmentRows[0]);

    const { rows: moduleRows } = await client.query(
      `SELECT id, is_required
         FROM balatalent_path_modules
        WHERE path_id = $1 AND removed_at IS NULL`,
      [pathId],
    );
    const moduleExists = moduleRows.some((row) => String(row.id) === moduleId);
    if (!moduleExists) {
      throw new LearningResourceError(404, 'LEARNING_MODULE_NOT_FOUND', 'Learning module not found in this path.');
    }

    const deltaSeconds = input.timeSpentSecondsDelta ?? 0;
    const scorePct = input.scorePct ?? null;
    const completedNow = input.status === 'completed';

    const { rows: upserted } = await client.query(
      `INSERT INTO balatalent_module_progress
         (id, user_id, enrollment_id, path_id, module_id, status, score_pct, time_spent_seconds, completed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CASE WHEN $9 THEN now() ELSE NULL END)
       ON CONFLICT (user_id, module_id) DO UPDATE
          SET status = EXCLUDED.status,
              score_pct = COALESCE(EXCLUDED.score_pct, balatalent_module_progress.score_pct),
              time_spent_seconds = balatalent_module_progress.time_spent_seconds + EXCLUDED.time_spent_seconds,
              completed_at = CASE
                WHEN EXCLUDED.status = 'completed' THEN COALESCE(balatalent_module_progress.completed_at, now())
                ELSE NULL
              END,
              updated_at = now()
       RETURNING id, user_id, enrollment_id, path_id, module_id, status,
                 score_pct, time_spent_seconds, completed_at, created_at, updated_at`,
      [
        randomUUID(),
        userId,
        enrollment.id,
        pathId,
        moduleId,
        input.status,
        scorePct,
        deltaSeconds,
        completedNow,
      ],
    );
    const progress = mapProgressRow(upserted[0]);

    const { rows: completedRows } = await client.query(
      `SELECT module_id
         FROM balatalent_module_progress
        WHERE enrollment_id = $1 AND user_id = $2 AND status = 'completed'`,
      [enrollment.id, userId],
    );
    const requiredIds = moduleRows
      .filter((row) => row.is_required !== false)
      .map((row) => String(row.id));
    const completedSet = new Set(completedRows.map((row) => String(row.module_id)));
    const { progressPct, completed } = computeEnrollmentProgress(requiredIds, completedSet);
    const nextEnrollmentStatus: EnrollmentStatus = completed
      ? 'completed'
      : enrollment.status === 'completed'
        ? 'active'
        : enrollment.status;

    const { rows: updatedEnrollment } = await client.query(
      `UPDATE balatalent_learner_enrollments
          SET progress_pct = $2,
              status = $3,
              completed_at = CASE
                WHEN $3 = 'completed' THEN COALESCE(completed_at, now())
                ELSE NULL
              END,
              last_activity_at = now(),
              updated_at = now()
        WHERE id = $1 AND removed_at IS NULL
      RETURNING id, user_id, path_id, institution_id, status, progress_pct,
                enrolled_at, completed_at, last_activity_at, created_at, updated_at`,
      [enrollment.id, progressPct, nextEnrollmentStatus],
    );

    await recordAuditEvent(client, {
      action: 'balatalent.module_progress_updated',
      actor,
      organizationId: enrollment.institutionId,
      resourceId: progress.id,
      metadata: {
        module_status: progress.status,
        progress_pct: progressPct,
      },
    });

    return {
      progress,
      enrollment: mapEnrollmentRow(updatedEnrollment[0]),
    };
  });
}
