// ELTNOY 9-Step CSR Funding Application Backend
// Persists applications in `website_content.draft_json -> 'csrFundingApplications'`
// (private to the Organisation & Super Admin; works immediately on existing PostgreSQL grants).
import { randomUUID } from 'node:crypto';
import express, { type NextFunction, type Request, type RequestHandler, type Response, type Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { requireAuth, requireRoles, requireSuperAdmin, type AuthenticatedRequest } from './auth.js';
import { auditActor, recordAuditEvent, runAuditedTransaction } from './audit.js';
import { pool } from './db.js';
import { buildPdfFromBlocks } from './docUtility.js';
import {
  computeCsrBudgetSummary,
  generateAiCsrProjectReport,
  maskAccountNumber,
  type CsrApplicationStatus,
  type CsrFundingApplicationRecord,
  type CsrFundingFormData,
} from '../src/utils/csrFunding.js';
import { requireCenterPermission } from './centerRbac.js';

type Row = Record<string, unknown>;
interface QueryClient {
  query(text: string, values?: unknown[]): Promise<{ rows: Row[]; rowCount?: number | null }>;
}
export interface CsrFundingPool extends QueryClient {
  connect(): Promise<QueryClient & { release(): void }>;
}

const CENTER = [requireAuth, requireRoles('center')] as const;
const SUPER_ADMIN = [requireAuth, requireRoles('official'), requireSuperAdmin] as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EDITABLE_CSR_STATUSES = new Set<CsrApplicationStatus>(['draft', 'changes_requested']);

const budgetItemSchema = z.object({
  id: z.string().trim().min(1).max(60),
  category: z.string().trim().max(100),
  description: z.string().trim().max(240),
  quantity: z.coerce.number().min(0).max(100_000),
  unitCostInr: z.coerce.number().min(0).max(1_000_000_000),
});

const prevProjectSchema = z.object({
  id: z.string().trim().min(1).max(60),
  projectTitle: z.string().trim().max(180),
  fundingAgency: z.string().trim().max(140),
  year: z.string().trim().max(20),
  amountInr: z.coerce.number().min(0).max(1_000_000_000),
  impactSummary: z.string().trim().max(300),
});

const checklistDocSchema = z.object({
  key: z.string().trim().min(1).max(60),
  label: z.string().trim().min(1).max(180),
  required: z.boolean(),
  attached: z.boolean(),
  fileName: z.string().trim().max(180),
  fileSizeBytes: z.coerce.number().int().min(0).max(10_000_000),
  uploadedAt: z.string().nullable(),
});

const csrFormDataSchema = z.object({
  organisationName: z.string().trim().max(180).default(''),
  registrationType: z.enum(['Trust', 'Society', 'Section 8 Company', 'Other']).default('Trust'),
  registrationNumber: z.string().trim().max(100).default(''),
  registrationDate: z.string().trim().max(20).default(''),
  panNumber: z.string().trim().max(20).default(''),
  csr1Number: z.string().trim().max(40).default(''),
  darpanId: z.string().trim().max(40).default(''),
  has12A: z.boolean().default(false),
  has80G: z.boolean().default(false),
  hasFcra: z.boolean().default(false),
  state: z.string().trim().max(80).default(''),
  city: z.string().trim().max(80).default(''),
  address: z.string().trim().max(300).default(''),
  website: z.string().trim().max(200).default(''),

  chairmanName: z.string().trim().max(140).default(''),
  directorName: z.string().trim().max(140).default(''),
  treasurerName: z.string().trim().max(140).default(''),
  authorisedRepresentative: z.string().trim().max(140).default(''),
  designation: z.string().trim().max(100).default(''),
  contactNumber: z.string().trim().max(30).default(''),
  emailAddress: z.string().trim().max(140).default(''),
  totalEmployees: z.coerce.number().int().min(0).max(100_000).default(0),
  totalVolunteers: z.coerce.number().int().min(0).max(1_000_000).default(0),
  yearsOfExperience: z.coerce.number().int().min(0).max(150).default(0),

  projectTitle: z.string().trim().max(200).default(''),
  focusSector: z.string().trim().max(120).default('Education (शिक्षा)'),
  projectLocation: z.string().trim().max(180).default(''),
  durationMonths: z.coerce.number().int().min(1).max(120).default(12),
  targetBeneficiaries: z.coerce.number().int().min(0).max(10_000_000).default(0),
  targetCsrCompanies: z.string().trim().max(300).default(''),
  problemStatement: z.string().trim().max(2500).default(''),
  objectives: z.string().trim().max(2500).default(''),
  expectedImpact: z.string().trim().max(2500).default(''),

  budgetItems: z.array(budgetItemSchema).max(40).default([]),
  ownContributionInr: z.coerce.number().min(0).max(1_000_000_000).default(0),

  previousProjects: z.array(prevProjectSchema).max(20).default([]),
  keyAchievements: z.string().trim().max(2000).default(''),

  bankAccountHolder: z.string().trim().max(160).default(''),
  bankName: z.string().trim().max(140).default(''),
  bankBranch: z.string().trim().max(140).default(''),
  accountNumber: z.string().trim().max(40).default(''),
  ifscCode: z.string().trim().max(20).default(''),
  accountType: z.enum(['Savings', 'Current', 'FCRA Dedicated']).default('Current'),

  keyMilestones: z.string().trim().max(2000).default(''),
  reportingFrequency: z.enum(['Monthly', 'Quarterly', 'Half-Yearly', 'Annual']).default('Quarterly'),
  auditMechanism: z.string().trim().max(1000).default(''),
  impactMeasurementMethod: z.string().trim().max(1500).default(''),
  fieldVerificationPlan: z.string().trim().max(1500).default(''),

  documents: z.array(checklistDocSchema).max(20).default([]),

  aiProjectReport: z.string().trim().max(8000).default(''),
  declarationAccepted: z.boolean().default(false),
  signatoryName: z.string().trim().max(140).default(''),
  signatoryPlace: z.string().trim().max(120).default(''),
});

const saveApplicationSchema = z.object({
  id: z.string().trim().max(80).optional(),
  submit: z.boolean().default(false),
  currentStep: z.coerce.number().int().min(1).max(9).default(1),
  data: csrFormDataSchema,
}).strict();

const adminStatusSchema = z.object({
  status: z.enum(['under_review', 'forwarded_to_csr', 'approved', 'changes_requested']),
  note: z.string().trim().max(500).optional(),
}).strict();

function asyncRoute(handler: (request: Request, response: Response) => Promise<void>): RequestHandler {
  return (request, response, next: NextFunction) => {
    void handler(request, response).catch(next);
  };
}

async function loadInstituteCsrApps(
  db: QueryClient,
  instituteId: string,
  lockForUpdate = false,
): Promise<{ applications: CsrFundingApplicationRecord[] }> {
  const { rows } = await db.query(
    `SELECT draft_json->'csrFundingApplications' AS apps
     FROM website_content
     WHERE institute_id = $1
     LIMIT 1${lockForUpdate ? ' FOR UPDATE' : ''}`,
    [instituteId],
  );
  const rawList = Array.isArray(rows[0]?.apps) ? rows[0].apps : [];
  const applications = rawList.filter((item): item is CsrFundingApplicationRecord =>
    Boolean(item && typeof item === 'object' && typeof (item as CsrFundingApplicationRecord).id === 'string'),
  );
  return { applications };
}

async function saveInstituteCsrApps(
  db: QueryClient,
  instituteId: string,
  applications: CsrFundingApplicationRecord[],
): Promise<void> {
  const payload = JSON.stringify(applications.slice(0, 30));
  await db.query(
    `INSERT INTO website_content (institute_id, draft_json, updated_at)
     VALUES ($1, jsonb_build_object('csrFundingApplications', $2::jsonb), NOW())
     ON CONFLICT (institute_id) DO UPDATE SET
       draft_json = jsonb_set(
         COALESCE(website_content.draft_json, '{}'::jsonb),
         '{csrFundingApplications}',
         $2::jsonb,
         true
       ),
       updated_at = NOW()`,
    [instituteId, payload],
  );
}

function buildCsrPdfBuffer(app: CsrFundingApplicationRecord): Buffer {
  const d = app.data;
  const budget = computeCsrBudgetSummary(d.budgetItems, d.ownContributionInr);
  const reportText = d.aiProjectReport.trim() || generateAiCsrProjectReport(d);
  const blocks: Array<{ text: string; heading: boolean }> = [
    { text: `Reference: ${app.referenceCode} | Status: ${app.status.toUpperCase()}`, heading: false },
    { text: '1. ORGANISATION DETAILS', heading: true },
    { text: `Organisation: ${d.organisationName || '-'} (${d.registrationType})`, heading: false },
    { text: `Reg. No: ${d.registrationNumber || '-'} | Reg Date: ${d.registrationDate || '-'} | PAN: ${d.panNumber || '-'}`, heading: false },
    { text: `CSR-1: ${d.csr1Number || '-'} | Darpan ID: ${d.darpanId || '-'} | 12A: ${d.has12A ? 'Yes' : 'No'} | 80G: ${d.has80G ? 'Yes' : 'No'} | FCRA: ${d.hasFcra ? 'Yes' : 'No'}`, heading: false },
    { text: `Location: ${d.city || '-'}, ${d.state || '-'} | Address: ${d.address || '-'}`, heading: false },
    { text: '2. MANAGEMENT DETAILS', heading: true },
    { text: `Chairman/President: ${d.chairmanName || '-'} | Director/Secretary: ${d.directorName || '-'} | Treasurer: ${d.treasurerName || '-'}`, heading: false },
    { text: `Authorised Representative: ${d.authorisedRepresentative || '-'} (${d.designation || '-'})`, heading: false },
    { text: `Contact: ${d.contactNumber || '-'} | Email: ${d.emailAddress || '-'}`, heading: false },
    { text: `Employees: ${d.totalEmployees} | Volunteers: ${d.totalVolunteers} | Experience: ${d.yearsOfExperience} years`, heading: false },
    { text: '3. PROJECT DETAILS', heading: true },
    { text: `Project Title: ${d.projectTitle || '-'} | Sector: ${d.focusSector}`, heading: false },
    { text: `Location: ${d.projectLocation || '-'} | Duration: ${d.durationMonths} months | Beneficiaries: ${d.targetBeneficiaries}`, heading: false },
    { text: `Target CSR Companies: ${d.targetCsrCompanies || '-'}`, heading: false },
    { text: `Problem Statement: ${d.problemStatement || '-'}`, heading: false },
    { text: `Objectives: ${d.objectives || '-'}`, heading: false },
    { text: `Expected Impact: ${d.expectedImpact || '-'}`, heading: false },
    { text: '4. PROJECT BUDGET SUMMARY', heading: true },
    ...d.budgetItems.map((item, idx) => ({
      text: `${idx + 1}. [${item.category}] ${item.description} - Qty ${item.quantity} x Rs. ${item.unitCostInr} = Rs. ${Math.round(item.quantity * item.unitCostInr).toLocaleString('en-IN')}`,
      heading: false,
    })),
    { text: `Total Budget: Rs. ${budget.totalBudgetInr.toLocaleString('en-IN')} | Own Contribution: Rs. ${budget.ownContributionInr.toLocaleString('en-IN')} | CSR Requested: Rs. ${budget.csrRequestedInr.toLocaleString('en-IN')}`, heading: false },
    { text: '5. BANK & COMPLIANCE DETAILS', heading: true },
    { text: `Account Holder: ${d.bankAccountHolder || '-'} | Bank: ${d.bankName || '-'} (${d.bankBranch || '-'})`, heading: false },
    { text: `Account No: ${maskAccountNumber(d.accountNumber)} | IFSC: ${d.ifscCode || '-'} | Type: ${d.accountType}`, heading: false },
    { text: '6. MONITORING & EVALUATION', heading: true },
    { text: `Milestones: ${d.keyMilestones || '-'}`, heading: false },
    { text: `Reporting: ${d.reportingFrequency} | Audit: ${d.auditMechanism || '-'}`, heading: false },
    { text: `Impact Measurement: ${d.impactMeasurementMethod || '-'}`, heading: false },
    { text: '7. DOCUMENT CHECKLIST', heading: true },
    ...d.documents.map((doc) => ({
      text: `[${doc.attached ? 'READY' : 'PENDING'}] ${doc.label}${doc.fileName ? ` (${doc.fileName})` : ''}`,
      heading: false,
    })),
    { text: '8. CSR PROJECT PROPOSAL REPORT', heading: true },
    { text: reportText, heading: false },
    { text: '9. DECLARATION', heading: true },
    { text: `Declared by: ${d.signatoryName || d.authorisedRepresentative || '-'} | Place: ${d.signatoryPlace || d.city || '-'} | Accepted: ${d.declarationAccepted ? 'Yes' : 'No'}`, heading: false },
  ];
  return buildPdfFromBlocks(blocks, `ELTNOY CSR FUNDING APPLICATION - ${d.organisationName || app.referenceCode}`);
}

export function createCsrFundingRouter(database: CsrFundingPool = pool): Router {
  const router = express.Router();

  const csrPdfLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many CSR PDF requests. Please try again in a few minutes.' },
  });

  // 1. Organisation lists its CSR Funding applications
  router.get('/center/csr-funding/applications', ...CENTER, requireCenterPermission('csr:read'), asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const { applications } = await loadInstituteCsrApps(database, user.id);
    response.set('Cache-Control', 'no-store').json({ applications });
  }));

  // 2. Organisation saves a draft or submits a 9-step CSR Funding application
  router.post('/center/csr-funding/applications', ...CENTER, requireCenterPermission('csr:write'), asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const parsed = saveApplicationSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid CSR application payload.' });
      return;
    }

    const { id, submit, currentStep, data } = parsed.data;
    if (submit) {
      if (!data.organisationName.trim() || !data.projectTitle.trim()) {
        response.status(400).json({ error: 'Organisation Name and Project Title are required before submitting.' });
        return;
      }
      if (!data.authorisedRepresentative.trim() || !data.contactNumber.trim()) {
        response.status(400).json({ error: 'Authorised Representative and Contact Number (Step 2) are required.' });
        return;
      }
      if (!data.declarationAccepted) {
        response.status(400).json({ error: 'Please accept the Declaration in Step 9 before submitting.' });
        return;
      }
    }

    const nowIso = new Date().toISOString();
    const budget = computeCsrBudgetSummary(data.budgetItems, data.ownContributionInr);
    const year = new Date().getUTCFullYear();

    const txResult = await runAuditedTransaction(database, async (client) => {
      const { applications } = await loadInstituteCsrApps(client, user.id, true);
      const existingIdx = id ? applications.findIndex((a) => a.id === id) : -1;
      const existing = existingIdx >= 0 ? applications[existingIdx] : null;

      if (existing && !EDITABLE_CSR_STATUSES.has(existing.status)) {
        return { conflict: true as const, currentStatus: existing.status };
      }

      const appId = existing?.id ?? randomUUID();
      const refCode = existing?.referenceCode || `CSR-${year}-${appId.slice(0, 6).toUpperCase()}`;
      const nextStatus: CsrApplicationStatus = submit
        ? 'submitted'
        : (existing?.status === 'changes_requested' ? 'changes_requested' : 'draft');

      const record: CsrFundingApplicationRecord = {
        id: appId,
        referenceCode: refCode,
        status: nextStatus,
        currentStep,
        data: data as CsrFundingFormData,
        totalBudgetInr: budget.totalBudgetInr,
        csrRequestedInr: budget.csrRequestedInr,
        adminNote: existing?.adminNote ?? '',
        createdAt: existing?.createdAt ?? nowIso,
        updatedAt: nowIso,
        submittedAt: submit ? nowIso : (existing?.submittedAt ?? null),
      };

      const nextList = existingIdx >= 0
        ? applications.map((item, idx) => (idx === existingIdx ? record : item))
        : [record, ...applications];

      await saveInstituteCsrApps(client, user.id, nextList);
      await recordAuditEvent(client, {
        action: 'csr_funding.application_saved',
        actor: auditActor(request),
        organizationId: user.id,
        resourceId: appId,
        metadata: {
          reference_code: refCode,
          status: nextStatus,
          csr_requested_inr: budget.csrRequestedInr,
        },
      });

      return { conflict: false as const, isUpdate: Boolean(existing), record, applications: nextList };
    });

    if (txResult.conflict) {
      response.status(409).json({
        error: `Cannot modify CSR application in "${txResult.currentStatus.replace(/_/g, ' ')}" status.`,
      });
      return;
    }

    response.status(txResult.isUpdate ? 200 : 201).json({
      application: txResult.record,
      applications: txResult.applications,
    });
  }));

  // 3. Organisation generates & downloads real A4 CSR File PDF
  router.post('/center/csr-funding/applications/:id/pdf', ...CENTER, requireCenterPermission('csr:write'), csrPdfLimiter, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const appId = String(request.params.id || '').trim();
    const { applications } = await loadInstituteCsrApps(database, user.id);
    const app = applications.find((a) => a.id === appId);
    if (!app) {
      response.status(404).json({ error: 'CSR application not found. Save draft first before generating PDF.' });
      return;
    }
    const pdfBuffer = buildCsrPdfBuffer(app);
    response.status(200).json({
      fileName: `${app.referenceCode}-CSR-Application.pdf`,
      mimeType: 'application/pdf',
      sizeBytes: pdfBuffer.length,
      base64: pdfBuffer.toString('base64'),
    });
  }));

  // 4. Super Admin lists all submitted CSR Funding applications
  router.get('/admin/csr-funding/applications', ...SUPER_ADMIN, asyncRoute(async (_request, response) => {
    const { rows } = await database.query(
      `SELECT u.id AS institute_id, u.display_name, u.contact_email, wc.draft_json->'csrFundingApplications' AS apps
       FROM users u
       LEFT JOIN website_content wc ON wc.institute_id = u.id
       WHERE u.role = 'center'
         AND wc.draft_json ? 'csrFundingApplications'
       ORDER BY wc.updated_at DESC NULLS LAST
       LIMIT 200`,
    );
    const items: Array<{ instituteId: string; instituteName: string; email: string; application: CsrFundingApplicationRecord }> = [];
    for (const row of rows) {
      const list = Array.isArray(row.apps) ? (row.apps as CsrFundingApplicationRecord[]) : [];
      for (const app of list) {
        if (app && typeof app.id === 'string') {
          items.push({
            instituteId: String(row.institute_id),
            instituteName: String(row.display_name || ''),
            email: String(row.contact_email || ''),
            application: app,
          });
        }
      }
    }
    response.set('Cache-Control', 'no-store').json({ items });
  }));

  // 5. Super Admin updates CSR Funding application status
  router.post('/admin/csr-funding/:instituteId/:appId/status', ...SUPER_ADMIN, asyncRoute(async (request, response) => {
    const instituteId = String(request.params.instituteId || '').trim();
    const appId = String(request.params.appId || '').trim();
    if (!UUID_RE.test(instituteId)) {
      response.status(400).json({ error: 'Invalid institute ID.' });
      return;
    }
    const parsed = adminStatusSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid status update.' });
      return;
    }
    const txResult = await runAuditedTransaction(database, async (client) => {
      const { applications } = await loadInstituteCsrApps(client, instituteId, true);
      const idx = applications.findIndex((a) => a.id === appId);
      if (idx < 0) {
        return { notFound: true as const };
      }
      const updated: CsrFundingApplicationRecord = {
        ...applications[idx],
        status: parsed.data.status,
        adminNote: parsed.data.note ?? applications[idx].adminNote,
        updatedAt: new Date().toISOString(),
      };
      const nextList = applications.map((item, i) => (i === idx ? updated : item));
      await saveInstituteCsrApps(client, instituteId, nextList);
      await recordAuditEvent(client, {
        action: 'csr_funding.status_updated',
        actor: auditActor(request),
        organizationId: instituteId,
        resourceId: appId,
        metadata: {
          reference_code: updated.referenceCode,
          status: updated.status,
          note: updated.adminNote,
        },
      });
      return { notFound: false as const, updated };
    });
    if (txResult.notFound) {
      response.status(404).json({ error: 'CSR application not found.' });
      return;
    }
    response.status(200).json({ application: txResult.updated });
  }));

  return router;
}
