// ELTNOY Launch Scholarship & Job Recruitment Portal Backend
// - Persists org launch items in `website_content.draft_json -> 'launchPortals'`
// - Persists Super Admin configurable AI PDF fee in `ngo_sidebar_promo_ads` sentinel row
//   `__launch_portal_settings__` (is_active = false, so it never appears in promo ads)
// - Works immediately on least-privilege PostgreSQL grants (zero CREATE TABLE).
import { randomUUID } from 'node:crypto';
import express, { type NextFunction, type Request, type RequestHandler, type Response, type Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { requireAuth, requireRoles, requireSuperAdmin, type AuthenticatedRequest } from './auth.js';
import { auditActor, recordAuditEvent, runAuditedTransaction } from './audit.js';
import { pool } from './db.js';
import { buildPdfFromBlocks } from './docUtility.js';
import { generateReceiptPdf, sendReceiptEmail } from './registrationPdf.js';
import {
  DEFAULT_AI_PDF_FEE_INR,
  buildAiNotificationPdfBlocks,
  buildLiveFormUrl,
  calculateLaunchServiceEstimate,
  resolveLaunchTitle,
  type LaunchPortalFormData,
  type LaunchPortalRecord,
  type LaunchStatus,
} from '../src/utils/launchPortal.js';
import { requireCenterPermission } from './centerRbac.js';

type Row = Record<string, unknown>;
interface QueryClient {
  query(text: string, values?: unknown[]): Promise<{ rows: Row[]; rowCount?: number | null }>;
}
export interface LaunchPortalPool extends QueryClient {
  connect(): Promise<QueryClient & { release(): void }>;
}

const CENTER = [requireAuth, requireRoles('center')] as const;
const SUPER_ADMIN = [requireAuth, requireRoles('official'), requireSuperAdmin] as const;
const SETTINGS_SENTINEL_ID = '__launch_portal_settings__';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SAFE_HOST_RE = /^[a-z0-9.-]+(?::\d{1,5})?$/i;

function sanitizeRequestHost(request: Request): string {
  const raw = String(request.get('host') || '').trim().split(',')[0].trim();
  return SAFE_HOST_RE.test(raw) ? raw : 'eltnoy.com';
}

const applicantFieldSchema = z.object({
  id: z.string().trim().min(1).max(64),
  label: z.string().trim().min(1).max(160),
  type: z.enum(['text', 'number', 'date', 'phone', 'email', 'select', 'textarea', 'file']),
  required: z.boolean(),
  enabled: z.boolean(),
  isCustom: z.boolean().optional(),
  options: z.string().trim().max(400).optional(),
  placeholder: z.string().trim().max(200).optional(),
});

const jobPostSchema = z.object({
  id: z.string().trim().min(1).max(64),
  postName: z.string().trim().max(180),
  vacancies: z.coerce.number().int().min(0).max(100_000),
  salaryOrStipend: z.string().trim().max(140),
  location: z.string().trim().max(180),
  qualification: z.string().trim().max(240),
});

const testColumnSchema = z.object({
  id: z.string().trim().min(1).max(64),
  sectionName: z.string().trim().min(1).max(180),
  questionsCount: z.coerce.number().int().min(0).max(5000),
  maxMarks: z.coerce.number().min(0).max(10_000),
  durationMinutes: z.coerce.number().int().min(0).max(1440),
  passingMarks: z.coerce.number().min(0).max(10_000),
  negativeMarking: z.string().trim().max(80),
  mode: z.enum(['Online CBT', 'OMR Offline', 'Interview / Practical', 'Document Verification']),
});

const subExamCategorySchema = z.object({
  id: z.string().trim().min(1).max(64),
  name: z.string().trim().min(1).max(160),
  minAge: z.coerce.number().int().min(0).max(100).default(8),
  maxAge: z.coerce.number().int().min(0).max(100).default(25),
  qualification: z.string().trim().max(240).default(''),
});

const examCitySchema = z.object({
  id: z.string().trim().min(1).max(64),
  state: z.string().trim().min(1).max(120),
  city: z.string().trim().min(1).max(120),
});

const formDataSchema = z.object({
  kind: z.enum(['scholarship', 'job']),
  examPreset: z.string().trim().max(180).default(''),
  examName: z.string().trim().max(220).default(''),
  subSectionName: z.string().trim().max(1000).default(''),
  subExamCategories: z.array(subExamCategorySchema).max(30).default([]),
  classOrLevel: z.string().trim().max(180).default(''),
  scholarshipBenefit: z.string().trim().max(300).default(''),
  totalSeats: z.coerce.number().int().min(0).max(1_000_000).default(0),
  examCities: z.array(examCitySchema).max(100).default([]),
  department: z.string().trim().max(160).default('Health & Sanitary Department'),
  customDepartment: z.string().trim().max(160).default(''),
  jobCategory: z.string().trim().max(120).default('Full-Time'),
  posts: z.array(jobPostSchema).max(30).default([]),
  notificationTitle: z.string().trim().max(240).default(''),
  shortDescription: z.string().trim().max(2500).default(''),
  eligibilityCriteria: z.string().trim().max(2500).default(''),
  minAge: z.coerce.number().int().min(0).max(100).default(18),
  maxAge: z.coerce.number().int().min(0).max(100).default(40),
  ageRelaxationNote: z.string().trim().max(400).default(''),
  feeType: z.enum(['free', 'paid']).default('paid'),
  applicationFeeInr: z.coerce.number().min(0).max(100_000).default(0),
  categoryFeeNote: z.string().trim().max(300).default(''),
  registrationStartDate: z.string().trim().max(24).default(''),
  registrationEndDate: z.string().trim().max(24).default(''),
  examOrInterviewDate: z.string().trim().max(24).default(''),
  resultDate: z.string().trim().max(24).default(''),
  helplinePhone: z.string().trim().max(40).default(''),
  helplineEmail: z.string().trim().max(160).default(''),
  instructions: z.string().trim().max(4000).default(''),
  applicantFields: z.array(applicantFieldSchema).max(50).default([]),
  testColumns: z.array(testColumnSchema).max(25).default([]),
  billing: z.object({
    serviceMode: z.enum(['online_form_only', 'online_form_and_exam', 'online_form_and_interview']).catch('online_form_only'),
    formQuantity: z.coerce.number().int().min(1).max(1_000_000).default(1000),
    offlineQuestionsCount: z.coerce.number().int().min(0).max(5000).optional(),
    offlinePagesPerPaper: z.coerce.number().int().min(0).max(500).optional(),
    includePdfNotification: z.boolean().optional().default(false),
    includeGuidanceAssistant: z.boolean().optional().default(false),
    orderPaymentUtr: z.string().trim().max(80).optional().default(''),
    orderPaymentReceiptName: z.string().trim().max(180).optional().default(''),
    orderPaymentReceiptDataUrl: z.string().max(1_600_000).optional().default(''),
  }).optional(),
});

const saveItemSchema = z.object({
  id: z.string().trim().max(80).optional(),
  submit: z.boolean().default(false),
  data: formDataSchema,
}).strict();

const updateTestColumnsSchema = z.object({
  testColumns: z.array(testColumnSchema).min(1).max(25),
}).strict();

const unlockPdfSchema = z.object({
  utrNumber: z.string().trim().min(6, 'Enter a valid UPI / Bank UTR (minimum 6 characters).').max(80),
}).strict();

const adminDecisionSchema = z.object({
  status: z.enum(['approved', 'changes_requested', 'rejected']),
  remarks: z.string().trim().max(600).default(''),
  allowPdfDownload: z.boolean().optional(),
}).strict();

const adminDownloadAccessSchema = z.object({
  allowPdfDownload: z.boolean(),
}).strict();

const adminSettingsSchema = z.object({
  aiPdfFeeInr: z.coerce.number().int().min(0).max(50_000),
}).strict();

function asyncRoute(handler: (request: Request, response: Response) => Promise<void>): RequestHandler {
  return (request, response, next: NextFunction) => {
    void handler(request, response).catch(next);
  };
}

async function readAiPdfFeeInr(db: QueryClient): Promise<number> {
  try {
    const { rows } = await db.query(
      `SELECT monthly_rate_inr FROM ngo_sidebar_promo_ads WHERE id = $1 LIMIT 1`,
      [SETTINGS_SENTINEL_ID],
    );
    if (rows[0] && rows[0].monthly_rate_inr !== null && rows[0].monthly_rate_inr !== undefined) {
      const val = Number(rows[0].monthly_rate_inr);
      if (Number.isFinite(val) && val >= 0) return Math.round(val);
    }
  } catch {
    // fallback to default
  }
  return DEFAULT_AI_PDF_FEE_INR;
}

async function readPlatformUpiConfig(db: QueryClient): Promise<{ upiId: string; upiPayeeName: string }> {
  try {
    const { rows } = await db.query(
      `SELECT upi_id, upi_payee_name FROM subscription_settings WHERE id = 'default' LIMIT 1`,
    );
    if (rows[0]) {
      return {
        upiId: String(rows[0].upi_id || '').trim(),
        upiPayeeName: String(rows[0].upi_payee_name || 'ELTNOY').trim(),
      };
    }
  } catch {
    // ignore
  }
  return {
    upiId: String(process.env.ELTNOY_UPI_ID || '').trim(),
    upiPayeeName: String(process.env.ELTNOY_UPI_PAYEE_NAME || '').trim(),
  };
}

async function writeAiPdfFeeInr(db: QueryClient, feeInr: number, actorId: string): Promise<number> {
  const cleanFee = Math.max(0, Math.min(50_000, Math.round(feeInr)));
  await db.query(
    `INSERT INTO ngo_sidebar_promo_ads (
       id, badge, tag, title, subtitle, cta_label, target_section_id,
       monthly_rate_inr, display_order, is_active, created_by, updated_by, updated_at
     )
     VALUES ($1, 'CONFIG', 'NEW LAUNCH', 'Launch Portal Settings', 'AI_PDF_FEE_INR', 'CONFIG', 'institute-launch-portal',
             $2, 9998, FALSE, $3, $3, NOW())
     ON CONFLICT (id) DO UPDATE SET
       monthly_rate_inr = EXCLUDED.monthly_rate_inr,
       is_active = FALSE,
       updated_by = EXCLUDED.updated_by,
       updated_at = NOW()`,
    [SETTINGS_SENTINEL_ID, cleanFee, actorId],
  );
  return cleanFee;
}

function buildOrgWebsiteUrl(
  customDomainRaw: unknown,
  customDomainStatusRaw: unknown,
  slugRaw: unknown,
  fallbackHost: string,
): string {
  const customDomain = customDomainRaw && String(customDomainStatusRaw || '') === 'active'
    ? String(customDomainRaw).trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '')
    : '';
  if (customDomain) return `https://${customDomain}`;
  const slug = slugRaw ? String(slugRaw).trim() : '';
  const host = fallbackHost || 'eltnoy.com';
  return slug ? `https://${host}/i/${slug}` : `https://${host}`;
}

async function resolveOrgPublicWebsite(
  db: QueryClient,
  instituteId: string,
  fallbackHost: string,
): Promise<{ orgName: string; orgEmail: string; websiteUrl: string }> {
  try {
    const { rows } = await db.query(
      `SELECT u.display_name, u.contact_email, w.slug, w.custom_domain, w.custom_domain_status
         FROM users u
         LEFT JOIN institute_websites w ON w.institute_id = u.id
        WHERE u.id = $1
        LIMIT 1`,
      [instituteId],
    );
    const row = rows[0] ?? {};
    const orgName = String(row.display_name || 'Organisation').trim();
    const orgEmail = String(row.contact_email || '').trim();
    const websiteUrl = buildOrgWebsiteUrl(row.custom_domain, row.custom_domain_status, row.slug, fallbackHost);
    return { orgName, orgEmail, websiteUrl };
  } catch {
    return { orgName: 'Organisation', orgEmail: '', websiteUrl: `https://${fallbackHost || 'eltnoy.com'}` };
  }
}

async function loadInstituteLaunches(
  db: QueryClient,
  instituteId: string,
  lockForUpdate = false,
): Promise<{
  items: LaunchPortalRecord[];
  applications: unknown[];
}> {
  const { rows } = await db.query(
    `SELECT draft_json->'launchPortals' AS launches,
            draft_json->'launchPortalApplications' AS apps
     FROM website_content
     WHERE institute_id = $1
     LIMIT 1${lockForUpdate ? ' FOR UPDATE' : ''}`,
    [instituteId],
  );
  const rawList = Array.isArray(rows[0]?.launches) ? rows[0].launches : [];
  const items = rawList.filter((item): item is LaunchPortalRecord =>
    Boolean(item && typeof item === 'object' && typeof (item as LaunchPortalRecord).id === 'string'),
  );
  const applications = Array.isArray(rows[0]?.apps) ? (rows[0].apps as unknown[]) : [];
  return { items, applications };
}

async function saveInstituteLaunches(
  db: QueryClient,
  instituteId: string,
  items: LaunchPortalRecord[],
): Promise<void> {
  const payload = JSON.stringify(items.slice(0, 60));
  await db.query(
    `INSERT INTO website_content (institute_id, draft_json, updated_at)
     VALUES ($1, jsonb_build_object('launchPortals', $2::jsonb), NOW())
     ON CONFLICT (institute_id) DO UPDATE SET
       draft_json = jsonb_set(
         COALESCE(website_content.draft_json, '{}'::jsonb),
         '{launchPortals}',
         $2::jsonb,
         true
       ),
       updated_at = NOW()`,
    [instituteId, payload],
  );
}

async function saveInstituteLaunchApplications(
  db: QueryClient,
  instituteId: string,
  applications: unknown[],
): Promise<void> {
  const payload = JSON.stringify(applications.slice(0, 5000));
  await db.query(
    `INSERT INTO website_content (institute_id, draft_json, updated_at)
     VALUES ($1, jsonb_build_object('launchPortalApplications', $2::jsonb), NOW())
     ON CONFLICT (institute_id) DO UPDATE SET
       draft_json = jsonb_set(
         COALESCE(website_content.draft_json, '{}'::jsonb),
         '{launchPortalApplications}',
         $2::jsonb,
         true
       ),
       updated_at = NOW()`,
    [instituteId, payload],
  );
}

export function createLaunchPortalRouter(database: LaunchPortalPool = pool): Router {
  const router = express.Router();

  const launchPdfLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many PDF generation requests. Please try again in a few minutes.' },
  });

  const publicApplyLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many application submissions from this network. Please try again shortly.' },
  });

  // 1. Organisation fetches its launches + resolved public website + AI PDF fee settings
  router.get('/center/launch-portal/items', ...CENTER, requireCenterPermission('launch_portal:read'), asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const host = sanitizeRequestHost(request);
    const [{ items, applications: rawApps }, orgInfo, aiPdfFeeInr, upiCfg] = await Promise.all([
      loadInstituteLaunches(database, user.id),
      resolveOrgPublicWebsite(database, user.id, host),
      readAiPdfFeeInr(database),
      readPlatformUpiConfig(database),
    ]);
    const applicationCounts: Record<string, number> = {};
    for (const app of rawApps) {
      if (app && typeof app === 'object' && typeof (app as { itemId?: unknown }).itemId === 'string') {
        const key = (app as { itemId: string }).itemId;
        applicationCounts[key] = (applicationCounts[key] || 0) + 1;
      }
    }
    response.set('Cache-Control', 'no-store').json({
      items,
      applicationCounts,
      orgName: orgInfo.orgName,
      websiteUrl: orgInfo.websiteUrl,
      settings: {
        aiPdfFeeInr,
        upiId: upiCfg.upiId,
        upiPayeeName: upiCfg.upiPayeeName,
        razorpayConfigured: false,
        razorpayKeyId: '',
      },
    });
  }));

  // 2. Organisation saves a draft or submits a Scholarship / Job launch for Super Admin approval
  router.post('/center/launch-portal/items', ...CENTER, requireCenterPermission('launch_portal:write'), asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const parsed = saveItemSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid launch form payload.' });
      return;
    }

    const { id, submit, data } = parsed.data;
    if (submit) {
      if (data.kind === 'scholarship' && !data.examName.trim()) {
        response.status(400).json({ error: 'Please enter the Scholarship Exam Name before submitting.' });
        return;
      }
      if (data.kind === 'job') {
        const validPosts = data.posts.filter((p) => p.postName.trim().length > 0);
        if (validPosts.length === 0) {
          response.status(400).json({ error: 'Please add at least one Post Name before submitting.' });
          return;
        }
      }
      const enabledFields = data.applicantFields.filter((f) => f.enabled);
      if (enabledFields.length === 0) {
        response.status(400).json({ error: 'Enable at least one applicant form field before submitting.' });
        return;
      }
    }

    const aiPdfFeeInr = await readAiPdfFeeInr(database);
    const nowIso = new Date().toISOString();
    const year = new Date().getUTCFullYear();
    const prefix = data.kind === 'scholarship' ? 'SCH' : 'JOB';

    const txResult = await runAuditedTransaction(database, async (client) => {
      const { items } = await loadInstituteLaunches(client, user.id, true);
      const existingIdx = id ? items.findIndex((x) => x.id === id) : -1;
      const existing = existingIdx >= 0 ? items[existingIdx] : null;
      const itemId = existing?.id ?? randomUUID();
      const refCode = existing?.referenceCode || `${prefix}-${year}-${itemId.slice(0, 6).toUpperCase()}`;

      let nextStatus: LaunchStatus;
      if (submit) {
        nextStatus = 'pending_approval';
      } else if (existing?.status === 'approved') {
        nextStatus = 'approved';
      } else if (existing?.status === 'changes_requested') {
        nextStatus = 'changes_requested';
      } else {
        nextStatus = 'draft';
      }

      // Prevent organisations from self-increasing approved formQuota without Super Admin permission
      const lockedFormData: LaunchPortalFormData = {
        ...(data as LaunchPortalFormData),
        billing: existing?.status === 'approved' && !submit
          ? {
              serviceMode: data.billing?.serviceMode ?? existing.data?.billing?.serviceMode ?? 'online_form_only',
              formQuantity: Math.max(1, Number(existing.data?.billing?.formQuantity) || 1000),
              offlineQuestionsCount: data.billing?.offlineQuestionsCount ?? existing.data?.billing?.offlineQuestionsCount ?? 0,
              offlinePagesPerPaper: data.billing?.offlinePagesPerPaper ?? existing.data?.billing?.offlinePagesPerPaper ?? 0,
              includePdfNotification: data.billing?.includePdfNotification ?? existing.data?.billing?.includePdfNotification ?? false,
              includeGuidanceAssistant: data.billing?.includeGuidanceAssistant ?? existing.data?.billing?.includeGuidanceAssistant ?? false,
              orderPaymentUtr: data.billing?.orderPaymentUtr ?? existing.data?.billing?.orderPaymentUtr ?? '',
              orderPaymentReceiptName: data.billing?.orderPaymentReceiptName ?? existing.data?.billing?.orderPaymentReceiptName ?? '',
              orderPaymentReceiptDataUrl: data.billing?.orderPaymentReceiptDataUrl ?? existing.data?.billing?.orderPaymentReceiptDataUrl ?? '',
            }
          : data.billing,
      };

      const record: LaunchPortalRecord = {
        id: itemId,
        referenceCode: refCode,
        kind: data.kind,
        status: nextStatus,
        data: lockedFormData,
        adminRemarks: submit ? '' : (existing?.adminRemarks ?? ''),
        reviewedBy: existing?.reviewedBy ?? null,
        reviewedAt: existing?.reviewedAt ?? null,
        allowPdfDownload: existing?.allowPdfDownload ?? false,
        quotaRequest: existing?.quotaRequest ?? null,
        pdfPayment: existing?.pdfPayment ?? {
          unlocked: aiPdfFeeInr === 0,
          amountInr: aiPdfFeeInr,
          method: aiPdfFeeInr === 0 ? 'free_override' : 'none',
          orderId: '',
          paymentId: '',
          utrNumber: '',
          paidAt: aiPdfFeeInr === 0 ? nowIso : null,
        },
        createdAt: existing?.createdAt ?? nowIso,
        updatedAt: nowIso,
        submittedAt: submit ? nowIso : (existing?.submittedAt ?? null),
      };

      const nextList = existingIdx >= 0
        ? items.map((x, idx) => (idx === existingIdx ? record : x))
        : [record, ...items];

      await saveInstituteLaunches(client, user.id, nextList);
      await recordAuditEvent(client, {
        action: 'launch_portal.item_saved',
        actor: auditActor(request),
        organizationId: user.id,
        resourceId: itemId,
        metadata: {
          reference_code: refCode,
          kind: data.kind,
          status: nextStatus,
          title: resolveLaunchTitle(data as LaunchPortalFormData),
        },
      });
      return { isUpdate: Boolean(existing), record, nextList, refCode, lockedFormData };
    });

    const { isUpdate, record, nextList, refCode, lockedFormData } = txResult;
    let emailStatus = 'skipped';
    if (submit) {
      const host = sanitizeRequestHost(request);
      const orgInfo = await resolveOrgPublicWebsite(database, user.id, host);
      const targetEmail = (orgInfo.orgEmail || lockedFormData.helplineEmail || '').trim();
      if (targetEmail && targetEmail.includes('@')) {
        const estimate = calculateLaunchServiceEstimate(lockedFormData.billing);
        const launchTitle = resolveLaunchTitle(lockedFormData);
        const subCats = (lockedFormData.subExamCategories || []).map((c) => c.name).filter(Boolean).join(', ');
        const cities = (lockedFormData.examCities || []).map((c) => `${c.city} (${c.state})`).slice(0, 8).join(', ');
        const mailPayload = {
          receiptType: 'Launch Submission Request' as const,
          referenceCode: refCode,
          organizationName: orgInfo.orgName,
          recipientName: orgInfo.orgName,
          recipientEmail: targetEmail,
          recipientPhone: lockedFormData.helplinePhone || '',
          amountLabel: `Rs. ${estimate.grandTotalInr.toLocaleString('en-IN')} (incl. GST)`,
          paymentMode: estimate.modeLabel,
          paymentReference: lockedFormData.billing?.orderPaymentUtr || 'Submitted with Request',
          statusLabel: 'SUBMITTED - PENDING SUPER ADMIN APPROVAL',
          details: [
            { label: 'Request No.', value: refCode },
            { label: 'Launch Type', value: lockedFormData.kind === 'scholarship' ? 'Scholarship Exam' : 'Job Recruitment' },
            { label: 'Title', value: launchTitle },
            { label: 'Form Quantity', value: `${estimate.formQuantity} forms` },
            ...(subCats ? [{ label: 'Sub Exam Categories', value: subCats }] : []),
            ...(cities ? [{ label: 'Exam Cities', value: cities }] : []),
          ],
          issuedAt: new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }),
        };
        try {
          const pdfBuf = generateReceiptPdf(mailPayload);
          const sent = await sendReceiptEmail(mailPayload, pdfBuf).catch(() => ({ status: 'failed' as const }));
          emailStatus = sent.status;
        } catch (err) {
          console.warn('[launch-portal] submission email failed:', err instanceof Error ? err.message : err);
        }
      }
    }

    response.status(isUpdate ? 200 : 201).json({ item: record, items: nextList, emailStatus });
  }));

  // 3. Organisation saves Post-Approval Test / Selection Columns (only when Super Admin approved)
  router.patch('/center/launch-portal/items/:id/test-columns', ...CENTER, requireCenterPermission('launch_portal:write'), asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const itemId = String(request.params.id || '').trim();
    const parsed = updateTestColumnsSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid test columns.' });
      return;
    }

    const txResult = await runAuditedTransaction(database, async (client) => {
      const { items } = await loadInstituteLaunches(client, user.id, true);
      const idx = items.findIndex((x) => x.id === itemId);
      if (idx < 0) {
        return { notFound: true as const };
      }

      const updated: LaunchPortalRecord = {
        ...items[idx],
        data: {
          ...items[idx].data,
          testColumns: parsed.data.testColumns,
        },
        updatedAt: new Date().toISOString(),
      };
      const nextList = items.map((x, i) => (i === idx ? updated : x));

      await saveInstituteLaunches(client, user.id, nextList);
      await recordAuditEvent(client, {
        action: 'launch_portal.test_columns_updated',
        actor: auditActor(request),
        organizationId: user.id,
        resourceId: itemId,
        metadata: {
          reference_code: updated.referenceCode,
          columns_count: parsed.data.testColumns.length,
        },
      });
      return { notFound: false as const, updated, nextList };
    });

    if (txResult.notFound) {
      response.status(404).json({ error: 'Launch record not found.' });
      return;
    }
    response.status(200).json({ item: txResult.updated, items: txResult.nextList });
  }));

  // 4. Verify UPI UTR to unlock Paid AI Notification PDF
  router.post('/center/launch-portal/items/:id/pdf/unlock', ...CENTER, requireCenterPermission('launch_portal:write'), asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const itemId = String(request.params.id || '').trim();
    const parsed = unlockPdfSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid UTR payload.' });
      return;
    }

    const aiPdfFeeInr = await readAiPdfFeeInr(database);
    const txResult = await runAuditedTransaction(database, async (client) => {
      const { items } = await loadInstituteLaunches(client, user.id, true);
      const idx = items.findIndex((x) => x.id === itemId);
      if (idx < 0) {
        return { status: 404 as const };
      }
      if (items[idx].status !== 'approved') {
        return { status: 403 as const };
      }

      const nowIso = new Date().toISOString();
      const updated: LaunchPortalRecord = {
        ...items[idx],
        pdfPayment: {
          unlocked: true,
          amountInr: aiPdfFeeInr,
          method: 'upi_utr',
          orderId: '',
          paymentId: '',
          utrNumber: parsed.data.utrNumber,
          paidAt: nowIso,
        },
        updatedAt: nowIso,
      };
      const nextList = items.map((x, i) => (i === idx ? updated : x));

      await saveInstituteLaunches(client, user.id, nextList);
      await recordAuditEvent(client, {
        action: 'launch_portal.pdf_unlocked',
        actor: auditActor(request),
        organizationId: user.id,
        resourceId: itemId,
        metadata: {
          reference_code: updated.referenceCode,
          method: 'upi_utr',
          amount_inr: aiPdfFeeInr,
        },
      });
      return { status: 200 as const, updated, nextList };
    });

    if (txResult.status === 404) {
      response.status(404).json({ error: 'Launch record not found.' });
      return;
    }
    if (txResult.status === 403) {
      response.status(403).json({
        error: 'Project Report / Official Prospectus download unlocks only after Super Admin approves this launch.',
      });
      return;
    }
    response.status(200).json({ item: txResult.updated, items: txResult.nextList });
  }));

  // 5. Generate & download AI-Formatted Official Notification PDF (with auto Website Link)
  router.post('/center/launch-portal/items/:id/pdf', ...CENTER, requireCenterPermission('launch_portal:write'), launchPdfLimiter, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const itemId = String(request.params.id || '').trim();
    const host = sanitizeRequestHost(request);
    const [{ items }, orgInfo, aiPdfFeeInr] = await Promise.all([
      loadInstituteLaunches(database, user.id),
      resolveOrgPublicWebsite(database, user.id, host),
      readAiPdfFeeInr(database),
    ]);
    const record = items.find((x) => x.id === itemId);
    if (!record) {
      response.status(404).json({ error: 'Save your form first before generating the Project Report / Prospectus PDF.' });
      return;
    }
    if (record.status !== 'approved') {
      response.status(403).json({
        error: 'Project Report / Official Prospectus PDF becomes active only after Super Admin approval.',
      });
      return;
    }
    if (record.allowPdfDownload !== true) {
      response.status(403).json({
        error: 'PDF download access is currently locked by Super Admin. Please request Super Admin to enable download access.',
      });
      return;
    }

    const blocks = buildAiNotificationPdfBlocks(record, orgInfo.orgName, orgInfo.websiteUrl);
    const pdfTitle = `${orgInfo.orgName} - ${resolveLaunchTitle(record.data)}`;
    const pdfBuffer = buildPdfFromBlocks(blocks, pdfTitle);
    const kindTag = record.kind === 'scholarship' ? 'Scholarship-Notification' : 'Recruitment-Notification';

    response.status(200).json({
      fileName: `${record.referenceCode}-${kindTag}.pdf`,
      mimeType: 'application/pdf',
      sizeBytes: pdfBuffer.length,
      websiteUrl: orgInfo.websiteUrl,
      base64: pdfBuffer.toString('base64'),
    });
  }));

  // 6. Super Admin lists all Scholarship & Job Launch requests across all organisations
  router.get('/admin/launch-portal/items', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const host = sanitizeRequestHost(request);
    const [res, aiPdfFeeInr] = await Promise.all([
      database.query(
        `SELECT u.id AS institute_id, u.display_name, u.contact_email,
                w.slug, w.custom_domain, w.custom_domain_status,
                wc.draft_json->'launchPortals' AS launches,
                wc.draft_json->'launchPortalApplications' AS apps
           FROM users u
           LEFT JOIN institute_websites w ON w.institute_id = u.id
           LEFT JOIN website_content wc ON wc.institute_id = u.id
          WHERE u.role = 'center'
            AND wc.draft_json ? 'launchPortals'
          ORDER BY wc.updated_at DESC NULLS LAST
          LIMIT 250`,
      ),
      readAiPdfFeeInr(database),
    ]);

    const items: Array<{
      instituteId: string;
      instituteName: string;
      email: string;
      websiteUrl: string;
      applicationsCount: number;
      item: LaunchPortalRecord;
    }> = [];

    for (const row of res.rows) {
      const list = Array.isArray(row.launches) ? (row.launches as LaunchPortalRecord[]) : [];
      const rawApps = Array.isArray(row.apps) ? row.apps : [];
      const countsByItem: Record<string, number> = {};
      for (const a of rawApps) {
        if (a && typeof a === 'object' && typeof (a as { itemId?: unknown }).itemId === 'string') {
          const k = (a as { itemId: string }).itemId;
          countsByItem[k] = (countsByItem[k] || 0) + 1;
        }
      }
      const websiteUrl = buildOrgWebsiteUrl(row.custom_domain, row.custom_domain_status, row.slug, host);

      for (const launch of list) {
        if (launch && typeof launch.id === 'string') {
          items.push({
            instituteId: String(row.institute_id),
            instituteName: String(row.display_name || ''),
            email: String(row.contact_email || ''),
            websiteUrl,
            applicationsCount: countsByItem[launch.id] || 0,
            item: launch,
          });
        }
      }
    }

    response.set('Cache-Control', 'no-store').json({
      items,
      settings: { aiPdfFeeInr },
    });
  }));

  // 7. Super Admin approves / requests changes / rejects a launch
  router.post('/admin/launch-portal/:instituteId/:itemId/decision', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const authUser = (request as AuthenticatedRequest).user!;
    const instituteId = String(request.params.instituteId || '').trim();
    const itemId = String(request.params.itemId || '').trim();
    if (!UUID_RE.test(instituteId)) {
      response.status(400).json({ error: 'Invalid institute ID.' });
      return;
    }
    const parsed = adminDecisionSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid decision payload.' });
      return;
    }

    const txResult = await runAuditedTransaction(database, async (client) => {
      const { items } = await loadInstituteLaunches(client, instituteId, true);
      const idx = items.findIndex((x) => x.id === itemId);
      if (idx < 0) {
        return { notFound: true as const };
      }

      const nowIso = new Date().toISOString();
      const nextAllowPdfDownload =
        typeof parsed.data.allowPdfDownload === 'boolean'
          ? parsed.data.allowPdfDownload
          : parsed.data.status === 'approved'
            ? (items[idx].allowPdfDownload ?? true)
            : false;
      const updated: LaunchPortalRecord = {
        ...items[idx],
        status: parsed.data.status,
        allowPdfDownload: nextAllowPdfDownload,
        adminRemarks: parsed.data.remarks,
        reviewedBy: authUser.loginId || authUser.id,
        reviewedAt: nowIso,
        updatedAt: nowIso,
      };
      const nextList = items.map((x, i) => (i === idx ? updated : x));

      await saveInstituteLaunches(client, instituteId, nextList);
      await recordAuditEvent(client, {
        action: 'launch_portal.decision_recorded',
        actor: auditActor(request),
        organizationId: instituteId,
        resourceId: itemId,
        metadata: {
          reference_code: updated.referenceCode,
          kind: updated.kind,
          status: updated.status,
          allow_pdf_download: nextAllowPdfDownload,
          remarks: parsed.data.remarks,
        },
      });
      return { notFound: false as const, updated, nextAllowPdfDownload };
    });

    if (txResult.notFound) {
      response.status(404).json({ error: 'Launch record not found.' });
      return;
    }
    const { updated, nextAllowPdfDownload } = txResult;

    let emailStatus = 'skipped';
    if (parsed.data.status === 'approved') {
      const host = sanitizeRequestHost(request);
      const orgInfo = await resolveOrgPublicWebsite(database, instituteId, host);
      const targetEmail = (orgInfo.orgEmail || updated.data.helplineEmail || '').trim();
      if (targetEmail && targetEmail.includes('@')) {
        const estimate = calculateLaunchServiceEstimate(updated.data.billing);
        const launchTitle = resolveLaunchTitle(updated.data);
        const liveUrl = buildLiveFormUrl(orgInfo.websiteUrl, updated.referenceCode);
        const mailPayload = {
          receiptType: 'Launch Approval Confirmation' as const,
          referenceCode: updated.referenceCode,
          organizationName: orgInfo.orgName,
          recipientName: orgInfo.orgName,
          recipientEmail: targetEmail,
          recipientPhone: updated.data.helplinePhone || '',
          amountLabel: `Rs. ${estimate.grandTotalInr.toLocaleString('en-IN')} (${estimate.formQuantity} forms)`,
          paymentMode: estimate.modeLabel,
          paymentReference: updated.data.billing?.orderPaymentUtr || 'Verified',
          statusLabel: 'APPROVED BY SUPER ADMIN - LIVE NOW',
          details: [
            { label: 'Request No.', value: updated.referenceCode },
            { label: 'Approved Title', value: launchTitle },
            { label: 'PDF Download Access', value: nextAllowPdfDownload ? 'ENABLED (Allowed by Super Admin)' : 'LOCKED (Restricted by Super Admin)' },
            { label: 'Live Form URL', value: liveUrl },
            ...(parsed.data.remarks ? [{ label: 'Super Admin Remarks', value: parsed.data.remarks }] : []),
          ],
          issuedAt: new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }),
        };
        try {
          const pdfBuf = generateReceiptPdf(mailPayload);
          const sent = await sendReceiptEmail(mailPayload, pdfBuf).catch(() => ({ status: 'failed' as const }));
          emailStatus = sent.status;
        } catch (err) {
          console.warn('[launch-portal] approval email failed:', err instanceof Error ? err.message : err);
        }
      }
    }

    response.status(200).json({ item: updated, emailStatus });
  }));

  // 7b. Super Admin toggles PDF download access (ON / OFF) for a launch request anytime
  router.patch('/admin/launch-portal/:instituteId/:itemId/download-access', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const authUser = (request as AuthenticatedRequest).user!;
    const instituteId = String(request.params.instituteId || '').trim();
    const itemId = String(request.params.itemId || '').trim();
    if (!UUID_RE.test(instituteId)) {
      response.status(400).json({ error: 'Invalid institute ID.' });
      return;
    }
    const parsed = adminDownloadAccessSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid download access payload.' });
      return;
    }

    const txResult = await runAuditedTransaction(database, async (client) => {
      const { items } = await loadInstituteLaunches(client, instituteId, true);
      const idx = items.findIndex((x) => x.id === itemId);
      if (idx < 0) {
        return { notFound: true as const };
      }
      const nowIso = new Date().toISOString();
      const updated: LaunchPortalRecord = {
        ...items[idx],
        allowPdfDownload: parsed.data.allowPdfDownload,
        updatedAt: nowIso,
      };
      const nextList = items.map((x, i) => (i === idx ? updated : x));
      await saveInstituteLaunches(client, instituteId, nextList);
      await recordAuditEvent(client, {
        action: 'launch_portal.download_access_updated',
        actor: auditActor(request),
        organizationId: instituteId,
        resourceId: itemId,
        metadata: {
          reference_code: updated.referenceCode,
          allow_pdf_download: parsed.data.allowPdfDownload,
          updated_by: authUser.loginId || authUser.id,
        },
      });
      return { notFound: false as const, updated };
    });

    if (txResult.notFound) {
      response.status(404).json({ error: 'Launch record not found.' });
      return;
    }
    response.status(200).json({ item: txResult.updated });
  }));

  // 8. Super Admin updates AI PDF Fee (Rs. 0 to Rs. 50,000)
  router.put('/admin/launch-portal/settings', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const authUser = (request as AuthenticatedRequest).user!;
    const parsed = adminSettingsSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid settings payload.' });
      return;
    }

    const aiPdfFeeInr = await writeAiPdfFeeInr(database, parsed.data.aiPdfFeeInr, authUser.loginId || authUser.id);
    response.status(200).json({ settings: { aiPdfFeeInr } });
  }));

  // 9. Public website fetches Super Admin APPROVED Scholarship & Job Launch forms
  router.get('/public/sites/:username/launch-portal', asyncRoute(async (request, response) => {
    const username = String(request.params.username || '').trim().toLowerCase();
    if (!username) {
      response.status(400).json({ error: 'Invalid website slug.' });
      return;
    }
    const host = sanitizeRequestHost(request);
    const { rows } = await database.query(
      `SELECT w.institute_id, w.slug, w.custom_domain, w.custom_domain_status,
              u.display_name,
              wc.draft_json->'launchPortals' AS launches,
              wc.draft_json->'launchPortalApplications' AS apps
         FROM institute_websites w
         JOIN users u ON u.id = w.institute_id
         LEFT JOIN website_content wc ON wc.institute_id = w.institute_id
        WHERE LOWER(w.slug) = LOWER($1)
          AND w.status = 'active'
        LIMIT 1`,
      [username],
    );
    if (rows.length === 0) {
      response.status(404).json({ error: 'Website not found.' });
      return;
    }
    const row = rows[0];
    const orgName = String(row.display_name || 'Organisation').trim();
    const websiteUrl = buildOrgWebsiteUrl(row.custom_domain, row.custom_domain_status, row.slug, host);
    const rawList = Array.isArray(row.launches) ? row.launches : [];
    const rawApps = Array.isArray(row.apps) ? row.apps : [];
    const appCountMap: Record<string, number> = {};
    for (const a of rawApps) {
      if (a && typeof a === 'object' && typeof (a as { itemId?: unknown }).itemId === 'string') {
        const k = (a as { itemId: string }).itemId;
        appCountMap[k] = (appCountMap[k] || 0) + 1;
      }
    }
    const approvedItems = rawList
      .filter((x): x is LaunchPortalRecord => Boolean(x && typeof x === 'object' && (x as LaunchPortalRecord).status === 'approved'))
      .map((item) => {
        const formQuotaLimit = Math.max(1, Number(item.data?.billing?.formQuantity) || 1000);
        const applicationsCount = appCountMap[item.id] || 0;
        const { billing: _privateBilling, ...publicData } = item.data;
        return {
          id: item.id,
          kind: item.kind,
          referenceCode: item.referenceCode,
          approvedAt: item.reviewedAt || item.updatedAt,
          liveFormUrl: buildLiveFormUrl(websiteUrl, item.referenceCode),
          applicationsCount,
          formQuotaLimit,
          quotaReached: applicationsCount >= formQuotaLimit,
          data: publicData,
        };
      });

    response.set('Cache-Control', 'no-store').json({
      organisationName: orgName,
      websiteUrl,
      items: approvedItems,
    });
  }));

  // 10. Public candidate submits an application to an APPROVED Scholarship or Job Launch form
  //     Requires verified One-Time Registration (OTR) and enforces hard form quota cap.
  const publicApplySchema = z.object({
    otrRegistrationNumber: z
      .string()
      .trim()
      .min(4, 'One-Time Registration (OTR) is required before submitting this form.')
      .max(60),
    applicantName: z.string().trim().min(2, 'Enter applicant full name.').max(180),
    mobile: z.string().trim().min(8, 'Enter valid mobile number.').max(25),
    email: z.string().trim().max(160).optional().default(''),
    selectedPost: z.string().trim().max(180).optional().default(''),
    answers: z.record(z.string().max(120), z.string().max(1_600_000)).default({}),
  }).strict();

  router.post('/public/sites/:username/launch-portal/:itemId/apply', publicApplyLimiter, asyncRoute(async (request, response) => {
    const username = String(request.params.username || '').trim().toLowerCase();
    const itemId = String(request.params.itemId || '').trim();
    const parsed = publicApplySchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid application payload.' });
      return;
    }

    const { rows: otrRows } = await database.query(
      `SELECT u.id, u.login_id, sp.student_code
         FROM users u
         LEFT JOIN student_profiles sp ON sp.user_id = u.id
        WHERE u.role = 'candidate'
          AND u.account_status = 'approved'
          AND (
            UPPER(u.login_id) = UPPER($1)
            OR UPPER(COALESCE(sp.student_code, '')) = UPPER($1)
          )
        LIMIT 1`,
      [parsed.data.otrRegistrationNumber],
    );
    if (otrRows.length === 0) {
      response.status(403).json({
        error: 'Valid One-Time Registration (OTR) is required before applying. Please complete OTR or login with your OTR Registration Number.',
        otrRequired: true,
      });
      return;
    }
    const candidateUserId = String(otrRows[0].id);
    const canonicalOtrNumber = String(otrRows[0].student_code || otrRows[0].login_id || parsed.data.otrRegistrationNumber).trim();

    const { rows } = await database.query(
      `SELECT w.institute_id, u.display_name
         FROM institute_websites w
         JOIN users u ON u.id = w.institute_id
        WHERE LOWER(w.slug) = LOWER($1)
          AND w.status = 'active'
        LIMIT 1`,
      [username],
    );
    if (rows.length === 0) {
      response.status(404).json({ error: 'Website not found.' });
      return;
    }
    const instituteId = String(rows[0].institute_id);
    const orgName = String(rows[0].display_name || 'Organisation').trim();

    const txResult = await runAuditedTransaction(database, async (client) => {
      const { items: launches, applications: existingApps } = await loadInstituteLaunches(client, instituteId, true);
      const target = launches.find((x) => x && (x.id === itemId || x.referenceCode === itemId) && x.status === 'approved');
      if (!target) {
        return { status: 404 as const };
      }

      const duplicate = existingApps.some(
        (a) =>
          a &&
          typeof a === 'object' &&
          (a as { itemId?: unknown }).itemId === target.id &&
          (a as { candidateUserId?: unknown }).candidateUserId === candidateUserId,
      );
      if (duplicate) {
        return { status: 409 as const };
      }

      const currentCount = existingApps.filter(
        (a) => a && typeof a === 'object' && (a as { itemId?: unknown }).itemId === target.id,
      ).length;
      const formQuotaLimit = Math.max(1, Number(target.data?.billing?.formQuantity) || 1000);
      if (currentCount >= formQuotaLimit) {
        return { status: 403 as const, currentCount, formQuotaLimit };
      }

      const nowIso = new Date().toISOString();
      const prefix = target.kind === 'scholarship' ? 'APP-SCH' : 'APP-JOB';
      const applicationCode = `${prefix}-${new Date().getFullYear()}-${randomUUID().slice(0, 6).toUpperCase()}`;
      const applicationRecord = {
        id: randomUUID(),
        applicationCode,
        otrRegistrationNumber: canonicalOtrNumber,
        candidateUserId,
        itemId: target.id,
        referenceCode: target.referenceCode,
        kind: target.kind,
        title: resolveLaunchTitle(target.data),
        applicantName: parsed.data.applicantName,
        mobile: parsed.data.mobile,
        email: parsed.data.email,
        selectedPost: parsed.data.selectedPost,
        answers: parsed.data.answers,
        documentCheckStatus: 'pending',
        documentCheckRemarks: '',
        documentCheckedAt: null,
        documentCheckedBy: null,
        submittedAt: nowIso,
      };

      await saveInstituteLaunchApplications(client, instituteId, [applicationRecord, ...existingApps]);
      return {
        status: 201 as const,
        applicationRecord,
        applicationsCount: currentCount + 1,
        formQuotaLimit,
      };
    });

    if (txResult.status === 404) {
      response.status(404).json({ error: 'This application form is not active or has not been approved yet.' });
      return;
    }
    if (txResult.status === 409) {
      response.status(409).json({
        error: 'An application with this OTR Registration Number has already been submitted for this form.',
      });
      return;
    }
    if (txResult.status === 403) {
      response.status(403).json({
        error: `Form limit reached (${txResult.currentCount}/${txResult.formQuotaLimit}). This form is now locked. Organisation must request Super Admin permission to unlock additional forms.`,
        quotaReached: true,
        applicationsCount: txResult.currentCount,
        formQuotaLimit: txResult.formQuotaLimit,
      });
      return;
    }

    response.status(201).json({
      application: {
        ...txResult.applicationRecord,
        organisationName: orgName,
      },
      applicationsCount: txResult.applicationsCount,
      formQuotaLimit: txResult.formQuotaLimit,
    });
  }));

  // 11. Organisation requests Super Admin permission to increase locked form quota
  const requestQuotaSchema = z.object({
    requestedExtraForms: z.coerce.number().int().min(10).max(500_000),
    utrNumber: z.string().trim().max(80).optional().default(''),
    note: z.string().trim().max(400).optional().default(''),
  }).strict();

  router.post('/center/launch-portal/items/:id/request-quota', ...CENTER, requireCenterPermission('launch_portal:write'), asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const itemId = String(request.params.id || '').trim();
    const parsed = requestQuotaSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid quota request.' });
      return;
    }

    const txResult = await runAuditedTransaction(database, async (client) => {
      const { items } = await loadInstituteLaunches(client, user.id, true);
      const idx = items.findIndex((x) => x.id === itemId);
      if (idx < 0) {
        return { status: 404 as const };
      }
      if (items[idx].status !== 'approved') {
        return { status: 403 as const };
      }
      const nowIso = new Date().toISOString();
      const updated: LaunchPortalRecord = {
        ...items[idx],
        quotaRequest: {
          requestedExtraForms: parsed.data.requestedExtraForms,
          utrNumber: parsed.data.utrNumber,
          note: parsed.data.note,
          requestedAt: nowIso,
        },
        updatedAt: nowIso,
      };
      const nextList = items.map((x, i) => (i === idx ? updated : x));
      await saveInstituteLaunches(client, user.id, nextList);
      await recordAuditEvent(client, {
        action: 'launch_portal.item_saved',
        actor: auditActor(request),
        organizationId: user.id,
        resourceId: itemId,
        metadata: {
          reference_code: updated.referenceCode,
          kind: updated.kind,
          status: 'quota_requested',
          title: `+${parsed.data.requestedExtraForms} forms requested`,
        },
      });
      return { status: 200 as const, updated, nextList };
    });

    if (txResult.status === 404) {
      response.status(404).json({ error: 'Launch record not found.' });
      return;
    }
    if (txResult.status === 403) {
      response.status(403).json({ error: 'Quota extension requests are only allowed for approved launches.' });
      return;
    }
    response.status(200).json({ item: txResult.updated, items: txResult.nextList });
  }));

  // 12. Super Admin grants permission to extend form quota (unlocks locked form automatically)
  const approveQuotaSchema = z.object({
    addForms: z.coerce.number().int().min(1).max(1_000_000),
    remarks: z.string().trim().max(400).optional().default(''),
  }).strict();

  router.post('/admin/launch-portal/:instituteId/:itemId/quota', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const authUser = (request as AuthenticatedRequest).user!;
    const instituteId = String(request.params.instituteId || '').trim();
    const itemId = String(request.params.itemId || '').trim();
    if (!UUID_RE.test(instituteId)) {
      response.status(400).json({ error: 'Invalid institute ID.' });
      return;
    }
    const parsed = approveQuotaSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid quota increment.' });
      return;
    }

    const txResult = await runAuditedTransaction(database, async (client) => {
      const { items } = await loadInstituteLaunches(client, instituteId, true);
      const idx = items.findIndex((x) => x.id === itemId);
      if (idx < 0) {
        return { notFound: true as const };
      }
      const cur = items[idx];
      const curQty = Math.max(1, Number(cur.data?.billing?.formQuantity) || 1000);
      const nextQty = curQty + parsed.data.addForms;
      const nowIso = new Date().toISOString();
      const updated: LaunchPortalRecord = {
        ...cur,
        data: {
          ...cur.data,
          billing: {
            serviceMode: cur.data.billing?.serviceMode ?? 'online_form_only',
            formQuantity: nextQty,
            offlineQuestionsCount: cur.data.billing?.offlineQuestionsCount ?? 0,
            offlinePagesPerPaper: cur.data.billing?.offlinePagesPerPaper ?? 0,
            includePdfNotification: cur.data.billing?.includePdfNotification ?? false,
            includeGuidanceAssistant: cur.data.billing?.includeGuidanceAssistant ?? false,
            orderPaymentUtr: cur.data.billing?.orderPaymentUtr ?? '',
            orderPaymentReceiptName: cur.data.billing?.orderPaymentReceiptName ?? '',
            orderPaymentReceiptDataUrl: cur.data.billing?.orderPaymentReceiptDataUrl ?? '',
          },
        },
        quotaRequest: null,
        adminRemarks: parsed.data.remarks || cur.adminRemarks,
        reviewedBy: authUser.loginId || authUser.id,
        reviewedAt: nowIso,
        updatedAt: nowIso,
      };
      const nextList = items.map((x, i) => (i === idx ? updated : x));
      await saveInstituteLaunches(client, instituteId, nextList);
      await recordAuditEvent(client, {
        action: 'launch_portal.decision_recorded',
        actor: auditActor(request),
        organizationId: instituteId,
        resourceId: itemId,
        metadata: {
          reference_code: updated.referenceCode,
          kind: updated.kind,
          status: 'quota_extended',
          remarks: `Extended quota by +${parsed.data.addForms} (new limit: ${nextQty})`,
        },
      });
      return { notFound: false as const, updated, nextQty };
    });

    if (txResult.notFound) {
      response.status(404).json({ error: 'Launch record not found.' });
      return;
    }
    response.status(200).json({ item: txResult.updated, newFormQuotaLimit: txResult.nextQty });
  }));

  const uploadCheckSchema = z.object({
    status: z.enum(['pending', 'verified', 'reupload_required']),
    remarks: z.string().trim().max(400).optional().default(''),
  }).strict();

  // 13. Organisation fetches submitted applications & uploaded documents for Upload Check / Cross-Check
  router.get('/center/launch-portal/items/:id/applications', ...CENTER, requireCenterPermission('launch_portal:read'), asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const itemId = String(request.params.id || '').trim();
    const { items, applications: rawApps } = await loadInstituteLaunches(database, user.id);
    const target = items.find((x) => x.id === itemId);
    if (!target) {
      response.status(404).json({ error: 'Launch record not found.' });
      return;
    }
    const applications = rawApps.filter(
      (a) => a && typeof a === 'object' && (a as { itemId?: unknown }).itemId === target.id,
    );
    response.set('Cache-Control', 'no-store').json({
      item: target,
      applications,
    });
  }));

  // 14. Organisation records Upload Check (Verified / Re-upload Required) for an application
  router.patch('/center/launch-portal/items/:id/applications/:appId/upload-check', ...CENTER, requireCenterPermission('launch_portal:write'), asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const itemId = String(request.params.id || '').trim();
    const appId = String(request.params.appId || '').trim();
    const parsed = uploadCheckSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid upload check payload.' });
      return;
    }

    const txResult = await runAuditedTransaction(database, async (client) => {
      const { applications: rawApps } = await loadInstituteLaunches(client, user.id, true);
      let updatedApp: Record<string, unknown> | null = null;
      const nowIso = new Date().toISOString();
      const nextApps = rawApps.map((app) => {
        if (
          app &&
          typeof app === 'object' &&
          (app as { id?: unknown }).id === appId &&
          (app as { itemId?: unknown }).itemId === itemId
        ) {
          updatedApp = {
            ...(app as Record<string, unknown>),
            documentCheckStatus: parsed.data.status,
            documentCheckRemarks: parsed.data.remarks,
            documentCheckedAt: nowIso,
            documentCheckedBy: user.loginId || user.id,
          };
          return updatedApp;
        }
        return app;
      });
      if (!updatedApp) {
        return { notFound: true as const };
      }
      await saveInstituteLaunchApplications(client, user.id, nextApps);
      return { notFound: false as const, updatedApp };
    });

    if (txResult.notFound) {
      response.status(404).json({ error: 'Application not found.' });
      return;
    }
    response.status(200).json({ application: txResult.updatedApp });
  }));

  // 15. Super Admin fetches submitted applications & uploaded documents for Cross-Check
  router.get('/admin/launch-portal/:instituteId/:itemId/applications', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const instituteId = String(request.params.instituteId || '').trim();
    const itemId = String(request.params.itemId || '').trim();
    if (!UUID_RE.test(instituteId)) {
      response.status(400).json({ error: 'Invalid institute ID.' });
      return;
    }
    const { items, applications: rawApps } = await loadInstituteLaunches(database, instituteId);
    const target = items.find((x) => x.id === itemId);
    if (!target) {
      response.status(404).json({ error: 'Launch record not found.' });
      return;
    }
    const applications = rawApps.filter(
      (a) => a && typeof a === 'object' && (a as { itemId?: unknown }).itemId === target.id,
    );
    response.set('Cache-Control', 'no-store').json({
      item: target,
      applications,
    });
  }));

  // 16. Super Admin records Upload Check (Verified / Re-upload Required) for an application
  router.patch('/admin/launch-portal/:instituteId/:itemId/applications/:appId/upload-check', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const authUser = (request as AuthenticatedRequest).user!;
    const instituteId = String(request.params.instituteId || '').trim();
    const itemId = String(request.params.itemId || '').trim();
    const appId = String(request.params.appId || '').trim();
    if (!UUID_RE.test(instituteId)) {
      response.status(400).json({ error: 'Invalid institute ID.' });
      return;
    }
    const parsed = uploadCheckSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid upload check payload.' });
      return;
    }

    const txResult = await runAuditedTransaction(database, async (client) => {
      const { applications: rawApps } = await loadInstituteLaunches(client, instituteId, true);
      let updatedApp: Record<string, unknown> | null = null;
      const nowIso = new Date().toISOString();
      const nextApps = rawApps.map((app) => {
        if (
          app &&
          typeof app === 'object' &&
          (app as { id?: unknown }).id === appId &&
          (app as { itemId?: unknown }).itemId === itemId
        ) {
          updatedApp = {
            ...(app as Record<string, unknown>),
            documentCheckStatus: parsed.data.status,
            documentCheckRemarks: parsed.data.remarks,
            documentCheckedAt: nowIso,
            documentCheckedBy: authUser.loginId || authUser.id,
          };
          return updatedApp;
        }
        return app;
      });
      if (!updatedApp) {
        return { notFound: true as const };
      }
      await saveInstituteLaunchApplications(client, instituteId, nextApps);
      return { notFound: false as const, updatedApp };
    });

    if (txResult.notFound) {
      response.status(404).json({ error: 'Application not found.' });
      return;
    }
    response.status(200).json({ application: txResult.updatedApp });
  }));

  return router;
}
