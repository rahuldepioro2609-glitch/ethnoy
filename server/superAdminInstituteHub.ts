import express, { type NextFunction, type Request, type RequestHandler, type Response, type Router } from 'express';
import { requireAuth, requireRoles, requireSuperAdmin, type AuthenticatedRequest } from './auth.js';
import { pool } from './db.js';

type Row = Record<string, unknown>;
interface QueryClient {
  query(text: string, values?: unknown[]): Promise<{ rows: Row[] }>;
}

const SUPER_ADMIN = [requireAuth, requireRoles('official'), requireSuperAdmin] as const;
const INSTITUTE_ID_RE = /^[A-Za-z0-9_.:-]{1,64}$/;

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

export function createSuperAdminInstituteHubRouter(database: QueryClient = pool as unknown as QueryClient): Router {
  const router = express.Router();

  /**
   * GET /api/admin/institutes-hub
   * Master directory of all institutes (schools, NGOs, coaching, hospitals, etc.)
   * with live wallet, donation, website, and pending approval counts.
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
    ]);

    const websiteById = new Map(websitesRes.rows.map((r) => [String(r.institute_id), r]));
    const identById = new Map(identifiersRes.rows.map((r) => [String(r.institute_id), r]));
    const verifById = new Map(verificationsRes.rows.map((r) => [String(r.institution_id), r]));
    const walletById = new Map(walletAggRes.rows.map((r) => [String(r.institute_id), r]));
    const withdrawById = new Map(withdrawAggRes.rows.map((r) => [String(r.institute_id), r]));
    const formsById = new Map(formsAggRes.rows.map((r) => [String(r.institute_id), r]));
    const examsById = new Map(examsAggRes.rows.map((r) => [String(r.institute_id), r]));
    const noticesById = new Map(noticesAggRes.rows.map((r) => [String(r.institute_id), r]));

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

      const creditsPaise = Number(wal?.credits_paise ?? 0);
      const debitsPaise = Number(wal?.debits_paise ?? 0);
      const balancePaise = creditsPaise - debitsPaise;
      const reservedPaise = Number(wd?.reserved_paise ?? 0);
      const orgCode = String(w?.organization_type_code || idn?.organization_type_code || 'ET-001');
      const siteTemplate = String(w?.site_template || (orgCode === 'ET-002' ? 'ngo' : 'institute'));
      const isNgo = orgCode === 'ET-002' || siteTemplate === 'ngo';

      const pendingForms = Number(fm?.pending_forms_count ?? 0);
      const pendingExams = Number(ex?.pending_exams_count ?? 0);
      const pendingWithdrawals = Number(wd?.pending_withdrawals_count ?? 0);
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
        totalForms: Number(fm?.total_forms ?? 0),
        pendingFormsCount: pendingForms,
        totalExams: Number(ex?.total_exams ?? 0),
        pendingExamsCount: pendingExams,
        pendingWithdrawalsCount: pendingWithdrawals,
        noticesCount: Number(nt?.notices_count ?? 0),
        totalPendingActions:
          pendingForms + pendingExams + pendingWithdrawals + (websitePending ? 1 : 0) + (accountPending ? 1 : 0),
      };
    });

    response.set('Cache-Control', 'no-store').json({ institutes });
  }));

  /**
   * GET /api/admin/institutes/:id/hub
   * Complete 360-degree view of a single institute: profile, website, exams, forms, papers,
   * wallet ledger & withdrawals, NGO donations/students/volunteers/applications/enquiries, and notices.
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
                u.display_name AS applicant_name, u.contact_email AS applicant_email
           FROM ngo_program_applications a
           JOIN users u ON u.id = a.user_id
          WHERE a.institute_id = $1
          ORDER BY a.created_at DESC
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
    ]);

    const w = websiteRes.rows[0];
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

    const donations = entries.filter((e) => e.isDonation);
    const donationsTotalPaise = donations.reduce((sum, d) => sum + d.amountPaise, 0);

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
        donationsCount: donations.length,
        donations,
        students: studentsRes.rows.map((row) => ({
          userId: String(row.user_id),
          studentCode: String(row.student_code),
          displayName: String(row.display_name),
          contactEmail: row.contact_email ? String(row.contact_email) : null,
          loginId: String(row.login_id),
          city: String(row.city ?? ''),
          state: String(row.state ?? ''),
          classOrCourse: String(row.class_or_course ?? ''),
          verificationStatus: String(row.verification_status),
          createdAt: iso(row.created_at),
        })),
        volunteers: volunteersRes.rows.map((row) => ({
          userId: String(row.user_id),
          volunteerCode: String(row.volunteer_code),
          displayName: String(row.display_name),
          contactEmail: row.contact_email ? String(row.contact_email) : null,
          loginId: String(row.login_id),
          city: String(row.city ?? ''),
          state: String(row.state ?? ''),
          occupation: String(row.occupation ?? ''),
          availability: String(row.availability ?? ''),
          verificationStatus: String(row.verification_status),
          createdAt: iso(row.created_at),
        })),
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
          status: String(row.status),
          feePaise: Number(row.fee_paise ?? 0),
          utrNumber: row.utr_number ? String(row.utr_number) : null,
          createdAt: iso(row.created_at),
        })),
        enquiries: ngoEnquiriesRes.rows.map((row) => ({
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

  return router;
}
