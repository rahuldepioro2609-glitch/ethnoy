import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import {
  type AuditActor,
  recordAuditEvent,
  runAuditedTransaction,
} from '../audit.js';
import { pool } from '../db.js';
import { getOrCreateBalaTalentProfile } from './profileService.js';
import { evaluateCapabilities } from './youthSafety.js';

export class PlacementDriveError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'PlacementDriveError';
    this.status = status;
    this.code = code;
  }
}

export const DRIVE_MODES = ['online', 'onsite', 'hybrid'] as const;
export type DriveMode = (typeof DRIVE_MODES)[number];

export const DRIVE_STATUSES = ['draft', 'published', 'closed', 'archived'] as const;
export type DriveStatus = (typeof DRIVE_STATUSES)[number];

export const SLOT_STATUSES = ['open', 'booked', 'cancelled'] as const;
export type SlotStatus = (typeof SLOT_STATUSES)[number];

export const createPlacementDriveSchema = z.object({
  title: z.string().trim().min(2).max(160),
  organizationName: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000).default(''),
  postingId: z.string().trim().min(1).max(120).nullable().optional(),
  mode: z.enum(DRIVE_MODES),
  venueOrLinkLabel: z.string().trim().max(200).default(''),
  meetingUrl: z.string().trim().max(500).nullable().optional(),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
}).strict();

export const updateDriveStatusSchema = z.object({
  status: z.enum(DRIVE_STATUSES),
}).strict();

export const createInterviewSlotSchema = z.object({
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }),
}).strict();

export type CreatePlacementDriveInput = z.infer<typeof createPlacementDriveSchema>;
export type CreateInterviewSlotInput = z.infer<typeof createInterviewSlotSchema>;

export interface BalaTalentPlacementDrive {
  id: string;
  institutionId: string | null;
  postingId: string | null;
  title: string;
  organizationName: string;
  description: string;
  mode: DriveMode;
  venueOrLinkLabel: string;
  meetingUrl: string | null;
  status: DriveStatus;
  adultOnly: true;
  startsAt: string;
  endsAt: string;
  createdByUserId: string;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BalaTalentInterviewSlot {
  id: string;
  driveId: string;
  institutionId: string | null;
  startsAt: string;
  endsAt: string;
  status: SlotStatus;
  bookedByUserId: string | null;
  bookedAgeBandSnapshot: 'adult_18_plus' | null;
  bookedAt: string | null;
  cancelledAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * Pure helper: validates optional meeting URLs are strictly https:// without embedded credentials.
 */
export function sanitizeDriveMeetingUrl(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.length > 500) {
    throw new PlacementDriveError(400, 'invalid_meeting_url', 'Meeting URL must be 500 characters or fewer.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new PlacementDriveError(400, 'invalid_meeting_url', 'Meeting URL is malformed.');
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    throw new PlacementDriveError(
      400,
      'invalid_meeting_url',
      'Only https:// meeting URLs without embedded credentials are permitted.',
    );
  }
  return trimmed;
}

/**
 * Pure helper: validates that a drive or slot time window has valid ISO timestamps with end > start.
 */
export function validateTimeWindow(startsAtIso: string, endsAtIso: string): { startMs: number; endMs: number } {
  const startMs = Date.parse(startsAtIso);
  const endMs = Date.parse(endsAtIso);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
    throw new PlacementDriveError(400, 'invalid_time_window', 'Start and end timestamps must be valid ISO dates.');
  }
  if (endMs <= startMs) {
    throw new PlacementDriveError(400, 'invalid_time_window', 'End time must be strictly after start time.');
  }
  return { startMs, endMs };
}

/**
 * Pure helper: enforces safe placement drive status transitions.
 */
export function assertDriveStatusTransition(current: DriveStatus, next: DriveStatus): void {
  if (current === next) return;
  if (current === 'archived') {
    throw new PlacementDriveError(409, 'invalid_drive_status_transition', 'Archived drives cannot be modified.');
  }
  const allowed: Record<DriveStatus, readonly DriveStatus[]> = {
    draft: ['published', 'archived'],
    published: ['closed', 'archived'],
    closed: ['published', 'archived'],
    archived: [],
  };
  if (!allowed[current].includes(next)) {
    throw new PlacementDriveError(
      409,
      'invalid_drive_status_transition',
      `Cannot transition placement drive from ${current} to ${next}.`,
    );
  }
}

/**
 * Pure helper: asserts a slot can be booked right now.
 */
export function assertSlotBookable(driveStatus: DriveStatus, slotStatus: SlotStatus): void {
  if (driveStatus !== 'published') {
    throw new PlacementDriveError(409, 'drive_not_open', 'Only published placement drives accept bookings.');
  }
  if (slotStatus === 'booked') {
    throw new PlacementDriveError(409, 'slot_already_booked', 'This interview slot has already been booked.');
  }
  if (slotStatus === 'cancelled') {
    throw new PlacementDriveError(409, 'slot_cancelled', 'Cancelled interview slots cannot be booked.');
  }
}

interface DriveRow {
  id: string;
  institution_id: string | null;
  posting_id: string | null;
  title: string;
  organization_name: string;
  description: string;
  mode: DriveMode;
  venue_or_link_label: string;
  meeting_url: string | null;
  status: DriveStatus;
  adult_only: boolean;
  starts_at: Date | string;
  ends_at: Date | string;
  created_by_user_id: string;
  published_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

interface SlotRow {
  id: string;
  drive_id: string;
  institution_id: string | null;
  starts_at: Date | string;
  ends_at: Date | string;
  status: SlotStatus;
  booked_by_user_id: string | null;
  booked_age_band_snapshot: 'adult_18_plus' | null;
  booked_at: Date | string | null;
  cancelled_at: Date | string | null;
  created_at: Date | string;
  updated_at: Date | string;
}

function toIso(value: Date | string | null): string | null {
  if (value === null) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

function mapDrive(row: DriveRow): BalaTalentPlacementDrive {
  return {
    id: row.id,
    institutionId: row.institution_id,
    postingId: row.posting_id,
    title: row.title,
    organizationName: row.organization_name,
    description: row.description,
    mode: row.mode,
    venueOrLinkLabel: row.venue_or_link_label,
    meetingUrl: row.meeting_url,
    status: row.status,
    adultOnly: true,
    startsAt: toIso(row.starts_at)!,
    endsAt: toIso(row.ends_at)!,
    createdByUserId: row.created_by_user_id,
    publishedAt: toIso(row.published_at),
    createdAt: toIso(row.created_at)!,
    updatedAt: toIso(row.updated_at)!,
  };
}

function mapSlot(row: SlotRow): BalaTalentInterviewSlot {
  return {
    id: row.id,
    driveId: row.drive_id,
    institutionId: row.institution_id,
    startsAt: toIso(row.starts_at)!,
    endsAt: toIso(row.ends_at)!,
    status: row.status,
    bookedByUserId: row.booked_by_user_id,
    bookedAgeBandSnapshot: row.booked_age_band_snapshot,
    bookedAt: toIso(row.booked_at),
    cancelledAt: toIso(row.cancelled_at),
    createdAt: toIso(row.created_at)!,
    updatedAt: toIso(row.updated_at)!,
  };
}

async function assertAdultRecruitmentEligible(userId: string) {
  const profile = await getOrCreateBalaTalentProfile(userId);
  const caps = evaluateCapabilities(profile);
  if (!caps.recruitmentEligible || !caps.recruitmentActive || profile.ageBand !== 'adult_18_plus') {
    throw new PlacementDriveError(
      403,
      'RECRUITMENT_AGE_GATE_BLOCKED',
      'Placement drives and interview slot booking require a verified 18+ Adult Learner profile with recruitment opt-in enabled.',
    );
  }
  return profile;
}

// ---------------------------------------------------------------------------
// Learner-facing (Exam surface, 18+ adult-only)
// ---------------------------------------------------------------------------

export async function listPublishedDrivesForLearner(userId: string): Promise<BalaTalentPlacementDrive[]> {
  const profile = await assertAdultRecruitmentEligible(userId);
  const res = await pool.query<DriveRow>(
    `SELECT id, institution_id, posting_id, title, organization_name, description,
            mode, venue_or_link_label, meeting_url, status, adult_only,
            starts_at, ends_at, created_by_user_id, published_at, created_at, updated_at
       FROM balatalent_placement_drives
      WHERE status = 'published'
        AND (institution_id IS NULL OR institution_id = $1)
      ORDER BY starts_at ASC
      LIMIT 100`,
    [profile.institutionId],
  );
  return res.rows.map(mapDrive);
}

export async function listDriveSlotsForLearner(
  userId: string,
  driveId: string,
): Promise<BalaTalentInterviewSlot[]> {
  const profile = await assertAdultRecruitmentEligible(userId);
  const driveRes = await pool.query<{ id: string }>(
    `SELECT id FROM balatalent_placement_drives
      WHERE id = $1 AND status = 'published'
        AND (institution_id IS NULL OR institution_id = $2)
      LIMIT 1`,
    [driveId, profile.institutionId],
  );
  if (!driveRes.rows[0]) {
    throw new PlacementDriveError(404, 'placement_drive_not_found', 'Published placement drive not found.');
  }
  const res = await pool.query<SlotRow>(
    `SELECT id, drive_id, institution_id, starts_at, ends_at, status,
            booked_by_user_id, booked_age_band_snapshot, booked_at, cancelled_at,
            created_at, updated_at
       FROM balatalent_interview_slots
      WHERE drive_id = $1
        AND (status = 'open' OR booked_by_user_id = $2)
      ORDER BY starts_at ASC
      LIMIT 200`,
    [driveId, userId],
  );
  // Mask other learners' user IDs defensively even though query already filters them out.
  return res.rows.map((r) => ({
    ...mapSlot(r),
    bookedByUserId: r.booked_by_user_id === userId ? r.booked_by_user_id : null,
  }));
}

export async function bookInterviewSlot(
  userId: string,
  driveId: string,
  slotId: string,
  actor: AuditActor,
): Promise<BalaTalentInterviewSlot> {
  const profile = await assertAdultRecruitmentEligible(userId);

  return runAuditedTransaction(pool, async (client) => {
    const driveRes = await client.query<{ id: string; status: DriveStatus; institution_id: string | null }>(
      `SELECT id, status, institution_id
         FROM balatalent_placement_drives
        WHERE id = $1 AND (institution_id IS NULL OR institution_id = $2)
        LIMIT 1`,
      [driveId, profile.institutionId],
    );
    const drive = driveRes.rows[0];
    if (!drive) {
      throw new PlacementDriveError(404, 'placement_drive_not_found', 'Placement drive not found in your scope.');
    }

    const slotRes = await client.query<SlotRow>(
      `SELECT id, drive_id, institution_id, starts_at, ends_at, status,
              booked_by_user_id, booked_age_band_snapshot, booked_at, cancelled_at,
              created_at, updated_at
         FROM balatalent_interview_slots
        WHERE id = $1 AND drive_id = $2
        FOR UPDATE`,
      [slotId, driveId],
    );
    const slot = slotRes.rows[0];
    if (!slot) {
      throw new PlacementDriveError(404, 'interview_slot_not_found', 'Interview slot not found.');
    }
    assertSlotBookable(drive.status, slot.status);

    const updatedRes = await client.query<SlotRow>(
      `UPDATE balatalent_interview_slots
          SET status = 'booked',
              booked_by_user_id = $2,
              booked_age_band_snapshot = 'adult_18_plus',
              booked_at = now(),
              updated_at = now()
        WHERE id = $1
      RETURNING id, drive_id, institution_id, starts_at, ends_at, status,
                booked_by_user_id, booked_age_band_snapshot, booked_at, cancelled_at,
                created_at, updated_at`,
      [slotId, userId],
    );
    const booked = mapSlot(updatedRes.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.interview_slot_booked',
      actor,
      organizationId: drive.institution_id,
      resourceId: booked.id,
      metadata: {
        drive_id: drive.id,
      },
    });
    return booked;
  });
}

export async function cancelLearnerInterviewSlot(
  userId: string,
  slotId: string,
  actor: AuditActor,
): Promise<BalaTalentInterviewSlot> {
  return runAuditedTransaction(pool, async (client) => {
    const slotRes = await client.query<SlotRow>(
      `SELECT id, drive_id, institution_id, starts_at, ends_at, status,
              booked_by_user_id, booked_age_band_snapshot, booked_at, cancelled_at,
              created_at, updated_at
         FROM balatalent_interview_slots
        WHERE id = $1 AND booked_by_user_id = $2
        FOR UPDATE`,
      [slotId, userId],
    );
    const slot = slotRes.rows[0];
    if (!slot) {
      throw new PlacementDriveError(404, 'interview_slot_not_found', 'Booked interview slot not found.');
    }
    if (slot.status === 'cancelled') {
      return mapSlot(slot);
    }

    const updatedRes = await client.query<SlotRow>(
      `UPDATE balatalent_interview_slots
          SET status = 'open',
              booked_by_user_id = NULL,
              booked_age_band_snapshot = NULL,
              booked_at = NULL,
              cancelled_at = now(),
              updated_at = now()
        WHERE id = $1
      RETURNING id, drive_id, institution_id, starts_at, ends_at, status,
                booked_by_user_id, booked_age_band_snapshot, booked_at, cancelled_at,
                created_at, updated_at`,
      [slotId],
    );
    const reopened = mapSlot(updatedRes.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.interview_slot_cancelled',
      actor,
      organizationId: slot.institution_id,
      resourceId: reopened.id,
      metadata: {
        drive_id: slot.drive_id,
        released_to_open: true,
      },
    });
    return reopened;
  });
}

// ---------------------------------------------------------------------------
// Institution / Super-Admin Authoring (Institution surface)
// ---------------------------------------------------------------------------

export async function listPlacementDrivesForStaff(
  scopeInstitutionId: string | null,
): Promise<BalaTalentPlacementDrive[]> {
  const res = scopeInstitutionId
    ? await pool.query<DriveRow>(
        `SELECT id, institution_id, posting_id, title, organization_name, description,
                mode, venue_or_link_label, meeting_url, status, adult_only,
                starts_at, ends_at, created_by_user_id, published_at, created_at, updated_at
           FROM balatalent_placement_drives
          WHERE institution_id = $1
          ORDER BY updated_at DESC
          LIMIT 100`,
        [scopeInstitutionId],
      )
    : await pool.query<DriveRow>(
        `SELECT id, institution_id, posting_id, title, organization_name, description,
                mode, venue_or_link_label, meeting_url, status, adult_only,
                starts_at, ends_at, created_by_user_id, published_at, created_at, updated_at
           FROM balatalent_placement_drives
          ORDER BY updated_at DESC
          LIMIT 100`,
      );
  return res.rows.map(mapDrive);
}

export async function createPlacementDrive(
  input: CreatePlacementDriveInput,
  scopeInstitutionId: string | null,
  createdByUserId: string,
  actor: AuditActor,
): Promise<BalaTalentPlacementDrive> {
  validateTimeWindow(input.startsAt, input.endsAt);
  const meetingUrl = sanitizeDriveMeetingUrl(input.meetingUrl);

  return runAuditedTransaction(pool, async (client) => {
    const id = `btdrv_${randomUUID()}`;
    const insertedRes = await client.query<DriveRow>(
      `INSERT INTO balatalent_placement_drives
         (id, institution_id, posting_id, title, organization_name, description,
          mode, venue_or_link_label, meeting_url, status, adult_only,
          starts_at, ends_at, created_by_user_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'draft', true, $10, $11, $12)
       RETURNING id, institution_id, posting_id, title, organization_name, description,
                 mode, venue_or_link_label, meeting_url, status, adult_only,
                 starts_at, ends_at, created_by_user_id, published_at, created_at, updated_at`,
      [
        id,
        scopeInstitutionId,
        input.postingId ?? null,
        input.title,
        input.organizationName,
        input.description,
        input.mode,
        input.venueOrLinkLabel,
        meetingUrl,
        input.startsAt,
        input.endsAt,
        createdByUserId,
      ],
    );
    const drive = mapDrive(insertedRes.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.placement_drive_created',
      actor,
      organizationId: scopeInstitutionId,
      resourceId: drive.id,
      metadata: {
        mode: drive.mode,
        status: drive.status,
      },
    });
    return drive;
  });
}

export async function updatePlacementDriveStatus(
  driveId: string,
  nextStatus: DriveStatus,
  scopeInstitutionId: string | null,
  actor: AuditActor,
): Promise<BalaTalentPlacementDrive> {
  return runAuditedTransaction(pool, async (client) => {
    const existingRes = scopeInstitutionId
      ? await client.query<DriveRow>(
          `SELECT id, institution_id, posting_id, title, organization_name, description,
                  mode, venue_or_link_label, meeting_url, status, adult_only,
                  starts_at, ends_at, created_by_user_id, published_at, created_at, updated_at
             FROM balatalent_placement_drives
            WHERE id = $1 AND institution_id = $2
            FOR UPDATE`,
          [driveId, scopeInstitutionId],
        )
      : await client.query<DriveRow>(
          `SELECT id, institution_id, posting_id, title, organization_name, description,
                  mode, venue_or_link_label, meeting_url, status, adult_only,
                  starts_at, ends_at, created_by_user_id, published_at, created_at, updated_at
             FROM balatalent_placement_drives
            WHERE id = $1
            FOR UPDATE`,
          [driveId],
        );
    const current = existingRes.rows[0];
    if (!current) {
      throw new PlacementDriveError(404, 'placement_drive_not_found', 'Placement drive not found.');
    }
    assertDriveStatusTransition(current.status, nextStatus);

    const updatedRes = await client.query<DriveRow>(
      `UPDATE balatalent_placement_drives
          SET status = $2,
              published_at = CASE WHEN $2 = 'published' AND published_at IS NULL THEN now() ELSE published_at END,
              updated_at = now()
        WHERE id = $1
      RETURNING id, institution_id, posting_id, title, organization_name, description,
                mode, venue_or_link_label, meeting_url, status, adult_only,
                starts_at, ends_at, created_by_user_id, published_at, created_at, updated_at`,
      [driveId, nextStatus],
    );
    const drive = mapDrive(updatedRes.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.placement_drive_status_changed',
      actor,
      organizationId: current.institution_id,
      resourceId: drive.id,
      metadata: {
        previous_status: current.status,
        new_status: drive.status,
      },
    });
    return drive;
  });
}

export async function createInterviewSlot(
  driveId: string,
  input: CreateInterviewSlotInput,
  scopeInstitutionId: string | null,
  actor: AuditActor,
): Promise<BalaTalentInterviewSlot> {
  validateTimeWindow(input.startsAt, input.endsAt);

  return runAuditedTransaction(pool, async (client) => {
    const driveRes = scopeInstitutionId
      ? await client.query<{ id: string; institution_id: string | null; status: DriveStatus }>(
          `SELECT id, institution_id, status FROM balatalent_placement_drives
            WHERE id = $1 AND institution_id = $2
            LIMIT 1`,
          [driveId, scopeInstitutionId],
        )
      : await client.query<{ id: string; institution_id: string | null; status: DriveStatus }>(
          `SELECT id, institution_id, status FROM balatalent_placement_drives
            WHERE id = $1
            LIMIT 1`,
          [driveId],
        );
    const drive = driveRes.rows[0];
    if (!drive) {
      throw new PlacementDriveError(404, 'placement_drive_not_found', 'Placement drive not found.');
    }
    if (drive.status === 'archived') {
      throw new PlacementDriveError(409, 'drive_not_open', 'Cannot add slots to an archived placement drive.');
    }

    const id = `btslt_${randomUUID()}`;
    const insertedRes = await client.query<SlotRow>(
      `INSERT INTO balatalent_interview_slots
         (id, drive_id, institution_id, starts_at, ends_at, status)
       VALUES ($1, $2, $3, $4, $5, 'open')
       RETURNING id, drive_id, institution_id, starts_at, ends_at, status,
                 booked_by_user_id, booked_age_band_snapshot, booked_at, cancelled_at,
                 created_at, updated_at`,
      [id, drive.id, drive.institution_id, input.startsAt, input.endsAt],
    );
    const slot = mapSlot(insertedRes.rows[0]);
    await recordAuditEvent(client, {
      action: 'balatalent.interview_slot_created',
      actor,
      organizationId: drive.institution_id,
      resourceId: slot.id,
      metadata: {
        drive_id: drive.id,
      },
    });
    return slot;
  });
}
