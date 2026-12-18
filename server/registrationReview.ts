import { randomUUID } from 'node:crypto';
import express, { type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import { z } from 'zod';
import { requireAuth, requireRoles, requireSuperAdmin, type AuthenticatedRequest } from './auth.js';
import { auditActor, recordAuditEvent } from './audit.js';
import { pool } from './db.js';
import { notify } from './instituteProfile.js';
import { INSTITUTION_DOCUMENT_CATEGORIES } from '../src/utils/institutionDocuments.js';
import { createSubmissionCycle } from './institutionSubmission.js';
import { requireCenterPermission } from './centerRbac.js';

type Row = Record<string, unknown>;

const SUPER_ADMIN = [requireAuth, requireRoles('official'), requireSuperAdmin] as const;
const CENTER = [requireAuth, requireRoles('center')] as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INSTITUTE_ID_RE = /^[A-Za-z0-9_.:-]{1,64}$/;

function asyncRoute(handler: (request: Request, response: Response) => Promise<void>): RequestHandler {
  return (request, response, next: NextFunction) => {
    handler(request, response).catch((error: unknown) => {
      const code = typeof error === 'object' && error !== null ? String((error as { code?: string }).code ?? '') : '';
      if (code === '42P01' || code === '42703') {
        console.error('Registration review missing table/column:', (error as { message?: string }).message);
        response.status(503).json({
          error: 'Registration review database update has not been applied yet. Run the migration container first.',
          code: 'SCHEMA_NOT_INSTALLED',
        });
        return;
      }
      next(error);
    });
  };
}

const userOf = (request: Request) => (request as AuthenticatedRequest).user!;
const iso = (v: unknown): string | null =>
  v instanceof Date ? v.toISOString() : v === null || v === undefined ? null : String(v);

function mapDocStatus(decision: unknown, decisionCode: unknown): 'pending' | 'under_review' | 'verified' | 'rejected' | 'reupload_requested' {
  if (decisionCode === 'reupload_requested') return 'reupload_requested';
  if (decision === 'verified') return 'verified';
  if (decision === 'rejected') return 'rejected';
  if (decision === 'under_review') return 'under_review';
  return 'pending';
}

export function createRegistrationReviewRouter(): express.Router {
  const router = express.Router();

  // -------------------------------------------------------------------------
  // SUPER ADMIN: LIST ALL INSTITUTE REGISTRATIONS WITH DOC & PAYMENT SUMMARY
  // -------------------------------------------------------------------------
  router.get('/admin/registrations', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const allowedStatuses = new Set(['all', 'pending', 'changes_requested', 'approved', 'rejected']);
    const rawStatus = typeof request.query.status === 'string' ? request.query.status.trim() : 'all';
    const statusFilter = allowedStatuses.has(rawStatus) ? rawStatus : 'all';
    const search = typeof request.query.search === 'string' && request.query.search.trim()
      ? `%${request.query.search.trim().replace(/[\\%_]/g, (m) => `\\${m}`)}%`
      : null;

    const { rows } = await pool.query(
      `SELECT
         u.id AS institute_id,
         u.login_id,
         u.display_name,
         u.contact_email,
         u.registration_number,
         u.registered_address,
         u.website,
         u.account_status,
         u.created_at,
         ii.institute_code,
         ii.organization_type_code,
         ot.name AS organization_type_name,
         ip.authorized_person_name,
         ip.authorized_person_designation,
         COALESCE(ip.official_phone, iv.mobile_destination) AS contact_mobile,
         iv.mobile_verified_at,
         iv.email_verified_at,
         iv.institutional_status,
         rr.review_status,
         rr.admin_remarks,
         rr.updated_at AS review_updated_at,
         wd.username AS website_username,
         wd.primary_domain,
         w.status AS website_status,
         w.completion_percent AS website_completion_percent,
         pay.id AS payment_id,
         pay.status AS payment_status,
         pay.package_name AS payment_package_name,
         pay.submitted_amount_paise,
         pay.expected_total_paise,
         pay.utr_number,
         pay.has_receipt,
         COALESCE(docs.total_docs, 0)::int AS total_docs,
         COALESCE(docs.verified_docs, 0)::int AS verified_docs,
         COALESCE(docs.rejected_docs, 0)::int AS rejected_docs
       FROM users u
       LEFT JOIN institute_identifiers ii ON ii.institute_id = u.id
       LEFT JOIN organization_types ot ON ot.code = ii.organization_type_code
       LEFT JOIN institute_identity_profiles ip ON ip.institute_id = u.id
       LEFT JOIN institute_verifications iv ON iv.institution_id = u.id
       LEFT JOIN institute_registration_reviews rr ON rr.institution_id = u.id
       LEFT JOIN institute_websites w ON w.institute_id = u.id
       LEFT JOIN website_domains wd ON wd.institute_id = u.id
       LEFT JOIN LATERAL (
         SELECT p.id, p.status, p.package_name, p.submitted_amount_paise, p.expected_total_paise, p.utr_number,
                EXISTS (SELECT 1 FROM payment_receipts pr WHERE pr.payment_id = p.id) AS has_receipt
           FROM subscription_payments p
          WHERE p.institute_id = u.id
          ORDER BY p.created_at DESC
          LIMIT 1
       ) pay ON TRUE
       LEFT JOIN LATERAL (
         SELECT
           COUNT(*)::int AS total_docs,
           COUNT(*) FILTER (WHERE latest_rev.decision = 'verified')::int AS verified_docs,
           COUNT(*) FILTER (WHERE latest_rev.decision = 'rejected')::int AS rejected_docs
         FROM institution_documents d
         JOIN LATERAL (
           SELECT v.id
             FROM institution_document_versions v
            WHERE v.document_id = d.id
            ORDER BY v.version_number DESC
            LIMIT 1
         ) lv ON TRUE
         LEFT JOIN LATERAL (
           SELECT h.decision, h.decision_code
             FROM institution_document_review_history h
            WHERE h.version_id = lv.id
            ORDER BY h.reviewed_at DESC, h.id DESC
            LIMIT 1
         ) latest_rev ON TRUE
         WHERE d.institution_id = u.id
       ) docs ON TRUE
       WHERE u.role = 'center'
         AND (
           $2::text = 'all'
           OR ($2::text = 'pending' AND u.account_status = 'pending' AND COALESCE(rr.review_status, '') <> 'changes_requested')
           OR ($2::text = 'changes_requested' AND COALESCE(rr.review_status, '') = 'changes_requested')
           OR ($2::text = 'approved' AND u.account_status = 'approved')
           OR ($2::text = 'rejected' AND u.account_status = 'rejected')
         )
         AND (
           $1::text IS NULL
           OR u.display_name ILIKE $1
           OR u.login_id ILIKE $1
           OR u.contact_email ILIKE $1
           OR COALESCE(ii.institute_code, '') ILIKE $1
           OR COALESCE(pay.utr_number, '') ILIKE $1
         )
       ORDER BY
         CASE
           WHEN u.account_status = 'pending' THEN 0
           WHEN COALESCE(rr.review_status, '') = 'changes_requested' THEN 1
           WHEN u.account_status = 'rejected' THEN 2
           ELSE 3
         END,
         u.created_at DESC
       LIMIT 300`,
      [search, statusFilter],
    );

    const items = rows
      .map((row) => {
        const accountStatus = String(row.account_status);
        const derivedReviewStatus = row.review_status
          ? String(row.review_status)
          : accountStatus === 'approved'
            ? 'approved'
            : accountStatus === 'rejected'
              ? 'rejected'
              : 'pending_verification';
        const totalDocs = Number(row.total_docs ?? 0);
        const verifiedDocs = Number(row.verified_docs ?? 0);
        const rejectedDocs = Number(row.rejected_docs ?? 0);
        return {
          instituteId: String(row.institute_id),
          loginId: String(row.login_id),
          displayName: String(row.display_name),
          instituteCode: row.institute_code ? String(row.institute_code) : null,
          organizationTypeCode: row.organization_type_code ? String(row.organization_type_code) : 'ET-001',
          organizationTypeName: row.organization_type_name ? String(row.organization_type_name) : 'School',
          contactEmail: row.contact_email ? String(row.contact_email) : null,
          contactMobile: row.contact_mobile ? String(row.contact_mobile) : null,
          ownerName: row.authorized_person_name ? String(row.authorized_person_name) : null,
          designation: row.authorized_person_designation ? String(row.authorized_person_designation) : null,
          registrationNumber: row.registration_number ? String(row.registration_number) : null,
          websiteUsername: row.website_username ? String(row.website_username) : null,
          primaryDomain: row.primary_domain ? String(row.primary_domain) : null,
          accountStatus,
          reviewStatus: derivedReviewStatus,
          institutionalStatus: row.institutional_status ? String(row.institutional_status) : 'pending',
          createdAt: iso(row.created_at),
          documents: {
            total: totalDocs,
            verified: verifiedDocs,
            rejected: rejectedDocs,
            pending: Math.max(0, totalDocs - verifiedDocs - rejectedDocs),
          },
          payment: row.payment_id
            ? {
                id: String(row.payment_id),
                status: String(row.payment_status),
                packageName: String(row.payment_package_name ?? ''),
                submittedAmountPaise: Number(row.submitted_amount_paise ?? 0),
                expectedTotalPaise: Number(row.expected_total_paise ?? 0),
                utrNumber: String(row.utr_number ?? ''),
                hasReceipt: Boolean(row.has_receipt),
              }
            : null,
          website: {
            status: row.website_status ? String(row.website_status) : 'not_configured',
            completionPercent: Number(row.website_completion_percent ?? 0),
          },
        };
      })
      ;

    response.set('Cache-Control', 'no-store').json({ registrations: items });
  }));

  // -------------------------------------------------------------------------
  // SUPER ADMIN: FULL 5-TAB REVIEW DETAIL FOR ONE INSTITUTE
  // -------------------------------------------------------------------------
  router.get('/admin/registrations/:instituteId', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const instituteId = String(request.params.instituteId ?? '').trim();
    if (!INSTITUTE_ID_RE.test(instituteId)) {
      response.status(404).json({ error: 'Institute not found.' });
      return;
    }

    const [
      baseRes,
      docsRes,
      paymentsRes,
      websiteRes,
      mediaRes,
      publishReqRes,
      activityRes,
      statusHistRes,
      docRevRes,
      payAuditRes,
      examsRes,
      listingsRes,
      websiteEventsRes,
      auditEventsRes,
    ] = await Promise.all([
      pool.query(
        `SELECT
           u.id AS institute_id,
           u.login_id,
           u.display_name,
           u.contact_email,
           u.registration_number,
           u.registered_address,
           u.website,
           u.account_status,
           u.created_at,
           ii.institute_code,
           ii.organization_type_code,
           ot.name AS organization_type_name,
           ip.institute_type,
           ip.recognition_authority,
           ip.registration_date,
           ip.authorized_person_name,
           ip.authorized_person_designation,
           ip.authorized_person_email,
           ip.authorized_person_phone,
           ip.official_phone,
           ip.state,
           ip.district,
           ip.pin_code,
           iv.mobile_destination,
           iv.mobile_verified_at,
           iv.email_destination,
           iv.email_verified_at,
           iv.institutional_status,
           iv.suspended_at,
           rr.pan_number,
           rr.gst_number,
           rr.establishment_year,
           rr.city,
           rr.alternate_mobile,
           rr.alternate_email,
           rr.review_status,
           rr.admin_remarks,
           rr.requested_changes,
           rr.reviewed_at,
           rev_u.display_name AS reviewed_by_name,
           wd.username AS website_username,
           wd.primary_domain,
           wd.custom_domain,
           wd.domain_status
         FROM users u
         LEFT JOIN institute_identifiers ii ON ii.institute_id = u.id
         LEFT JOIN organization_types ot ON ot.code = ii.organization_type_code
         LEFT JOIN institute_identity_profiles ip ON ip.institute_id = u.id
         LEFT JOIN institute_verifications iv ON iv.institution_id = u.id
         LEFT JOIN institute_registration_reviews rr ON rr.institution_id = u.id
         LEFT JOIN users rev_u ON rev_u.id = rr.reviewed_by
         LEFT JOIN website_domains wd ON wd.institute_id = u.id
         WHERE u.id = $1 AND u.role = 'center'
         LIMIT 1`,
        [instituteId],
      ),
      pool.query(
        `SELECT
           d.id AS document_id,
           d.category,
           v.id AS version_id,
           v.version_number,
           v.original_filename,
           v.detected_media_type,
           v.file_size_bytes,
           v.uploaded_at
         FROM institution_documents d
         JOIN LATERAL (
           SELECT *
             FROM institution_document_versions v2
            WHERE v2.document_id = d.id
            ORDER BY v2.version_number DESC
            LIMIT 1
         ) v ON TRUE
         WHERE d.institution_id = $1
         ORDER BY v.uploaded_at DESC`,
        [instituteId],
      ),
      pool.query(
        `SELECT
           p.*,
           v.display_name AS verified_by_name,
           r.id AS receipt_id,
           r.original_filename AS receipt_filename,
           r.media_type AS receipt_media_type,
           r.size_bytes AS receipt_size_bytes,
           r.created_at AS receipt_created_at
         FROM subscription_payments p
         LEFT JOIN users v ON v.id = p.verified_by
         LEFT JOIN LATERAL (
           SELECT id, original_filename, media_type, size_bytes, created_at
             FROM payment_receipts
            WHERE payment_id = p.id
            ORDER BY created_at DESC
            LIMIT 1
         ) r ON TRUE
         WHERE p.institute_id = $1
         ORDER BY p.created_at DESC
         LIMIT 20`,
        [instituteId],
      ),
      pool.query(
        `SELECT w.*, wc.draft_json, wc.published_json
           FROM institute_websites w
           LEFT JOIN website_content wc ON wc.institute_id = w.institute_id
          WHERE w.institute_id = $1
          LIMIT 1`,
        [instituteId],
      ),
      pool.query(
        `SELECT id, kind, detected_media_type, file_size_bytes, created_at
           FROM institute_website_media
          WHERE institute_id = $1 AND removed_at IS NULL
          ORDER BY created_at DESC
          LIMIT 30`,
        [instituteId],
      ),
      pool.query(
        `SELECT status, completion_percent, missing_items, review_note, requested_at, reviewed_at, published_at
           FROM website_publish_requests
          WHERE institute_id = $1
          ORDER BY requested_at DESC
          LIMIT 1`,
        [instituteId],
      ),
      pool.query(
        `SELECT id, action, summary, details, actor_role, actor_name, created_at
           FROM institute_registration_activity
          WHERE institution_id = $1
          ORDER BY created_at DESC
          LIMIT 100`,
        [instituteId],
      ),
      pool.query(
        `SELECT h.id, h.previous_status, h.new_status, h.decision_reason, h.decision_at,
                u.display_name AS reviewer_name
           FROM institute_status_history h
           LEFT JOIN users u ON u.id = h.reviewer_user_id
          WHERE h.institution_id = $1
          ORDER BY h.decision_at DESC
          LIMIT 30`,
        [instituteId],
      ),
      pool.query(
        `SELECT h.id, h.version_id, h.decision, h.decision_code, h.reviewer_remarks, h.valid_till, h.reviewed_at,
                u.display_name AS reviewer_name, v.category
           FROM institution_document_review_history h
           JOIN institution_document_versions v ON v.id = h.version_id
           LEFT JOIN users u ON u.id = h.reviewer_user_id
          WHERE h.institution_id = $1
          ORDER BY h.reviewed_at DESC`,
        [instituteId],
      ),
      pool.query(
        `SELECT l.id, l.action, l.actor_role, l.details, l.created_at, u.display_name AS actor_name
           FROM payment_audit_logs l
           LEFT JOIN users u ON u.id = l.actor_id
          WHERE l.institute_id = $1
          ORDER BY l.created_at DESC
          LIMIT 30`,
        [instituteId],
      ),
      pool.query(
        `SELECT e.id, e.exam_code, e.title, e.category, e.mode, e.academic_year,
                to_char(e.app_open_date, 'YYYY-MM-DD') AS app_open_date,
                to_char(e.app_close_date, 'YYYY-MM-DD') AS app_close_date,
                to_char(e.exam_date, 'YYYY-MM-DD') AS exam_date,
                e.fee_paise, e.lifecycle_status, e.status_reason,
                COALESCE((e.exam_config_json ->> 'showOnPersonalWebsite')::boolean, true) AS show_on_personal_website,
                e.created_at, e.updated_at,
                count(a.id)::int AS application_count
           FROM institute_exams e
           LEFT JOIN institute_candidate_applications a ON a.exam_id = e.id AND a.institute_id = e.institute_id
          WHERE e.institute_id = $1
          GROUP BY e.id
          ORDER BY e.created_at DESC
          LIMIT 100`,
        [instituteId],
      ).catch(() => ({ rows: [] as Row[] })),
      pool.query(
        `SELECT id, form_type, title, eligibility,
                to_char(application_deadline, 'YYYY-MM-DD') AS application_deadline,
                external_url, status, created_at, reviewed_at
           FROM institute_forms
          WHERE institute_id = $1
          ORDER BY created_at DESC
          LIMIT 50`,
        [instituteId],
      ).catch(() => ({ rows: [] as Row[] })),
      pool.query(
        `SELECT id, action, actor_side, slug, message, created_at
           FROM institute_website_events
          WHERE institute_id = $1
          ORDER BY created_at DESC
          LIMIT 50`,
        [instituteId],
      ).catch(() => ({ rows: [] as Row[] })),
      pool.query(
        `SELECT ae.id, ae.occurred_at, ae.category, ae.action, ae.outcome, ae.actor_role, ae.resource_type, ae.resource_id, ae.metadata,
                u.display_name AS actor_name
           FROM audit_events ae
           LEFT JOIN users u ON u.id = ae.actor_user_id
          WHERE ae.organization_id = $1
          ORDER BY ae.occurred_at DESC
          LIMIT 150`,
        [instituteId],
      ).catch(() => ({ rows: [] as Row[] })),
    ]);

    const base = baseRes.rows[0];
    if (!base) {
      response.status(404).json({ error: 'Institute registration record not found.' });
      return;
    }

    // Group document reviews by version_id
    const reviewsByVersion = new Map<string, Array<{
      id: string;
      decision: string | null;
      decisionCode: string | null;
      remarks: string;
      validTill: string | null;
      reviewerName: string | null;
      reviewedAt: string | null;
    }>>();
    for (const r of docRevRes.rows) {
      const vid = String(r.version_id);
      const list = reviewsByVersion.get(vid) ?? [];
      list.push({
        id: String(r.id),
        decision: r.decision ? String(r.decision) : null,
        decisionCode: r.decision_code ? String(r.decision_code) : null,
        remarks: String(r.reviewer_remarks ?? ''),
        validTill: r.valid_till ? String(r.valid_till) : null,
        reviewerName: r.reviewer_name ? String(r.reviewer_name) : null,
        reviewedAt: iso(r.reviewed_at),
      });
      reviewsByVersion.set(vid, list);
    }

    const documents = docsRes.rows.map((row) => {
      const versionId = String(row.version_id);
      const history = reviewsByVersion.get(versionId) ?? [];
      const latest = history[0] ?? null;
      return {
        documentId: String(row.document_id),
        versionId,
        category: String(row.category),
        versionNumber: Number(row.version_number ?? 1),
        originalFilename: row.original_filename ? String(row.original_filename) : `${String(row.category).replace(/\s+/g, '_')}.file`,
        mediaType: String(row.detected_media_type),
        fileSizeBytes: Number(row.file_size_bytes ?? 0),
        uploadedAt: iso(row.uploaded_at),
        status: mapDocStatus(latest?.decision, latest?.decisionCode),
        latestReview: latest,
        reviewHistory: history,
      };
    });

    const uploadedCategories = new Set(documents.map((d) => d.category));
    const missingMandatoryCategories = INSTITUTION_DOCUMENT_CATEGORIES.filter((cat) => !uploadedCategories.has(cat));
    const logoDoc = documents.find((d) => d.category === 'Institute Logo') ?? null;

    const mapPaymentRow = (p: Row) => ({
      id: String(p.id),
      paymentReference: String(p.payment_reference),
      invoiceNumber: String(p.invoice_number),
      packageCode: String(p.package_code),
      packageName: String(p.package_name),
      validityYears: Number(p.validity_years),
      baseFeePaise: Number(p.base_fee_paise),
      gstRateBps: Number(p.gst_rate_bps),
      gstAmountPaise: Number(p.gst_amount_paise),
      expectedTotalPaise: Number(p.expected_total_paise),
      submittedAmountPaise: Number(p.submitted_amount_paise),
      utrNumber: String(p.utr_number),
      paymentDate: String(p.payment_date).slice(0, 10),
      payerName: String(p.payer_name),
      upiIdUsed: String(p.upi_id_used),
      paymentType: String(p.payment_type),
      status: String(p.status),
      adminNote: p.admin_note ? String(p.admin_note) : null,
      rejectionReason: p.rejection_reason ? String(p.rejection_reason) : null,
      verifiedByName: p.verified_by_name ? String(p.verified_by_name) : null,
      verifiedAt: iso(p.verified_at),
      createdAt: iso(p.created_at),
      receipt: p.receipt_id
        ? {
            id: String(p.receipt_id),
            originalFilename: String(p.receipt_filename ?? 'receipt'),
            mediaType: String(p.receipt_media_type ?? 'application/octet-stream'),
            sizeBytes: Number(p.receipt_size_bytes ?? 0),
            createdAt: iso(p.receipt_created_at),
          }
        : null,
    });

    const paymentHistory = paymentsRes.rows.map(mapPaymentRow);
    const latestPayment = paymentHistory[0] ?? null;

    const websiteRow = websiteRes.rows[0];
    const pubReq = publishReqRes.rows[0];
    const websiteMedia = mediaRes.rows.map((m) => ({
      id: String(m.id),
      kind: String(m.kind),
      mediaType: String(m.detected_media_type),
      sizeBytes: Number(m.file_size_bytes ?? 0),
      caption: null,
      createdAt: iso(m.created_at),
    }));
    const websiteLogo = websiteMedia.find((m) => m.kind === 'logo') ?? null;

    const exams = examsRes.rows.map((e) => ({
      id: String(e.id),
      examCode: String(e.exam_code),
      title: String(e.title),
      category: String(e.category),
      mode: String(e.mode),
      academicYear: String(e.academic_year ?? ''),
      appOpenDate: e.app_open_date ? String(e.app_open_date) : null,
      appCloseDate: e.app_close_date ? String(e.app_close_date) : null,
      examDate: e.exam_date ? String(e.exam_date) : null,
      feePaise: Number(e.fee_paise ?? 0),
      lifecycleStatus: String(e.lifecycle_status),
      statusReason: e.status_reason ? String(e.status_reason) : null,
      showOnPersonalWebsite: e.show_on_personal_website !== false,
      applicationCount: Number(e.application_count ?? 0),
      createdAt: iso(e.created_at),
      updatedAt: iso(e.updated_at),
    }));

    const publicListings = listingsRes.rows.map((f) => ({
      id: String(f.id),
      formType: String(f.form_type),
      title: String(f.title),
      eligibility: String(f.eligibility ?? ''),
      applicationDeadline: f.application_deadline ? String(f.application_deadline) : null,
      externalUrl: f.external_url ? String(f.external_url) : null,
      status: String(f.status),
      createdAt: iso(f.created_at),
      reviewedAt: iso(f.reviewed_at),
    }));

    const examTitleByCode = new Map(exams.map((e) => [e.examCode, `${e.title} (${e.category})`]));

    // Build unified chronological activity timeline across registration, exams/forms, website, documents, payments & workspace
    type TimelineItem = {
      id: string;
      action: string;
      summary: string;
      actorRole: string;
      actorName: string | null;
      createdAt: string;
      source: 'registration' | 'status' | 'document' | 'payment' | 'exam' | 'website' | 'workspace';
    };
    const timeline: TimelineItem[] = [];
    for (const a of activityRes.rows) {
      timeline.push({
        id: `act-${String(a.id)}`,
        action: String(a.action),
        summary: String(a.summary),
        actorRole: String(a.actor_role),
        actorName: a.actor_name ? String(a.actor_name) : null,
        createdAt: iso(a.created_at) ?? '',
        source: 'registration',
      });
    }
    for (const h of statusHistRes.rows) {
      timeline.push({
        id: `st-${String(h.id)}`,
        action: `account_${String(h.new_status)}`,
        summary: `Account status changed from ${String(h.previous_status)} to ${String(h.new_status)}: ${String(h.decision_reason ?? '')}`,
        actorRole: 'super_admin',
        actorName: h.reviewer_name ? String(h.reviewer_name) : 'Super Admin',
        createdAt: iso(h.decision_at) ?? '',
        source: 'status',
      });
    }
    for (const dr of docRevRes.rows) {
      timeline.push({
        id: `doc-${String(dr.id)}`,
        action: `document_${String(dr.decision_code || dr.decision || 'reviewed')}`,
        summary: `${String(dr.category)} marked ${String(dr.decision_code || dr.decision || 'reviewed')} — ${String(dr.reviewer_remarks ?? '')}`,
        actorRole: 'super_admin',
        actorName: dr.reviewer_name ? String(dr.reviewer_name) : 'Super Admin',
        createdAt: iso(dr.reviewed_at) ?? '',
        source: 'document',
      });
    }
    for (const pa of payAuditRes.rows) {
      timeline.push({
        id: `pay-${String(pa.id)}`,
        action: String(pa.action),
        summary: `Payment event: ${String(pa.action).replace(/_/g, ' ')}`,
        actorRole: String(pa.actor_role),
        actorName: pa.actor_name ? String(pa.actor_name) : null,
        createdAt: iso(pa.created_at) ?? '',
        source: 'payment',
      });
    }
    for (const we of websiteEventsRes.rows) {
      timeline.push({
        id: `web-${String(we.id)}`,
        action: `website_${String(we.action)}`,
        summary: `Website ${String(we.action).replace(/_/g, ' ')}${we.slug ? ` (/i/${String(we.slug)})` : ''}${we.message ? ` — ${String(we.message)}` : ''}`,
        actorRole: String(we.actor_side) === 'eltnoy' ? 'super_admin' : 'center',
        actorName: String(we.actor_side) === 'eltnoy' ? 'Super Admin' : String(base.display_name),
        createdAt: iso(we.created_at) ?? '',
        source: 'website',
      });
    }

    const auditedCreatedExamCodes = new Set<string>();
    const SKIP_AUDIT_ACTIONS = new Set([
      'institution.status_changed',
      'document.decision_recorded',
      'institute_website.status_changed',
    ]);

    for (const ae of auditEventsRes.rows) {
      const action = String(ae.action);
      if (SKIP_AUDIT_ACTIONS.has(action)) continue;
      const meta = (ae.metadata && typeof ae.metadata === 'object' ? ae.metadata : {}) as Record<string, unknown>;
      const examCode = typeof meta.exam_code === 'string' ? meta.exam_code : null;
      if (action === 'workspace_exam.created' && examCode) auditedCreatedExamCodes.add(examCode);

      const examLabel = examCode ? `${examCode}${examTitleByCode.has(examCode) ? ` — ${examTitleByCode.get(examCode)}` : ''}` : '';
      let source: TimelineItem['source'] = 'workspace';
      if (action.startsWith('workspace_exam.') || action.startsWith('institution.form_')) source = 'exam';
      else if (action.startsWith('institute_website.')) source = 'website';
      else if (action.startsWith('document.')) source = 'document';
      else if (action.startsWith('subscription.') || action.startsWith('wallet.') || action.startsWith('withdrawal.')) source = 'payment';

      let summary = action.replace(/[._]/g, ' ');
      if (action === 'workspace_exam.created') {
        summary = `Created exam / form ${examLabel}${meta.new_status ? ` (status: ${String(meta.new_status).replace(/_/g, ' ')})` : ''}`;
      } else if (action === 'workspace_exam.updated') {
        const fields = Array.isArray(meta.changed_fields) ? (meta.changed_fields as string[]).join(', ') : '';
        summary = fields.includes('show_on_personal_website')
          ? `Updated Personal Website visibility permission for ${examLabel}`
          : `Updated exam / form ${examLabel}${fields ? ` (${fields})` : ''}`;
      } else if (action === 'workspace_exam.status_changed') {
        summary = `Exam ${examLabel} moved from ${String(meta.previous_status ?? '').replace(/_/g, ' ')} to ${String(meta.new_status ?? '').replace(/_/g, ' ')}`;
      } else if (action === 'workspace_exam.approved' || action === 'workspace_exam.published' || action === 'workspace_exam.changes_requested') {
        summary = `ELTNOY ${action.replace('workspace_exam.', '').replace(/_/g, ' ')} exam ${examLabel}${meta.reason_text ? ` — ${String(meta.reason_text)}` : ''}`;
      } else if (action === 'institution.form_submitted') {
        summary = `Submitted public listing form (${String(meta.form_type ?? 'listing').replace(/_/g, ' ')})`;
      } else if (action === 'institution.form_decided') {
        summary = `Public listing form ${String(meta.decision ?? 'reviewed')}`;
      } else if (action === 'institute_website.updated') {
        const fields = Array.isArray(meta.changed_fields) ? (meta.changed_fields as string[]).join(', ') : '';
        summary = `Updated personal website settings${fields ? ` (${fields})` : ''}`;
      } else if (action === 'institute_website.media_changed') {
        summary = `Website media ${String(meta.change ?? 'updated')} (${String(meta.kind ?? 'file')})`;
      } else if (action === 'institute_website.notice_changed') {
        summary = `Personal website notice ${String(meta.change ?? 'updated')}`;
      } else if (action === 'document.uploaded') {
        summary = `Uploaded document: ${String(meta.category ?? 'Compliance document')}${meta.version ? ` (v${String(meta.version)})` : ''}`;
      } else if (action === 'institution.profile_change_requested') {
        const fields = Array.isArray(meta.changed_fields) ? (meta.changed_fields as string[]).join(', ') : '';
        summary = `Requested institute profile update${fields ? ` (${fields})` : ''}`;
      } else if (action.startsWith('workspace_application.')) {
        summary = `Application ${String(meta.application_number ?? '')} ${action.replace('workspace_application.', '').replace(/_/g, ' ')}${meta.new_status ? ` (${String(meta.new_status)})` : ''}`;
      } else if (action.startsWith('workspace_admit_cards.')) {
        summary = `Admit cards ${action.replace('workspace_admit_cards.', '')} for ${examLabel || 'exam'}${meta.row_count ? ` (${String(meta.row_count)} cards)` : ''}`;
      } else if (action.startsWith('workspace_question.')) {
        summary = `Question bank: ${action.replace('workspace_question.', '').replace(/_/g, ' ')}${meta.row_count ? ` (${String(meta.row_count)} items)` : ''}`;
      } else if (action.startsWith('workspace_record_list.')) {
        summary = `Results & Records list ${action.replace('workspace_record_list.', '').replace(/_/g, ' ')}${meta.row_count ? ` (${String(meta.row_count)} records)` : ''}`;
      }

      timeline.push({
        id: `aud-${String(ae.id)}`,
        action,
        summary,
        actorRole: String(ae.actor_role ?? 'center'),
        actorName: ae.actor_name ? String(ae.actor_name) : (String(ae.actor_role) === 'center' ? String(base.display_name) : null),
        createdAt: iso(ae.occurred_at) ?? '',
        source,
      });
    }

    for (const exam of exams) {
      if (!auditedCreatedExamCodes.has(exam.examCode) && exam.createdAt) {
        timeline.push({
          id: `exam-created-${exam.id}`,
          action: 'workspace_exam.created',
          summary: `Created ${exam.category} form: ${exam.title} (${exam.examCode}) · Current status: ${exam.lifecycleStatus.replace(/_/g, ' ')}`,
          actorRole: 'center',
          actorName: String(base.display_name),
          createdAt: exam.createdAt,
          source: 'exam',
        });
      }
    }

    for (const listing of publicListings) {
      if (listing.createdAt) {
        timeline.push({
          id: `listing-${listing.id}`,
          action: 'public_listing_submitted',
          summary: `Submitted public listing: ${listing.title} (${listing.formType.replace(/_/g, ' ')}) · Status: ${listing.status}`,
          actorRole: 'center',
          actorName: String(base.display_name),
          createdAt: listing.createdAt,
          source: 'exam',
        });
      }
    }

    if (timeline.length === 0 && base.created_at) {
      timeline.push({
        id: `reg-${instituteId}`,
        action: 'registration_submitted',
        summary: `Institute registration submitted (${String(base.display_name)})`,
        actorRole: 'center',
        actorName: String(base.display_name),
        createdAt: iso(base.created_at) ?? '',
        source: 'registration',
      });
    }
    timeline.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));

    const accountStatus = String(base.account_status);
    const reviewStatus = base.review_status
      ? String(base.review_status)
      : accountStatus === 'approved'
        ? 'approved'
        : accountStatus === 'rejected'
          ? 'rejected'
          : 'pending_verification';

    response.set('Cache-Control', 'no-store').json({
      registration: {
        instituteId: String(base.institute_id),
        loginId: String(base.login_id),
        displayName: String(base.display_name),
        instituteCode: base.institute_code ? String(base.institute_code) : null,
        organizationTypeCode: base.organization_type_code ? String(base.organization_type_code) : 'ET-001',
        organizationTypeName: base.organization_type_name ? String(base.organization_type_name) : 'School',
        registrationNumber: base.registration_number ? String(base.registration_number) : null,
        registrationAuthority: base.recognition_authority ? String(base.recognition_authority) : null,
        registrationDate: base.registration_date ? String(base.registration_date) : null,
        establishmentYear: base.establishment_year ? String(base.establishment_year) : null,
        panNumber: base.pan_number ? String(base.pan_number) : null,
        gstNumber: base.gst_number ? String(base.gst_number) : null,
        websiteUsername: base.website_username ? String(base.website_username) : (websiteRow?.slug ? String(websiteRow.slug) : null),
        primaryDomain: base.primary_domain ? String(base.primary_domain) : null,
        customDomain: base.custom_domain ? String(base.custom_domain) : null,
        websiteUrl: base.website ? String(base.website) : null,
        accountStatus,
        reviewStatus,
        adminRemarks: base.admin_remarks ? String(base.admin_remarks) : null,
        requestedChanges: Array.isArray(base.requested_changes) ? base.requested_changes : [],
        reviewedByName: base.reviewed_by_name ? String(base.reviewed_by_name) : null,
        reviewedAt: iso(base.reviewed_at),
        createdAt: iso(base.created_at),
        logoVersionId: logoDoc?.versionId ?? null,
        logoWebsiteMediaId: websiteLogo?.id ?? null,
        owner: {
          name: base.authorized_person_name ? String(base.authorized_person_name) : null,
          email: base.authorized_person_email ? String(base.authorized_person_email) : (base.contact_email ? String(base.contact_email) : null),
          mobile: base.authorized_person_phone ? String(base.authorized_person_phone) : (base.official_phone ? String(base.official_phone) : (base.mobile_destination ? String(base.mobile_destination) : null)),
          designation: base.authorized_person_designation ? String(base.authorized_person_designation) : null,
          alternateMobile: base.alternate_mobile ? String(base.alternate_mobile) : null,
          alternateEmail: base.alternate_email ? String(base.alternate_email) : null,
        },
        contact: {
          email: base.contact_email ? String(base.contact_email) : null,
          mobile: base.official_phone ? String(base.official_phone) : (base.mobile_destination ? String(base.mobile_destination) : null),
          address: base.registered_address ? String(base.registered_address) : null,
          city: base.city ? String(base.city) : null,
          district: base.district ? String(base.district) : null,
          state: base.state ? String(base.state) : null,
          pinCode: base.pin_code ? String(base.pin_code) : null,
        },
        verification: {
          mobileVerified: Boolean(base.mobile_verified_at),
          emailVerified: Boolean(base.email_verified_at),
          institutionalStatus: base.institutional_status ? String(base.institutional_status) : 'pending',
          suspendedAt: iso(base.suspended_at),
        },
      },
      documents,
      missingMandatoryCategories,
      payment: latestPayment,
      paymentHistory,
      website: {
        configured: Boolean(websiteRow),
        username: base.website_username ? String(base.website_username) : (websiteRow?.slug ? String(websiteRow.slug) : null),
        primaryDomain: base.primary_domain ? String(base.primary_domain) : null,
        organizationTypeCode: base.organization_type_code ? String(base.organization_type_code) : 'ET-001',
        organizationTypeName: base.organization_type_name ? String(base.organization_type_name) : 'School',
        templateFamily: websiteRow?.template_family ? String(websiteRow.template_family) : 'premium_modern',
        status: websiteRow?.status ? String(websiteRow.status) : 'draft',
        publishStatus: websiteRow?.publish_status ? String(websiteRow.publish_status) : (pubReq?.status ? String(pubReq.status) : 'draft'),
        completionPercent: Number(websiteRow?.completion_percent ?? pubReq?.completion_percent ?? 0),
        title: websiteRow?.title ? String(websiteRow.title) : String(base.display_name),
        tagline: websiteRow?.tagline ? String(websiteRow.tagline) : null,
        about: websiteRow?.about ? String(websiteRow.about) : null,
        media: websiteMedia,
        publishRequest: pubReq
          ? {
              status: String(pubReq.status),
              completionPercent: Number(pubReq.completion_percent ?? 0),
              missingItems: Array.isArray(pubReq.missing_items) ? pubReq.missing_items : [],
              reviewNote: pubReq.review_note ? String(pubReq.review_note) : null,
              requestedAt: iso(pubReq.requested_at),
              reviewedAt: iso(pubReq.reviewed_at),
              publishedAt: iso(pubReq.published_at),
            }
          : null,
      },
      exams,
      publicListings,
      activityLog: timeline,
    });
  }));

  // -------------------------------------------------------------------------
  // SUPER ADMIN: INDIVIDUAL DOCUMENT VERIFY / REJECT / REQUEST RE-UPLOAD
  // -------------------------------------------------------------------------
  const docDecisionSchema = z.object({
    decision: z.enum(['verified', 'rejected', 'reupload_requested', 'under_review']),
    remarks: z.string().trim().max(2000).optional().default(''),
  }).strict();

  router.post('/admin/registrations/:instituteId/documents/:versionId/decision', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const instituteId = String(request.params.instituteId ?? '').trim();
    const versionId = String(request.params.versionId ?? '').trim();
    if (!INSTITUTE_ID_RE.test(instituteId) || !UUID_RE.test(versionId)) {
      response.status(404).json({ error: 'Document version not found.' });
      return;
    }
    const parsed = docDecisionSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid document decision.' });
      return;
    }
    const { decision, remarks } = parsed.data;
    if ((decision === 'rejected' || decision === 'reupload_requested') && remarks.length < 10) {
      response.status(400).json({ error: 'Provide a clear reason (at least 10 characters) when rejecting or requesting a re-upload.' });
      return;
    }
    const effectiveRemarks = remarks || (decision === 'verified' ? 'Document verified by Super Admin.' : 'Marked under review by Super Admin.');
    const dbDecision = decision === 'reupload_requested' ? 'rejected' : decision;
    const dbDecisionCode = decision === 'reupload_requested' ? 'reupload_requested' : decision;
    const admin = userOf(request);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows: verRows } = await client.query(
        `SELECT v.id, v.document_id, v.institution_id, v.category, v.version_number,
                (SELECT MAX(v2.version_number) FROM institution_document_versions v2 WHERE v2.document_id = v.document_id) AS latest_version_number
           FROM institution_document_versions v
          WHERE v.id = $1 AND v.institution_id = $2
          FOR UPDATE`,
        [versionId, instituteId],
      );
      const ver = verRows[0];
      if (!ver) {
        await client.query('ROLLBACK');
        response.status(404).json({ error: 'Document version not found for this institute.' });
        return;
      }
      if (Number(ver.version_number) < Number(ver.latest_version_number ?? ver.version_number)) {
        await client.query('ROLLBACK');
        response.status(409).json({
          error: 'Cannot record a decision on a superseded document version. Review the latest uploaded version instead.',
          code: 'SUPERSEDED_VERSION',
        });
        return;
      }

      const reviewId = randomUUID();
      await client.query(
        `INSERT INTO institution_document_review_history
         (id, version_id, institution_id, reviewer_user_id, decision_code, decision, reviewer_remarks)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [reviewId, versionId, instituteId, admin.id, dbDecisionCode, dbDecision, effectiveRemarks],
      );

      if (decision === 'reupload_requested') {
        const { rows: instRows } = await client.query(
          `SELECT account_status FROM users WHERE id = $1 AND role = 'center' FOR UPDATE`,
          [instituteId],
        );
        if (instRows[0] && String(instRows[0].account_status) === 'pending') {
          const { rows: openCycles } = await client.query(
            `SELECT id FROM institution_submission_cycles
              WHERE institution_id = $1 AND status = 'open'
              LIMIT 1`,
            [instituteId],
          );
          if (!openCycles[0]) {
            const { rows: maxVer } = await client.query(
              `SELECT COALESCE(MAX(submission_version), 0)::int + 1 AS next_v
                 FROM institution_submission_cycles WHERE institution_id = $1`,
              [instituteId],
            );
            await createSubmissionCycle(client, {
              institutionId: instituteId,
              submissionVersion: Number(maxVer[0]?.next_v ?? 1),
              sourceType: 'resubmission',
            });
          }
        }
      }

      await client.query(
        `INSERT INTO institute_registration_activity
         (id, institution_id, action, summary, details, actor_id, actor_role, actor_name)
         VALUES ($1, $2, $3, $4, $5::jsonb, $6, 'super_admin', $7)`,
        [
          randomUUID(),
          instituteId,
          `document_${decision}`,
          `${String(ver.category)} marked ${decision.replace(/_/g, ' ')}: ${effectiveRemarks}`,
          JSON.stringify({ versionId, category: ver.category, decision, remarks: effectiveRemarks }),
          admin.id,
          admin.name,
        ],
      );

      await recordAuditEvent(client, {
        action: 'document.decision_recorded',
        actor: auditActor(request),
        organizationId: instituteId,
        resourceId: versionId,
        metadata: { decision, category: String(ver.category), version: Number(ver.version_number) },
      });

      if (decision === 'rejected' || decision === 'reupload_requested') {
        await notify.user(
          client as Parameters<typeof notify.user>[0],
          instituteId,
          'registration.document_action_required',
          `${String(ver.category)} requires attention`,
          effectiveRemarks.slice(0, 500),
          versionId,
          'institute-settings',
        );
      }

      await client.query('COMMIT');
      response.status(201).json({
        reviewId,
        versionId,
        status: decision,
        remarks: effectiveRemarks,
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }));

  // -------------------------------------------------------------------------
  // SUPER ADMIN: APPROVE REGISTRATION (WITH VERIFICATION CHECKLIST)
  // -------------------------------------------------------------------------
  const approveSchema = z.object({
    remarks: z.string().trim().max(2000).optional().default(''),
    forceOverride: z.boolean().optional().default(false),
  }).strict();

  router.post('/admin/registrations/:instituteId/approve', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const instituteId = String(request.params.instituteId ?? '').trim();
    if (!INSTITUTE_ID_RE.test(instituteId)) {
      response.status(404).json({ error: 'Institute not found.' });
      return;
    }
    const parsed = approveSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid approval payload.' });
      return;
    }
    const { remarks, forceOverride } = parsed.data;
    const admin = userOf(request);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows: instRows } = await client.query(
        `SELECT id, display_name, account_status, registration_number, registered_address, contact_email
           FROM users
          WHERE id = $1 AND role = 'center'
          FOR UPDATE`,
        [instituteId],
      );
      const inst = instRows[0];
      if (!inst) {
        await client.query('ROLLBACK');
        response.status(404).json({ error: 'Institute not found.' });
        return;
      }
      if (String(inst.account_status) === 'approved') {
        await client.query('ROLLBACK');
        response.status(409).json({ error: 'Institute registration is already approved.', code: 'ALREADY_APPROVED' });
        return;
      }

      // Verify prerequisites
      const [docsRes, payRes, subRes] = await Promise.all([
        client.query(
          `SELECT d.category,
                  (SELECT h.decision FROM institution_document_review_history h
                    WHERE h.version_id = lv.id ORDER BY h.reviewed_at DESC, h.id DESC LIMIT 1) AS latest_decision
             FROM institution_documents d
             JOIN LATERAL (
               SELECT id FROM institution_document_versions v
                WHERE v.document_id = d.id ORDER BY v.version_number DESC LIMIT 1
             ) lv ON TRUE
            WHERE d.institution_id = $1`,
          [instituteId],
        ),
        client.query(
          `SELECT status FROM subscription_payments
            WHERE institute_id = $1
            ORDER BY created_at DESC LIMIT 1`,
          [instituteId],
        ),
        client.query(
          `SELECT status FROM institute_subscriptions
            WHERE institute_id = $1
            LIMIT 1`,
          [instituteId],
        ),
      ]);

      const missingChecks: string[] = [];
      if (!inst.registration_number || !inst.registered_address || !inst.contact_email) {
        missingChecks.push('Required institute profile details are incomplete.');
      }
      if (docsRes.rows.length === 0) {
        missingChecks.push('No registration documents have been uploaded yet.');
      } else {
        const unverifiedDocs = docsRes.rows.filter((r) => String(r.latest_decision ?? '') !== 'verified');
        if (unverifiedDocs.length > 0) {
          missingChecks.push(`${unverifiedDocs.length} uploaded document(s) are not verified yet.`);
        }
      }
      const latestPayStatus = payRes.rows[0] ? String(payRes.rows[0].status) : null;
      const activeSubStatus = subRes.rows[0] ? String(subRes.rows[0].status) : null;
      if (activeSubStatus !== 'active') {
        if (!latestPayStatus) {
          missingChecks.push('Registration payment has not been submitted yet.');
        } else if (latestPayStatus !== 'verified') {
          missingChecks.push(`Registration payment is currently ${latestPayStatus.replace(/_/g, ' ')} (not verified).`);
        }
      }

      if (missingChecks.length > 0) {
        if (!forceOverride) {
          await client.query('ROLLBACK');
          response.status(409).json({
            error: 'Complete verification checks before approving this registration, or confirm override with remarks.',
            code: 'VERIFICATION_INCOMPLETE',
            missingChecks,
          });
          return;
        }
        if (remarks.length < 10) {
          await client.query('ROLLBACK');
          response.status(400).json({
            error: 'Provide override remarks of at least 10 characters when approving with incomplete verification checks.',
            code: 'OVERRIDE_REMARKS_REQUIRED',
            missingChecks,
          });
          return;
        }
      }

      const finalRemarks = remarks || (forceOverride ? 'Approved by Super Admin with override.' : 'Registration, documents, and payment verified and approved by Super Admin.');

      await client.query(
        `UPDATE users SET account_status = 'approved' WHERE id = $1 AND role = 'center'`,
        [instituteId],
      );
      await client.query(
        `UPDATE institute_verifications
            SET institutional_status = 'verified',
                institutional_decided_at = now(),
                institutional_decided_by = $2,
                updated_at = now()
          WHERE institution_id = $1`,
        [instituteId, admin.id],
      );
      await client.query(
        `INSERT INTO institute_registration_reviews
         (institution_id, review_status, admin_remarks, requested_changes, reviewed_by, reviewed_at, updated_at)
         VALUES ($1, 'approved', $2, '[]'::jsonb, $3, now(), now())
         ON CONFLICT (institution_id) DO UPDATE SET
           review_status = 'approved',
           admin_remarks = EXCLUDED.admin_remarks,
           requested_changes = '[]'::jsonb,
           reviewed_by = EXCLUDED.reviewed_by,
           reviewed_at = now(),
           updated_at = now()`,
        [instituteId, finalRemarks, admin.id],
      );
      await client.query(
        `INSERT INTO institute_status_history
         (id, institution_id, previous_status, new_status, reviewer_user_id, decision_reason)
         VALUES ($1, $2, $3, 'approved', $4, $5)`,
        [randomUUID(), instituteId, String(inst.account_status), admin.id, finalRemarks],
      );
      await client.query(
        `UPDATE institution_submission_capabilities
            SET revoked_at = COALESCE(revoked_at, now())
          WHERE institution_id = $1 AND revoked_at IS NULL`,
        [instituteId],
      );
      await client.query(
        `UPDATE institution_submission_cycles
            SET status = 'closed', closed_at = COALESCE(closed_at, now())
          WHERE institution_id = $1 AND status = 'open'`,
        [instituteId],
      );
      await client.query(
        `INSERT INTO institute_registration_activity
         (id, institution_id, action, summary, details, actor_id, actor_role, actor_name)
         VALUES ($1, $2, 'registration_approved', $3, $4::jsonb, $5, 'super_admin', $6)`,
        [
          randomUUID(),
          instituteId,
          `Registration approved: ${finalRemarks}`,
          JSON.stringify({ forceOverride, missingChecks }),
          admin.id,
          admin.name,
        ],
      );
      await recordAuditEvent(client, {
        action: 'institution.status_changed',
        actor: auditActor(request),
        organizationId: instituteId,
        resourceId: instituteId,
        metadata: { previous_status: String(inst.account_status), new_status: 'approved', reason_text: finalRemarks },
      });
      await notify.user(
        client as Parameters<typeof notify.user>[0],
        instituteId,
        'registration.approved',
        'Institute registration approved',
        'Your institute registration has been approved by ELTNOY Super Admin. You can now sign in and manage your workspace.',
        instituteId,
        'institute-overview',
      );

      await client.query('COMMIT');
      response.json({ status: 'approved', instituteId, remarks: finalRemarks });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }));

  // -------------------------------------------------------------------------
  // SUPER ADMIN: REJECT REGISTRATION
  // -------------------------------------------------------------------------
  const rejectSchema = z.object({
    reason: z.string().trim().min(10, 'Provide a rejection reason of at least 10 characters.').max(2000),
  }).strict();

  router.post('/admin/registrations/:instituteId/reject', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const instituteId = String(request.params.instituteId ?? '').trim();
    if (!INSTITUTE_ID_RE.test(instituteId)) {
      response.status(404).json({ error: 'Institute not found.' });
      return;
    }
    const parsed = rejectSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid rejection payload.' });
      return;
    }
    const { reason } = parsed.data;
    const admin = userOf(request);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows: instRows } = await client.query(
        `SELECT id, account_status FROM users WHERE id = $1 AND role = 'center' FOR UPDATE`,
        [instituteId],
      );
      const inst = instRows[0];
      if (!inst) {
        await client.query('ROLLBACK');
        response.status(404).json({ error: 'Institute not found.' });
        return;
      }
      if (String(inst.account_status) === 'approved') {
        await client.query('ROLLBACK');
        response.status(409).json({
          error: 'Cannot reject an already approved institute registration. Suspend the institute instead.',
          code: 'ALREADY_APPROVED',
        });
        return;
      }
      if (String(inst.account_status) === 'rejected') {
        await client.query('ROLLBACK');
        response.status(409).json({
          error: 'Institute registration is already rejected.',
          code: 'ALREADY_REJECTED',
        });
        return;
      }

      await client.query(
        `UPDATE users SET account_status = 'rejected' WHERE id = $1 AND role = 'center'`,
        [instituteId],
      );
      await client.query(
        `UPDATE institute_verifications
            SET institutional_status = 'rejected',
                institutional_decided_at = now(),
                institutional_decided_by = $2,
                updated_at = now()
          WHERE institution_id = $1`,
        [instituteId, admin.id],
      );
      await client.query(
        `INSERT INTO institute_registration_reviews
         (institution_id, review_status, admin_remarks, reviewed_by, reviewed_at, updated_at)
         VALUES ($1, 'rejected', $2, $3, now(), now())
         ON CONFLICT (institution_id) DO UPDATE SET
           review_status = 'rejected',
           admin_remarks = EXCLUDED.admin_remarks,
           reviewed_by = EXCLUDED.reviewed_by,
           reviewed_at = now(),
           updated_at = now()`,
        [instituteId, reason, admin.id],
      );
      await client.query(
        `INSERT INTO institute_status_history
         (id, institution_id, previous_status, new_status, reviewer_user_id, decision_reason)
         VALUES ($1, $2, $3, 'rejected', $4, $5)`,
        [randomUUID(), instituteId, String(inst.account_status), admin.id, reason],
      );
      await client.query(
        `UPDATE institution_submission_capabilities
            SET revoked_at = COALESCE(revoked_at, now())
          WHERE institution_id = $1 AND revoked_at IS NULL`,
        [instituteId],
      );
      await client.query(
        `UPDATE institution_submission_cycles
            SET status = 'closed', closed_at = COALESCE(closed_at, now())
          WHERE institution_id = $1 AND status = 'open'`,
        [instituteId],
      );
      await client.query(
        `INSERT INTO institute_registration_activity
         (id, institution_id, action, summary, details, actor_id, actor_role, actor_name)
         VALUES ($1, $2, 'registration_rejected', $3, $4::jsonb, $5, 'super_admin', $6)`,
        [randomUUID(), instituteId, `Registration rejected: ${reason}`, JSON.stringify({ reason }), admin.id, admin.name],
      );
      await recordAuditEvent(client, {
        action: 'institution.status_changed',
        actor: auditActor(request),
        organizationId: instituteId,
        resourceId: instituteId,
        metadata: { previous_status: String(inst.account_status), new_status: 'rejected', reason_text: reason },
      });
      await notify.user(
        client as Parameters<typeof notify.user>[0],
        instituteId,
        'registration.rejected',
        'Institute registration rejected',
        reason.slice(0, 500),
        instituteId,
        'institute-overview',
      );

      await client.query('COMMIT');
      response.json({ status: 'rejected', instituteId, reason });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }));

  // -------------------------------------------------------------------------
  // SUPER ADMIN: REQUEST CHANGES (TARGETED DOCUMENTS / FIELDS + REMARKS)
  // -------------------------------------------------------------------------
  const requestChangesSchema = z.object({
    remarks: z.string().trim().min(5, 'Enter clear instructions for the institute (at least 5 characters).').max(2000),
    affectedItems: z.array(z.string().trim().min(1).max(120)).max(20).optional().default([]),
  }).strict();

  router.post('/admin/registrations/:instituteId/request-changes', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const instituteId = String(request.params.instituteId ?? '').trim();
    if (!INSTITUTE_ID_RE.test(instituteId)) {
      response.status(404).json({ error: 'Institute not found.' });
      return;
    }
    const parsed = requestChangesSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid request-changes payload.' });
      return;
    }
    const { remarks, affectedItems } = parsed.data;
    const admin = userOf(request);

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows: instRows } = await client.query(
        `SELECT id, account_status FROM users WHERE id = $1 AND role = 'center' FOR UPDATE`,
        [instituteId],
      );
      if (!instRows[0]) {
        await client.query('ROLLBACK');
        response.status(404).json({ error: 'Institute not found.' });
        return;
      }
      if (String(instRows[0].account_status) !== 'pending') {
        await client.query('ROLLBACK');
        response.status(409).json({
          error: `Cannot request registration changes when institute account is ${String(instRows[0].account_status)}.`,
          code: 'INVALID_STATUS',
        });
        return;
      }

      await client.query(
        `INSERT INTO institute_registration_reviews
         (institution_id, review_status, admin_remarks, requested_changes, reviewed_by, reviewed_at, updated_at)
         VALUES ($1, 'changes_requested', $2, $3::jsonb, $4, now(), now())
         ON CONFLICT (institution_id) DO UPDATE SET
           review_status = 'changes_requested',
           admin_remarks = EXCLUDED.admin_remarks,
           requested_changes = EXCLUDED.requested_changes,
           reviewed_by = EXCLUDED.reviewed_by,
           reviewed_at = now(),
           updated_at = now()`,
        [instituteId, remarks, JSON.stringify(affectedItems), admin.id],
      );

      // Ensure an open submission cycle exists so pending institutes can re-upload targeted documents
      const { rows: openCycles } = await client.query(
        `SELECT id FROM institution_submission_cycles
          WHERE institution_id = $1 AND status = 'open'
          LIMIT 1`,
        [instituteId],
      );
      if (!openCycles[0] && String(instRows[0].account_status) === 'pending') {
        const { rows: maxVer } = await client.query(
          `SELECT COALESCE(MAX(submission_version), 0)::int + 1 AS next_v
             FROM institution_submission_cycles WHERE institution_id = $1`,
          [instituteId],
        );
        await createSubmissionCycle(client, {
          institutionId: instituteId,
          submissionVersion: Number(maxVer[0]?.next_v ?? 1),
          sourceType: 'resubmission',
        });
      }

      await client.query(
        `INSERT INTO institute_registration_activity
         (id, institution_id, action, summary, details, actor_id, actor_role, actor_name)
         VALUES ($1, $2, 'changes_requested', $3, $4::jsonb, $5, 'super_admin', $6)`,
        [
          randomUUID(),
          instituteId,
          `Changes requested${affectedItems.length ? ` (${affectedItems.join(', ')})` : ''}: ${remarks}`,
          JSON.stringify({ affectedItems, remarks }),
          admin.id,
          admin.name,
        ],
      );

      await recordAuditEvent(client, {
        action: 'institution.changes_requested',
        actor: auditActor(request),
        organizationId: instituteId,
        resourceId: instituteId,
        metadata: { affected_count: affectedItems.length },
      });

      await notify.user(
        client as Parameters<typeof notify.user>[0],
        instituteId,
        'registration.changes_requested',
        'Changes requested on your registration',
        `${affectedItems.length ? `Items: ${affectedItems.join(', ')}. ` : ''}${remarks}`.slice(0, 500),
        instituteId,
        'institute-settings',
      );

      await client.query('COMMIT');
      response.json({ status: 'changes_requested', instituteId, affectedItems, remarks });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }));

  // -------------------------------------------------------------------------
  // INSTITUTE: OWN REGISTRATION, DOCUMENT & PAYMENT VERIFICATION STATUS
  // -------------------------------------------------------------------------
  router.get('/center/registration-status', ...CENTER, requireCenterPermission('profile:read'), asyncRoute(async (request, response) => {
    const instituteId = userOf(request).id;
    const [reviewRes, docsRes, payRes] = await Promise.all([
      pool.query(
        `SELECT u.account_status, rr.review_status, rr.admin_remarks, rr.requested_changes, rr.reviewed_at,
                ii.institute_code, ii.organization_type_code
           FROM users u
           LEFT JOIN institute_registration_reviews rr ON rr.institution_id = u.id
           LEFT JOIN institute_identifiers ii ON ii.institute_id = u.id
          WHERE u.id = $1 LIMIT 1`,
        [instituteId],
      ),
      pool.query(
        `SELECT d.id AS document_id, d.category, v.id AS version_id, v.original_filename,
                v.detected_media_type, v.uploaded_at,
                h.decision, h.decision_code, h.reviewer_remarks
           FROM institution_documents d
           JOIN LATERAL (
             SELECT * FROM institution_document_versions v2
              WHERE v2.document_id = d.id ORDER BY v2.version_number DESC LIMIT 1
           ) v ON TRUE
           LEFT JOIN LATERAL (
             SELECT decision, decision_code, reviewer_remarks
               FROM institution_document_review_history h2
              WHERE h2.version_id = v.id ORDER BY h2.reviewed_at DESC, h2.id DESC LIMIT 1
           ) h ON TRUE
          WHERE d.institution_id = $1
          ORDER BY v.uploaded_at DESC`,
        [instituteId],
      ),
      pool.query(
        `SELECT id, payment_reference, package_name, status, expected_total_paise, submitted_amount_paise,
                utr_number, rejection_reason, admin_note,
                EXISTS (SELECT 1 FROM payment_receipts pr WHERE pr.payment_id = subscription_payments.id) AS has_receipt
           FROM subscription_payments
          WHERE institute_id = $1
          ORDER BY created_at DESC LIMIT 1`,
        [instituteId],
      ),
    ]);

    const rev = reviewRes.rows[0];
    if (!rev) {
      response.status(404).json({ error: 'Institute registration record not found.' });
      return;
    }
    const docs = docsRes.rows.map((row) => ({
      documentId: String(row.document_id),
      versionId: String(row.version_id),
      category: String(row.category),
      originalFilename: row.original_filename ? String(row.original_filename) : null,
      mediaType: String(row.detected_media_type),
      uploadedAt: iso(row.uploaded_at),
      status: mapDocStatus(row.decision, row.decision_code),
      remarks: row.reviewer_remarks ? String(row.reviewer_remarks) : null,
    }));
    const uploadedCats = new Set(docs.map((d) => d.category));
    const missingMandatory = INSTITUTION_DOCUMENT_CATEGORIES.filter((cat) => !uploadedCats.has(cat));
    const pay = payRes.rows[0];

    response.set('Cache-Control', 'no-store').json({
      instituteCode: rev?.institute_code ? String(rev.institute_code) : null,
      organizationTypeCode: rev?.organization_type_code ? String(rev.organization_type_code) : null,
      accountStatus: rev?.account_status ? String(rev.account_status) : 'pending',
      reviewStatus: rev?.review_status ? String(rev.review_status) : (rev?.account_status === 'approved' ? 'approved' : 'pending_verification'),
      adminRemarks: rev?.admin_remarks ? String(rev.admin_remarks) : null,
      requestedChanges: Array.isArray(rev?.requested_changes) ? rev.requested_changes : [],
      reviewedAt: iso(rev?.reviewed_at),
      documents: docs,
      missingMandatoryCategories: missingMandatory,
      payment: pay
        ? {
            id: String(pay.id),
            paymentReference: String(pay.payment_reference),
            packageName: String(pay.package_name),
            status: String(pay.status),
            expectedTotalPaise: Number(pay.expected_total_paise),
            submittedAmountPaise: Number(pay.submitted_amount_paise),
            utrNumber: String(pay.utr_number),
            rejectionReason: pay.rejection_reason ? String(pay.rejection_reason) : null,
            hasReceipt: Boolean(pay.has_receipt),
          }
        : null,
    });
  }));

  return router;
}
