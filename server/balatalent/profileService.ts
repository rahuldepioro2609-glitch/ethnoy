import { randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { type AuditActor, recordAuditEvent, runAuditedTransaction } from '../audit.js';
import { pool } from '../db.js';
import type {
  AgeBand,
  BalaTalentConsentRecord,
  BalaTalentProfile,
  ConsentDecision,
  ConsentType,
  GuardianConsentStatus,
  ProfileVisibility,
  RecordConsentInput,
  UpdateProfileInput,
} from './types.js';
import { validateProfileMutation } from './youthSafety.js';

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value ?? '');
}

function toDateOnly(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const text = String(value);
  return text.length >= 10 ? text.slice(0, 10) : text;
}

function mapProfileRow(row: Record<string, unknown>): BalaTalentProfile {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    institutionId: row.institution_id ? String(row.institution_id) : null,
    ageBand: String(row.age_band) as AgeBand,
    dateOfBirth: toDateOnly(row.date_of_birth),
    guardianConsentStatus: String(row.guardian_consent_status) as GuardianConsentStatus,
    profileVisibility: String(row.profile_visibility) as ProfileVisibility,
    recruitmentEnabled: row.recruitment_enabled === true,
    headline: String(row.headline ?? ''),
    bio: String(row.bio ?? ''),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapConsentRow(row: Record<string, unknown>): BalaTalentConsentRecord {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    institutionId: row.institution_id ? String(row.institution_id) : null,
    consentType: String(row.consent_type) as ConsentType,
    decision: String(row.decision) as ConsentDecision,
    guardianName: row.guardian_name ? String(row.guardian_name) : null,
    guardianContact: row.guardian_contact ? String(row.guardian_contact) : null,
    policyVersion: String(row.policy_version),
    evidenceJson: (row.evidence_json && typeof row.evidence_json === 'object'
      ? row.evidence_json
      : {}) as Record<string, unknown>,
    recordedByUserId: row.recorded_by_user_id ? String(row.recorded_by_user_id) : null,
    createdAt: toIso(row.created_at),
  };
}

const PROFILE_SELECT_COLUMNS = `id, user_id, institution_id, age_band, date_of_birth,
  guardian_consent_status, profile_visibility, recruitment_enabled, headline, bio, created_at, updated_at`;

async function ensureProfileRow(client: Pick<PoolClient, 'query'>, userId: string): Promise<BalaTalentProfile> {
  await client.query(
    `INSERT INTO balatalent_profiles (id, user_id, age_band, recruitment_enabled)
     VALUES ($1, $2, 'adult_18_plus', true)
     ON CONFLICT (user_id) DO NOTHING`,
    [randomUUID(), userId],
  );
  await client.query(
    `UPDATE balatalent_profiles
        SET age_band = 'adult_18_plus',
            recruitment_enabled = true,
            updated_at = now()
      WHERE user_id = $1
        AND removed_at IS NULL
        AND age_band = 'unknown'
        AND recruitment_enabled = false`,
    [userId],
  );
  const { rows } = await client.query(
    `SELECT ${PROFILE_SELECT_COLUMNS}
       FROM balatalent_profiles
      WHERE user_id = $1 AND removed_at IS NULL
      LIMIT 1`,
    [userId],
  );
  if (!rows[0]) {
    throw new Error('BalaTalent profile is unavailable for this account.');
  }
  return mapProfileRow(rows[0]);
}

export async function getOrCreateBalaTalentProfile(userId: string): Promise<BalaTalentProfile> {
  return ensureProfileRow(pool, userId);
}

export async function updateBalaTalentProfile(
  userId: string,
  patch: UpdateProfileInput,
  actor: AuditActor,
): Promise<BalaTalentProfile> {
  return runAuditedTransaction(pool, async (client) => {
    await client.query(
      `INSERT INTO balatalent_profiles (id, user_id, age_band, recruitment_enabled)
       VALUES ($1, $2, 'adult_18_plus', true)
       ON CONFLICT (user_id) DO NOTHING`,
      [randomUUID(), userId],
    );
    const { rows: locked } = await client.query(
      `SELECT ${PROFILE_SELECT_COLUMNS}
         FROM balatalent_profiles
        WHERE user_id = $1 AND removed_at IS NULL
        FOR UPDATE`,
      [userId],
    );
    if (!locked[0]) {
      throw new Error('BalaTalent profile is unavailable for this account.');
    }
    const current = mapProfileRow(locked[0]);
    const validated = validateProfileMutation(current, patch);

    if (validated.changedFields.length === 0) {
      return current;
    }

    const { rows: updated } = await client.query(
      `UPDATE balatalent_profiles
          SET age_band = $2,
              date_of_birth = $3,
              profile_visibility = $4,
              recruitment_enabled = $5,
              headline = $6,
              bio = $7,
              updated_at = now()
        WHERE id = $1 AND removed_at IS NULL
      RETURNING ${PROFILE_SELECT_COLUMNS}`,
      [
        current.id,
        validated.ageBand,
        validated.dateOfBirth,
        validated.profileVisibility,
        validated.recruitmentEnabled,
        validated.headline,
        validated.bio,
      ],
    );
    const nextProfile = mapProfileRow(updated[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.profile_updated',
      actor,
      organizationId: nextProfile.institutionId,
      resourceId: nextProfile.id,
      metadata: {
        age_band: nextProfile.ageBand,
        profile_visibility: nextProfile.profileVisibility,
        recruitment_enabled: nextProfile.recruitmentEnabled,
        changed_fields: validated.changedFields,
      },
    });
    return nextProfile;
  });
}

export async function listBalaTalentConsents(userId: string): Promise<BalaTalentConsentRecord[]> {
  const { rows } = await pool.query(
    `SELECT id, user_id, institution_id, consent_type, decision, guardian_name,
            guardian_contact, policy_version, evidence_json, recorded_by_user_id, created_at
       FROM balatalent_consent_records
      WHERE user_id = $1
      ORDER BY created_at DESC
      LIMIT 50`,
    [userId],
  );
  return rows.map(mapConsentRow);
}

export async function recordBalaTalentConsent(
  userId: string,
  input: RecordConsentInput,
  actor: AuditActor,
  recordedByUserId: string,
): Promise<BalaTalentConsentRecord> {
  return runAuditedTransaction(pool, async (client) => {
    const profile = await ensureProfileRow(client, userId);
    const consentId = randomUUID();
    const { rows } = await client.query(
      `INSERT INTO balatalent_consent_records
         (id, user_id, institution_id, consent_type, decision, guardian_name,
          guardian_contact, policy_version, evidence_json, recorded_by_user_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10)
       RETURNING id, user_id, institution_id, consent_type, decision, guardian_name,
                 guardian_contact, policy_version, evidence_json, recorded_by_user_id, created_at`,
      [
        consentId,
        userId,
        profile.institutionId,
        input.consentType,
        input.decision,
        input.guardianName ?? null,
        input.guardianContact ?? null,
        input.policyVersion,
        JSON.stringify(input.evidenceJson ?? {}),
        recordedByUserId,
      ],
    );

    if (input.consentType === 'guardian_learning' || input.consentType === 'guardian_internship') {
      const nextGuardianStatus: GuardianConsentStatus =
        input.decision === 'granted' ? 'verified' : input.decision === 'revoked' ? 'revoked' : 'pending';
      await client.query(
        `UPDATE balatalent_profiles
            SET guardian_consent_status = $2,
                updated_at = now()
          WHERE id = $1 AND removed_at IS NULL`,
        [profile.id, nextGuardianStatus],
      );
    }

    await recordAuditEvent(client, {
      action: 'balatalent.consent_recorded',
      actor,
      organizationId: profile.institutionId,
      resourceId: consentId,
      metadata: {
        consent_type: input.consentType,
        decision: input.decision,
        policy_version: input.policyVersion,
      },
    });
    return mapConsentRow(rows[0]);
  });
}
