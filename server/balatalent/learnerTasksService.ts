import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  type AuditActor,
  recordAuditEvent,
  runAuditedTransaction,
} from '../audit.js';
import { pool } from '../db.js';

export class LearnerTaskError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'LearnerTaskError';
    this.status = status;
    this.code = code;
  }
}

export const TASK_TARGET_TABS = [
  'learning',
  'coding',
  'assessments',
  'mentor',
  'jobs',
  'resume',
  'portfolio',
  'analytics',
  'profile',
] as const;
export type TaskTargetTab = (typeof TASK_TARGET_TABS)[number];

export const MAX_ACTIVE_LEARNER_TASKS = 50;

const dueDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Due date must be in YYYY-MM-DD format.')
  .nullable()
  .optional();

export const createLearnerTaskSchema = z.object({
  title: z.string().trim().min(2, 'Task title must be at least 2 characters.').max(160),
  targetTab: z.enum(TASK_TARGET_TABS).nullable().optional(),
  dueDate: dueDateSchema,
  position: z.number().int().min(0).max(1000).optional(),
}).strict();

export const updateLearnerTaskSchema = z.object({
  title: z.string().trim().min(2).max(160).optional(),
  targetTab: z.enum(TASK_TARGET_TABS).nullable().optional(),
  dueDate: dueDateSchema,
  completed: z.boolean().optional(),
  position: z.number().int().min(0).max(1000).optional(),
}).strict().refine(
  (value) =>
    value.title !== undefined
    || value.targetTab !== undefined
    || value.dueDate !== undefined
    || value.completed !== undefined
    || value.position !== undefined,
  { message: 'At least one task field must be provided for update.' },
);

export type CreateLearnerTaskInput = z.infer<typeof createLearnerTaskSchema>;
export type UpdateLearnerTaskInput = z.infer<typeof updateLearnerTaskSchema>;

export interface BalaTalentLearnerTask {
  id: string;
  userId: string;
  title: string;
  targetTab: TaskTargetTab | null;
  completed: boolean;
  completedAt: string | null;
  dueDate: string | null;
  position: number;
  createdAt: string;
  updatedAt: string;
}

interface LearnerTaskRow {
  id: string;
  user_id: string;
  title: string;
  target_tab: TaskTargetTab | null;
  completed: boolean;
  completed_at: Date | string | null;
  due_date: Date | string | null;
  position: number;
  created_at: Date | string;
  updated_at: Date | string;
}

function toIso(value: Date | string | null): string | null {
  if (value === null) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

function toDateOnly(value: Date | string | null): string | null {
  if (value === null) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function mapLearnerTask(row: LearnerTaskRow): BalaTalentLearnerTask {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    targetTab: row.target_tab,
    completed: row.completed,
    completedAt: toIso(row.completed_at),
    dueDate: toDateOnly(row.due_date),
    position: row.position,
    createdAt: toIso(row.created_at)!,
    updatedAt: toIso(row.updated_at)!,
  };
}

export async function listLearnerTasks(userId: string): Promise<BalaTalentLearnerTask[]> {
  const res = await pool.query<LearnerTaskRow>(
    `SELECT id, user_id, title, target_tab, completed, completed_at,
            due_date, position, created_at, updated_at
       FROM balatalent_learner_tasks
      WHERE user_id = $1 AND removed_at IS NULL
      ORDER BY completed ASC, position ASC, created_at DESC
      LIMIT $2`,
    [userId, MAX_ACTIVE_LEARNER_TASKS],
  );
  return res.rows.map(mapLearnerTask);
}

export async function createLearnerTask(
  userId: string,
  input: CreateLearnerTaskInput,
  actor: AuditActor,
): Promise<BalaTalentLearnerTask> {
  return runAuditedTransaction(pool, async (client) => {
    const countRes = await client.query<{ cnt: string }>(
      `SELECT count(*)::text AS cnt
         FROM balatalent_learner_tasks
        WHERE user_id = $1 AND removed_at IS NULL`,
      [userId],
    );
    const activeCount = Number(countRes.rows[0]?.cnt ?? 0);
    if (activeCount >= MAX_ACTIVE_LEARNER_TASKS) {
      throw new LearnerTaskError(
        409,
        'learner_task_limit_reached',
        `You have reached the active task limit (${MAX_ACTIVE_LEARNER_TASKS}). Archive completed tasks to add more.`,
      );
    }

    const id = `bttsk_${randomUUID()}`;
    const insertedRes = await client.query<LearnerTaskRow>(
      `INSERT INTO balatalent_learner_tasks
         (id, user_id, title, target_tab, due_date, position)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, user_id, title, target_tab, completed, completed_at,
                 due_date, position, created_at, updated_at`,
      [
        id,
        userId,
        input.title,
        input.targetTab ?? null,
        input.dueDate ?? null,
        input.position ?? activeCount,
      ],
    );
    const task = mapLearnerTask(insertedRes.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.learner_task_created',
      actor,
      organizationId: null,
      resourceId: task.id,
      metadata: {
        has_target_tab: task.targetTab !== null,
        has_due_date: task.dueDate !== null,
      },
    });
    return task;
  });
}

export async function updateLearnerTask(
  userId: string,
  taskId: string,
  input: UpdateLearnerTaskInput,
  actor: AuditActor,
): Promise<BalaTalentLearnerTask> {
  return runAuditedTransaction(pool, async (client) => {
    const existingRes = await client.query<LearnerTaskRow>(
      `SELECT id, user_id, title, target_tab, completed, completed_at,
              due_date, position, created_at, updated_at
         FROM balatalent_learner_tasks
        WHERE id = $1 AND user_id = $2 AND removed_at IS NULL
        FOR UPDATE`,
      [taskId, userId],
    );
    const current = existingRes.rows[0];
    if (!current) {
      throw new LearnerTaskError(404, 'learner_task_not_found', 'Task not found for your account.');
    }

    const nextTitle = input.title ?? current.title;
    const nextTargetTab = input.targetTab !== undefined ? input.targetTab : current.target_tab;
    const nextDueDate = input.dueDate !== undefined ? input.dueDate : toDateOnly(current.due_date);
    const nextCompleted = input.completed ?? current.completed;
    const nextPosition = input.position ?? current.position;

    const updatedRes = await client.query<LearnerTaskRow>(
      `UPDATE balatalent_learner_tasks
          SET title = $3,
              target_tab = $4,
              due_date = $5,
              completed = $6,
              completed_at = CASE
                WHEN $6 = true AND completed_at IS NULL THEN now()
                WHEN $6 = false THEN NULL
                ELSE completed_at
              END,
              position = $7,
              updated_at = now()
        WHERE id = $1 AND user_id = $2
      RETURNING id, user_id, title, target_tab, completed, completed_at,
                due_date, position, created_at, updated_at`,
      [taskId, userId, nextTitle, nextTargetTab, nextDueDate, nextCompleted, nextPosition],
    );
    const task = mapLearnerTask(updatedRes.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.learner_task_updated',
      actor,
      organizationId: null,
      resourceId: task.id,
      metadata: {
        completed: task.completed,
      },
    });
    return task;
  });
}

export async function archiveLearnerTask(
  userId: string,
  taskId: string,
  actor: AuditActor,
): Promise<BalaTalentLearnerTask> {
  return runAuditedTransaction(pool, async (client) => {
    const existingRes = await client.query<LearnerTaskRow>(
      `SELECT id, user_id, title, target_tab, completed, completed_at,
              due_date, position, created_at, updated_at
         FROM balatalent_learner_tasks
        WHERE id = $1 AND user_id = $2 AND removed_at IS NULL
        FOR UPDATE`,
      [taskId, userId],
    );
    const current = existingRes.rows[0];
    if (!current) {
      throw new LearnerTaskError(404, 'learner_task_not_found', 'Task not found for your account.');
    }

    const archivedRes = await client.query<LearnerTaskRow>(
      `UPDATE balatalent_learner_tasks
          SET removed_at = now(),
              updated_at = now()
        WHERE id = $1 AND user_id = $2
      RETURNING id, user_id, title, target_tab, completed, completed_at,
                due_date, position, created_at, updated_at`,
      [taskId, userId],
    );
    const task = mapLearnerTask(archivedRes.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.learner_task_archived',
      actor,
      organizationId: null,
      resourceId: task.id,
      metadata: {
        was_completed: task.completed,
      },
    });
    return task;
  });
}
