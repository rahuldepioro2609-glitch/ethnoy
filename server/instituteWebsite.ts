// My Website (2026-11-30): one public website per Institute, rendered by ONE shared template at eltnoy.com/i/<username>.
//
// - Institute routes manage only the signed-in Institute's site (presentation, images, own notices, username request).
// - A Super Admin approves activation and every username change, rejects with a reason, and may suspend or restore.
// - The public endpoint resolves a site by username and returns ONLY that Institute's approved profile facts, its own
//   published notices, ELTNOY-published examinations and approved listings, and only while the site is live and the
//   Institute is approved and not suspended. Every query is scoped by the resolved Institute (tenant isolation).
import { randomUUID } from 'node:crypto';
import { open } from 'node:fs/promises';
import express, { type NextFunction, type Request, type RequestHandler, type Response, type Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { requireAuth, requireRoles, requireSuperAdmin, type AuthenticatedRequest } from './auth.js';
import { auditActor, recordAuditEvent } from './audit.js';
import { pool } from './db.js';
import { DocumentHttpError, cleanupUpload, finalizeStagedFile, getInstitutionDocumentPolicy, stageUpload, streamStoredObject } from './institutionDocuments.js';
import { PROFILE_SQL, approvedValues, notify } from './instituteProfile.js';
import {
  BRANDING_REMOVAL_FEE_PAISE, CATEGORY_SECTION, CUSTOM_DOMAIN_FEE_PAISE, SECTION_KEYS, WEBSITE_STATUSES,
  brandingRemovalRequestSchema, checkUsername, customDomainRequestSchema, noticeSchema, siteTemplateForOrgCode, websiteContentSchema,
  type SiteTemplate, type WebsiteStatus,
} from '../src/utils/instituteWebsite.js';
import {
  ORGANIZATION_TYPES, ORG_TYPE_BY_CODE, WEBSITE_TEMPLATES, adminBuilderContentSchema, adminBuilderDecisionSchema, builderDraftSchema,
  defaultBuilderContent, evaluateWebsiteCompletion, type OrgTypeCode, type PublishStatus, type TemplateFamily,
} from '../src/utils/websiteBuilder.js';
import { requireCenterOwnerOnly, requireCenterPermission } from './centerRbac.js';

type Row = Record<string, unknown>;
interface QueryClient { query(text: string, values?: unknown[]): Promise<{ rows: Row[]; rowCount?: number | null }> }
export interface WebsitePool extends QueryClient { connect(): Promise<QueryClient & { release(): void }> }

const CENTER = [requireAuth, requireRoles('center')] as const;
const SUPER_ADMIN = [requireAuth, requireRoles('official'), requireSuperAdmin] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INSTITUTE_ID = z.string().min(1).max(64).regex(/^[A-Za-z0-9_.:-]+$/);
const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const VIDEO_MAX_BYTES = 50 * 1024 * 1024;
const MAX_GALLERY = 12;
const MAX_VIDEOS = 4;
const VIDEO_WEBM_MAGIC = Buffer.from([0x1a, 0x45, 0xdf, 0xa3]);

/** 42P01 undefined table, 42703 undefined column: the release's migration has not been applied. */
export const isSchemaMissing = (error: unknown) => typeof error === 'object' && error !== null && ['42P01', '42703'].includes(String((error as { code?: string }).code));

export function videoSignatureIsValid(mediaType: string, header: Uint8Array): boolean {
  const bytes = Buffer.from(header);
  if (mediaType === 'video/mp4') return bytes.length >= 8 && bytes.subarray(4, 8).toString('ascii') === 'ftyp';
  if (mediaType === 'video/webm') return bytes.length >= VIDEO_WEBM_MAGIC.length && bytes.subarray(0, 4).equals(VIDEO_WEBM_MAGIC);
  return false;
}

async function stagedVideoSignatureIsValid(path: string, mediaType: string): Promise<boolean> {
  const file = await open(path, 'r');
  try {
    const header = Buffer.alloc(12);
    const { bytesRead } = await file.read(header, 0, header.length, 0);
    return videoSignatureIsValid(mediaType, header.subarray(0, bytesRead));
  } finally {
    await file.close();
  }
}

class HttpError extends Error { constructor(public readonly status: number, message: string, public readonly code: string, public readonly extra: Row = {}) { super(message); } }
function route(handler: (request: Request, response: Response) => Promise<void>): RequestHandler {
  return (request, response, next: NextFunction) => {
    handler(request, response).catch((error: unknown) => {
      if (error instanceof HttpError) { response.status(error.status).json({ error: error.message, code: error.code, ...error.extra }); return; }
      if (error instanceof DocumentHttpError) { response.status(error.status).json({ error: error.message }); return; }
      if (typeof error === 'object' && error !== null && (error as { code?: string }).code === '23505') {
        response.status(409).json({ error: 'This username is already taken. Choose another.', code: 'USERNAME_TAKEN' }); return;
      }
      if (isSchemaMissing(error)) {
        console.error('My Website: database schema is missing an object; run the migrations.', (error as { message?: string }).message);
        response.status(503).json({ error: 'My Website is not available yet: the database update for this feature has not been applied on this server.', code: 'SCHEMA_NOT_INSTALLED' }); return;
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
async function inTransaction<T>(database: WebsitePool, work: (client: QueryClient) => Promise<T>): Promise<T> {
  const client = await database.connect();
  try { await client.query('BEGIN'); const result = await work(client); await client.query('COMMIT'); return result; }
  catch (error) { await client.query('ROLLBACK').catch(() => undefined); throw error; }
  finally { client.release(); }
}
const audit = (client: QueryClient, input: Parameters<typeof recordAuditEvent>[1]) => recordAuditEvent(client as Parameters<typeof recordAuditEvent>[0], input);
const iso = (value: unknown) => (value instanceof Date ? value.toISOString() : value === null || value === undefined ? null : String(value));
const day = (value: unknown) => (value instanceof Date ? value.toISOString().slice(0, 10) : value ? String(value).slice(0, 10) : null);

const WEBSITE_COLUMNS = `institute_id, slug, requested_slug, status, title, tagline, about, site_template,
  custom_domain, custom_domain_status, custom_domain_fee_paise, custom_domain_utr,
  branding_removed, branding_removal_status, branding_removal_fee_paise, branding_removal_utr,
  branding_removal_payer_name, branding_removal_payment_date, branding_removal_note,
  social_links, important_links, show_sections,
  status_reason, reviewed_at, activated_at, version, created_at, updated_at`;
export const WEBSITE_SQL = Object.freeze({
  ensure: 'INSERT INTO institute_websites (institute_id) VALUES ($1) ON CONFLICT (institute_id) DO NOTHING',
  own: `SELECT ${WEBSITE_COLUMNS} FROM institute_websites WHERE institute_id = $1`,
  lockOwn: `SELECT ${WEBSITE_COLUMNS} FROM institute_websites WHERE institute_id = $1 FOR UPDATE`,
  usernameTaken: `SELECT 1 FROM institute_websites WHERE institute_id <> $1 AND (slug = $2 OR requested_slug = $2) LIMIT 1`,
  updateContent: `UPDATE institute_websites SET title = $3, tagline = $4, about = $5, social_links = $6, important_links = $7, show_sections = $8,
         site_template = COALESCE($9, site_template),
         version = version + 1, updated_at = now()
       WHERE institute_id = $1 AND version = $2 RETURNING ${WEBSITE_COLUMNS}`,
  requestCustomDomain: `UPDATE institute_websites SET custom_domain = $2, custom_domain_status = 'requested', custom_domain_utr = $3,
         version = version + 1, updated_at = now()
       WHERE institute_id = $1 RETURNING ${WEBSITE_COLUMNS}`,
  decideCustomDomain: `UPDATE institute_websites SET custom_domain_status = $2,
         version = version + 1, updated_at = now()
       WHERE institute_id = $1 RETURNING ${WEBSITE_COLUMNS}`,
  requestBrandingRemoval: `UPDATE institute_websites SET branding_removal_status = 'pending_verification', branding_removal_utr = $2,
         branding_removal_payer_name = $3, branding_removal_payment_date = $4, branding_removal_note = '',
         version = version + 1, updated_at = now()
       WHERE institute_id = $1 RETURNING ${WEBSITE_COLUMNS}`,
  decideBrandingRemoval: `UPDATE institute_websites SET branding_removed = $2, branding_removal_status = $3, branding_removal_note = $4,
         version = version + 1, updated_at = now()
       WHERE institute_id = $1 RETURNING ${WEBSITE_COLUMNS}`,
  requestUsername: `UPDATE institute_websites SET requested_slug = $2, version = version + 1, updated_at = now() WHERE institute_id = $1 RETURNING ${WEBSITE_COLUMNS}`,
  setStatus: `UPDATE institute_websites SET status = $3,
         publish_status = CASE
           WHEN $3 = 'active' THEN 'published'
           WHEN $3 = 'pending_approval' THEN 'pending_approval'
           WHEN $3 = 'rejected' THEN 'changes_requested'
           WHEN $3 = 'suspended' THEN 'suspended'
           ELSE 'draft'
         END,
         status_reason = $4, reviewed_by = COALESCE($5, reviewed_by),
         reviewed_at = CASE WHEN $5::text IS NULL THEN reviewed_at ELSE now() END, version = version + 1, updated_at = now()
       WHERE institute_id = $1 AND status = $2 RETURNING ${WEBSITE_COLUMNS}`,
  approve: `UPDATE institute_websites SET slug = COALESCE(requested_slug, slug), requested_slug = NULL, status = 'active', publish_status = 'published', status_reason = '',
         reviewed_by = $2, reviewed_at = now(), activated_at = COALESCE(activated_at, now()), version = version + 1, updated_at = now()
       WHERE institute_id = $1 RETURNING ${WEBSITE_COLUMNS}`,
  dropRequest: `UPDATE institute_websites SET requested_slug = NULL, status_reason = $2, reviewed_by = $3, reviewed_at = now(), version = version + 1, updated_at = now()
       WHERE institute_id = $1 RETURNING ${WEBSITE_COLUMNS}`,
  event: `INSERT INTO institute_website_events (id, institute_id, action, actor_side, actor_id, slug, message) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
  events: 'SELECT id, action, actor_side, slug, message, created_at FROM institute_website_events WHERE institute_id = $1 ORDER BY created_at DESC LIMIT 50',
  media: `SELECT id, kind, detected_media_type, file_size_bytes, created_at FROM institute_website_media
      WHERE institute_id = $1 AND removed_at IS NULL ORDER BY kind, created_at DESC`,
  removeKind: "UPDATE institute_website_media SET removed_at = now() WHERE institute_id = $1 AND kind = $2 AND removed_at IS NULL",
  galleryCount: "SELECT count(*)::int AS n FROM institute_website_media WHERE institute_id = $1 AND kind = 'gallery' AND removed_at IS NULL",
  videoCount: "SELECT count(*)::int AS n FROM institute_website_media WHERE institute_id = $1 AND kind = 'video' AND removed_at IS NULL",
  insertMedia: `INSERT INTO institute_website_media (id, institute_id, kind, storage_key, detected_media_type, file_size_bytes, content_sha256, uploaded_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id, kind, detected_media_type, file_size_bytes, created_at`,
  removeMedia: 'UPDATE institute_website_media SET removed_at = now() WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL RETURNING id, kind',
  ownMedia: 'SELECT storage_key, detected_media_type, file_size_bytes FROM institute_website_media WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL',
  notices: `SELECT id, title, body, link_url, is_published, published_at, created_at, updated_at FROM institute_website_notices
      WHERE institute_id = $1 AND removed_at IS NULL ORDER BY created_at DESC LIMIT 100`,
  insertNotice: `INSERT INTO institute_website_notices (id, institute_id, title, body, link_url, is_published, published_at)
       VALUES ($1, $2, $3, $4, $5, $6, CASE WHEN $6 THEN now() END) RETURNING id, title, body, link_url, is_published, published_at, created_at, updated_at`,
  updateNotice: `UPDATE institute_website_notices SET title = $3, body = $4, link_url = $5, is_published = $6,
         published_at = CASE WHEN $6 THEN COALESCE(published_at, now()) ELSE NULL END, updated_at = now()
       WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL RETURNING id, title, body, link_url, is_published, published_at, created_at, updated_at`,
  removeNotice: 'UPDATE institute_website_notices SET removed_at = now(), is_published = false, published_at = NULL, updated_at = now() WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL RETURNING id',
  // Super Admin
  queue: `SELECT w.institute_id, w.slug, w.requested_slug, w.status, w.title, w.site_template,
                 w.custom_domain, w.custom_domain_status, w.custom_domain_utr,
                 w.branding_removed, w.branding_removal_status, w.branding_removal_utr,
                 w.updated_at, w.activated_at, u.display_name AS institute_name, u.login_id
       FROM institute_websites w JOIN users u ON u.id = w.institute_id
      WHERE ($1::text IS NULL OR w.status = $1 OR ($1 = 'username_change' AND w.status = 'active' AND w.requested_slug IS NOT NULL))
        AND ($2::text IS NULL OR u.display_name ILIKE $2 OR u.login_id ILIKE $2 OR w.slug ILIKE $2 OR w.requested_slug ILIKE $2 OR w.custom_domain ILIKE $2)
      ORDER BY CASE WHEN w.status = 'pending_approval' OR w.requested_slug IS NOT NULL OR w.custom_domain_status = 'requested' OR w.branding_removal_status = 'pending_verification' THEN 0 ELSE 1 END, w.updated_at DESC LIMIT 200`,
  counts: `SELECT status, count(*)::int AS n, count(*) FILTER (WHERE status = 'active' AND requested_slug IS NOT NULL)::int AS username_changes
       FROM institute_websites GROUP BY status`,
  // Public (resolved by username; every following query is scoped to the resolved Institute)
  publicSite: `SELECT w.institute_id, w.slug, w.title, w.tagline, w.about, w.site_template, w.custom_domain, w.custom_domain_status,
                      w.branding_removed, w.social_links, w.important_links, w.show_sections, w.updated_at
       FROM institute_websites w
       JOIN users u ON u.id = w.institute_id AND u.role = 'center' AND u.account_status = 'approved'
       LEFT JOIN institute_verifications iv ON iv.institution_id = u.id
      WHERE w.slug = $1 AND w.status = 'active' AND iv.suspended_at IS NULL`,
  publicNotices: `SELECT id, title, body, link_url, published_at FROM institute_website_notices
      WHERE institute_id = $1 AND is_published AND removed_at IS NULL ORDER BY published_at DESC LIMIT 20`,
  publicExams: `SELECT id, exam_code, title, category, mode, app_open_date, app_close_date, exam_date, fee_paise, lifecycle_status
       FROM institute_exams
      WHERE institute_id = $1
        AND lifecycle_status IN ('published', 'registration_open', 'closed')
        AND COALESCE((exam_config_json ->> 'showOnPersonalWebsite')::boolean, true) = true
      ORDER BY exam_date DESC LIMIT 50`,
  // institute_forms has no contact column; listings without an apply link point to the institute's approved e-mail.
  publicListings: `SELECT id, form_type, title, description, eligibility, application_deadline, external_url
       FROM institute_forms WHERE institute_id = $1 AND status = 'approved'
         AND (application_deadline IS NULL OR application_deadline >= (now() AT TIME ZONE 'Asia/Kolkata')::date)
      ORDER BY created_at DESC LIMIT 50`,
  publicMediaList: `SELECT id, kind FROM institute_website_media WHERE institute_id = $1 AND removed_at IS NULL ORDER BY kind, created_at DESC`,
  publicMedia: `SELECT m.storage_key, m.detected_media_type, m.file_size_bytes FROM institute_website_media m
       JOIN institute_websites w ON w.institute_id = m.institute_id AND w.slug = $1 AND w.status = 'active'
       JOIN users u ON u.id = w.institute_id AND u.role = 'center' AND u.account_status = 'approved'
       LEFT JOIN institute_verifications iv ON iv.institution_id = u.id
      WHERE m.id = $2 AND m.removed_at IS NULL AND iv.suspended_at IS NULL`,
});

function websiteView(row: Row | undefined) {
  if (!row) return null;
  return {
    username: row.slug ? String(row.slug) : null, requestedUsername: row.requested_slug ? String(row.requested_slug) : null,
    status: String(row.status) as WebsiteStatus, statusReason: String(row.status_reason ?? ''), title: String(row.title ?? ''), tagline: String(row.tagline ?? ''),
    about: String(row.about ?? ''), siteTemplate: String(row.site_template ?? 'institute') as SiteTemplate,
    customDomain: row.custom_domain ? String(row.custom_domain) : null,
    customDomainStatus: String(row.custom_domain_status ?? 'none'),
    customDomainFeePaise: Number(row.custom_domain_fee_paise ?? CUSTOM_DOMAIN_FEE_PAISE),
    customDomainUtr: row.custom_domain_utr ? String(row.custom_domain_utr) : null,
    brandingRemoved: Boolean(row.branding_removed),
    brandingRemovalStatus: String(row.branding_removal_status ?? 'none'),
    brandingRemovalFeePaise: Number(row.branding_removal_fee_paise ?? BRANDING_REMOVAL_FEE_PAISE),
    brandingRemovalUtr: row.branding_removal_utr ? String(row.branding_removal_utr) : null,
    brandingRemovalPayerName: row.branding_removal_payer_name ? String(row.branding_removal_payer_name) : null,
    brandingRemovalPaymentDate: day(row.branding_removal_payment_date),
    brandingRemovalNote: String(row.branding_removal_note ?? ''),
    socialLinks: (row.social_links ?? {}) as Record<string, string>, importantLinks: (row.important_links ?? []) as Array<{ label: string; url: string }>,
    showSections: (row.show_sections ?? {}) as Record<string, boolean>, version: Number(row.version ?? 1),
    reviewedAt: iso(row.reviewed_at), activatedAt: iso(row.activated_at), updatedAt: iso(row.updated_at),
  };
}
const mediaView = (row: Row) => ({ id: String(row.id), kind: String(row.kind), mediaType: String(row.detected_media_type ?? ''), sizeBytes: Number(row.file_size_bytes ?? 0), uploadedAt: iso(row.created_at) });
const noticeView = (row: Row) => ({ id: String(row.id), title: String(row.title), body: String(row.body ?? ''), linkUrl: String(row.link_url ?? ''), published: Boolean(row.is_published), publishedAt: iso(row.published_at), updatedAt: iso(row.updated_at) });
const eventView = (row: Row) => ({ id: String(row.id), action: String(row.action), side: String(row.actor_side), username: row.slug ? String(row.slug) : null, message: String(row.message ?? ''), at: iso(row.created_at) });

/** The public facts of a site: approved profile values only (never pending requests). */
function publicFacts(profileRow: Row) {
  const v = approvedValues(profileRow);
  return {
    name: v.instituteName, type: v.instituteType, registrationNumber: v.registrationNumber, affiliation: v.affiliationDetails,
    address: v.registeredAddress, state: v.state, district: v.district, pinCode: v.pinCode, email: v.contactEmail, phone: v.officialPhone, website: v.website,
    head: v.headName ? { name: v.headName, designation: v.headDesignation } : null,
  };
}

function parseByteRange(header: string, size: number): { start: number; end: number } | 'unsatisfiable' | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match) return null;
  if (size <= 0) return 'unsatisfiable';
  const [, rawStart, rawEnd] = match;
  if (!rawStart && !rawEnd) return null;
  if (!rawStart) {
    const suffixLength = Number(rawEnd);
    if (!Number.isSafeInteger(suffixLength) || suffixLength <= 0) return 'unsatisfiable';
    return { start: Math.max(0, size - suffixLength), end: size - 1 };
  }
  const start = Number(rawStart);
  const end = rawEnd ? Math.min(Number(rawEnd), size - 1) : size - 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= size || end < start) return 'unsatisfiable';
  return { start, end };
}

type StoredObjectStreamer = (response: Response, storageKey: string, mediaType: string, range?: { start: number; end: number }) => Promise<void>;
async function streamSiteMedia(request: Request, response: Response, media: Row, streamObject: StoredObjectStreamer): Promise<void> {
  const mediaType = String(media.detected_media_type);
  const fileSize = Number(media.file_size_bytes);
  response.setHeader('Accept-Ranges', 'bytes');
  let byteRange: { start: number; end: number } | undefined;
  if (mediaType.startsWith('video/') && typeof request.headers.range === 'string') {
    const range = parseByteRange(request.headers.range, fileSize);
    if (range === 'unsatisfiable') {
      response.status(416).setHeader('Content-Range', `bytes */${fileSize}`).end();
      return;
    }
    if (range) {
      byteRange = range;
      response.status(206)
        .setHeader('Content-Range', `bytes ${range.start}-${range.end}/${fileSize}`)
        .setHeader('Content-Length', String(range.end - range.start + 1));
    }
  }
  await streamObject(response, String(media.storage_key), mediaType, byteRange);
}


/** Public shape of an ELTNOY-published institute examination and of an approved listing (shared by site and preview). */
export function publicExam(row: Row) {
  return {
    id: String(row.id), code: String(row.exam_code), title: String(row.title), category: String(row.category), mode: String(row.mode),
    applicationOpens: day(row.app_open_date), applicationCloses: day(row.app_close_date), examDate: day(row.exam_date), feeRupees: Math.round(Number(row.fee_paise ?? 0)) / 100,
    status: String(row.lifecycle_status), section: CATEGORY_SECTION[String(row.category)] ?? 'examinations',
  };
}
export function publicListing(row: Row) {
  return {
    id: String(row.id), type: String(row.form_type), title: String(row.title), description: String(row.description ?? ''), eligibility: String(row.eligibility ?? ''),
    deadline: day(row.application_deadline), applyUrl: row.external_url ? String(row.external_url) : null,
  };
}

const empty = z.object({}).strict();
const usernameSchema = z.object({ username: z.string().max(60) }).strict();
const reasonSchema = z.object({ reason: z.string().trim().min(10, 'A reason of at least 10 characters is required.').max(500) }).strict();
const publishSchema = z.object({ published: z.boolean() }).strict();
const queueSchema = z.object({ status: z.enum([...WEBSITE_STATUSES, 'username_change'] as [string, ...string[]]).optional(), search: z.string().trim().max(80).optional() }).strict();
const like = (search?: string) => (search ? `%${search.replace(/[\\%_]/g, (m) => `\\${m}`)}%` : null);
const publicLimiter = rateLimit({ windowMs: 60 * 1000, limit: 120, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many requests. Try again in a minute.' } });
const checkLimiter = rateLimit({ windowMs: 60 * 1000, limit: 60, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many checks. Try again in a minute.' } });

export function createInstituteWebsiteRouter(
  database: WebsitePool = pool as unknown as WebsitePool,
  streamObject: StoredObjectStreamer = streamStoredObject,
): Router {
  const router = express.Router();

  async function own(client: QueryClient, instituteId: string, lock = false) {
    await client.query(WEBSITE_SQL.ensure, [instituteId]);
    const { rows } = await client.query(lock ? WEBSITE_SQL.lockOwn : WEBSITE_SQL.own, [instituteId]);
    return rows[0];
  }
  const event = (client: QueryClient, instituteId: string, action: string, side: 'institute' | 'eltnoy', actorId: string, slug: string | null, message = '') =>
    client.query(WEBSITE_SQL.event, [randomUUID(), instituteId, action, side, actorId, slug, message]);

  async function loadProgramApplicationCounts(client: QueryClient, instituteId: string) {
    const counts = { scholarship: 0, job: 0, freeEducation: 0 };
    const res = await client.query(
      `SELECT program_type, COUNT(*)::int AS n
         FROM ngo_program_applications
        WHERE institute_id = $1 AND status <> 'rejected'
        GROUP BY program_type`,
      [instituteId],
    ).catch(() => ({ rows: [] as Row[] }));
    for (const row of res.rows) {
      const pt = String(row.program_type ?? '');
      const n = Number(row.n ?? 0) || 0;
      if (pt === 'scholarship') counts.scholarship = n;
      else if (pt === 'job') counts.job = n;
      else if (pt === 'free_education') counts.freeEducation = n;
    }
    return counts;
  }

  // ----- Institute -----
  router.get('/center/website', ...CENTER, requireCenterPermission('website:read'), route(async (request, response) => {
    const id = userOf(request).id;
    const site = await inTransaction(database, (client) => own(client, id));
    const [media, notices, events, profile, exams, listings, programApplicationCounts, idnRes] = await Promise.all([
      database.query(WEBSITE_SQL.media, [id]), database.query(WEBSITE_SQL.notices, [id]), database.query(WEBSITE_SQL.events, [id]),
      database.query(PROFILE_SQL.profile, [id]), database.query(WEBSITE_SQL.publicExams, [id]), database.query(WEBSITE_SQL.publicListings, [id]),
      loadProgramApplicationCounts(database, id),
      database.query(`SELECT organization_type_code FROM institute_identifiers WHERE institute_id = $1 LIMIT 1`, [id]).catch(() => ({ rows: [] as Row[] })),
    ]);
    const registeredOrgCode = idnRes.rows[0]?.organization_type_code ? String(idnRes.rows[0].organization_type_code) : null;
    const view = websiteView(site);
    if (view && registeredOrgCode) {
      view.siteTemplate = siteTemplateForOrgCode(registeredOrgCode);
    }
    const policy = getInstitutionDocumentPolicy();
    response.set('Cache-Control', 'no-store').json({
      website: view, organizationTypeCode: (registeredOrgCode ?? 'ET-001') as OrgTypeCode, media: media.rows.map(mediaView), notices: notices.rows.map(noticeView), events: events.rows.map(eventView),
      facts: profile.rows[0] ? publicFacts(profile.rows[0]) : null,
      uploads: { enabled: policy.uploadEnabled, maxBytes: IMAGE_MAX_BYTES, maxVideoBytes: VIDEO_MAX_BYTES, maxVideos: MAX_VIDEOS },
      examinations: exams.rows.map(publicExam), listings: listings.rows.map(publicListing),
      programApplicationCounts,
    });
  }));

  router.get('/center/website/username-check', ...CENTER, requireCenterPermission('website:read'), checkLimiter, route(async (request, response) => {
    const raw = typeof request.query.username === 'string' ? request.query.username : '';
    const check = checkUsername(raw);
    if (!check.ok) { response.json({ available: false, reason: check.reason }); return; }
    const { rows } = await database.query(WEBSITE_SQL.usernameTaken, [userOf(request).id, check.username]);
    response.json(rows[0] ? { available: false, username: check.username, reason: 'This username is already taken.' } : { available: true, username: check.username });
  }));

  router.post('/center/website/username', ...CENTER, requireCenterPermission('website:write'), route(async (request, response) => {
    const data = body(usernameSchema, request);
    const check = checkUsername(data.username);
    if (!check.ok) throw new HttpError(400, check.reason, 'INVALID_USERNAME');
    const user = userOf(request);
    const site = await inTransaction(database, async (client) => {
      const current = await own(client, user.id, true);
      if (current.status === 'suspended') throw new HttpError(409, 'Your website is suspended by ELTNOY. Contact support.', 'SUSPENDED');
      if (current.slug === check.username) throw new HttpError(409, 'This is already your website username.', 'NO_CHANGE');
      if (current.status === 'pending_approval') throw new HttpError(409, 'Your website is waiting for ELTNOY approval. Wait for the decision before changing the username.', 'PENDING_APPROVAL');
      const { rows: taken } = await client.query(WEBSITE_SQL.usernameTaken, [user.id, check.username]);
      if (taken[0]) throw new HttpError(409, 'This username is already taken. Choose another.', 'USERNAME_TAKEN');
      const { rows } = await client.query(WEBSITE_SQL.requestUsername, [user.id, check.username]);
      await event(client, user.id, 'username_requested', 'institute', user.id, check.username);
      await audit(client, { action: 'institute_website.updated', actor: auditActor(request), organizationId: user.id, resourceId: user.id, metadata: { changed_fields: ['requested_username'] } });
      // A live site keeps its current address until ELTNOY approves the new username.
      if (current.status === 'active') {
        await notify.superAdmins(client, 'website.username_requested', `Website username change: ${check.username}`, `Live site /i/${String(current.slug)} asks to move to /i/${check.username}.`, user.id, 'websites');
      }
      return rows[0];
    });
    response.json({ website: websiteView(site) });
  }));

  router.post('/center/website/activate', ...CENTER, requireCenterPermission('website:write'), route(async (request, response) => {
    body(empty, request);
    const user = userOf(request);
    const site = await inTransaction(database, async (client) => {
      const current = await own(client, user.id, true);
      if (!['draft', 'rejected'].includes(String(current.status))) throw new HttpError(409, current.status === 'active' ? 'Your website is already live.' : 'Your website is waiting for ELTNOY or is suspended.', 'INVALID_TRANSITION');
      const username = current.requested_slug ?? current.slug;
      if (!username) throw new HttpError(409, 'Choose a website username first.', 'USERNAME_REQUIRED');
      const { rows } = await client.query(WEBSITE_SQL.setStatus, [user.id, current.status, 'pending_approval', '', null]);
      await event(client, user.id, 'activation_requested', 'institute', user.id, String(username));
      await audit(client, { action: 'institute_website.status_changed', actor: auditActor(request), organizationId: user.id, resourceId: user.id, metadata: { slug: String(username), previous_status: String(current.status), new_status: 'pending_approval' } });
      await notify.superAdmins(client, 'website.activation_requested', `Website activation request: ${username}`, 'An institute asked ELTNOY to publish its website.', user.id, 'websites');
      return rows[0];
    });
    response.json({ website: websiteView(site) });
  }));

  router.post('/center/website/unpublish', ...CENTER, requireCenterPermission('website:write'), route(async (request, response) => {
    body(empty, request);
    const user = userOf(request);
    const site = await inTransaction(database, async (client) => {
      const current = await own(client, user.id, true);
      if (!['active', 'pending_approval'].includes(String(current.status))) throw new HttpError(409, 'Your website is not published.', 'INVALID_TRANSITION');
      const { rows } = await client.query(WEBSITE_SQL.setStatus, [user.id, current.status, 'draft', 'Taken offline by the institute.', null]);
      await event(client, user.id, 'unpublished', 'institute', user.id, current.slug ? String(current.slug) : null);
      await audit(client, { action: 'institute_website.status_changed', actor: auditActor(request), organizationId: user.id, resourceId: user.id, metadata: { slug: String(current.slug ?? ''), previous_status: String(current.status), new_status: 'draft' } });
      return rows[0];
    });
    response.json({ website: websiteView(site) });
  }));

  router.put('/center/website/content', ...CENTER, requireCenterPermission('website:write'), route(async (request, response) => {
    const data = body(websiteContentSchema, request);
    const user = userOf(request);
    const site = await inTransaction(database, async (client) => {
      const current = await own(client, user.id, true);
      const idnRes = await client.query(`SELECT organization_type_code FROM institute_identifiers WHERE institute_id = $1 LIMIT 1`, [user.id]).catch(() => ({ rows: [] as Row[] }));
      const registeredOrgCode = idnRes.rows[0]?.organization_type_code ? String(idnRes.rows[0].organization_type_code) : null;
      // Category lock: client self-service cannot switch website template away from registered organization type.
      const lockedTemplate = registeredOrgCode ? siteTemplateForOrgCode(registeredOrgCode) : String(current.site_template ?? 'institute');
      // Identity lock: Organization name / website title cannot be changed by client self-service.
      const lockedTitle = String(current.title ?? '');
      const social = Object.fromEntries(Object.entries(data.socialLinks).filter(([, v]) => v));
      const { rows } = await client.query(WEBSITE_SQL.updateContent, [
        user.id, data.version, lockedTitle, data.tagline, data.about, JSON.stringify(social),
        JSON.stringify(data.importantLinks), JSON.stringify(data.showSections), lockedTemplate,
      ]);
      if (!rows[0]) throw new HttpError(409, 'The website was changed in another window. Reload and try again.', 'VERSION_CONFLICT');
      const changed: string[] = (['tagline', 'about'] as const).filter((k) => String(current[k] ?? '') !== data[k]);
      if (String(current.site_template ?? 'institute') !== lockedTemplate) changed.push('site_template');
      if (JSON.stringify(current.social_links ?? {}) !== JSON.stringify(social)) changed.push('social_links');
      if (JSON.stringify(current.important_links ?? []) !== JSON.stringify(data.importantLinks)) changed.push('important_links');
      if (JSON.stringify(current.show_sections ?? {}) !== JSON.stringify(data.showSections)) changed.push('show_sections');
      await audit(client, { action: 'institute_website.updated', actor: auditActor(request), organizationId: user.id, resourceId: user.id, metadata: { changed_fields: changed.length ? changed : ['none'] } });
      return rows[0];
    });
    response.json({ website: websiteView(site) });
  }));

  router.post('/center/website/custom-domain', ...CENTER, requireCenterOwnerOnly, route(async (request, response) => {
    const data = body(customDomainRequestSchema, request);
    const user = userOf(request);
    const site = await inTransaction(database, async (client) => {
      const current = await own(client, user.id, true);
      if (String(current.custom_domain_status ?? '') === 'active') {
        throw new HttpError(409, 'A custom domain is already active on your website. Contact ELTNOY support to change it.', 'DOMAIN_ALREADY_ACTIVE');
      }
      if (String(current.custom_domain_status ?? '') === 'requested') {
        throw new HttpError(409, 'A custom domain request is already pending Super Admin verification.', 'DOMAIN_REQUEST_PENDING');
      }
      const { rows: taken } = await client.query(
        `SELECT 1 FROM institute_websites WHERE institute_id <> $1 AND lower(COALESCE(custom_domain, '')) = lower($2) AND custom_domain_status IN ('requested', 'active') LIMIT 1`,
        [user.id, data.customDomain],
      );
      if (taken[0]) throw new HttpError(409, 'This custom domain is already registered by another institute.', 'DOMAIN_TAKEN');
      const { rows } = await client.query(WEBSITE_SQL.requestCustomDomain, [user.id, data.customDomain, data.utrNumber]);
      await event(client, user.id, 'custom_domain_requested', 'institute', user.id, data.customDomain, `UTR: ${data.utrNumber}`);
      await audit(client, { action: 'institute_website.domain_changed', actor: auditActor(request), organizationId: user.id, resourceId: user.id, metadata: { custom_domain: data.customDomain, new_status: 'requested' } });
      await notify.superAdmins(client, 'website.custom_domain_requested', `Custom domain request: ${data.customDomain}`, `An institute requested custom domain mapping (${data.customDomain}) with UTR ${data.utrNumber}.`, user.id, 'websites');
      return rows[0];
    });
    response.json({ website: websiteView(site) });
  }));

  router.post('/center/website/branding-removal', ...CENTER, requireCenterOwnerOnly, route(async (request, response) => {
    const data = body(brandingRemovalRequestSchema, request);
    const user = userOf(request);
    const site = await inTransaction(database, async (client) => {
      const current = await own(client, user.id, true);
      if (current.branding_removed) throw new HttpError(409, 'ELTNOY Technology branding is already removed on your website.', 'ALREADY_WHITE_LABEL');
      if (String(current.branding_removal_status ?? '') === 'pending_verification') {
        throw new HttpError(409, 'A white-label branding removal request is already pending verification.', 'BRANDING_REQUEST_PENDING');
      }
      const { rows } = await client.query(WEBSITE_SQL.requestBrandingRemoval, [user.id, data.utrNumber, data.payerName, data.paymentDate]);
      await event(client, user.id, 'branding_removal_requested', 'institute', user.id, current.slug ? String(current.slug) : null, `Rs. 20,000 White-Label UTR: ${data.utrNumber}`);
      await audit(client, { action: 'institute_website.branding_changed', actor: auditActor(request), organizationId: user.id, resourceId: user.id, metadata: { branding_removed: false, new_status: 'pending_verification', fee_paise: BRANDING_REMOVAL_FEE_PAISE } });
      await notify.superAdmins(client, 'website.branding_removal_requested', 'White-Label Branding Removal Request (Rs. 20,000)', `UTR ${data.utrNumber} submitted by ${data.payerName} to remove ELTNOY Technology header & footer branding.`, user.id, 'websites');
      return rows[0];
    });
    response.json({ website: websiteView(site) });
  }));

  const imageLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many uploads. Try again later.' } });
  router.post('/center/website/media', ...CENTER, requireCenterPermission('website:write'), imageLimiter, route(async (request, response) => {
    const kind = String(request.query.kind ?? '');
    if (!['logo', 'banner', 'gallery', 'video'].includes(kind)) throw new HttpError(400, 'Choose logo, banner, gallery or video.', 'INVALID_REQUEST');
    if (kind === 'logo') {
      throw new HttpError(403, 'Organization logo is locked to verified identity. Contact ELTNOY Super Admin to update the logo.', 'LOGO_LOCKED');
    }
    const policy = getInstitutionDocumentPolicy();
    if (!policy.uploadEnabled) throw new HttpError(503, 'Media cannot be uploaded yet: private file storage is not switched on.', 'UPLOADS_DISABLED');
    if (request.headers['content-type'] !== 'application/octet-stream') throw new HttpError(415, 'Upload the file as application/octet-stream.', 'INVALID_REQUEST');
    const user = userOf(request);
    await inTransaction(database, (client) => own(client, user.id));
    const isVideo = kind === 'video';
    const staged = await stageUpload(request, {
      maxBytes: isVideo ? VIDEO_MAX_BYTES : IMAGE_MAX_BYTES,
      allowedMediaTypes: isVideo ? ['video/mp4', 'video/webm'] : ['image/jpeg', 'image/png'],
    });
    let finalPath: string | undefined; let committed = false;
    try {
      if (isVideo && !(await stagedVideoSignatureIsValid(staged.quarantinePath, staged.detectedMediaType))) {
        throw new HttpError(415, 'The file does not contain a valid MP4 or WebM signature.', 'INVALID_VIDEO');
      }
      const media = await inTransaction(database, async (client) => {
        await own(client, user.id, true);
        if (kind === 'gallery' || isVideo) {
          const countSql = isVideo ? WEBSITE_SQL.videoCount : WEBSITE_SQL.galleryCount;
          const maxCount = isVideo ? MAX_VIDEOS : MAX_GALLERY;
          const { rows } = await client.query(countSql, [user.id]);
          if (Number(rows[0]?.n ?? 0) >= maxCount) {
            throw new HttpError(409, isVideo ? `An institute can have at most ${MAX_VIDEOS} videos.` : `The gallery can hold at most ${MAX_GALLERY} images. Remove one first.`, isVideo ? 'VIDEO_LIMIT' : 'GALLERY_FULL');
          }
        } else {
          await client.query(WEBSITE_SQL.removeKind, [user.id, kind]); // one current logo / banner; earlier ones kept as removed
        }
        const storageKey = randomUUID();
        finalPath = await finalizeStagedFile(staged.quarantinePath, storageKey);
        const inserted = await client.query(WEBSITE_SQL.insertMedia, [randomUUID(), user.id, kind, storageKey, staged.detectedMediaType, staged.fileSizeBytes, staged.contentSha256, user.id]);
        await audit(client, { action: 'institute_website.media_changed', actor: auditActor(request), organizationId: user.id, resourceId: String(inserted.rows[0].id), metadata: { kind, change: 'uploaded' } });
        return inserted.rows[0];
      });
      committed = true;
      response.status(201).json({ media: mediaView(media) });
    } finally {
      await cleanupUpload(staged, committed ? undefined : finalPath);
    }
  }));

  router.post('/center/website/media/:mediaId/remove', ...CENTER, requireCenterPermission('website:write'), route(async (request, response) => {
    const id = uuidParam(request, 'mediaId');
    body(empty, request);
    const user = userOf(request);
    await inTransaction(database, async (client) => {
      const existing = await client.query(
        'SELECT id, kind FROM institute_website_media WHERE id = $1 AND institute_id = $2 AND removed_at IS NULL FOR UPDATE',
        [id, user.id],
      );
      if (!existing.rows[0]) throw new HttpError(404, 'Media not found.', 'NOT_FOUND');
      if (String(existing.rows[0].kind) === 'logo') {
        throw new HttpError(403, 'Organization logo is locked to verified identity. Contact ELTNOY Super Admin to update the logo.', 'LOGO_LOCKED');
      }
      const { rows } = await client.query(WEBSITE_SQL.removeMedia, [id, user.id]);
      if (!rows[0]) throw new HttpError(404, 'Media not found.', 'NOT_FOUND');
      await audit(client, { action: 'institute_website.media_changed', actor: auditActor(request), organizationId: user.id, resourceId: id, metadata: { kind: String(rows[0].kind), change: 'removed' } });
    });
    response.json({ ok: true });
  }));

  router.get('/center/website/media/:mediaId/content', ...CENTER, requireCenterPermission('website:read'), route(async (request, response) => {
    const id = uuidParam(request, 'mediaId');
    const { rows } = await database.query(WEBSITE_SQL.ownMedia, [id, userOf(request).id]);
    if (!rows[0]) throw new HttpError(404, 'Media not found.', 'NOT_FOUND');
    await streamSiteMedia(request, response, rows[0], streamObject);
  }));

  router.post('/center/website/notices', ...CENTER, requireCenterPermission('website:write'), route(async (request, response) => {
    const data = body(noticeSchema, request);
    const user = userOf(request);
    const notice = await inTransaction(database, async (client) => {
      await own(client, user.id);
      const { rows } = await client.query(WEBSITE_SQL.insertNotice, [randomUUID(), user.id, data.title, data.body, data.linkUrl, data.publish]);
      await audit(client, { action: 'institute_website.notice_changed', actor: auditActor(request), organizationId: user.id, resourceId: String(rows[0].id), metadata: { change: 'created', is_published: data.publish } });
      return rows[0];
    });
    response.status(201).json({ notice: noticeView(notice) });
  }));

  router.put('/center/website/notices/:noticeId', ...CENTER, requireCenterPermission('website:write'), route(async (request, response) => {
    const id = uuidParam(request, 'noticeId');
    const data = body(noticeSchema, request);
    const user = userOf(request);
    const notice = await inTransaction(database, async (client) => {
      const { rows } = await client.query(WEBSITE_SQL.updateNotice, [id, user.id, data.title, data.body, data.linkUrl, data.publish]);
      if (!rows[0]) throw new HttpError(404, 'Notice not found.', 'NOT_FOUND');
      await audit(client, { action: 'institute_website.notice_changed', actor: auditActor(request), organizationId: user.id, resourceId: id, metadata: { change: 'edited', is_published: data.publish } });
      return rows[0];
    });
    response.json({ notice: noticeView(notice) });
  }));

  router.post('/center/website/notices/:noticeId/remove', ...CENTER, requireCenterPermission('website:write'), route(async (request, response) => {
    const id = uuidParam(request, 'noticeId');
    body(empty, request);
    const user = userOf(request);
    await inTransaction(database, async (client) => {
      const { rows } = await client.query(WEBSITE_SQL.removeNotice, [id, user.id]);
      if (!rows[0]) throw new HttpError(404, 'Notice not found.', 'NOT_FOUND');
      await audit(client, { action: 'institute_website.notice_changed', actor: auditActor(request), organizationId: user.id, resourceId: id, metadata: { change: 'removed', is_published: false } });
    });
    response.json({ ok: true });
  }));

  // ----- Super Admin -----
  router.get('/admin/websites', ...SUPER_ADMIN, route(async (request, response) => {
    const filters = queueSchema.safeParse(request.query);
    if (!filters.success) throw new HttpError(400, 'Invalid filter.', 'INVALID_REQUEST');
    const [list, counts] = await Promise.all([database.query(WEBSITE_SQL.queue, [filters.data.status ?? null, like(filters.data.search)]), database.query(WEBSITE_SQL.counts)]);
    const byStatus = Object.fromEntries(WEBSITE_STATUSES.map((s) => [s, Number(counts.rows.find((r) => r.status === s)?.n ?? 0)]));
    response.set('Cache-Control', 'no-store').json({
      counts: { ...byStatus, username_change: counts.rows.reduce((sum, r) => sum + Number(r.username_changes ?? 0), 0) },
      websites: list.rows.map((row) => ({
        instituteId: String(row.institute_id), instituteName: String(row.institute_name), instituteLoginId: String(row.login_id),
        username: row.slug ? String(row.slug) : null, requestedUsername: row.requested_slug ? String(row.requested_slug) : null,
        status: String(row.status), title: String(row.title ?? ''), siteTemplate: String(row.site_template ?? 'institute'),
        customDomain: row.custom_domain ? String(row.custom_domain) : null, customDomainStatus: String(row.custom_domain_status ?? 'none'), customDomainUtr: row.custom_domain_utr ? String(row.custom_domain_utr) : null,
        brandingRemoved: Boolean(row.branding_removed), brandingRemovalStatus: String(row.branding_removal_status ?? 'none'), brandingRemovalUtr: row.branding_removal_utr ? String(row.branding_removal_utr) : null,
        updatedAt: iso(row.updated_at), activatedAt: iso(row.activated_at),
      })),
    });
  }));

  router.get('/admin/websites/:institutionId', ...SUPER_ADMIN, route(async (request, response) => {
    const id = INSTITUTE_ID.safeParse(request.params.institutionId);
    if (!id.success) throw new HttpError(404, 'Website not found.', 'NOT_FOUND');
    const { rows } = await database.query(WEBSITE_SQL.own, [id.data]);
    if (!rows[0]) throw new HttpError(404, 'Website not found.', 'NOT_FOUND');
    const [events, media, notices, profile, exams, listings, contentRes] = await Promise.all([
      database.query(WEBSITE_SQL.events, [id.data]), database.query(WEBSITE_SQL.media, [id.data]), database.query(WEBSITE_SQL.notices, [id.data]), database.query(PROFILE_SQL.profile, [id.data]),
      database.query(WEBSITE_SQL.publicExams, [id.data]), database.query(WEBSITE_SQL.publicListings, [id.data]),
      database.query('SELECT draft_json, published_json FROM website_content WHERE institute_id = $1', [id.data]).catch(() => ({ rows: [] as Row[] })),
    ]);
    response.set('Cache-Control', 'no-store').json({
      website: websiteView(rows[0]), events: events.rows.map(eventView), media: media.rows.map(mediaView), notices: notices.rows.map(noticeView),
      facts: profile.rows[0] ? publicFacts(profile.rows[0]) : null,
      builderContent: contentRes.rows[0]?.draft_json ?? contentRes.rows[0]?.published_json ?? null,
      examinations: exams.rows.map(publicExam), listings: listings.rows.map(publicListing),
    });
  }));

  const decide = (action: 'approve' | 'reject' | 'suspend' | 'restore') => route(async (request, response) => {
    const id = INSTITUTE_ID.safeParse(request.params.institutionId);
    if (!id.success) throw new HttpError(404, 'Website not found.', 'NOT_FOUND');
    const reason = action === 'approve' ? (body(empty, request), '') : body(reasonSchema, request).reason;
    const user = userOf(request);
    const site = await inTransaction(database, async (client) => {
      const { rows } = await client.query(WEBSITE_SQL.lockOwn, [id.data]);
      const current = rows[0];
      if (!current) throw new HttpError(404, 'Website not found.', 'NOT_FOUND');
      const from = String(current.status);
      const usernameChange = from === 'active' && current.requested_slug;
      let updated: Row | undefined; let to = from; let eventAction: string = action === 'approve' ? 'approved' : action === 'reject' ? 'rejected' : action === 'suspend' ? 'suspended' : 'restored';
      if (action === 'approve') {
        if (from !== 'pending_approval' && !usernameChange) throw new HttpError(409, 'Nothing is waiting for approval on this website.', 'INVALID_TRANSITION');
        const username = String(current.requested_slug ?? current.slug);
        const { rows: taken } = await client.query(WEBSITE_SQL.usernameTaken, [id.data, username]);
        if (taken[0]) throw new HttpError(409, 'Another institute holds this username.', 'USERNAME_TAKEN');
        ({ rows: [updated] } = await client.query(WEBSITE_SQL.approve, [id.data, user.id]));
        to = 'active';
      } else if (action === 'reject') {
        if (from === 'pending_approval') ({ rows: [updated] } = await client.query(WEBSITE_SQL.setStatus, [id.data, from, 'rejected', reason, user.id]));
        else if (usernameChange) ({ rows: [updated] } = await client.query(WEBSITE_SQL.dropRequest, [id.data, reason, user.id]));
        else throw new HttpError(409, 'Nothing is waiting for approval on this website.', 'INVALID_TRANSITION');
        to = String(updated?.status ?? from);
      } else if (action === 'suspend') {
        if (from !== 'active') throw new HttpError(409, 'Only a live website can be suspended.', 'INVALID_TRANSITION');
        ({ rows: [updated] } = await client.query(WEBSITE_SQL.setStatus, [id.data, from, 'suspended', reason, user.id]));
        to = 'suspended';
      } else {
        if (from !== 'suspended') throw new HttpError(409, 'This website is not suspended.', 'INVALID_TRANSITION');
        ({ rows: [updated] } = await client.query(WEBSITE_SQL.setStatus, [id.data, from, 'active', '', user.id]));
        to = 'active'; eventAction = 'restored';
      }
      if (!updated) throw new HttpError(409, 'The website changed meanwhile. Reload it.', 'CONFLICT');
      const slug = String(updated.slug ?? current.requested_slug ?? '');
      await client.query(WEBSITE_SQL.event, [randomUUID(), id.data, eventAction, 'eltnoy', user.id, slug || null, reason]);
      await audit(client, { action: 'institute_website.status_changed', actor: auditActor(request), organizationId: id.data, resourceId: id.data, metadata: { slug, previous_status: from, new_status: to } });
      const message: Record<string, [string, string]> = {
        approved: ['Your website is live', `ELTNOY approved your website at /i/${slug}.`],
        rejected: [usernameChange ? 'Website username change not approved' : 'Website not approved', `Reason: ${reason}`],
        suspended: ['Your website is suspended', `Reason: ${reason}`],
        restored: ['Your website is live again', 'ELTNOY lifted the suspension.'],
      };
      await notify.user(client, id.data, `website.${eventAction}`, message[eventAction][0], message[eventAction][1].slice(0, 500), id.data, 'institute-website');
      return updated;
    });
    response.json({ website: websiteView(site) });
  });
  router.post('/admin/websites/:institutionId/approve', ...SUPER_ADMIN, decide('approve'));
  router.post('/admin/websites/:institutionId/reject', ...SUPER_ADMIN, decide('reject'));
  router.post('/admin/websites/:institutionId/suspend', ...SUPER_ADMIN, decide('suspend'));
  router.post('/admin/websites/:institutionId/restore', ...SUPER_ADMIN, decide('restore'));

  const domainDecisionSchema = z.object({ decision: z.enum(['active', 'rejected']), note: z.string().trim().max(300).optional() }).strict();
  router.post('/admin/websites/:institutionId/custom-domain', ...SUPER_ADMIN, route(async (request, response) => {
    const id = INSTITUTE_ID.safeParse(request.params.institutionId);
    if (!id.success) throw new HttpError(404, 'Website not found.', 'NOT_FOUND');
    const data = body(domainDecisionSchema, request);
    const user = userOf(request);
    const site = await inTransaction(database, async (client) => {
      const { rows } = await client.query(WEBSITE_SQL.lockOwn, [id.data]);
      if (!rows[0] || !rows[0].custom_domain) throw new HttpError(404, 'No custom domain request found.', 'NOT_FOUND');
      if (String(rows[0].custom_domain_status ?? '') !== 'requested') {
        throw new HttpError(409, 'No pending custom domain request to decide.', 'INVALID_TRANSITION');
      }
      const customDomain = String(rows[0].custom_domain);
      const updated = (await client.query(WEBSITE_SQL.decideCustomDomain, [id.data, data.decision])).rows[0];
      if (data.decision === 'active') {
        await client.query(`UPDATE website_domains SET custom_domain = $2, updated_at = now() WHERE institute_id = $1`, [id.data, customDomain]);
      } else {
        await client.query(`UPDATE website_domains SET custom_domain = NULL, updated_at = now() WHERE institute_id = $1 AND lower(COALESCE(custom_domain, '')) = lower($2)`, [id.data, customDomain]);
      }
      await event(client, id.data, data.decision === 'active' ? 'custom_domain_approved' : 'custom_domain_rejected', 'eltnoy', user.id, customDomain, data.note ?? '');
      await audit(client, { action: 'institute_website.domain_changed', actor: auditActor(request), organizationId: id.data, resourceId: id.data, metadata: { custom_domain: customDomain, new_status: data.decision } });
      await notify.user(
        client,
        id.data,
        data.decision === 'active' ? 'website.custom_domain_approved' : 'website.custom_domain_rejected',
        data.decision === 'active' ? 'Custom domain approved' : 'Custom domain request rejected',
        (data.decision === 'active' ? `Your custom domain ${customDomain} is now active.` : `Custom domain ${customDomain} was not approved.${data.note ? ` Note: ${data.note}` : ''}`).slice(0, 500),
        id.data,
        'institute-website',
      );
      return updated;
    });
    response.json({ website: websiteView(site) });
  }));

  const brandingDecisionSchema = z.object({ decision: z.enum(['approved', 'rejected']), note: z.string().trim().max(300).optional() }).strict();
  router.post('/admin/websites/:institutionId/branding-removal', ...SUPER_ADMIN, route(async (request, response) => {
    const id = INSTITUTE_ID.safeParse(request.params.institutionId);
    if (!id.success) throw new HttpError(404, 'Website not found.', 'NOT_FOUND');
    const data = body(brandingDecisionSchema, request);
    const user = userOf(request);
    const site = await inTransaction(database, async (client) => {
      const { rows } = await client.query(WEBSITE_SQL.lockOwn, [id.data]);
      if (!rows[0]) throw new HttpError(404, 'Website not found.', 'NOT_FOUND');
      if (String(rows[0].branding_removal_status ?? '') !== 'pending_verification') {
        throw new HttpError(409, 'No pending white-label branding removal request to decide.', 'INVALID_TRANSITION');
      }
      const removed = data.decision === 'approved';
      const updated = (await client.query(WEBSITE_SQL.decideBrandingRemoval, [id.data, removed, data.decision, data.note ?? ''])).rows[0];
      await event(client, id.data, removed ? 'branding_removed' : 'branding_removal_rejected', 'eltnoy', user.id, rows[0].slug ? String(rows[0].slug) : null, data.note ?? '');
      await audit(client, { action: 'institute_website.branding_changed', actor: auditActor(request), organizationId: id.data, resourceId: id.data, metadata: { branding_removed: removed, new_status: data.decision, fee_paise: BRANDING_REMOVAL_FEE_PAISE } });
      await notify.user(
        client,
        id.data,
        removed ? 'website.branding_removed' : 'website.branding_removal_rejected',
        removed ? 'White-label branding removal approved' : 'White-label branding removal rejected',
        (removed ? 'ELTNOY Technology branding has been removed from your website.' : `Branding removal request was not approved.${data.note ? ` Note: ${data.note}` : ''}`).slice(0, 500),
        id.data,
        'institute-website',
      );
      return updated;
    });
    response.json({ website: websiteView(site) });
  }));

  router.get('/admin/websites/:institutionId/media/:mediaId/content', ...SUPER_ADMIN, route(async (request, response) => {
    const id = INSTITUTE_ID.safeParse(request.params.institutionId);
    const mediaId = uuidParam(request, 'mediaId');
    if (!id.success) throw new HttpError(404, 'Image not found.', 'NOT_FOUND');
    const { rows } = await database.query(WEBSITE_SQL.ownMedia, [mediaId, id.data]);
    if (!rows[0]) throw new HttpError(404, 'Image not found.', 'NOT_FOUND');
    await streamSiteMedia(request, response, rows[0], streamObject);
  }));

  router.post('/admin/websites/:institutionId/media', ...SUPER_ADMIN, imageLimiter, route(async (request, response) => {
    const id = INSTITUTE_ID.safeParse(request.params.institutionId);
    if (!id.success) throw new HttpError(404, 'Website not found.', 'NOT_FOUND');
    const kind = String(request.query.kind ?? '');
    if (!['logo', 'banner', 'gallery'].includes(kind)) throw new HttpError(400, 'Choose logo, banner, or gallery.', 'INVALID_REQUEST');
    const policy = getInstitutionDocumentPolicy();
    if (!policy.uploadEnabled) throw new HttpError(503, 'Media cannot be uploaded yet: private file storage is not switched on.', 'UPLOADS_DISABLED');
    if (request.headers['content-type'] !== 'application/octet-stream') throw new HttpError(415, 'Upload the file as application/octet-stream.', 'INVALID_REQUEST');
    const user = userOf(request);
    const instCheck = await database.query(`SELECT 1 FROM users WHERE id = $1 AND role = 'center' LIMIT 1`, [id.data]);
    if (!instCheck.rows[0]) throw new HttpError(404, 'Website not found.', 'NOT_FOUND');
    await inTransaction(database, (client) => own(client, id.data));
    const staged = await stageUpload(request, {
      maxBytes: IMAGE_MAX_BYTES,
      allowedMediaTypes: ['image/jpeg', 'image/png'],
    });
    let finalPath: string | undefined;
    let committed = false;
    try {
      const media = await inTransaction(database, async (client) => {
        await own(client, id.data, true);
        if (kind === 'gallery') {
          const { rows } = await client.query(WEBSITE_SQL.galleryCount, [id.data]);
          if (Number(rows[0]?.n ?? 0) >= MAX_GALLERY) {
            throw new HttpError(409, `The gallery can hold at most ${MAX_GALLERY} images. Remove one first.`, 'GALLERY_FULL');
          }
        } else {
          await client.query(WEBSITE_SQL.removeKind, [id.data, kind]);
        }
        const storageKey = randomUUID();
        finalPath = await finalizeStagedFile(staged.quarantinePath, storageKey);
        const inserted = await client.query(WEBSITE_SQL.insertMedia, [randomUUID(), id.data, kind, storageKey, staged.detectedMediaType, staged.fileSizeBytes, staged.contentSha256, user.id]);
        await audit(client, { action: 'institute_website.media_changed', actor: auditActor(request), organizationId: id.data, resourceId: String(inserted.rows[0].id), metadata: { kind, change: 'super_admin_uploaded' } });
        return inserted.rows[0];
      });
      committed = true;
      response.status(201).json({ media: mediaView(media) });
    } finally {
      await cleanupUpload(staged, committed ? undefined : finalPath);
    }
  }));

  router.post('/admin/websites/:institutionId/media/:mediaId/remove', ...SUPER_ADMIN, route(async (request, response) => {
    const id = INSTITUTE_ID.safeParse(request.params.institutionId);
    const mediaId = uuidParam(request, 'mediaId');
    if (!id.success) throw new HttpError(404, 'Website not found.', 'NOT_FOUND');
    body(empty, request);
    await inTransaction(database, async (client) => {
      const { rows } = await client.query(WEBSITE_SQL.removeMedia, [mediaId, id.data]);
      if (!rows[0]) throw new HttpError(404, 'Media not found.', 'NOT_FOUND');
      await audit(client, { action: 'institute_website.media_changed', actor: auditActor(request), organizationId: id.data, resourceId: mediaId, metadata: { kind: String(rows[0].kind), change: 'super_admin_removed' } });
    });
    response.json({ ok: true });
  }));

  router.get('/public/organization-types', route(async (_request, response) => {
    response.set('Cache-Control', 'public, max-age=300').json({ organizationTypes: ORGANIZATION_TYPES });
  }));

  router.get('/public/website-templates', route(async (_request, response) => {
    response.set('Cache-Control', 'public, max-age=300').json({ templates: WEBSITE_TEMPLATES });
  }));

  router.get('/public/username-check', checkLimiter, route(async (request, response) => {
    const raw = typeof request.query.username === 'string' ? request.query.username : '';
    const check = checkUsername(raw);
    if (!check.ok) { response.json({ available: false, reason: check.reason }); return; }
    const { rows } = await database.query(
      `SELECT 1 FROM institute_websites WHERE slug = $1 OR requested_slug = $1 UNION ALL SELECT 1 FROM website_domains WHERE username = $1 LIMIT 1`,
      [check.username],
    );
    if (rows[0]) { response.json({ available: false, username: check.username, reason: 'This username is already taken.' }); return; }
    response.json({ available: true, username: check.username, primaryDomain: `${check.username}.eltnoy.com` });
  }));

  router.get('/public/domains/resolve', publicLimiter, route(async (request, response) => {
    const host = typeof request.query.host === 'string' ? request.query.host.trim().toLowerCase().replace(/^www\./, '') : '';
    if (!host || host.length > 150) throw new HttpError(400, 'Provide a valid host.', 'INVALID_REQUEST');
    const { rows } = await database.query(
      `SELECT d.username, d.primary_domain, CASE WHEN w.custom_domain_status = 'active' THEN COALESCE(d.custom_domain, w.custom_domain) ELSE NULL END AS custom_domain,
              d.domain_status, d.valid_until, w.status AS website_status
         FROM website_domains d
         JOIN institute_websites w ON w.institute_id = d.institute_id
         JOIN users u ON u.id = w.institute_id AND u.role = 'center' AND u.account_status = 'approved'
         LEFT JOIN institute_verifications iv ON iv.institution_id = u.id
        WHERE w.status = 'active'
          AND d.domain_status = 'active'
          AND iv.suspended_at IS NULL
          AND (
            lower(d.primary_domain) = $1
            OR (w.custom_domain_status = 'active' AND (lower(COALESCE(d.custom_domain, '')) = $1 OR lower(COALESCE(w.custom_domain, '')) = $1))
          )
        LIMIT 1`,
      [host],
    );
    if (!rows[0] || rows[0].website_status !== 'active') { response.status(404).json({ found: false }); return; }
    response.json({ found: true, username: String(rows[0].username), primaryDomain: String(rows[0].primary_domain), customDomain: rows[0].custom_domain ? String(rows[0].custom_domain) : null, domainStatus: String(rows[0].domain_status), validUntil: iso(rows[0].valid_until) });
  }));

  // ----- Public: one template, resolved by username -----
  router.get('/public/sites/:username', publicLimiter, route(async (request, response) => {
    const check = checkUsername(String(request.params.username ?? ''));
    response.set('Cache-Control', 'no-store');
    if (!check.ok) { response.status(404).json({ status: 'not_found' }); return; }
    const { rows } = await database.query(WEBSITE_SQL.publicSite, [check.username]);
    const site = rows[0];
    if (!site) { response.status(404).json({ status: 'not_found' }); return; }
    const instituteId = String(site.institute_id);
    const [profile, notices, exams, listings, media, metaRes, paymentRes, programApplicationCounts] = await Promise.all([
      database.query(PROFILE_SQL.profile, [instituteId]), database.query(WEBSITE_SQL.publicNotices, [instituteId]),
      database.query(WEBSITE_SQL.publicExams, [instituteId]), database.query(WEBSITE_SQL.publicListings, [instituteId]),
      database.query(WEBSITE_SQL.publicMediaList, [instituteId]),
      database.query(
        `SELECT w.organization_type_code, w.template_family, idn.institute_code, wc.published_json, wc.draft_json
           FROM institute_websites w
           LEFT JOIN institute_identifiers idn ON idn.institute_id = w.institute_id
           LEFT JOIN website_content wc ON wc.institute_id = w.institute_id
          WHERE w.institute_id = $1`,
        [instituteId],
      ).catch(() => ({ rows: [] as Row[] })),
      database.query(`SELECT upi_id, upi_payee_name FROM subscription_settings WHERE id = 'default' LIMIT 1`).catch(() => ({ rows: [] as Row[] })),
      loadProgramApplicationCounts(database, instituteId),
    ]);
    const show = (site.show_sections ?? {}) as Record<string, boolean>;
    const examRows = exams.rows.map(publicExam);
    const m = metaRes.rows[0];
    const upiRow = paymentRes.rows[0];
    response.json({
      site: {
        username: check.username, title: String(site.title || ''), tagline: String(site.tagline ?? ''), about: String(site.about ?? ''),
        siteTemplate: String(site.site_template ?? 'institute') as SiteTemplate,
        organizationTypeCode: m?.organization_type_code ? String(m.organization_type_code) : 'ET-001',
        templateFamily: m?.template_family ? String(m.template_family) : 'premium_modern',
        instituteCode: m?.institute_code ? String(m.institute_code) : null,
        builderContent: m?.published_json ?? m?.draft_json ?? null,
        customDomain: site.custom_domain_status === 'active' && site.custom_domain ? String(site.custom_domain) : null,
        brandingRemoved: Boolean(site.branding_removed),
        brandingCompany: { name: 'ELTNOY Technology', email: process.env.RESEND_FROM_EMAIL?.trim() || 'support@eltnoy.com' },
        socialLinks: site.social_links ?? {}, importantLinks: site.important_links ?? [], showSections: Object.fromEntries(SECTION_KEYS.map((k) => [k, show[k] !== false])),
        updatedAt: iso(site.updated_at),
      },
      paymentGateway: {
        upiId: String(upiRow?.upi_id || '8816876007@jio'),
        upiPayeeName: String(upiRow?.upi_payee_name || 'ELTNOY'),
      },
      institute: profile.rows[0] ? publicFacts(profile.rows[0]) : null,
      media: {
        logo: media.rows.find((m) => m.kind === 'logo')?.id ?? null, banner: media.rows.find((m) => m.kind === 'banner')?.id ?? null,
        gallery: media.rows.filter((m) => m.kind === 'gallery').map((m) => String(m.id)),
        videos: media.rows.filter((m) => m.kind === 'video').map((m) => String(m.id)),
      },
      notices: notices.rows.map((row) => ({ id: String(row.id), title: String(row.title), body: String(row.body ?? ''), linkUrl: String(row.link_url ?? ''), publishedAt: iso(row.published_at) })),
      examinations: examRows,
      listings: listings.rows.map(publicListing),
      programApplicationCounts,
    });
  }));

  router.get('/public/sites/:username/media/:mediaId', publicLimiter, route(async (request, response) => {
    const check = checkUsername(String(request.params.username ?? ''));
    const mediaId = String(request.params.mediaId ?? '');
    if (!check.ok || !UUID.test(mediaId)) throw new HttpError(404, 'Not found.', 'NOT_FOUND');
    const { rows } = await database.query(WEBSITE_SQL.publicMedia, [check.username, mediaId]);
    if (!rows[0]) throw new HttpError(404, 'Not found.', 'NOT_FOUND');
    await streamSiteMedia(request, response, rows[0], streamObject);
  }));

  // ----- Multi-Organization Website Builder (Institute + Super Admin) -----
  const publishRequestBodySchema = z.object({ note: z.string().trim().max(500).optional() }).strict();

  const mapOrgCodeToSiteTemplate = (code: OrgTypeCode): SiteTemplate => {
    if (code === 'ET-001') return 'school';
    if (code === 'ET-002') return 'ngo';
    if (code === 'ET-003') return 'hospital';
    if (code === 'ET-005') return 'academy';
    return 'institute';
  };

  async function loadBuilderSnapshot(client: QueryClient, instituteId: string) {
    await client.query(WEBSITE_SQL.ensure, [instituteId]);
    const [siteRes, idnRes, contentRes, domainRes, reqRes, verRes, mediaRes, profileRes, programApplicationCounts] = await Promise.all([
      client.query(
        `SELECT ${WEBSITE_COLUMNS}, organization_type_code, template_family, publish_status, completion_percent, live_version
           FROM institute_websites WHERE institute_id = $1`,
        [instituteId],
      ),
      client.query(`SELECT institute_code, organization_type_code, created_at FROM institute_identifiers WHERE institute_id = $1`, [instituteId]),
      client.query(`SELECT draft_json, published_json, updated_at FROM website_content WHERE institute_id = $1`, [instituteId]),
      client.query(`SELECT username, primary_domain, custom_domain, domain_status, created_at, valid_until, annual_renewal_fee_paise FROM website_domains WHERE institute_id = $1`, [instituteId]),
      client.query(`SELECT id, status, completion_percent, review_note, requested_at, reviewed_at FROM website_publish_requests WHERE institute_id = $1 ORDER BY requested_at DESC LIMIT 10`, [instituteId]),
      client.query(`SELECT version_number, template_family, created_at FROM website_versions WHERE institute_id = $1 ORDER BY version_number DESC LIMIT 15`, [instituteId]),
      client.query(WEBSITE_SQL.media, [instituteId]),
      client.query(PROFILE_SQL.profile, [instituteId]),
      loadProgramApplicationCounts(client, instituteId),
    ]);
    const site = siteRes.rows[0];
    const orgCode = (String(idnRes.rows[0]?.organization_type_code || site?.organization_type_code || 'ET-001')) as OrgTypeCode;
    const templateFamily = (String(site?.template_family || 'premium_modern')) as TemplateFamily;
    const facts = profileRes.rows[0] ? publicFacts(profileRes.rows[0]) : null;
    const fallbackDraft = defaultBuilderContent(orgCode, String(site?.title || facts?.name || ''));
    const rawDraft = (contentRes.rows[0]?.draft_json as Record<string, unknown> | undefined) ?? {};
    const draft = {
      ...fallbackDraft,
      ...rawDraft,
      instituteName: String(rawDraft.instituteName || site?.title || facts?.name || ''),
      tagline: String(rawDraft.tagline ?? site?.tagline ?? ''),
      about: String(rawDraft.about ?? site?.about ?? ''),
      contactEmail: String(rawDraft.contactEmail || facts?.email || ''),
      contactPhone: String(rawDraft.contactPhone || facts?.phone || ''),
      address: String(rawDraft.address || facts?.address || ''),
    };
    const mediaRows = mediaRes.rows.map(mediaView);
    const hasLogo = mediaRows.some((m) => m.kind === 'logo');
    const hasBanner = mediaRows.some((m) => m.kind === 'banner');
    const photoCount = mediaRows.filter((m) => m.kind === 'gallery').length;
    const username = site?.slug ? String(site.slug) : site?.requested_slug ? String(site.requested_slug) : (domainRes.rows[0]?.username ? String(domainRes.rows[0].username) : null);
    const completion = evaluateWebsiteCompletion({
      username,
      instituteName: draft.instituteName,
      about: draft.about,
      mission: String(draft.mission ?? ''),
      contactEmail: draft.contactEmail,
      address: draft.address,
      hasLogo,
      hasBanner,
      photoCount,
    });
    return {
      instituteCode: idnRes.rows[0]?.institute_code ? String(idnRes.rows[0].institute_code) : null,
      organizationTypeCode: orgCode,
      templateFamily,
      publishStatus: String(site?.publish_status || (site?.status === 'active' ? 'published' : site?.status || 'draft')) as PublishStatus,
      liveVersion: Number(site?.live_version ?? 0),
      website: websiteView(site),
      domain: domainRes.rows[0]
        ? {
            username: String(domainRes.rows[0].username),
            primaryDomain: String(domainRes.rows[0].primary_domain),
            customDomain: domainRes.rows[0].custom_domain ? String(domainRes.rows[0].custom_domain) : null,
            domainStatus: String(domainRes.rows[0].domain_status),
            validFrom: iso(domainRes.rows[0].created_at),
            validUntil: iso(domainRes.rows[0].valid_until),
            renewalFeePaise: Number(domainRes.rows[0].annual_renewal_fee_paise ?? 90000),
          }
        : username
          ? { username, primaryDomain: `${username}.eltnoy.com`, customDomain: site?.custom_domain ? String(site.custom_domain) : null, domainStatus: site?.status === 'active' ? 'active' : 'reserved', validFrom: iso(site?.activated_at), validUntil: null, renewalFeePaise: 90000 }
          : null,
      draft,
      published: contentRes.rows[0]?.published_json ?? null,
      draftUpdatedAt: iso(contentRes.rows[0]?.updated_at),
      publishedAt: iso(site?.activated_at),
      completion,
      media: mediaRows,
      publishRequests: reqRes.rows.map((r) => ({
        id: String(r.id),
        status: String(r.status),
        completionPercent: Number(r.completion_percent ?? 0),
        note: '',
        reviewNote: String(r.review_note ?? ''),
        requestedAt: iso(r.requested_at),
        reviewedAt: iso(r.reviewed_at),
      })),
      versions: verRes.rows.map((v) => ({
        versionNumber: Number(v.version_number),
        templateFamily: String(v.template_family),
        summary: `Published snapshot v${Number(v.version_number)}`,
        publishedAt: iso(v.created_at),
      })),
      facts,
      programApplicationCounts,
    };
  }

  router.get('/center/website-builder', ...CENTER, requireCenterPermission('website:read'), route(async (request, response) => {
    const id = userOf(request).id;
    const snapshot = await inTransaction(database, (client) => loadBuilderSnapshot(client, id));
    response.set('Cache-Control', 'no-store').json(snapshot);
  }));

  router.put('/center/website-builder/draft', ...CENTER, requireCenterPermission('website:write'), route(async (request, response) => {
    const data = body(builderDraftSchema, request);
    const user = userOf(request);
    const snapshot = await inTransaction(database, async (client) => {
      const current = await own(client, user.id, true);
      const [{ rows: metaRows }, idnRes, profileRes, mediaRes] = await Promise.all([
        client.query(`SELECT organization_type_code, publish_status FROM institute_websites WHERE institute_id = $1`, [user.id]),
        client.query(`SELECT organization_type_code FROM institute_identifiers WHERE institute_id = $1 LIMIT 1`, [user.id]).catch(() => ({ rows: [] as Row[] })),
        client.query(PROFILE_SQL.profile, [user.id]),
        client.query(WEBSITE_SQL.media, [user.id]),
      ]);
      // Category lock: client self-service cannot switch registered organization category.
      const orgCode = String(idnRes.rows[0]?.organization_type_code || metaRows[0]?.organization_type_code || 'ET-001') as OrgTypeCode;
      const currentPublishStatus = String(metaRows[0]?.publish_status || 'draft');
      const factsName = profileRes.rows[0] ? publicFacts(profileRes.rows[0]).name : '';
      // Identity lock: Institute Name cannot be altered by client self-service edits.
      const lockedInstituteName = String(current.title || factsName || '').trim();
      const sanitizedData = { ...data, organizationTypeCode: orgCode, instituteName: lockedInstituteName };
      const hasLogo = mediaRes.rows.some((m) => m.kind === 'logo');
      const hasBanner = mediaRes.rows.some((m) => m.kind === 'banner');
      const photoCount = mediaRes.rows.filter((m) => m.kind === 'gallery').length;
      const username = current.slug ? String(current.slug) : current.requested_slug ? String(current.requested_slug) : null;
      const completion = evaluateWebsiteCompletion({
        username,
        instituteName: sanitizedData.instituteName,
        about: sanitizedData.about,
        mission: sanitizedData.mission,
        contactEmail: sanitizedData.contactEmail,
        address: sanitizedData.address,
        hasLogo,
        hasBanner,
        photoCount,
      });
      const isAlreadyLive = current.status === 'active' || currentPublishStatus === 'published';
      const nextPublishStatus = ['draft', 'incomplete', 'ready_for_submission', 'changes_requested'].includes(currentPublishStatus)
        ? (completion.readyForSubmission ? 'ready_for_submission' : 'incomplete')
        : currentPublishStatus;
      const mappedTemplate = mapOrgCodeToSiteTemplate(orgCode);
      if (isAlreadyLive) {
        // Self-service live update: non-identity content, fees, and form toggles go live immediately.
        await client.query(
          `UPDATE institute_websites
              SET tagline = $2,
                  about = $3,
                  completion_percent = $4,
                  version = version + 1,
                  updated_at = now()
            WHERE institute_id = $1`,
          [user.id, sanitizedData.tagline, sanitizedData.about, completion.percent],
        );
        await client.query(
          `INSERT INTO website_content (institute_id, draft_json, published_json, updated_at)
           VALUES ($1, $2::jsonb, $2::jsonb, now())
           ON CONFLICT (institute_id) DO UPDATE
             SET draft_json = EXCLUDED.draft_json,
                 published_json = EXCLUDED.published_json,
                 updated_at = now()`,
          [user.id, JSON.stringify(sanitizedData)],
        );
      } else {
        await client.query(
          `UPDATE institute_websites
              SET organization_type_code = $2,
                  template_family = $3,
                  site_template = $4,
                  title = COALESCE(NULLIF($5, ''), title),
                  tagline = $6,
                  about = $7,
                  completion_percent = $8,
                  publish_status = $9,
                  version = version + 1,
                  updated_at = now()
            WHERE institute_id = $1`,
          [user.id, orgCode, sanitizedData.templateFamily, mappedTemplate, lockedInstituteName, sanitizedData.tagline, sanitizedData.about, completion.percent, nextPublishStatus],
        );
        await client.query(
          `INSERT INTO website_content (institute_id, draft_json, updated_at)
           VALUES ($1, $2::jsonb, now())
           ON CONFLICT (institute_id) DO UPDATE
             SET draft_json = EXCLUDED.draft_json,
                 updated_at = now()`,
          [user.id, JSON.stringify(sanitizedData)],
        );
      }
      await audit(client, { action: 'institute_website.updated', actor: auditActor(request), organizationId: user.id, resourceId: user.id, metadata: { changed_fields: [isAlreadyLive ? 'builder_live_self_service' : 'builder_draft', sanitizedData.templateFamily] } });
      return loadBuilderSnapshot(client, user.id);
    });
    response.json(snapshot);
  }));

  router.post('/center/website-builder/publish-request', ...CENTER, requireCenterPermission('website:write'), route(async (request, response) => {
    const data = body(publishRequestBodySchema, request);
    const user = userOf(request);
    const snapshot = await inTransaction(database, async (client) => {
      const current = await own(client, user.id, true);
      if (String(current.status) === 'suspended') {
        throw new HttpError(409, 'Your website is suspended by ELTNOY. Contact support.', 'SUSPENDED');
      }
      const snap = await loadBuilderSnapshot(client, user.id);
      const username = snap.website?.requestedUsername ?? snap.website?.username ?? snap.domain?.username;
      if (!username) throw new HttpError(409, 'Reserve a website username before submitting a publish request.', 'USERNAME_REQUIRED');
      if (!snap.completion.readyForSubmission) {
        throw new HttpError(400, `Complete required website content before requesting publication: ${snap.completion.missingItems.slice(0, 3).join(', ')}.`, 'INCOMPLETE_WEBSITE');
      }
      const { rows: openReqs } = await client.query(
        `SELECT id FROM website_publish_requests WHERE institute_id = $1 AND status IN ('pending_approval', 'under_review') LIMIT 1`,
        [user.id],
      );
      if (openReqs[0]) throw new HttpError(409, 'A website publish request is already pending Super Admin review.', 'DUPLICATE_REQUEST');
      await client.query(
        `INSERT INTO website_publish_requests (id, institute_id, status, completion_percent, missing_items, review_note)
         VALUES ($1, $2, 'pending_approval', $3, $4::jsonb, $5)`,
        [randomUUID(), user.id, snap.completion.percent, JSON.stringify(snap.completion.missingItems), data.note ?? ''],
      );
      await client.query(
        `UPDATE institute_websites
            SET publish_status = 'pending_approval',
                completion_percent = $2,
                status = CASE WHEN status IN ('draft', 'rejected') THEN 'pending_approval' ELSE status END,
                updated_at = now()
          WHERE institute_id = $1`,
        [user.id, snap.completion.percent],
      );
      await event(client, user.id, 'activation_requested', 'institute', user.id, username, data.note ?? 'Website publish request submitted');
      await audit(client, { action: 'institute_website.status_changed', actor: auditActor(request), organizationId: user.id, resourceId: user.id, metadata: { slug: username, new_status: 'pending_approval' } });
      await notify.superAdmins(client, 'website.publish_requested', `Website Publish Request: ${username}`, `${snap.draft.instituteName || username} submitted its website (${snap.completion.percent}% complete) for Super Admin approval.`, user.id, 'websites');
      return loadBuilderSnapshot(client, user.id);
    });
    response.status(201).json(snapshot);
  }));

  router.post('/center/website-builder/rollback/:versionNumber', ...CENTER, requireCenterPermission('website:write'), route(async (request, response) => {
    const versionNumber = Number(request.params.versionNumber);
    if (!Number.isInteger(versionNumber) || versionNumber < 1) throw new HttpError(400, 'Invalid version number.', 'INVALID_REQUEST');
    const user = userOf(request);
    const snapshot = await inTransaction(database, async (client) => {
      const current = await own(client, user.id, true);
      if (String(current.status) === 'suspended') {
        throw new HttpError(409, 'Your website is suspended by ELTNOY. Contact support.', 'SUSPENDED');
      }
      const [{ rows }, profileRes] = await Promise.all([
        client.query(
          `SELECT template_family, snapshot_json FROM website_versions WHERE institute_id = $1 AND version_number = $2`,
          [user.id, versionNumber],
        ),
        client.query(PROFILE_SQL.profile, [user.id]),
      ]);
      if (!rows[0]) throw new HttpError(404, 'Website version not found.', 'NOT_FOUND');
      const factsName = profileRes.rows[0] ? publicFacts(profileRes.rows[0]).name : '';
      const lockedInstituteName = String(current.title || factsName || '').trim();
      const rawSnap = (rows[0].snapshot_json && typeof rows[0].snapshot_json === 'object' ? rows[0].snapshot_json : {}) as Record<string, unknown>;
      const restoredDraft = lockedInstituteName ? { ...rawSnap, instituteName: lockedInstituteName } : rawSnap;
      await client.query(
        `INSERT INTO website_content (institute_id, draft_json, updated_at)
         VALUES ($1, $2::jsonb, now())
         ON CONFLICT (institute_id) DO UPDATE SET draft_json = EXCLUDED.draft_json, updated_at = now()`,
        [user.id, JSON.stringify(restoredDraft)],
      );
      await client.query(
        `UPDATE institute_websites SET template_family = $2, updated_at = now() WHERE institute_id = $1`,
        [user.id, String(rows[0].template_family)],
      );
      await event(client, user.id, 'version_rolled_back', 'institute', user.id, null, `Restored draft to version v${versionNumber}`);
      await audit(client, { action: 'institute_website.updated', actor: auditActor(request), organizationId: user.id, resourceId: user.id, metadata: { changed_fields: ['version_rollback'], version_number: versionNumber } });
      return loadBuilderSnapshot(client, user.id);
    });
    response.json(snapshot);
  }));

  router.get('/admin/website-builder/queue', ...SUPER_ADMIN, route(async (request, response) => {
    const statusFilter = typeof request.query.status === 'string' && request.query.status.trim() ? request.query.status.trim() : null;
    const orgTypeFilter = typeof request.query.orgType === 'string' && request.query.orgType.trim() ? request.query.orgType.trim() : null;
    const search = typeof request.query.search === 'string' && request.query.search.trim() ? like(request.query.search.trim()) : null;
    const { rows } = await database.query(
      `SELECT w.institute_id, w.slug, w.requested_slug, w.status, w.publish_status, w.organization_type_code,
              w.template_family, w.completion_percent, w.live_version, w.title, w.site_template,
              w.custom_domain, w.custom_domain_status, w.custom_domain_utr,
              w.branding_removed, w.branding_removal_status, w.branding_removal_utr,
              w.updated_at, w.activated_at,
              u.display_name AS institute_name, u.login_id,
              idn.institute_code,
              d.primary_domain, d.domain_status, d.valid_until,
              (SELECT count(*)::int FROM institute_website_media m WHERE m.institute_id = w.institute_id AND m.removed_at IS NULL) AS photo_count,
              lr.requested_at AS latest_request_date, lr.review_note AS latest_review_note
         FROM institute_websites w
         JOIN users u ON u.id = w.institute_id
         LEFT JOIN institute_identifiers idn ON idn.institute_id = w.institute_id
         LEFT JOIN website_domains d ON d.institute_id = w.institute_id
         LEFT JOIN LATERAL (
           SELECT requested_at, review_note FROM website_publish_requests r
            WHERE r.institute_id = w.institute_id ORDER BY r.requested_at DESC LIMIT 1
         ) lr ON true
        WHERE ($1::text IS NULL OR w.publish_status = $1 OR w.status = $1)
          AND ($2::text IS NULL OR w.organization_type_code = $2)
          AND ($3::text IS NULL OR u.display_name ILIKE $3 OR u.login_id ILIKE $3 OR COALESCE(idn.institute_code, '') ILIKE $3 OR COALESCE(w.slug, '') ILIKE $3 OR COALESCE(w.requested_slug, '') ILIKE $3 OR COALESCE(d.primary_domain, '') ILIKE $3)
        ORDER BY CASE WHEN w.publish_status IN ('pending_approval', 'under_review') OR w.status = 'pending_approval' THEN 0 ELSE 1 END, w.updated_at DESC
        LIMIT 300`,
      [statusFilter, orgTypeFilter, search],
    );
    const statsRes = await database.query(
      `SELECT
         count(*)::int AS total_websites,
         count(*) FILTER (WHERE w.publish_status IN ('draft', 'incomplete', 'ready_for_submission') AND w.status <> 'active')::int AS draft_websites,
         count(*) FILTER (WHERE w.publish_status = 'pending_approval' OR w.status = 'pending_approval')::int AS pending_approval,
         count(*) FILTER (WHERE w.publish_status = 'under_review')::int AS under_review,
         count(*) FILTER (WHERE w.publish_status = 'changes_requested' OR w.status = 'rejected')::int AS changes_requested,
         count(*) FILTER (WHERE w.publish_status = 'published' OR w.status = 'active')::int AS published_websites,
         count(*) FILTER (WHERE w.publish_status = 'suspended' OR w.status = 'suspended')::int AS suspended_websites,
         count(*) FILTER (WHERE d.valid_until IS NOT NULL AND d.valid_until <= now() + interval '30 days')::int AS expiring_soon
       FROM institute_websites w
       LEFT JOIN website_domains d ON d.institute_id = w.institute_id`,
    );
    const s = statsRes.rows[0] ?? {};
    response.set('Cache-Control', 'no-store').json({
      stats: {
        totalWebsites: Number(s.total_websites ?? 0),
        draftWebsites: Number(s.draft_websites ?? 0),
        pendingApproval: Number(s.pending_approval ?? 0),
        underReview: Number(s.under_review ?? 0),
        changesRequested: Number(s.changes_requested ?? 0),
        publishedWebsites: Number(s.published_websites ?? 0),
        suspendedWebsites: Number(s.suspended_websites ?? 0),
        expiringSoon: Number(s.expiring_soon ?? 0),
      },
      websites: rows.map((row) => {
        const username = row.slug ? String(row.slug) : row.requested_slug ? String(row.requested_slug) : null;
        return {
          instituteId: String(row.institute_id),
          instituteCode: row.institute_code ? String(row.institute_code) : null,
          instituteName: String(row.institute_name),
          instituteLoginId: String(row.login_id),
          organizationTypeCode: String(row.organization_type_code || 'ET-001'),
          username: row.slug ? String(row.slug) : null,
          requestedUsername: row.requested_slug ? String(row.requested_slug) : null,
          primaryDomain: row.primary_domain ? String(row.primary_domain) : (username ? `${username}.eltnoy.com` : null),
          customDomain: row.custom_domain ? String(row.custom_domain) : null,
          customDomainStatus: String(row.custom_domain_status ?? 'none'),
          customDomainUtr: row.custom_domain_utr ? String(row.custom_domain_utr) : null,
          brandingRemoved: Boolean(row.branding_removed),
          brandingRemovalStatus: String(row.branding_removal_status ?? 'none'),
          brandingRemovalUtr: row.branding_removal_utr ? String(row.branding_removal_utr) : null,
          templateFamily: String(row.template_family || 'premium_modern'),
          siteTemplate: String(row.site_template || 'institute'),
          status: String(row.status),
          publishStatus: String(row.publish_status || (row.status === 'active' ? 'published' : row.status)),
          completionPercent: Number(row.completion_percent ?? 0),
          liveVersion: Number(row.live_version ?? 0),
          photoCount: Number(row.photo_count ?? 0),
          domainValidUntil: iso(row.valid_until),
          latestRequestDate: iso(row.latest_request_date),
          latestRequestNote: String(row.latest_review_note ?? ''),
          latestReviewNote: String(row.latest_review_note ?? ''),
          updatedAt: iso(row.updated_at),
          activatedAt: iso(row.activated_at),
        };
      }),
    });
  }));

  router.get('/admin/website-builder/:instituteId', ...SUPER_ADMIN, route(async (request, response) => {
    const id = INSTITUTE_ID.safeParse(request.params.instituteId);
    if (!id.success) throw new HttpError(404, 'Website not found.', 'NOT_FOUND');
    const instCheck = await database.query(`SELECT 1 FROM users WHERE id = $1 AND role = 'center' LIMIT 1`, [id.data]);
    if (!instCheck.rows[0]) throw new HttpError(404, 'Website not found.', 'NOT_FOUND');
    const snapshot = await inTransaction(database, (client) => loadBuilderSnapshot(client, id.data));
    const policy = getInstitutionDocumentPolicy();
    response.set('Cache-Control', 'no-store').json({
      ...snapshot,
      uploads: { enabled: policy.uploadEnabled, maxBytes: IMAGE_MAX_BYTES },
    });
  }));

  router.put('/admin/website-builder/:instituteId/content', ...SUPER_ADMIN, route(async (request, response) => {
    const id = INSTITUTE_ID.safeParse(request.params.instituteId);
    if (!id.success) throw new HttpError(404, 'Website not found.', 'NOT_FOUND');
    const parsed = body(adminBuilderContentSchema, request);
    const { publishNow, ...draftPayload } = parsed;
    const user = userOf(request);
    const snapshot = await inTransaction(database, async (client) => {
      const instCheck = await client.query(`SELECT 1 FROM users WHERE id = $1 AND role = 'center' LIMIT 1`, [id.data]);
      if (!instCheck.rows[0]) throw new HttpError(404, 'Website not found.', 'NOT_FOUND');
      const current = await own(client, id.data, true);
      const { rows: metaRows } = await client.query(
        `SELECT organization_type_code, live_version FROM institute_websites WHERE institute_id = $1`,
        [id.data],
      );
      const orgCode = (draftPayload.organizationTypeCode || String(metaRows[0]?.organization_type_code || 'ET-001')) as OrgTypeCode;
      const liveVersion = Number(metaRows[0]?.live_version ?? 0);
      const mediaRes = await client.query(WEBSITE_SQL.media, [id.data]);
      const hasLogo = mediaRes.rows.some((m) => m.kind === 'logo');
      const hasBanner = mediaRes.rows.some((m) => m.kind === 'banner');
      const photoCount = mediaRes.rows.filter((m) => m.kind === 'gallery').length;
      const username = current.slug ? String(current.slug) : current.requested_slug ? String(current.requested_slug) : null;
      const completion = evaluateWebsiteCompletion({
        username,
        instituteName: draftPayload.instituteName,
        about: draftPayload.about,
        mission: draftPayload.mission,
        contactEmail: draftPayload.contactEmail,
        address: draftPayload.address,
        hasLogo,
        hasBanner,
        photoCount,
      });
      const isActive = current.status === 'active';
      const nextVersion = publishNow && isActive ? liveVersion + 1 : liveVersion;

      if (publishNow) {
        await client.query(
          `UPDATE institute_websites
              SET organization_type_code = $2,
                  template_family = $3,
                  site_template = $4,
                  title = COALESCE(NULLIF($5, ''), title),
                  tagline = $6,
                  about = $7,
                  completion_percent = $8,
                  live_version = $9,
                  publish_status = CASE WHEN status = 'active' THEN 'published' ELSE publish_status END,
                  version = version + 1,
                  updated_at = now()
            WHERE institute_id = $1`,
          [id.data, orgCode, draftPayload.templateFamily, mapOrgCodeToSiteTemplate(orgCode), draftPayload.instituteName, draftPayload.tagline, draftPayload.about, completion.percent, nextVersion],
        );
        await client.query(
          `INSERT INTO website_content (institute_id, draft_json, published_json, updated_at)
           VALUES ($1, $2::jsonb, $2::jsonb, now())
           ON CONFLICT (institute_id) DO UPDATE
             SET draft_json = EXCLUDED.draft_json,
                 published_json = EXCLUDED.published_json,
                 updated_at = now()`,
          [id.data, JSON.stringify(draftPayload)],
        );
        if (isActive) {
          await client.query(
            `INSERT INTO website_versions (id, institute_id, version_number, template_family, organization_type_code, snapshot_json, published_by)
             VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
             ON CONFLICT (institute_id, version_number) DO NOTHING`,
            [randomUUID(), id.data, nextVersion, draftPayload.templateFamily, orgCode, JSON.stringify(draftPayload), user.id],
          );
        }
        await event(client, id.data, 'published', 'eltnoy', user.id, username, isActive ? `Super Admin updated live website (v${nextVersion})` : 'Super Admin updated website content');
        await audit(client, { action: 'institute_website.updated', actor: auditActor(request), organizationId: id.data, resourceId: id.data, metadata: { changed_fields: ['super_admin_edit_live'] } });
      } else {
        await client.query(
          `UPDATE institute_websites SET completion_percent = $2, updated_at = now() WHERE institute_id = $1`,
          [id.data, completion.percent],
        );
        await client.query(
          `INSERT INTO website_content (institute_id, draft_json, updated_at)
           VALUES ($1, $2::jsonb, now())
           ON CONFLICT (institute_id) DO UPDATE SET draft_json = EXCLUDED.draft_json, updated_at = now()`,
          [id.data, JSON.stringify(draftPayload)],
        );
        await audit(client, { action: 'institute_website.updated', actor: auditActor(request), organizationId: id.data, resourceId: id.data, metadata: { changed_fields: ['super_admin_edit_draft'] } });
      }
      return loadBuilderSnapshot(client, id.data);
    });
    response.json(snapshot);
  }));

  router.post('/admin/website-builder/:instituteId/decision', ...SUPER_ADMIN, route(async (request, response) => {
    const id = INSTITUTE_ID.safeParse(request.params.instituteId);
    if (!id.success) throw new HttpError(404, 'Website not found.', 'NOT_FOUND');
    const data = body(adminBuilderDecisionSchema, request);
    const reason = (data.reason ?? '').trim();
    if (['changes_requested', 'suspended'].includes(data.action) && reason.length < 5) {
      throw new HttpError(400, 'Please provide a clear reason (at least 5 characters).', 'REASON_REQUIRED');
    }
    const user = userOf(request);
    const result = await inTransaction(database, async (client) => {
      const instCheck = await client.query(`SELECT 1 FROM users WHERE id = $1 AND role = 'center' LIMIT 1`, [id.data]);
      if (!instCheck.rows[0]) throw new HttpError(404, 'Website not found.', 'NOT_FOUND');
      const current = await own(client, id.data, true);
      const slug = String(current.requested_slug ?? current.slug ?? '').trim();
      const { rows: metaRows } = await client.query(
        `SELECT organization_type_code, template_family, live_version, publish_status FROM institute_websites WHERE institute_id = $1`,
        [id.data],
      );
      const orgTypeCode = metaRows[0]?.organization_type_code ? String(metaRows[0].organization_type_code) : 'ET-001';
      const templateFamily = String(metaRows[0]?.template_family || 'premium_modern');
      const liveVersion = Number(metaRows[0]?.live_version ?? 0);

      if (data.action === 'under_review') {
        await client.query(`UPDATE institute_websites SET publish_status = 'under_review', updated_at = now() WHERE institute_id = $1`, [id.data]);
        await client.query(`UPDATE website_publish_requests SET status = 'under_review', reviewer_id = $2, reviewed_at = now(), updated_at = now() WHERE institute_id = $1 AND status = 'pending_approval'`, [id.data, user.id]);
      } else if (data.action === 'changes_requested') {
        await client.query(
          `UPDATE institute_websites SET publish_status = 'changes_requested', status = CASE WHEN status = 'pending_approval' THEN 'rejected' ELSE status END, status_reason = $2, reviewed_by = $3, reviewed_at = now(), updated_at = now() WHERE institute_id = $1`,
          [id.data, reason, user.id],
        );
        await client.query(
          `UPDATE website_publish_requests SET status = 'changes_requested', review_note = $2, reviewer_id = $3, reviewed_at = now(), updated_at = now() WHERE institute_id = $1 AND status IN ('pending_approval', 'under_review')`,
          [id.data, reason, user.id],
        );
        await notify.user(client, id.data, 'website.changes_requested', 'Website changes requested', `Super Admin requested updates before publishing: ${reason}`.slice(0, 500), id.data, 'institute-website-publish');
      } else if (data.action === 'approved' || data.action === 'published') {
        if (!slug) throw new HttpError(409, 'Institute must reserve a website username before publishing.', 'USERNAME_REQUIRED');
        const { rows: taken } = await client.query(WEBSITE_SQL.usernameTaken, [id.data, slug]);
        if (taken[0]) throw new HttpError(409, 'Another institute already owns this username.', 'USERNAME_TAKEN');
        const nextVersion = liveVersion + 1;
        const { rows: contentRows } = await client.query(`SELECT draft_json FROM website_content WHERE institute_id = $1`, [id.data]);
        const snapshotJson = (contentRows[0]?.draft_json as Record<string, unknown> | undefined) ?? {};
        const draftOrgCode = (typeof snapshotJson.organizationTypeCode === 'string' && snapshotJson.organizationTypeCode ? snapshotJson.organizationTypeCode : orgTypeCode) as OrgTypeCode;
        const draftTplFamily = typeof snapshotJson.templateFamily === 'string' && snapshotJson.templateFamily ? snapshotJson.templateFamily : templateFamily;
        const draftTitle = typeof snapshotJson.instituteName === 'string' ? snapshotJson.instituteName.trim() : '';
        const draftTagline = typeof snapshotJson.tagline === 'string' ? snapshotJson.tagline : null;
        const draftAbout = typeof snapshotJson.about === 'string' ? snapshotJson.about : null;
        await client.query(
          `INSERT INTO website_content (institute_id, draft_json, published_json, updated_at)
           VALUES ($1, $2::jsonb, $2::jsonb, now())
           ON CONFLICT (institute_id) DO UPDATE
             SET published_json = EXCLUDED.published_json, updated_at = now()`,
          [id.data, JSON.stringify(snapshotJson)],
        );
        await client.query(
          `INSERT INTO website_versions (id, institute_id, version_number, template_family, organization_type_code, snapshot_json, published_by)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
           ON CONFLICT (institute_id, version_number) DO NOTHING`,
          [randomUUID(), id.data, nextVersion, draftTplFamily, draftOrgCode, JSON.stringify(snapshotJson), user.id],
        );
        await client.query(
          `INSERT INTO website_domains (id, institute_id, username, primary_domain, domain_status, valid_until, annual_renewal_fee_paise)
           VALUES ($1, $2, $3, $4, 'active', now() + interval '1 year', 90000)
           ON CONFLICT (institute_id) DO UPDATE
             SET username = EXCLUDED.username,
                 primary_domain = EXCLUDED.primary_domain,
                 domain_status = 'active',
                 valid_until = COALESCE(website_domains.valid_until, now() + interval '1 year'),
                 updated_at = now()`,
          [randomUUID(), id.data, slug, `${slug}.eltnoy.com`],
        );
        await client.query(
          `UPDATE institute_websites
              SET slug = $2, requested_slug = NULL, status = 'active', publish_status = 'published',
                  status_reason = '', live_version = $3, reviewed_by = $4, reviewed_at = now(),
                  activated_at = COALESCE(activated_at, now()),
                  organization_type_code = $5, template_family = $6, site_template = $7,
                  title = COALESCE(NULLIF($8, ''), title),
                  tagline = COALESCE($9, tagline),
                  about = COALESCE($10, about),
                  version = version + 1, updated_at = now()
            WHERE institute_id = $1`,
          [id.data, slug, nextVersion, user.id, draftOrgCode, draftTplFamily, mapOrgCodeToSiteTemplate(draftOrgCode), draftTitle, draftTagline, draftAbout],
        );
        await client.query(
          `UPDATE website_publish_requests SET status = 'published', review_note = $2, reviewer_id = $3, reviewed_at = now(), published_at = now(), updated_at = now() WHERE institute_id = $1 AND status IN ('pending_approval', 'under_review')`,
          [id.data, reason || 'Approved & published', user.id],
        );
        await notify.user(client, id.data, 'website.published', 'Your website is now live!', `ELTNOY published your website (v${nextVersion}) at ${slug}.eltnoy.com and /i/${slug}.`, id.data, 'institute-website-publish');
      } else if (data.action === 'suspended') {
        if (String(current.status) !== 'active') {
          throw new HttpError(409, 'Only a live website can be suspended.', 'INVALID_TRANSITION');
        }
        await client.query(
          `UPDATE institute_websites SET status = 'suspended', publish_status = 'suspended', status_reason = $2, reviewed_by = $3, reviewed_at = now(), updated_at = now() WHERE institute_id = $1`,
          [id.data, reason, user.id],
        );
        await client.query(`UPDATE website_domains SET domain_status = 'suspended', updated_at = now() WHERE institute_id = $1`, [id.data]);
        await notify.user(client, id.data, 'website.suspended', 'Your website has been suspended', `Reason: ${reason}`.slice(0, 500), id.data, 'institute-website-publish');
      } else if (data.action === 'reactivated') {
        if (String(current.status) !== 'suspended' || !current.slug) {
          throw new HttpError(409, 'Only a suspended website with an approved username can be reactivated.', 'INVALID_TRANSITION');
        }
        await client.query(
          `UPDATE institute_websites SET status = 'active', publish_status = 'published', status_reason = '', reviewed_by = $2, reviewed_at = now(), updated_at = now() WHERE institute_id = $1`,
          [id.data, user.id],
        );
        await client.query(`UPDATE website_domains SET domain_status = 'active', updated_at = now() WHERE institute_id = $1`, [id.data]);
        await notify.user(client, id.data, 'website.restored', 'Your website is live again', 'Super Admin reactivated your public website.', id.data, 'institute-website-publish');
      }
      await event(client, id.data, data.action, 'eltnoy', user.id, slug || null, reason);
      await audit(client, { action: 'institute_website.status_changed', actor: auditActor(request), organizationId: id.data, resourceId: id.data, metadata: { slug, new_status: data.action } });
      return loadBuilderSnapshot(client, id.data);
    });
    response.json(result);
  }));

  const demoBlueprintSchema = z.object({
    templateFamily: z.enum(['premium_modern', 'corporate_professional', 'education_hub', 'creative_visual', 'minimal_premium']).optional(),
    primaryColor: z.string().trim().max(32).optional(),
    secondaryColor: z.string().trim().max(32).optional(),
    accentColor: z.string().trim().max(32).optional(),
    heroEyebrow: z.string().trim().max(120).optional(),
    heroHeading: z.string().trim().max(180).optional(),
    tagline: z.string().trim().max(220).optional(),
    primaryCtaLabel: z.string().trim().max(60).optional(),
    secondaryCtaLabel: z.string().trim().max(60).optional(),
    sections: z.array(z.object({ name: z.string().trim().min(1).max(80), enabled: z.boolean() })).max(30).optional(),
    overwriteContent: z.boolean().optional(),
  }).strict();

  router.post('/admin/website-builder/demo/:orgTypeCode', ...SUPER_ADMIN, route(async (request, response) => {
    const rawCode = String(request.params.orgTypeCode ?? '').trim().toUpperCase();
    const org = ORG_TYPE_BY_CODE[rawCode as OrgTypeCode];
    if (!org) throw new HttpError(400, 'Invalid organization category code.', 'INVALID_ORG_TYPE');
    const bp = body(demoBlueprintSchema, request);
    const user = userOf(request);

    const demoUsername = `demo-${org.slug}`;
    const demoInstituteId = `demo-inst-${org.slug}`;
    const demoLoginId = `DEMO-${org.slug.toUpperCase()}`;
    const isAcademyDemo = org.code === 'ET-005';
    const demoDisplayName = isAcademyDemo ? 'The Cadet Campus' : `ELTNOY Demo ${org.name}`;
    const demoEmail = isAcademyDemo ? 'support@cadetcampus.com' : 'eltnoyofficial@gmail.com';
    const demoAddress = isAcademyDemo ? 'Morar Cantt, Gwalior (M.P.), India' : 'Indore, Madhya Pradesh, India';
    const demoCode = `DEMO-${org.idPrefix}`;
    const primaryDomain = `${demoUsername}.eltnoy.com`;
    const templateFamily: TemplateFamily = bp.templateFamily ?? 'premium_modern';
    const siteTemplate = mapOrgCodeToSiteTemplate(org.code);

    const result = await inTransaction(database, async (client) => {
      const existingUserRes = await client.query(
        `SELECT id, display_name FROM users WHERE id = $1 OR login_id = $2 LIMIT 1`,
        [demoInstituteId, demoLoginId],
      );
      let instituteId = demoInstituteId;
      let displayName = demoDisplayName;
      if (existingUserRes.rows[0]) {
        instituteId = String(existingUserRes.rows[0].id);
        const existingName = String(existingUserRes.rows[0].display_name || '');
        displayName = isAcademyDemo && (!existingName || existingName === 'ELTNOY Demo Academy') ? demoDisplayName : (existingName || demoDisplayName);
        await client.query(
          `UPDATE users SET account_status = 'approved', display_name = $2, contact_email = COALESCE(NULLIF(contact_email, ''), $3), registered_address = COALESCE(NULLIF(registered_address, ''), $4) WHERE id = $1`,
          [instituteId, displayName, demoEmail, demoAddress],
        );
      } else {
        await client.query(
          `INSERT INTO users (id, login_id, display_name, role, password_hash, contact_email, registration_number, registered_address, website, is_super_admin, account_status)
           VALUES ($1, $2, $3, 'center', '!demo-account-disabled', $4, $5, $6, $7, false, 'approved')`,
          [instituteId, demoLoginId, demoDisplayName, demoEmail, demoCode, demoAddress, `https://${primaryDomain}`],
        );
      }

      await client.query(
        `INSERT INTO institute_identifiers (institute_id, institute_code, organization_type_code, sequence_number)
         VALUES ($1, $2, $3, 0)
         ON CONFLICT (institute_id) DO NOTHING`,
        [instituteId, demoCode, org.code],
      );

      await client.query(WEBSITE_SQL.ensure, [instituteId]);
      const currentSiteRes = await client.query(
        `SELECT slug, status, live_version FROM institute_websites WHERE institute_id = $1 FOR UPDATE`,
        [instituteId],
      );
      const currentSite = currentSiteRes.rows[0];
      const existingContentRes = await client.query(
        `SELECT draft_json, published_json FROM website_content WHERE institute_id = $1`,
        [instituteId],
      );
      const alreadyExisted = Boolean(currentSite?.slug === demoUsername && existingContentRes.rows[0]?.published_json);
      const shouldWriteContent = !alreadyExisted || Boolean(bp.overwriteContent);

      if (shouldWriteContent) {
        const baseDraft = defaultBuilderContent(org.code, displayName);
        const mergedDraft = {
          ...baseDraft,
          organizationTypeCode: org.code,
          templateFamily,
          instituteName: displayName,
          tagline: bp.tagline || baseDraft.tagline,
          theme: {
            primaryColor: bp.primaryColor || baseDraft.theme?.primaryColor || '#351078',
            secondaryColor: bp.secondaryColor || baseDraft.theme?.secondaryColor || '#5126A5',
            accentColor: bp.accentColor || baseDraft.theme?.accentColor || '#15945B',
          },
          hero: {
            ...(baseDraft.hero ?? {}),
            eyebrow: bp.heroEyebrow || baseDraft.hero?.eyebrow || org.name.toUpperCase(),
            heading: bp.heroHeading || baseDraft.hero?.heading || displayName,
            highlightWord: baseDraft.hero?.highlightWord || org.name,
            description: bp.tagline || baseDraft.hero?.description || baseDraft.tagline,
            primaryCtaLabel: bp.primaryCtaLabel || baseDraft.hero?.primaryCtaLabel || 'Explore Now',
            primaryCtaHref: baseDraft.hero?.primaryCtaHref || '#contact',
            secondaryCtaLabel: bp.secondaryCtaLabel || baseDraft.hero?.secondaryCtaLabel || 'Learn More',
            secondaryCtaHref: baseDraft.hero?.secondaryCtaHref || '#about',
            imageId: baseDraft.hero?.imageId || '',
          },
          contactEmail: demoEmail,
          contactPhone: '08062180615',
          address: demoAddress,
          footerText: `Official ${org.name} Demo Portal · Powered by ELTNOY Technology`,
          sectionOrder: bp.sections ? bp.sections.filter((s) => s.enabled).map((s) => s.name) : baseDraft.sectionOrder,
          enabledSections: bp.sections
            ? Object.fromEntries(bp.sections.map((s) => [s.name, s.enabled]))
            : baseDraft.enabledSections,
        };

        const nextVersion = Math.max(1, Number(currentSite?.live_version ?? 0) + (alreadyExisted ? 1 : 0));
        await client.query(
          `INSERT INTO website_content (institute_id, draft_json, published_json, updated_at)
           VALUES ($1, $2::jsonb, $2::jsonb, now())
           ON CONFLICT (institute_id) DO UPDATE
             SET draft_json = EXCLUDED.draft_json,
                 published_json = EXCLUDED.published_json,
                 updated_at = now()`,
          [instituteId, JSON.stringify(mergedDraft)],
        );
        await client.query(
          `UPDATE institute_websites
              SET slug = $2,
                  requested_slug = NULL,
                  status = 'active',
                  publish_status = 'published',
                  status_reason = '',
                  organization_type_code = $3,
                  template_family = $4,
                  site_template = $5,
                  title = $6,
                  tagline = $7,
                  about = $8,
                  completion_percent = 100,
                  live_version = $9,
                  reviewed_by = $10,
                  reviewed_at = now(),
                  activated_at = COALESCE(activated_at, now()),
                  version = version + 1,
                  updated_at = now()
            WHERE institute_id = $1`,
          [instituteId, demoUsername, org.code, templateFamily, siteTemplate, displayName, mergedDraft.tagline, mergedDraft.about, nextVersion, user.id],
        );
        await client.query(
          `INSERT INTO website_versions (id, institute_id, version_number, template_family, organization_type_code, snapshot_json, published_by)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
           ON CONFLICT (institute_id, version_number) DO NOTHING`,
          [randomUUID(), instituteId, nextVersion, templateFamily, org.code, JSON.stringify(mergedDraft), user.id],
        );
        await event(client, instituteId, 'published', 'eltnoy', user.id, demoUsername, alreadyExisted ? `Synced ${org.name} blueprint to live demo site (v${nextVersion})` : `Provisioned live ${org.name} demo website at /i/${demoUsername}`);
      } else if (currentSite?.status !== 'active') {
        await client.query(
          `UPDATE institute_websites
              SET slug = $2, status = 'active', publish_status = 'published', activated_at = COALESCE(activated_at, now()), updated_at = now()
            WHERE institute_id = $1`,
          [instituteId, demoUsername],
        );
      }

      await client.query(
        `INSERT INTO website_domains (id, institute_id, username, primary_domain, domain_status, valid_until, annual_renewal_fee_paise)
         VALUES ($1, $2, $3, $4, 'active', now() + interval '5 years', 90000)
         ON CONFLICT (institute_id) DO UPDATE
           SET username = EXCLUDED.username,
               primary_domain = EXCLUDED.primary_domain,
               domain_status = 'active',
               valid_until = COALESCE(website_domains.valid_until, now() + interval '5 years'),
               updated_at = now()`,
        [randomUUID(), instituteId, demoUsername, primaryDomain],
      );

      await audit(client, {
        action: 'institute_website.status_changed',
        actor: auditActor(request),
        organizationId: instituteId,
        resourceId: instituteId,
        metadata: { slug: demoUsername, previous_status: String(currentSite?.status ?? 'draft'), new_status: 'active' },
      });

      const snapshot = await loadBuilderSnapshot(client, instituteId);
      return {
        instituteId,
        instituteCode: snapshot.instituteCode ?? demoCode,
        instituteName: displayName,
        organizationTypeCode: org.code,
        username: demoUsername,
        primaryDomain,
        livePath: `/i/${demoUsername}`,
        alreadyExisted,
        snapshot,
      };
    });

    response.status(result.alreadyExisted ? 200 : 201).json(result);
  }));

  return router;
}
