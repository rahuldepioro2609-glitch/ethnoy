import { randomUUID } from 'node:crypto';
import {
  type AuditActor,
  recordAuditEvent,
  recordRefusedAuditEvent,
  runAuditedTransaction,
} from '../audit.js';
import { pool } from '../db.js';
import {
  AiUnavailableError,
  buildYouthSafeSystemInstruction,
  generateMentorReply,
  getMentorProviderStatus,
} from './aiClient.js';
import { getOrCreateBalaTalentProfile } from './profileService.js';
import type {
  AgeBand,
  BalaTalentMentorMessage,
  BalaTalentMentorProviderStatus,
  BalaTalentMentorSession,
  CreateMentorSessionInput,
  MentorMode,
  MentorSessionStatus,
  SendMentorMessageInput,
} from './types.js';

export const MAX_MENTOR_TURNS_PER_24H = 30;

export class MentorResourceError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'MentorResourceError';
    this.status = status;
    this.code = code;
  }
}

interface SessionRow {
  id: string;
  user_id: string;
  institution_id: string | null;
  mode: MentorMode;
  title: string;
  age_band_snapshot: AgeBand;
  status: MentorSessionStatus;
  message_count: number;
  last_message_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface MessageRow {
  id: string;
  session_id: string;
  user_id: string;
  role: 'user' | 'assistant';
  content: string;
  provider: string;
  model_name: string | null;
  prompt_tokens: number | null;
  output_tokens: number | null;
  created_at: Date | string;
}

function toIso(value: Date | string | null): string | null {
  if (value === null) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

function mapSession(row: SessionRow): BalaTalentMentorSession {
  return {
    id: row.id,
    userId: row.user_id,
    institutionId: row.institution_id,
    mode: row.mode,
    title: row.title,
    ageBandSnapshot: row.age_band_snapshot,
    status: row.status,
    messageCount: Number(row.message_count ?? 0),
    lastMessageAt: toIso(row.last_message_at),
    createdAt: toIso(row.created_at)!,
    updatedAt: toIso(row.updated_at)!,
  };
}

function mapMessage(row: MessageRow): BalaTalentMentorMessage {
  return {
    id: row.id,
    sessionId: row.session_id,
    userId: row.user_id,
    role: row.role,
    content: row.content,
    provider: row.provider,
    modelName: row.model_name,
    promptTokens: row.prompt_tokens,
    outputTokens: row.output_tokens,
    createdAt: toIso(row.created_at)!,
  };
}

export function getMentorStatus(): BalaTalentMentorProviderStatus {
  return getMentorProviderStatus();
}

export async function listMentorSessions(userId: string): Promise<BalaTalentMentorSession[]> {
  const result = await pool.query<SessionRow>(
    `SELECT id, user_id, institution_id, mode, title, age_band_snapshot, status,
            message_count, last_message_at, created_at, updated_at
       FROM balatalent_mentor_sessions
      WHERE user_id = $1 AND removed_at IS NULL
      ORDER BY updated_at DESC
      LIMIT 50`,
    [userId],
  );
  return result.rows.map(mapSession);
}

export async function createMentorSession(
  userId: string,
  input: CreateMentorSessionInput,
  actor: AuditActor,
): Promise<BalaTalentMentorSession> {
  const profile = await getOrCreateBalaTalentProfile(userId);
  const id = `btms_${randomUUID()}`;

  return runAuditedTransaction(pool, async (client) => {
    const inserted = await client.query<SessionRow>(
      `INSERT INTO balatalent_mentor_sessions
         (id, user_id, institution_id, mode, title, age_band_snapshot, status, message_count)
       VALUES ($1, $2, $3, $4, $5, $6, 'active', 0)
       RETURNING id, user_id, institution_id, mode, title, age_band_snapshot, status,
                 message_count, last_message_at, created_at, updated_at`,
      [id, userId, profile.institutionId, input.mode, input.title, profile.ageBand],
    );
    const session = mapSession(inserted.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.mentor_session_created',
      actor,
      organizationId: profile.institutionId,
      resourceId: session.id,
      metadata: {
        mode: session.mode,
        age_band: session.ageBandSnapshot,
      },
    });
    return session;
  });
}

export async function getMentorSessionDetail(
  userId: string,
  sessionId: string,
): Promise<{
  session: BalaTalentMentorSession;
  messages: BalaTalentMentorMessage[];
  providerStatus: BalaTalentMentorProviderStatus;
}> {
  const sessionRes = await pool.query<SessionRow>(
    `SELECT id, user_id, institution_id, mode, title, age_band_snapshot, status,
            message_count, last_message_at, created_at, updated_at
       FROM balatalent_mentor_sessions
      WHERE id = $1 AND user_id = $2 AND removed_at IS NULL
      LIMIT 1`,
    [sessionId, userId],
  );
  const row = sessionRes.rows[0];
  if (!row) {
    throw new MentorResourceError(404, 'mentor_session_not_found', 'Mentor session not found.');
  }

  const msgRes = await pool.query<MessageRow>(
    `SELECT id, session_id, user_id, role, content, provider, model_name,
            prompt_tokens, output_tokens, created_at
       FROM balatalent_mentor_messages
      WHERE session_id = $1 AND user_id = $2
      ORDER BY created_at ASC
      LIMIT 100`,
    [sessionId, userId],
  );

  return {
    session: mapSession(row),
    messages: msgRes.rows.map(mapMessage),
    providerStatus: getMentorProviderStatus(),
  };
}

export async function archiveMentorSession(
  userId: string,
  sessionId: string,
  actor: AuditActor,
): Promise<BalaTalentMentorSession> {
  return runAuditedTransaction(pool, async (client) => {
    const existing = await client.query<SessionRow>(
      `SELECT id, user_id, institution_id, mode, title, age_band_snapshot, status,
              message_count, last_message_at, created_at, updated_at
         FROM balatalent_mentor_sessions
        WHERE id = $1 AND user_id = $2 AND removed_at IS NULL
        FOR UPDATE`,
      [sessionId, userId],
    );
    const current = existing.rows[0];
    if (!current) {
      throw new MentorResourceError(404, 'mentor_session_not_found', 'Mentor session not found.');
    }

    const updated = await client.query<SessionRow>(
      `UPDATE balatalent_mentor_sessions
          SET status = 'archived',
              updated_at = now()
        WHERE id = $1
      RETURNING id, user_id, institution_id, mode, title, age_band_snapshot, status,
                message_count, last_message_at, created_at, updated_at`,
      [sessionId],
    );
    const session = mapSession(updated.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.mentor_session_archived',
      actor,
      organizationId: session.institutionId,
      resourceId: session.id,
      metadata: {
        mode: session.mode,
      },
    });
    return session;
  });
}

export async function sendMentorMessage(
  userId: string,
  sessionId: string,
  input: SendMentorMessageInput,
  actor: AuditActor,
): Promise<{
  session: BalaTalentMentorSession;
  userMessage: BalaTalentMentorMessage;
  assistantMessage: BalaTalentMentorMessage;
}> {
  const profile = await getOrCreateBalaTalentProfile(userId);

  const sessionRes = await pool.query<SessionRow>(
    `SELECT id, user_id, institution_id, mode, title, age_band_snapshot, status,
            message_count, last_message_at, created_at, updated_at
       FROM balatalent_mentor_sessions
      WHERE id = $1 AND user_id = $2 AND removed_at IS NULL
      LIMIT 1`,
    [sessionId, userId],
  );
  const sessionRow = sessionRes.rows[0];
  if (!sessionRow) {
    throw new MentorResourceError(404, 'mentor_session_not_found', 'Mentor session not found.');
  }
  if (sessionRow.status !== 'active') {
    throw new MentorResourceError(
      400,
      'mentor_session_archived',
      'Cannot send messages to an archived mentor session.',
    );
  }

  // Enforce per-user 24-hour turn budget before calling upstream AI (ADR-004).
  const rateRes = await pool.query<{ count: string }>(
    `SELECT count(*)::text AS count
       FROM balatalent_mentor_messages
      WHERE user_id = $1
        AND role = 'user'
        AND created_at >= now() - interval '24 hours'`,
    [userId],
  );
  const usedTurns = Number(rateRes.rows[0]?.count ?? 0);
  if (usedTurns >= MAX_MENTOR_TURNS_PER_24H) {
    throw new MentorResourceError(
      429,
      'mentor_daily_limit_reached',
      `Daily AI mentor limit (${MAX_MENTOR_TURNS_PER_24H} turns per 24 hours) reached. Please try again later.`,
    );
  }

  const historyRes = await pool.query<{ role: 'user' | 'assistant'; content: string }>(
    `SELECT role, content
       FROM balatalent_mentor_messages
      WHERE session_id = $1 AND user_id = $2
      ORDER BY created_at DESC
      LIMIT 12`,
    [sessionId, userId],
  );
  const history = [...historyRes.rows].reverse();

  const systemInstruction = buildYouthSafeSystemInstruction(profile.ageBand, sessionRow.mode);

  let reply;
  try {
    reply = await generateMentorReply({
      systemInstruction,
      history,
      userMessage: input.content,
    });
  } catch (error) {
    if (error instanceof AiUnavailableError) {
      await recordRefusedAuditEvent(pool, {
        action: 'balatalent.mentor_turn_unavailable',
        actor,
        outcome: 'failed',
        reasonCode: error.reason,
        organizationId: sessionRow.institution_id,
        resourceId: sessionId,
        metadata: {
          mode: sessionRow.mode,
          provider: 'gemini',
          retryable: error.retryable,
        },
      });
    }
    throw error;
  }

  // Persist user message + verified upstream assistant reply atomically.
  return runAuditedTransaction(pool, async (client) => {
    const userMsgId = `btmm_${randomUUID()}`;
    const assistantMsgId = `btmm_${randomUUID()}`;

    const userMsgRes = await client.query<MessageRow>(
      `INSERT INTO balatalent_mentor_messages
         (id, session_id, user_id, role, content, provider)
       VALUES ($1, $2, $3, 'user', $4, 'user')
       RETURNING id, session_id, user_id, role, content, provider, model_name,
                 prompt_tokens, output_tokens, created_at`,
      [userMsgId, sessionId, userId, input.content],
    );

    const assistantMsgRes = await client.query<MessageRow>(
      `INSERT INTO balatalent_mentor_messages
         (id, session_id, user_id, role, content, provider, model_name, prompt_tokens, output_tokens)
       VALUES ($1, $2, $3, 'assistant', $4, $5, $6, $7, $8)
       RETURNING id, session_id, user_id, role, content, provider, model_name,
                 prompt_tokens, output_tokens, created_at`,
      [
        assistantMsgId,
        sessionId,
        userId,
        reply.text,
        reply.provider,
        reply.model,
        reply.promptTokens,
        reply.outputTokens,
      ],
    );

    const updatedSessionRes = await client.query<SessionRow>(
      `UPDATE balatalent_mentor_sessions
          SET message_count = message_count + 2,
              last_message_at = now(),
              updated_at = now()
        WHERE id = $1
      RETURNING id, user_id, institution_id, mode, title, age_band_snapshot, status,
                message_count, last_message_at, created_at, updated_at`,
      [sessionId],
    );

    await recordAuditEvent(client, {
      action: 'balatalent.mentor_turn_completed',
      actor,
      organizationId: sessionRow.institution_id,
      resourceId: sessionId,
      metadata: {
        mode: sessionRow.mode,
        provider: reply.provider,
        model_name: reply.model,
      },
    });

    return {
      session: mapSession(updatedSessionRes.rows[0]),
      userMessage: mapMessage(userMsgRes.rows[0]),
      assistantMessage: mapMessage(assistantMsgRes.rows[0]),
    };
  });
}
