import { randomUUID } from 'node:crypto';
import { recordAuditEvent, runAuditedTransaction, type AuditActor } from '../audit.js';
import { pool } from '../db.js';

export const NOTIFICATION_CATEGORIES = [
  'learning',
  'coding',
  'assessment',
  'portfolio',
  'mentor',
  'jobs',
  'safety',
  'system',
] as const;

export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];

export interface BalaTalentNotification {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  targetTab: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationRow {
  id: string;
  category: NotificationCategory;
  title: string;
  body: string;
  target_tab: string | null;
  read_at: Date | string | null;
  created_at: Date | string;
}

export class NotificationError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'NotificationError';
    this.status = status;
    this.code = code;
  }
}

export function sanitizeNotificationLimit(raw: unknown, fallback = 30): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(1, Math.min(100, Math.trunc(num)));
}

export function mapNotificationRow(row: NotificationRow): BalaTalentNotification {
  const toIso = (val: Date | string | null): string | null => {
    if (val === null || val === undefined) return null;
    if (val instanceof Date) return val.toISOString();
    return String(val);
  };

  return {
    id: String(row.id),
    category: row.category,
    title: String(row.title),
    body: String(row.body ?? ''),
    targetTab: row.target_tab ?? null,
    readAt: toIso(row.read_at),
    createdAt: toIso(row.created_at) ?? new Date(0).toISOString(),
  };
}

export async function listUserNotifications(
  userId: string,
  limitRaw?: unknown,
): Promise<{ notifications: BalaTalentNotification[]; unreadCount: number }> {
  const limit = sanitizeNotificationLimit(limitRaw);
  const [listRes, countRes] = await Promise.all([
    pool.query<NotificationRow>(
      `SELECT id, category, title, body, target_tab, read_at, created_at
       FROM balatalent_notifications
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT $2`,
      [userId, limit],
    ),
    pool.query<{ unread_count: number }>(
      `SELECT COUNT(*)::int AS unread_count
       FROM balatalent_notifications
       WHERE user_id = $1 AND read_at IS NULL`,
      [userId],
    ),
  ]);

  return {
    notifications: listRes.rows.map(mapNotificationRow),
    unreadCount: Number(countRes.rows[0]?.unread_count ?? 0),
  };
}

export async function markNotificationRead(
  userId: string,
  notificationId: string,
  actor: AuditActor,
): Promise<{ notification: BalaTalentNotification; alreadyRead: boolean }> {
  return runAuditedTransaction(pool, async (client) => {
    const existingRes = await client.query<NotificationRow>(
      `SELECT id, category, title, body, target_tab, read_at, created_at
       FROM balatalent_notifications
       WHERE id = $1 AND user_id = $2
       LIMIT 1`,
      [notificationId, userId],
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new NotificationError(404, 'notification_not_found', 'Notification not found.');
    }
    if (existing.read_at !== null) {
      return { notification: mapNotificationRow(existing), alreadyRead: true };
    }

    const updatedRes = await client.query<NotificationRow>(
      `UPDATE balatalent_notifications
       SET read_at = now()
       WHERE id = $1 AND user_id = $2
       RETURNING id, category, title, body, target_tab, read_at, created_at`,
      [notificationId, userId],
    );
    const updated = updatedRes.rows[0]!;

    await recordAuditEvent(client, {
      action: 'balatalent.notification_read',
      actor,
      organizationId: userId,
      resourceId: updated.id,
      metadata: {
        category: updated.category,
      },
    });

    return { notification: mapNotificationRow(updated), alreadyRead: false };
  });
}

export async function markAllNotificationsRead(
  userId: string,
  actor: AuditActor,
): Promise<{ updatedCount: number }> {
  return runAuditedTransaction(pool, async (client) => {
    const res = await client.query(
      `UPDATE balatalent_notifications
       SET read_at = now()
       WHERE user_id = $1 AND read_at IS NULL`,
      [userId],
    );
    const updatedCount = Number(res.rowCount ?? 0);

    if (updatedCount > 0) {
      await recordAuditEvent(client, {
        action: 'balatalent.notifications_marked_all_read',
        actor,
        organizationId: userId,
        metadata: {
          updated_count: updatedCount,
        },
      });
    }

    return { updatedCount };
  });
}

export interface CreateNotificationInput {
  userId: string;
  institutionId?: string | null;
  category: NotificationCategory;
  title: string;
  body?: string;
  targetTab?: string | null;
}

export interface NormalizedNotificationInput {
  userId: string;
  institutionId: string | null;
  category: NotificationCategory;
  title: string;
  body: string;
  targetTab: string | null;
}

export function normalizeNotificationInput(
  input: CreateNotificationInput,
): NormalizedNotificationInput {
  const userId = String(input.userId ?? '').trim();
  if (!userId) {
    throw new NotificationError(400, 'invalid_notification_recipient', 'Notification recipient is required.');
  }

  const title = String(input.title ?? '').trim().slice(0, 160);
  if (!title) {
    throw new NotificationError(400, 'invalid_notification_title', 'Notification title is required.');
  }

  const rawInstitutionId = input.institutionId === undefined || input.institutionId === null
    ? ''
    : String(input.institutionId).trim();
  const body = String(input.body ?? '').trim().slice(0, 600);
  const rawTargetTab = input.targetTab === undefined || input.targetTab === null
    ? ''
    : String(input.targetTab).trim().slice(0, 64);

  return {
    userId,
    institutionId: rawInstitutionId ? rawInstitutionId : null,
    category: input.category,
    title,
    body,
    targetTab: rawTargetTab ? rawTargetTab : null,
  };
}

export async function createNotification(
  input: CreateNotificationInput,
): Promise<BalaTalentNotification> {
  const normalized = normalizeNotificationInput(input);
  const id = `btntf_${randomUUID()}`;
  const res = await pool.query<NotificationRow>(
    `INSERT INTO balatalent_notifications
       (id, user_id, institution_id, category, title, body, target_tab)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING id, category, title, body, target_tab, read_at, created_at`,
    [
      id,
      normalized.userId,
      normalized.institutionId,
      normalized.category,
      normalized.title,
      normalized.body,
      normalized.targetTab,
    ],
  );
  return mapNotificationRow(res.rows[0]!);
}

export const NON_DISABLEABLE_NOTIFICATION_CATEGORIES = ['safety'] as const;

export type NotificationPreferences = Record<NotificationCategory, boolean>;

export interface NotificationPreferenceRow {
  category: NotificationCategory;
  enabled: boolean;
}

export interface UnreadSummaryRow {
  category: NotificationCategory;
  unread_count: number;
}

export interface UnreadNotificationSummary {
  totalUnread: number;
  byCategory: Record<NotificationCategory, number>;
}

export function buildNotificationPreferences(
  rows: readonly NotificationPreferenceRow[],
): NotificationPreferences {
  const prefs = Object.fromEntries(
    NOTIFICATION_CATEGORIES.map((category) => [category, true]),
  ) as NotificationPreferences;

  for (const row of rows) {
    if (NOTIFICATION_CATEGORIES.includes(row.category)) {
      prefs[row.category] = row.category === 'safety' ? true : Boolean(row.enabled);
    }
  }
  prefs.safety = true;
  return prefs;
}

export function normalizeNotificationPreferencesPatch(
  raw: unknown,
): Partial<NotificationPreferences> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new NotificationError(
      400,
      'invalid_notification_preferences',
      'Notification preferences payload must be an object mapping categories to booleans.',
    );
  }

  const record = raw as Record<string, unknown>;
  const source =
    record.preferences && typeof record.preferences === 'object' && !Array.isArray(record.preferences)
      ? (record.preferences as Record<string, unknown>)
      : record;

  const patch: Partial<NotificationPreferences> = {};
  for (const [key, value] of Object.entries(source)) {
    if (!NOTIFICATION_CATEGORIES.includes(key as NotificationCategory)) {
      continue;
    }
    const category = key as NotificationCategory;
    if (typeof value !== 'boolean') {
      throw new NotificationError(
        400,
        'invalid_notification_preferences',
        `Preference value for "${category}" must be a boolean.`,
      );
    }
    if (category === 'safety' && value === false) {
      throw new NotificationError(
        400,
        'safety_notifications_required',
        'Youth-safety policy (ADR-002): safety notifications cannot be disabled.',
      );
    }
    patch[category] = value;
  }

  if (Object.keys(patch).length === 0) {
    throw new NotificationError(
      400,
      'invalid_notification_preferences',
      'Provide at least one valid notification category preference to update.',
    );
  }

  return patch;
}

export function buildUnreadSummary(
  rows: readonly UnreadSummaryRow[],
): UnreadNotificationSummary {
  const byCategory = Object.fromEntries(
    NOTIFICATION_CATEGORIES.map((category) => [category, 0]),
  ) as Record<NotificationCategory, number>;

  let totalUnread = 0;
  for (const row of rows) {
    if (!NOTIFICATION_CATEGORIES.includes(row.category)) continue;
    const count = Math.max(0, Math.trunc(Number(row.unread_count ?? 0)));
    byCategory[row.category] = count;
    totalUnread += count;
  }

  return { totalUnread, byCategory };
}

export async function getUnreadNotificationSummary(
  userId: string,
): Promise<UnreadNotificationSummary> {
  const res = await pool.query<UnreadSummaryRow>(
    `SELECT category, COUNT(*)::int AS unread_count
     FROM balatalent_notifications
     WHERE user_id = $1 AND read_at IS NULL
     GROUP BY category`,
    [userId],
  );
  return buildUnreadSummary(res.rows);
}

export async function getUserNotificationPreferences(
  userId: string,
): Promise<NotificationPreferences> {
  const res = await pool.query<NotificationPreferenceRow>(
    `SELECT category, enabled
     FROM balatalent_notification_preferences
     WHERE user_id = $1`,
    [userId],
  );
  return buildNotificationPreferences(res.rows);
}

export async function isNotificationCategoryEnabled(
  userId: string,
  category: NotificationCategory,
): Promise<boolean> {
  if (category === 'safety') return true;
  const res = await pool.query<{ enabled: boolean }>(
    `SELECT enabled
     FROM balatalent_notification_preferences
     WHERE user_id = $1 AND category = $2
     LIMIT 1`,
    [userId, category],
  );
  if (res.rows.length === 0) return true;
  return Boolean(res.rows[0]!.enabled);
}

export async function updateUserNotificationPreferences(
  userId: string,
  rawPatch: unknown,
  actor: AuditActor,
): Promise<NotificationPreferences> {
  const patch = normalizeNotificationPreferencesPatch(rawPatch);
  const updatedCategories = Object.keys(patch) as NotificationCategory[];

  return runAuditedTransaction(pool, async (client) => {
    for (const category of updatedCategories) {
      const enabled = category === 'safety' ? true : Boolean(patch[category]);
      await client.query(
        `INSERT INTO balatalent_notification_preferences (user_id, category, enabled, updated_at)
         VALUES ($1, $2, $3, now())
         ON CONFLICT (user_id, category)
         DO UPDATE SET enabled = EXCLUDED.enabled, updated_at = now()`,
        [userId, category, enabled],
      );
    }

    const res = await client.query<NotificationPreferenceRow>(
      `SELECT category, enabled
       FROM balatalent_notification_preferences
       WHERE user_id = $1`,
      [userId],
    );
    const effective = buildNotificationPreferences(res.rows);
    const disabledCategories = NOTIFICATION_CATEGORIES.filter((cat) => !effective[cat]);

    await recordAuditEvent(client, {
      action: 'balatalent.notification_preferences_updated',
      actor,
      organizationId: userId,
      metadata: {
        updated_categories: updatedCategories,
        disabled_categories: disabledCategories,
      },
    });

    return effective;
  });
}

/**
 * Best-effort notification producer wrapper so notification persistence failures
 * never block or roll back primary user actions. Respects user category
 * preferences (except non-disableable 'safety' per ADR-002). Logs non-secret
 * error details only.
 */
export async function tryCreateNotification(
  input: CreateNotificationInput,
): Promise<BalaTalentNotification | null> {
  try {
    const enabled = await isNotificationCategoryEnabled(input.userId, input.category);
    if (!enabled) {
      return null;
    }
    return await createNotification(input);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown_error';
    console.warn(`[balatalent:notifications] failed to emit ${input.category} notification: ${message}`);
    return null;
  }
}

// ---------------------------------------------------------------------------
// Phase 036: Platform Admin Notification Broadcast Drafts (ADR-002 safe)
// ---------------------------------------------------------------------------
export const BROADCAST_SCOPES = ['platform', 'institution'] as const;
export type BroadcastScope = (typeof BROADCAST_SCOPES)[number];

export const BROADCAST_AUDIENCES = ['candidate', 'center', 'all'] as const;
export type BroadcastAudienceRole = (typeof BROADCAST_AUDIENCES)[number];

export const BROADCAST_STATUSES = ['draft', 'ready_for_review', 'archived'] as const;
export type BroadcastStatus = (typeof BROADCAST_STATUSES)[number];

export interface NotificationBroadcastDraft {
  id: string;
  scope: BroadcastScope;
  institutionId: string | null;
  audienceRole: BroadcastAudienceRole;
  category: NotificationCategory;
  title: string;
  body: string;
  targetTab: string | null;
  status: BroadcastStatus;
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
}

export interface NotificationBroadcastRow {
  id: string;
  scope: BroadcastScope;
  institution_id: string | null;
  audience_role: BroadcastAudienceRole;
  category: NotificationCategory;
  title: string;
  body: string;
  target_tab: string | null;
  status: BroadcastStatus;
  created_by_user_id: string;
  created_at: Date | string;
  updated_at: Date | string;
}

export interface NormalizedBroadcastDraftInput {
  scope: BroadcastScope;
  institutionId: string | null;
  audienceRole: BroadcastAudienceRole;
  category: NotificationCategory;
  title: string;
  body: string;
  targetTab: string | null;
}

export function normalizeBroadcastDraftInput(raw: unknown): NormalizedBroadcastDraftInput {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new NotificationError(400, 'invalid_broadcast_draft', 'Broadcast draft payload must be an object.');
  }
  const record = raw as Record<string, unknown>;

  const scope = String(record.scope ?? '').trim() as BroadcastScope;
  if (!BROADCAST_SCOPES.includes(scope)) {
    throw new NotificationError(400, 'invalid_broadcast_scope', 'Broadcast scope must be "platform" or "institution".');
  }

  const rawInstitutionId = record.institutionId === undefined || record.institutionId === null
    ? ''
    : String(record.institutionId).trim();
  if (scope === 'institution' && !rawInstitutionId) {
    throw new NotificationError(400, 'institution_id_required', 'Institution-scoped broadcasts require an institutionId.');
  }
  if (scope === 'platform' && rawInstitutionId) {
    throw new NotificationError(400, 'unexpected_institution_id', 'Platform-scoped broadcasts cannot specify an institutionId.');
  }

  const audienceRole = String(record.audienceRole ?? '').trim() as BroadcastAudienceRole;
  if (!BROADCAST_AUDIENCES.includes(audienceRole)) {
    throw new NotificationError(400, 'invalid_broadcast_audience', 'Audience role must be "candidate", "center", or "all".');
  }

  const category = String(record.category ?? '').trim() as NotificationCategory;
  if (!NOTIFICATION_CATEGORIES.includes(category)) {
    throw new NotificationError(400, 'invalid_broadcast_category', 'Invalid notification category.');
  }

  // ADR-002 youth-safety: recruitment/jobs notices cannot target minor-accessible learner audiences.
  if (category === 'jobs' && audienceRole !== 'center') {
    throw new NotificationError(
      400,
      'youth_safety_broadcast_denied',
      'Youth-safety policy (ADR-002): jobs broadcast drafts can only target "center" accounts.',
    );
  }

  const title = String(record.title ?? '').trim().slice(0, 160);
  if (!title) {
    throw new NotificationError(400, 'invalid_notification_title', 'Notification title is required.');
  }

  const body = String(record.body ?? '').trim().slice(0, 600);
  const rawTargetTab = record.targetTab === undefined || record.targetTab === null
    ? ''
    : String(record.targetTab).trim().slice(0, 64);

  return {
    scope,
    institutionId: scope === 'institution' ? rawInstitutionId : null,
    audienceRole,
    category,
    title,
    body,
    targetTab: rawTargetTab ? rawTargetTab : null,
  };
}

export function isValidBroadcastStatusTransition(from: BroadcastStatus, to: BroadcastStatus): boolean {
  if (from === to) return false;
  if (from === 'draft') return to === 'ready_for_review' || to === 'archived';
  if (from === 'ready_for_review') return to === 'draft' || to === 'archived';
  if (from === 'archived') return to === 'draft';
  return false;
}

export function mapBroadcastRow(row: NotificationBroadcastRow): NotificationBroadcastDraft {
  const toIso = (val: Date | string): string => (val instanceof Date ? val.toISOString() : String(val));
  return {
    id: String(row.id),
    scope: row.scope,
    institutionId: row.institution_id ?? null,
    audienceRole: row.audience_role,
    category: row.category,
    title: String(row.title),
    body: String(row.body ?? ''),
    targetTab: row.target_tab ?? null,
    status: row.status,
    createdByUserId: String(row.created_by_user_id),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

export async function listBroadcastDrafts(limitRaw?: unknown): Promise<NotificationBroadcastDraft[]> {
  const limit = sanitizeNotificationLimit(limitRaw, 50);
  const res = await pool.query<NotificationBroadcastRow>(
    `SELECT id, scope, institution_id, audience_role, category, title, body, target_tab,
            status, created_by_user_id, created_at, updated_at
     FROM balatalent_notification_broadcasts
     ORDER BY created_at DESC
     LIMIT $1`,
    [limit],
  );
  return res.rows.map(mapBroadcastRow);
}

export async function createBroadcastDraft(
  rawInput: unknown,
  createdByUserId: string,
  actor: AuditActor,
): Promise<NotificationBroadcastDraft> {
  const normalized = normalizeBroadcastDraftInput(rawInput);
  const id = `btbcast_${randomUUID()}`;

  return runAuditedTransaction(pool, async (client) => {
    const res = await client.query<NotificationBroadcastRow>(
      `INSERT INTO balatalent_notification_broadcasts
         (id, scope, institution_id, audience_role, category, title, body, target_tab, status, created_by_user_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'draft', $9)
       RETURNING id, scope, institution_id, audience_role, category, title, body, target_tab,
                 status, created_by_user_id, created_at, updated_at`,
      [
        id,
        normalized.scope,
        normalized.institutionId,
        normalized.audienceRole,
        normalized.category,
        normalized.title,
        normalized.body,
        normalized.targetTab,
        createdByUserId,
      ],
    );
    const created = res.rows[0]!;

    await recordAuditEvent(client, {
      action: 'balatalent.notification_broadcast_created',
      actor,
      organizationId: normalized.institutionId,
      resourceId: created.id,
      metadata: {
        scope: created.scope,
        audience_role: created.audience_role,
        notification_category: created.category,
        status: created.status,
      },
    });

    return mapBroadcastRow(created);
  });
}

export async function transitionBroadcastDraftStatus(
  broadcastId: string,
  rawStatus: unknown,
  actor: AuditActor,
): Promise<NotificationBroadcastDraft> {
  const nextStatus = String(rawStatus ?? '').trim() as BroadcastStatus;
  if (!BROADCAST_STATUSES.includes(nextStatus)) {
    throw new NotificationError(400, 'invalid_broadcast_status', 'Broadcast status must be "draft", "ready_for_review", or "archived".');
  }

  return runAuditedTransaction(pool, async (client) => {
    const existingRes = await client.query<NotificationBroadcastRow>(
      `SELECT id, scope, institution_id, audience_role, category, title, body, target_tab,
              status, created_by_user_id, created_at, updated_at
       FROM balatalent_notification_broadcasts
       WHERE id = $1
       LIMIT 1`,
      [broadcastId],
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      throw new NotificationError(404, 'broadcast_not_found', 'Broadcast draft not found.');
    }
    if (!isValidBroadcastStatusTransition(existing.status, nextStatus)) {
      throw new NotificationError(
        409,
        'invalid_broadcast_transition',
        `Cannot transition broadcast draft from "${existing.status}" to "${nextStatus}".`,
      );
    }

    const updatedRes = await client.query<NotificationBroadcastRow>(
      `UPDATE balatalent_notification_broadcasts
       SET status = $2, updated_at = now()
       WHERE id = $1
       RETURNING id, scope, institution_id, audience_role, category, title, body, target_tab,
                 status, created_by_user_id, created_at, updated_at`,
      [broadcastId, nextStatus],
    );
    const updated = updatedRes.rows[0]!;

    await recordAuditEvent(client, {
      action: 'balatalent.notification_broadcast_status_changed',
      actor,
      organizationId: updated.institution_id,
      resourceId: updated.id,
      metadata: {
        previous_status: existing.status,
        new_status: updated.status,
      },
    });

    return mapBroadcastRow(updated);
  });
}
