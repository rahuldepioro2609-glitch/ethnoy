// My Institute: approved profile, field-level update requests and the Super Admin approval queue (2026-11-29).
//
// Builds on the existing institute_profile_changes review (no second approval table) and the approved profile in
// users + institute_identity_profiles. The approved profile changes ONLY when a Super Admin approves a request, inside
// one transaction that also refuses a stale request (approved values changed since submission). Every write records
// an A-11 audit event and the request's own append-only timeline, and sends in-app notifications (portal_notifications;
// no SMS or e-mail). Institute routes derive the Institute from the session; admin routes need a Super Admin.
import { randomBytes, randomUUID } from 'node:crypto';
import express, { type NextFunction, type Request, type RequestHandler, type Response, type Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { requireAuth, requireRoles, requireSuperAdmin, type AuthenticatedRequest } from './auth.js';
import { auditActor, recordAuditEvent } from './audit.js';
import { pool } from './db.js';
import { DocumentHttpError, cleanupUpload, finalizeStagedFile, getInstitutionDocumentPolicy, stageUpload, streamStoredObject } from './institutionDocuments.js';
import {
  ADMIN_TRANSITIONS, INSTITUTE_TRANSITIONS, OPEN_REQUEST_STATUSES, PROFILE_FIELDS, PROFILE_GROUPS, REQUEST_STATUSES,
  fieldByKey, normaliseValue, requestTitle, validateChanges, type RequestStatus,
} from '../src/utils/instituteProfile.js';
import { requireCenterOwnerOnly, requireCenterPermission } from './centerRbac.js';

type Row = Record<string, unknown>;
interface QueryClient { query(text: string, values?: unknown[]): Promise<{ rows: Row[]; rowCount?: number | null }> }
export interface ProfilePool extends QueryClient { connect(): Promise<QueryClient & { release(): void }> }

const CENTER = [requireAuth, requireRoles('center')] as const;
const SUPER_ADMIN = [requireAuth, requireRoles('official'), requireSuperAdmin] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_DOCUMENTS = 5;
const DOC_MAX_BYTES = 10 * 1024 * 1024;

class HttpError extends Error { constructor(public readonly status: number, message: string, public readonly code: string, public readonly extra: Row = {}) { super(message); } }
function route(handler: (request: Request, response: Response) => Promise<void>): RequestHandler {
  return (request, response, next: NextFunction) => {
    handler(request, response).catch((error: unknown) => {
      if (error instanceof HttpError) { response.status(error.status).json({ error: error.message, code: error.code, ...error.extra }); return; }
      if (error instanceof DocumentHttpError) { response.status(error.status).json({ error: error.message }); return; }
      if (typeof error === 'object' && error !== null && (error as { code?: string }).code === '23505') {
        const constraint = String((error as { constraint?: string }).constraint ?? '');
        if (constraint.includes('open_idx')) {
          response.status(409).json({ error: 'You already have a profile update request in progress. Wait for its decision or withdraw it first.', code: 'OPEN_REQUEST_EXISTS' }); return;
        }
        response.status(409).json({ error: 'One of the requested values is already in use by another institute.', code: 'UNIQUE_CONFLICT' }); return;
      }
      if (typeof error === 'object' && error !== null && ['42P01', '42703'].includes(String((error as { code?: string }).code))) {
        console.error('My Institute: database schema is missing an object; run the migrations.', (error as { message?: string }).message);
        response.status(503).json({ error: 'This section is not available yet: the database update for it has not been applied on this server.', code: 'SCHEMA_NOT_INSTALLED' }); return;
      }
      next(error);
    });
  };
}
const userOf = (request: Request) => (request as AuthenticatedRequest).user!;
function body<T extends z.ZodTypeAny>(schema: T, request: Request): z.infer<T> {
  const parsed = schema.safeParse(request.body ?? {});
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw new HttpError(400, issue?.code === 'unrecognized_keys' ? 'The request has fields that are not allowed.' : `${issue?.path.join('.') || 'request'}: ${issue?.message ?? 'invalid'}`, 'INVALID_REQUEST');
  }
  return parsed.data;
}
function uuidParam(request: Request, name: string): string {
  const value = String(request.params[name] ?? '');
  if (!UUID.test(value)) throw new HttpError(404, 'Not found.', 'NOT_FOUND');
  return value;
}
async function inTransaction<T>(database: ProfilePool, work: (client: QueryClient) => Promise<T>): Promise<T> {
  const client = await database.connect();
  try { await client.query('BEGIN'); const result = await work(client); await client.query('COMMIT'); return result; }
  catch (error) { await client.query('ROLLBACK').catch(() => undefined); throw error; }
  finally { client.release(); }
}
const audit = (client: QueryClient, input: Parameters<typeof recordAuditEvent>[1]) => recordAuditEvent(client as Parameters<typeof recordAuditEvent>[0], input);
const iso = (value: unknown) => (value instanceof Date ? value.toISOString() : value === null || value === undefined ? null : String(value));

const USER_COLUMNS = PROFILE_FIELDS.filter((f) => f.source === 'users');
const IDENTITY_COLUMNS = PROFILE_FIELDS.filter((f) => f.source === 'identity');

export const PROFILE_SQL = Object.freeze({
  profile: `SELECT u.id, u.login_id, u.account_status, u.created_at, ${USER_COLUMNS.map((f) => `u.${f.column}`).join(', ')},
         iv.institutional_status, iv.institutional_decided_at, iv.suspended_at,
         ${IDENTITY_COLUMNS.map((f) => `p.${f.column}`).join(', ')}, p.updated_at AS identity_updated_at
       FROM users u
       LEFT JOIN institute_verifications iv ON iv.institution_id = u.id
       LEFT JOIN institute_identity_profiles p ON p.institute_id = u.id
      WHERE u.id = $1 AND u.role = 'center'`,
  lockUser: "SELECT id FROM users WHERE id = $1 AND role = 'center' FOR UPDATE",
  lockIdentity: 'SELECT institute_id FROM institute_identity_profiles WHERE institute_id = $1 FOR UPDATE',
  openRequest: `SELECT id, request_number, status FROM institute_profile_changes
      WHERE institute_id = $1 AND status IN ('pending', 'under_review', 'clarification_required') LIMIT 1`,
  insert: `INSERT INTO institute_profile_changes (id, institute_id, request_number, fields, current_values, requested_values, reason, submitted_by, status, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $2, 'pending', now()) RETURNING id, request_number, status, created_at`,
  requestColumns: `c.id, c.institute_id, c.request_number, c.fields, c.current_values, c.requested_values, c.reason, c.status, c.created_at,
         c.updated_at, c.reviewed_at, c.rejection_reason, c.clarification_message, c.clarification_response, c.display_name,
         reviewer.display_name AS reviewer_name`,
  ownRequests: `SELECT c.id, c.institute_id, c.request_number, c.fields, c.current_values, c.requested_values, c.reason, c.status, c.created_at,
         c.updated_at, c.reviewed_at, c.rejection_reason, c.clarification_message, c.clarification_response, c.display_name,
         reviewer.display_name AS reviewer_name
       FROM institute_profile_changes c LEFT JOIN users reviewer ON reviewer.id = c.reviewed_by
      WHERE c.institute_id = $1 ORDER BY c.created_at DESC LIMIT 100`,
  ownRequest: `SELECT c.id, c.institute_id, c.request_number, c.fields, c.current_values, c.requested_values, c.reason, c.status, c.created_at,
         c.updated_at, c.reviewed_at, c.rejection_reason, c.clarification_message, c.clarification_response, c.display_name,
         reviewer.display_name AS reviewer_name
       FROM institute_profile_changes c LEFT JOIN users reviewer ON reviewer.id = c.reviewed_by
      WHERE c.id = $1 AND c.institute_id = $2`,
  request: `SELECT c.id, c.institute_id, c.request_number, c.fields, c.current_values, c.requested_values, c.reason, c.status, c.created_at,
         c.updated_at, c.reviewed_at, c.rejection_reason, c.clarification_message, c.clarification_response, c.display_name,
         reviewer.display_name AS reviewer_name, u.display_name AS institute_name, u.login_id AS institute_login_id
       FROM institute_profile_changes c JOIN users u ON u.id = c.institute_id LEFT JOIN users reviewer ON reviewer.id = c.reviewed_by
      WHERE c.id = $1 AND c.request_number IS NOT NULL`,
  lockOwn: 'SELECT id, institute_id, request_number, status, fields, current_values, requested_values FROM institute_profile_changes WHERE id = $1 AND institute_id = $2 FOR UPDATE',
  lock: `SELECT id, institute_id, request_number, status, fields, current_values, requested_values FROM institute_profile_changes
      WHERE id = $1 AND request_number IS NOT NULL FOR UPDATE`,
  events: 'SELECT id, action, actor_side, message, created_at FROM institute_profile_change_events WHERE change_id = $1 AND institute_id = $2 ORDER BY created_at, id',
  insertEvent: `INSERT INTO institute_profile_change_events (id, change_id, institute_id, action, actor_side, actor_id, message)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
  documents: 'SELECT id, detected_media_type, file_size_bytes, created_at FROM institute_profile_change_documents WHERE change_id = $1 AND institute_id = $2 ORDER BY created_at, id',
  documentCount: 'SELECT count(*)::int AS n FROM institute_profile_change_documents WHERE change_id = $1',
  insertDocument: `INSERT INTO institute_profile_change_documents (id, change_id, institute_id, uploaded_by, storage_key, detected_media_type, file_size_bytes, content_sha256)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id, detected_media_type, file_size_bytes, created_at`,
  ownDocument: 'SELECT storage_key, detected_media_type FROM institute_profile_change_documents WHERE id = $1 AND institute_id = $2',
  document: 'SELECT storage_key, detected_media_type FROM institute_profile_change_documents WHERE id = $1',
  setStatus: `UPDATE institute_profile_changes SET status = $3, updated_at = now(), reviewed_by = COALESCE($4, reviewed_by),
         reviewed_at = CASE WHEN $3 IN ('approved', 'rejected') THEN now() ELSE reviewed_at END,
         rejection_reason = COALESCE($5, rejection_reason), clarification_message = COALESCE($6, clarification_message)
       WHERE id = $1 AND status = $2 RETURNING id, status`,
  respond: `UPDATE institute_profile_changes SET status = 'pending', clarification_response = $3, fields = $4, current_values = $5,
         requested_values = $6, reason = $7, updated_at = now()
       WHERE id = $1 AND institute_id = $2 AND status = 'clarification_required' RETURNING id, status`,
  queue: `SELECT c.id, c.request_number, c.institute_id, u.display_name AS institute_name, u.login_id AS institute_login_id, c.fields, c.status, c.created_at, c.updated_at
       FROM institute_profile_changes c JOIN users u ON u.id = c.institute_id
      WHERE c.request_number IS NOT NULL
        AND ($1::text IS NULL OR c.status = $1)
        AND ($2::text IS NULL OR u.display_name ILIKE $2 OR u.login_id ILIKE $2 OR c.request_number ILIKE $2 OR c.institute_id ILIKE $2)
        AND ($3::text[] IS NULL OR c.fields && $3::text[])
        AND ($4::date IS NULL OR c.created_at >= $4::date)
        AND ($5::date IS NULL OR c.created_at < $5::date + 1)
      ORDER BY CASE c.status WHEN 'pending' THEN 0 WHEN 'under_review' THEN 1 WHEN 'clarification_required' THEN 2 ELSE 3 END, c.created_at DESC, c.id
      LIMIT 200`,
  counts: 'SELECT status, count(*)::int AS n FROM institute_profile_changes WHERE request_number IS NOT NULL GROUP BY status',
  previous: `SELECT c.id, c.request_number, c.fields, c.status, c.created_at, c.reviewed_at FROM institute_profile_changes c
      WHERE c.institute_id = $1 AND c.id <> $2 ORDER BY c.created_at DESC LIMIT 20`,
  notifySuperAdmins: `INSERT INTO portal_notifications (id, recipient_id, kind, title, body, section, resource_id)
       SELECT md5(random()::text || clock_timestamp()::text || u.id), u.id, $1, $2, $3, $4, $5
         FROM users u WHERE u.role = 'official' AND u.is_super_admin = true AND u.account_status = 'approved'`,
  notifyUser: `INSERT INTO portal_notifications (id, recipient_id, kind, title, body, section, resource_id) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
  myNotifications: `SELECT id, kind, title, body, section, resource_id, created_at, read_at FROM portal_notifications
      WHERE recipient_id = $1 ORDER BY created_at DESC LIMIT 30`,
  unread: 'SELECT count(*)::int AS n FROM portal_notifications WHERE recipient_id = $1 AND read_at IS NULL',
  markRead: 'UPDATE portal_notifications SET read_at = now() WHERE recipient_id = $1 AND read_at IS NULL AND ($2::text[] IS NULL OR id = ANY($2::text[]))',
});

/** The approved value of every requestable field, keyed by field key. */
export function approvedValues(row: Row): Record<string, string> {
  return Object.fromEntries(PROFILE_FIELDS.map((f) => [f.key, normaliseValue(row[f.column])]));
}

/**
 * Approved-profile writes, written out in full so every column is visible (no SQL built from input). A parameter is
 * null for a field that is not part of the request, and COALESCE keeps that field's approved value.
 */
export const APPLY_SQL = Object.freeze({
  users: `UPDATE users SET display_name = COALESCE($2, display_name), registration_number = COALESCE($3, registration_number),
         registered_address = COALESCE($4, registered_address), contact_email = COALESCE(lower($5), contact_email),
         website = CASE WHEN $6::text IS NULL THEN website ELSE NULLIF($6, '') END
       WHERE id = $1 AND role = 'center'`,
  identity: `INSERT INTO institute_identity_profiles (institute_id, source_change_id, institute_type, recognition_authority, registration_date,
         affiliation_details, state, district, pin_code, official_phone, head_name, head_designation, authorized_person_name,
         authorized_person_designation, authorized_person_email, authorized_person_phone, updated_at)
       VALUES ($1, $2, COALESCE($3, ''), COALESCE($4, ''), $5::date, COALESCE($6, ''), COALESCE($7, ''), COALESCE($8, ''), COALESCE($9, ''),
         COALESCE($10, ''), COALESCE($11, ''), COALESCE($12, ''), COALESCE($13, ''), COALESCE($14, ''), COALESCE($15, ''), COALESCE($16, ''), now())
       ON CONFLICT (institute_id) DO UPDATE SET source_change_id = $2,
         institute_type = COALESCE($3, institute_identity_profiles.institute_type),
         recognition_authority = COALESCE($4, institute_identity_profiles.recognition_authority),
         registration_date = COALESCE($5::date, institute_identity_profiles.registration_date),
         affiliation_details = COALESCE($6, institute_identity_profiles.affiliation_details),
         state = COALESCE($7, institute_identity_profiles.state),
         district = COALESCE($8, institute_identity_profiles.district),
         pin_code = COALESCE($9, institute_identity_profiles.pin_code),
         official_phone = COALESCE($10, institute_identity_profiles.official_phone),
         head_name = COALESCE($11, institute_identity_profiles.head_name),
         head_designation = COALESCE($12, institute_identity_profiles.head_designation),
         authorized_person_name = COALESCE($13, institute_identity_profiles.authorized_person_name),
         authorized_person_designation = COALESCE($14, institute_identity_profiles.authorized_person_designation),
         authorized_person_email = COALESCE($15, institute_identity_profiles.authorized_person_email),
         authorized_person_phone = COALESCE($16, institute_identity_profiles.authorized_person_phone),
         updated_at = now()`,
});
const USER_KEYS = ['instituteName', 'registrationNumber', 'registeredAddress', 'contactEmail', 'website'] as const;
const IDENTITY_KEYS = ['instituteType', 'recognitionAuthority', 'registrationDate', 'affiliationDetails', 'state', 'district', 'pinCode', 'officialPhone',
  'headName', 'headDesignation', 'authorizedPersonName', 'authorizedPersonDesignation', 'authorizedPersonEmail', 'authorizedPersonPhone'] as const;

/** Updates exactly the requested fields of the approved profile; every other field keeps its approved value. */
export async function applyApprovedChanges(client: QueryClient, instituteId: string, changeId: string, values: Record<string, string>): Promise<void> {
  const pick = (key: string) => (key in values ? values[key] : null);
  if (USER_KEYS.some((key) => key in values)) await client.query(APPLY_SQL.users, [instituteId, ...USER_KEYS.map(pick)]);
  if (IDENTITY_KEYS.some((key) => key in values)) await client.query(APPLY_SQL.identity, [instituteId, changeId, ...IDENTITY_KEYS.map(pick)]);
}

export function newRequestNumber(now = new Date()): string {
  return `PRQ-${now.toISOString().slice(0, 4)}-${randomBytes(4).toString('hex').toUpperCase()}`;
}

function requestView(row: Row) {
  const fields = Array.isArray(row.fields) ? (row.fields as string[]) : [];
  const legacy = row.request_number === null || row.request_number === undefined;
  return {
    id: String(row.id), requestNumber: legacy ? null : String(row.request_number), legacy,
    title: legacy ? 'Earlier profile change request' : requestTitle(fields), fields,
    currentValues: (row.current_values ?? {}) as Record<string, string>, requestedValues: (row.requested_values ?? {}) as Record<string, string>,
    reason: row.reason === null || row.reason === undefined ? '' : String(row.reason), status: String(row.status),
    submittedAt: iso(row.created_at), updatedAt: iso(row.updated_at), reviewedAt: iso(row.reviewed_at), reviewedBy: row.reviewer_name ? String(row.reviewer_name) : null,
    rejectionReason: row.rejection_reason ? String(row.rejection_reason) : null, clarificationMessage: row.clarification_message ? String(row.clarification_message) : null,
    clarificationResponse: row.clarification_response ? String(row.clarification_response) : null,
    ...(row.institute_name !== undefined ? { instituteName: String(row.institute_name), instituteLoginId: String(row.institute_login_id), instituteId: String(row.institute_id) } : {}),
  };
}
const eventView = (row: Row) => ({ id: String(row.id), action: String(row.action), side: String(row.actor_side), message: String(row.message ?? ''), at: iso(row.created_at) });
const documentView = (row: Row) => ({ id: String(row.id), mediaType: String(row.detected_media_type), sizeBytes: Number(row.file_size_bytes), uploadedAt: iso(row.created_at) });

function profileView(row: Row, open: Row | undefined) {
  const institutional = String(row.institutional_status ?? 'pending');
  const suspended = Boolean(row.suspended_at);
  const verification = suspended ? 'suspended' : institutional;
  return {
    instituteId: String(row.login_id), registrationStatus: String(row.account_status ?? ''), verificationStatus: verification,
    badge: open ? 'update_pending' : verification === 'verified' ? 'verified' : verification === 'rejected' || suspended ? 'rejected' : 'pending_verification',
    registeredAt: iso(row.created_at), updatedAt: iso(row.identity_updated_at),
    values: approvedValues(row),
    openRequest: open ? { id: String(open.id), requestNumber: open.request_number ? String(open.request_number) : null, status: String(open.status) } : null,
  };
}

/** In-app notifications (portal_notifications), written in the caller's transaction. Also used by My Website. */
export const notify = {
  superAdmins: (client: QueryClient, kind: string, title: string, bodyText: string, resourceId: string, section = 'profile-requests') =>
    client.query(PROFILE_SQL.notifySuperAdmins, [kind, title, bodyText, section, resourceId]),
  user: (client: QueryClient, recipient: string, kind: string, title: string, bodyText: string, resourceId: string, section = 'institute-profile') =>
    client.query(PROFILE_SQL.notifyUser, [randomUUID(), recipient, kind, title, bodyText, section, resourceId]),
};
const event = (client: QueryClient, change: Row, action: string, side: 'institute' | 'eltnoy', actorId: string, message = '') =>
  client.query(PROFILE_SQL.insertEvent, [randomUUID(), change.id, change.institute_id, action, side, actorId, message]);

// --------------------------------------------------------------------------------------------------------------------
const changesSchema = z.record(z.string().max(40), z.unknown()).refine((v) => Object.keys(v).length <= PROFILE_FIELDS.length, 'Too many fields.');
const submitSchema = z.object({ changes: changesSchema, reason: z.string().trim().min(10, 'Give a reason of at least 10 characters.').max(1000) }).strict();
const respondSchema = z.object({ message: z.string().trim().min(10, 'Give a response of at least 10 characters.').max(1000), changes: changesSchema.optional(), reason: z.string().trim().min(10).max(1000).optional() }).strict();
const empty = z.object({}).strict();
const messageSchema = z.object({ message: z.string().trim().min(10, 'At least 10 characters.').max(1000) }).strict();
const rejectSchema = z.object({ reason: z.string().trim().min(10, 'A rejection reason of at least 10 characters is required.').max(1000) }).strict();
const readSchema = z.object({ ids: z.array(z.string().min(1).max(64)).max(100).optional() }).strict();
const isRealCalendarDate = (value: string) => {
  const ms = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === value;
};
const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(isRealCalendarDate, 'Invalid date.');
const queueSchema = z.object({
  status: z.enum(REQUEST_STATUSES).optional(), search: z.string().trim().max(80).optional(),
  type: z.enum(PROFILE_GROUPS.map((g) => g.key) as [string, ...string[]]).optional(),
  from: calendarDate.optional(), to: calendarDate.optional(),
}).strict().superRefine((val, ctx) => {
  if (val.from && val.to && val.from > val.to) {
    ctx.addIssue({ code: 'custom', path: ['to'], message: 'End date must be on or after start date.' });
  }
});
const submitLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many requests. Try again later.' } });
const like = (search?: string) => (search ? `%${search.replace(/[\\%_]/g, (m) => `\\${m}`)}%` : null);

export function createInstituteProfileRouter(database: ProfilePool = pool as unknown as ProfilePool): Router {
  const router = express.Router();

  async function loadProfile(client: QueryClient, instituteId: string) {
    const [{ rows }, { rows: open }] = await Promise.all([client.query(PROFILE_SQL.profile, [instituteId]), client.query(PROFILE_SQL.openRequest, [instituteId])]);
    if (!rows[0]) throw new HttpError(404, 'Institute not found.', 'NOT_FOUND');
    return { row: rows[0], open: open[0] };
  }

  // ----- Institute -----
  router.get('/center/profile', ...CENTER, requireCenterPermission('profile:read'), route(async (request, response) => {
    const { row, open } = await loadProfile(database, userOf(request).id);
    const policy = getInstitutionDocumentPolicy();
    response.set('Cache-Control', 'no-store').json({ profile: profileView(row, open), uploads: { enabled: policy.uploadEnabled, maxBytes: DOC_MAX_BYTES } });
  }));

  router.get('/center/profile/requests', ...CENTER, requireCenterPermission('profile:read'), route(async (request, response) => {
    const { rows } = await database.query(PROFILE_SQL.ownRequests, [userOf(request).id]);
    response.set('Cache-Control', 'no-store').json({ requests: rows.map(requestView) });
  }));

  router.get('/center/profile/requests/:requestId', ...CENTER, requireCenterPermission('profile:read'), route(async (request, response) => {
    const id = uuidParam(request, 'requestId');
    const instituteId = userOf(request).id;
    const { rows } = await database.query(PROFILE_SQL.ownRequest, [id, instituteId]);
    if (!rows[0]) throw new HttpError(404, 'Request not found.', 'NOT_FOUND');
    const [events, documents] = await Promise.all([database.query(PROFILE_SQL.events, [id, instituteId]), database.query(PROFILE_SQL.documents, [id, instituteId])]);
    response.set('Cache-Control', 'no-store').json({ request: requestView(rows[0]), events: events.rows.map(eventView), documents: documents.rows.map(documentView) });
  }));

  router.post('/center/profile/requests', ...CENTER, requireCenterOwnerOnly, submitLimiter, route(async (request, response) => {
    const data = body(submitSchema, request);
    const user = userOf(request);
    const created = await inTransaction(database, async (client) => {
      await client.query(PROFILE_SQL.lockUser, [user.id]);
      const { row, open } = await loadProfile(client, user.id);
      if (row.suspended_at) throw new HttpError(403, 'Suspended institutes cannot submit profile update requests.', 'SUSPENDED');
      if (open) throw new HttpError(409, 'You already have a profile update request in progress. Wait for its decision or withdraw it first.', 'OPEN_REQUEST_EXISTS', { requestId: String(open.id) });
      const current = approvedValues(row);
      const checked = validateChanges(data.changes, current);
      if (!checked.ok) throw new HttpError(400, checked.issues[0].message, 'INVALID_CHANGES', { issues: checked.issues });
      const fields = Object.keys(checked.values);
      const snapshot = Object.fromEntries(fields.map((key) => [key, current[key]]));
      const { rows } = await client.query(PROFILE_SQL.insert, [randomUUID(), user.id, newRequestNumber(), fields, JSON.stringify(snapshot), JSON.stringify(checked.values), data.reason]);
      const change: Row = { ...rows[0], institute_id: user.id };
      await event(client, change, 'submitted', 'institute', user.id, data.reason);
      await audit(client, { action: 'institution.profile_change_requested', actor: auditActor(request), organizationId: user.id, resourceId: String(change.id), metadata: { changed_fields: fields, request_number: String(change.request_number) } });
      await notify.superAdmins(client, 'profile_request.submitted', `New profile update request ${change.request_number}`, `${requestTitle(fields)} (${fields.length} field${fields.length === 1 ? '' : 's'}).`, String(change.id));
      await notify.user(client, user.id, 'profile_request.received', `Request ${change.request_number} received`, 'Your request is awaiting Super Admin review. Your official profile remains unchanged.', String(change.id));
      return change;
    });
    response.status(201).json({ request: { id: String(created.id), requestNumber: String(created.request_number), status: 'pending' } });
  }));

  router.post('/center/profile/requests/:requestId/withdraw', ...CENTER, requireCenterOwnerOnly, route(async (request, response) => {
    const id = uuidParam(request, 'requestId');
    body(empty, request);
    const user = userOf(request);
    await inTransaction(database, async (client) => {
      const { rows } = await client.query(PROFILE_SQL.lockOwn, [id, user.id]);
      const change = rows[0];
      if (!change) throw new HttpError(404, 'Request not found.', 'NOT_FOUND');
      if (!INSTITUTE_TRANSITIONS.withdraw.includes(change.status as RequestStatus)) throw new HttpError(409, 'This request can no longer be withdrawn.', 'INVALID_TRANSITION');
      const updated = await client.query(PROFILE_SQL.setStatus, [id, change.status, 'withdrawn', null, null, null]);
      if (!updated.rows[0]) throw new HttpError(409, 'The request changed meanwhile. Reload it.', 'CONFLICT');
      await event(client, change, 'withdrawn', 'institute', user.id);
      await audit(client, { action: 'institution.profile_change_status_changed', actor: auditActor(request), organizationId: user.id, resourceId: id, metadata: { request_number: String(change.request_number), previous_status: String(change.status), new_status: 'withdrawn' } });
    });
    response.json({ status: 'withdrawn' });
  }));

  router.post('/center/profile/requests/:requestId/respond', ...CENTER, requireCenterOwnerOnly, route(async (request, response) => {
    const id = uuidParam(request, 'requestId');
    const data = body(respondSchema, request);
    const user = userOf(request);
    await inTransaction(database, async (client) => {
      await client.query(PROFILE_SQL.lockUser, [user.id]);
      const { rows } = await client.query(PROFILE_SQL.lockOwn, [id, user.id]);
      const change = rows[0];
      if (!change) throw new HttpError(404, 'Request not found.', 'NOT_FOUND');
      if (!INSTITUTE_TRANSITIONS.respond.includes(change.status as RequestStatus)) throw new HttpError(409, 'ELTNOY has not asked for a clarification on this request.', 'INVALID_TRANSITION');
      const { row } = await loadProfile(client, user.id);
      const current = approvedValues(row);
      const changes = data.changes ?? (change.requested_values as Record<string, unknown>);
      const checked = validateChanges(changes, current);
      if (!checked.ok) throw new HttpError(400, checked.issues[0].message, 'INVALID_CHANGES', { issues: checked.issues });
      const fields = Object.keys(checked.values);
      const snapshot = Object.fromEntries(fields.map((key) => [key, current[key]]));
      const { rows: reasonRows } = await client.query('SELECT reason FROM institute_profile_changes WHERE id = $1', [id]);
      const updated = await client.query(PROFILE_SQL.respond, [id, user.id, data.message, fields, JSON.stringify(snapshot), JSON.stringify(checked.values), data.reason ?? String(reasonRows[0]?.reason ?? '')]);
      if (!updated.rows[0]) throw new HttpError(409, 'The request changed meanwhile. Reload it.', 'CONFLICT');
      await event(client, change, 'clarification_responded', 'institute', user.id, data.message);
      await audit(client, { action: 'institution.profile_change_status_changed', actor: auditActor(request), organizationId: user.id, resourceId: id, metadata: { request_number: String(change.request_number), previous_status: 'clarification_required', new_status: 'pending' } });
      await notify.superAdmins(client, 'profile_request.clarification_responded', `Clarification received for ${change.request_number}`, 'The institute answered and resubmitted the request.', id);
    });
    response.json({ status: 'pending' });
  }));

  const uploadLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many uploads. Try again later.' } });
  router.post('/center/profile/requests/:requestId/documents', ...CENTER, requireCenterOwnerOnly, uploadLimiter, route(async (request, response) => {
    const id = uuidParam(request, 'requestId');
    const user = userOf(request);
    const policy = getInstitutionDocumentPolicy();
    if (!policy.uploadEnabled) throw new HttpError(503, 'Supporting documents cannot be uploaded yet: private file storage is not switched on.', 'UPLOADS_DISABLED');
    if (String(request.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase() !== 'application/octet-stream') throw new HttpError(415, 'Upload the file as application/octet-stream.', 'INVALID_REQUEST');
    const { rows: pre } = await database.query(PROFILE_SQL.ownRequest, [id, user.id]);
    if (!pre[0]) throw new HttpError(404, 'Request not found.', 'NOT_FOUND');
    if (!OPEN_REQUEST_STATUSES.includes(String(pre[0].status) as RequestStatus)) throw new HttpError(409, 'Documents can be added only while the request is open.', 'REQUEST_CLOSED');
    const staged = await stageUpload(request, { maxBytes: Math.min(policy.maxBytes ?? DOC_MAX_BYTES, DOC_MAX_BYTES), allowedMediaTypes: policy.allowedMediaTypes });
    let finalPath: string | undefined; let committed = false;
    try {
      const document = await inTransaction(database, async (client) => {
        const { rows } = await client.query(PROFILE_SQL.lockOwn, [id, user.id]);
        const change = rows[0];
        if (!change || !OPEN_REQUEST_STATUSES.includes(String(change.status) as RequestStatus)) throw new HttpError(409, 'Documents can be added only while the request is open.', 'REQUEST_CLOSED');
        const { rows: count } = await client.query(PROFILE_SQL.documentCount, [id]);
        if (Number(count[0]?.n ?? 0) >= MAX_DOCUMENTS) throw new HttpError(409, `A request can have at most ${MAX_DOCUMENTS} supporting documents.`, 'TOO_MANY_DOCUMENTS');
        const storageKey = randomUUID();
        finalPath = await finalizeStagedFile(staged.quarantinePath, storageKey);
        const inserted = await client.query(PROFILE_SQL.insertDocument, [randomUUID(), id, user.id, user.id, storageKey, staged.detectedMediaType, staged.fileSizeBytes, staged.contentSha256]);
        await event(client, change, 'document_added', 'institute', user.id);
        await audit(client, { action: 'institution.profile_change_document_added', actor: auditActor(request), organizationId: user.id, resourceId: id, metadata: { request_number: String(change.request_number), media_type: staged.detectedMediaType, size_bytes: staged.fileSizeBytes } });
        return inserted.rows[0];
      });
      committed = true;
      response.status(201).json({ document: documentView(document) });
    } finally {
      await cleanupUpload(staged, committed ? undefined : finalPath);
    }
  }));

  router.get('/center/profile/documents/:documentId/content', ...CENTER, requireCenterPermission('profile:read'), route(async (request, response) => {
    const id = uuidParam(request, 'documentId');
    const { rows } = await database.query(PROFILE_SQL.ownDocument, [id, userOf(request).id]);
    if (!rows[0]) throw new HttpError(404, 'Document not found.', 'NOT_FOUND');
    await streamStoredObject(response, String(rows[0].storage_key), String(rows[0].detected_media_type));
  }));

  // ----- Super Admin queue -----
  router.get('/admin/profile-requests', ...SUPER_ADMIN, route(async (request, response) => {
    const filters = queueSchema.safeParse(request.query);
    if (!filters.success) throw new HttpError(400, 'Invalid filter.', 'INVALID_REQUEST');
    const f = filters.data;
    const typeFields = f.type ? PROFILE_FIELDS.filter((field) => field.group === f.type).map((field) => field.key) : null;
    const [list, counts] = await Promise.all([
      database.query(PROFILE_SQL.queue, [f.status ?? null, like(f.search), typeFields, f.from ?? null, f.to ?? null]),
      database.query(PROFILE_SQL.counts),
    ]);
    const byStatus = Object.fromEntries(REQUEST_STATUSES.map((s) => [s, Number(counts.rows.find((r) => r.status === s)?.n ?? 0)]));
    response.set('Cache-Control', 'no-store').json({
      counts: { total: Object.values(byStatus).reduce((a, b) => a + b, 0), ...byStatus },
      requests: list.rows.map((row) => ({
        id: String(row.id), requestNumber: String(row.request_number), instituteName: String(row.institute_name), instituteLoginId: String(row.institute_login_id),
        title: requestTitle((row.fields as string[]) ?? []), fields: (row.fields as string[]) ?? [], status: String(row.status), submittedAt: iso(row.created_at), updatedAt: iso(row.updated_at),
      })),
    });
  }));

  router.get('/admin/profile-requests/:requestId', ...SUPER_ADMIN, route(async (request, response) => {
    const id = uuidParam(request, 'requestId');
    const { rows } = await database.query(PROFILE_SQL.request, [id]);
    if (!rows[0]) throw new HttpError(404, 'Request not found.', 'NOT_FOUND');
    const instituteId = String(rows[0].institute_id);
    const [events, documents, previous, profile] = await Promise.all([
      database.query(PROFILE_SQL.events, [id, instituteId]), database.query(PROFILE_SQL.documents, [id, instituteId]),
      database.query(PROFILE_SQL.previous, [instituteId, id]), loadProfile(database, instituteId),
    ]);
    const view = requestView(rows[0]);
    const live = approvedValues(profile.row);
    const stale = view.fields.filter((key) => normaliseValue(live[key]) !== normaliseValue(view.currentValues[key]));
    response.set('Cache-Control', 'no-store').json({
      request: view, events: events.rows.map(eventView), documents: documents.rows.map(documentView),
      institute: { verificationStatus: profileView(profile.row, undefined).verificationStatus, registrationStatus: String(profile.row.account_status ?? ''), liveValues: Object.fromEntries(view.fields.map((key) => [key, live[key]])) },
      staleFields: stale,
      previous: previous.rows.map((row) => ({ id: String(row.id), requestNumber: row.request_number ? String(row.request_number) : null, title: row.request_number ? requestTitle((row.fields as string[]) ?? []) : 'Earlier profile change request', status: String(row.status), submittedAt: iso(row.created_at), reviewedAt: iso(row.reviewed_at) })),
    });
  }));

  const decide = (action: keyof typeof ADMIN_TRANSITIONS) => route(async (request, response) => {
    const id = uuidParam(request, 'requestId');
    const input = action === 'reject' ? body(rejectSchema, request) : action === 'clarify' ? body(messageSchema, request) : body(empty, request);
    const user = userOf(request);
    const result = await inTransaction(database, async (client) => {
      const { rows } = await client.query(PROFILE_SQL.lock, [id]);
      const change = rows[0];
      if (!change) throw new HttpError(404, 'Request not found.', 'NOT_FOUND');
      const from = String(change.status) as RequestStatus;
      if (!ADMIN_TRANSITIONS[action].includes(from)) throw new HttpError(409, `This request is ${from.replace(/_/g, ' ')}; it cannot be ${action === 'review' ? 'moved to review' : `${action}d`} now.`, 'INVALID_TRANSITION', { current: from });
      const instituteId = String(change.institute_id);
      const number = String(change.request_number);
      const fields = (change.fields as string[]) ?? [];
      let to: RequestStatus;
      if (action === 'approve') {
        // Lock the approved profile, refuse a stale request, then change only the requested fields.
        await client.query(PROFILE_SQL.lockUser, [instituteId]);
        await client.query(PROFILE_SQL.lockIdentity, [instituteId]);
        const { row } = await loadProfile(client, instituteId);
        const live = approvedValues(row);
        const snapshot = (change.current_values ?? {}) as Record<string, string>;
        const stale = fields.filter((key) => normaliseValue(live[key]) !== normaliseValue(snapshot[key]));
        if (stale.length) throw new HttpError(409, 'The approved profile changed after this request was submitted. Ask the institute for a clarification or reject the request.', 'STALE_REQUEST', { staleFields: stale });
        if (!fields.length) throw new HttpError(409, 'The request has no fields to apply.', 'INVALID_REQUEST');
        const requested = (change.requested_values ?? {}) as Record<string, unknown>;
        const validated: Record<string, string> = {};
        for (const key of fields) {
          const def = fieldByKey(key);
          if (!def) throw new HttpError(409, 'The request contains a field that can no longer be changed.', 'INVALID_REQUEST');
          if (!(key in requested) || typeof requested[key] !== 'string') {
            throw new HttpError(409, `The requested value for ${def.label} is missing or invalid.`, 'INVALID_REQUEST');
          }
          const parsedVal = def.schema.safeParse(requested[key]);
          if (!parsedVal.success) {
            throw new HttpError(409, `The requested value for ${def.label} is no longer valid: ${parsedVal.error.issues[0]?.message ?? 'invalid'}`, 'INVALID_REQUEST');
          }
          validated[key] = parsedVal.data;
        }
        await applyApprovedChanges(client, instituteId, id, validated);
        to = 'approved';
      } else to = action === 'reject' ? 'rejected' : action === 'clarify' ? 'clarification_required' : 'under_review';
      const message = 'reason' in input ? input.reason : 'message' in input ? input.message : '';
      const updated = await client.query(PROFILE_SQL.setStatus, [id, from, to, user.id, action === 'reject' ? message : null, action === 'clarify' ? message : null]);
      if (!updated.rows[0]) throw new HttpError(409, 'The request changed meanwhile. Reload it.', 'CONFLICT');
      const eventAction = action === 'review' ? 'under_review' : action === 'clarify' ? 'clarification_requested' : to;
      await event(client, change, eventAction, 'eltnoy', user.id, message);
      if (action === 'approve' || action === 'reject') {
        await audit(client, { action: 'institution.profile_change_decided', actor: auditActor(request), organizationId: instituteId, resourceId: id, metadata: { decision: to, changed_fields: fields, request_number: number } });
      } else {
        await audit(client, { action: 'institution.profile_change_status_changed', actor: auditActor(request), organizationId: instituteId, resourceId: id, metadata: { request_number: number, previous_status: from, new_status: to } });
      }
      const notes: Record<RequestStatus, [string, string] | undefined> = {
        approved: [`Request ${number} approved`, 'Profile successfully updated following Super Admin approval.'],
        rejected: [`Request ${number} rejected`, 'Your official profile is unchanged. See the rejection reason in My Institute.'],
        clarification_required: [`Clarification needed for ${number}`, 'ELTNOY asked for more information. Respond in My Institute → Approval History.'],
        under_review: [`Request ${number} is under review`, 'A Super Admin is reviewing your request. Your official profile remains unchanged.'],
        pending: undefined, withdrawn: undefined,
      };
      const note = notes[to];
      if (note) await notify.user(client, instituteId, `profile_request.${to}`, note[0], note[1], id);
      return to;
    });
    response.json({ status: result });
  });
  router.post('/admin/profile-requests/:requestId/review', ...SUPER_ADMIN, decide('review'));
  router.post('/admin/profile-requests/:requestId/clarify', ...SUPER_ADMIN, decide('clarify'));
  router.post('/admin/profile-requests/:requestId/approve', ...SUPER_ADMIN, decide('approve'));
  router.post('/admin/profile-requests/:requestId/reject', ...SUPER_ADMIN, decide('reject'));

  router.get('/admin/profile-requests/documents/:documentId/content', ...SUPER_ADMIN, route(async (request, response) => {
    const id = uuidParam(request, 'documentId');
    const { rows } = await database.query(PROFILE_SQL.document, [id]);
    if (!rows[0]) throw new HttpError(404, 'Document not found.', 'NOT_FOUND');
    await streamStoredObject(response, String(rows[0].storage_key), String(rows[0].detected_media_type));
  }));

  // ----- In-app notifications (own only) -----
  const anyPortal = [requireAuth, requireRoles('center', 'official')] as const;
  router.get('/notifications', ...anyPortal, route(async (request, response) => {
    const id = userOf(request).id;
    const [list, unread] = await Promise.all([database.query(PROFILE_SQL.myNotifications, [id]), database.query(PROFILE_SQL.unread, [id])]);
    response.set('Cache-Control', 'no-store').json({
      unread: Number(unread.rows[0]?.n ?? 0),
      notifications: list.rows.map((row) => ({ id: String(row.id), kind: String(row.kind), title: String(row.title), body: String(row.body), section: String(row.section), resourceId: row.resource_id ? String(row.resource_id) : null, createdAt: iso(row.created_at), read: row.read_at !== null })),
    });
  }));
  router.post('/notifications/read', ...anyPortal, route(async (request, response) => {
    const data = body(readSchema, request);
    await database.query(PROFILE_SQL.markRead, [userOf(request).id, data.ids ?? null]);
    response.json({ ok: true });
  }));

  return router;
}
