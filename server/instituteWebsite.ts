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
  brandingRemovalRequestSchema, checkUsername, customDomainRequestSchema, noticeSchema, websiteContentSchema,
  type SiteTemplate, type WebsiteStatus,
} from '../src/utils/instituteWebsite.js';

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
  setStatus: `UPDATE institute_websites SET status = $3, status_reason = $4, reviewed_by = COALESCE($5, reviewed_by),
         reviewed_at = CASE WHEN $5::text IS NULL THEN reviewed_at ELSE now() END, version = version + 1, updated_at = now()
       WHERE institute_id = $1 AND status = $2 RETURNING ${WEBSITE_COLUMNS}`,
  approve: `UPDATE institute_websites SET slug = COALESCE(requested_slug, slug), requested_slug = NULL, status = 'active', status_reason = '',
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
       FROM institute_exams WHERE institute_id = $1 AND lifecycle_status IN ('published', 'registration_open', 'closed')
      ORDER BY exam_date DESC LIMIT 50`,
  // institute_forms has no contact column; listings without an apply link point to the institute's approved e-mail.
  publicListings: `SELECT id, form_type, title, description, eligibility, application_deadline, external_url
       FROM institute_forms WHERE institute_id = $1 AND status = 'approved'
         AND (application_deadline IS NULL OR application_deadline >= (now() AT TIME ZONE 'Asia/Kolkata')::date)
      ORDER BY created_at DESC LIMIT 50`,
  publicMediaList: `SELECT id, kind FROM institute_website_media WHERE institute_id = $1 AND removed_at IS NULL ORDER BY kind, created_at DESC`,
  publicMedia: `SELECT m.storage_key, m.detected_media_type FROM institute_website_media m
       JOIN institute_websites w ON w.institute_id = m.institute_id AND w.slug = $1 AND w.status = 'active'
      WHERE m.id = $2 AND m.removed_at IS NULL`,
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

  // ----- Institute -----
  router.get('/center/website', ...CENTER, route(async (request, response) => {
    const id = userOf(request).id;
    const site = await inTransaction(database, (client) => own(client, id));
    const [media, notices, events, profile, exams, listings] = await Promise.all([
      database.query(WEBSITE_SQL.media, [id]), database.query(WEBSITE_SQL.notices, [id]), database.query(WEBSITE_SQL.events, [id]),
      database.query(PROFILE_SQL.profile, [id]), database.query(WEBSITE_SQL.publicExams, [id]), database.query(WEBSITE_SQL.publicListings, [id]),
    ]);
    const policy = getInstitutionDocumentPolicy();
    response.set('Cache-Control', 'no-store').json({
      website: websiteView(site), media: media.rows.map(mediaView), notices: notices.rows.map(noticeView), events: events.rows.map(eventView),
      facts: profile.rows[0] ? publicFacts(profile.rows[0]) : null,
      uploads: { enabled: policy.uploadEnabled, maxBytes: IMAGE_MAX_BYTES, maxVideoBytes: VIDEO_MAX_BYTES, maxVideos: MAX_VIDEOS },
      examinations: exams.rows.map(publicExam), listings: listings.rows.map(publicListing),
    });
  }));

  router.get('/center/website/username-check', ...CENTER, checkLimiter, route(async (request, response) => {
    const raw = typeof request.query.username === 'string' ? request.query.username : '';
    const check = checkUsername(raw);
    if (!check.ok) { response.json({ available: false, reason: check.reason }); return; }
    const { rows } = await database.query(WEBSITE_SQL.usernameTaken, [userOf(request).id, check.username]);
    response.json(rows[0] ? { available: false, username: check.username, reason: 'This username is already taken.' } : { available: true, username: check.username });
  }));

  router.post('/center/website/username', ...CENTER, route(async (request, response) => {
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

  router.post('/center/website/activate', ...CENTER, route(async (request, response) => {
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

  router.post('/center/website/unpublish', ...CENTER, route(async (request, response) => {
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

  router.put('/center/website/content', ...CENTER, route(async (request, response) => {
    const data = body(websiteContentSchema, request);
    const user = userOf(request);
    const site = await inTransaction(database, async (client) => {
      const current = await own(client, user.id, true);
      const social = Object.fromEntries(Object.entries(data.socialLinks).filter(([, v]) => v));
      const { rows } = await client.query(WEBSITE_SQL.updateContent, [
        user.id, data.version, data.title, data.tagline, data.about, JSON.stringify(social),
        JSON.stringify(data.importantLinks), JSON.stringify(data.showSections), data.siteTemplate ?? null,
      ]);
      if (!rows[0]) throw new HttpError(409, 'The website was changed in another window. Reload and try again.', 'VERSION_CONFLICT');
      const changed: string[] = (['title', 'tagline', 'about'] as const).filter((k) => String(current[k] ?? '') !== data[k]);
      if (data.siteTemplate && String(current.site_template ?? 'institute') !== data.siteTemplate) changed.push('site_template');
      if (JSON.stringify(current.social_links ?? {}) !== JSON.stringify(social)) changed.push('social_links');
      if (JSON.stringify(current.important_links ?? []) !== JSON.stringify(data.importantLinks)) changed.push('important_links');
      if (JSON.stringify(current.show_sections ?? {}) !== JSON.stringify(data.showSections)) changed.push('show_sections');
      await audit(client, { action: 'institute_website.updated', actor: auditActor(request), organizationId: user.id, resourceId: user.id, metadata: { changed_fields: changed.length ? changed : ['none'] } });
      return rows[0];
    });
    response.json({ website: websiteView(site) });
  }));

  router.post('/center/website/custom-domain', ...CENTER, route(async (request, response) => {
    const data = body(customDomainRequestSchema, request);
    const user = userOf(request);
    const site = await inTransaction(database, async (client) => {
      await own(client, user.id, true);
      const { rows } = await client.query(WEBSITE_SQL.requestCustomDomain, [user.id, data.customDomain, data.utrNumber]);
      await event(client, user.id, 'custom_domain_requested', 'institute', user.id, data.customDomain, `UTR: ${data.utrNumber}`);
      await audit(client, { action: 'institute_website.domain_changed', actor: auditActor(request), organizationId: user.id, resourceId: user.id, metadata: { custom_domain: data.customDomain, new_status: 'requested' } });
      await notify.superAdmins(client, 'website.custom_domain_requested', `Custom domain request: ${data.customDomain}`, `An institute requested custom domain mapping (${data.customDomain}) with UTR ${data.utrNumber}.`, user.id, 'websites');
      return rows[0];
    });
    response.json({ website: websiteView(site) });
  }));

  router.post('/center/website/branding-removal', ...CENTER, route(async (request, response) => {
    const data = body(brandingRemovalRequestSchema, request);
    const user = userOf(request);
    const site = await inTransaction(database, async (client) => {
      const current = await own(client, user.id, true);
      if (current.branding_removed) throw new HttpError(409, 'ELTNOY Pvt Ltd branding is already removed on your website.', 'ALREADY_WHITE_LABEL');
      const { rows } = await client.query(WEBSITE_SQL.requestBrandingRemoval, [user.id, data.utrNumber, data.payerName, data.paymentDate]);
      await event(client, user.id, 'branding_removal_requested', 'institute', user.id, current.slug ? String(current.slug) : null, `Rs. 20,000 White-Label UTR: ${data.utrNumber}`);
      await audit(client, { action: 'institute_website.branding_changed', actor: auditActor(request), organizationId: user.id, resourceId: user.id, metadata: { branding_removed: false, new_status: 'pending_verification', fee_paise: BRANDING_REMOVAL_FEE_PAISE } });
      await notify.superAdmins(client, 'website.branding_removal_requested', 'White-Label Branding Removal Request (Rs. 20,000)', `UTR ${data.utrNumber} submitted by ${data.payerName} to remove ELTNOY Pvt Ltd header & footer branding.`, user.id, 'websites');
      return rows[0];
    });
    response.json({ website: websiteView(site) });
  }));

  const imageLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many uploads. Try again later.' } });
  router.post('/center/website/media', ...CENTER, imageLimiter, route(async (request, response) => {
    const kind = String(request.query.kind ?? '');
    if (!['logo', 'banner', 'gallery', 'video'].includes(kind)) throw new HttpError(400, 'Choose logo, banner, gallery or video.', 'INVALID_REQUEST');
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

  router.post('/center/website/media/:mediaId/remove', ...CENTER, route(async (request, response) => {
    const id = uuidParam(request, 'mediaId');
    body(empty, request);
    const user = userOf(request);
    await inTransaction(database, async (client) => {
      const { rows } = await client.query(WEBSITE_SQL.removeMedia, [id, user.id]);
      if (!rows[0]) throw new HttpError(404, 'Media not found.', 'NOT_FOUND');
      await audit(client, { action: 'institute_website.media_changed', actor: auditActor(request), organizationId: user.id, resourceId: id, metadata: { kind: String(rows[0].kind), change: 'removed' } });
    });
    response.json({ ok: true });
  }));

  router.get('/center/website/media/:mediaId/content', ...CENTER, route(async (request, response) => {
    const id = uuidParam(request, 'mediaId');
    const { rows } = await database.query(WEBSITE_SQL.ownMedia, [id, userOf(request).id]);
    if (!rows[0]) throw new HttpError(404, 'Media not found.', 'NOT_FOUND');
    await streamSiteMedia(request, response, rows[0], streamObject);
  }));

  router.post('/center/website/notices', ...CENTER, route(async (request, response) => {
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

  router.put('/center/website/notices/:noticeId', ...CENTER, route(async (request, response) => {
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

  router.post('/center/website/notices/:noticeId/remove', ...CENTER, route(async (request, response) => {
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
    const [events, media, notices, profile, exams, listings] = await Promise.all([
      database.query(WEBSITE_SQL.events, [id.data]), database.query(WEBSITE_SQL.media, [id.data]), database.query(WEBSITE_SQL.notices, [id.data]), database.query(PROFILE_SQL.profile, [id.data]),
      database.query(WEBSITE_SQL.publicExams, [id.data]), database.query(WEBSITE_SQL.publicListings, [id.data]),
    ]);
    response.set('Cache-Control', 'no-store').json({
      website: websiteView(rows[0]), events: events.rows.map(eventView), media: media.rows.map(mediaView), notices: notices.rows.map(noticeView),
      facts: profile.rows[0] ? publicFacts(profile.rows[0]) : null,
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
      const updated = (await client.query(WEBSITE_SQL.decideCustomDomain, [id.data, data.decision])).rows[0];
      await event(client, id.data, data.decision === 'active' ? 'custom_domain_approved' : 'custom_domain_rejected', 'eltnoy', user.id, String(rows[0].custom_domain), data.note ?? '');
      await audit(client, { action: 'institute_website.domain_changed', actor: auditActor(request), organizationId: id.data, resourceId: id.data, metadata: { custom_domain: String(rows[0].custom_domain), new_status: data.decision } });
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
      const removed = data.decision === 'approved';
      const updated = (await client.query(WEBSITE_SQL.decideBrandingRemoval, [id.data, removed, data.decision, data.note ?? ''])).rows[0];
      await event(client, id.data, removed ? 'branding_removed' : 'branding_removal_rejected', 'eltnoy', user.id, rows[0].slug ? String(rows[0].slug) : null, data.note ?? '');
      await audit(client, { action: 'institute_website.branding_changed', actor: auditActor(request), organizationId: id.data, resourceId: id.data, metadata: { branding_removed: removed, new_status: data.decision, fee_paise: BRANDING_REMOVAL_FEE_PAISE } });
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
    await streamStoredObject(response, String(rows[0].storage_key), String(rows[0].detected_media_type));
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
    const [profile, notices, exams, listings, media] = await Promise.all([
      database.query(PROFILE_SQL.profile, [instituteId]), database.query(WEBSITE_SQL.publicNotices, [instituteId]),
      database.query(WEBSITE_SQL.publicExams, [instituteId]), database.query(WEBSITE_SQL.publicListings, [instituteId]),
      database.query(WEBSITE_SQL.publicMediaList, [instituteId]),
    ]);
    const show = (site.show_sections ?? {}) as Record<string, boolean>;
    const examRows = exams.rows.map(publicExam);
    response.json({
      site: {
        username: check.username, title: String(site.title || ''), tagline: String(site.tagline ?? ''), about: String(site.about ?? ''),
        siteTemplate: String(site.site_template ?? 'institute') as SiteTemplate,
        customDomain: site.custom_domain_status === 'active' && site.custom_domain ? String(site.custom_domain) : null,
        brandingRemoved: Boolean(site.branding_removed),
        brandingCompany: { name: 'ELTNOY Pvt Ltd', email: process.env.RESEND_FROM_EMAIL?.trim() || 'support@eltnoy.com' },
        socialLinks: site.social_links ?? {}, importantLinks: site.important_links ?? [], showSections: Object.fromEntries(SECTION_KEYS.map((k) => [k, show[k] !== false])),
        updatedAt: iso(site.updated_at),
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

  return router;
}
