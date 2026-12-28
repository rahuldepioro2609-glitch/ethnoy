import { randomUUID } from 'node:crypto';
import { type AuditActor, recordAuditEvent, runAuditedTransaction } from '../audit.js';
import { pool } from '../db.js';
import type {
  BalaTalentLearningPath,
  BalaTalentPathModule,
  BalaTalentSkill,
  CreateLearningPathInput,
  CreatePathModuleInput,
  CreateSkillInput,
  LearningTrack,
  ModuleType,
  PathStatus,
  SkillCategory,
  SkillLevel,
  UpdateLearningPathInput,
  UpdatePathModuleInput,
} from './types.js';

export type AuthoringScope =
  | { kind: 'institution'; institutionId: string }
  | { kind: 'platform' };

export class AuthoringError extends Error {
  constructor(
    public readonly status: number,
    public readonly code:
      | 'SKILL_SLUG_CONFLICT'
      | 'PATH_SLUG_CONFLICT'
      | 'LEARNING_PATH_NOT_FOUND'
      | 'LEARNING_MODULE_NOT_FOUND'
      | 'MODULE_POSITION_CONFLICT'
      | 'CANNOT_PUBLISH_EMPTY_PATH',
    message: string,
  ) {
    super(message);
    this.name = 'AuthoringError';
  }
}

function isPgUniqueViolation(error: unknown): boolean {
  return Boolean(
    error
    && typeof error === 'object'
    && 'code' in error
    && (error as { code?: unknown }).code === '23505',
  );
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value ?? '');
}

function toNullableIso(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  return toIso(value);
}

function mapSkillRow(row: Record<string, unknown>): BalaTalentSkill {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    category: String(row.category) as SkillCategory,
    level: String(row.level) as SkillLevel,
    description: String(row.description ?? ''),
    isActive: row.is_active !== false,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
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

/**
 * Pure publication gate: a learning path cannot be published without at least one active module.
 */
export function canPublishLearningPath(
  nextStatus: PathStatus,
  activeModuleCount: number,
): { allowed: boolean; reason?: string } {
  if (nextStatus === 'published' && activeModuleCount < 1) {
    return {
      allowed: false,
      reason: 'Add at least one active module before publishing this learning path.',
    };
  }
  return { allowed: true };
}

function scopeClause(scope: AuthoringScope, paramIndex: number): { sql: string; values: unknown[] } {
  if (scope.kind === 'institution') {
    return { sql: `institution_id = $${paramIndex}`, values: [scope.institutionId] };
  }
  return { sql: 'institution_id IS NULL', values: [] };
}

export async function listActiveSkills(): Promise<BalaTalentSkill[]> {
  const { rows } = await pool.query(
    `SELECT id, slug, name, category, level, description, is_active, created_at, updated_at
       FROM balatalent_skills
      WHERE removed_at IS NULL AND is_active = true
      ORDER BY category ASC, name ASC
      LIMIT 250`,
  );
  return rows.map(mapSkillRow);
}

export async function createSkill(
  input: CreateSkillInput,
  actor: AuditActor,
): Promise<BalaTalentSkill> {
  try {
    return await runAuditedTransaction(pool, async (client) => {
      const id = randomUUID();
      const { rows } = await client.query(
        `INSERT INTO balatalent_skills (id, slug, name, category, level, description)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, slug, name, category, level, description, is_active, created_at, updated_at`,
        [id, input.slug, input.name, input.category, input.level, input.description],
      );
      const skill = mapSkillRow(rows[0]);
      await recordAuditEvent(client, {
        action: 'balatalent.skill_created',
        actor,
        resourceId: skill.id,
        metadata: {
          skill_slug: skill.slug,
          category: skill.category,
          level: skill.level,
        },
      });
      return skill;
    });
  } catch (error) {
    if (isPgUniqueViolation(error)) {
      throw new AuthoringError(409, 'SKILL_SLUG_CONFLICT', 'A skill with this slug already exists.');
    }
    throw error;
  }
}

export async function listAuthoredLearningPaths(
  scope: AuthoringScope,
): Promise<BalaTalentLearningPath[]> {
  const clause = scopeClause(scope, 1);
  const { rows } = await pool.query(
    `SELECT p.id, p.slug, p.title, p.summary, p.track, p.difficulty, p.estimated_hours,
            p.skill_ids, p.institution_id, p.status, p.youth_safe, p.published_at,
            p.created_at, p.updated_at,
            (SELECT count(*)::int FROM balatalent_path_modules m
              WHERE m.path_id = p.id AND m.removed_at IS NULL) AS module_count
       FROM balatalent_learning_paths p
      WHERE p.removed_at IS NULL AND ${clause.sql}
      ORDER BY p.updated_at DESC
      LIMIT 150`,
    clause.values,
  );
  return rows.map(mapPathRow);
}

export async function createAuthoredLearningPath(
  scope: AuthoringScope,
  input: CreateLearningPathInput,
  actor: AuditActor,
): Promise<BalaTalentLearningPath> {
  const institutionId = scope.kind === 'institution' ? scope.institutionId : null;
  try {
    return await runAuditedTransaction(pool, async (client) => {
      const id = randomUUID();
      const { rows } = await client.query(
        `INSERT INTO balatalent_learning_paths
           (id, slug, title, summary, track, difficulty, estimated_hours, skill_ids, institution_id, status, youth_safe)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, 'draft', $10)
         RETURNING id, slug, title, summary, track, difficulty, estimated_hours,
                   skill_ids, institution_id, status, youth_safe, published_at, created_at, updated_at`,
        [
          id,
          input.slug,
          input.title,
          input.summary,
          input.track,
          input.difficulty,
          input.estimatedHours,
          JSON.stringify(input.skillIds),
          institutionId,
          input.youthSafe,
        ],
      );
      const created = mapPathRow(rows[0]);
      await recordAuditEvent(client, {
        action: 'balatalent.learning_path_created',
        actor,
        organizationId: institutionId,
        resourceId: created.id,
        metadata: {
          path_slug: created.slug,
          track: created.track,
          scope: scope.kind,
        },
      });
      return { ...created, moduleCount: 0 };
    });
  } catch (error) {
    if (isPgUniqueViolation(error)) {
      throw new AuthoringError(409, 'PATH_SLUG_CONFLICT', 'A learning path with this slug already exists.');
    }
    throw error;
  }
}

export async function updateAuthoredLearningPath(
  scope: AuthoringScope,
  pathId: string,
  input: UpdateLearningPathInput,
  actor: AuditActor,
): Promise<BalaTalentLearningPath> {
  const institutionId = scope.kind === 'institution' ? scope.institutionId : null;
  return runAuditedTransaction(pool, async (client) => {
    const clause = scopeClause(scope, 2);
    const { rows: existing } = await client.query(
      `SELECT id, slug, title, summary, track, difficulty, estimated_hours,
              skill_ids, institution_id, status, youth_safe, published_at, created_at, updated_at
         FROM balatalent_learning_paths
        WHERE id = $1 AND removed_at IS NULL AND ${clause.sql}
        FOR UPDATE`,
      [pathId, ...clause.values],
    );
    if (!existing[0]) {
      throw new AuthoringError(404, 'LEARNING_PATH_NOT_FOUND', 'Learning path not found.');
    }
    const current = mapPathRow(existing[0]);

    const nextTitle = input.title ?? current.title;
    const nextSummary = input.summary ?? current.summary;
    const nextTrack = input.track ?? current.track;
    const nextDifficulty = input.difficulty ?? current.difficulty;
    const nextHours = input.estimatedHours ?? current.estimatedHours;
    const nextSkillIds = input.skillIds ?? current.skillIds;
    const nextYouthSafe = input.youthSafe ?? current.youthSafe;

    const changedFields: string[] = [];
    if (nextTitle !== current.title) changedFields.push('title');
    if (nextSummary !== current.summary) changedFields.push('summary');
    if (nextTrack !== current.track) changedFields.push('track');
    if (nextDifficulty !== current.difficulty) changedFields.push('difficulty');
    if (nextHours !== current.estimatedHours) changedFields.push('estimated_hours');
    if (JSON.stringify(nextSkillIds) !== JSON.stringify(current.skillIds)) changedFields.push('skill_ids');
    if (nextYouthSafe !== current.youthSafe) changedFields.push('youth_safe');

    if (changedFields.length === 0) return current;

    const { rows: updated } = await client.query(
      `UPDATE balatalent_learning_paths
          SET title = $2,
              summary = $3,
              track = $4,
              difficulty = $5,
              estimated_hours = $6,
              skill_ids = $7::jsonb,
              youth_safe = $8,
              updated_at = now()
        WHERE id = $1 AND removed_at IS NULL
      RETURNING id, slug, title, summary, track, difficulty, estimated_hours,
                skill_ids, institution_id, status, youth_safe, published_at, created_at, updated_at`,
      [
        current.id,
        nextTitle,
        nextSummary,
        nextTrack,
        nextDifficulty,
        nextHours,
        JSON.stringify(nextSkillIds),
        nextYouthSafe,
      ],
    );
    const nextPath = mapPathRow(updated[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.learning_path_updated',
      actor,
      organizationId: institutionId,
      resourceId: nextPath.id,
      metadata: {
        path_slug: nextPath.slug,
        changed_fields: changedFields,
      },
    });
    return nextPath;
  });
}

export async function transitionAuthoredLearningPathStatus(
  scope: AuthoringScope,
  pathId: string,
  nextStatus: PathStatus,
  actor: AuditActor,
): Promise<BalaTalentLearningPath> {
  const institutionId = scope.kind === 'institution' ? scope.institutionId : null;
  return runAuditedTransaction(pool, async (client) => {
    const clause = scopeClause(scope, 2);
    const { rows: existing } = await client.query(
      `SELECT id, slug, title, summary, track, difficulty, estimated_hours,
              skill_ids, institution_id, status, youth_safe, published_at, created_at, updated_at
         FROM balatalent_learning_paths
        WHERE id = $1 AND removed_at IS NULL AND ${clause.sql}
        FOR UPDATE`,
      [pathId, ...clause.values],
    );
    if (!existing[0]) {
      throw new AuthoringError(404, 'LEARNING_PATH_NOT_FOUND', 'Learning path not found.');
    }
    const current = mapPathRow(existing[0]);

    const { rows: countRows } = await client.query(
      `SELECT count(*)::int AS cnt
         FROM balatalent_path_modules
        WHERE path_id = $1 AND removed_at IS NULL`,
      [current.id],
    );
    const activeModules = Number(countRows[0]?.cnt ?? 0);
    const check = canPublishLearningPath(nextStatus, activeModules);
    if (!check.allowed) {
      throw new AuthoringError(409, 'CANNOT_PUBLISH_EMPTY_PATH', check.reason!);
    }

    if (current.status === nextStatus) {
      return { ...current, moduleCount: activeModules };
    }

    const { rows: updated } = await client.query(
      `UPDATE balatalent_learning_paths
          SET status = $2,
              published_at = CASE
                WHEN $2 = 'published' THEN COALESCE(published_at, now())
                ELSE published_at
              END,
              updated_at = now()
        WHERE id = $1 AND removed_at IS NULL
      RETURNING id, slug, title, summary, track, difficulty, estimated_hours,
                skill_ids, institution_id, status, youth_safe, published_at, created_at, updated_at`,
      [current.id, nextStatus],
    );
    const nextPath = mapPathRow(updated[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.learning_path_status_changed',
      actor,
      organizationId: institutionId,
      resourceId: nextPath.id,
      metadata: {
        path_slug: nextPath.slug,
        previous_status: current.status,
        new_status: nextPath.status,
      },
    });
    return { ...nextPath, moduleCount: activeModules };
  });
}

export async function addModuleToAuthoredPath(
  scope: AuthoringScope,
  pathId: string,
  input: CreatePathModuleInput,
  actor: AuditActor,
): Promise<BalaTalentPathModule> {
  const institutionId = scope.kind === 'institution' ? scope.institutionId : null;
  try {
    return await runAuditedTransaction(pool, async (client) => {
      const clause = scopeClause(scope, 2);
      const { rows: pathRows } = await client.query(
        `SELECT id FROM balatalent_learning_paths
          WHERE id = $1 AND removed_at IS NULL AND ${clause.sql}
          FOR UPDATE`,
        [pathId, ...clause.values],
      );
      if (!pathRows[0]) {
        throw new AuthoringError(404, 'LEARNING_PATH_NOT_FOUND', 'Learning path not found.');
      }

      const moduleId = randomUUID();
      const { rows: inserted } = await client.query(
        `INSERT INTO balatalent_path_modules
           (id, path_id, position, title, module_type, summary, estimated_minutes, skill_id, content_ref, is_required)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
         RETURNING id, path_id, position, title, module_type, summary, estimated_minutes,
                   skill_id, content_ref, is_required, created_at, updated_at`,
        [
          moduleId,
          pathId,
          input.position,
          input.title,
          input.moduleType,
          input.summary,
          input.estimatedMinutes,
          input.skillId ?? null,
          input.contentRef ?? null,
          input.isRequired,
        ],
      );
      const mod = mapModuleRow(inserted[0]);
      await recordAuditEvent(client, {
        action: 'balatalent.learning_module_saved',
        actor,
        organizationId: institutionId,
        resourceId: mod.id,
        metadata: {
          module_type: mod.moduleType,
          action_kind: 'created',
          position: mod.position,
        },
      });
      return mod;
    });
  } catch (error) {
    if (isPgUniqueViolation(error)) {
      throw new AuthoringError(
        409,
        'MODULE_POSITION_CONFLICT',
        'Another active module already occupies this position in the learning path.',
      );
    }
    throw error;
  }
}

export async function updateAuthoredModule(
  scope: AuthoringScope,
  pathId: string,
  moduleId: string,
  input: UpdatePathModuleInput,
  actor: AuditActor,
): Promise<{ module: BalaTalentPathModule; removed: boolean }> {
  const institutionId = scope.kind === 'institution' ? scope.institutionId : null;
  try {
    return await runAuditedTransaction(pool, async (client) => {
      const clause = scopeClause(scope, 2);
      const { rows: pathRows } = await client.query(
        `SELECT id FROM balatalent_learning_paths
          WHERE id = $1 AND removed_at IS NULL AND ${clause.sql}
          FOR UPDATE`,
        [pathId, ...clause.values],
      );
      if (!pathRows[0]) {
        throw new AuthoringError(404, 'LEARNING_PATH_NOT_FOUND', 'Learning path not found.');
      }

      const { rows: existing } = await client.query(
        `SELECT id, path_id, position, title, module_type, summary, estimated_minutes,
                skill_id, content_ref, is_required, created_at, updated_at
           FROM balatalent_path_modules
          WHERE id = $1 AND path_id = $2 AND removed_at IS NULL
          FOR UPDATE`,
        [moduleId, pathId],
      );
      if (!existing[0]) {
        throw new AuthoringError(404, 'LEARNING_MODULE_NOT_FOUND', 'Learning module not found.');
      }
      const current = mapModuleRow(existing[0]);

      if (input.remove === true) {
        const { rows: removedRows } = await client.query(
          `UPDATE balatalent_path_modules
              SET removed_at = now(),
                  updated_at = now()
            WHERE id = $1 AND path_id = $2 AND removed_at IS NULL
          RETURNING id, path_id, position, title, module_type, summary, estimated_minutes,
                    skill_id, content_ref, is_required, created_at, updated_at`,
          [moduleId, pathId],
        );
        const mod = mapModuleRow(removedRows[0]);
        await recordAuditEvent(client, {
          action: 'balatalent.learning_module_saved',
          actor,
          organizationId: institutionId,
          resourceId: mod.id,
          metadata: {
            module_type: mod.moduleType,
            action_kind: 'removed',
            position: mod.position,
          },
        });
        return { module: mod, removed: true };
      }

      const { rows: updated } = await client.query(
        `UPDATE balatalent_path_modules
            SET position = $3,
                title = $4,
                module_type = $5,
                summary = $6,
                estimated_minutes = $7,
                skill_id = $8,
                content_ref = $9,
                is_required = $10,
                updated_at = now()
          WHERE id = $1 AND path_id = $2 AND removed_at IS NULL
        RETURNING id, path_id, position, title, module_type, summary, estimated_minutes,
                  skill_id, content_ref, is_required, created_at, updated_at`,
        [
          moduleId,
          pathId,
          input.position ?? current.position,
          input.title ?? current.title,
          input.moduleType ?? current.moduleType,
          input.summary ?? current.summary,
          input.estimatedMinutes ?? current.estimatedMinutes,
          input.skillId !== undefined ? input.skillId : current.skillId,
          input.contentRef !== undefined ? input.contentRef : current.contentRef,
          input.isRequired ?? current.isRequired,
        ],
      );
      const mod = mapModuleRow(updated[0]);
      await recordAuditEvent(client, {
        action: 'balatalent.learning_module_saved',
        actor,
        organizationId: institutionId,
        resourceId: mod.id,
        metadata: {
          module_type: mod.moduleType,
          action_kind: 'updated',
          position: mod.position,
        },
      });
      return { module: mod, removed: false };
    });
  } catch (error) {
    if (isPgUniqueViolation(error)) {
      throw new AuthoringError(
        409,
        'MODULE_POSITION_CONFLICT',
        'Another active module already occupies this position in the learning path.',
      );
    }
    throw error;
  }
}
