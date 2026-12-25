import { randomUUID } from 'node:crypto';
import express, { type NextFunction, type Request, type RequestHandler, type Response, type Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { auditActor } from './audit.js';
import { requireAuth, requireRoles, requireSuperAdmin, type AuthenticatedRequest } from './auth.js';
import { requireCenterPermission } from './centerRbac.js';
import { pool } from './db.js';
import {
  decideStorageOrderBySuperAdmin,
  ensureLmsStoragePaymentTables,
  initiateStoragePurchase,
  listInstituteStorageOrders,
  LMS_STORAGE_ADDON_PLANS,
  processRazorpayStorageWebhook,
  StoragePaymentError,
  verifyAndFulfillRazorpayStorageOrder,
  type TransactionalPool,
} from './lmsStoragePayments.js';
import { buildWhatsAppReceiptUrl, generateReceiptPdf } from './registrationPdf.js';

type Row = Record<string, unknown>;

export interface ErpLmsQueryClient {
  query(text: string, values?: unknown[]): Promise<{ rows: Row[] }>;
}

const CENTER_ONLY = [requireAuth, requireRoles('center')] as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const ERP_LMS_MODULE_SUITES = {
  'erp-students': 'erp',
  'erp-batches': 'erp',
  'erp-attendance': 'erp',
  'erp-fees': 'erp',
  'erp-faculty': 'erp',
  'erp-notices': 'erp',
  'erp-timetable': 'erp',
  'erp-homework': 'erp',
  'erp-exams': 'erp',
  'erp-transport': 'erp',
  'erp-departments': 'erp',
  'erp-placements': 'erp',
  'erp-library': 'erp',
  'erp-hostel': 'erp',
  'ind-products': 'erp',
  'ind-orders': 'erp',
  'ind-hr': 'erp',
  'ind-quality': 'erp',
  'gov-schemes': 'erp',
  'gov-tenders': 'erp',
  'gov-circulars': 'erp',
  'gov-citizen': 'erp',
  'psu-projects': 'erp',
  'psu-tenders': 'erp',
  'psu-recruitment': 'erp',
  'psu-compliance': 'erp',
  'lms-courses': 'lms',
  'lms-materials': 'lms',
  'lms-assignments': 'lms',
  'school-banners': 'lms',
  'school-coupons': 'lms',
  'school-landing-pages': 'lms',
  'school-campaigns': 'lms',
} as const;

export type ErpLmsModuleId = keyof typeof ERP_LMS_MODULE_SUITES;
const VALID_MODULE_IDS = Object.keys(ERP_LMS_MODULE_SUITES) as [ErpLmsModuleId, ...ErpLmsModuleId[]];

const ALLOWED_ERP_RECORD_ORG_TYPES = new Set(['ET-001', 'ET-004', 'ET-005', 'ET-006', 'ET-007', 'ET-008']);
const ALLOWED_EDU_ORG_TYPES = new Set(['ET-001', 'ET-004', 'ET-005']);

const TEMPLATE_TO_ORG_CODE: Record<string, string> = {
  school: 'ET-001',
  ngo: 'ET-002',
  hospital: 'ET-003',
  college: 'ET-004',
  academy: 'ET-005',
  coaching: 'ET-005',
  industry: 'ET-006',
  university: 'ET-006',
  government: 'ET-007',
  govt: 'ET-007',
  skill: 'ET-007',
  psu: 'ET-008',
  corporate: 'ET-008',
};

export const OFFICIAL_RECORDING_CREDIT_PACKS = {
  'starter-10': { id: 'starter-10', label: 'Starter Pack', credits: 10, priceInr: 499 },
  'growth-30': { id: 'growth-30', label: 'Growth Pack', credits: 30, priceInr: 1299 },
  'campus-100': { id: 'campus-100', label: 'Campus Pack', credits: 100, priceInr: 3499 },
} as const;

type CreditPackId = keyof typeof OFFICIAL_RECORDING_CREDIT_PACKS;
const VALID_PACK_IDS = Object.keys(OFFICIAL_RECORDING_CREDIT_PACKS) as [CreditPackId, ...CreditPackId[]];

class ErpLmsRouteError extends Error {
  status: number;
  extras?: Record<string, unknown>;

  constructor(status: number, message: string, extras?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.extras = extras;
  }
}

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isSafeObsRtmpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return (
      parsed.protocol === 'rtmp:' ||
      parsed.protocol === 'rtmps:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'https:'
    );
  } catch {
    return false;
  }
}

function measureDataUrlBytes(dataUrl: string): number {
  const trimmed = dataUrl.trim();
  if (!trimmed) return 0;
  const commaIdx = trimmed.indexOf(',');
  if (commaIdx === -1) return Buffer.byteLength(trimmed, 'utf8');
  const header = trimmed.slice(0, commaIdx).toLowerCase();
  const payload = trimmed.slice(commaIdx + 1);
  if (header.includes(';base64')) {
    const clean = payload.replace(/\s+/g, '');
    const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
    return Math.max(0, Math.floor((clean.length * 3) / 4) - padding);
  }
  try {
    return Buffer.byteLength(decodeURIComponent(payload), 'utf8');
  } catch {
    return Buffer.byteLength(payload, 'utf8');
  }
}

function asyncRoute(handler: (request: Request, response: Response) => Promise<void>): RequestHandler {
  return (request, response, next: NextFunction) => {
    handler(request, response).catch((error) => {
      if (error instanceof ErpLmsRouteError) {
        response.status(error.status).json({ error: error.message, ...(error.extras ?? {}) });
        return;
      }
      next(error);
    });
  };
}

const isoDate = (value: unknown): string =>
  value instanceof Date
    ? value.toISOString().slice(0, 10)
    : value
      ? String(value).slice(0, 10)
      : new Date().toISOString().slice(0, 10);

const isoTimestamp = (value: unknown): string | null =>
  value instanceof Date ? value.toISOString() : value ? String(value) : null;

function formatDisplayTime(value: unknown): string {
  const date = value instanceof Date ? value : new Date(String(value ?? Date.now()));
  if (Number.isNaN(date.getTime())) return 'Active';
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

async function resolveInstituteMeta(
  database: ErpLmsQueryClient,
  instituteId: string,
): Promise<{ orgTypeCode: string; instituteName: string; centerCode: string }> {
  const [userRes, websiteRes, identRes, profileRes] = await Promise.all([
    database.query('SELECT display_name, login_id FROM users WHERE id = $1 LIMIT 1', [instituteId]).catch(() => ({ rows: [] as Row[] })),
    database.query('SELECT organization_type_code, site_template, title FROM institute_websites WHERE institute_id = $1 LIMIT 1', [instituteId]).catch(() => ({ rows: [] as Row[] })),
    database.query('SELECT organization_type_code, institute_code FROM institute_identifiers WHERE institute_id = $1 LIMIT 1', [instituteId]).catch(() => ({ rows: [] as Row[] })),
    database.query('SELECT institute_type FROM institute_identity_profiles WHERE institute_id = $1 LIMIT 1', [instituteId]).catch(() => ({ rows: [] as Row[] })),
  ]);

  const rawWebsite = String(websiteRes.rows[0]?.organization_type_code ?? '').trim().toUpperCase();
  const rawIdent = String(identRes.rows[0]?.organization_type_code ?? '').trim().toUpperCase();
  const rawProfile = String(profileRes.rows[0]?.institute_type ?? '').trim().toUpperCase();
  const rawTemplate = String(websiteRes.rows[0]?.site_template ?? '').trim().toLowerCase();

  let orgTypeCode = '';
  for (const candidate of [rawWebsite, rawIdent, rawProfile]) {
    if (/^ET-00[1-8]$/.test(candidate)) {
      orgTypeCode = candidate;
      break;
    }
  }
  if (!orgTypeCode) {
    orgTypeCode = TEMPLATE_TO_ORG_CODE[rawTemplate] || 'ET-001';
  }

  const instituteName = String(
    websiteRes.rows[0]?.title || userRes.rows[0]?.display_name || (orgTypeCode === 'ET-001' ? 'My School Campus' : 'My Coaching Academy'),
  ).trim();
  const centerCode = String(identRes.rows[0]?.institute_code || userRes.rows[0]?.login_id || instituteId).trim();

  return { orgTypeCode, instituteName, centerCode };
}

function mapRecord(row: Row) {
  return {
    id: String(row.id),
    moduleId: String(row.module_id) as ErpLmsModuleId,
    suite: String(row.suite) as 'erp' | 'lms',
    orgTypeCode: String(row.org_type_code) as 'ET-001' | 'ET-004' | 'ET-005' | 'ET-006' | 'ET-007' | 'ET-008',
    col1: String(row.col1 ?? ''),
    col2: String(row.col2 ?? '—'),
    col3: String(row.col3 ?? '—'),
    col4: String(row.col4 ?? '—'),
    col5: String(row.col5 ?? '—'),
    status: String(row.status ?? 'Active'),
    createdAt: isoDate(row.created_at),
    updatedAt: isoTimestamp(row.updated_at),
  };
}

function mapEClassSettings(row: Row) {
  const rawCode = String(row.org_type_code ?? '');
  const orgTypeCode = rawCode === 'ET-001' ? 'ET-001' : rawCode === 'ET-004' ? 'ET-004' : 'ET-005';
  return {
    id: String(row.institute_id),
    instituteId: String(row.institute_id),
    orgTypeCode: orgTypeCode as 'ET-001' | 'ET-004' | 'ET-005',
    kind: (orgTypeCode === 'ET-001' ? 'school' : 'academy') as 'school' | 'academy',
    name: String(row.institute_name ?? ''),
    centerCode: String(row.center_code ?? ''),
    city: String(row.city ?? 'Indore, MP'),
    batchTitle: String(row.batch_title ?? 'Live E-Class Batch'),
    instructorName: String(row.instructor_name ?? 'Lead Faculty'),
    monthlyFee: Number(row.monthly_fee_inr ?? 999),
    yearlyFee: Number(row.yearly_fee_inr ?? 9999),
    recordingCredits: Number(row.recording_credits ?? 0),
    isPublic: Boolean(row.is_public ?? true),
    updatedAt: isoTimestamp(row.updated_at),
  };
}

function mapEClassSession(row: Row) {
  return {
    id: String(row.id),
    instituteId: String(row.institute_id),
    title: String(row.title ?? ''),
    instructor: String(row.instructor ?? 'Lead Faculty'),
    scheduleLabel: String(row.schedule_label ?? 'Live Now'),
    recorded: Boolean(row.recorded),
    status: String(row.status ?? 'live') as 'live' | 'scheduled' | 'recorded',
    startedAt: formatDisplayTime(row.started_at),
    endedAt: isoTimestamp(row.ended_at),
  };
}

function mapCreditTxn(row: Row) {
  return {
    id: String(row.id),
    type: String(row.txn_type ?? 'recharge') as 'recharge' | 'usage',
    creditsDelta: Number(row.credits_delta ?? 0),
    amountInr: row.amount_inr === null || row.amount_inr === undefined ? undefined : Number(row.amount_inr),
    note: String(row.note ?? ''),
    createdAt: formatDisplayTime(row.created_at),
  };
}

function mapEnrollment(row: Row) {
  return {
    id: String(row.id),
    instituteId: String(row.institute_id),
    studentName: String(row.student_name ?? ''),
    rollNo: String(row.roll_no ?? ''),
    mobile: String(row.mobile ?? ''),
    plan: String(row.plan ?? 'monthly') as 'monthly' | 'yearly',
    amount: Number(row.amount_inr ?? 0),
    paidAt: formatDisplayTime(row.paid_at),
  };
}

async function ensureEClassSettingsRow(
  database: ErpLmsQueryClient,
  instituteId: string,
  meta: { orgTypeCode: string; instituteName: string; centerCode: string },
): Promise<Row> {
  const existing = await database.query(
    'SELECT * FROM institute_eclass_settings WHERE institute_id = $1 LIMIT 1',
    [instituteId],
  );
  if (existing.rows[0]) return existing.rows[0];

  const isSchool = meta.orgTypeCode === 'ET-001';
  const defaultBatch = isSchool
    ? 'Class IX–XII Live E-Class Batch'
    : 'Live Cohort & Doubt Solving Batch';
  const defaultMonthly = isSchool ? 999 : 1999;
  const defaultYearly = isSchool ? 9999 : 18999;

  const { rows } = await database.query(
    `INSERT INTO institute_eclass_settings
       (institute_id, org_type_code, institute_name, center_code, city, batch_title, instructor_name, monthly_fee_inr, yearly_fee_inr, recording_credits, is_public, updated_by)
     VALUES ($1, $2, $3, $4, 'Indore, MP', $5, 'Lead Faculty', $6, $7, 10, true, $1)
     ON CONFLICT (institute_id) DO UPDATE SET updated_at = institute_eclass_settings.updated_at
     RETURNING *`,
    [instituteId, meta.orgTypeCode, meta.instituteName, meta.centerCode, defaultBatch, defaultMonthly, defaultYearly],
  );

  // Record welcome credit balance if ledger is empty
  const ledgerCheck = await database.query(
    'SELECT id FROM institute_eclass_credit_ledger WHERE institute_id = $1 LIMIT 1',
    [instituteId],
  );
  if (!ledgerCheck.rows[0]) {
    await database.query(
      `INSERT INTO institute_eclass_credit_ledger
         (id, institute_id, txn_type, credits_delta, amount_inr, note, created_by)
       VALUES ($1, $2, 'recharge', 10, 499, 'Welcome ELTNOY Recording Credit Balance', $2)`,
      [randomUUID(), instituteId],
    );
  }

  return rows[0];
}

const createRecordSchema = z.object({
  moduleId: z.enum(VALID_MODULE_IDS),
  col1: z.string().trim().min(1, 'Primary title/name is required.').max(200),
  col2: z.string().trim().max(200).optional().default('—'),
  col3: z.string().trim().max(200).optional().default('—'),
  col4: z.string().trim().max(200).optional().default('—'),
  col5: z.string().trim().max(200).optional().default('—'),
  status: z.string().trim().min(1).max(60).optional().default('Active'),
}).strict();

const updateRecordSchema = z.object({
  col1: z.string().trim().min(1).max(200).optional(),
  col2: z.string().trim().max(200).optional(),
  col3: z.string().trim().max(200).optional(),
  col4: z.string().trim().max(200).optional(),
  col5: z.string().trim().max(200).optional(),
  status: z.string().trim().min(1).max(60).optional(),
}).strict();

const updateEClassSettingsSchema = z.object({
  batchTitle: z.string().trim().min(2, 'Enter a valid batch/course title.').max(160),
  instructorName: z.string().trim().min(2, 'Enter faculty/instructor name.').max(120),
  city: z.string().trim().min(2, 'Enter city or campus.').max(120),
  monthlyFee: z.coerce.number().int().min(1).max(500_000),
  yearlyFee: z.coerce.number().int().min(1).max(5_000_000),
}).strict();

const rechargePackSchema = z.object({
  instituteId: z.string().trim().min(1, 'Institute ID is required.').max(80),
  packId: z.enum(VALID_PACK_IDS),
}).strict();

const createSessionSchema = z.object({
  title: z.string().trim().min(2, 'Enter a Live E-Class title.').max(200),
  scheduleLabel: z.string().trim().max(120).optional().default('Live Now'),
  recorded: z.boolean().default(true),
}).strict();

const publicEnrollSchema = z.object({
  instituteId: z.string().trim().min(3).max(80),
  studentName: z.string().trim().min(2, 'Enter student full name.').max(120),
  rollNo: z.string().trim().min(2, 'Enter Roll No. or OTR ID.').max(80),
  mobile: z.string().trim().max(24).optional().default(''),
  plan: z.enum(['monthly', 'yearly']),
}).strict();

export function createErpLmsRouter(database: ErpLmsQueryClient = pool): Router {
  const router = express.Router();
  const txPool: TransactionalPool = typeof (database as Partial<TransactionalPool>).connect === 'function'
    ? (database as TransactionalPool)
    : pool;

  const publicEnrollLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many enrollment requests. Please try again in a few minutes.' },
  });

  // ===================== ERP + LMS RECORDS =====================

  router.get('/center/erp-lms/records', ...CENTER_ONLY, requireCenterPermission('erp:read'), asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const meta = await resolveInstituteMeta(database, user.id);
    if (!ALLOWED_ERP_RECORD_ORG_TYPES.has(meta.orgTypeCode)) {
      response.status(403).json({
        error: 'ERP records are available for Schools (ET-001), Colleges (ET-004), Academies (ET-005), Industry (ET-006), Government (ET-007), and PSU (ET-008).',
        code: 'ERP_LMS_ORG_TYPE_FORBIDDEN',
      });
      return;
    }

    const rawModuleId = typeof request.query.moduleId === 'string' ? request.query.moduleId.trim() : '';
    const params: unknown[] = [user.id];
    let where = 'institute_id = $1 AND removed_at IS NULL';
    if (rawModuleId && Object.prototype.hasOwnProperty.call(ERP_LMS_MODULE_SUITES, rawModuleId)) {
      params.push(rawModuleId);
      where += ` AND module_id = $${params.length}`;
    }

    const { rows } = await database.query(
      `SELECT id, module_id, suite, org_type_code, col1, col2, col3, col4, col5, status, created_at, updated_at
         FROM institute_erp_lms_records
        WHERE ${where}
        ORDER BY created_at DESC
        LIMIT 1000`,
      params,
    );

    response.json({
      orgTypeCode: meta.orgTypeCode,
      records: rows.map(mapRecord),
    });
  }));

  router.post('/center/erp-lms/records', ...CENTER_ONLY, requireCenterPermission('erp:write'), asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const meta = await resolveInstituteMeta(database, user.id);
    if (!ALLOWED_ERP_RECORD_ORG_TYPES.has(meta.orgTypeCode)) {
      response.status(403).json({
        error: 'ERP records are available for Schools (ET-001), Colleges (ET-004), Academies (ET-005), Industry (ET-006), Government (ET-007), and PSU (ET-008).',
        code: 'ERP_LMS_ORG_TYPE_FORBIDDEN',
      });
      return;
    }

    const parsed = createRecordSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid ERP/LMS record payload.' });
      return;
    }

    const d = parsed.data;
    const suite = ERP_LMS_MODULE_SUITES[d.moduleId];
    const id = randomUUID();

    const { rows } = await database.query(
      `INSERT INTO institute_erp_lms_records
         (id, institute_id, org_type_code, suite, module_id, col1, col2, col3, col4, col5, status, created_by, updated_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $2, $2)
       RETURNING id, module_id, suite, org_type_code, col1, col2, col3, col4, col5, status, created_at, updated_at`,
      [
        id,
        user.id,
        meta.orgTypeCode,
        suite,
        d.moduleId,
        d.col1,
        d.col2 || '—',
        d.col3 || '—',
        d.col4 || '—',
        d.col5 || '—',
        d.status,
      ],
    );

    response.status(201).json({ record: mapRecord(rows[0]) });
  }));

  router.patch('/center/erp-lms/records/:id', ...CENTER_ONLY, requireCenterPermission('erp:write'), asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const meta = await resolveInstituteMeta(database, user.id);
    if (!ALLOWED_ERP_RECORD_ORG_TYPES.has(meta.orgTypeCode)) {
      response.status(403).json({
        error: 'ERP records are available for Schools (ET-001), Colleges (ET-004), Academies (ET-005), Industry (ET-006), Government (ET-007), and PSU (ET-008).',
        code: 'ERP_LMS_ORG_TYPE_FORBIDDEN',
      });
      return;
    }

    const recordId = String(request.params.id ?? '');
    if (!UUID_RE.test(recordId)) {
      response.status(400).json({ error: 'Invalid record ID.' });
      return;
    }

    const parsed = updateRecordSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid update payload.' });
      return;
    }

    const d = parsed.data;
    const sets: string[] = [];
    const params: unknown[] = [];

    if (d.col1 !== undefined) { params.push(d.col1); sets.push(`col1 = $${params.length}`); }
    if (d.col2 !== undefined) { params.push(d.col2 || '—'); sets.push(`col2 = $${params.length}`); }
    if (d.col3 !== undefined) { params.push(d.col3 || '—'); sets.push(`col3 = $${params.length}`); }
    if (d.col4 !== undefined) { params.push(d.col4 || '—'); sets.push(`col4 = $${params.length}`); }
    if (d.col5 !== undefined) { params.push(d.col5 || '—'); sets.push(`col5 = $${params.length}`); }
    if (d.status !== undefined) { params.push(d.status); sets.push(`status = $${params.length}`); }

    if (sets.length === 0) {
      response.status(400).json({ error: 'No fields provided to update.' });
      return;
    }

    params.push(user.id);
    sets.push(`updated_by = $${params.length}`);
    sets.push('updated_at = now()');
    params.push(recordId, user.id);

    const { rows } = await database.query(
      `UPDATE institute_erp_lms_records
          SET ${sets.join(', ')}
        WHERE id = $${params.length - 1}
          AND institute_id = $${params.length}
          AND removed_at IS NULL
        RETURNING id, module_id, suite, org_type_code, col1, col2, col3, col4, col5, status, created_at, updated_at`,
      params,
    );

    if (!rows[0]) {
      response.status(404).json({ error: 'ERP/LMS record not found.' });
      return;
    }

    response.json({ record: mapRecord(rows[0]) });
  }));

  router.post('/center/erp-lms/records/:id/remove', ...CENTER_ONLY, requireCenterPermission('erp:write'), asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const meta = await resolveInstituteMeta(database, user.id);
    if (!ALLOWED_ERP_RECORD_ORG_TYPES.has(meta.orgTypeCode)) {
      response.status(403).json({
        error: 'ERP records are available for Schools (ET-001), Colleges (ET-004), Academies (ET-005), Industry (ET-006), Government (ET-007), and PSU (ET-008).',
        code: 'ERP_LMS_ORG_TYPE_FORBIDDEN',
      });
      return;
    }

    const recordId = String(request.params.id ?? '');
    if (!UUID_RE.test(recordId)) {
      response.status(400).json({ error: 'Invalid record ID.' });
      return;
    }

    const { rows } = await database.query(
      `UPDATE institute_erp_lms_records
          SET removed_at = now(), updated_by = $2, updated_at = now()
        WHERE id = $1
          AND institute_id = $2
          AND removed_at IS NULL
        RETURNING id`,
      [recordId, user.id],
    );

    if (!rows[0]) {
      response.status(404).json({ error: 'ERP/LMS record not found.' });
      return;
    }

    response.json({ removed: true, id: String(rows[0].id) });
  }));

  router.get('/center/erp-lms/fees/:id/receipt-pdf', ...CENTER_ONLY, requireCenterPermission('erp:read'), asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const meta = await resolveInstituteMeta(database, user.id);
    if (!ALLOWED_EDU_ORG_TYPES.has(meta.orgTypeCode)) {
      response.status(403).json({
        error: 'Fee receipt generation is available exclusively for Schools, Colleges, and Academies.',
        code: 'ERP_LMS_ORG_TYPE_FORBIDDEN',
      });
      return;
    }

    const recordId = String(request.params.id ?? '');
    if (!UUID_RE.test(recordId)) {
      response.status(400).json({ error: 'Invalid fee record ID.' });
      return;
    }

    const { rows } = await database.query(
      `SELECT id, col1, col2, col3, col4, col5, status, created_at
         FROM institute_erp_lms_records
        WHERE id = $1
          AND institute_id = $2
          AND module_id = 'erp-fees'
          AND removed_at IS NULL
        LIMIT 1`,
      [recordId, user.id],
    );

    const row = rows[0];
    if (!row) {
      response.status(404).json({ error: 'Fee record not found.' });
      return;
    }

    const refCode = `FEE-${String(row.id).slice(0, 8).toUpperCase()}`;
    const amountText = String(row.col4 || '—').trim();
    const modeAndRef = String(row.col5 || 'School Counter').trim();
    const issuedDate = row.created_at
      ? new Date(String(row.created_at)).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })
      : new Date().toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });

    const pdfBuffer = generateReceiptPdf({
      receiptType: 'Fee Receipt',
      referenceCode: refCode,
      organizationName: meta.instituteName || user.name || 'School Campus',
      organizationRegNo: meta.centerCode || undefined,
      recipientName: String(row.col1 || 'Student'),
      amountLabel: amountText,
      paymentMode: modeAndRef,
      paymentReference: refCode,
      statusLabel: String(row.status || 'Paid').toUpperCase(),
      details: [
        { label: 'Class / Batch', value: String(row.col2 || '—') },
        { label: 'Fee Term / Plan', value: String(row.col3 || 'Tuition Fee') },
        { label: 'Center Code', value: meta.centerCode || '—' },
      ],
      issuedAt: issuedDate,
    });

    response.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="Fee-Receipt-${refCode}.pdf"`,
      'Cache-Control': 'no-store',
    });
    response.send(pdfBuffer);
  }));

  // ===================== LIVE E-CLASS (AUTHENTICATED INSTITUTE DASHBOARD) =====================

  router.get('/center/live-eclass', ...CENTER_ONLY, requireCenterPermission('lms:read'), asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const meta = await resolveInstituteMeta(database, user.id);
    if (!ALLOWED_EDU_ORG_TYPES.has(meta.orgTypeCode)) {
      response.status(403).json({
        error: 'Live E-Class is available exclusively for Schools (ET-001), Colleges (ET-004), and Academies (ET-005). NGOs use non-recording Live Meet.',
        code: 'LIVE_ECLASS_ORG_TYPE_FORBIDDEN',
      });
      return;
    }

    const settingsRow = await ensureEClassSettingsRow(database, user.id, meta);
    const [sessionsRes, ledgerRes, enrollmentsRes] = await Promise.all([
      database.query(
        'SELECT * FROM institute_eclass_sessions WHERE institute_id = $1 ORDER BY created_at DESC LIMIT 200',
        [user.id],
      ),
      database.query(
        'SELECT * FROM institute_eclass_credit_ledger WHERE institute_id = $1 ORDER BY created_at DESC LIMIT 200',
        [user.id],
      ),
      database.query(
        'SELECT * FROM institute_eclass_enrollments WHERE institute_id = $1 ORDER BY paid_at DESC LIMIT 500',
        [user.id],
      ),
    ]);

    response.json({
      settings: mapEClassSettings(settingsRow),
      sessions: sessionsRes.rows.map(mapEClassSession),
      creditLedger: ledgerRes.rows.map(mapCreditTxn),
      enrollments: enrollmentsRes.rows.map(mapEnrollment),
    });
  }));

  router.put('/center/live-eclass/settings', ...CENTER_ONLY, requireCenterPermission('lms:write'), asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const meta = await resolveInstituteMeta(database, user.id);
    if (!ALLOWED_EDU_ORG_TYPES.has(meta.orgTypeCode)) {
      response.status(403).json({
        error: 'Live E-Class is available exclusively for Schools (ET-001), Colleges (ET-004), and Academies (ET-005).',
        code: 'LIVE_ECLASS_ORG_TYPE_FORBIDDEN',
      });
      return;
    }

    const parsed = updateEClassSettingsSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid fee plan settings.' });
      return;
    }

    await ensureEClassSettingsRow(database, user.id, meta);
    const d = parsed.data;
    const { rows } = await database.query(
      `UPDATE institute_eclass_settings
          SET institute_name = $2,
              center_code = $3,
              city = $4,
              batch_title = $5,
              instructor_name = $6,
              monthly_fee_inr = $7,
              yearly_fee_inr = $8,
              updated_by = $1,
              updated_at = now()
        WHERE institute_id = $1
        RETURNING *`,
      [user.id, meta.instituteName, meta.centerCode, d.city, d.batchTitle, d.instructorName, d.monthlyFee, d.yearlyFee],
    );

    response.json({ settings: mapEClassSettings(rows[0]) });
  }));

  router.post('/center/live-eclass/credits/recharge', requireAuth, requireRoles('official'), requireSuperAdmin, asyncRoute(async (request, response) => {
    const adminUser = (request as AuthenticatedRequest).user!;
    const parsed = rechargePackSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid ELTNOY Recording Credit pack.' });
      return;
    }

    const targetInstituteId = parsed.data.instituteId;
    const targetUserRes = await database.query('SELECT id FROM users WHERE id = $1 LIMIT 1', [targetInstituteId]);
    if (!targetUserRes.rows[0]) {
      response.status(404).json({ error: 'Target institute not found.' });
      return;
    }

    const meta = await resolveInstituteMeta(database, targetInstituteId);
    if (!ALLOWED_EDU_ORG_TYPES.has(meta.orgTypeCode)) {
      response.status(403).json({
        error: 'Recording credits are available exclusively for Schools (ET-001), Colleges (ET-004), and Academies (ET-005).',
        code: 'LIVE_ECLASS_ORG_TYPE_FORBIDDEN',
      });
      return;
    }

    const pack = OFFICIAL_RECORDING_CREDIT_PACKS[parsed.data.packId];
    const client = await txPool.connect();
    try {
      await client.query('BEGIN');
      await ensureEClassSettingsRow(client, targetInstituteId, meta);
      const updatedRes = await client.query(
        `UPDATE institute_eclass_settings
            SET recording_credits = recording_credits + $2,
                updated_by = $3,
                updated_at = now()
          WHERE institute_id = $1
          RETURNING *`,
        [targetInstituteId, pack.credits, adminUser.id],
      );
      const txnRes = await client.query(
        `INSERT INTO institute_eclass_credit_ledger
           (id, institute_id, txn_type, credits_delta, amount_inr, note, created_by)
         VALUES ($1, $2, 'recharge', $3, $4, $5, $6)
         RETURNING *`,
        [randomUUID(), targetInstituteId, pack.credits, pack.priceInr, `ELTNOY ${pack.label} (${pack.credits} Recording Credits)`, adminUser.id],
      );
      await client.query('COMMIT');
      response.status(201).json({
        settings: mapEClassSettings(updatedRes.rows[0]),
        transaction: mapCreditTxn(txnRes.rows[0]),
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }));

  router.post('/center/live-eclass/sessions', ...CENTER_ONLY, requireCenterPermission('lms:write'), asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const meta = await resolveInstituteMeta(database, user.id);
    if (!ALLOWED_EDU_ORG_TYPES.has(meta.orgTypeCode)) {
      response.status(403).json({
        error: 'Live E-Class hosting is available exclusively for Schools (ET-001), Colleges (ET-004), and Academies (ET-005).',
        code: 'LIVE_ECLASS_ORG_TYPE_FORBIDDEN',
      });
      return;
    }

    const parsed = createSessionSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid Live E-Class payload.' });
      return;
    }

    const d = parsed.data;
    const client = await txPool.connect();
    try {
      await client.query('BEGIN');
      const settingsRow = await ensureEClassSettingsRow(client, user.id, meta);
      let updatedSettingsRow = settingsRow;
      if (d.recorded) {
        const deducted = await client.query(
          `UPDATE institute_eclass_settings
              SET recording_credits = recording_credits - 1,
                  updated_by = $1,
                  updated_at = now()
            WHERE institute_id = $1
              AND recording_credits >= 1
            RETURNING *`,
          [user.id],
        );
        if (!deducted.rows[0]) {
          throw new ErpLmsRouteError(
            400,
            'Insufficient ELTNOY Recording Credits. Recharge credits first or uncheck recording.',
            { code: 'INSUFFICIENT_RECORDING_CREDITS' },
          );
        }
        updatedSettingsRow = deducted.rows[0];
      }

      const sessionId = randomUUID();
      const instructor = String(updatedSettingsRow.instructor_name || 'Lead Faculty');
      const sessionRes = await client.query(
        `INSERT INTO institute_eclass_sessions
           (id, institute_id, title, instructor, schedule_label, recorded, status, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, 'live', $2)
         RETURNING *`,
        [sessionId, user.id, d.title, instructor, d.scheduleLabel || 'Live Now', d.recorded],
      );

      let transaction: ReturnType<typeof mapCreditTxn> | null = null;
      if (d.recorded) {
        const txnRes = await client.query(
          `INSERT INTO institute_eclass_credit_ledger
             (id, institute_id, txn_type, credits_delta, note, session_id, created_by)
           VALUES ($1, $2, 'usage', -1, $3, $4, $2)
           RETURNING *`,
          [randomUUID(), user.id, `Cloud Recording: ${d.title}`, sessionId],
        );
        transaction = mapCreditTxn(txnRes.rows[0]);
      }

      await client.query('COMMIT');
      response.status(201).json({
        session: mapEClassSession(sessionRes.rows[0]),
        settings: mapEClassSettings(updatedSettingsRow),
        transaction,
      });
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }));

  router.post('/center/live-eclass/sessions/:id/end', ...CENTER_ONLY, requireCenterPermission('lms:write'), asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const meta = await resolveInstituteMeta(database, user.id);
    if (!ALLOWED_EDU_ORG_TYPES.has(meta.orgTypeCode)) {
      response.status(403).json({
        error: 'Live E-Class hosting is available exclusively for Schools (ET-001), Colleges (ET-004), and Academies (ET-005).',
        code: 'LIVE_ECLASS_ORG_TYPE_FORBIDDEN',
      });
      return;
    }

    const sessionId = String(request.params.id ?? '');
    if (!UUID_RE.test(sessionId)) {
      response.status(400).json({ error: 'Invalid session ID.' });
      return;
    }

    const { rows } = await database.query(
      `UPDATE institute_eclass_sessions
          SET status = CASE WHEN recorded THEN 'recorded' ELSE 'scheduled' END,
              ended_at = now(),
              updated_at = now()
        WHERE id = $1
          AND institute_id = $2
        RETURNING *`,
      [sessionId, user.id],
    );

    if (!rows[0]) {
      response.status(404).json({ error: 'Live E-Class session not found.' });
      return;
    }

    response.json({ session: mapEClassSession(rows[0]) });
  }));

  // ===================== PUBLIC /live-eclass CATALOG & STUDENT ENROLLMENT =====================

  router.get('/public/live-eclass/catalog', asyncRoute(async (_request, response) => {
    const [settingsRes, sessionsRes] = await Promise.all([
      database.query(
        `SELECT s.*
           FROM institute_eclass_settings s
           JOIN users u ON u.id = s.institute_id AND u.account_status = 'approved'
          WHERE s.is_public = true
            AND s.org_type_code IN ('ET-001', 'ET-004', 'ET-005')
          ORDER BY s.updated_at DESC
          LIMIT 200`,
      ),
      database.query(
        `SELECT sess.*
           FROM institute_eclass_sessions sess
           JOIN institute_eclass_settings s ON s.institute_id = sess.institute_id
          WHERE s.is_public = true
          ORDER BY sess.created_at DESC
          LIMIT 500`,
      ),
    ]);

    const sessionsByInst = new Map<string, ReturnType<typeof mapEClassSession>[]>();
    for (const row of sessionsRes.rows) {
      const mapped = mapEClassSession(row);
      const list = sessionsByInst.get(mapped.instituteId) ?? [];
      list.push(mapped);
      sessionsByInst.set(mapped.instituteId, list);
    }

    const institutes = settingsRes.rows.map((row) => {
      const s = mapEClassSettings(row);
      return {
        id: s.instituteId,
        centerCode: s.centerCode,
        name: s.name,
        kind: s.kind,
        city: s.city,
        batchTitle: s.batchTitle,
        instructorName: s.instructorName,
        monthlyFee: s.monthlyFee,
        yearlyFee: s.yearlyFee,
        recordingCredits: 0, // Never expose owner credit balance publicly
        sessions: sessionsByInst.get(s.instituteId) ?? [],
        creditLedger: [],
        source: 'db' as const,
      };
    });

    response.json({ institutes });
  }));

  router.post('/public/live-eclass/enroll', publicEnrollLimiter, asyncRoute(async (request, response) => {
    const parsed = publicEnrollSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid enrollment details.' });
      return;
    }

    const d = parsed.data;
    const settingsRes = await database.query(
      `SELECT s.institute_id, s.institute_name, s.monthly_fee_inr, s.yearly_fee_inr
         FROM institute_eclass_settings s
         JOIN users u ON u.id = s.institute_id AND u.account_status = 'approved'
        WHERE s.institute_id = $1
          AND s.is_public = true
          AND s.org_type_code IN ('ET-001', 'ET-004', 'ET-005')
        LIMIT 1`,
      [d.instituteId],
    );
    const inst = settingsRes.rows[0];
    if (!inst) {
      response.status(404).json({ error: 'Selected Academy or School was not found for Live E-Class.' });
      return;
    }

    const authoritativeAmount =
      d.plan === 'yearly' ? Number(inst.yearly_fee_inr) : Number(inst.monthly_fee_inr);

    const enrollmentId = randomUUID();
    const { rows } = await database.query(
      `INSERT INTO institute_eclass_enrollments
         (id, institute_id, student_name, roll_no, mobile, plan, amount_inr)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [enrollmentId, d.instituteId, d.studentName, d.rollNo, d.mobile, d.plan, authoritativeAmount],
    );

    const enrollment = mapEnrollment(rows[0]);
    const whatsappReceiptUrl = buildWhatsAppReceiptUrl(
      d.mobile,
      `Live E-Class Enrollment Confirmed!\nStudent: ${d.studentName} (${d.rollNo})\nInstitute: ${String(inst.institute_name)}\nPlan: ${d.plan === 'yearly' ? 'Yearly' : 'Monthly'} (Rs. ${authoritativeAmount.toLocaleString('en-IN')})\nRef: ${enrollmentId.slice(0, 8).toUpperCase()}`,
    );
    response.status(201).json({ enrollment, whatsappReceiptUrl });
  }));

  // ═══════════════════════════════════════════════════════════════════════════
  // INSTITUTE LMS HUB: Live Classes (YouTube Live / Zoom / OBS / ELTNOY),
  // Recorded Videos (YouTube Unlisted vs Server Upload), PDFs (counted in 50 GB),
  // 50 GB Free (1 Year) Cloud Storage + Add-On Purchase, and Test Portal Maker
  // ═══════════════════════════════════════════════════════════════════════════

  const FREE_STORAGE_BYTES = 50 * 1024 * 1024 * 1024; // 50 GB free for 1 year

  const STORAGE_ADDON_PLANS = [
    { id: 'add-50gb', label: '+50 GB Cloud Storage', addedGb: 50, addedBytes: 50 * 1024 * 1024 * 1024, priceInr: 999, validityDays: 365, badge: 'Starter' },
    { id: 'add-100gb', label: '+100 GB Cloud Storage', addedGb: 100, addedBytes: 100 * 1024 * 1024 * 1024, priceInr: 1799, validityDays: 365, badge: 'Popular' },
    { id: 'add-250gb', label: '+250 GB Cloud Storage', addedGb: 250, addedBytes: 250 * 1024 * 1024 * 1024, priceInr: 3999, validityDays: 365, badge: 'Growth' },
    { id: 'add-500gb', label: '+500 GB Cloud Storage', addedGb: 500, addedBytes: 500 * 1024 * 1024 * 1024, priceInr: 6999, validityDays: 365, badge: 'Campus' },
    { id: 'add-1tb', label: '+1 TB (1024 GB) Storage', addedGb: 1024, addedBytes: 1024 * 1024 * 1024 * 1024, priceInr: 11999, validityDays: 365, badge: 'Enterprise' },
  ] as const;

  interface LmsHubLiveClass {
    id: string;
    title: string;
    subject: string;
    batchName: string;
    teacherName: string;
    provider: 'youtube_live' | 'zoom' | 'obs' | 'eltnoy';
    scheduleLabel: string;
    status: 'scheduled' | 'live' | 'completed';
    youtubeLiveUrl?: string;
    zoomJoinUrl?: string;
    zoomMeetingId?: string;
    zoomPasscode?: string;
    obsRtmpUrl?: string;
    obsStreamKey?: string;
    obsPlaybackUrl?: string;
    createdAt: string;
  }

  interface LmsHubRecordedVideo {
    id: string;
    title: string;
    subject: string;
    batchName: string;
    durationLabel: string;
    sourceType: 'youtube_unlisted' | 'server_upload';
    youtubeUrl?: string;
    fileName?: string;
    mimeType?: string;
    sizeBytes: number;
    fileDataUrl?: string;
    createdAt: string;
  }

  interface LmsHubPdfMaterial {
    id: string;
    title: string;
    subject: string;
    batchName: string;
    category: 'notes' | 'assignment' | 'homework' | 'syllabus' | 'pyq';
    fileName: string;
    sizeBytes: number;
    fileDataUrl?: string;
    createdAt: string;
  }

  interface LmsHubTestQuestion {
    id: string;
    prompt: string;
    optionA: string;
    optionB: string;
    optionC: string;
    optionD: string;
    correctOption: 'A' | 'B' | 'C' | 'D';
    marks: number;
  }

  interface LmsHubTest {
    id: string;
    title: string;
    subject: string;
    classBatch: string;
    durationMinutes: number;
    totalMarks: number;
    passingMarks: number;
    negativeMarking: number;
    status: 'draft' | 'published';
    questions: LmsHubTestQuestion[];
    createdAt: string;
    updatedAt: string;
  }

  interface LmsHubStorageOrder {
    id: string;
    planId: string;
    label: string;
    addedGb: number;
    addedBytes: number;
    priceInr: number;
    paymentRef: string;
    purchasedAt: string;
    expiresAt: string;
    status: 'active';
  }

  interface InstituteLmsHubState {
    freeStartedAt: string;
    freeExpiresAt: string;
    purchasedBytes: number;
    storageOrders: LmsHubStorageOrder[];
    liveClasses: LmsHubLiveClass[];
    recordedVideos: LmsHubRecordedVideo[];
    pdfMaterials: LmsHubPdfMaterial[];
    tests: LmsHubTest[];
  }

  function defaultLmsHubState(): InstituteLmsHubState {
    const now = new Date();
    const nextYear = new Date(now.getTime() + 365 * 24 * 60 * 60 * 1000);
    return {
      freeStartedAt: now.toISOString(),
      freeExpiresAt: nextYear.toISOString(),
      purchasedBytes: 0,
      storageOrders: [],
      liveClasses: [],
      recordedVideos: [],
      pdfMaterials: [],
      tests: [],
    };
  }

  function normalizeLmsHub(raw: unknown): InstituteLmsHubState {
    const fallback = defaultLmsHubState();
    if (!raw || typeof raw !== 'object') return fallback;
    const obj = raw as Record<string, unknown>;
    return {
      freeStartedAt: typeof obj.freeStartedAt === 'string' && obj.freeStartedAt ? obj.freeStartedAt : fallback.freeStartedAt,
      freeExpiresAt: typeof obj.freeExpiresAt === 'string' && obj.freeExpiresAt ? obj.freeExpiresAt : fallback.freeExpiresAt,
      purchasedBytes: Number.isFinite(Number(obj.purchasedBytes)) && Number(obj.purchasedBytes) >= 0 ? Number(obj.purchasedBytes) : 0,
      storageOrders: Array.isArray(obj.storageOrders) ? (obj.storageOrders as LmsHubStorageOrder[]) : [],
      liveClasses: Array.isArray(obj.liveClasses) ? (obj.liveClasses as LmsHubLiveClass[]) : [],
      recordedVideos: Array.isArray(obj.recordedVideos) ? (obj.recordedVideos as LmsHubRecordedVideo[]) : [],
      pdfMaterials: Array.isArray(obj.pdfMaterials) ? (obj.pdfMaterials as LmsHubPdfMaterial[]) : [],
      tests: Array.isArray(obj.tests) ? (obj.tests as LmsHubTest[]) : [],
    };
  }

  function computeStorageSummary(hub: InstituteLmsHubState) {
    const videoBytes = hub.recordedVideos
      .filter((v) => v.sourceType === 'server_upload')
      .reduce((sum, v) => sum + Math.max(0, Number(v.sizeBytes) || 0), 0);
    const pdfBytes = hub.pdfMaterials.reduce((sum, p) => sum + Math.max(0, Number(p.sizeBytes) || 0), 0);
    const usedBytes = videoBytes + pdfBytes;
    const totalQuotaBytes = FREE_STORAGE_BYTES + Math.max(0, Number(hub.purchasedBytes) || 0);
    const remainingBytes = Math.max(0, totalQuotaBytes - usedBytes);
    const usagePercent = totalQuotaBytes > 0 ? Math.min(100, Number(((usedBytes / totalQuotaBytes) * 100).toFixed(2))) : 0;
    return {
      freeQuotaBytes: FREE_STORAGE_BYTES,
      purchasedBytes: Math.max(0, Number(hub.purchasedBytes) || 0),
      totalQuotaBytes,
      videoBytes,
      pdfBytes,
      usedBytes,
      remainingBytes,
      usagePercent,
      isQuotaExceeded: usedBytes >= totalQuotaBytes,
      freeStartedAt: hub.freeStartedAt,
      freeExpiresAt: hub.freeExpiresAt,
    };
  }

  let lmsHubTableReady = false;
  async function ensureLmsHubTable(): Promise<void> {
    if (lmsHubTableReady) return;
    try {
      await database.query(
        `CREATE TABLE IF NOT EXISTS institute_lms_hub (
           institute_id text PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
           state_json jsonb NOT NULL DEFAULT '{}'::jsonb,
           updated_at timestamptz NOT NULL DEFAULT now()
         )`,
      );
    } catch (error) {
      // Production runtime connects as least-privilege role eltnoy_app (CREATE revoked on schema public);
      // lmsStoragePaymentsMigration.sql creates institute_lms_hub during ops migration.
      const pgCode = typeof error === 'object' && error !== null && 'code' in error
        ? String((error as { code?: unknown }).code ?? '')
        : '';
      if (pgCode !== '42501') throw error;
    }
    lmsHubTableReady = true;
  }

  async function loadInstituteLmsHub(instituteId: string): Promise<{ draft: Record<string, unknown>; hub: InstituteLmsHubState }> {
    await ensureLmsHubTable();
    const res = await database
      .query('SELECT state_json FROM institute_lms_hub WHERE institute_id = $1 LIMIT 1', [instituteId])
      .catch(() => ({ rows: [] as Row[] }));
    if (res.rows[0]?.state_json && typeof res.rows[0].state_json === 'object') {
      return { draft: {}, hub: normalizeLmsHub(res.rows[0].state_json) };
    }
    // Seamless fallback if an institute already saved earlier state in website_content.draft_json
    const legacyRes = await database
      .query('SELECT draft_json FROM website_content WHERE institute_id = $1 LIMIT 1', [instituteId])
      .catch(() => ({ rows: [] as Row[] }));
    const legacyDraft = (legacyRes.rows[0]?.draft_json && typeof legacyRes.rows[0].draft_json === 'object'
      ? (legacyRes.rows[0].draft_json as Record<string, unknown>)
      : {}) as Record<string, unknown>;
    return { draft: {}, hub: normalizeLmsHub(legacyDraft.instituteLmsHub) };
  }

  async function mutateInstituteLmsHubKey<
    K extends 'liveClasses' | 'recordedVideos' | 'pdfMaterials' | 'tests',
    R,
  >(
    instituteId: string,
    key: K,
    mutator: (hub: InstituteLmsHubState) => { nextValue: InstituteLmsHubState[K]; result: R },
  ): Promise<{ hub: InstituteLmsHubState; result: R }> {
    await ensureLmsHubTable();
    const client = await txPool.connect();
    try {
      await client.query('BEGIN');
      let locked = await client.query(
        'SELECT state_json FROM institute_lms_hub WHERE institute_id = $1 FOR UPDATE',
        [instituteId],
      );
      if (!locked.rows[0]) {
        const legacyRes = await client
          .query('SELECT draft_json FROM website_content WHERE institute_id = $1 LIMIT 1', [instituteId])
          .catch(() => ({ rows: [] as Row[] }));
        const legacyDraft = (legacyRes.rows[0]?.draft_json && typeof legacyRes.rows[0].draft_json === 'object'
          ? (legacyRes.rows[0].draft_json as Record<string, unknown>)
          : {}) as Record<string, unknown>;
        const seedHub = normalizeLmsHub(legacyDraft.instituteLmsHub);
        await client.query(
          `INSERT INTO institute_lms_hub (institute_id, state_json, updated_at)
           VALUES ($1, $2::jsonb, now())
           ON CONFLICT (institute_id) DO NOTHING`,
          [instituteId, JSON.stringify(seedHub)],
        );
        locked = await client.query(
          'SELECT state_json FROM institute_lms_hub WHERE institute_id = $1 FOR UPDATE',
          [instituteId],
        );
      }
      const hub = normalizeLmsHub(locked.rows[0]?.state_json);
      const { nextValue, result } = mutator(hub);
      const updated = await client.query(
        `UPDATE institute_lms_hub
            SET state_json = jsonb_set(COALESCE(state_json, '{}'::jsonb), ARRAY[$2]::text[], $3::jsonb, true),
                updated_at = now()
          WHERE institute_id = $1
          RETURNING state_json`,
        [instituteId, key, JSON.stringify(nextValue)],
      );
      await client.query('COMMIT');
      return { hub: normalizeLmsHub(updated.rows[0]?.state_json), result };
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }

  const lmsLiveClassSchema = z.object({
    title: z.string().trim().min(2).max(160),
    subject: z.string().trim().min(1).max(80).default('General'),
    batchName: z.string().trim().min(1).max(80).default('All Batches'),
    teacherName: z.string().trim().min(1).max(80).default('Faculty'),
    provider: z.enum(['youtube_live', 'zoom', 'obs', 'eltnoy']),
    scheduleLabel: z.string().trim().min(1).max(120).default('Today · Live'),
    status: z.enum(['scheduled', 'live', 'completed']).optional().default('scheduled'),
    youtubeLiveUrl: z.string().trim().max(500).optional().default(''),
    zoomJoinUrl: z.string().trim().max(500).optional().default(''),
    zoomMeetingId: z.string().trim().max(80).optional().default(''),
    zoomPasscode: z.string().trim().max(80).optional().default(''),
    obsRtmpUrl: z.string().trim().max(500).optional().default(''),
    obsStreamKey: z.string().trim().max(240).optional().default(''),
    obsPlaybackUrl: z.string().trim().max(500).optional().default(''),
  });

  const lmsRecordedVideoSchema = z.object({
    title: z.string().trim().min(2).max(160),
    subject: z.string().trim().min(1).max(80).default('General'),
    batchName: z.string().trim().min(1).max(80).default('All Batches'),
    durationLabel: z.string().trim().max(40).optional().default('45 min'),
    sourceType: z.enum(['youtube_unlisted', 'server_upload']),
    youtubeUrl: z.string().trim().max(500).optional().default(''),
    fileName: z.string().trim().max(240).optional().default(''),
    mimeType: z.string().trim().max(120).optional().default('video/mp4'),
    sizeBytes: z.coerce.number().min(0).max(50 * 1024 * 1024 * 1024).optional().default(0),
    fileDataUrl: z.string().max(12_000_000).optional().default(''),
  });

  const lmsPdfMaterialSchema = z.object({
    title: z.string().trim().min(2).max(160),
    subject: z.string().trim().min(1).max(80).default('General'),
    batchName: z.string().trim().min(1).max(80).default('All Batches'),
    category: z.enum(['notes', 'assignment', 'homework', 'syllabus', 'pyq']).optional().default('notes'),
    fileName: z.string().trim().min(1).max(240),
    sizeBytes: z.coerce.number().min(1).max(5 * 1024 * 1024 * 1024),
    fileDataUrl: z.string().max(12_000_000).optional().default(''),
  });

  const lmsStoragePurchaseSchema = z.object({
    planId: z.enum(['add-50gb', 'add-100gb', 'add-250gb', 'add-500gb', 'add-1tb']),
    paymentRef: z.string().trim().min(2).max(120).optional().default(''),
  });

  const lmsTestQuestionSchema = z.object({
    id: z.string().trim().optional(),
    prompt: z.string().trim().min(2).max(600),
    optionA: z.string().trim().min(1).max(240),
    optionB: z.string().trim().min(1).max(240),
    optionC: z.string().trim().min(1).max(240),
    optionD: z.string().trim().min(1).max(240),
    correctOption: z.enum(['A', 'B', 'C', 'D']),
    marks: z.coerce.number().min(0.5).max(100).optional().default(4),
  });

  const lmsTestCreateSchema = z.object({
    title: z.string().trim().min(2).max(160),
    subject: z.string().trim().min(1).max(80).default('General'),
    classBatch: z.string().trim().min(1).max(80).default('Class X / All Batches'),
    durationMinutes: z.coerce.number().int().min(5).max(360).default(60),
    totalMarks: z.coerce.number().min(1).max(2000).optional(),
    passingMarks: z.coerce.number().min(0).max(2000).optional().default(33),
    negativeMarking: z.coerce.number().min(0).max(10).optional().default(0),
    status: z.enum(['draft', 'published']).optional().default('published'),
    questions: z.array(lmsTestQuestionSchema).min(1).max(200),
  });

  router.get('/center/dashboard-stats', ...CENTER_ONLY, requireCenterPermission('dashboard:read'), asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const academicSession = typeof request.query.session === 'string' && request.query.session.trim()
      ? request.query.session.trim()
      : null;
    const [erpRes, staffRes, examsRes, checkinsTodayRes, lmsHubResult] = await Promise.all([
      database
        .query(
          `SELECT id, module_id, col1, col2, col3, col4, col5, status, created_at
             FROM institute_erp_lms_records
            WHERE institute_id = $1
              AND removed_at IS NULL
            ORDER BY created_at DESC
            LIMIT 2000`,
          [instituteId],
        )
        .catch(() => ({ rows: [] as Row[] })),
      database
        .query(
          `SELECT count(*)::int AS cnt FROM org_staff_members WHERE organization_id = $1 AND status = 'active'`,
          [instituteId],
        )
        .catch(() => ({ rows: [{ cnt: 0 }] as Row[] })),
      database
        .query(
          `SELECT count(*) FILTER (WHERE lifecycle_status IN ('published', 'registration_open'))::int AS active_exams
             FROM institute_exams
            WHERE institute_id = $1`,
          [instituteId],
        )
        .catch(() => ({ rows: [{ active_exams: 0 }] as Row[] })),
      database
        .query(
          `SELECT count(*)::int AS cnt
             FROM exam_checkins
            WHERE center_id = $1
              AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = (now() AT TIME ZONE 'Asia/Kolkata')::date`,
          [instituteId],
        )
        .catch(() => ({ rows: [{ cnt: 0 }] as Row[] })),
      loadInstituteLmsHub(instituteId),
    ]);
    response.json(
      computeInstituteDashboardStats({
        erpRows: erpRes.rows,
        orgStaffCount: Number(staffRes.rows[0]?.cnt ?? 0) || 0,
        activeWorkspaceExams: Number(examsRes.rows[0]?.active_exams ?? 0) || 0,
        checkinsToday: Number(checkinsTodayRes.rows[0]?.cnt ?? 0) || 0,
        lmsHub: lmsHubResult.hub,
        academicSession,
        now: new Date(),
      }),
    );
  }));

  router.get('/center/lms-hub', ...CENTER_ONLY, requireCenterPermission('lms:read'), asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const [{ hub }, dbOrders] = await Promise.all([
      loadInstituteLmsHub(instituteId),
      listInstituteStorageOrders(database, instituteId).catch(() => []),
    ]);
    response.json({
      storage: computeStorageSummary(hub),
      liveClasses: hub.liveClasses,
      recordedVideos: hub.recordedVideos,
      pdfMaterials: hub.pdfMaterials,
      tests: hub.tests,
      storagePlans: LMS_STORAGE_ADDON_PLANS,
      storageOrders: dbOrders.length > 0 ? dbOrders : hub.storageOrders,
    });
  }));

  router.post('/center/lms-hub/live-classes', ...CENTER_ONLY, requireCenterPermission('lms:write'), asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const parsed = lmsLiveClassSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid live class details.' });
      return;
    }
    const d = parsed.data;
    if (d.provider === 'youtube_live' && !d.youtubeLiveUrl) {
      response.status(400).json({ error: 'Please provide a YouTube Live URL.' });
      return;
    }
    if (d.provider === 'zoom' && !d.zoomJoinUrl && !d.zoomMeetingId) {
      response.status(400).json({ error: 'Please provide a Zoom Join URL or Meeting ID.' });
      return;
    }
    if (d.provider === 'obs' && !d.obsRtmpUrl && !d.obsPlaybackUrl) {
      response.status(400).json({ error: 'Please provide an OBS RTMP Server URL or Playback URL.' });
      return;
    }
    if (d.youtubeLiveUrl && !isSafeHttpUrl(d.youtubeLiveUrl)) {
      response.status(400).json({ error: 'YouTube Live URL must be a valid http(s) URL.' });
      return;
    }
    if (d.zoomJoinUrl && !isSafeHttpUrl(d.zoomJoinUrl)) {
      response.status(400).json({ error: 'Zoom Join URL must be a valid http(s) URL.' });
      return;
    }
    if (d.obsPlaybackUrl && !isSafeHttpUrl(d.obsPlaybackUrl)) {
      response.status(400).json({ error: 'OBS Playback URL must be a valid http(s) URL.' });
      return;
    }
    if (d.obsRtmpUrl && !isSafeObsRtmpUrl(d.obsRtmpUrl)) {
      response.status(400).json({ error: 'OBS RTMP URL must use rtmp(s) or http(s).' });
      return;
    }
    const item: LmsHubLiveClass = {
      id: randomUUID(),
      ...d,
      createdAt: new Date().toISOString(),
    };
    const { hub } = await mutateInstituteLmsHubKey(instituteId, 'liveClasses', (currentHub) => ({
      nextValue: [item, ...currentHub.liveClasses],
      result: item,
    }));
    response.status(201).json({ liveClass: item, storage: computeStorageSummary(hub) });
  }));

  router.patch('/center/lms-hub/live-classes/:id', ...CENTER_ONLY, requireCenterPermission('lms:write'), asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const id = String(request.params.id || '');
    const status = String((request.body as Record<string, unknown>)?.status || '');
    if (!['scheduled', 'live', 'completed'].includes(status)) {
      response.status(400).json({ error: 'Status must be scheduled, live, or completed.' });
      return;
    }
    const { result: updatedItem } = await mutateInstituteLmsHubKey(instituteId, 'liveClasses', (currentHub) => {
      const idx = currentHub.liveClasses.findIndex((c) => c.id === id);
      if (idx === -1) {
        throw new ErpLmsRouteError(404, 'Live class not found.');
      }
      const nextList = [...currentHub.liveClasses];
      nextList[idx] = { ...nextList[idx], status: status as 'scheduled' | 'live' | 'completed' };
      return { nextValue: nextList, result: nextList[idx] };
    });
    response.json({ liveClass: updatedItem });
  }));

  router.delete('/center/lms-hub/live-classes/:id', ...CENTER_ONLY, requireCenterPermission('lms:write'), asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const id = String(request.params.id || '');
    await mutateInstituteLmsHubKey(instituteId, 'liveClasses', (currentHub) => ({
      nextValue: currentHub.liveClasses.filter((c) => c.id !== id),
      result: true,
    }));
    response.json({ deleted: true });
  }));

  router.post('/center/lms-hub/recorded-videos', ...CENTER_ONLY, requireCenterPermission('lms:write'), asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const parsed = lmsRecordedVideoSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid recorded video payload.' });
      return;
    }
    const d = parsed.data;
    if (d.sourceType === 'youtube_unlisted') {
      if (!d.youtubeUrl) {
        response.status(400).json({ error: 'Please paste a YouTube Unlisted video link.' });
        return;
      }
      if (!isSafeHttpUrl(d.youtubeUrl)) {
        response.status(400).json({ error: 'YouTube Unlisted link must be a valid http(s) URL.' });
        return;
      }
    }
    const actualDataBytes = d.sourceType === 'server_upload' && d.fileDataUrl ? measureDataUrlBytes(d.fileDataUrl) : 0;
    const countedBytes = d.sourceType === 'server_upload' ? Math.max(1, Math.round(d.sizeBytes || 0), actualDataBytes) : 0;
    const item: LmsHubRecordedVideo = {
      id: randomUUID(),
      title: d.title,
      subject: d.subject,
      batchName: d.batchName,
      durationLabel: d.durationLabel || '45 min',
      sourceType: d.sourceType,
      youtubeUrl: d.sourceType === 'youtube_unlisted' ? d.youtubeUrl : undefined,
      fileName: d.sourceType === 'server_upload' ? (d.fileName || `${d.title}.mp4`) : undefined,
      mimeType: d.sourceType === 'server_upload' ? d.mimeType : undefined,
      sizeBytes: countedBytes,
      fileDataUrl: d.sourceType === 'server_upload' && d.fileDataUrl ? d.fileDataUrl : undefined,
      createdAt: new Date().toISOString(),
    };
    const { hub } = await mutateInstituteLmsHubKey(instituteId, 'recordedVideos', (currentHub) => {
      const storageBefore = computeStorageSummary(currentHub);
      if (d.sourceType === 'server_upload' && storageBefore.usedBytes + countedBytes > storageBefore.totalQuotaBytes) {
        throw new ErpLmsRouteError(
          400,
          '50 GB free server storage quota exceeded. Please purchase an extra storage plan or use YouTube Unlisted video link.',
          { storage: storageBefore },
        );
      }
      return { nextValue: [item, ...currentHub.recordedVideos], result: item };
    });
    response.status(201).json({ recordedVideo: item, storage: computeStorageSummary(hub) });
  }));

  router.delete('/center/lms-hub/recorded-videos/:id', ...CENTER_ONLY, requireCenterPermission('lms:write'), asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const id = String(request.params.id || '');
    const { hub } = await mutateInstituteLmsHubKey(instituteId, 'recordedVideos', (currentHub) => ({
      nextValue: currentHub.recordedVideos.filter((v) => v.id !== id),
      result: true,
    }));
    response.json({ deleted: true, storage: computeStorageSummary(hub) });
  }));

  router.post('/center/lms-hub/pdf-materials', ...CENTER_ONLY, requireCenterPermission('lms:write'), asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const parsed = lmsPdfMaterialSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid PDF material payload.' });
      return;
    }
    const d = parsed.data;
    const actualDataBytes = d.fileDataUrl ? measureDataUrlBytes(d.fileDataUrl) : 0;
    const countedBytes = Math.max(1, Math.round(d.sizeBytes), actualDataBytes);
    const item: LmsHubPdfMaterial = {
      id: randomUUID(),
      title: d.title,
      subject: d.subject,
      batchName: d.batchName,
      category: d.category,
      fileName: d.fileName,
      sizeBytes: countedBytes,
      fileDataUrl: d.fileDataUrl || undefined,
      createdAt: new Date().toISOString(),
    };
    const { hub } = await mutateInstituteLmsHubKey(instituteId, 'pdfMaterials', (currentHub) => {
      const storageBefore = computeStorageSummary(currentHub);
      if (storageBefore.usedBytes + countedBytes > storageBefore.totalQuotaBytes) {
        throw new ErpLmsRouteError(
          400,
          'Server storage quota exceeded (Videos + PDFs share the 50 GB limit). Please purchase extra cloud storage.',
          { storage: storageBefore },
        );
      }
      return { nextValue: [item, ...currentHub.pdfMaterials], result: item };
    });
    response.status(201).json({ pdfMaterial: item, storage: computeStorageSummary(hub) });
  }));

  router.delete('/center/lms-hub/pdf-materials/:id', ...CENTER_ONLY, requireCenterPermission('lms:write'), asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const id = String(request.params.id || '');
    const { hub } = await mutateInstituteLmsHubKey(instituteId, 'pdfMaterials', (currentHub) => ({
      nextValue: currentHub.pdfMaterials.filter((p) => p.id !== id),
      result: true,
    }));
    response.json({ deleted: true, storage: computeStorageSummary(hub) });
  }));

  // Server-controlled storage purchase initiation: NEVER trusts client paymentRef and NEVER grants purchasedBytes here.
  const lmsStorageInitiateSchema = z.object({
    planId: z.enum(['add-50gb', 'add-100gb', 'add-250gb', 'add-500gb', 'add-1tb']),
    gateway: z.enum(['razorpay', 'super_admin_utr']).default('razorpay'),
    idempotencyKey: z.string().trim().min(4).max(120).optional(),
    utrNumber: z.string().trim().max(40).optional(),
    payerName: z.string().trim().max(120).optional(),
    paymentRef: z.string().optional(),
  }).strict();

  const lmsStorageVerifySchema = z.object({
    orderId: z.string().uuid(),
    razorpayOrderId: z.string().trim().min(4).max(120),
    razorpayPaymentId: z.string().trim().min(4).max(120),
    razorpaySignature: z.string().trim().min(16).max(256),
  }).strict();

  const lmsStorageAdminDecisionSchema = z.object({
    decision: z.enum(['approve', 'reject', 'refund']),
    reason: z.string().trim().min(4).max(500),
  }).strict();

  router.post('/center/lms-hub/storage/purchase', ...CENTER_ONLY, requireCenterPermission('storage:purchase'), asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const rawBody = (request.body ?? {}) as Record<string, unknown>;
    if (typeof rawBody.paymentRef === 'string' && rawBody.paymentRef.trim().length > 0) {
      response.status(400).json({
        error: 'Client-supplied paymentRef is not accepted as proof of payment. Complete server-verified Razorpay checkout or Super Admin UTR verification.',
        code: 'CLIENT_PAYMENT_REF_UNTRUSTED',
      });
      return;
    }
    const parsed = lmsStorageInitiateSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid storage purchase request.' });
      return;
    }
    try {
      await ensureLmsHubTable();
      await ensureLmsStoragePaymentTables(database);
      const headerKey = typeof request.headers['idempotency-key'] === 'string' ? request.headers['idempotency-key'].trim() : undefined;
      const result = await initiateStoragePurchase(txPool, {
        instituteId,
        actor: auditActor(request),
        planId: parsed.data.planId,
        gateway: parsed.data.gateway,
        idempotencyKey: parsed.data.idempotencyKey || headerKey,
        utrNumber: parsed.data.utrNumber,
        payerName: parsed.data.payerName,
      });
      const { hub } = await loadInstituteLmsHub(instituteId);
      const orders = await listInstituteStorageOrders(database, instituteId);
      response.status(result.idempotentReplay ? 200 : 201).json({
        order: result.order,
        idempotentReplay: result.idempotentReplay,
        razorpay: result.razorpay ?? null,
        storage: computeStorageSummary(hub),
        storageOrders: orders,
      });
    } catch (error) {
      if (error instanceof StoragePaymentError) {
        response.status(error.status).json({ error: error.message, code: error.code });
        return;
      }
      throw error;
    }
  }));

  router.post('/center/lms-hub/storage/purchase/verify', ...CENTER_ONLY, requireCenterPermission('storage:purchase'), asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const parsed = lmsStorageVerifySchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid payment verification payload.' });
      return;
    }
    try {
      await ensureLmsHubTable();
      await ensureLmsStoragePaymentTables(database);
      const result = await verifyAndFulfillRazorpayStorageOrder(txPool, {
        instituteId,
        actor: auditActor(request),
        orderId: parsed.data.orderId,
        razorpayOrderId: parsed.data.razorpayOrderId,
        razorpayPaymentId: parsed.data.razorpayPaymentId,
        razorpaySignature: parsed.data.razorpaySignature,
      });
      const { hub } = await loadInstituteLmsHub(instituteId);
      const orders = await listInstituteStorageOrders(database, instituteId);
      response.json({
        order: result.order,
        alreadyFulfilled: result.alreadyFulfilled,
        storage: computeStorageSummary(hub),
        storageOrders: orders,
      });
    } catch (error) {
      if (error instanceof StoragePaymentError) {
        response.status(error.status).json({ error: error.message, code: error.code });
        return;
      }
      throw error;
    }
  }));

  router.post('/public/lms-hub/storage/webhooks/razorpay', asyncRoute(async (request, response) => {
    const rawBody = (request as Request & { rawBody?: string }).rawBody;
    const signature = typeof request.headers['x-razorpay-signature'] === 'string' ? request.headers['x-razorpay-signature'].trim() : '';
    const eventIdHeader = typeof request.headers['x-razorpay-event-id'] === 'string' ? request.headers['x-razorpay-event-id'].trim() : undefined;
    if (!rawBody || !signature) {
      response.status(400).json({ error: 'Missing raw webhook body or signature.', code: 'MISSING_WEBHOOK_SIGNATURE' });
      return;
    }
    try {
      await ensureLmsHubTable();
      await ensureLmsStoragePaymentTables(database);
      const outcome = await processRazorpayStorageWebhook(txPool, { rawBody, signature, eventIdHeader });
      response.json(outcome);
    } catch (error) {
      if (error instanceof StoragePaymentError) {
        response.status(error.status).json({ error: error.message, code: error.code });
        return;
      }
      throw error;
    }
  }));

  router.post('/admin/lms-hub/storage/orders/:orderId/decision', requireAuth, requireRoles('official'), requireSuperAdmin, asyncRoute(async (request, response) => {
    const orderId = String(request.params.orderId ?? '');
    if (!UUID_RE.test(orderId)) {
      response.status(400).json({ error: 'Invalid storage order ID.' });
      return;
    }
    const parsed = lmsStorageAdminDecisionSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid storage order decision.' });
      return;
    }
    try {
      await ensureLmsHubTable();
      await ensureLmsStoragePaymentTables(database);
      const result = await decideStorageOrderBySuperAdmin(txPool, {
        orderId,
        decision: parsed.data.decision,
        reason: parsed.data.reason,
        actor: auditActor(request),
      });
      response.json(result);
    } catch (error) {
      if (error instanceof StoragePaymentError) {
        response.status(error.status).json({ error: error.message, code: error.code });
        return;
      }
      throw error;
    }
  }));

  router.post('/center/lms-hub/tests', ...CENTER_ONLY, requireCenterPermission('lms:write'), asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const parsed = lmsTestCreateSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid test details.' });
      return;
    }
    const d = parsed.data;
    const questions: LmsHubTestQuestion[] = d.questions.map((q) => ({
      id: q.id || randomUUID(),
      prompt: q.prompt,
      optionA: q.optionA,
      optionB: q.optionB,
      optionC: q.optionC,
      optionD: q.optionD,
      correctOption: q.correctOption,
      marks: q.marks,
    }));
    const computedMarks = questions.reduce((sum, q) => sum + Number(q.marks || 0), 0);
    const nowIso = new Date().toISOString();
    const item: LmsHubTest = {
      id: randomUUID(),
      title: d.title,
      subject: d.subject,
      classBatch: d.classBatch,
      durationMinutes: d.durationMinutes,
      totalMarks: d.totalMarks ?? computedMarks,
      passingMarks: d.passingMarks,
      negativeMarking: d.negativeMarking,
      status: d.status,
      questions,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await mutateInstituteLmsHubKey(instituteId, 'tests', (currentHub) => ({
      nextValue: [item, ...currentHub.tests],
      result: item,
    }));
    response.status(201).json({ test: item });
  }));

  router.patch('/center/lms-hub/tests/:id', ...CENTER_ONLY, requireCenterPermission('lms:write'), asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const id = String(request.params.id || '');
    const body = (request.body ?? {}) as Record<string, unknown>;
    const { result: updatedTest } = await mutateInstituteLmsHubKey(instituteId, 'tests', (currentHub) => {
      const idx = currentHub.tests.findIndex((t) => t.id === id);
      if (idx === -1) {
        throw new ErpLmsRouteError(404, 'Test not found.');
      }
      const nextStatus = body.status === 'draft' || body.status === 'published' ? body.status : currentHub.tests[idx].status;
      const nextList = [...currentHub.tests];
      nextList[idx] = {
        ...nextList[idx],
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      };
      return { nextValue: nextList, result: nextList[idx] };
    });
    response.json({ test: updatedTest });
  }));

  router.delete('/center/lms-hub/tests/:id', ...CENTER_ONLY, requireCenterPermission('lms:write'), asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const id = String(request.params.id || '');
    await mutateInstituteLmsHubKey(instituteId, 'tests', (currentHub) => ({
      nextValue: currentHub.tests.filter((t) => t.id !== id),
      result: true,
    }));
    response.json({ deleted: true });
  }));

  return router;
}

export interface DashboardStatsInput {
  erpRows: Row[];
  orgStaffCount: number;
  activeWorkspaceExams: number;
  checkinsToday: number;
  lmsHub: {
    liveClasses: Array<{ id: string; status: string; createdAt?: string; scheduleLabel?: string }>;
    recordedVideos: Array<{ id: string; createdAt?: string }>;
    pdfMaterials: Array<{ id: string; createdAt?: string }>;
    tests: Array<{ id: string; status: string; createdAt?: string }>;
  };
  academicSession?: string | null;
  now?: Date;
}

export interface InstituteDashboardStatsPayload {
  totalStudents: number;
  totalTeachers: number;
  totalClasses: number;
  totalCourses: number;
  activeTests: number;
  ongoingBatches: number;
  activeTestsRule: string;
  enrollmentTrend: {
    hasData: boolean;
    months: Array<{ key: string; label: string; count: number }>;
  };
  academicProgress: {
    available: boolean;
    totalRecords: number;
    overallPercent: number | null;
    completedCount: number;
    inProgressCount: number;
    notStartedCount: number;
    completedPercent: number;
    inProgressPercent: number;
    notStartedPercent: number;
    formula: string;
  };
  todayActivities: {
    dateIst: string;
    liveClassesToday: number;
    activeTestsToday: number;
    studyMaterialsToday: number;
    checkinsToday: number;
  };
  recentNotices: Array<{
    id: string;
    title: string;
    audience: string;
    issueDate: string;
    priority: string;
  }>;
  studentPerformance: {
    available: boolean;
    reason: string;
    classes: Array<{ label: string; averagePercent: number }>;
  };
  timezone: 'Asia/Kolkata';
}

function toIstDateKey(value: unknown): string | null {
  if (!value) return null;
  const dt = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(dt.getTime())) return null;
  // Format YYYY-MM-DD in Asia/Kolkata
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(dt);
  const y = parts.find((p) => p.type === 'year')?.value;
  const m = parts.find((p) => p.type === 'month')?.value;
  const d = parts.find((p) => p.type === 'day')?.value;
  return y && m && d ? `${y}-${m}-${d}` : null;
}

function toIstMonthKey(value: unknown): string | null {
  const day = toIstDateKey(value);
  return day ? day.slice(0, 7) : null;
}

export function computeInstituteDashboardStats(input: DashboardStatsInput): InstituteDashboardStatsPayload {
  const now = input.now ?? new Date();
  const todayIst = toIstDateKey(now) ?? now.toISOString().slice(0, 10);
  const sessionFilter = input.academicSession?.trim().toLowerCase() || null;

  const nonArchivedRows = input.erpRows.filter((row) => {
    const status = String(row.status ?? '').trim().toLowerCase();
    if (status === 'archived' || status === 'deleted') return false;
    if (sessionFilter) {
      const hay = `${row.col1 ?? ''} ${row.col2 ?? ''} ${row.col3 ?? ''} ${row.col4 ?? ''} ${row.col5 ?? ''}`.toLowerCase();
      return hay.includes(sessionFilter);
    }
    return true;
  });

  const studentRows = nonArchivedRows.filter((r) => String(r.module_id) === 'erp-students');
  const facultyRows = nonArchivedRows.filter((r) => String(r.module_id) === 'erp-faculty');
  const batchRows = nonArchivedRows.filter((r) => String(r.module_id) === 'erp-batches');
  const courseRows = nonArchivedRows.filter((r) => String(r.module_id) === 'lms-courses');
  const materialRows = nonArchivedRows.filter((r) => String(r.module_id) === 'lms-materials');
  const assignmentRows = nonArchivedRows.filter((r) => String(r.module_id) === 'lms-assignments');
  const noticeRows = nonArchivedRows.filter((r) => String(r.module_id) === 'erp-notices');

  const activeBatches = batchRows.filter((r) => {
    const st = String(r.status ?? 'active').trim().toLowerCase();
    return ['active', 'ongoing', 'running', 'open'].includes(st);
  });

  const publishedLmsTests = input.lmsHub.tests.filter((t) => t.status === 'published');
  const activeTests = publishedLmsTests.length + Math.max(0, Number(input.activeWorkspaceExams) || 0);

  // Build exact 6-month IST enrollment trend
  const monthFormatter = new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', month: 'short' });
  const months: Array<{ key: string; label: string; count: number }> = [];
  const countsByMonth = new Map<string, number>();
  for (const s of studentRows) {
    const mk = toIstMonthKey(s.created_at);
    if (mk) countsByMonth.set(mk, (countsByMonth.get(mk) ?? 0) + 1);
  }
  const baseYear = Number(todayIst.slice(0, 4));
  const baseMonth = Number(todayIst.slice(5, 7)) - 1;
  for (let offset = 5; offset >= 0; offset -= 1) {
    const dt = new Date(Date.UTC(baseYear, baseMonth - offset, 15));
    const key = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
    const label = monthFormatter.format(dt);
    months.push({ key, label, count: countsByMonth.get(key) ?? 0 });
  }
  const hasEnrollmentData = months.some((m) => m.count > 0);

  // Academic Progress calculated strictly from lms-courses & lms-assignments statuses
  const progressRecords = [...courseRows, ...assignmentRows];
  let completedCount = 0;
  let inProgressCount = 0;
  let notStartedCount = 0;
  for (const rec of progressRecords) {
    const st = String(rec.status ?? '').trim().toLowerCase();
    if (['completed', 'done', 'closed', 'published'].includes(st)) {
      completedCount += 1;
    } else if (['in_progress', 'in progress', 'active', 'ongoing', 'running'].includes(st)) {
      inProgressCount += 1;
    } else {
      notStartedCount += 1;
    }
  }
  const totalProgress = progressRecords.length;
  const completedPercent = totalProgress > 0 ? Math.round((completedCount / totalProgress) * 100) : 0;
  const inProgressPercent = totalProgress > 0 ? Math.round((inProgressCount / totalProgress) * 100) : 0;
  const notStartedPercent = totalProgress > 0 ? Math.max(0, 100 - completedPercent - inProgressPercent) : 0;

  // Today's Activities filtered strictly by Asia/Kolkata today's date
  const liveClassesToday = input.lmsHub.liveClasses.filter(
    (c) => c.status === 'live' || toIstDateKey(c.createdAt) === todayIst,
  ).length;
  const activeTestsToday = publishedLmsTests.filter((t) => toIstDateKey(t.createdAt) === todayIst).length;
  const studyMaterialsToday =
    input.lmsHub.pdfMaterials.filter((p) => toIstDateKey(p.createdAt) === todayIst).length +
    materialRows.filter((m) => toIstDateKey(m.created_at) === todayIst).length;

  const recentNotices = noticeRows.slice(0, 5).map((n) => ({
    id: String(n.id ?? ''),
    title: String(n.col1 ?? 'Notice').trim() || 'Notice',
    audience: String(n.col2 ?? 'All').trim() || 'All',
    issueDate: String(n.col4 ?? '').trim() || (toIstDateKey(n.created_at) ?? ''),
    priority: String(n.col5 ?? 'Normal').trim() || 'Normal',
  }));

  return {
    totalStudents: studentRows.length,
    totalTeachers: facultyRows.length + Math.max(0, Number(input.orgStaffCount) || 0),
    totalClasses: batchRows.length + input.lmsHub.liveClasses.length,
    totalCourses: courseRows.length,
    activeTests,
    ongoingBatches: activeBatches.length,
    activeTestsRule: 'Published LMS Hub tests + published/registration_open workspace examinations',
    enrollmentTrend: {
      hasData: hasEnrollmentData,
      months,
    },
    academicProgress: {
      available: totalProgress > 0,
      totalRecords: totalProgress,
      overallPercent: totalProgress > 0 ? completedPercent : null,
      completedCount,
      inProgressCount,
      notStartedCount,
      completedPercent,
      inProgressPercent,
      notStartedPercent,
      formula: 'completed / total across lms-courses & lms-assignments',
    },
    todayActivities: {
      dateIst: todayIst,
      liveClassesToday,
      activeTestsToday,
      studyMaterialsToday,
      checkinsToday: Math.max(0, Number(input.checkinsToday) || 0),
    },
    recentNotices,
    studentPerformance: {
      available: false,
      reason: 'Class-wise performance averages require graded student exam/report-card records linked to classes.',
      classes: [],
    },
    timezone: 'Asia/Kolkata',
  };
}
