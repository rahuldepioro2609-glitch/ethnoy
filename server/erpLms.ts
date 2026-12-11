import { randomUUID } from 'node:crypto';
import express, { type NextFunction, type Request, type RequestHandler, type Response, type Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { requireAuth, requireRoles, type AuthenticatedRequest } from './auth.js';
import { pool } from './db.js';
import { buildWhatsAppReceiptUrl } from './registrationPdf.js';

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
  'lms-courses': 'lms',
  'lms-materials': 'lms',
  'lms-assignments': 'lms',
} as const;

export type ErpLmsModuleId = keyof typeof ERP_LMS_MODULE_SUITES;
const VALID_MODULE_IDS = Object.keys(ERP_LMS_MODULE_SUITES) as [ErpLmsModuleId, ...ErpLmsModuleId[]];

const ALLOWED_ORG_TYPES = new Set(['ET-001', 'ET-005']);

const TEMPLATE_TO_ORG_CODE: Record<string, string> = {
  school: 'ET-001',
  ngo: 'ET-002',
  coaching: 'ET-003',
  college: 'ET-004',
  academy: 'ET-005',
  university: 'ET-006',
  skill: 'ET-007',
  corporate: 'ET-008',
};

export const OFFICIAL_RECORDING_CREDIT_PACKS = {
  'starter-10': { id: 'starter-10', label: 'Starter Pack', credits: 10, priceInr: 499 },
  'growth-30': { id: 'growth-30', label: 'Growth Pack', credits: 30, priceInr: 1299 },
  'campus-100': { id: 'campus-100', label: 'Campus Pack', credits: 100, priceInr: 3499 },
} as const;

type CreditPackId = keyof typeof OFFICIAL_RECORDING_CREDIT_PACKS;
const VALID_PACK_IDS = Object.keys(OFFICIAL_RECORDING_CREDIT_PACKS) as [CreditPackId, ...CreditPackId[]];

function asyncRoute(handler: (request: Request, response: Response) => Promise<void>): RequestHandler {
  return (request, response, next: NextFunction) => {
    handler(request, response).catch(next);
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
    orgTypeCode: String(row.org_type_code) as 'ET-001' | 'ET-005',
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
  const orgTypeCode = String(row.org_type_code) === 'ET-001' ? 'ET-001' : 'ET-005';
  return {
    id: String(row.institute_id),
    instituteId: String(row.institute_id),
    orgTypeCode: orgTypeCode as 'ET-001' | 'ET-005',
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

  const publicEnrollLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 40,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many enrollment requests. Please try again in a few minutes.' },
  });

  // ===================== ERP + LMS RECORDS =====================

  router.get('/center/erp-lms/records', ...CENTER_ONLY, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const meta = await resolveInstituteMeta(database, user.id);
    if (!ALLOWED_ORG_TYPES.has(meta.orgTypeCode)) {
      response.status(403).json({
        error: 'Unified ERP & LMS is available exclusively for Schools (ET-001) and Academies (ET-005).',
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

  router.post('/center/erp-lms/records', ...CENTER_ONLY, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const meta = await resolveInstituteMeta(database, user.id);
    if (!ALLOWED_ORG_TYPES.has(meta.orgTypeCode)) {
      response.status(403).json({
        error: 'Unified ERP & LMS is available exclusively for Schools (ET-001) and Academies (ET-005).',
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

  router.patch('/center/erp-lms/records/:id', ...CENTER_ONLY, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const meta = await resolveInstituteMeta(database, user.id);
    if (!ALLOWED_ORG_TYPES.has(meta.orgTypeCode)) {
      response.status(403).json({
        error: 'Unified ERP & LMS is available exclusively for Schools (ET-001) and Academies (ET-005).',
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

  router.post('/center/erp-lms/records/:id/remove', ...CENTER_ONLY, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const meta = await resolveInstituteMeta(database, user.id);
    if (!ALLOWED_ORG_TYPES.has(meta.orgTypeCode)) {
      response.status(403).json({
        error: 'Unified ERP & LMS is available exclusively for Schools (ET-001) and Academies (ET-005).',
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

  // ===================== LIVE E-CLASS (AUTHENTICATED INSTITUTE DASHBOARD) =====================

  router.get('/center/live-eclass', ...CENTER_ONLY, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const meta = await resolveInstituteMeta(database, user.id);
    if (!ALLOWED_ORG_TYPES.has(meta.orgTypeCode)) {
      response.status(403).json({
        error: 'Live E-Class is available exclusively for Schools (ET-001) and Academies (ET-005). NGOs use non-recording Live Meet.',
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

  router.put('/center/live-eclass/settings', ...CENTER_ONLY, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const meta = await resolveInstituteMeta(database, user.id);
    if (!ALLOWED_ORG_TYPES.has(meta.orgTypeCode)) {
      response.status(403).json({
        error: 'Live E-Class is available exclusively for Schools (ET-001) and Academies (ET-005).',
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

  router.post('/center/live-eclass/credits/recharge', ...CENTER_ONLY, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const meta = await resolveInstituteMeta(database, user.id);
    if (!ALLOWED_ORG_TYPES.has(meta.orgTypeCode)) {
      response.status(403).json({
        error: 'Recording credits are available exclusively for Schools (ET-001) and Academies (ET-005).',
        code: 'LIVE_ECLASS_ORG_TYPE_FORBIDDEN',
      });
      return;
    }

    const parsed = rechargePackSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: 'Invalid ELTNOY Recording Credit pack.' });
      return;
    }

    await ensureEClassSettingsRow(database, user.id, meta);
    const pack = OFFICIAL_RECORDING_CREDIT_PACKS[parsed.data.packId];

    const updatedRes = await database.query(
      `UPDATE institute_eclass_settings
          SET recording_credits = recording_credits + $2,
              updated_by = $1,
              updated_at = now()
        WHERE institute_id = $1
        RETURNING *`,
      [user.id, pack.credits],
    );

    const txnRes = await database.query(
      `INSERT INTO institute_eclass_credit_ledger
         (id, institute_id, txn_type, credits_delta, amount_inr, note, created_by)
       VALUES ($1, $2, 'recharge', $3, $4, $5, $2)
       RETURNING *`,
      [randomUUID(), user.id, pack.credits, pack.priceInr, `ELTNOY ${pack.label} (${pack.credits} Recording Credits)`],
    );

    response.status(201).json({
      settings: mapEClassSettings(updatedRes.rows[0]),
      transaction: mapCreditTxn(txnRes.rows[0]),
    });
  }));

  router.post('/center/live-eclass/sessions', ...CENTER_ONLY, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const meta = await resolveInstituteMeta(database, user.id);
    if (!ALLOWED_ORG_TYPES.has(meta.orgTypeCode)) {
      response.status(403).json({
        error: 'Live E-Class hosting is available exclusively for Schools (ET-001) and Academies (ET-005).',
        code: 'LIVE_ECLASS_ORG_TYPE_FORBIDDEN',
      });
      return;
    }

    const parsed = createSessionSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid Live E-Class payload.' });
      return;
    }

    const settingsRow = await ensureEClassSettingsRow(database, user.id, meta);
    const d = parsed.data;

    let updatedSettingsRow = settingsRow;
    if (d.recorded) {
      const deducted = await database.query(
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
        response.status(400).json({
          error: 'Insufficient ELTNOY Recording Credits. Recharge credits first or uncheck recording.',
          code: 'INSUFFICIENT_RECORDING_CREDITS',
        });
        return;
      }
      updatedSettingsRow = deducted.rows[0];
    }

    const sessionId = randomUUID();
    const instructor = String(updatedSettingsRow.instructor_name || 'Lead Faculty');
    const sessionRes = await database.query(
      `INSERT INTO institute_eclass_sessions
         (id, institute_id, title, instructor, schedule_label, recorded, status, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, 'live', $2)
       RETURNING *`,
      [sessionId, user.id, d.title, instructor, d.scheduleLabel || 'Live Now', d.recorded],
    );

    let transaction: ReturnType<typeof mapCreditTxn> | null = null;
    if (d.recorded) {
      const txnRes = await database.query(
        `INSERT INTO institute_eclass_credit_ledger
           (id, institute_id, txn_type, credits_delta, note, session_id, created_by)
         VALUES ($1, $2, 'usage', -1, $3, $4, $2)
         RETURNING *`,
        [randomUUID(), user.id, `Cloud Recording: ${d.title}`, sessionId],
      );
      transaction = mapCreditTxn(txnRes.rows[0]);
    }

    response.status(201).json({
      session: mapEClassSession(sessionRes.rows[0]),
      settings: mapEClassSettings(updatedSettingsRow),
      transaction,
    });
  }));

  router.post('/center/live-eclass/sessions/:id/end', ...CENTER_ONLY, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const meta = await resolveInstituteMeta(database, user.id);
    if (!ALLOWED_ORG_TYPES.has(meta.orgTypeCode)) {
      response.status(403).json({
        error: 'Live E-Class hosting is available exclusively for Schools (ET-001) and Academies (ET-005).',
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
            AND s.org_type_code IN ('ET-001', 'ET-005')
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
          AND s.org_type_code IN ('ET-001', 'ET-005')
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

  return router;
}
