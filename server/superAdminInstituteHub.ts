import { randomBytes, randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import express, { type NextFunction, type Request, type RequestHandler, type Response, type Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRoles, requireSuperAdmin, type AuthenticatedRequest } from './auth.js';
import { auditActor, recordAuditEvent } from './audit.js';
import { pool } from './db.js';
import { defaultBuilderContent, resolvePortalControls, type BuilderContentPayload, type OrgTypeCode } from '../src/utils/websiteBuilder.js';
import { buildWhatsAppReceiptUrl, sendSuperAdminDigestEmail } from './registrationPdf.js';

type Row = Record<string, unknown>;
interface QueryClient {
  query(text: string, values?: unknown[]): Promise<{ rows: Row[] }>;
}
interface PoolLike extends QueryClient {
  connect(): Promise<QueryClient & { release(): void }>;
}

const SUPER_ADMIN = [requireAuth, requireRoles('official'), requireSuperAdmin] as const;
const INSTITUTE_ID_RE = /^[A-Za-z0-9_.:-]{1,64}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function asyncRoute(handler: (request: Request, response: Response) => Promise<void>): RequestHandler {
  return (request, response, next: NextFunction) => {
    handler(request, response).catch(next);
  };
}

const iso = (value: unknown): string | null =>
  value instanceof Date ? value.toISOString() : value === null || value === undefined ? null : String(value);

const day = (value: unknown): string | null =>
  value instanceof Date ? value.toISOString().slice(0, 10) : value ? String(value).slice(0, 10) : null;

const safeQuery = (db: QueryClient, sql: string, params: unknown[] = []) =>
  db.query(sql, params).catch(() => ({ rows: [] as Row[] }));

const donationDecisionSchema = z.object({
  decision: z.enum(['verify', 'reject']),
  reviewNotes: z.string().trim().max(500).optional().default(''),
}).strict();

interface DonationSettlementResult {
  settled: boolean;
  status: string | null;
  walletCredited: boolean;
  donationCode?: string;
  utrNumber?: string;
  amountPaise?: number;
  httpStatus?: number;
  error?: string;
}

async function settlePendingNgoDonationInTx(
  client: QueryClient,
  request: Request,
  superAdminId: string,
  donationId: string,
  expectedInstituteId: string | null,
  decision: 'verify' | 'reject',
  reviewNotes: string,
): Promise<DonationSettlementResult> {
  const locked = await client.query(
    `SELECT id, donation_code, institute_id, donor_name, donor_mobile, purpose, amount_paise, utr_number, payment_gateway, status
       FROM ngo_donations
      WHERE id = $1
      FOR UPDATE`,
    [donationId],
  );
  const donation = locked.rows[0];
  if (!donation) {
    return { settled: false, status: null, walletCredited: false };
  }
  if (expectedInstituteId && String(donation.institute_id) !== expectedInstituteId) {
    return {
      settled: false,
      status: 'cross_tenant_mismatch',
      walletCredited: false,
      httpStatus: 403,
      error: 'Donation record does not belong to this organization.',
    };
  }
  if (
    String(donation.status) !== 'pending_verification' ||
    (decision === 'verify' && String(donation.payment_gateway || '').toLowerCase() === 'razorpay')
  ) {
    return {
      settled: false,
      status: String(donation.status),
      walletCredited: String(donation.status) === 'verified',
      donationCode: String(donation.donation_code),
      utrNumber: String(donation.utr_number),
      amountPaise: Number(donation.amount_paise ?? 0),
    };
  }

  const utr = String(donation.utr_number);
  if (decision === 'verify') {
    const walletEntryId = randomUUID();
    const paymentReference = `NGO-DON-${utr}`;
    const mobileSuffix = donation.donor_mobile ? ` (${String(donation.donor_mobile)})` : '';
    const description = `Verified NGO Payment (${String(donation.purpose)}) by ${String(donation.donor_name)}${mobileSuffix} — UTR ${utr}`.slice(0, 295);
    const insertedWallet = await client.query(
      `INSERT INTO institute_wallet_entries
       (id, institute_id, entry_type, amount_paise, description, payment_reference, created_by)
       VALUES ($1, $2, 'credit', $3, $4, $5, $6)
       ON CONFLICT (payment_reference) DO NOTHING
       RETURNING id`,
      [walletEntryId, donation.institute_id, donation.amount_paise, description, paymentReference, superAdminId],
    );
    if (!insertedWallet.rows[0]) {
      return {
        settled: false,
        status: 'duplicate_utr',
        walletCredited: false,
        donationCode: String(donation.donation_code),
        utrNumber: utr,
        amountPaise: Number(donation.amount_paise ?? 0),
        httpStatus: 409,
        error: 'This UTR payment reference has already been credited to a wallet.',
      };
    }
    await client.query(
      `UPDATE ngo_donations
          SET status = 'verified',
              wallet_entry_id = $2,
              verified_by = $3,
              verified_at = now(),
              review_notes = CASE WHEN $4 <> '' THEN $4 ELSE review_notes END,
              updated_at = now()
        WHERE id = $1`,
      [donationId, walletEntryId, superAdminId, reviewNotes],
    );
    await recordAuditEvent(client as Parameters<typeof recordAuditEvent>[0], {
      action: 'wallet.credited',
      actor: auditActor(request),
      organizationId: String(donation.institute_id),
      resourceId: walletEntryId,
      metadata: {
        amount_paise: Number(donation.amount_paise),
        payment_reference: paymentReference,
      },
    });
    return {
      settled: true,
      status: 'verified',
      walletCredited: true,
      donationCode: String(donation.donation_code),
      utrNumber: utr,
      amountPaise: Number(donation.amount_paise ?? 0),
    };
  }

  await client.query(
    `UPDATE ngo_donations
        SET status = 'rejected',
            verified_by = $2,
            verified_at = now(),
            review_notes = CASE WHEN $3 <> '' THEN $3 ELSE review_notes END,
            updated_at = now()
      WHERE id = $1`,
    [donationId, superAdminId, reviewNotes],
  );
  return {
    settled: true,
    status: 'rejected',
    walletCredited: false,
    donationCode: String(donation.donation_code),
    utrNumber: utr,
    amountPaise: Number(donation.amount_paise ?? 0),
  };
}

export function createSuperAdminInstituteHubRouter(database: PoolLike = pool as unknown as PoolLike): Router {
  const router = express.Router();

  /**
   * GET /api/admin/institutes-hub
   * Master directory of all institutes (schools, NGOs, coaching, hospitals, etc.)
   * with live wallet, donation (verified + pending), website, and pending approval counts.
   */
  router.get('/admin/institutes-hub', ...SUPER_ADMIN, asyncRoute(async (_request, response) => {
    const [
      usersRes,
      websitesRes,
      identifiersRes,
      verificationsRes,
      walletAggRes,
      withdrawAggRes,
      formsAggRes,
      examsAggRes,
      noticesAggRes,
      pendingDonationsAggRes,
      examAppsAggRes,
    ] = await Promise.all([
      database.query(
        `SELECT id, login_id, display_name, contact_email, registration_number, registered_address, website, account_status, created_at
           FROM users
          WHERE role = 'center'
          ORDER BY CASE WHEN account_status = 'pending' THEN 0 ELSE 1 END, created_at DESC`,
      ),
      safeQuery(
        database,
        `SELECT institute_id, slug, requested_slug, status, publish_status, site_template, organization_type_code, title
           FROM institute_websites`,
      ),
      safeQuery(database, `SELECT institute_id, institute_code, organization_type_code FROM institute_identifiers`),
      safeQuery(database, `SELECT institution_id, verification_status, suspended_at FROM institute_verifications`),
      safeQuery(
        database,
        `SELECT institute_id,
                COALESCE(SUM(CASE WHEN entry_type = 'credit' THEN amount_paise ELSE 0 END), 0)::bigint AS credits_paise,
                COALESCE(SUM(CASE WHEN entry_type = 'debit' THEN amount_paise ELSE 0 END), 0)::bigint AS debits_paise,
                COALESCE(SUM(CASE WHEN entry_type = 'credit' AND payment_reference LIKE 'NGO-DON-%' THEN amount_paise ELSE 0 END), 0)::bigint AS donation_total_paise,
                COUNT(*) FILTER (WHERE entry_type = 'credit' AND payment_reference LIKE 'NGO-DON-%')::int AS donation_count
           FROM institute_wallet_entries
          GROUP BY institute_id`,
      ),
      safeQuery(
        database,
        `SELECT institute_id,
                COALESCE(SUM(CASE WHEN status IN ('pending', 'approved') THEN amount_paise ELSE 0 END), 0)::bigint AS reserved_paise,
                COUNT(*) FILTER (WHERE status IN ('pending', 'approved'))::int AS pending_withdrawals_count
           FROM institute_withdrawals
          GROUP BY institute_id`,
      ),
      safeQuery(
        database,
        `SELECT institute_id,
                COUNT(*)::int AS total_forms,
                COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_forms_count
           FROM institute_forms
          GROUP BY institute_id`,
      ),
      safeQuery(
        database,
        `SELECT institute_id,
                COUNT(*)::int AS total_exams,
                COUNT(*) FILTER (WHERE lifecycle_status = 'pending_approval')::int AS pending_exams_count
           FROM institute_exams
          GROUP BY institute_id`,
      ),
      safeQuery(
        database,
        `SELECT institute_id,
                COUNT(*)::int AS notices_count
           FROM institute_website_notices
          WHERE removed_at IS NULL
          GROUP BY institute_id`,
      ),
      safeQuery(
        database,
        `SELECT institute_id,
                COUNT(*) FILTER (WHERE status = 'pending_verification' AND COALESCE(payment_gateway, 'upi_qr') <> 'razorpay')::int AS pending_donations_count,
                COALESCE(SUM(CASE WHEN status = 'pending_verification' AND COALESCE(payment_gateway, 'upi_qr') <> 'razorpay' THEN amount_paise ELSE 0 END), 0)::bigint AS pending_donations_paise
           FROM ngo_donations
          GROUP BY institute_id`,
      ),
      safeQuery(
        database,
        `SELECT ie.institute_id,
                COUNT(a.id)::int AS total_exam_applications,
                COUNT(a.id) FILTER (WHERE a.status IN ('submitted', 'under_review'))::int AS pending_exam_applications_count
           FROM applications a
           JOIN institute_exams ie ON UPPER(ie.exam_code) = UPPER(a.exam_code)
          GROUP BY ie.institute_id`,
      ),
    ]);

    const websiteById = new Map(websitesRes.rows.map((r) => [String(r.institute_id), r]));
    const identById = new Map(identifiersRes.rows.map((r) => [String(r.institute_id), r]));
    const verifById = new Map(verificationsRes.rows.map((r) => [String(r.institution_id), r]));
    const walletById = new Map(walletAggRes.rows.map((r) => [String(r.institute_id), r]));
    const withdrawById = new Map(withdrawAggRes.rows.map((r) => [String(r.institute_id), r]));
    const formsById = new Map(formsAggRes.rows.map((r) => [String(r.institute_id), r]));
    const examsById = new Map(examsAggRes.rows.map((r) => [String(r.institute_id), r]));
    const noticesById = new Map(noticesAggRes.rows.map((r) => [String(r.institute_id), r]));
    const pendingDonById = new Map(pendingDonationsAggRes.rows.map((r) => [String(r.institute_id), r]));
    const examAppsById = new Map(examAppsAggRes.rows.map((r) => [String(r.institute_id), r]));

    const institutes = usersRes.rows.map((u) => {
      const id = String(u.id);
      const w = websiteById.get(id);
      const idn = identById.get(id);
      const v = verifById.get(id);
      const wal = walletById.get(id);
      const wd = withdrawById.get(id);
      const fm = formsById.get(id);
      const ex = examsById.get(id);
      const nt = noticesById.get(id);
      const pd = pendingDonById.get(id);
      const ea = examAppsById.get(id);

      const creditsPaise = Number(wal?.credits_paise ?? 0);
      const debitsPaise = Number(wal?.debits_paise ?? 0);
      const balancePaise = creditsPaise - debitsPaise;
      const reservedPaise = Number(wd?.reserved_paise ?? 0);
      const orgCode = String(w?.organization_type_code || idn?.organization_type_code || 'ET-001');
      const siteTemplate = String(w?.site_template || (orgCode === 'ET-002' ? 'ngo' : 'institute'));
      const isNgo = orgCode === 'ET-002' || siteTemplate === 'ngo';

      const pendingForms = Number(fm?.pending_forms_count ?? 0);
      const pendingExams = Number(ex?.pending_exams_count ?? 0);
      const pendingExamApps = Number(ea?.pending_exam_applications_count ?? 0);
      const pendingWithdrawals = Number(wd?.pending_withdrawals_count ?? 0);
      const pendingDonations = Number(pd?.pending_donations_count ?? 0);
      const websitePending = w?.status === 'pending_approval' || (w?.status === 'active' && Boolean(w?.requested_slug));
      const accountPending = String(u.account_status) === 'pending';

      return {
        id,
        loginId: String(u.login_id),
        displayName: String(u.display_name),
        contactEmail: u.contact_email ? String(u.contact_email) : null,
        registrationNumber: u.registration_number ? String(u.registration_number) : null,
        registeredAddress: u.registered_address ? String(u.registered_address) : null,
        website: u.website ? String(u.website) : null,
        accountStatus: String(u.account_status),
        createdAt: iso(u.created_at),
        instituteCode: idn?.institute_code ? String(idn.institute_code) : null,
        organizationTypeCode: orgCode,
        siteTemplate,
        isNgo,
        verificationStatus: v?.verification_status ? String(v.verification_status) : 'unverified',
        isSuspended: Boolean(v?.suspended_at),
        websiteSlug: w?.slug ? String(w.slug) : null,
        websiteRequestedSlug: w?.requested_slug ? String(w.requested_slug) : null,
        websiteStatus: w?.status ? String(w.status) : 'none',
        balancePaise,
        availablePaise: Math.max(0, balancePaise - reservedPaise),
        donationTotalPaise: Number(wal?.donation_total_paise ?? 0),
        donationCount: Number(wal?.donation_count ?? 0),
        pendingDonationsCount: pendingDonations,
        pendingDonationsPaise: Number(pd?.pending_donations_paise ?? 0),
        totalForms: Number(fm?.total_forms ?? 0),
        pendingFormsCount: pendingForms,
        totalExams: Number(ex?.total_exams ?? 0),
        pendingExamsCount: pendingExams,
        totalExamApplications: Number(ea?.total_exam_applications ?? 0),
        pendingExamApplicationsCount: pendingExamApps,
        pendingWithdrawalsCount: pendingWithdrawals,
        noticesCount: Number(nt?.notices_count ?? 0),
        totalPendingActions:
          pendingForms +
          pendingExams +
          pendingExamApps +
          pendingWithdrawals +
          pendingDonations +
          (websitePending ? 1 : 0) +
          (accountPending ? 1 : 0),
      };
    });

    response.set('Cache-Control', 'no-store').json({ institutes });
  }));

  /**
   * GET /api/admin/institutes/:id/hub
   * Complete 360-degree view of a single institute.
   */
  router.get('/admin/institutes/:id/hub', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const instituteId = String(request.params.id ?? '');
    if (!INSTITUTE_ID_RE.test(instituteId)) {
      response.status(404).json({ error: 'Institute not found.' });
      return;
    }

    const currentUserId = (request as AuthenticatedRequest).user!.id;
    const userRes = await database.query(
      `SELECT id, login_id, display_name, contact_email, registration_number, registered_address, website, account_status, created_at
         FROM users
        WHERE id = $1 AND role = 'center'`,
      [instituteId],
    );
    const u = userRes.rows[0];
    if (!u) {
      response.status(404).json({ error: 'Institute not found.' });
      return;
    }

    const [
      websiteRes,
      identRes,
      verifRes,
      examsRes,
      formsRes,
      sectionPapersRes,
      paperVersionsRes,
      questionSetsRes,
      questionSummaryRes,
      walletEntriesRes,
      withdrawalsRes,
      noticesRes,
      studentsRes,
      volunteersRes,
      membershipsRes,
      ngoAppsRes,
      ngoEnquiriesRes,
      ngoDonationsRes,
      examApplicationsRes,
      ngoStaffRes,
      ngoStaffReportsRes,
      volunteerAssignmentsAggRes,
      ngoPackagesRes,
      websiteContentRes,
      websiteLogoRes,
      ngoLiveMeetsRes,
      ngoCampaignsRes,
      ngoETestsRes,
    ] = await Promise.all([
      safeQuery(
        database,
        `SELECT slug, requested_slug, status, publish_status, site_template, organization_type_code,
                title, tagline, about, custom_domain, custom_domain_status,
                branding_removed, branding_removal_status, status_reason, activated_at, updated_at
           FROM institute_websites
          WHERE institute_id = $1`,
        [instituteId],
      ),
      safeQuery(database, `SELECT institute_code, organization_type_code FROM institute_identifiers WHERE institute_id = $1`, [instituteId]),
      safeQuery(
        database,
        `SELECT verification_status, suspended_at, suspension_reason FROM institute_verifications WHERE institution_id = $1`,
        [instituteId],
      ),
      safeQuery(
        database,
        `SELECT id, exam_code, title, category, mode, eligibility, app_open_date, app_close_date,
                exam_date, exam_time, duration_minutes, fee_paise, lifecycle_status, status_reason, created_at, updated_at
           FROM institute_exams
          WHERE institute_id = $1
          ORDER BY CASE WHEN lifecycle_status = 'pending_approval' THEN 0 ELSE 1 END, created_at DESC
          LIMIT 100`,
        [instituteId],
      ),
      safeQuery(
        database,
        `SELECT id, form_type, title, description, eligibility, application_deadline, external_url, status, reviewed_at, created_at
           FROM institute_forms
          WHERE institute_id = $1
          ORDER BY CASE WHEN status = 'pending' THEN 0 ELSE 1 END, created_at DESC
          LIMIT 100`,
        [instituteId],
      ),
      safeQuery(
        database,
        `SELECT id, exam_id, title, duration_minutes, status, version, finalized_at, updated_at
           FROM institute_section_papers
          WHERE institute_id = $1
          ORDER BY updated_at DESC
          LIMIT 50`,
        [instituteId],
      ),
      safeQuery(
        database,
        `SELECT id, tender_id, version, title, question_count, total_marks, duration_minutes, status, finalized_at, created_at
           FROM institute_paper_versions
          WHERE institute_id = $1
          ORDER BY created_at DESC
          LIMIT 50`,
        [instituteId],
      ),
      safeQuery(
        database,
        `SELECT id, name, description, status, updated_at
           FROM institute_question_sets
          WHERE institute_id = $1
          ORDER BY updated_at DESC
          LIMIT 50`,
        [instituteId],
      ),
      safeQuery(
        database,
        `SELECT moderation_status, COUNT(*)::int AS n
           FROM institute_questions
          WHERE institute_id = $1
          GROUP BY moderation_status`,
        [instituteId],
      ),
      safeQuery(
        database,
        `SELECT id, entry_type, amount_paise, description, payment_reference, transfer_reference, withdrawal_id, created_at
           FROM institute_wallet_entries
          WHERE institute_id = $1
          ORDER BY created_at DESC
          LIMIT 200`,
        [instituteId],
      ),
      safeQuery(
        database,
        `SELECT id, amount_paise, status, transfer_reference, reviewed_by, reviewed_at, created_at
           FROM institute_withdrawals
          WHERE institute_id = $1
          ORDER BY CASE WHEN status IN ('pending', 'approved') THEN 0 ELSE 1 END, created_at DESC
          LIMIT 100`,
        [instituteId],
      ),
      safeQuery(
        database,
        `SELECT id, title, body, link_url, is_published, published_at, created_at, updated_at
           FROM institute_website_notices
          WHERE institute_id = $1 AND removed_at IS NULL
          ORDER BY created_at DESC
          LIMIT 100`,
        [instituteId],
      ),
      safeQuery(
        database,
        `SELECT sp.user_id, sp.student_code, u.display_name, u.contact_email, u.login_id,
                sp.city, sp.state, sp.class_or_course, sp.verification_status, sp.created_at
           FROM student_profiles sp
           JOIN users u ON u.id = sp.user_id
          WHERE sp.institute_id = $1
          ORDER BY sp.created_at DESC
          LIMIT 100`,
        [instituteId],
      ),
      safeQuery(
        database,
        `SELECT vp.user_id, vp.volunteer_code, u.display_name, u.contact_email, u.login_id,
                vp.city, vp.state, vp.occupation, vp.availability, vp.verification_status, vp.created_at
           FROM volunteer_profiles vp
           JOIN users u ON u.id = vp.user_id
          WHERE vp.institute_id = $1
          ORDER BY vp.created_at DESC
          LIMIT 100`,
        [instituteId],
      ),
      safeQuery(
        database,
        `SELECT id, membership_code, category, applicant_name, mobile, email, status, fee_paise, utr_number, created_at
           FROM ngo_memberships
          WHERE institute_id = $1
          ORDER BY created_at DESC
          LIMIT 100`,
        [instituteId],
      ),
      safeQuery(
        database,
        `SELECT a.id, a.application_code, a.program_type, a.sub_category, a.status, a.fee_paise, a.utr_number, a.created_at,
                a.applicant_mobile, a.form_data, a.review_notes,
                COALESCE(NULLIF(a.applicant_name, ''), u.display_name, '') AS applicant_name,
                COALESCE(NULLIF(a.applicant_email, ''), u.contact_email) AS applicant_email,
                epw.commission_paise, epw.exam_conduct_fee_paise, epw.total_eltnoy_credit_paise, epw.client_net_paise
           FROM ngo_program_applications a
           LEFT JOIN users u ON u.id = a.user_id
           LEFT JOIN eltnoy_platform_wallet_entries epw ON epw.application_id = a.id
          WHERE a.institute_id = $1
          ORDER BY CASE WHEN a.status IN ('submitted', 'under_review') THEN 0 ELSE 1 END, a.created_at DESC
          LIMIT 100`,
        [instituteId],
      ),
      safeQuery(
        database,
        `SELECT id, full_name, mobile, email, subject, message, status, created_at
           FROM ngo_contact_enquiries
          WHERE institute_id = $1
          ORDER BY created_at DESC
          LIMIT 100`,
        [instituteId],
      ),
      safeQuery(
        database,
        `SELECT id, donation_code, donor_name, donor_mobile, donor_email, donor_pan, donor_type, want_80g,
                purpose, amount_paise, utr_number, payment_gateway, razorpay_payment_id,
                status, wallet_entry_id, verified_at, review_notes, created_at
           FROM ngo_donations
          WHERE institute_id = $1
            AND NOT (COALESCE(payment_gateway, 'upi_qr') = 'razorpay' AND status = 'pending_verification')
          ORDER BY CASE WHEN status = 'pending_verification' THEN 0 ELSE 1 END, created_at DESC
          LIMIT 200`,
        [instituteId],
      ),
      safeQuery(
        database,
        `SELECT a.id, a.application_number, a.exam_code, a.candidate_name, a.father_name,
                a.date_of_birth, a.gender, a.category, a.email, a.phone,
                a.first_city_preference, a.second_city_preference, a.language_medium,
                a.coupon_code, a.fee_status, a.fee_payable_paise, a.status, a.created_at,
                (c.application_id IS NOT NULL) AS admit_card_published,
                ie.title AS exam_title,
                epw.payment_reference AS payment_reference,
                epw.commission_paise AS commission_paise,
                epw.client_net_paise AS client_net_paise
           FROM applications a
           JOIN institute_exams ie ON UPPER(ie.exam_code) = UPPER(a.exam_code)
           LEFT JOIN admit_cards c ON c.application_id = a.id
           LEFT JOIN eltnoy_platform_wallet_entries epw ON epw.application_id = a.id
          WHERE ie.institute_id = $1
          ORDER BY CASE WHEN a.status IN ('submitted', 'under_review') THEN 0 ELSE 1 END, a.created_at DESC
          LIMIT 300`,
        [instituteId],
      ),
      safeQuery(
        database,
        `SELECT s.id, s.staff_code, s.username, s.full_name, s.email, s.mobile,
                s.designation, s.department, s.location, s.role_label, s.status, s.status_reason,
                s.last_login_at, s.login_count, s.approved_at, s.created_at,
                (SELECT COUNT(*)::int FROM ngo_staff_reports r WHERE r.staff_id = s.id) AS reports_count
           FROM ngo_staff_members s
          WHERE s.institute_id = $1
          ORDER BY CASE WHEN s.status = 'pending' THEN 0 WHEN s.status = 'active' THEN 1 ELSE 2 END, s.created_at DESC
          LIMIT 200`,
        [instituteId],
      ),
      safeQuery(
        database,
        `SELECT r.id, r.staff_id, s.full_name AS staff_name, s.staff_code, s.designation,
                r.title, r.category, r.summary, r.location, r.beneficiaries_count,
                r.status, r.review_notes, r.created_at, r.updated_at
           FROM ngo_staff_reports r
           JOIN ngo_staff_members s ON s.id = r.staff_id
          WHERE r.institute_id = $1
          ORDER BY CASE WHEN r.status = 'submitted' THEN 0 ELSE 1 END, r.created_at DESC
          LIMIT 150`,
        [instituteId],
      ),
      safeQuery(
        database,
        `SELECT volunteer_user_id,
                COUNT(*)::int AS assignments_count,
                COALESCE(SUM(hours_logged), 0)::numeric AS total_hours_logged
           FROM ngo_volunteer_assignments
          WHERE institute_id = $1
          GROUP BY volunteer_user_id`,
        [instituteId],
      ),
      safeQuery(
        database,
        `SELECT id, code, name, validity_years, validity_months, base_fee_paise, setup_fee_paise, badge_text, benefit_highlight, future_service_discount_percent
           FROM subscription_packages
          WHERE audience = 'ngo' AND is_active = TRUE
          ORDER BY display_order ASC, base_fee_paise ASC`,
      ),
      safeQuery(
        database,
        `SELECT published_json, draft_json, updated_at
           FROM website_content
          WHERE institute_id = $1`,
        [instituteId],
      ),
      safeQuery(
        database,
        `SELECT id
           FROM institute_website_media
          WHERE institute_id = $1 AND kind = 'logo' AND removed_at IS NULL
          ORDER BY created_at DESC
          LIMIT 1`,
        [instituteId],
      ),
      safeQuery(
        database,
        `SELECT COUNT(*)::int AS total FROM ngo_live_meetings WHERE institute_id = $1`,
        [instituteId],
      ),
      safeQuery(
        database,
        `SELECT COUNT(*)::int AS total FROM ngo_crowdfunding_campaigns WHERE institute_id = $1`,
        [instituteId],
      ),
      safeQuery(
        database,
        `SELECT COUNT(*)::int AS total FROM ngo_etests WHERE institute_id = $1`,
        [instituteId],
      ),
    ]);

    const w = websiteRes.rows[0];
    const wc = websiteContentRes.rows[0];
    const cmsPayload = (wc?.published_json ?? wc?.draft_json ?? null) as Partial<BuilderContentPayload> | null;
    const portalControls = resolvePortalControls(cmsPayload);
    const logoMediaId = websiteLogoRes.rows[0]?.id ? String(websiteLogoRes.rows[0].id) : null;
    const idn = identRes.rows[0];
    const v = verifRes.rows[0];
    const orgCode = String(w?.organization_type_code || idn?.organization_type_code || 'ET-001');
    const siteTemplate = String(w?.site_template || (orgCode === 'ET-002' ? 'ngo' : 'institute'));
    const isNgo = orgCode === 'ET-002' || siteTemplate === 'ngo';

    const entries = walletEntriesRes.rows.map((row) => {
      const paymentReference = row.payment_reference ? String(row.payment_reference) : null;
      return {
        id: String(row.id),
        entryType: String(row.entry_type),
        amountPaise: Number(row.amount_paise ?? 0),
        description: String(row.description ?? ''),
        paymentReference,
        transferReference: row.transfer_reference ? String(row.transfer_reference) : null,
        withdrawalId: row.withdrawal_id ? String(row.withdrawal_id) : null,
        isDonation: Boolean(paymentReference && paymentReference.startsWith('NGO-DON-')),
        createdAt: iso(row.created_at),
      };
    });

    const totalCreditsPaise = entries
      .filter((e) => e.entryType === 'credit')
      .reduce((sum, e) => sum + e.amountPaise, 0);
    const totalDebitsPaise = entries
      .filter((e) => e.entryType === 'debit')
      .reduce((sum, e) => sum + e.amountPaise, 0);
    const balancePaise = totalCreditsPaise - totalDebitsPaise;

    const withdrawals = withdrawalsRes.rows.map((row) => ({
      id: String(row.id),
      amountPaise: Number(row.amount_paise ?? 0),
      status: String(row.status),
      transferReference: row.transfer_reference ? String(row.transfer_reference) : null,
      reviewedAt: iso(row.reviewed_at),
      createdAt: iso(row.created_at),
      approverRecorded: Boolean(row.reviewed_by),
      reviewedByCurrentUser: Boolean(row.reviewed_by && String(row.reviewed_by) === currentUserId),
    }));

    const reservedPaise = withdrawals
      .filter((wd) => wd.status === 'pending' || wd.status === 'approved')
      .reduce((sum, wd) => sum + wd.amountPaise, 0);

    const verifiedDonations = entries.filter((e) => e.isDonation);
    const donationsTotalPaise = verifiedDonations.reduce((sum, d) => sum + d.amountPaise, 0);

    const donationSubmissions = ngoDonationsRes.rows.map((row) => ({
      id: String(row.id),
      donationCode: String(row.donation_code),
      donorName: String(row.donor_name),
      donorMobile: String(row.donor_mobile ?? ''),
      donorEmail: String(row.donor_email ?? ''),
      donorPan: row.donor_pan ? String(row.donor_pan) : null,
      donorType: row.donor_type ? String(row.donor_type) : null,
      want80g: Boolean(row.want_80g),
      purpose: String(row.purpose ?? ''),
      amountPaise: Number(row.amount_paise ?? 0),
      utrNumber: String(row.utr_number ?? ''),
      paymentGateway: String(row.payment_gateway || 'upi_qr'),
      razorpayPaymentId: row.razorpay_payment_id ? String(row.razorpay_payment_id) : null,
      status: String(row.status),
      walletEntryId: row.wallet_entry_id ? String(row.wallet_entry_id) : null,
      verifiedAt: iso(row.verified_at),
      reviewNotes: String(row.review_notes ?? ''),
      createdAt: iso(row.created_at),
    }));

    const pendingDonationsCount = donationSubmissions.filter((d) => d.status === 'pending_verification').length;
    const pendingDonationsPaise = donationSubmissions
      .filter((d) => d.status === 'pending_verification')
      .reduce((sum, d) => sum + d.amountPaise, 0);

    const pickPayment = (predicate: (d: (typeof donationSubmissions)[number]) => boolean) => {
      const matches = donationSubmissions.filter(predicate);
      if (matches.length === 0) return null;
      const chosen =
        matches.find((d) => d.status === 'pending_verification') ??
        matches.find((d) => d.status === 'verified') ??
        matches[0];
      return {
        id: chosen.id,
        donationCode: chosen.donationCode,
        amountPaise: chosen.amountPaise,
        utrNumber: chosen.utrNumber,
        status: chosen.status,
        purpose: chosen.purpose,
      };
    };

    const partnershipRows = ngoEnquiriesRes.rows.filter((row) => /^partnership application/i.test(String(row.subject ?? '')));
    const generalEnquiryRows = ngoEnquiriesRes.rows.filter((row) => !/^partnership application/i.test(String(row.subject ?? '')));

    const questionCounts = {
      draft: 0,
      in_review: 0,
      approved: 0,
      rejected: 0,
      total: 0,
    };
    for (const row of questionSummaryRes.rows) {
      const status = String(row.moderation_status);
      const count = Number(row.n ?? 0);
      questionCounts.total += count;
      if (status === 'draft' || status === 'in_review' || status === 'approved' || status === 'rejected') {
        questionCounts[status] = count;
      }
    }

    response.set('Cache-Control', 'no-store').json({
      institute: {
        id: String(u.id),
        loginId: String(u.login_id),
        displayName: String(u.display_name),
        contactEmail: u.contact_email ? String(u.contact_email) : null,
        registrationNumber: u.registration_number ? String(u.registration_number) : null,
        registeredAddress: u.registered_address ? String(u.registered_address) : null,
        website: u.website ? String(u.website) : null,
        accountStatus: String(u.account_status),
        createdAt: iso(u.created_at),
        instituteCode: idn?.institute_code ? String(idn.institute_code) : null,
        organizationTypeCode: orgCode,
        siteTemplate,
        isNgo,
        verificationStatus: v?.verification_status ? String(v.verification_status) : 'unverified',
        suspendedAt: iso(v?.suspended_at),
        suspensionReason: v?.suspension_reason ? String(v.suspension_reason) : '',
      },
      website: w
        ? {
            slug: w.slug ? String(w.slug) : null,
            requestedSlug: w.requested_slug ? String(w.requested_slug) : null,
            status: String(w.status),
            publishStatus: w.publish_status ? String(w.publish_status) : String(w.status),
            siteTemplate: String(w.site_template ?? siteTemplate),
            title: String(w.title ?? ''),
            tagline: String(w.tagline ?? ''),
            about: String(w.about ?? ''),
            customDomain: w.custom_domain ? String(w.custom_domain) : null,
            customDomainStatus: String(w.custom_domain_status ?? 'none'),
            brandingRemoved: Boolean(w.branding_removed),
            brandingRemovalStatus: String(w.branding_removal_status ?? 'none'),
            statusReason: String(w.status_reason ?? ''),
            activatedAt: iso(w.activated_at),
            updatedAt: iso(w.updated_at),
            contentUpdatedAt: iso(wc?.updated_at),
            logoMediaId,
            portalControls,
          }
        : null,
      exams: examsRes.rows.map((row) => ({
        id: String(row.id),
        examCode: String(row.exam_code),
        title: String(row.title),
        category: String(row.category),
        mode: String(row.mode),
        eligibility: String(row.eligibility ?? ''),
        appOpenDate: day(row.app_open_date),
        appCloseDate: day(row.app_close_date),
        examDate: day(row.exam_date),
        examTime: String(row.exam_time ?? ''),
        durationMinutes: Number(row.duration_minutes ?? 0),
        feePaise: Number(row.fee_paise ?? 0),
        lifecycleStatus: String(row.lifecycle_status),
        statusReason: String(row.status_reason ?? ''),
        createdAt: iso(row.created_at),
      })),
      examApplications: examApplicationsRes.rows.map((row) => ({
        id: String(row.id),
        applicationNumber: String(row.application_number),
        examCode: String(row.exam_code),
        examTitle: String(row.exam_title ?? row.exam_code),
        candidateName: String(row.candidate_name),
        fatherName: String(row.father_name ?? ''),
        dateOfBirth: day(row.date_of_birth),
        gender: String(row.gender ?? ''),
        category: String(row.category ?? ''),
        email: String(row.email ?? ''),
        phone: String(row.phone ?? ''),
        firstCityPreference: String(row.first_city_preference ?? ''),
        secondCityPreference: String(row.second_city_preference ?? ''),
        languageMedium: String(row.language_medium ?? 'English'),
        couponCode: row.coupon_code ? String(row.coupon_code) : null,
        feeStatus: String(row.fee_status ?? 'standard'),
        feePayablePaise: Number(row.fee_payable_paise ?? 0),
        paymentReference: row.payment_reference ? String(row.payment_reference) : null,
        utrNumber: row.payment_reference ? String(row.payment_reference).replace(/^ELTNOY-APP-|^ELTNOY-NGO-EXAM-|^APP-UPI-/i, '') : null,
        commissionPaise: Number(row.commission_paise ?? 0),
        clientNetPaise: Number(row.client_net_paise ?? 0),
        status: String(row.status),
        admitCardPublished: Boolean(row.admit_card_published),
        createdAt: iso(row.created_at),
      })),
      forms: formsRes.rows.map((row) => ({
        id: String(row.id),
        formType: String(row.form_type),
        title: String(row.title),
        description: String(row.description ?? ''),
        eligibility: String(row.eligibility ?? ''),
        applicationDeadline: day(row.application_deadline),
        externalUrl: row.external_url ? String(row.external_url) : null,
        status: String(row.status),
        reviewedAt: iso(row.reviewed_at),
        createdAt: iso(row.created_at),
      })),
      papers: {
        questionCounts,
        sectionPapers: sectionPapersRes.rows.map((row) => ({
          id: String(row.id),
          examId: row.exam_id ? String(row.exam_id) : null,
          title: String(row.title),
          durationMinutes: Number(row.duration_minutes ?? 0),
          status: String(row.status),
          version: Number(row.version ?? 1),
          finalizedAt: iso(row.finalized_at),
          updatedAt: iso(row.updated_at),
        })),
        paperVersions: paperVersionsRes.rows.map((row) => ({
          id: String(row.id),
          tenderId: String(row.tender_id),
          version: Number(row.version ?? 1),
          title: String(row.title),
          questionCount: Number(row.question_count ?? 0),
          totalMarks: Number(row.total_marks ?? 0),
          durationMinutes: Number(row.duration_minutes ?? 0),
          status: String(row.status),
          finalizedAt: iso(row.finalized_at),
          createdAt: iso(row.created_at),
        })),
        questionSets: questionSetsRes.rows.map((row) => ({
          id: String(row.id),
          name: String(row.name),
          description: String(row.description ?? ''),
          status: String(row.status),
          updatedAt: iso(row.updated_at),
        })),
      },
      wallet: {
        totalCreditsPaise,
        totalDebitsPaise,
        balancePaise,
        reservedPaise,
        availablePaise: Math.max(0, balancePaise - reservedPaise),
        entries,
        withdrawals,
      },
      ngo: {
        isNgo,
        donationsTotalPaise,
        donationsCount: verifiedDonations.length,
        pendingDonationsCount,
        pendingDonationsPaise,
        activitySummary: {
          liveMeetsCount: Number(ngoLiveMeetsRes.rows[0]?.total ?? 0),
          campaignsCount: Number(ngoCampaignsRes.rows[0]?.total ?? 0),
          etestsCount: Number(ngoETestsRes.rows[0]?.total ?? 0),
        },
        donationSubmissions,
        donations: verifiedDonations,
        students: studentsRes.rows.map((row) => {
          const code = String(row.student_code).toLowerCase();
          const email = row.contact_email ? String(row.contact_email).toLowerCase() : '';
          return {
            userId: String(row.user_id),
            studentCode: String(row.student_code),
            displayName: String(row.display_name),
            contactEmail: row.contact_email ? String(row.contact_email) : null,
            loginId: String(row.login_id),
            city: String(row.city ?? ''),
            state: String(row.state ?? ''),
            classOrCourse: String(row.class_or_course ?? ''),
            verificationStatus: String(row.verification_status),
            payment: pickPayment(
              (d) =>
                d.purpose.toLowerCase().includes(code) ||
                d.donorName.toLowerCase().includes(code) ||
                (Boolean(email) && d.donorEmail.toLowerCase() === email && /student|scholarship|registration/i.test(d.purpose)),
            ),
            createdAt: iso(row.created_at),
          };
        }),
        volunteers: volunteersRes.rows.map((row) => {
          const code = String(row.volunteer_code).toLowerCase();
          const email = row.contact_email ? String(row.contact_email).toLowerCase() : '';
          const uid = String(row.user_id);
          const agg = volunteerAssignmentsAggRes.rows.find((a) => String(a.volunteer_user_id) === uid);
          return {
            userId: uid,
            volunteerCode: String(row.volunteer_code),
            displayName: String(row.display_name),
            contactEmail: row.contact_email ? String(row.contact_email) : null,
            loginId: String(row.login_id),
            city: String(row.city ?? ''),
            state: String(row.state ?? ''),
            occupation: String(row.occupation ?? ''),
            availability: String(row.availability ?? ''),
            verificationStatus: String(row.verification_status),
            assignmentsCount: Number(agg?.assignments_count ?? 0),
            totalHoursLogged: Number(agg?.total_hours_logged ?? 0),
            payment: pickPayment(
              (d) =>
                d.purpose.toLowerCase().includes(code) ||
                d.donorName.toLowerCase().includes(code) ||
                (Boolean(email) && d.donorEmail.toLowerCase() === email && /volunteer/i.test(d.purpose)),
            ),
            createdAt: iso(row.created_at),
          };
        }),
        staff: ngoStaffRes.rows.map((row) => ({
          id: String(row.id),
          staffCode: String(row.staff_code),
          username: String(row.username),
          fullName: String(row.full_name),
          email: String(row.email),
          mobile: String(row.mobile ?? ''),
          designation: String(row.designation ?? ''),
          department: String(row.department ?? ''),
          location: String(row.location ?? ''),
          roleLabel: String(row.role_label ?? 'staff'),
          status: String(row.status),
          statusReason: String(row.status_reason ?? ''),
          lastLoginAt: iso(row.last_login_at),
          loginCount: Number(row.login_count ?? 0),
          reportsCount: Number(row.reports_count ?? 0),
          approvedAt: iso(row.approved_at),
          createdAt: iso(row.created_at),
        })),
        staffReports: ngoStaffReportsRes.rows.map((row) => ({
          id: String(row.id),
          staffId: String(row.staff_id),
          staffName: String(row.staff_name ?? ''),
          staffCode: String(row.staff_code ?? ''),
          designation: String(row.designation ?? ''),
          title: String(row.title),
          category: String(row.category),
          summary: String(row.summary),
          location: String(row.location ?? ''),
          beneficiariesCount: Number(row.beneficiaries_count ?? 0),
          status: String(row.status),
          reviewNotes: String(row.review_notes ?? ''),
          createdAt: iso(row.created_at),
          updatedAt: iso(row.updated_at),
        })),
        ngoSubscriptionPackages: ngoPackagesRes.rows.map((row) => ({
          id: String(row.id),
          code: String(row.code),
          name: String(row.name),
          validityYears: Number(row.validity_years),
          validityMonths: row.validity_months ? Number(row.validity_months) : null,
          baseFeePaise: Number(row.base_fee_paise),
          setupFeePaise: Number(row.setup_fee_paise ?? 0),
          badgeText: row.badge_text ? String(row.badge_text) : null,
          benefitHighlight: row.benefit_highlight ? String(row.benefit_highlight) : null,
          futureServiceDiscountPercent: Number(row.future_service_discount_percent ?? 0),
        })),
        partnerships: partnershipRows.map((row) => {
          const email = String(row.email ?? '').toLowerCase();
          const mobile = String(row.mobile ?? '').trim();
          return {
            id: String(row.id),
            fullName: String(row.full_name),
            mobile: String(row.mobile),
            email: String(row.email),
            subject: String(row.subject),
            message: String(row.message),
            status: String(row.status),
            payment: pickPayment(
              (d) =>
                /partnership/i.test(d.purpose) &&
                ((Boolean(email) && d.donorEmail.toLowerCase() === email) || (Boolean(mobile) && d.donorMobile.trim() === mobile)),
            ),
            createdAt: iso(row.created_at),
          };
        }),
        memberships: membershipsRes.rows.map((row) => ({
          id: String(row.id),
          membershipCode: String(row.membership_code),
          category: String(row.category),
          applicantName: String(row.applicant_name),
          mobile: String(row.mobile),
          email: String(row.email),
          status: String(row.status),
          feePaise: Number(row.fee_paise ?? 0),
          utrNumber: row.utr_number ? String(row.utr_number) : null,
          createdAt: iso(row.created_at),
        })),
        applications: ngoAppsRes.rows.map((row) => ({
          id: String(row.id),
          applicationCode: String(row.application_code),
          programType: String(row.program_type),
          subCategory: String(row.sub_category ?? ''),
          applicantName: String(row.applicant_name),
          applicantEmail: row.applicant_email ? String(row.applicant_email) : null,
          applicantMobile: String(row.applicant_mobile ?? ''),
          formData: row.form_data && typeof row.form_data === 'object' ? (row.form_data as Record<string, unknown>) : {},
          reviewNotes: String(row.review_notes ?? ''),
          status: String(row.status),
          feePaise: Number(row.fee_paise ?? 0),
          utrNumber: row.utr_number ? String(row.utr_number) : null,
          commissionPaise: Number(row.commission_paise ?? 0),
          examConductFeePaise: Number(row.exam_conduct_fee_paise ?? 0),
          totalEltnoyCreditPaise: Number(row.total_eltnoy_credit_paise ?? 0),
          clientNetPaise: Number(row.client_net_paise ?? 0),
          createdAt: iso(row.created_at),
        })),
        enquiries: generalEnquiryRows.map((row) => ({
          id: String(row.id),
          fullName: String(row.full_name),
          mobile: String(row.mobile),
          email: String(row.email),
          subject: String(row.subject),
          message: String(row.message),
          status: String(row.status),
          createdAt: iso(row.created_at),
        })),
      },
      notices: noticesRes.rows.map((row) => ({
        id: String(row.id),
        title: String(row.title),
        body: String(row.body ?? ''),
        linkUrl: String(row.link_url ?? ''),
        isPublished: Boolean(row.is_published),
        publishedAt: iso(row.published_at),
        createdAt: iso(row.created_at),
        updatedAt: iso(row.updated_at),
      })),
    });
  }));

  /**
   * POST /api/admin/ngo-donations/:id/decision
   * Super Admin verifies or rejects a pending NGO donation.
   * Only when verified does the donation amount get credited to `institute_wallet_entries`.
   */
  router.post('/admin/ngo-donations/:id/decision', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const donationId = String(request.params.id ?? '');
    if (!UUID_RE.test(donationId)) {
      response.status(404).json({ error: 'Donation record not found.' });
      return;
    }
    const parsed = donationDecisionSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid decision payload.' });
      return;
    }
    const superAdminId = (request as AuthenticatedRequest).user!.id;
    const { decision, reviewNotes } = parsed.data;
    const client = await database.connect();
    try {
      await client.query('BEGIN');
      const locked = await client.query(
        `SELECT id, donation_code, institute_id, donor_name, donor_mobile, purpose, amount_paise, utr_number, payment_gateway, status
           FROM ngo_donations
          WHERE id = $1
          FOR UPDATE`,
        [donationId],
      );
      const donation = locked.rows[0];
      if (!donation) {
        await client.query('ROLLBACK');
        response.status(404).json({ error: 'Donation record not found.' });
        return;
      }
      if (String(donation.status) !== 'pending_verification') {
        await client.query('ROLLBACK');
        response.status(409).json({ error: `This donation is already ${String(donation.status).replace(/_/g, ' ')}.` });
        return;
      }
      if (decision === 'verify' && String(donation.payment_gateway || '').toLowerCase() === 'razorpay') {
        await client.query('ROLLBACK');
        response.status(409).json({ error: 'Unpaid Razorpay checkout orders cannot be manually verified; they settle automatically via Razorpay signature/webhook.' });
        return;
      }

      if (decision === 'verify') {
        const walletEntryId = randomUUID();
        const utr = String(donation.utr_number);
        const paymentReference = `NGO-DON-${utr}`;
        const mobileSuffix = donation.donor_mobile ? ` (${String(donation.donor_mobile)})` : '';
        const description = `Verified NGO Donation (${String(donation.purpose)}) by ${String(donation.donor_name)}${mobileSuffix} — UTR ${utr}`.slice(0, 295);
        const insertedWallet = await client.query(
          `INSERT INTO institute_wallet_entries
           (id, institute_id, entry_type, amount_paise, description, payment_reference, created_by)
           VALUES ($1, $2, 'credit', $3, $4, $5, $6)
           ON CONFLICT (payment_reference) DO NOTHING
           RETURNING id`,
          [walletEntryId, donation.institute_id, donation.amount_paise, description, paymentReference, superAdminId],
        );
        if (!insertedWallet.rows[0]) {
          await client.query('ROLLBACK');
          response.status(409).json({ error: 'This UTR payment reference has already been credited to a wallet.' });
          return;
        }
        const { rows: updatedRows } = await client.query(
          `UPDATE ngo_donations
              SET status = 'verified',
                  wallet_entry_id = $2,
                  verified_by = $3,
                  verified_at = now(),
                  review_notes = $4,
                  updated_at = now()
            WHERE id = $1
            RETURNING id, donation_code, status, amount_paise, utr_number, wallet_entry_id, verified_at, review_notes`,
          [donationId, walletEntryId, superAdminId, reviewNotes],
        );
        await recordAuditEvent(client as Parameters<typeof recordAuditEvent>[0], {
          action: 'wallet.credited',
          actor: auditActor(request),
          organizationId: String(donation.institute_id),
          resourceId: walletEntryId,
          metadata: {
            amount_paise: Number(donation.amount_paise),
            payment_reference: paymentReference,
            donation_code: String(donation.donation_code),
          },
        });
        await client.query('COMMIT');
        response.json({
          donation: updatedRows[0],
          message: 'Donation verified and credited to the organization wallet.',
        });
        return;
      }

      const { rows: rejectedRows } = await client.query(
        `UPDATE ngo_donations
            SET status = 'rejected',
                verified_by = $2,
                verified_at = now(),
                review_notes = $3,
                updated_at = now()
          WHERE id = $1
          RETURNING id, donation_code, status, amount_paise, utr_number, verified_at, review_notes`,
        [donationId, superAdminId, reviewNotes],
      );
      await client.query('COMMIT');
      response.json({
        donation: rejectedRows[0],
        message: 'Donation rejected. Wallet was not credited.',
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }));

  /**
   * PATCH /api/admin/ngo-applications/:id
   * Super Admin approves or rejects an NGO scholarship / free-education / job application directly from 360° Hub.
   */
  router.patch('/admin/ngo-applications/:id', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const appId = String(request.params.id ?? '');
    if (!UUID_RE.test(appId)) {
      response.status(404).json({ error: 'NGO application not found.' });
      return;
    }
    const parsed = z.object({
      status: z.enum(['submitted', 'under_review', 'approved', 'rejected']),
      reviewNotes: z.string().trim().max(500).optional().default(''),
    }).strict().safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: 'Invalid status.' });
      return;
    }
    const reviewerId = (request as AuthenticatedRequest).user!.id;
    const { rows } = await database.query(
      `UPDATE ngo_program_applications
          SET status = $2,
              review_notes = CASE WHEN $3 <> '' THEN $3 ELSE review_notes END,
              reviewed_by = $4,
              updated_at = now()
        WHERE id = $1
        RETURNING id, application_code, status, review_notes`,
      [appId, parsed.data.status, parsed.data.reviewNotes, reviewerId],
    );
    if (!rows[0]) {
      response.status(404).json({ error: 'NGO application not found.' });
      return;
    }
    response.json({ application: rows[0] });
  }));

  /**
   * PATCH /api/admin/ngo-students/:userId/verification
   * Super Admin approves payment & verifies (or rejects) an NGO student profile.
   */
  router.patch('/admin/ngo-students/:userId/verification', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const studentUserId = String(request.params.userId ?? '');
    if (!INSTITUTE_ID_RE.test(studentUserId)) {
      response.status(404).json({ error: 'Student not found.' });
      return;
    }
    const parsed = z.object({
      verificationStatus: z.enum(['pending', 'verified', 'rejected']),
      donationId: z.string().uuid().optional(),
      reviewNotes: z.string().trim().max(500).optional().default(''),
    }).strict().safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: 'Invalid verification status.' });
      return;
    }
    const superAdminId = (request as AuthenticatedRequest).user!.id;
    const client = await database.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `UPDATE student_profiles sp
            SET verification_status = $2, updated_at = now()
           FROM users u
          WHERE sp.user_id = $1 AND u.id = sp.user_id
          RETURNING sp.user_id, sp.institute_id, sp.student_code, sp.verification_status, sp.updated_at, u.contact_email`,
        [studentUserId, parsed.data.verificationStatus],
      );
      if (!rows[0]) {
        await client.query('ROLLBACK');
        response.status(404).json({ error: 'Student profile not found.' });
        return;
      }
      let paymentResult: DonationSettlementResult | null = null;
      if (parsed.data.verificationStatus === 'verified' || parsed.data.verificationStatus === 'rejected') {
        let targetDonationId = parsed.data.donationId ?? null;
        if (!targetDonationId && rows[0].institute_id) {
          const matchRes = await client.query(
            `SELECT id FROM ngo_donations
              WHERE institute_id = $1
                AND status = 'pending_verification'
                AND COALESCE(payment_gateway, 'upi') <> 'razorpay'
                AND (
                  purpose ILIKE '%' || $2 || '%'
                  OR donor_name ILIKE '%' || $2 || '%'
                  OR ($3 <> '' AND LOWER(donor_email) = LOWER($3) AND purpose ~* '(student|scholarship|registration)')
                )
              ORDER BY created_at DESC
              LIMIT 1`,
            [rows[0].institute_id, String(rows[0].student_code), String(rows[0].contact_email ?? '')],
          );
          if (matchRes.rows[0]?.id) targetDonationId = String(matchRes.rows[0].id);
        }
        if (targetDonationId) {
          paymentResult = await settlePendingNgoDonationInTx(
            client,
            request,
            superAdminId,
            targetDonationId,
            rows[0].institute_id ? String(rows[0].institute_id) : null,
            parsed.data.verificationStatus === 'verified' ? 'verify' : 'reject',
            parsed.data.reviewNotes || `Student ${String(rows[0].student_code)} payment ${parsed.data.verificationStatus}`,
          );
          if (paymentResult.httpStatus) {
            await client.query('ROLLBACK');
            response.status(paymentResult.httpStatus).json({ error: paymentResult.error });
            return;
          }
        }
      }
      await recordAuditEvent(client as Parameters<typeof recordAuditEvent>[0], {
        action: 'ngo_student.verification_changed',
        actor: auditActor(request),
        organizationId: rows[0].institute_id ? String(rows[0].institute_id) : null,
        resourceId: studentUserId,
        metadata: {
          student_code: String(rows[0].student_code),
          new_status: parsed.data.verificationStatus,
          wallet_credited: Boolean(paymentResult?.walletCredited),
        },
      });
      await client.query('COMMIT');
      response.json({ student: rows[0], paymentResult });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }));

  /**
   * PATCH /api/admin/ngo-volunteers/:userId/verification
   * Super Admin approves payment & verifies (or rejects) an NGO volunteer profile.
   */
  router.patch('/admin/ngo-volunteers/:userId/verification', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const volunteerUserId = String(request.params.userId ?? '');
    if (!INSTITUTE_ID_RE.test(volunteerUserId)) {
      response.status(404).json({ error: 'Volunteer not found.' });
      return;
    }
    const parsed = z.object({
      verificationStatus: z.enum(['pending', 'verified', 'rejected']),
      donationId: z.string().uuid().optional(),
      reviewNotes: z.string().trim().max(500).optional().default(''),
    }).strict().safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: 'Invalid verification status.' });
      return;
    }
    const superAdminId = (request as AuthenticatedRequest).user!.id;
    const client = await database.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `UPDATE volunteer_profiles vp
            SET verification_status = $2, updated_at = now()
           FROM users u
          WHERE vp.user_id = $1 AND u.id = vp.user_id
          RETURNING vp.user_id, vp.institute_id, vp.volunteer_code, vp.verification_status, vp.updated_at, u.contact_email`,
        [volunteerUserId, parsed.data.verificationStatus],
      );
      if (!rows[0]) {
        await client.query('ROLLBACK');
        response.status(404).json({ error: 'Volunteer profile not found.' });
        return;
      }
      let paymentResult: DonationSettlementResult | null = null;
      if (parsed.data.verificationStatus === 'verified' || parsed.data.verificationStatus === 'rejected') {
        let targetDonationId = parsed.data.donationId ?? null;
        if (!targetDonationId && rows[0].institute_id) {
          const matchRes = await client.query(
            `SELECT id FROM ngo_donations
              WHERE institute_id = $1
                AND status = 'pending_verification'
                AND COALESCE(payment_gateway, 'upi') <> 'razorpay'
                AND (
                  purpose ILIKE '%' || $2 || '%'
                  OR donor_name ILIKE '%' || $2 || '%'
                  OR ($3 <> '' AND LOWER(donor_email) = LOWER($3) AND purpose ILIKE '%volunteer%')
                )
              ORDER BY created_at DESC
              LIMIT 1`,
            [rows[0].institute_id, String(rows[0].volunteer_code), String(rows[0].contact_email ?? '')],
          );
          if (matchRes.rows[0]?.id) targetDonationId = String(matchRes.rows[0].id);
        }
        if (targetDonationId) {
          paymentResult = await settlePendingNgoDonationInTx(
            client,
            request,
            superAdminId,
            targetDonationId,
            rows[0].institute_id ? String(rows[0].institute_id) : null,
            parsed.data.verificationStatus === 'verified' ? 'verify' : 'reject',
            parsed.data.reviewNotes || `Volunteer ${String(rows[0].volunteer_code)} payment ${parsed.data.verificationStatus}`,
          );
          if (paymentResult.httpStatus) {
            await client.query('ROLLBACK');
            response.status(paymentResult.httpStatus).json({ error: paymentResult.error });
            return;
          }
        }
      }
      await recordAuditEvent(client as Parameters<typeof recordAuditEvent>[0], {
        action: 'ngo_volunteer.verification_changed',
        actor: auditActor(request),
        organizationId: rows[0].institute_id ? String(rows[0].institute_id) : null,
        resourceId: volunteerUserId,
        metadata: {
          volunteer_code: String(rows[0].volunteer_code),
          new_status: parsed.data.verificationStatus,
          wallet_credited: Boolean(paymentResult?.walletCredited),
        },
      });
      await client.query('COMMIT');
      response.json({ volunteer: rows[0], paymentResult });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }));

  /**
   * PATCH /api/admin/ngo-enquiries/:id/approve-payment
   * Super Admin approves or rejects a Partnership Application's payment.
   * Credits the linked ₹5,000 UTR to the institute wallet and unlocks it in the Institute's final Partnership List.
   */
  router.patch('/admin/ngo-enquiries/:id/approve-payment', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const enquiryId = String(request.params.id ?? '');
    if (!UUID_RE.test(enquiryId)) {
      response.status(404).json({ error: 'Partnership application not found.' });
      return;
    }
    const parsed = z.object({
      decision: z.enum(['approve', 'reject']),
      donationId: z.string().uuid().optional(),
      reviewNotes: z.string().trim().max(500).optional().default(''),
    }).strict().safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: 'Invalid partnership payment decision.' });
      return;
    }
    const superAdminId = (request as AuthenticatedRequest).user!.id;
    const client = await database.connect();
    try {
      await client.query('BEGIN');
      const locked = await client.query(
        `SELECT id, institute_id, full_name, mobile, email, subject, status
           FROM ngo_contact_enquiries
          WHERE id = $1
          FOR UPDATE`,
        [enquiryId],
      );
      const enq = locked.rows[0];
      if (!enq) {
        await client.query('ROLLBACK');
        response.status(404).json({ error: 'Partnership application not found.' });
        return;
      }
      if (String(enq.status) === 'resolved' || String(enq.status) === 'closed') {
        await client.query('ROLLBACK');
        response.status(409).json({ error: `Partnership application is already ${String(enq.status)}.` });
        return;
      }
      let targetDonationId = parsed.data.donationId ?? null;
      if (!targetDonationId && enq.institute_id) {
        const matchRes = await client.query(
          `SELECT id FROM ngo_donations
            WHERE institute_id = $1
              AND status = 'pending_verification'
              AND COALESCE(payment_gateway, 'upi') <> 'razorpay'
              AND purpose ILIKE '%partnership%'
              AND (
                ($2 <> '' AND LOWER(donor_email) = LOWER($2))
                OR ($3 <> '' AND donor_mobile = $3)
              )
            ORDER BY created_at DESC
            LIMIT 1`,
          [enq.institute_id, String(enq.email ?? ''), String(enq.mobile ?? '')],
        );
        if (matchRes.rows[0]?.id) targetDonationId = String(matchRes.rows[0].id);
      }
      let paymentResult: DonationSettlementResult | null = null;
      if (targetDonationId) {
        paymentResult = await settlePendingNgoDonationInTx(
          client,
          request,
          superAdminId,
          targetDonationId,
          enq.institute_id ? String(enq.institute_id) : null,
          parsed.data.decision === 'approve' ? 'verify' : 'reject',
          parsed.data.reviewNotes || `Partnership payment ${parsed.data.decision}d`,
        );
        if (paymentResult.httpStatus) {
          await client.query('ROLLBACK');
          response.status(paymentResult.httpStatus).json({ error: paymentResult.error });
          return;
        }
      }
      const nextStatus = parsed.data.decision === 'approve' ? 'resolved' : 'closed';
      const noteText =
        parsed.data.reviewNotes ||
        (parsed.data.decision === 'approve' ? 'Payment approved by Super Admin' : 'Payment rejected by Super Admin');
      const { rows: updatedRows } = await client.query(
        `UPDATE ngo_contact_enquiries
            SET status = $2,
                admin_notes = $3,
                updated_at = now()
          WHERE id = $1
          RETURNING id, institute_id, full_name, email, mobile, subject, status, admin_notes, updated_at`,
        [enquiryId, nextStatus, noteText],
      );
      await recordAuditEvent(client as Parameters<typeof recordAuditEvent>[0], {
        action: 'ngo_partnership.payment_reviewed',
        actor: auditActor(request),
        organizationId: enq.institute_id ? String(enq.institute_id) : null,
        resourceId: enquiryId,
        metadata: {
          decision: parsed.data.decision,
          wallet_credited: Boolean(paymentResult?.walletCredited),
          utr_number: paymentResult?.utrNumber ?? null,
        },
      });
      await client.query('COMMIT');
      response.json({
        partnership: updatedRows[0],
        paymentResult,
        message:
          parsed.data.decision === 'approve'
            ? 'Partnership payment approved, wallet credited, and added to institute final list.'
            : 'Partnership payment rejected.',
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }));

  /**
   * GET /api/admin/eltnoy-wallet
   * Super Admin ELTNOY Platform Commission Wallet: aggregates all platform commissions
   * (e.g., 7% = ₹28 + ₹100 exam conduct fee = ₹128 per ₹400 NGO scholarship form, plus exam platform fees).
   */
  router.get('/admin/eltnoy-wallet', ...SUPER_ADMIN, asyncRoute(async (_request, response) => {
    const [summaryRes, byInstituteRes, entriesRes] = await Promise.all([
      safeQuery(
        database,
        `SELECT
           COUNT(*)::int AS total_transactions,
           COALESCE(SUM(gross_fee_paise), 0)::bigint AS total_gross_paise,
           COALESCE(SUM(commission_paise), 0)::bigint AS total_commission_paise,
           COALESCE(SUM(exam_conduct_fee_paise), 0)::bigint AS total_exam_conduct_paise,
           COALESCE(SUM(total_eltnoy_credit_paise), 0)::bigint AS total_eltnoy_balance_paise,
           COALESCE(SUM(client_net_paise), 0)::bigint AS total_client_net_paise
         FROM eltnoy_platform_wallet_entries`,
      ),
      safeQuery(
        database,
        `SELECT
           e.institute_id,
           COALESCE(u.display_name, 'Platform / Unassigned') AS institute_name,
           COALESCE(idn.institute_code, u.login_id, '') AS institute_code,
           COUNT(*)::int AS transactions_count,
           COALESCE(SUM(e.gross_fee_paise), 0)::bigint AS gross_fee_paise,
           COALESCE(SUM(e.commission_paise), 0)::bigint AS commission_paise,
           COALESCE(SUM(e.exam_conduct_fee_paise), 0)::bigint AS exam_conduct_fee_paise,
           COALESCE(SUM(e.total_eltnoy_credit_paise), 0)::bigint AS total_eltnoy_credit_paise,
           COALESCE(SUM(e.client_net_paise), 0)::bigint AS client_net_paise
         FROM eltnoy_platform_wallet_entries e
         LEFT JOIN users u ON u.id = e.institute_id
         LEFT JOIN institute_identifiers idn ON idn.institute_id = e.institute_id
         GROUP BY e.institute_id, u.display_name, idn.institute_code, u.login_id
         ORDER BY total_eltnoy_credit_paise DESC
         LIMIT 200`,
      ),
      safeQuery(
        database,
        `SELECT
           e.id, e.institute_id, COALESCE(u.display_name, 'Platform') AS institute_name,
           COALESCE(idn.institute_code, u.login_id, '') AS institute_code,
           e.source_type, e.application_code, e.exam_or_scheme, e.candidate_name,
           e.gross_fee_paise, e.commission_bps, e.commission_paise, e.exam_conduct_fee_paise,
           e.total_eltnoy_credit_paise, e.client_net_paise, e.payment_reference, e.description, e.created_at
         FROM eltnoy_platform_wallet_entries e
         LEFT JOIN users u ON u.id = e.institute_id
         LEFT JOIN institute_identifiers idn ON idn.institute_id = e.institute_id
         ORDER BY e.created_at DESC
         LIMIT 300`,
      ),
    ]);

    const s = summaryRes.rows[0] ?? {};
    response.set('Cache-Control', 'no-store').json({
      summary: {
        totalTransactions: Number(s.total_transactions ?? 0),
        totalGrossCollectedPaise: Number(s.total_gross_paise ?? 0),
        totalCommissionPaise: Number(s.total_commission_paise ?? 0),
        totalExamConductPaise: Number(s.total_exam_conduct_paise ?? 0),
        totalEltnoyBalancePaise: Number(s.total_eltnoy_balance_paise ?? 0),
        totalClientNetPaise: Number(s.total_client_net_paise ?? 0),
      },
      byInstitute: byInstituteRes.rows.map((r) => ({
        instituteId: r.institute_id ? String(r.institute_id) : null,
        instituteName: String(r.institute_name),
        instituteCode: String(r.institute_code || ''),
        transactionsCount: Number(r.transactions_count ?? 0),
        grossFeePaise: Number(r.gross_fee_paise ?? 0),
        commissionPaise: Number(r.commission_paise ?? 0),
        examConductFeePaise: Number(r.exam_conduct_fee_paise ?? 0),
        totalEltnoyCreditPaise: Number(r.total_eltnoy_credit_paise ?? 0),
        clientNetPaise: Number(r.client_net_paise ?? 0),
      })),
      entries: entriesRes.rows.map((r) => ({
        id: String(r.id),
        instituteId: r.institute_id ? String(r.institute_id) : null,
        instituteName: String(r.institute_name),
        instituteCode: String(r.institute_code || ''),
        sourceType: String(r.source_type),
        applicationCode: String(r.application_code || ''),
        examOrScheme: String(r.exam_or_scheme || ''),
        candidateName: String(r.candidate_name || ''),
        grossFeePaise: Number(r.gross_fee_paise ?? 0),
        commissionBps: Number(r.commission_bps ?? 700),
        commissionPaise: Number(r.commission_paise ?? 0),
        examConductFeePaise: Number(r.exam_conduct_fee_paise ?? 0),
        totalEltnoyCreditPaise: Number(r.total_eltnoy_credit_paise ?? 0),
        clientNetPaise: Number(r.client_net_paise ?? 0),
        paymentReference: r.payment_reference ? String(r.payment_reference) : null,
        description: String(r.description || ''),
        createdAt: iso(r.created_at),
      })),
    });
  }));

  // ---------------------------------------------------------------------------
  // Super Admin: NGO Staff & Volunteer Assignment Control
  // ---------------------------------------------------------------------------
  const superAdminCreateStaffSchema = z.object({
    fullName: z.string().trim().min(2).max(120),
    username: z.string().trim().min(3).max(60).regex(/^[a-z0-9._-]+$/i, 'Invalid username format.'),
    email: z.string().trim().email().max(160),
    mobile: z.string().trim().min(7).max(20),
    designation: z.string().trim().max(100).optional().default('Staff Member'),
    department: z.string().trim().max(100).optional().default('Operations'),
    location: z.string().trim().max(120).optional().default(''),
    roleLabel: z.enum(['staff', 'coordinator', 'manager', 'accountant']).optional().default('staff'),
    password: z.string().min(8).max(128),
  });

  router.post('/admin/institutes/:id/ngo-staff', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const instituteId = String(request.params.id || '');
    if (!INSTITUTE_ID_RE.test(instituteId)) {
      response.status(400).json({ error: 'Invalid institute ID.' });
      return;
    }
    const parsed = superAdminCreateStaffSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid staff details.' });
      return;
    }
    const instRes = await database.query(`SELECT id FROM users WHERE id = $1 AND role = 'center' LIMIT 1`, [instituteId]);
    if (!instRes.rows[0]) {
      response.status(404).json({ error: 'Institute not found.' });
      return;
    }
    const d = parsed.data;
    const dup = await database.query(
      `SELECT id FROM ngo_staff_members WHERE institute_id = $1 AND (lower(username) = lower($2) OR lower(email) = lower($3)) LIMIT 1`,
      [instituteId, d.username, d.email],
    );
    if (dup.rows.length > 0) {
      response.status(409).json({ error: 'Staff username or email already exists for this NGO.' });
      return;
    }
    const staffId = randomUUID();
    const year = new Date().getUTCFullYear();
    const staffCode = `STF-${year}-${randomBytes(3).toString('hex').toUpperCase()}`;
    const passwordHash = await bcrypt.hash(d.password, 10);
    const actorId = (request as AuthenticatedRequest).user!.id;
    let insertedRow: Row;
    try {
      const { rows } = await database.query(
        `INSERT INTO ngo_staff_members (
           id, staff_code, institute_id, username, full_name, email, mobile,
           designation, department, location, role_label, password_hash, status, approved_by, approved_at
         ) VALUES ($1, $2, $3, lower($4), $5, lower($6), $7, $8, $9, $10, $11, $12, 'active', $13, now())
         RETURNING id, staff_code, username, full_name, email, mobile, designation, department, location, role_label, status, created_at`,
        [
          staffId, staffCode, instituteId, d.username, d.fullName, d.email, d.mobile,
          d.designation, d.department, d.location, d.roleLabel, passwordHash, actorId,
        ],
      );
      insertedRow = rows[0];
    } catch (error) {
      if (typeof error === 'object' && error !== null && (error as { code?: string }).code === '23505') {
        response.status(409).json({ error: 'Staff username or email already exists for this NGO.' });
        return;
      }
      throw error;
    }
    await recordAuditEvent(database as Parameters<typeof recordAuditEvent>[0], {
      actor: auditActor(request),
      action: 'ngo_staff.created',
      organizationId: instituteId,
      resourceId: staffId,
      metadata: { staff_code: staffCode, role_label: d.roleLabel },
    });
    response.status(201).json({ staff: insertedRow });
  }));

  const superAdminStaffStatusSchema = z.object({
    status: z.enum(['pending', 'active', 'suspended']),
    statusReason: z.string().trim().max(300).optional().default(''),
  });

  router.patch('/admin/ngo-staff/:staffId/status', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const staffId = String(request.params.staffId || '');
    if (!UUID_RE.test(staffId)) {
      response.status(400).json({ error: 'Invalid staff ID.' });
      return;
    }
    const parsed = superAdminStaffStatusSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid status update.' });
      return;
    }
    const actorId = (request as AuthenticatedRequest).user!.id;
    const client = await database.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `UPDATE ngo_staff_members
         SET status = $2,
             status_reason = $3,
             approved_by = CASE WHEN $2 = 'active' THEN $4 ELSE approved_by END,
             approved_at = CASE WHEN $2 = 'active' THEN COALESCE(approved_at, now()) ELSE approved_at END,
             updated_at = now()
         WHERE id = $1
         RETURNING id, institute_id, staff_code, status, status_reason, approved_at`,
        [staffId, parsed.data.status, parsed.data.statusReason, actorId],
      );
      if (!rows[0]) {
        await client.query('ROLLBACK');
        response.status(404).json({ error: 'Staff member not found.' });
        return;
      }
      if (parsed.data.status !== 'active') {
        await client.query('UPDATE ngo_staff_sessions SET revoked_at = now() WHERE staff_id = $1 AND revoked_at IS NULL', [staffId]);
      }
      await recordAuditEvent(client as Parameters<typeof recordAuditEvent>[0], {
        actor: auditActor(request),
        action: 'ngo_staff.status_changed',
        organizationId: rows[0].institute_id ? String(rows[0].institute_id) : null,
        resourceId: staffId,
        metadata: { new_status: parsed.data.status },
      });
      await client.query('COMMIT');
      response.json({ staff: rows[0] });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }));

  const superAdminStaffReportReviewSchema = z.object({
    status: z.enum(['submitted', 'reviewed']).default('reviewed'),
    reviewNotes: z.string().trim().max(1000).optional().default(''),
  });

  router.patch('/admin/ngo-staff-reports/:reportId/review', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const reportId = String(request.params.reportId || '');
    if (!UUID_RE.test(reportId)) {
      response.status(400).json({ error: 'Invalid report ID.' });
      return;
    }
    const parsed = superAdminStaffReportReviewSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid review payload.' });
      return;
    }
    const actorId = (request as AuthenticatedRequest).user!.id;
    const { rows } = await database.query(
      `UPDATE ngo_staff_reports
       SET status = $2, review_notes = $3, reviewed_by = $4, updated_at = now()
       WHERE id = $1
       RETURNING id, status, review_notes, updated_at`,
      [reportId, parsed.data.status, parsed.data.reviewNotes, actorId],
    );
    if (!rows[0]) {
      response.status(404).json({ error: 'Staff report not found.' });
      return;
    }
    response.json({ report: rows[0] });
  }));

  const superAdminVolunteerAssignSchema = z.object({
    projectTitle: z.string().trim().min(2).max(180),
    roleTitle: z.string().trim().max(120).optional().default('Field Volunteer'),
    location: z.string().trim().max(160).optional().default(''),
  });

  router.post('/admin/ngo-volunteers/:userId/assignments', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const userId = String(request.params.userId || '');
    if (!INSTITUTE_ID_RE.test(userId)) {
      response.status(400).json({ error: 'Invalid volunteer user ID.' });
      return;
    }
    const parsed = superAdminVolunteerAssignSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid assignment payload.' });
      return;
    }
    const client = await database.connect();
    try {
      await client.query('BEGIN');
      const volRes = await client.query(
        `SELECT institute_id FROM volunteer_profiles WHERE user_id = $1 LIMIT 1`,
        [userId],
      );
      const instituteId = volRes.rows[0]?.institute_id ? String(volRes.rows[0].institute_id) : null;
      if (!instituteId) {
        await client.query('ROLLBACK');
        response.status(404).json({ error: 'Volunteer profile not found or not linked to an NGO.' });
        return;
      }
      const assignmentId = randomUUID();
      const { rows } = await client.query(
        `INSERT INTO ngo_volunteer_assignments (id, institute_id, volunteer_user_id, project_title, role_title, location, status)
         VALUES ($1, $2, $3, $4, $5, $6, 'assigned')
         RETURNING id, project_title, role_title, location, status, hours_logged, created_at`,
        [assignmentId, instituteId, userId, parsed.data.projectTitle, parsed.data.roleTitle, parsed.data.location],
      );
      await client.query(
        `INSERT INTO ngo_notifications (id, institute_id, user_id, title, body, category)
         VALUES ($1, $2, $3, $4, $5, 'assignment')`,
        [
          randomUUID(),
          instituteId,
          userId,
          `New Assignment: ${parsed.data.projectTitle}`,
          `You have been assigned as ${parsed.data.roleTitle}${parsed.data.location ? ` at ${parsed.data.location}` : ''}.`,
        ],
      );
      await client.query('COMMIT');
      response.status(201).json({ assignment: rows[0] });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }));

  const superAdminAssignNgoSubSchema = z.object({
    packageId: z.string().trim().min(2).max(64),
  });

  router.post('/admin/institutes/:id/ngo-subscription', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const instituteId = String(request.params.id || '');
    if (!INSTITUTE_ID_RE.test(instituteId)) {
      response.status(400).json({ error: 'Invalid institute ID.' });
      return;
    }
    const parsed = superAdminAssignNgoSubSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid subscription package.' });
      return;
    }
    const actorId = (request as AuthenticatedRequest).user!.id;
    const client = await database.connect();
    try {
      await client.query('BEGIN');
      const [instRes, pkgRes, existingSubRes] = await Promise.all([
        client.query(`SELECT id FROM users WHERE id = $1 AND role = 'center' LIMIT 1`, [instituteId]),
        client.query(`SELECT * FROM subscription_packages WHERE (id = $1 OR code = $1) AND is_active = TRUE LIMIT 1`, [parsed.data.packageId]),
        client.query(`SELECT * FROM institute_subscriptions WHERE institute_id = $1 FOR UPDATE`, [instituteId]),
      ]);
      if (!instRes.rows[0]) {
        await client.query('ROLLBACK');
        response.status(404).json({ error: 'Institute not found.' });
        return;
      }
      const pkg = pkgRes.rows[0];
      if (!pkg) {
        await client.query('ROLLBACK');
        response.status(404).json({ error: 'Subscription package not found.' });
        return;
      }
      const existingSub = existingSubRes.rows[0];
      const now = new Date();
      const validityYears = Number(pkg.validity_years || 1);
      const validityMonths = pkg.validity_months ? Number(pkg.validity_months) : null;
      const previousExpires = existingSub?.expires_at ? new Date(String(existingSub.expires_at)) : null;
      const isCurrentlyActive = Boolean(existingSub && String(existingSub.status) === 'active' && previousExpires && previousExpires.getTime() > now.getTime());
      const baseStart = isCurrentlyActive && previousExpires ? previousExpires : now;
      const newStartsAt = isCurrentlyActive && existingSub?.starts_at ? new Date(String(existingSub.starts_at)) : now;
      const expiresAt = new Date(baseStart.getTime());
      if (validityMonths && validityMonths > 0) {
        expiresAt.setUTCMonth(expiresAt.getUTCMonth() + validityMonths);
      } else {
        expiresAt.setUTCFullYear(expiresAt.getUTCFullYear() + validityYears);
      }
      const subId = existingSub ? String(existingSub.id) : randomUUID();
      const { rows } = await client.query(
        `INSERT INTO institute_subscriptions (
           id, institute_id, package_id, package_code, package_name, validity_years,
           status, starts_at, expires_at, verified_by, verified_at, future_service_discount_percent
         ) VALUES ($1, $2, $3, $4, $5, $6, 'active', $7, $8, $9, NOW(), $10)
         ON CONFLICT (institute_id) DO UPDATE SET
           package_id = EXCLUDED.package_id,
           package_code = EXCLUDED.package_code,
           package_name = EXCLUDED.package_name,
           validity_years = EXCLUDED.validity_years,
           status = 'active',
           starts_at = EXCLUDED.starts_at,
           expires_at = EXCLUDED.expires_at,
           verified_by = EXCLUDED.verified_by,
           verified_at = NOW(),
           future_service_discount_percent = EXCLUDED.future_service_discount_percent,
           updated_at = NOW()
         RETURNING id, package_code, package_name, status, starts_at, expires_at`,
        [
          subId,
          instituteId,
          String(pkg.id),
          String(pkg.code),
          String(pkg.name),
          validityYears,
          newStartsAt.toISOString(),
          expiresAt.toISOString(),
          actorId,
          Number(pkg.future_service_discount_percent ?? 0),
        ],
      );
      await client.query(
        `INSERT INTO institute_homepage_listings (
           id, institute_id, is_eligible, is_approved, is_visible, approved_by, approved_at, updated_by
         ) VALUES ($1,$2,TRUE,TRUE,TRUE,$3,NOW(),$3)
         ON CONFLICT (institute_id) DO UPDATE SET
           is_eligible = TRUE,
           updated_by = EXCLUDED.updated_by,
           updated_at = NOW()`,
        [randomUUID(), instituteId, actorId],
      );
      await client.query(
        `INSERT INTO payment_audit_logs (id, payment_id, institute_id, action, actor_id, actor_role, details)
         VALUES ($1,NULL,$2,'subscription_granted_by_admin',$3,'super_admin',$4::jsonb)`,
        [
          randomUUID(),
          instituteId,
          actorId,
          JSON.stringify({ packageCode: String(pkg.code), packageName: String(pkg.name), expiresAt: expiresAt.toISOString() }),
        ],
      );
      await recordAuditEvent(client as Parameters<typeof recordAuditEvent>[0], {
        action: 'subscription.payment_verified',
        actor: auditActor(request),
        organizationId: instituteId,
        resourceId: subId,
        metadata: {
          payment_ref: `ADMIN-GRANT-${subId.slice(0, 8).toUpperCase()}`,
          package_code: String(pkg.code),
          amount_paise: 0,
          validity_years: validityYears,
        },
      });
      await client.query('COMMIT');
      response.json({
        subscription: rows[0],
        message: `Activated ${String(pkg.name)} until ${expiresAt.toISOString().slice(0, 10)}.`,
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }));

  const adminWebsiteControlsSchema = z.object({
    displayName: z.string().trim().min(2, 'Institute name must be at least 2 characters.').max(160).optional(),
    registrationNumber: z.string().trim().max(80).optional(),
    portalControls: z.object({
      forms: z.object({
        scholarship: z.boolean(),
        freeEducation: z.boolean(),
        membership: z.boolean(),
        volunteer: z.boolean(),
        job: z.boolean(),
        internship: z.boolean(),
        partnership: z.boolean(),
        donation: z.boolean(),
      }),
      fees: z.object({
        scholarshipFeeInr: z.number().int().min(0).max(1_000_000).nullable().optional(),
        membershipFeeInr: z.number().int().min(0).max(1_000_000).nullable().optional(),
        volunteerFeeInr: z.number().int().min(0).max(1_000_000).nullable().optional(),
        partnershipFeeInr: z.number().int().min(0).max(1_000_000).nullable().optional(),
        collaborationFeeInr: z.number().int().min(0).max(1_000_000).nullable().optional(),
        jobFeeInr: z.number().int().min(0).max(1_000_000).nullable().optional(),
      }),
      limits: z.object({
        scholarship: z.object({
          maxApplications: z.number().int().min(1).max(1_000_000).nullable().optional(),
          deadline: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
          onePerApplicant: z.boolean().optional(),
        }).optional(),
        job: z.object({
          maxApplications: z.number().int().min(1).max(1_000_000).nullable().optional(),
          deadline: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
          onePerApplicant: z.boolean().optional(),
        }).optional(),
        freeEducation: z.object({
          maxApplications: z.number().int().min(1).max(1_000_000).nullable().optional(),
          deadline: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
          onePerApplicant: z.boolean().optional(),
        }).optional(),
      }).optional(),
      closedNotice: z.string().trim().max(400).optional(),
    }).optional(),
  });

  router.put('/admin/institutes/:id/website-controls', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const instituteId = String(request.params.id ?? '').trim();
    if (!INSTITUTE_ID_RE.test(instituteId)) {
      response.status(400).json({ error: 'Invalid institute ID.' });
      return;
    }
    const parsed = adminWebsiteControlsSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid website controls payload.' });
      return;
    }
    const { displayName, registrationNumber, portalControls } = parsed.data;
    const client = await database.connect();
    try {
      await client.query('BEGIN');
      const userRes = await client.query(
        `SELECT id, display_name, registration_number FROM users WHERE id = $1 AND role = 'center' FOR UPDATE`,
        [instituteId],
      );
      const instUser = userRes.rows[0];
      if (!instUser) {
        await client.query('ROLLBACK');
        response.status(404).json({ error: 'Institute not found.' });
        return;
      }

      const nextDisplayName = displayName ?? String(instUser.display_name ?? '');
      const nextRegNo = registrationNumber !== undefined ? registrationNumber : String(instUser.registration_number ?? '');
      if (displayName !== undefined || registrationNumber !== undefined) {
        await client.query(
          `UPDATE users
              SET display_name = $2,
                  registration_number = NULLIF($3, '')
            WHERE id = $1`,
          [instituteId, nextDisplayName, nextRegNo],
        );
      }

      const webRes = await client.query(
        `SELECT organization_type_code, title FROM institute_websites WHERE institute_id = $1 FOR UPDATE`,
        [instituteId],
      );
      const orgCode = (String(webRes.rows[0]?.organization_type_code || 'ET-001')) as OrgTypeCode;
      if (webRes.rows[0] && displayName !== undefined) {
        await client.query(
          `UPDATE institute_websites SET title = $2, version = version + 1, updated_at = NOW() WHERE institute_id = $1`,
          [instituteId, nextDisplayName],
        );
      }

      if (portalControls !== undefined || displayName !== undefined) {
        const wcRes = await client.query(
          `SELECT draft_json, published_json FROM website_content WHERE institute_id = $1 FOR UPDATE`,
          [instituteId],
        );
        const existingRaw = (wcRes.rows[0]?.published_json ?? wcRes.rows[0]?.draft_json ?? null) as Partial<BuilderContentPayload> | null;
        const basePayload: BuilderContentPayload = existingRaw
          ? { ...defaultBuilderContent(orgCode, nextDisplayName), ...existingRaw }
          : defaultBuilderContent(orgCode, nextDisplayName);
        const existingLimits = resolvePortalControls(basePayload).limits;
        const nextPayload: BuilderContentPayload = {
          ...basePayload,
          instituteName: nextDisplayName,
          ...(portalControls ? {
            portalControls: resolvePortalControls({
              portalControls: {
                ...portalControls,
                limits: portalControls.limits ?? existingLimits,
              },
            }),
          } : {}),
        };
        const jsonStr = JSON.stringify(nextPayload);
        const actorId = (request as AuthenticatedRequest).user!.id;
        await client.query(
          `INSERT INTO website_content (institute_id, draft_json, published_json, updated_by, updated_at)
           VALUES ($1, $2::jsonb, $2::jsonb, $3, NOW())
           ON CONFLICT (institute_id) DO UPDATE SET
             draft_json = EXCLUDED.draft_json,
             published_json = EXCLUDED.published_json,
             updated_by = EXCLUDED.updated_by,
             updated_at = NOW()`,
          [instituteId, jsonStr, actorId],
        );
      }

      const changedFields: string[] = [];
      if (displayName !== undefined) changedFields.push('displayName');
      if (registrationNumber !== undefined) changedFields.push('registrationNumber');
      if (portalControls !== undefined) changedFields.push('portalControls');
      await recordAuditEvent(client, {
        action: 'institute_website.updated',
        actor: auditActor(request),
        organizationId: instituteId,
        resourceId: instituteId,
        metadata: { changed_fields: changedFields.length ? changedFields : ['super_admin_override'] },
      });

      await client.query('COMMIT');
      response.json({
        ok: true,
        message: 'Institution identity, forms & fee controls updated and published live.',
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }));

  router.post('/admin/institutes-hub/send-digest', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const toOverride = typeof request.body?.toEmail === 'string' ? request.body.toEmail.trim() : '';
    const actor = (request as AuthenticatedRequest).user as { email?: string; contactEmail?: string } | undefined;
    const actorEmail = actor?.email || actor?.contactEmail || process.env.SUPER_ADMIN_DIGEST_EMAIL || 'support@eltnoy.com';
    const targetEmail = toOverride && toOverride.includes('@') ? toOverride : actorEmail;

    const [usersRes, websitesRes, examsRes, donationsRes, withdrawalsRes] = await Promise.all([
      safeQuery(database, `SELECT id, display_name, account_status FROM users WHERE role = 'center'`),
      safeQuery(database, `SELECT institute_id, status, requested_slug FROM institute_websites`),
      safeQuery(database, `SELECT institute_id, COUNT(*) FILTER (WHERE lifecycle_status = 'pending_approval')::int AS pending FROM institute_exams GROUP BY institute_id`),
      safeQuery(database, `SELECT institute_id, COUNT(*) FILTER (WHERE status = 'pending_verification' AND COALESCE(payment_gateway, 'upi_qr') <> 'razorpay')::int AS pending FROM ngo_donations GROUP BY institute_id`),
      safeQuery(database, `SELECT institute_id, COUNT(*) FILTER (WHERE status = 'pending')::int AS pending FROM institute_withdrawals GROUP BY institute_id`),
    ]);

    const websiteById = new Map(websitesRes.rows.map((r) => [String(r.institute_id), r]));
    const examsById = new Map(examsRes.rows.map((r) => [String(r.institute_id), Number(r.pending ?? 0)]));
    const donationsById = new Map(donationsRes.rows.map((r) => [String(r.institute_id), Number(r.pending ?? 0)]));
    const withdrawalsById = new Map(withdrawalsRes.rows.map((r) => [String(r.institute_id), Number(r.pending ?? 0)]));

    const totals = {
      pendingAccounts: 0,
      pendingWebsites: 0,
      pendingExams: 0,
      pendingDonations: 0,
      pendingWithdrawals: 0,
    };
    const topInstitutes: Array<{ name: string; pendingCount: number; summary: string }> = [];

    for (const u of usersRes.rows) {
      const id = String(u.id);
      const name = String(u.display_name || id);
      const acc = u.account_status === 'pending' ? 1 : 0;
      const w = websiteById.get(id);
      const web = w?.status === 'pending_approval' || (w?.status === 'active' && Boolean(w?.requested_slug)) ? 1 : 0;
      const ex = examsById.get(id) ?? 0;
      const don = donationsById.get(id) ?? 0;
      const wd = withdrawalsById.get(id) ?? 0;
      totals.pendingAccounts += acc;
      totals.pendingWebsites += web;
      totals.pendingExams += ex;
      totals.pendingDonations += don;
      totals.pendingWithdrawals += wd;
      const pendingCount = acc + web + ex + don + wd;
      if (pendingCount > 0) {
        const parts: string[] = [];
        if (acc) parts.push('Account');
        if (web) parts.push('Website');
        if (ex) parts.push(`${ex} Exam`);
        if (don) parts.push(`${don} Donation`);
        if (wd) parts.push(`${wd} Withdrawal`);
        topInstitutes.push({ name, pendingCount, summary: parts.join(', ') });
      }
    }
    topInstitutes.sort((a, b) => b.pendingCount - a.pendingCount);

    const generatedAtText = new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
    const emailResult = await sendSuperAdminDigestEmail({
      to: targetEmail,
      generatedAtText,
      totals,
      topInstitutes: topInstitutes.slice(0, 15),
    });

    const totalPending =
      totals.pendingAccounts + totals.pendingWebsites + totals.pendingExams + totals.pendingDonations + totals.pendingWithdrawals;
    const whatsappDigestText = [
      `ELTNOY Super Admin Digest (${generatedAtText})`,
      `Total Pending Approvals: ${totalPending}`,
      `Accounts: ${totals.pendingAccounts} | Websites: ${totals.pendingWebsites} | Exams: ${totals.pendingExams} | Donations: ${totals.pendingDonations} | Withdrawals: ${totals.pendingWithdrawals}`,
      ...topInstitutes.slice(0, 8).map((i) => `- ${i.name}: ${i.pendingCount} (${i.summary})`),
    ].join('\n');
    const whatsappDigestUrl = buildWhatsAppReceiptUrl(null, whatsappDigestText);

    response.json({
      ok: true,
      emailStatus: emailResult.status,
      emailReason: emailResult.reason,
      targetEmail,
      totals,
      totalPending,
      whatsappDigestUrl,
      message:
        emailResult.status === 'sent'
          ? `Pending approvals digest emailed to ${targetEmail} (${totalPending} pending items).`
          : `Digest ready (${totalPending} pending items). Email status: ${emailResult.status}. Use WhatsApp Summary to share immediately.`,
    });
  }));

  return router;
}
