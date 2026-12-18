// ELTNOY Dedicated NGO ERP (ET-002) Backend Routes
// Tenant-isolated (`institute_id`) CRUD + KPI summary for Beneficiaries, Field Relief Drives, CSR/Grants, and Finance Ledger.
import { randomUUID } from 'node:crypto';
import type express from 'express';
import type { Request, RequestHandler, Response } from 'express';
import { z } from 'zod';
import type { AuthenticatedRequest } from './auth.js';

export interface NgoErpDbPool {
  query(text: string, values?: unknown[]): Promise<{ rows: Record<string, unknown>[]; rowCount?: number | null }>;
}

export interface NgoErpDeps {
  database: NgoErpDbPool;
  adminGuard: RequestHandler[];
  asyncRoute: (handler: (request: Request, response: Response) => Promise<void>) => RequestHandler;
  generateUniqueCode: (prefix: string) => string;
  UUID_RE: RegExp;
}

const BENEFICIARY_CATEGORIES = [
  'Education',
  'Health & Medical',
  'Food & Ration',
  'Women Empowerment',
  'Child Welfare',
  'Senior Citizen',
  'Disaster Relief',
  'Livelihood',
] as const;

const BENEFICIARY_STATUSES = ['active', 'assisted', 'completed', 'archived'] as const;

const DRIVE_TYPES = [
  'Health Camp',
  'Blood Donation Camp',
  'Food & Ration',
  'Sanitary Pad Drive',
  'Emergency Relief',
  'Organ Donor Drive',
  'Education Kit',
  'Tree Plantation',
  'Other',
] as const;

const DRIVE_STATUSES = ['planned', 'ongoing', 'completed', 'cancelled'] as const;

const FUNDER_TYPES = ['Corporate CSR', 'Government Grant', 'Foundation', 'International', 'Institutional'] as const;
const UC_STATUSES = ['pending', 'submitted', 'audited', 'approved'] as const;
const GRANT_STATUSES = ['pipeline', 'active', 'completed', 'closed'] as const;

const beneficiaryCreateSchema = z.object({
  fullName: z.string().trim().min(2, 'Beneficiary name is required.').max(160),
  category: z.enum(BENEFICIARY_CATEGORIES).default('Education'),
  phone: z.string().trim().max(25).optional().default(''),
  gender: z.enum(['', 'Male', 'Female', 'Other']).optional().default(''),
  age: z.union([z.coerce.number().int().min(0).max(120), z.null(), z.literal('')]).optional(),
  villageOrCity: z.string().trim().max(120).optional().default(''),
  district: z.string().trim().max(100).optional().default(''),
  state: z.string().trim().max(100).optional().default(''),
  aadhaarLast4: z.string().trim().regex(/^$|^\d{4}$/, 'Aadhaar last 4 must be 4 digits.').optional().default(''),
  familySize: z.coerce.number().int().min(1).max(50).optional().default(1),
  supportStatus: z.enum(BENEFICIARY_STATUSES).optional().default('active'),
  notes: z.string().trim().max(1000).optional().default(''),
}).strict();

const beneficiaryPatchSchema = beneficiaryCreateSchema.partial();

const driveCreateSchema = z.object({
  title: z.string().trim().min(2, 'Drive / camp title is required.').max(200),
  driveType: z.enum(DRIVE_TYPES).default('Health Camp'),
  driveDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.').optional(),
  location: z.string().trim().max(200).optional().default(''),
  leadCoordinator: z.string().trim().max(120).optional().default(''),
  volunteersCount: z.coerce.number().int().min(0).max(50000).optional().default(0),
  beneficiariesServed: z.coerce.number().int().min(0).max(500000).optional().default(0),
  unitsDistributed: z.coerce.number().int().min(0).max(5000000).optional().default(0),
  unitLabel: z.string().trim().max(40).optional().default('kits'),
  budgetInr: z.coerce.number().finite().min(0).max(500000000).optional().default(0),
  spentInr: z.coerce.number().finite().min(0).max(500000000).optional().default(0),
  status: z.enum(DRIVE_STATUSES).optional().default('planned'),
  notes: z.string().trim().max(1500).optional().default(''),
}).strict();

const drivePatchSchema = driveCreateSchema.partial();

const grantCreateSchema = z.object({
  title: z.string().trim().min(2, 'Grant / CSR project title is required.').max(200),
  funderName: z.string().trim().min(2, 'Funder / CSR partner name is required.').max(160),
  funderType: z.enum(FUNDER_TYPES).default('Corporate CSR'),
  sanctionedInr: z.coerce.number().finite().min(0).max(1000000000).optional().default(0),
  receivedInr: z.coerce.number().finite().min(0).max(1000000000).optional().default(0),
  utilizedInr: z.coerce.number().finite().min(0).max(1000000000).optional().default(0),
  startDate: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal(''), z.null()]).optional(),
  endDate: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.literal(''), z.null()]).optional(),
  ucStatus: z.enum(UC_STATUSES).optional().default('pending'),
  status: z.enum(GRANT_STATUSES).optional().default('active'),
  notes: z.string().trim().max(1500).optional().default(''),
}).strict();

const grantPatchSchema = grantCreateSchema.partial();

const financeCreateSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD date format.'),
  type: z.enum(['income', 'expense']),
  category: z.string().trim().min(2, 'Category is required.').max(120),
  title: z.string().trim().min(2, 'Description is required.').max(240),
  amountInr: z.coerce.number().finite().positive('Amount must be greater than zero.').max(500000000),
  mode: z.enum(['UPI', 'Bank Transfer', 'Cash', 'CSR Grant']).default('UPI'),
  referenceNo: z.string().trim().max(80).optional().default(''),
  grantId: z.string().trim().max(80).optional().default(''),
  driveId: z.string().trim().max(80).optional().default(''),
}).strict();

export function registerNgoErpRoutes(router: express.Router, deps: NgoErpDeps): void {
  const { database, adminGuard, asyncRoute, generateUniqueCode, UUID_RE } = deps;

  // ── 1. ERP Summary ──
  router.get('/ngo/admin/erp/summary', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const [benRes, driveRes, grantRes, finRes] = await Promise.all([
      database.query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE support_status IN ('active', 'assisted'))::int AS active
         FROM ngo_beneficiaries WHERE institute_id = $1`,
        [instituteId],
      ),
      database.query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE status = 'completed')::int AS completed,
                COALESCE(SUM(beneficiaries_served), 0)::bigint AS served,
                COALESCE(SUM(units_distributed), 0)::bigint AS units
         FROM ngo_relief_drives WHERE institute_id = $1`,
        [instituteId],
      ),
      database.query(
        `SELECT COUNT(*)::int AS total,
                COUNT(*) FILTER (WHERE status = 'active')::int AS active,
                COALESCE(SUM(sanctioned_paise), 0)::bigint AS sanctioned_paise,
                COALESCE(SUM(received_paise), 0)::bigint AS received_paise,
                COALESCE(SUM(utilized_paise), 0)::bigint AS utilized_paise
         FROM ngo_grants WHERE institute_id = $1`,
        [instituteId],
      ),
      database.query(
        `SELECT COALESCE(SUM(amount_paise) FILTER (WHERE entry_type = 'income'), 0)::bigint AS income_paise,
                COALESCE(SUM(amount_paise) FILTER (WHERE entry_type = 'expense'), 0)::bigint AS expense_paise,
                COUNT(*)::int AS entries_count
         FROM ngo_finance_entries WHERE institute_id = $1`,
        [instituteId],
      ),
    ]);

    response.set('Cache-Control', 'no-store').json({
      summary: {
        totalBeneficiaries: Number(benRes.rows[0]?.total ?? 0),
        activeBeneficiaries: Number(benRes.rows[0]?.active ?? 0),
        totalDrives: Number(driveRes.rows[0]?.total ?? 0),
        completedDrives: Number(driveRes.rows[0]?.completed ?? 0),
        totalBeneficiariesServed: Number(driveRes.rows[0]?.served ?? 0),
        totalUnitsDistributed: Number(driveRes.rows[0]?.units ?? 0),
        totalGrants: Number(grantRes.rows[0]?.total ?? 0),
        activeGrants: Number(grantRes.rows[0]?.active ?? 0),
        totalSanctionedPaise: Number(grantRes.rows[0]?.sanctioned_paise ?? 0),
        totalReceivedPaise: Number(grantRes.rows[0]?.received_paise ?? 0),
        totalUtilizedPaise: Number(grantRes.rows[0]?.utilized_paise ?? 0),
        totalIncomePaise: Number(finRes.rows[0]?.income_paise ?? 0),
        totalExpensePaise: Number(finRes.rows[0]?.expense_paise ?? 0),
        financeEntriesCount: Number(finRes.rows[0]?.entries_count ?? 0),
      },
    });
  }));

  // ── 2. Beneficiary Registry ──
  router.get('/ngo/admin/erp/beneficiaries', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const category = typeof request.query.category === 'string' ? request.query.category.trim() : '';
    const search = typeof request.query.search === 'string' ? request.query.search.trim().toLowerCase() : '';
    const values: unknown[] = [instituteId];
    const filters: string[] = ['institute_id = $1'];
    if (category && (BENEFICIARY_CATEGORIES as readonly string[]).includes(category)) {
      values.push(category);
      filters.push(`category = $${values.length}`);
    }
    if (search) {
      const escapedSearch = search.replace(/[\\%_]/g, '\\$&');
      values.push(`%${escapedSearch}%`);
      filters.push(`(lower(full_name) LIKE $${values.length} ESCAPE '\\' OR lower(beneficiary_code) LIKE $${values.length} ESCAPE '\\' OR lower(village_or_city) LIKE $${values.length} ESCAPE '\\' OR lower(district) LIKE $${values.length} ESCAPE '\\')`);
    }
    const { rows } = await database.query(
      `SELECT id, beneficiary_code, full_name, category, phone, gender, age,
              village_or_city, district, state, aadhaar_last4, family_size, support_status, notes, created_at, updated_at
       FROM ngo_beneficiaries
       WHERE ${filters.join(' AND ')}
       ORDER BY created_at DESC
       LIMIT 300`,
      values,
    );
    response.set('Cache-Control', 'no-store').json({ beneficiaries: rows });
  }));

  router.post('/ngo/admin/erp/beneficiaries', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const parsed = beneficiaryCreateSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid beneficiary details.' });
      return;
    }
    const d = parsed.data;
    const id = randomUUID();
    const code = generateUniqueCode('BEN');
    const ageVal = d.age === '' || d.age === undefined ? null : d.age;
    const { rows } = await database.query(
      `INSERT INTO ngo_beneficiaries
       (id, institute_id, beneficiary_code, full_name, category, phone, gender, age,
        village_or_city, district, state, aadhaar_last4, family_size, support_status, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)
       RETURNING *`,
      [
        id, instituteId, code, d.fullName, d.category, d.phone, d.gender, ageVal,
        d.villageOrCity, d.district, d.state, d.aadhaarLast4, d.familySize, d.supportStatus, d.notes,
      ],
    );
    response.status(201).json({ beneficiary: rows[0] });
  }));

  router.patch('/ngo/admin/erp/beneficiaries/:id', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const id = String(request.params.id || '');
    if (!UUID_RE.test(id)) {
      response.status(404).json({ error: 'Beneficiary not found.' });
      return;
    }
    const parsed = beneficiaryPatchSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid beneficiary update.' });
      return;
    }
    const existingRes = await database.query(
      'SELECT * FROM ngo_beneficiaries WHERE id = $1 AND institute_id = $2 LIMIT 1',
      [id, instituteId],
    );
    const ex = existingRes.rows[0];
    if (!ex) {
      response.status(404).json({ error: 'Beneficiary not found.' });
      return;
    }
    const d = parsed.data;
    const nextAge = d.age === undefined ? ex.age : (d.age === '' ? null : d.age);
    const { rows } = await database.query(
      `UPDATE ngo_beneficiaries
       SET full_name = $3, category = $4, phone = $5, gender = $6, age = $7,
           village_or_city = $8, district = $9, state = $10, aadhaar_last4 = $11,
           family_size = $12, support_status = $13, notes = $14, updated_at = now()
       WHERE id = $1 AND institute_id = $2
       RETURNING *`,
      [
        id,
        instituteId,
        d.fullName ?? ex.full_name,
        d.category ?? ex.category,
        d.phone ?? ex.phone,
        d.gender ?? ex.gender,
        nextAge,
        d.villageOrCity ?? ex.village_or_city,
        d.district ?? ex.district,
        d.state ?? ex.state,
        d.aadhaarLast4 ?? ex.aadhaar_last4,
        d.familySize ?? ex.family_size,
        d.supportStatus ?? ex.support_status,
        d.notes ?? ex.notes,
      ],
    );
    response.json({ beneficiary: rows[0] });
  }));

  router.delete('/ngo/admin/erp/beneficiaries/:id', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const id = String(request.params.id || '');
    if (!UUID_RE.test(id)) {
      response.status(404).json({ error: 'Beneficiary not found.' });
      return;
    }
    const res = await database.query(
      'DELETE FROM ngo_beneficiaries WHERE id = $1 AND institute_id = $2 RETURNING id',
      [id, instituteId],
    );
    if (!res.rows[0]) {
      response.status(404).json({ error: 'Beneficiary not found.' });
      return;
    }
    response.json({ ok: true });
  }));

  // ── 3. Relief Drives & Field Camps ──
  router.get('/ngo/admin/erp/drives', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const driveType = typeof request.query.driveType === 'string' ? request.query.driveType.trim() : '';
    const status = typeof request.query.status === 'string' ? request.query.status.trim() : '';
    const values: unknown[] = [instituteId];
    const filters: string[] = ['institute_id = $1'];
    if (driveType && (DRIVE_TYPES as readonly string[]).includes(driveType)) {
      values.push(driveType);
      filters.push(`drive_type = $${values.length}`);
    }
    if (status && (DRIVE_STATUSES as readonly string[]).includes(status)) {
      values.push(status);
      filters.push(`status = $${values.length}`);
    }
    const { rows } = await database.query(
      `SELECT id, drive_code, title, drive_type, drive_date, location, lead_coordinator,
              volunteers_count, beneficiaries_served, units_distributed, unit_label,
              budget_paise, spent_paise, status, notes, created_at, updated_at
       FROM ngo_relief_drives
       WHERE ${filters.join(' AND ')}
       ORDER BY drive_date DESC, created_at DESC
       LIMIT 200`,
      values,
    );
    response.set('Cache-Control', 'no-store').json({ drives: rows });
  }));

  router.post('/ngo/admin/erp/drives', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const parsed = driveCreateSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid relief drive details.' });
      return;
    }
    const d = parsed.data;
    const id = randomUUID();
    const code = generateUniqueCode('DRV');
    const driveDate = d.driveDate || new Date().toISOString().slice(0, 10);
    const { rows } = await database.query(
      `INSERT INTO ngo_relief_drives
       (id, institute_id, drive_code, title, drive_type, drive_date, location, lead_coordinator,
        volunteers_count, beneficiaries_served, units_distributed, unit_label, budget_paise, spent_paise, status, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
       RETURNING *`,
      [
        id, instituteId, code, d.title, d.driveType, driveDate, d.location, d.leadCoordinator,
        d.volunteersCount, d.beneficiariesServed, d.unitsDistributed, d.unitLabel,
        Math.round(d.budgetInr * 100), Math.round(d.spentInr * 100), d.status, d.notes,
      ],
    );
    response.status(201).json({ drive: rows[0] });
  }));

  router.patch('/ngo/admin/erp/drives/:id', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const id = String(request.params.id || '');
    if (!UUID_RE.test(id)) {
      response.status(404).json({ error: 'Drive not found.' });
      return;
    }
    const parsed = drivePatchSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid drive update.' });
      return;
    }
    const existingRes = await database.query(
      'SELECT * FROM ngo_relief_drives WHERE id = $1 AND institute_id = $2 LIMIT 1',
      [id, instituteId],
    );
    const ex = existingRes.rows[0];
    if (!ex) {
      response.status(404).json({ error: 'Drive not found.' });
      return;
    }
    const d = parsed.data;
    const { rows } = await database.query(
      `UPDATE ngo_relief_drives
       SET title = $3, drive_type = $4, drive_date = $5, location = $6, lead_coordinator = $7,
           volunteers_count = $8, beneficiaries_served = $9, units_distributed = $10, unit_label = $11,
           budget_paise = $12, spent_paise = $13, status = $14, notes = $15, updated_at = now()
       WHERE id = $1 AND institute_id = $2
       RETURNING *`,
      [
        id,
        instituteId,
        d.title ?? ex.title,
        d.driveType ?? ex.drive_type,
        d.driveDate ?? ex.drive_date,
        d.location ?? ex.location,
        d.leadCoordinator ?? ex.lead_coordinator,
        d.volunteersCount ?? ex.volunteers_count,
        d.beneficiariesServed ?? ex.beneficiaries_served,
        d.unitsDistributed ?? ex.units_distributed,
        d.unitLabel ?? ex.unit_label,
        d.budgetInr !== undefined ? Math.round(d.budgetInr * 100) : ex.budget_paise,
        d.spentInr !== undefined ? Math.round(d.spentInr * 100) : ex.spent_paise,
        d.status ?? ex.status,
        d.notes ?? ex.notes,
      ],
    );
    response.json({ drive: rows[0] });
  }));

  router.delete('/ngo/admin/erp/drives/:id', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const id = String(request.params.id || '');
    if (!UUID_RE.test(id)) {
      response.status(404).json({ error: 'Drive not found.' });
      return;
    }
    const res = await database.query(
      'DELETE FROM ngo_relief_drives WHERE id = $1 AND institute_id = $2 RETURNING id',
      [id, instituteId],
    );
    if (!res.rows[0]) {
      response.status(404).json({ error: 'Drive not found.' });
      return;
    }
    response.json({ ok: true });
  }));

  // ── 4. CSR & Grant Utilization Tracker ──
  router.get('/ngo/admin/erp/grants', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const { rows } = await database.query(
      `SELECT id, grant_code, title, funder_name, funder_type,
              sanctioned_paise, received_paise, utilized_paise,
              start_date, end_date, uc_status, status, notes, created_at, updated_at
       FROM ngo_grants
       WHERE institute_id = $1
       ORDER BY created_at DESC
       LIMIT 200`,
      [instituteId],
    );
    response.set('Cache-Control', 'no-store').json({ grants: rows });
  }));

  router.post('/ngo/admin/erp/grants', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const parsed = grantCreateSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid grant details.' });
      return;
    }
    const d = parsed.data;
    const id = randomUUID();
    const code = generateUniqueCode('GRT');
    const { rows } = await database.query(
      `INSERT INTO ngo_grants
       (id, institute_id, grant_code, title, funder_name, funder_type,
        sanctioned_paise, received_paise, utilized_paise, start_date, end_date, uc_status, status, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       RETURNING *`,
      [
        id, instituteId, code, d.title, d.funderName, d.funderType,
        Math.round(d.sanctionedInr * 100),
        Math.round(d.receivedInr * 100),
        Math.round(d.utilizedInr * 100),
        d.startDate || null,
        d.endDate || null,
        d.ucStatus,
        d.status,
        d.notes,
      ],
    );
    response.status(201).json({ grant: rows[0] });
  }));

  router.patch('/ngo/admin/erp/grants/:id', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const id = String(request.params.id || '');
    if (!UUID_RE.test(id)) {
      response.status(404).json({ error: 'Grant not found.' });
      return;
    }
    const parsed = grantPatchSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid grant update.' });
      return;
    }
    const existingRes = await database.query(
      'SELECT * FROM ngo_grants WHERE id = $1 AND institute_id = $2 LIMIT 1',
      [id, instituteId],
    );
    const ex = existingRes.rows[0];
    if (!ex) {
      response.status(404).json({ error: 'Grant not found.' });
      return;
    }
    const d = parsed.data;
    const { rows } = await database.query(
      `UPDATE ngo_grants
       SET title = $3, funder_name = $4, funder_type = $5,
           sanctioned_paise = $6, received_paise = $7, utilized_paise = $8,
           start_date = $9, end_date = $10, uc_status = $11, status = $12, notes = $13, updated_at = now()
       WHERE id = $1 AND institute_id = $2
       RETURNING *`,
      [
        id,
        instituteId,
        d.title ?? ex.title,
        d.funderName ?? ex.funder_name,
        d.funderType ?? ex.funder_type,
        d.sanctionedInr !== undefined ? Math.round(d.sanctionedInr * 100) : ex.sanctioned_paise,
        d.receivedInr !== undefined ? Math.round(d.receivedInr * 100) : ex.received_paise,
        d.utilizedInr !== undefined ? Math.round(d.utilizedInr * 100) : ex.utilized_paise,
        d.startDate !== undefined ? (d.startDate || null) : ex.start_date,
        d.endDate !== undefined ? (d.endDate || null) : ex.end_date,
        d.ucStatus ?? ex.uc_status,
        d.status ?? ex.status,
        d.notes ?? ex.notes,
      ],
    );
    response.json({ grant: rows[0] });
  }));

  router.delete('/ngo/admin/erp/grants/:id', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const id = String(request.params.id || '');
    if (!UUID_RE.test(id)) {
      response.status(404).json({ error: 'Grant not found.' });
      return;
    }
    const res = await database.query(
      'DELETE FROM ngo_grants WHERE id = $1 AND institute_id = $2 RETURNING id',
      [id, instituteId],
    );
    if (!res.rows[0]) {
      response.status(404).json({ error: 'Grant not found.' });
      return;
    }
    response.json({ ok: true });
  }));

  // ── 5. NGO Finance Ledger (PostgreSQL-backed) ──
  router.get('/ngo/admin/erp/finance', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const { rows } = await database.query(
      `SELECT id, entry_date, entry_type, category, title, amount_paise, payment_mode, reference_no, grant_id, drive_id, created_at
       FROM ngo_finance_entries
       WHERE institute_id = $1
       ORDER BY entry_date DESC, created_at DESC
       LIMIT 500`,
      [instituteId],
    );
    response.set('Cache-Control', 'no-store').json({
      entries: rows.map((r) => ({
        id: String(r.id),
        date: String(r.entry_date).slice(0, 10),
        type: String(r.entry_type) as 'income' | 'expense',
        category: String(r.category),
        title: String(r.title),
        amount: Number((Number(r.amount_paise || 0) / 100).toFixed(2)),
        mode: String(r.payment_mode || 'UPI') as 'UPI' | 'Bank Transfer' | 'Cash' | 'CSR Grant',
        referenceNo: String(r.reference_no || ''),
        grantId: r.grant_id ? String(r.grant_id) : '',
        driveId: r.drive_id ? String(r.drive_id) : '',
      })),
    });
  }));

  router.post('/ngo/admin/erp/finance', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const parsed = financeCreateSchema.safeParse(request.body ?? {});
    if (!parsed.success) {
      response.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid ledger entry.' });
      return;
    }
    const d = parsed.data;
    const cleanGrantId = d.grantId || null;
    const cleanDriveId = d.driveId || null;
    if (cleanGrantId) {
      if (!UUID_RE.test(cleanGrantId)) {
        response.status(400).json({ error: 'Invalid linked grant ID.' });
        return;
      }
      const gCheck = await database.query('SELECT id FROM ngo_grants WHERE id = $1 AND institute_id = $2 LIMIT 1', [cleanGrantId, instituteId]);
      if (!gCheck.rows[0]) {
        response.status(400).json({ error: 'Selected grant was not found for this organization.' });
        return;
      }
    }
    if (cleanDriveId) {
      if (!UUID_RE.test(cleanDriveId)) {
        response.status(400).json({ error: 'Invalid linked drive ID.' });
        return;
      }
      const dCheck = await database.query('SELECT id FROM ngo_relief_drives WHERE id = $1 AND institute_id = $2 LIMIT 1', [cleanDriveId, instituteId]);
      if (!dCheck.rows[0]) {
        response.status(400).json({ error: 'Selected relief drive was not found for this organization.' });
        return;
      }
    }
    const id = randomUUID();
    const amountPaise = Math.round(d.amountInr * 100);
    const { rows } = await database.query(
      `INSERT INTO ngo_finance_entries
       (id, institute_id, entry_date, entry_type, category, title, amount_paise, payment_mode, reference_no, grant_id, drive_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING id, entry_date, entry_type, category, title, amount_paise, payment_mode, reference_no, grant_id, drive_id`,
      [
        id, instituteId, d.date, d.type, d.category, d.title, amountPaise, d.mode,
        d.referenceNo, cleanGrantId, cleanDriveId,
      ],
    );
    const r = rows[0];
    response.status(201).json({
      entry: {
        id: String(r.id),
        date: String(r.entry_date).slice(0, 10),
        type: String(r.entry_type) as 'income' | 'expense',
        category: String(r.category),
        title: String(r.title),
        amount: Number((Number(r.amount_paise || 0) / 100).toFixed(2)),
        mode: String(r.payment_mode || 'UPI'),
        referenceNo: String(r.reference_no || ''),
        grantId: r.grant_id ? String(r.grant_id) : '',
        driveId: r.drive_id ? String(r.drive_id) : '',
      },
    });
  }));

  router.delete('/ngo/admin/erp/finance/:id', ...adminGuard, asyncRoute(async (request, response) => {
    const instituteId = (request as AuthenticatedRequest).user!.id;
    const id = String(request.params.id || '');
    if (!UUID_RE.test(id)) {
      response.status(404).json({ error: 'Ledger entry not found.' });
      return;
    }
    const res = await database.query(
      'DELETE FROM ngo_finance_entries WHERE id = $1 AND institute_id = $2 RETURNING id',
      [id, instituteId],
    );
    if (!res.rows[0]) {
      response.status(404).json({ error: 'Ledger entry not found.' });
      return;
    }
    response.json({ ok: true });
  }));
}
