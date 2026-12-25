// Institute Workspace → Settings & Support (2026-11-29).
//
// Builds on existing systems only:
// - documents: institution_documents / versions / review history (server/institutionDocuments.ts), whose
//   upload, re-upload, content and Super Admin decision routes stay there;
// - verification: institute_verifications (AUTH-1, server/instituteVerificationAdmin.ts);
// - identity changes: institute_profile_changes (requested by POST /api/center/profile-changes, decided by
//   PATCH /api/admin/institute-profile-changes/:id in server/index.ts);
// - support: the existing institute_support_tickets table, now with a conversation, attachments and a Super Admin
//   queue (A-14: helpdesk is Super Admin only).
// New here: verification certificates (Super Admin issues and revokes; public check by code), compliance records
// (Super Admin writes, append-only) and the support contact settings.
//
// Every Institute route is scoped to the signed-in Institute (tenant isolation); every admin route needs a Super
// Admin; every write runs in one transaction with its A-11 audit event. Bodies are strict (unknown fields refused).
import { randomBytes, randomUUID } from 'node:crypto';
import express, { type NextFunction, type Request, type RequestHandler, type Response, type Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { requireAuth, requireRoles, requireSuperAdmin, type AuthenticatedRequest } from './auth.js';
import { auditActor, recordAuditEvent } from './audit.js';
import { pool } from './db.js';
import { maskEmail, maskMobile } from './verificationProviders.js';
import {
  DocumentHttpError, cleanupUpload, finalizeStagedFile, getInstitutionDocumentPolicy, stageUpload, streamStoredObject,
} from './institutionDocuments.js';
import {
  COMPLIANCE_CATEGORY_KEYS, COMPLIANCE_STATUSES, INSTITUTE_TICKET_PRIORITIES, MAX_TICKET_ATTACHMENTS, SUPPORT_ATTACHMENT_MAX_BYTES,
  TICKET_CATEGORIES, TICKET_PRIORITIES, TICKET_STATUSES, certificateStatus, complianceStatus, documentStatus, istToday,
  overallCompliance, statusAfterInstituteReply, type TicketStatus,
} from '../src/utils/instituteSettings.js';
import { IDENTITY_ASSET_CATEGORIES, WORKSPACE_DOCUMENT_CATEGORIES } from '../src/utils/institutionDocuments.js';
import { requireCenterPermission } from './centerRbac.js';

type Row = Record<string, unknown>;
interface QueryClient { query(text: string, values?: unknown[]): Promise<{ rows: Row[]; rowCount?: number | null }> }
export interface SettingsPool extends QueryClient { connect(): Promise<QueryClient & { release(): void }> }

const CENTER = [requireAuth, requireRoles('center')] as const;
const SUPER_ADMIN = [requireAuth, requireRoles('official'), requireSuperAdmin] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INSTITUTE_ID = z.string().min(1).max(64).regex(/^[A-Za-z0-9_.:-]+$/);
const isRealDate = (value: string) => {
  const ms = Date.parse(`${value}T00:00:00Z`);
  return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === value;
};
const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2027-03-31.').refine(isRealDate, 'Not a real date.');

class HttpError extends Error {
  constructor(public readonly status: number, message: string, public readonly code: string) { super(message); }
}

function route(handler: (request: Request, response: Response) => Promise<void>): RequestHandler {
  return (request, response, next: NextFunction) => {
    handler(request, response).catch((error: unknown) => {
      if (error instanceof HttpError) { response.status(error.status).json({ error: error.message, code: error.code }); return; }
      if (error instanceof DocumentHttpError) { response.status(error.status).json({ error: error.message }); return; }
      if (typeof error === 'object' && error !== null && ['42P01', '42703'].includes(String((error as { code?: string }).code))) {
        console.error('Institute settings missing table/column:', (error as { message?: string }).message);
        response.status(503).json({ error: 'This section is not available yet: the database update for it has not been applied on this server.', code: 'SCHEMA_NOT_INSTALLED' });
        return;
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
async function inTransaction<T>(database: SettingsPool, work: (client: QueryClient) => Promise<T>): Promise<T> {
  const client = await database.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
const audit = (client: QueryClient, input: Parameters<typeof recordAuditEvent>[1]) => recordAuditEvent(client as Parameters<typeof recordAuditEvent>[0], input);
const iso = (value: unknown) => (value instanceof Date ? value.toISOString() : value === null || value === undefined ? null : String(value));
const day = (value: unknown) => {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return new Date(value.getTime() + 330 * 60_000).toISOString().slice(0, 10);
  return String(value).slice(0, 10);
};

export const SETTINGS_SQL = Object.freeze({
  institute: `SELECT u.id, u.login_id, u.display_name, u.registration_number, u.registered_address, u.website, u.contact_email,
         u.account_status, u.created_at, iv.institutional_status, iv.institutional_decided_at, iv.suspended_at,
         iv.mobile_destination, iv.mobile_verified_at, iv.email_destination, iv.email_verified_at,
         p.institute_type, p.recognition_authority, p.registration_date, p.authorized_person_name, p.authorized_person_designation, p.updated_at AS identity_updated_at
       FROM users u
       LEFT JOIN institute_verifications iv ON iv.institution_id = u.id
       LEFT JOIN institute_identity_profiles p ON p.institute_id = u.id
      WHERE u.id = $1 AND u.role = 'center'`,
  documents: `SELECT d.id AS document_id, d.category, d.created_at AS document_created_at, v.id AS version_id, v.version_number,
         v.detected_media_type, v.file_size_bytes, v.uploaded_at, dec.decision, dec.valid_till, dec.reviewer_remarks AS decision_reason, dec.reviewed_at AS decided_at
       FROM institution_documents d
       JOIN institution_document_versions v ON v.document_id = d.id AND v.institution_id = d.institution_id
       LEFT JOIN LATERAL (SELECT h.decision, h.valid_till, h.reviewer_remarks, h.reviewed_at FROM institution_document_review_history h
          WHERE h.version_id = v.id AND h.decision IS NOT NULL ORDER BY h.reviewed_at DESC, h.id DESC LIMIT 1) dec ON true
      WHERE d.institution_id = $1
      ORDER BY d.category, d.created_at DESC, v.version_number DESC`,
  firstDecision: `SELECT min(h.reviewed_at) AS first_decided_at FROM institution_document_review_history h
      WHERE h.institution_id = $1 AND h.decision IS NOT NULL`,
  certificates: `SELECT id, certificate_code, institute_name, institute_login_id, issued_at, valid_till, status, revoked_at, revoke_reason
       FROM institute_verification_certificates WHERE institute_id = $1 ORDER BY issued_at DESC LIMIT 50`,
  compliance: `SELECT DISTINCT ON (category) id, category, status, valid_till, reason, decided_at
       FROM institute_compliance_records WHERE institute_id = $1 ORDER BY category, decided_at DESC, id DESC`,
  complianceHistory: `SELECT id, category, status, valid_till, reason, decided_at FROM institute_compliance_records
      WHERE institute_id = $1 AND category = $2 ORDER BY decided_at DESC, id DESC LIMIT 100`,
  pendingChange: `SELECT id, display_name, contact_email, registration_number, registered_address, website, institute_type, recognition_authority,
         registration_date, authorized_person_name, authorized_person_designation, status, created_at, reviewed_at
       FROM institute_profile_changes WHERE institute_id = $1 ORDER BY created_at DESC LIMIT 1`,
  documentHistory: `SELECT v.id AS version_id, v.version_number, v.detected_media_type, v.file_size_bytes, v.uploaded_at,
         COALESCE((SELECT json_agg(json_build_object('decision', h.decision, 'validTill', h.valid_till, 'reason', h.reviewer_remarks, 'decidedAt', h.reviewed_at)
            ORDER BY h.reviewed_at DESC) FROM institution_document_review_history h WHERE h.version_id = v.id AND h.decision IS NOT NULL), '[]'::json) AS decisions
       FROM institution_document_versions v JOIN institution_documents d ON d.id = v.document_id
      WHERE d.id = $1 AND d.institution_id = $2 ORDER BY v.version_number DESC`,
  certificateForInstitute: `SELECT id, certificate_code, institute_name, institute_login_id, issued_at, valid_till, status
       FROM institute_verification_certificates WHERE id = $1 AND institute_id = $2`,
  publicCertificate: `SELECT c.certificate_code, c.institute_name, c.issued_at, c.valid_till, c.status, c.revoked_at,
         u.account_status, iv.suspended_at
       FROM institute_verification_certificates c
       LEFT JOIN users u ON u.id = c.institute_id
       LEFT JOIN institute_verifications iv ON iv.institution_id = c.institute_id
      WHERE c.certificate_code = $1`,
  // Support
  tickets: `SELECT t.id, t.ticket_code, t.category, t.subject, t.priority, t.status, t.created_at, t.updated_at,
         (SELECT count(*) FROM institute_support_messages m WHERE m.ticket_id = t.id AND m.kind = 'reply')::int AS reply_count,
         (SELECT m.author_side FROM institute_support_messages m WHERE m.ticket_id = t.id AND m.kind = 'reply' ORDER BY m.created_at DESC LIMIT 1) AS last_reply_side
       FROM institute_support_tickets t
      WHERE t.institute_id = $1 AND ($2::text IS NULL OR t.status = $2) AND ($3::text IS NULL OR t.subject ILIKE $3 OR t.ticket_code ILIKE $3)
      ORDER BY t.updated_at DESC, t.id LIMIT 100`,
  ticketCounts: `SELECT status, count(*)::int AS n FROM institute_support_tickets WHERE institute_id = $1 GROUP BY status`,
  ticketForInstitute: `SELECT id, ticket_code, institute_id, category, subject, description, priority, status, created_at, updated_at
       FROM institute_support_tickets WHERE id = $1 AND institute_id = $2`,
  lockTicketForInstitute: `SELECT id, ticket_code, institute_id, status, priority FROM institute_support_tickets WHERE id = $1 AND institute_id = $2 FOR UPDATE`,
  lockTicket: `SELECT id, ticket_code, institute_id, status, priority FROM institute_support_tickets WHERE id = $1 FOR UPDATE`,
  ticket: `SELECT t.id, t.ticket_code, t.institute_id, u.display_name AS institute_name, u.login_id AS institute_login_id, t.category, t.subject,
         t.description, t.priority, t.status, t.created_at, t.updated_at
       FROM institute_support_tickets t JOIN users u ON u.id = t.institute_id WHERE t.id = $1`,
  messages: `SELECT id, kind, author_side, body, status_after, created_at FROM institute_support_messages
      WHERE ticket_id = $1 AND institute_id = $2 ORDER BY created_at, id`,
  attachments: `SELECT id, uploaded_side, detected_media_type, file_size_bytes, created_at FROM institute_support_attachments
      WHERE ticket_id = $1 AND institute_id = $2 ORDER BY created_at, id`,
  attachmentCount: 'SELECT count(*)::int AS n FROM institute_support_attachments WHERE ticket_id = $1',
  insertTicket: `INSERT INTO institute_support_tickets (id, institute_id, ticket_code, category, subject, description, priority, status, owner_team, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'open', 'ELTNOY Support', $2)
       RETURNING id, ticket_code, category, subject, priority, status, created_at, updated_at`,
  insertMessage: `INSERT INTO institute_support_messages (id, ticket_id, institute_id, kind, author_side, author_id, body, status_after)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id, kind, author_side, body, status_after, created_at`,
  setTicketStatus: `UPDATE institute_support_tickets SET status = $2, priority = $3, updated_at = now() WHERE id = $1 RETURNING id, status, priority, updated_at`,
  insertAttachment: `INSERT INTO institute_support_attachments (id, ticket_id, institute_id, uploaded_side, uploaded_by, storage_key, detected_media_type, file_size_bytes, content_sha256)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id, uploaded_side, detected_media_type, file_size_bytes, created_at`,
  attachmentForInstitute: `SELECT a.storage_key, a.detected_media_type FROM institute_support_attachments a WHERE a.id = $1 AND a.institute_id = $2`,
  attachment: 'SELECT storage_key, detected_media_type FROM institute_support_attachments WHERE id = $1',
  queue: `SELECT t.id, t.ticket_code, t.institute_id, u.display_name AS institute_name, t.category, t.subject, t.priority, t.status, t.created_at, t.updated_at,
         (SELECT m.author_side FROM institute_support_messages m WHERE m.ticket_id = t.id AND m.kind = 'reply' ORDER BY m.created_at DESC LIMIT 1) AS last_reply_side
       FROM institute_support_tickets t JOIN users u ON u.id = t.institute_id
      WHERE ($1::text IS NULL OR t.status = $1) AND ($2::text IS NULL OR t.subject ILIKE $2 OR t.ticket_code ILIKE $2 OR u.display_name ILIKE $2)
      ORDER BY CASE t.priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, t.updated_at DESC, t.id LIMIT 200`,
  queueCounts: 'SELECT status, count(*)::int AS n FROM institute_support_tickets GROUP BY status',
  supportSettings: 'SELECT support_email, support_phone, faq_url, guides_url, videos_url, updated_at FROM platform_support_settings WHERE id = 1',
  lockSupportSettings: 'SELECT support_email, support_phone, faq_url, guides_url, videos_url, updated_at FROM platform_support_settings WHERE id = 1 FOR UPDATE',
  upsertSupportSettings: `INSERT INTO platform_support_settings (id, support_email, support_phone, faq_url, guides_url, videos_url, updated_by, updated_at)
       VALUES (1, $1, $2, $3, $4, $5, $6, now())
       ON CONFLICT (id) DO UPDATE SET support_email = EXCLUDED.support_email, support_phone = EXCLUDED.support_phone, faq_url = EXCLUDED.faq_url,
         guides_url = EXCLUDED.guides_url, videos_url = EXCLUDED.videos_url, updated_by = EXCLUDED.updated_by, updated_at = now()
       RETURNING support_email, support_phone, faq_url, guides_url, videos_url, updated_at`,
  // Super Admin: certificates and compliance
  lockInstitute: `SELECT u.id, u.login_id, u.display_name, u.account_status, iv.institutional_status, iv.suspended_at
       FROM users u LEFT JOIN institute_verifications iv ON iv.institution_id = u.id WHERE u.id = $1 AND u.role = 'center' FOR UPDATE OF u`,
  validCertificate: `SELECT id FROM institute_verification_certificates WHERE institute_id = $1 AND status = 'valid' AND valid_till >= $2::date FOR UPDATE`,
  insertCertificate: `INSERT INTO institute_verification_certificates (id, certificate_code, institute_id, institute_name, institute_login_id, issued_by, valid_till)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, certificate_code, issued_at, valid_till, status`,
  lockCertificate: 'SELECT id, certificate_code, institute_id, status FROM institute_verification_certificates WHERE id = $1 FOR UPDATE',
  revokeCertificate: `UPDATE institute_verification_certificates SET status = 'revoked', revoked_at = now(), revoked_by = $2, revoke_reason = $3
       WHERE id = $1 AND status = 'valid' RETURNING id, certificate_code, status, revoked_at`,
  insertCompliance: `INSERT INTO institute_compliance_records (id, institute_id, category, status, valid_till, reason, decided_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id, category, status, valid_till, reason, decided_at`,
  instituteExists: "SELECT id FROM users WHERE id = $1 AND role = 'center'",
});

// ---------------------------------------------------------------------------------------------------------
// Overview assembly (pure apart from the queries)
// ---------------------------------------------------------------------------------------------------------
function documentCards(rows: Row[], categories: readonly string[], today: string) {
  return categories.map((category) => {
    const versions = rows.filter((row) => row.category === category);
    // One document per category (single cardinality); if several exist, the newest one is shown.
    const documentId = versions[0]?.document_id ?? null;
    const own = versions.filter((row) => row.document_id === documentId);
    const latest = own[0];
    const status = documentStatus(Boolean(latest), latest ? { decision: latest.decision, validTill: latest.valid_till } : null, today);
    return {
      category,
      documentId: documentId === null ? null : String(documentId),
      status,
      versionCount: own.length,
      current: latest ? {
        versionId: String(latest.version_id), version: Number(latest.version_number), mediaType: String(latest.detected_media_type),
        sizeBytes: Number(latest.file_size_bytes), uploadedAt: iso(latest.uploaded_at),
      } : null,
      validTill: latest?.decision === 'verified' ? day(latest.valid_till) : null,
      decidedAt: latest?.decided_at ? iso(latest.decided_at) : null,
      rejectionReason: latest?.decision === 'rejected' ? String(latest.decision_reason ?? '') : null,
    };
  });
}

function certificateView(row: Row, today: string) {
  return {
    id: String(row.id), code: String(row.certificate_code), status: certificateStatus({ status: row.status, validTill: row.valid_till }, today),
    issuedAt: iso(row.issued_at), validTill: day(row.valid_till), revokedAt: iso(row.revoked_at), revokeReason: row.status === 'revoked' ? String(row.revoke_reason ?? '') : null,
  };
}

export async function loadSettingsOverview(database: QueryClient, instituteId: string, now = new Date()) {
  const today = istToday(now);
  const [instituteRes, documentRes, decisionRes, certificateRes, complianceRes, changeRes] = await Promise.all([
    database.query(SETTINGS_SQL.institute, [instituteId]),
    database.query(SETTINGS_SQL.documents, [instituteId]),
    database.query(SETTINGS_SQL.firstDecision, [instituteId]),
    database.query(SETTINGS_SQL.certificates, [instituteId]),
    database.query(SETTINGS_SQL.compliance, [instituteId]),
    database.query(SETTINGS_SQL.pendingChange, [instituteId]),
  ]);
  const u = instituteRes.rows[0];
  if (!u) throw new HttpError(404, 'Institute not found.', 'NOT_FOUND');
  const documents = documentCards(documentRes.rows, WORKSPACE_DOCUMENT_CATEGORIES, today);
  const identityAssets = documentCards(documentRes.rows, IDENTITY_ASSET_CATEGORIES, today);
  const certificates = certificateRes.rows.map((row) => certificateView(row, today));
  const current = certificates.find((c) => c.status === 'valid') ?? null;
  const institutional = String(u.institutional_status ?? 'pending');
  const suspended = u.suspended_at !== null && u.suspended_at !== undefined;
  const uploads = documentRes.rows.map((row) => iso(row.uploaded_at)).filter((value): value is string => Boolean(value)).sort();
  const verifiedAt = institutional === 'verified' ? iso(u.institutional_decided_at) : null;
  const timeline = [
    { key: 'registered', label: 'Institute registered', at: iso(u.created_at), done: true },
    { key: 'submitted', label: 'Documents submitted', at: uploads[0] ?? null, done: uploads.length > 0 },
    { key: 'review', label: 'Documents under review', at: iso(decisionRes.rows[0]?.first_decided_at), done: Boolean(decisionRes.rows[0]?.first_decided_at) },
    { key: 'verified', label: institutional === 'rejected' ? 'Verification rejected' : 'Verification completed', at: iso(u.institutional_decided_at), done: institutional !== 'pending' },
    { key: 'certificate', label: 'Verification certificate issued', at: current?.issuedAt ?? null, done: Boolean(current) },
  ];
  const compliance = COMPLIANCE_CATEGORY_KEYS.map((key) => {
    const row = complianceRes.rows.find((r) => r.category === key);
    return {
      category: key, status: complianceStatus(row ? { status: row.status, validTill: row.valid_till } : null, today),
      validTill: row ? day(row.valid_till) : null, lastVerified: row ? iso(row.decided_at) : null, reason: row ? String(row.reason) : null,
    };
  });
  const change = changeRes.rows[0];
  const policy = getInstitutionDocumentPolicy();
  return {
    today,
    institute: {
      id: String(u.id), loginId: String(u.login_id), name: String(u.display_name ?? ''), accountStatus: String(u.account_status ?? ''),
      registrationNumber: String(u.registration_number ?? ''), registeredAddress: String(u.registered_address ?? ''), website: String(u.website ?? ''),
      contactEmail: String(u.contact_email ?? ''), registeredAt: iso(u.created_at),
      instituteType: String(u.institute_type ?? ''), recognitionAuthority: String(u.recognition_authority ?? ''), registrationDate: day(u.registration_date),
      authorizedPersonName: String(u.authorized_person_name ?? ''), authorizedPersonDesignation: String(u.authorized_person_designation ?? ''),
      identityUpdatedAt: iso(u.identity_updated_at),
    },
    contacts: {
      mobile: { destination: u.mobile_destination ? maskMobile(String(u.mobile_destination)) : null, verified: Boolean(u.mobile_verified_at) },
      email: { destination: u.email_destination ? maskEmail(String(u.email_destination)) : null, verified: Boolean(u.email_verified_at) },
    },
    verification: {
      status: suspended ? 'suspended' : institutional, decidedAt: iso(u.institutional_decided_at), verifiedAt,
      verificationId: current?.code ?? null, timeline,
    },
    documents, identityAssets, certificates,
    compliance: { overall: overallCompliance(compliance.map((c) => c.status)), items: compliance },
    latestChange: change ? {
      id: String(change.id), status: String(change.status), createdAt: iso(change.created_at), reviewedAt: iso(change.reviewed_at),
      fields: {
        displayName: change.display_name, registrationNumber: change.registration_number, instituteType: change.institute_type,
        recognitionAuthority: change.recognition_authority, registrationDate: day(change.registration_date),
        authorizedPersonName: change.authorized_person_name, authorizedPersonDesignation: change.authorized_person_designation,
      },
    } : null,
    uploads: {
      enabled: policy.uploadEnabled, replacementEnabled: policy.replacementEnabled, maxBytes: policy.maxBytes,
      allowedMediaTypes: policy.allowedMediaTypes, attachmentsEnabled: policy.uploadEnabled,
    },
  };
}

// ---------------------------------------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------------------------------------
const ticketCreateSchema = z.object({
  category: z.enum(TICKET_CATEGORIES),
  subject: z.string().trim().min(4).max(180),
  description: z.string().trim().min(10).max(4000),
  priority: z.enum(INSTITUTE_TICKET_PRIORITIES).default('medium'),
}).strict();
const replySchema = z.object({ body: z.string().trim().min(2).max(4000) }).strict();
const supportReplySchema = z.object({ body: z.string().trim().min(2).max(4000), status: z.enum(TICKET_STATUSES).optional() }).strict();
const statusSchema = z.object({
  status: z.enum(TICKET_STATUSES), note: z.string().trim().max(1000).default(''), priority: z.enum(TICKET_PRIORITIES).optional(),
}).strict();
const ticketFilterSchema = z.object({
  status: z.enum(TICKET_STATUSES).optional(), search: z.string().trim().max(80).optional(),
}).strict();
const httpsUrl = z.union([z.literal(''), z.string().trim().max(300).url().refine((value) => value.startsWith('https://'), 'Links must start with https://')]);
const supportSettingsSchema = z.object({
  supportEmail: z.union([z.literal(''), z.string().trim().max(254).email()]),
  supportPhone: z.union([z.literal(''), z.string().trim().regex(/^\+?[0-9][0-9 -]{6,19}$/, 'Use digits, spaces, - and an optional leading +.')]),
  faqUrl: httpsUrl, guidesUrl: httpsUrl, videosUrl: httpsUrl,
}).strict();
const certificateSchema = z.object({ validTill: DATE }).strict();
const revokeSchema = z.object({ reason: z.string().trim().min(10).max(500) }).strict();
const complianceSchema = z.object({
  category: z.enum(COMPLIANCE_CATEGORY_KEYS as [string, ...string[]]),
  status: z.enum(COMPLIANCE_STATUSES),
  validTill: DATE.optional(),
  reason: z.string().trim().min(10).max(500),
}).strict().superRefine((value, context) => {
  if (value.validTill && value.status !== 'compliant' && value.status !== 'approved') {
    context.addIssue({ code: 'custom', path: ['validTill'], message: 'Only a compliant or approved record has a valid-till date.' });
  }
});

function likePattern(search: string | undefined): string | null {
  return search ? `%${search.replace(/[\\%_]/g, (match) => `\\${match}`)}%` : null;
}
function futureDate(value: string, today: string, maxYears: number) {
  const limit = `${Number(today.slice(0, 4)) + maxYears}${today.slice(4)}`;
  if (value <= today || value > limit) throw new HttpError(400, `The valid-till date must be after today and within ${maxYears} years.`, 'INVALID_DATE');
}
/** ELT-CERT-<year>-<10 random hex>; unique index catches the (practically impossible) collision. */
export function newCertificateCode(now = new Date()): string {
  return `ELT-CERT-${istToday(now).slice(0, 4)}-${randomBytes(5).toString('hex').toUpperCase()}`;
}
export function newTicketCode(now = new Date()): string {
  return `SUP-${istToday(now).slice(2, 4)}${istToday(now).slice(5, 7)}-${randomBytes(4).toString('hex').toUpperCase()}`;
}
function ticketView(row: Row) {
  return {
    id: String(row.id), code: String(row.ticket_code), category: String(row.category), subject: String(row.subject), priority: String(row.priority),
    status: String(row.status), createdAt: iso(row.created_at), updatedAt: iso(row.updated_at),
    ...(row.description !== undefined ? { description: String(row.description) } : {}),
    ...(row.reply_count !== undefined ? { replyCount: Number(row.reply_count) } : {}),
    ...(row.last_reply_side !== undefined ? { lastReplySide: row.last_reply_side === null ? null : String(row.last_reply_side) } : {}),
    ...(row.institute_name !== undefined ? { instituteName: String(row.institute_name), instituteId: String(row.institute_id) } : {}),
  };
}
const messageView = (row: Row) => ({ id: String(row.id), kind: String(row.kind), side: String(row.author_side), body: String(row.body ?? ''), statusAfter: row.status_after === null ? null : String(row.status_after), createdAt: iso(row.created_at) });
const attachmentView = (row: Row) => ({ id: String(row.id), side: String(row.uploaded_side), mediaType: String(row.detected_media_type), sizeBytes: Number(row.file_size_bytes), createdAt: iso(row.created_at) });
function countsView(rows: Row[]) {
  return Object.fromEntries(TICKET_STATUSES.map((status) => [status, Number(rows.find((row) => row.status === status)?.n ?? 0)]));
}
function settingsView(row: Row | undefined) {
  return {
    supportEmail: String(row?.support_email ?? ''), supportPhone: String(row?.support_phone ?? ''), faqUrl: String(row?.faq_url ?? ''),
    guidesUrl: String(row?.guides_url ?? ''), videosUrl: String(row?.videos_url ?? ''), updatedAt: iso(row?.updated_at),
  };
}

const ticketLimiter = rateLimit({ windowMs: 60 * 60 * 1000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many support requests. Try again later.' } });
const publicCheckLimiter = rateLimit({ windowMs: 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many checks. Try again in a minute.' } });

// ---------------------------------------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------------------------------------
export function createInstituteSettingsRouter(database: SettingsPool = pool as unknown as SettingsPool, options: { now?: () => Date } = {}): Router {
  const now = options.now ?? (() => new Date());
  getInstitutionDocumentPolicy(); // an invalid INSTITUTION_DOCUMENT_UPLOADS (or other document setting) stops startup
  const router = express.Router();

  // ----- Institute: overview of all five tabs -----
  router.get('/center/settings/overview', ...CENTER, requireCenterPermission('settings:read'), route(async (request, response) => {
    response.set('Cache-Control', 'no-store').json(await loadSettingsOverview(database, userOf(request).id, now()));
  }));

  router.get('/center/settings/documents/:documentId/history', ...CENTER, requireCenterPermission('settings:read'), route(async (request, response) => {
    const documentId = uuidParam(request, 'documentId');
    const { rows } = await database.query(SETTINGS_SQL.documentHistory, [documentId, userOf(request).id]);
    if (!rows.length) throw new HttpError(404, 'Document not found.', 'NOT_FOUND');
    const today = istToday(now());
    response.set('Cache-Control', 'no-store').json({
      versions: rows.map((row) => {
        const decisions = (Array.isArray(row.decisions) ? row.decisions : []) as Array<Record<string, unknown>>;
        return {
          versionId: String(row.version_id), version: Number(row.version_number), mediaType: String(row.detected_media_type), sizeBytes: Number(row.file_size_bytes),
          uploadedAt: iso(row.uploaded_at), status: documentStatus(true, decisions[0] ? { decision: decisions[0].decision, validTill: decisions[0].validTill } : null, today),
          decisions: decisions.map((d) => ({ decision: String(d.decision), validTill: day(d.validTill), reason: String(d.reason ?? ''), decidedAt: iso(d.decidedAt) })),
        };
      }),
    });
  }));

  router.get('/center/settings/compliance/:category', ...CENTER, requireCenterPermission('settings:read'), route(async (request, response) => {
    const category = String(request.params.category);
    if (!(COMPLIANCE_CATEGORY_KEYS as string[]).includes(category)) throw new HttpError(404, 'Unknown compliance category.', 'NOT_FOUND');
    const { rows } = await database.query(SETTINGS_SQL.complianceHistory, [userOf(request).id, category]);
    const today = istToday(now());
    response.set('Cache-Control', 'no-store').json({
      category,
      records: rows.map((row, index) => ({
        id: String(row.id), status: index === 0 ? complianceStatus({ status: row.status, validTill: row.valid_till }, today) : String(row.status),
        recordedStatus: String(row.status), validTill: day(row.valid_till), reason: String(row.reason), decidedAt: iso(row.decided_at), current: index === 0,
      })),
    });
  }));

  // Certificate data for the printable copy. Only a currently valid certificate is offered for download.
  router.get('/center/settings/certificates/:certificateId', ...CENTER, requireCenterPermission('settings:read'), route(async (request, response) => {
    const id = uuidParam(request, 'certificateId');
    const { rows } = await database.query(SETTINGS_SQL.certificateForInstitute, [id, userOf(request).id]);
    if (!rows[0]) throw new HttpError(404, 'Certificate not found.', 'NOT_FOUND');
    const view = certificateView(rows[0], istToday(now()));
    if (view.status !== 'valid') throw new HttpError(409, `This certificate is ${view.status} and cannot be downloaded.`, 'CERTIFICATE_NOT_VALID');
    response.set('Cache-Control', 'no-store').json({ certificate: { ...view, instituteName: String(rows[0].institute_name), instituteLoginId: String(rows[0].institute_login_id) } });
  }));

  // ----- Institute: support -----
  router.get('/center/support/resources', ...CENTER, requireCenterPermission('support:read'), route(async (_request, response) => {
    const { rows } = await database.query(SETTINGS_SQL.supportSettings);
    response.set('Cache-Control', 'no-store').json({ resources: settingsView(rows[0]) });
  }));

  router.get('/center/support/tickets', ...CENTER, requireCenterPermission('support:read'), route(async (request, response) => {
    const filters = ticketFilterSchema.safeParse(request.query);
    if (!filters.success) throw new HttpError(400, 'Invalid filter.', 'INVALID_REQUEST');
    const instituteId = userOf(request).id;
    const [list, counts] = await Promise.all([
      database.query(SETTINGS_SQL.tickets, [instituteId, filters.data.status ?? null, likePattern(filters.data.search)]),
      database.query(SETTINGS_SQL.ticketCounts, [instituteId]),
    ]);
    response.set('Cache-Control', 'no-store').json({ tickets: list.rows.map(ticketView), counts: countsView(counts.rows) });
  }));

  router.post('/center/support/tickets', ...CENTER, requireCenterPermission('support:write'), ticketLimiter, route(async (request, response) => {
    const data = body(ticketCreateSchema, request);
    const instituteId = userOf(request).id;
    const ticket = await inTransaction(database, async (client) => {
      const { rows } = await client.query(SETTINGS_SQL.insertTicket, [randomUUID(), instituteId, newTicketCode(now()), data.category, data.subject, data.description, data.priority]);
      await audit(client, { action: 'support_ticket.created', actor: auditActor(request), organizationId: instituteId, resourceId: String(rows[0].id), metadata: { ticket_code: String(rows[0].ticket_code), ticket_category: data.category, priority: data.priority } });
      return rows[0];
    });
    response.status(201).json({ ticket: ticketView(ticket) });
  }));

  router.get('/center/support/tickets/:ticketId', ...CENTER, requireCenterPermission('support:read'), route(async (request, response) => {
    const id = uuidParam(request, 'ticketId');
    const instituteId = userOf(request).id;
    const { rows } = await database.query(SETTINGS_SQL.ticketForInstitute, [id, instituteId]);
    if (!rows[0]) throw new HttpError(404, 'Support request not found.', 'NOT_FOUND');
    const [messages, attachments] = await Promise.all([
      database.query(SETTINGS_SQL.messages, [id, instituteId]), database.query(SETTINGS_SQL.attachments, [id, instituteId]),
    ]);
    response.set('Cache-Control', 'no-store').json({ ticket: ticketView(rows[0]), messages: messages.rows.map(messageView), attachments: attachments.rows.map(attachmentView) });
  }));

  router.post('/center/support/tickets/:ticketId/messages', ...CENTER, requireCenterPermission('support:write'), route(async (request, response) => {
    const id = uuidParam(request, 'ticketId');
    const data = body(replySchema, request);
    const user = userOf(request);
    const result = await inTransaction(database, async (client) => {
      const { rows } = await client.query(SETTINGS_SQL.lockTicketForInstitute, [id, user.id]);
      const ticket = rows[0];
      if (!ticket) throw new HttpError(404, 'Support request not found.', 'NOT_FOUND');
      if (ticket.status === 'closed') throw new HttpError(409, 'This request is closed. Create a new request if you still need help.', 'TICKET_CLOSED');
      const next = statusAfterInstituteReply(ticket.status as TicketStatus);
      const message = await client.query(SETTINGS_SQL.insertMessage, [randomUUID(), id, user.id, 'reply', 'institute', user.id, data.body, null]);
      const updated = await client.query(SETTINGS_SQL.setTicketStatus, [id, next, ticket.priority]);
      await audit(client, { action: 'support_ticket.replied', actor: auditActor(request), organizationId: user.id, resourceId: id, metadata: { ticket_code: String(ticket.ticket_code), side: 'institute', new_status: next } });
      return { message: messageView(message.rows[0]), status: String(updated.rows[0].status) };
    });
    response.status(201).json(result);
  }));

  const addAttachment = (side: 'institute' | 'support') => route(async (request, response) => {
    const id = uuidParam(request, 'ticketId');
    const user = userOf(request);
    const policy = getInstitutionDocumentPolicy();
    if (!policy.uploadEnabled) throw new HttpError(503, 'Attachments are not available yet: private file storage is not switched on.', 'UPLOADS_DISABLED');
    if (String(request.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase() !== 'application/octet-stream') throw new HttpError(415, 'Upload the file as application/octet-stream.', 'INVALID_REQUEST');
    // Ownership and state are checked before the file is read.
    const { rows: pre } = await database.query(side === 'institute' ? SETTINGS_SQL.ticketForInstitute : SETTINGS_SQL.ticket, side === 'institute' ? [id, user.id] : [id]);
    if (!pre[0]) throw new HttpError(404, 'Support request not found.', 'NOT_FOUND');
    if (pre[0].status === 'closed') throw new HttpError(409, 'This request is closed.', 'TICKET_CLOSED');
    const staged = await stageUpload(request, { maxBytes: Math.min(policy.maxBytes ?? SUPPORT_ATTACHMENT_MAX_BYTES, SUPPORT_ATTACHMENT_MAX_BYTES), allowedMediaTypes: policy.allowedMediaTypes });
    let finalPath: string | undefined;
    let committed = false;
    try {
      const attachment = await inTransaction(database, async (client) => {
        const { rows } = await client.query(side === 'institute' ? SETTINGS_SQL.lockTicketForInstitute : SETTINGS_SQL.lockTicket, side === 'institute' ? [id, user.id] : [id]);
        const ticket = rows[0];
        if (!ticket) throw new HttpError(404, 'Support request not found.', 'NOT_FOUND');
        if (ticket.status === 'closed') throw new HttpError(409, 'This request is closed.', 'TICKET_CLOSED');
        const { rows: count } = await client.query(SETTINGS_SQL.attachmentCount, [id]);
        if (Number(count[0]?.n ?? 0) >= MAX_TICKET_ATTACHMENTS) throw new HttpError(409, `A request can have at most ${MAX_TICKET_ATTACHMENTS} attachments.`, 'TOO_MANY_ATTACHMENTS');
        const storageKey = randomUUID();
        finalPath = await finalizeStagedFile(staged.quarantinePath, storageKey);
        const inserted = await client.query(SETTINGS_SQL.insertAttachment, [randomUUID(), id, ticket.institute_id, side, user.id, storageKey, staged.detectedMediaType, staged.fileSizeBytes, staged.contentSha256]);
        await audit(client, { action: 'support_ticket.attachment_added', actor: auditActor(request), organizationId: String(ticket.institute_id), resourceId: id, metadata: { ticket_code: String(ticket.ticket_code), side, media_type: staged.detectedMediaType, size_bytes: staged.fileSizeBytes } });
        return inserted.rows[0];
      });
      committed = true;
      response.status(201).json({ attachment: attachmentView(attachment) });
    } finally {
      await cleanupUpload(staged, committed ? undefined : finalPath);
    }
  });
  router.post('/center/support/tickets/:ticketId/attachments', ...CENTER, requireCenterPermission('support:write'), ticketLimiter, addAttachment('institute'));

  router.get('/center/support/attachments/:attachmentId/content', ...CENTER, requireCenterPermission('support:read'), route(async (request, response) => {
    const id = uuidParam(request, 'attachmentId');
    const { rows } = await database.query(SETTINGS_SQL.attachmentForInstitute, [id, userOf(request).id]);
    if (!rows[0]) throw new HttpError(404, 'Attachment not found.', 'NOT_FOUND');
    await streamStoredObject(response, String(rows[0].storage_key), String(rows[0].detected_media_type));
  }));

  // ----- Super Admin: support queue (A-14) -----
  router.get('/admin/institute-support/tickets', ...SUPER_ADMIN, route(async (request, response) => {
    const filters = ticketFilterSchema.safeParse(request.query);
    if (!filters.success) throw new HttpError(400, 'Invalid filter.', 'INVALID_REQUEST');
    const [list, counts] = await Promise.all([
      database.query(SETTINGS_SQL.queue, [filters.data.status ?? null, likePattern(filters.data.search)]), database.query(SETTINGS_SQL.queueCounts),
    ]);
    response.set('Cache-Control', 'no-store').json({ tickets: list.rows.map(ticketView), counts: countsView(counts.rows) });
  }));

  router.get('/admin/institute-support/tickets/:ticketId', ...SUPER_ADMIN, route(async (request, response) => {
    const id = uuidParam(request, 'ticketId');
    const { rows } = await database.query(SETTINGS_SQL.ticket, [id]);
    if (!rows[0]) throw new HttpError(404, 'Support request not found.', 'NOT_FOUND');
    const instituteId = String(rows[0].institute_id);
    const [messages, attachments] = await Promise.all([
      database.query(SETTINGS_SQL.messages, [id, instituteId]), database.query(SETTINGS_SQL.attachments, [id, instituteId]),
    ]);
    response.set('Cache-Control', 'no-store').json({ ticket: { ...ticketView(rows[0]), instituteLoginId: String(rows[0].institute_login_id) }, messages: messages.rows.map(messageView), attachments: attachments.rows.map(attachmentView) });
  }));

  router.post('/admin/institute-support/tickets/:ticketId/messages', ...SUPER_ADMIN, route(async (request, response) => {
    const id = uuidParam(request, 'ticketId');
    const data = body(supportReplySchema, request);
    const user = userOf(request);
    const result = await inTransaction(database, async (client) => {
      const { rows } = await client.query(SETTINGS_SQL.lockTicket, [id]);
      const ticket = rows[0];
      if (!ticket) throw new HttpError(404, 'Support request not found.', 'NOT_FOUND');
      if (ticket.status === 'closed') throw new HttpError(409, 'This request is closed.', 'TICKET_CLOSED');
      const next = data.status ?? (ticket.status === 'open' ? 'in_progress' : String(ticket.status));
      const message = await client.query(SETTINGS_SQL.insertMessage, [randomUUID(), id, ticket.institute_id, 'reply', 'support', user.id, data.body, next !== ticket.status ? next : null]);
      await client.query(SETTINGS_SQL.setTicketStatus, [id, next, ticket.priority]);
      await audit(client, { action: 'support_ticket.replied', actor: auditActor(request), organizationId: String(ticket.institute_id), resourceId: id, metadata: { ticket_code: String(ticket.ticket_code), side: 'support', new_status: next } });
      return { message: messageView(message.rows[0]), status: next };
    });
    response.status(201).json(result);
  }));

  router.post('/admin/institute-support/tickets/:ticketId/status', ...SUPER_ADMIN, route(async (request, response) => {
    const id = uuidParam(request, 'ticketId');
    const data = body(statusSchema, request);
    const user = userOf(request);
    const result = await inTransaction(database, async (client) => {
      const { rows } = await client.query(SETTINGS_SQL.lockTicket, [id]);
      const ticket = rows[0];
      if (!ticket) throw new HttpError(404, 'Support request not found.', 'NOT_FOUND');
      if (ticket.status === 'closed') throw new HttpError(409, 'A closed request cannot change.', 'TICKET_CLOSED');
      const priority = data.priority ?? String(ticket.priority);
      if (ticket.status === data.status && priority === ticket.priority) throw new HttpError(409, 'Nothing changed.', 'NO_CHANGE');
      await client.query(SETTINGS_SQL.insertMessage, [randomUUID(), id, ticket.institute_id, 'status', 'support', user.id, data.note, data.status]);
      const updated = await client.query(SETTINGS_SQL.setTicketStatus, [id, data.status, priority]);
      await audit(client, { action: 'support_ticket.status_changed', actor: auditActor(request), organizationId: String(ticket.institute_id), resourceId: id, metadata: { ticket_code: String(ticket.ticket_code), previous_status: String(ticket.status), new_status: data.status, priority } });
      return updated.rows[0];
    });
    response.json({ status: String(result.status), priority: String(result.priority) });
  }));

  router.post('/admin/institute-support/tickets/:ticketId/attachments', ...SUPER_ADMIN, addAttachment('support'));

  router.get('/admin/institute-support/attachments/:attachmentId/content', ...SUPER_ADMIN, route(async (request, response) => {
    const id = uuidParam(request, 'attachmentId');
    const { rows } = await database.query(SETTINGS_SQL.attachment, [id]);
    if (!rows[0]) throw new HttpError(404, 'Attachment not found.', 'NOT_FOUND');
    await streamStoredObject(response, String(rows[0].storage_key), String(rows[0].detected_media_type));
  }));

  router.get('/admin/support-settings', ...SUPER_ADMIN, route(async (_request, response) => {
    const { rows } = await database.query(SETTINGS_SQL.supportSettings);
    response.set('Cache-Control', 'no-store').json({ settings: settingsView(rows[0]) });
  }));

  router.put('/admin/support-settings', ...SUPER_ADMIN, route(async (request, response) => {
    const data = body(supportSettingsSchema, request);
    const user = userOf(request);
    const saved = await inTransaction(database, async (client) => {
      const { rows: before } = await client.query(SETTINGS_SQL.lockSupportSettings);
      const previous = settingsView(before[0]);
      const keys = ['supportEmail', 'supportPhone', 'faqUrl', 'guidesUrl', 'videosUrl'] as const;
      const changed = keys.filter((key) => previous[key] !== data[key]);
      if (!changed.length) throw new HttpError(409, 'Nothing changed.', 'NO_CHANGE');
      const { rows } = await client.query(SETTINGS_SQL.upsertSupportSettings, [data.supportEmail, data.supportPhone, data.faqUrl, data.guidesUrl, data.videosUrl, user.id]);
      await audit(client, { action: 'support_settings.updated', actor: auditActor(request), resourceId: 'platform_support_settings', metadata: { changed_fields: changed.map((key) => key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)) } });
      return rows[0];
    });
    response.json({ settings: settingsView(saved) });
  }));

  // ----- Super Admin: one Institute's settings (documents, certificates, compliance) -----
  router.get('/admin/institute-settings/:institutionId', ...SUPER_ADMIN, route(async (request, response) => {
    const id = INSTITUTE_ID.safeParse(request.params.institutionId);
    if (!id.success) throw new HttpError(404, 'Institute not found.', 'NOT_FOUND');
    const overview = await loadSettingsOverview(database, id.data, now());
    const { rows: history } = await database.query(
      'SELECT id, category, status, valid_till, reason, decided_at FROM institute_compliance_records WHERE institute_id = $1 ORDER BY decided_at DESC, id DESC LIMIT 200', [id.data]);
    response.set('Cache-Control', 'no-store').json({
      ...overview,
      complianceHistory: history.map((row) => ({ id: String(row.id), category: String(row.category), status: String(row.status), validTill: day(row.valid_till), reason: String(row.reason), decidedAt: iso(row.decided_at) })),
    });
  }));

  router.post('/admin/institute-settings/:institutionId/certificates', ...SUPER_ADMIN, route(async (request, response) => {
    const id = INSTITUTE_ID.safeParse(request.params.institutionId);
    if (!id.success) throw new HttpError(404, 'Institute not found.', 'NOT_FOUND');
    const data = body(certificateSchema, request);
    const today = istToday(now());
    futureDate(data.validTill, today, 5);
    const user = userOf(request);
    const certificate = await inTransaction(database, async (client) => {
      const { rows } = await client.query(SETTINGS_SQL.lockInstitute, [id.data]);
      const institute = rows[0];
      if (!institute) throw new HttpError(404, 'Institute not found.', 'NOT_FOUND');
      // Only after an actual institutional verification by a Super Admin, and never for a suspended Institute.
      if (institute.institutional_status !== 'verified') throw new HttpError(409, 'The institute is not institutionally verified. Verify it first.', 'NOT_VERIFIED');
      if (institute.suspended_at) throw new HttpError(409, 'The institute is suspended.', 'SUSPENDED');
      if (institute.account_status !== 'approved') throw new HttpError(409, 'The institute account is not approved.', 'NOT_APPROVED');
      const { rows: existing } = await client.query(SETTINGS_SQL.validCertificate, [id.data, today]);
      if (existing[0]) throw new HttpError(409, 'The institute already has a valid certificate. Revoke it before issuing a new one.', 'CERTIFICATE_EXISTS');
      const inserted = await client.query(SETTINGS_SQL.insertCertificate, [randomUUID(), newCertificateCode(now()), id.data, String(institute.display_name), String(institute.login_id), user.id, data.validTill]);
      await audit(client, { action: 'institute_certificate.issued', actor: auditActor(request), organizationId: id.data, resourceId: String(inserted.rows[0].id), metadata: { certificate_code: String(inserted.rows[0].certificate_code), valid_till: data.validTill } });
      return inserted.rows[0];
    });
    response.status(201).json({ certificate: certificateView(certificate, today) });
  }));

  router.post('/admin/institute-certificates/:certificateId/revoke', ...SUPER_ADMIN, route(async (request, response) => {
    const id = uuidParam(request, 'certificateId');
    const data = body(revokeSchema, request);
    const user = userOf(request);
    const revoked = await inTransaction(database, async (client) => {
      const { rows } = await client.query(SETTINGS_SQL.lockCertificate, [id]);
      if (!rows[0]) throw new HttpError(404, 'Certificate not found.', 'NOT_FOUND');
      if (rows[0].status !== 'valid') throw new HttpError(409, 'This certificate is already revoked.', 'ALREADY_REVOKED');
      const updated = await client.query(SETTINGS_SQL.revokeCertificate, [id, user.id, data.reason]);
      await audit(client, { action: 'institute_certificate.revoked', actor: auditActor(request), organizationId: String(rows[0].institute_id), resourceId: id, metadata: { certificate_code: String(rows[0].certificate_code) } });
      return updated.rows[0];
    });
    response.json({ certificate: { id: String(revoked.id), code: String(revoked.certificate_code), status: 'revoked', revokedAt: iso(revoked.revoked_at) } });
  }));

  router.post('/admin/institute-settings/:institutionId/compliance', ...SUPER_ADMIN, route(async (request, response) => {
    const id = INSTITUTE_ID.safeParse(request.params.institutionId);
    if (!id.success) throw new HttpError(404, 'Institute not found.', 'NOT_FOUND');
    const data = body(complianceSchema, request);
    const today = istToday(now());
    if (data.validTill) futureDate(data.validTill, today, 10);
    const user = userOf(request);
    const record = await inTransaction(database, async (client) => {
      const { rows } = await client.query(SETTINGS_SQL.instituteExists, [id.data]);
      if (!rows[0]) throw new HttpError(404, 'Institute not found.', 'NOT_FOUND');
      const inserted = await client.query(SETTINGS_SQL.insertCompliance, [randomUUID(), id.data, data.category, data.status, data.validTill ?? null, data.reason, user.id]);
      await audit(client, { action: 'institute_compliance.recorded', actor: auditActor(request), organizationId: id.data, resourceId: String(inserted.rows[0].id), metadata: { compliance_category: data.category, status: data.status, ...(data.validTill ? { valid_till: data.validTill } : {}) } });
      return inserted.rows[0];
    });
    response.status(201).json({ record: { id: String(record.id), category: String(record.category), status: String(record.status), validTill: day(record.valid_till), reason: String(record.reason), decidedAt: iso(record.decided_at) } });
  }));

  // ----- Public: certificate check by code (owner decision 2026-11-29) -----
  // Shows only the institute name, status and dates; never the institute's ID, contacts or documents.
  router.get('/public/certificates/:code', publicCheckLimiter, route(async (request, response) => {
    const code = String(request.params.code ?? '').trim().toUpperCase();
    response.set('Cache-Control', 'no-store');
    if (!/^ELT-CERT-[0-9]{4}-[0-9A-F]{10}$/.test(code)) { response.status(404).json({ status: 'not_found' }); return; }
    const { rows } = await database.query(SETTINGS_SQL.publicCertificate, [code]);
    if (!rows[0]) { response.status(404).json({ status: 'not_found' }); return; }
    const today = istToday(now());
    const baseStatus = certificateStatus({ status: rows[0].status, validTill: rows[0].valid_till }, today);
    const isSuspended = Boolean(rows[0].suspended_at)
      || (rows[0].account_status !== undefined && rows[0].account_status !== null && String(rows[0].account_status) !== 'approved');
    response.json({
      certificate: {
        code, instituteName: String(rows[0].institute_name), status: baseStatus === 'valid' && isSuspended ? 'suspended' : baseStatus,
        issuedOn: day(rows[0].issued_at), validTill: day(rows[0].valid_till), revokedOn: day(rows[0].revoked_at),
      },
    });
  }));

  return router;
}
