import { randomUUID } from 'node:crypto';
import express, { type NextFunction, type Request, type RequestHandler, type Response, type Router } from 'express';
import { z } from 'zod';
import { requireAuth, requireRoles, type AuthenticatedRequest } from './auth.js';
import { pool } from './db.js';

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

async function resolveInstituteOrgTypeCode(database: ErpLmsQueryClient, instituteId: string): Promise<string> {
  const [websiteRes, identRes, profileRes] = await Promise.all([
    database.query('SELECT organization_type_code, site_template FROM institute_websites WHERE institute_id = $1 LIMIT 1', [instituteId]).catch(() => ({ rows: [] as Row[] })),
    database.query('SELECT organization_type_code FROM institute_identifiers WHERE institute_id = $1 LIMIT 1', [instituteId]).catch(() => ({ rows: [] as Row[] })),
    database.query('SELECT institute_type FROM institute_identity_profiles WHERE institute_id = $1 LIMIT 1', [instituteId]).catch(() => ({ rows: [] as Row[] })),
  ]);
  const rawWebsite = String(websiteRes.rows[0]?.organization_type_code ?? '').trim().toUpperCase();
  const rawIdent = String(identRes.rows[0]?.organization_type_code ?? '').trim().toUpperCase();
  const rawProfile = String(profileRes.rows[0]?.institute_type ?? '').trim().toUpperCase();
  const rawTemplate = String(websiteRes.rows[0]?.site_template ?? '').trim().toLowerCase();

  for (const candidate of [rawWebsite, rawIdent, rawProfile]) {
    if (/^ET-00[1-8]$/.test(candidate)) return candidate;
  }
  return TEMPLATE_TO_ORG_CODE[rawTemplate] || 'ET-001';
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

export function createErpLmsRouter(database: ErpLmsQueryClient = pool): Router {
  const router = express.Router();

  // List all active ERP & LMS records for the signed-in School (ET-001) or Academy (ET-005)
  router.get('/center/erp-lms/records', ...CENTER_ONLY, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const orgTypeCode = await resolveInstituteOrgTypeCode(database, user.id);
    if (!ALLOWED_ORG_TYPES.has(orgTypeCode)) {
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
      orgTypeCode,
      records: rows.map(mapRecord),
    });
  }));

  // Create a new ERP or LMS record for the signed-in School / Academy
  router.post('/center/erp-lms/records', ...CENTER_ONLY, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const orgTypeCode = await resolveInstituteOrgTypeCode(database, user.id);
    if (!ALLOWED_ORG_TYPES.has(orgTypeCode)) {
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
        orgTypeCode,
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

  // Update an existing ERP or LMS record (fields and/or status)
  router.patch('/center/erp-lms/records/:id', ...CENTER_ONLY, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const orgTypeCode = await resolveInstituteOrgTypeCode(database, user.id);
    if (!ALLOWED_ORG_TYPES.has(orgTypeCode)) {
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

    if (d.col1 !== undefined) {
      params.push(d.col1);
      sets.push(`col1 = $${params.length}`);
    }
    if (d.col2 !== undefined) {
      params.push(d.col2 || '—');
      sets.push(`col2 = $${params.length}`);
    }
    if (d.col3 !== undefined) {
      params.push(d.col3 || '—');
      sets.push(`col3 = $${params.length}`);
    }
    if (d.col4 !== undefined) {
      params.push(d.col4 || '—');
      sets.push(`col4 = $${params.length}`);
    }
    if (d.col5 !== undefined) {
      params.push(d.col5 || '—');
      sets.push(`col5 = $${params.length}`);
    }
    if (d.status !== undefined) {
      params.push(d.status);
      sets.push(`status = $${params.length}`);
    }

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

  // Soft-remove an ERP or LMS record (preserves least-privilege zero-DELETE policy)
  router.post('/center/erp-lms/records/:id/remove', ...CENTER_ONLY, asyncRoute(async (request, response) => {
    const user = (request as AuthenticatedRequest).user!;
    const orgTypeCode = await resolveInstituteOrgTypeCode(database, user.id);
    if (!ALLOWED_ORG_TYPES.has(orgTypeCode)) {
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

  return router;
}
