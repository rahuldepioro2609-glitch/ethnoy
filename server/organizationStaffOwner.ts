// Staff & Roles (Institute owner), 2026-11-29. Extends SM-1 Organization Staff (server/organizationStaff.ts) on the
// same tables and the same append-only org_staff_audit_events. Product Owner decisions of 2026-11-29:
// - the Owner may revoke and re-issue invitations (codes stay random, hashed, single-use, 72 hours, SM2-P01);
// - the Owner may suspend, reactivate and remove their own staff (first activation stays Super Admin only, Q115);
// - custom roles use the fixed permission catalogue in src/utils/staffPermissions.ts (D-08 catalogue);
// - the Owner may read their own organization's staff-management events (C-03, this module only; the platform audit
//   log stays Super Admin only, A-12).
// Every query is scoped to the signed-in Owner's organization (the center account). Staff sessions never reach these
// routes (OWNER_GUARDS), so no staff member can change roles or permissions, their own or anyone else's.
import { randomBytes, randomUUID } from 'node:crypto';
import express, { type Request, type Response, type Router } from 'express';
import type { PoolClient } from 'pg';
import { z } from 'zod';
import { requireAuth, requireRoles, type AuthenticatedRequest } from './auth.js';
import { pool } from './db.js';
import { ORG_STAFF_INVITATION_TTL_MS, ORG_STAFF_ROLE_CODES, hashInvitationCode, staffEmailSchema, staffMobileSchema } from './organizationStaff.js';
import { toCsv } from '../src/utils/questionImport.js';
import { PERMISSION_CODES, TEMPLATE_PERMISSIONS, customRolePermissionIssues, maskMobile } from '../src/utils/staffPermissions.js';
import { requireCenterOwnerOnly } from './centerRbac.js';

const OWNER_GUARDS = [requireAuth, requireRoles('center')] as const;
const orgOf = (request: Request) => (request as AuthenticatedRequest).user!.id;
type Outcome = { status: number; body: Record<string, unknown> };
const uuid = z.string().uuid();

/** Events the Owner sees in Activity (staff-management only; sign-in events stay out). */
export const MANAGEMENT_ACTIONS = [
  'member.invited', 'member.invitation_accepted', 'invitation.resent', 'invitation.revoked', 'member.activated', 'member.activation_refused',
  'member.roles_changed', 'member.edited', 'member.suspended', 'member.reactivated', 'member.removed', 'members.exported',
  'custom_role.created', 'custom_role.edited', 'custom_role.status_changed', 'department.created', 'department.edited', 'department.status_changed',
] as const;

const MEMBER_COLUMNS = `m.id, m.staff_id, m.display_name, m.email, m.mobile, m.department_id, d.name AS department_name, m.designation, m.status, m.status_reason,
  m.accepted_at IS NOT NULL AS accepted, m.verified_at IS NOT NULL AS verified, m.activated_at, m.suspended_at, m.removed_at, m.created_at, m.version,
  COALESCE((SELECT json_agg(mr.role_code ORDER BY mr.role_code) FROM org_staff_member_roles mr
            WHERE mr.member_id = m.id AND mr.organization_id = m.organization_id AND mr.revoked_at IS NULL), '[]'::json) AS roles,
  COALESCE((SELECT json_agg(json_build_object('id', cr.id, 'name', cr.name) ORDER BY cr.name) FROM org_staff_member_custom_roles mc
            JOIN org_staff_custom_roles cr ON cr.id = mc.custom_role_id AND cr.organization_id = mc.organization_id
            WHERE mc.member_id = m.id AND mc.organization_id = m.organization_id AND mc.revoked_at IS NULL), '[]'::json) AS custom_roles,
  (SELECT CASE WHEN i.used_at IS NOT NULL THEN 'accepted' WHEN i.revoked_at IS NOT NULL THEN 'revoked' WHEN i.expires_at > now() THEN 'pending' ELSE 'expired' END
     FROM org_staff_invitations i WHERE i.member_id = m.id AND i.organization_id = m.organization_id ORDER BY i.created_at DESC LIMIT 1) AS invitation_state`;
const MEMBER_FROM = 'FROM org_staff_members m LEFT JOIN org_staff_departments d ON d.id = m.department_id AND d.organization_id = m.organization_id';
const DIRECTORY_FILTERS = `m.organization_id = $1
  AND ($2::text IS NULL OR m.staff_id ILIKE $2 OR m.display_name ILIKE $2 OR m.email ILIKE $2 OR m.mobile LIKE $2)
  AND ($3::text IS NULL OR m.department_id = $3)
  AND ($4::text IS NULL OR EXISTS (SELECT 1 FROM org_staff_member_roles r WHERE r.member_id = m.id AND r.organization_id = m.organization_id AND r.revoked_at IS NULL AND r.role_code = $4))
  AND ($5::text IS NULL OR EXISTS (SELECT 1 FROM org_staff_member_custom_roles c WHERE c.member_id = m.id AND c.organization_id = m.organization_id AND c.revoked_at IS NULL AND c.custom_role_id = $5))
  AND (CASE WHEN $6 = 'current' THEN m.status <> 'removed' WHEN $6 = 'all' THEN true ELSE m.status = $6 END)`;
const INVITATION_STATE = `CASE WHEN i.used_at IS NOT NULL THEN 'accepted' WHEN i.revoked_at IS NOT NULL THEN 'revoked' WHEN i.expires_at > now() THEN 'pending' ELSE 'expired' END`;

export const STAFF_OWNER_SQL = Object.freeze({
  stats: `SELECT count(*) FILTER (WHERE status <> 'removed')::int AS total, count(*) FILTER (WHERE status = 'active')::int AS active,
         count(*) FILTER (WHERE status = 'suspended')::int AS suspended, count(*) FILTER (WHERE status = 'invited')::int AS invited,
         count(*) FILTER (WHERE status <> 'removed' AND (EXISTS (SELECT 1 FROM org_staff_member_roles r WHERE r.member_id = m.id AND r.organization_id = m.organization_id AND r.revoked_at IS NULL)
           OR EXISTS (SELECT 1 FROM org_staff_member_custom_roles c WHERE c.member_id = m.id AND c.organization_id = m.organization_id AND c.revoked_at IS NULL)))::int AS assigned
       FROM org_staff_members m WHERE m.organization_id = $1`,
  invitationStats: `SELECT count(*) FILTER (WHERE i.used_at IS NULL AND i.revoked_at IS NULL AND i.expires_at > now())::int AS pending,
         count(*) FILTER (WHERE i.used_at IS NULL AND i.revoked_at IS NULL AND i.expires_at <= now())::int AS expired
       FROM org_staff_invitations i JOIN org_staff_members m ON m.id = i.member_id AND m.organization_id = i.organization_id
       WHERE i.organization_id = $1 AND m.status <> 'removed'`,
  templateCounts: `SELECT r.role_code, count(*)::int AS members FROM org_staff_member_roles r JOIN org_staff_members m ON m.id = r.member_id AND m.organization_id = r.organization_id
       WHERE r.organization_id = $1 AND r.revoked_at IS NULL AND m.status <> 'removed' GROUP BY r.role_code`,
  customRoles: `SELECT cr.id, cr.name, cr.description, cr.permissions, cr.status, cr.version, cr.created_at, cr.updated_at,
         (SELECT count(*) FROM org_staff_member_custom_roles c JOIN org_staff_members m ON m.id = c.member_id AND m.organization_id = c.organization_id
          WHERE c.custom_role_id = cr.id AND c.organization_id = cr.organization_id AND c.revoked_at IS NULL AND m.status <> 'removed')::int AS members
       FROM org_staff_custom_roles cr WHERE cr.organization_id = $1 ORDER BY cr.status, lower(cr.name) LIMIT 200`,
  departments: `SELECT d.id, d.name, d.description, d.status, d.version, d.head_member_id, h.display_name AS head_name, h.staff_id AS head_staff_id, d.created_at, d.updated_at,
         (SELECT count(*) FROM org_staff_members m WHERE m.department_id = d.id AND m.organization_id = d.organization_id AND m.status <> 'removed')::int AS staff_count
       FROM org_staff_departments d LEFT JOIN org_staff_members h ON h.id = d.head_member_id AND h.organization_id = d.organization_id
       WHERE d.organization_id = $1 AND ($2::text IS NULL OR d.name ILIKE $2) AND ($3 = 'all' OR d.status = $3) ORDER BY d.status, lower(d.name) LIMIT 200`,
  activity: `SELECT e.id, e.occurred_at, e.actor_kind, e.action, e.target_member_id, e.details, t.staff_id AS target_staff_id, t.display_name AS target_name
       FROM org_staff_audit_events e LEFT JOIN org_staff_members t ON t.id = e.target_member_id AND t.organization_id = e.organization_id
       WHERE e.organization_id = $1 AND e.action = ANY($2::text[]) AND ($3::text IS NULL OR e.target_member_id = $3)
       ORDER BY e.occurred_at DESC, e.id LIMIT $4 OFFSET $5`,
  activityTotal: 'SELECT count(*)::int AS total FROM org_staff_audit_events e WHERE e.organization_id = $1 AND e.action = ANY($2::text[]) AND ($3::text IS NULL OR e.target_member_id = $3)',
  directory: `SELECT ${MEMBER_COLUMNS} ${MEMBER_FROM} WHERE ${DIRECTORY_FILTERS} ORDER BY m.created_at DESC, m.id LIMIT $7 OFFSET $8`,
  directoryTotal: `SELECT count(*)::int AS total FROM org_staff_members m WHERE ${DIRECTORY_FILTERS}`,
  member: `SELECT ${MEMBER_COLUMNS} ${MEMBER_FROM} WHERE m.id = $1 AND m.organization_id = $2`,
  lockMember: 'SELECT id, status, version, password_hash IS NOT NULL AS accepted, staff_id FROM org_staff_members WHERE id = $1 AND organization_id = $2 FOR UPDATE',
  memberInvitations: `SELECT i.id, i.created_at, i.expires_at, i.used_at, i.revoked_at, i.delivery, ${INVITATION_STATE} AS state
       FROM org_staff_invitations i WHERE i.member_id = $1 AND i.organization_id = $2 ORDER BY i.created_at DESC LIMIT 20`,
  invitations: `SELECT i.id, i.member_id, m.staff_id, m.display_name, m.email, m.status AS member_status, i.created_at, i.expires_at, i.used_at, i.revoked_at, i.delivery, ${INVITATION_STATE} AS state
       FROM org_staff_invitations i JOIN org_staff_members m ON m.id = i.member_id AND m.organization_id = i.organization_id
       WHERE i.organization_id = $1 AND ($2 = 'all' OR ${INVITATION_STATE} = $2) ORDER BY i.created_at DESC, i.id LIMIT $3 OFFSET $4`,
  invitationsTotal: `SELECT count(*)::int AS total FROM org_staff_invitations i WHERE i.organization_id = $1 AND ($2 = 'all' OR ${INVITATION_STATE} = $2)`,
  editMember: `UPDATE org_staff_members SET email = $4, mobile = $5, department_id = $6, designation = $7, version = version + 1, updated_at = now()
       WHERE id = $1 AND organization_id = $2 AND version = $3 AND status <> 'removed' RETURNING id, version`,
  suspend: `UPDATE org_staff_members SET status = 'suspended', suspended_at = now(), status_reason = $4, version = version + 1, updated_at = now()
       WHERE id = $1 AND organization_id = $2 AND version = $3 AND status = 'active' RETURNING id, version`,
  reactivate: `UPDATE org_staff_members SET status = 'active', suspended_at = NULL, status_reason = '', version = version + 1, updated_at = now()
       WHERE id = $1 AND organization_id = $2 AND version = $3 AND status = 'suspended' AND activated_at IS NOT NULL AND verified_at IS NOT NULL RETURNING id, version`,
  remove: `UPDATE org_staff_members SET status = 'removed', removed_at = now(), suspended_at = NULL, status_reason = $4, version = version + 1, updated_at = now()
       WHERE id = $1 AND organization_id = $2 AND version = $3 AND status IN ('invited', 'active', 'suspended') RETURNING id, version`,
  endSessions: 'UPDATE org_staff_sessions SET revoked_at = now() WHERE member_id = $1 AND organization_id = $2 AND revoked_at IS NULL',
  revokeOpen: 'UPDATE org_staff_invitations SET revoked_at = now() WHERE member_id = $1 AND organization_id = $2 AND used_at IS NULL AND revoked_at IS NULL RETURNING id',
  clearDepartmentHead: 'UPDATE org_staff_departments SET head_member_id = NULL, version = version + 1, updated_at = now() WHERE organization_id = $2 AND head_member_id = $1',
  insertInvitation: `INSERT INTO org_staff_invitations (id, member_id, organization_id, code_hash, expires_at) VALUES ($1, $2, $3, $4, $5) RETURNING id, expires_at`,
  activeDepartment: "SELECT id FROM org_staff_departments WHERE id = $1 AND organization_id = $2 AND status = 'active'",
  insertRole: `INSERT INTO org_staff_custom_roles (id, organization_id, name, description, permissions, created_by) VALUES ($1, $2, $3, $4, $5::text[], $2)
       RETURNING id, name, description, permissions, status, version`,
  lockRole: 'SELECT id, name, permissions, status, version FROM org_staff_custom_roles WHERE id = $1 AND organization_id = $2 FOR UPDATE',
  editRole: `UPDATE org_staff_custom_roles SET name = $4, description = $5, permissions = $6::text[], version = version + 1, updated_at = now()
       WHERE id = $1 AND organization_id = $2 AND version = $3 AND status = 'active' RETURNING id, name, description, permissions, status, version`,
  roleStatus: `UPDATE org_staff_custom_roles SET status = $4, version = version + 1, updated_at = now() WHERE id = $1 AND organization_id = $2 AND version = $3 AND status <> $4
       RETURNING id, name, status, version`,
  roleAssignments: `SELECT count(*)::int AS n FROM org_staff_member_custom_roles c JOIN org_staff_members m ON m.id = c.member_id AND m.organization_id = c.organization_id
       WHERE c.custom_role_id = $1 AND c.organization_id = $2 AND c.revoked_at IS NULL AND m.status <> 'removed'`,
  insertDepartment: `INSERT INTO org_staff_departments (id, organization_id, name, description, head_member_id) VALUES ($1, $2, $3, $4, $5) RETURNING id, name, status, version`,
  lockDepartment: 'SELECT id, name, status, version FROM org_staff_departments WHERE id = $1 AND organization_id = $2 FOR UPDATE',
  editDepartment: `UPDATE org_staff_departments SET name = $4, description = $5, head_member_id = $6, version = version + 1, updated_at = now()
       WHERE id = $1 AND organization_id = $2 AND version = $3 RETURNING id, name, status, version`,
  departmentStatus: `UPDATE org_staff_departments SET status = $4, version = version + 1, updated_at = now() WHERE id = $1 AND organization_id = $2 AND version = $3 AND status <> $4
       RETURNING id, name, status, version`,
  departmentMembers: "SELECT count(*)::int AS n FROM org_staff_members WHERE department_id = $1 AND organization_id = $2 AND status <> 'removed'",
  moveDepartment: "UPDATE org_staff_members SET department_id = $3, version = version + 1, updated_at = now() WHERE department_id = $1 AND organization_id = $2 AND status <> 'removed' RETURNING id",
  headCandidate: "SELECT id FROM org_staff_members WHERE id = $1 AND organization_id = $2 AND status <> 'removed'",
  exportRows: `SELECT ${MEMBER_COLUMNS} ${MEMBER_FROM} WHERE m.organization_id = $1 AND m.status <> 'removed' ORDER BY m.staff_id LIMIT 5000`,
  audit: `INSERT INTO org_staff_audit_events (id, organization_id, actor_kind, actor_id, action, target_member_id, details) VALUES ($1, $2, 'organization_owner', $2, $3, $4, $5::jsonb)`,
});

async function withTransaction<T>(work: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}
const audit = (client: PoolClient, organizationId: string, action: string, target: string | null, details: Record<string, unknown> = {}) =>
  client.query(STAFF_OWNER_SQL.audit, [randomUUID(), organizationId, action, target, JSON.stringify(details)]);
const likePattern = (value: string) => `%${value.replace(/[\\%_]/g, (ch) => `\\${ch}`)}%`;
const constraintOf = (error: unknown) => (typeof error === 'object' && error !== null && 'constraint' in error ? String((error as { constraint: unknown }).constraint) : '');
const isCode = (error: unknown, code: string) => typeof error === 'object' && error !== null && (error as { code?: string }).code === code;
const CONFLICT_MESSAGES: Readonly<Record<string, string>> = {
  org_staff_members_email_idx: 'A staff member with this email already exists in your organization.',
  org_staff_members_mobile_idx: 'A staff member with this mobile number already exists in your organization.',
  org_staff_departments_name_idx: 'You already have a department with this name.',
  org_staff_custom_roles_name_idx: 'You already have a role with this name.',
};
function sendValidation(response: Response, error: z.ZodError): void {
  response.status(400).json({ error: error.issues[0]?.message ?? 'Invalid request.', issues: error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })) });
}
function route(handler: (request: Request, response: Response) => Promise<void>) {
  return (request: Request, response: Response, next: (error?: unknown) => void) => {
    handler(request, response).catch((error) => {
      if (isCode(error, '42P01') || isCode(error, '42703')) { response.status(503).json({ error: 'Staff management is not installed yet. The reviewed staff migration has not been applied.', code: 'STAFF_NOT_INSTALLED' }); return; }
      if (isCode(error, '23505')) { response.status(409).json({ error: CONFLICT_MESSAGES[constraintOf(error)] ?? 'That already exists in your organization.', code: 'DUPLICATE' }); return; }
      if (isCode(error, '23503')) { response.status(404).json({ error: 'That department, member or role is not part of your organization.', code: 'NOT_IN_ORGANIZATION' }); return; }
      next(error);
    });
  };
}
const presentMember = (row: Record<string, unknown>, revealMobile: boolean) => ({
  ...row, mobile: revealMobile ? row.mobile : maskMobile(String(row.mobile ?? '')),
});

export function createOrgStaffOwnerRouter(): Router {
  const router = express.Router();
  const json = (response: Response, outcome: Outcome) => { response.set('Cache-Control', 'no-store'); response.status(outcome.status).json(outcome.body); };

  router.get('/center/staff/overview', ...OWNER_GUARDS, requireCenterOwnerOnly, route(async (request, response) => {
    if (Object.keys(request.query ?? {}).length) { response.status(400).json({ error: 'The overview takes no filters.' }); return; }
    const org = orgOf(request);
    const [stats, invitations, templates, customRoles, departments, activity] = await Promise.all([
      pool.query(STAFF_OWNER_SQL.stats, [org]), pool.query(STAFF_OWNER_SQL.invitationStats, [org]), pool.query(STAFF_OWNER_SQL.templateCounts, [org]),
      pool.query(STAFF_OWNER_SQL.customRoles, [org]), pool.query(STAFF_OWNER_SQL.departments, [org, null, 'all']),
      pool.query(STAFF_OWNER_SQL.activity, [org, [...MANAGEMENT_ACTIONS], null, 6, 0]),
    ]);
    const byTemplate = new Map(templates.rows.map((row) => [String(row.role_code), Number(row.members)]));
    const activeCustom = customRoles.rows.filter((row) => row.status === 'active');
    json(response, { status: 200, body: {
      stats: { ...stats.rows[0], pendingInvitations: invitations.rows[0]?.pending ?? 0, expiredInvitations: invitations.rows[0]?.expired ?? 0, roles: ORG_STAFF_ROLE_CODES.length + activeCustom.length },
      roleSummary: [...ORG_STAFF_ROLE_CODES.map((code) => ({ key: code, kind: 'template', members: byTemplate.get(code) ?? 0 })), ...activeCustom.map((row) => ({ key: String(row.id), name: String(row.name), kind: 'custom', members: Number(row.members) }))],
      permissions: { total: PERMISSION_CODES.length, customRoles: activeCustom.length, roles: ORG_STAFF_ROLE_CODES.length + activeCustom.length, assignedUsers: stats.rows[0]?.assigned ?? 0 },
      departments: departments.rows.map((row) => ({ id: row.id, name: row.name, status: row.status })),
      customRoles: customRoles.rows.map((row) => ({ id: row.id, name: row.name, status: row.status })),
      activity: activity.rows,
      // What is actually in place (no decorative ticks): each item says whether it holds and why.
      accessControl: [
        { key: 'isolation', ok: true, text: 'Institute-level isolation: every staff query is limited to your institute.' },
        { key: 'audit', ok: true, text: 'Audit logging: every staff-management action is recorded in an append-only log.' },
        { key: 'last_admin', ok: true, text: 'Owner protection: the institute owner account cannot be suspended, removed or changed from here, and no staff role can manage staff.' },
        { key: 'rbac', ok: false, text: 'Role-based access: roles and permissions are recorded and checked against the catalogue, but staff cannot use Workspace modules yet (staff work modules are not built, and accounts cannot be activated until an SMS provider is approved).' },
      ],
    } });
  }));

  const directorySchema = z.object({
    search: z.string().trim().max(100).default(''), departmentId: uuid.optional(),
    role: z.union([z.enum(ORG_STAFF_ROLE_CODES), z.string().regex(/^custom:[0-9a-f-]{36}$/)]).optional(),
    status: z.enum(['current', 'all', 'invited', 'active', 'suspended', 'removed']).default('current'),
    page: z.coerce.number().int().min(1).max(10_000).default(1),
    pageSize: z.coerce.number().int().refine((value) => [10, 25, 50].includes(value), 'Page size must be 10, 25 or 50.').default(10),
  }).strict();
  router.get('/center/staff/directory', ...OWNER_GUARDS, requireCenterOwnerOnly, route(async (request, response) => {
    const parsed = directorySchema.safeParse(request.query);
    if (!parsed.success) { sendValidation(response, parsed.error); return; }
    const q = parsed.data;
    const template = q.role && !q.role.startsWith('custom:') ? q.role : null;
    const custom = q.role?.startsWith('custom:') ? q.role.slice(7) : null;
    const digits = q.search.replace(/\D/g, '');
    const pattern = q.search ? likePattern(digits.length >= 4 && digits.length === q.search.replace(/[\s+-]/g, '').length ? digits : q.search) : null;
    const filters = [orgOf(request), pattern, q.departmentId ?? null, template, custom, q.status];
    const [rows, total] = await Promise.all([pool.query(STAFF_OWNER_SQL.directory, [...filters, q.pageSize, (q.page - 1) * q.pageSize]), pool.query(STAFF_OWNER_SQL.directoryTotal, filters)]);
    json(response, { status: 200, body: { members: rows.rows.map((row) => presentMember(row, false)), total: total.rows[0]?.total ?? 0, page: q.page, pageSize: q.pageSize } });
  }));

  router.get('/center/staff/export', ...OWNER_GUARDS, requireCenterOwnerOnly, route(async (request, response) => {
    if (Object.keys(request.query ?? {}).length) { response.status(400).json({ error: 'The export takes no options.' }); return; }
    const org = orgOf(request);
    const csv = await withTransaction(async (client) => {
      const { rows } = await client.query(STAFF_OWNER_SQL.exportRows, [org]);
      await audit(client, org, 'members.exported', null, { rowCount: rows.length });
      const roleText = (row: Record<string, unknown>) => [...(row.roles as string[]), ...(row.custom_roles as Array<{ name: string }>).map((role) => role.name)].join('; ');
      return toCsv([['staff_id', 'name', 'email', 'mobile', 'department', 'designation', 'roles', 'status', 'joined'],
        ...rows.map((row) => [String(row.staff_id), String(row.display_name), String(row.email), maskMobile(String(row.mobile)), String(row.department_name ?? ''), String(row.designation), roleText(row), String(row.status), row.activated_at ? new Date(String(row.activated_at)).toISOString().slice(0, 10) : ''])]);
    });
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader('Content-Disposition', 'attachment; filename="staff-list.csv"');
    response.setHeader('Cache-Control', 'no-store');
    response.send(`﻿${csv}`);
  }));

  router.get('/center/staff/members/:id', ...OWNER_GUARDS, requireCenterOwnerOnly, route(async (request, response) => {
    if (!uuid.safeParse(request.params.id).success) { response.status(404).json({ error: 'Staff member not found.' }); return; }
    const org = orgOf(request);
    const { rows } = await pool.query(STAFF_OWNER_SQL.member, [request.params.id, org]);
    if (!rows[0]) { response.status(404).json({ error: 'Staff member not found.' }); return; }
    const [invitations, activity] = await Promise.all([pool.query(STAFF_OWNER_SQL.memberInvitations, [request.params.id, org]), pool.query(STAFF_OWNER_SQL.activity, [org, [...MANAGEMENT_ACTIONS], request.params.id, 50, 0])]);
    json(response, { status: 200, body: { member: presentMember(rows[0], true), invitations: invitations.rows, activity: activity.rows } });
  }));

  const editSchema = z.object({ email: staffEmailSchema, mobile: staffMobileSchema, departmentId: uuid.nullable(), designation: z.string().trim().max(80), expectedVersion: z.number().int().min(1) }).strict();
  router.patch('/center/staff/members/:id', ...OWNER_GUARDS, requireCenterOwnerOnly, route(async (request, response) => {
    if (!uuid.safeParse(request.params.id).success) { response.status(404).json({ error: 'Staff member not found.' }); return; }
    const parsed = editSchema.safeParse(request.body);
    if (!parsed.success) { sendValidation(response, parsed.error); return; }
    const d = parsed.data;
    const org = orgOf(request);
    json(response, await withTransaction(async (client): Promise<Outcome> => {
      const { rows: current } = await client.query(STAFF_OWNER_SQL.member, [request.params.id, org]);
      if (!current[0]) return { status: 404, body: { error: 'Staff member not found.' } };
      if (d.departmentId && d.departmentId !== current[0].department_id && !(await client.query(STAFF_OWNER_SQL.activeDepartment, [d.departmentId, org])).rows[0]) return { status: 404, body: { error: 'That department is not active in your organization.' } };
      const { rows } = await client.query(STAFF_OWNER_SQL.editMember, [request.params.id, org, d.expectedVersion, d.email, d.mobile, d.departmentId, d.designation]);
      if (!rows[0]) return { status: 409, body: { error: 'This staff member changed or was removed. Reload and try again.', code: 'MEMBER_CHANGED' } };
      const changed = (['email', 'mobile', 'department_id', 'designation'] as const).filter((key) => String(current[0][key] ?? '') !== String({ email: d.email, mobile: d.mobile, department_id: d.departmentId ?? '', designation: d.designation }[key] ?? ''));
      await audit(client, org, 'member.edited', request.params.id, { fields: changed, ...(changed.includes('department_id') ? { departmentFrom: current[0].department_id, departmentTo: d.departmentId } : {}) });
      return { status: 200, body: { member: { id: rows[0].id, version: rows[0].version } } };
    }));
  }));

  const statusSchema = z.object({ action: z.enum(['suspend', 'reactivate', 'remove']), reason: z.string().trim().max(300).default(''), expectedVersion: z.number().int().min(1) }).strict();
  router.post('/center/staff/members/:id/status', ...OWNER_GUARDS, requireCenterOwnerOnly, route(async (request, response) => {
    if (!uuid.safeParse(request.params.id).success) { response.status(404).json({ error: 'Staff member not found.' }); return; }
    const parsed = statusSchema.safeParse(request.body);
    if (!parsed.success) { sendValidation(response, parsed.error); return; }
    const d = parsed.data;
    if (d.action !== 'reactivate' && d.reason.length < 5) { response.status(400).json({ error: 'Give a reason of at least 5 characters.', code: 'REASON_REQUIRED' }); return; }
    const org = orgOf(request);
    json(response, await withTransaction(async (client): Promise<Outcome> => {
      const { rows: current } = await client.query(STAFF_OWNER_SQL.lockMember, [request.params.id, org]);
      if (!current[0]) return { status: 404, body: { error: 'Staff member not found.' } };
      const sql = d.action === 'suspend' ? STAFF_OWNER_SQL.suspend : d.action === 'reactivate' ? STAFF_OWNER_SQL.reactivate : STAFF_OWNER_SQL.remove;
      const { rows } = await client.query(sql, d.action === 'reactivate' ? [request.params.id, org, d.expectedVersion] : [request.params.id, org, d.expectedVersion, d.reason]);
      if (!rows[0]) {
        const why = Number(current[0].version) !== d.expectedVersion ? 'This staff member changed. Reload and try again.'
          : d.action === 'suspend' ? 'Only an active staff member can be suspended.' : d.action === 'reactivate' ? 'Only a suspended staff member who was activated before can be reactivated.' : 'This staff member is already removed.';
        return { status: 409, body: { error: why, code: 'STATUS_CONFLICT' } };
      }
      // Suspension and removal end every staff session at once; removal also closes an open invitation.
      if (d.action !== 'reactivate') await client.query(STAFF_OWNER_SQL.endSessions, [request.params.id, org]);
      if (d.action === 'remove') {
        await client.query(STAFF_OWNER_SQL.revokeOpen, [request.params.id, org]);
        await client.query(STAFF_OWNER_SQL.clearDepartmentHead, [request.params.id, org]);
      }
      await audit(client, org, d.action === 'suspend' ? 'member.suspended' : d.action === 'reactivate' ? 'member.reactivated' : 'member.removed', request.params.id, { from: current[0].status, reason: d.reason || undefined });
      return { status: 200, body: { member: { id: rows[0].id, version: rows[0].version, status: d.action === 'suspend' ? 'suspended' : d.action === 'reactivate' ? 'active' : 'removed' } } };
    }));
  }));

  router.get('/center/staff/invitations', ...OWNER_GUARDS, requireCenterOwnerOnly, route(async (request, response) => {
    const parsed = z.object({ status: z.enum(['all', 'pending', 'expired', 'accepted', 'revoked']).default('all'), page: z.coerce.number().int().min(1).max(10_000).default(1) }).strict().safeParse(request.query);
    if (!parsed.success) { sendValidation(response, parsed.error); return; }
    const org = orgOf(request);
    const [rows, total] = await Promise.all([pool.query(STAFF_OWNER_SQL.invitations, [org, parsed.data.status, 10, (parsed.data.page - 1) * 10]), pool.query(STAFF_OWNER_SQL.invitationsTotal, [org, parsed.data.status])]);
    json(response, { status: 200, body: { invitations: rows.rows, total: total.rows[0]?.total ?? 0, page: parsed.data.page, pageSize: 10 } });
  }));

  // Resend: the open invitation (if any) is revoked and a new single-use code replaces it, shown once.
  router.post('/center/staff/members/:id/invitation/:action', ...OWNER_GUARDS, requireCenterOwnerOnly, route(async (request, response) => {
    const action = z.enum(['resend', 'revoke']).safeParse(request.params.action);
    if (!uuid.safeParse(request.params.id).success || !action.success) { response.status(404).json({ error: 'Not found.' }); return; }
    if (Object.keys(request.body ?? {}).length) { response.status(400).json({ error: 'This action takes no fields.' }); return; }
    const org = orgOf(request);
    json(response, await withTransaction(async (client): Promise<Outcome> => {
      const { rows: current } = await client.query(STAFF_OWNER_SQL.lockMember, [request.params.id, org]);
      if (!current[0]) return { status: 404, body: { error: 'Staff member not found.' } };
      if (current[0].status !== 'invited' || current[0].accepted) return { status: 409, body: { error: 'This member has already accepted, or is no longer invited; there is no invitation to change.', code: 'NOT_AWAITING_ACCEPTANCE' } };
      const revoked = await client.query(STAFF_OWNER_SQL.revokeOpen, [request.params.id, org]);
      if (action.data === 'revoke') {
        if (revoked.rows.length === 0) return { status: 409, body: { error: 'There is no open invitation to revoke.', code: 'NO_OPEN_INVITATION' } };
        await audit(client, org, 'invitation.revoked', request.params.id);
        return { status: 200, body: { revoked: true } };
      }
      const code = randomBytes(32).toString('base64url');
      const { rows } = await client.query(STAFF_OWNER_SQL.insertInvitation, [randomUUID(), request.params.id, org, hashInvitationCode(code), new Date(Date.now() + ORG_STAFF_INVITATION_TTL_MS)]);
      await audit(client, org, 'invitation.resent', request.params.id, { replaced: revoked.rows.length, expiresAt: new Date(String(rows[0].expires_at)).toISOString(), delivery: 'manual' });
      return { status: 201, body: { invitationCode: code, staffId: current[0].staff_id, expiresAt: rows[0].expires_at, delivery: { sent: false, method: 'manual', reason: 'No email or SMS service is approved for staff invitations. Give this code to the staff member yourself.' } } };
    }));
  }));

  router.get('/center/staff/roles', ...OWNER_GUARDS, requireCenterOwnerOnly, route(async (request, response) => {
    if (Object.keys(request.query ?? {}).length) { response.status(400).json({ error: 'This list takes no filters.' }); return; }
    const org = orgOf(request);
    const [templates, custom] = await Promise.all([pool.query(STAFF_OWNER_SQL.templateCounts, [org]), pool.query(STAFF_OWNER_SQL.customRoles, [org])]);
    const counts = new Map(templates.rows.map((row) => [String(row.role_code), Number(row.members)]));
    json(response, { status: 200, body: {
      templates: ORG_STAFF_ROLE_CODES.map((code) => ({ code, permissions: TEMPLATE_PERMISSIONS[code], members: counts.get(code) ?? 0 })),
      customRoles: custom.rows,
      catalogueSize: PERMISSION_CODES.length,
    } });
  }));

  const roleBodySchema = z.object({ name: z.string().trim().min(3).max(60), description: z.string().trim().max(300).default(''), permissions: z.array(z.string().max(40)).max(40) }).strict();
  router.post('/center/staff/roles', ...OWNER_GUARDS, requireCenterOwnerOnly, route(async (request, response) => {
    const parsed = roleBodySchema.safeParse(request.body);
    if (!parsed.success) { sendValidation(response, parsed.error); return; }
    const problem = customRolePermissionIssues(parsed.data.permissions);
    if (problem) { response.status(400).json({ error: problem, code: 'PERMISSION_NOT_ALLOWED' }); return; }
    if ((ORG_STAFF_ROLE_CODES as readonly string[]).some((code) => code.replace(/_/g, ' ') === parsed.data.name.toLowerCase())) { response.status(409).json({ error: 'That name belongs to a built-in role.', code: 'DUPLICATE' }); return; }
    const org = orgOf(request);
    json(response, await withTransaction(async (client): Promise<Outcome> => {
      const { rows } = await client.query(STAFF_OWNER_SQL.insertRole, [randomUUID(), org, parsed.data.name, parsed.data.description, parsed.data.permissions]);
      await audit(client, org, 'custom_role.created', null, { roleId: rows[0].id, permissions: parsed.data.permissions });
      return { status: 201, body: { role: rows[0] } };
    }));
  }));

  router.patch('/center/staff/roles/:id', ...OWNER_GUARDS, requireCenterOwnerOnly, route(async (request, response) => {
    if (!uuid.safeParse(request.params.id).success) { response.status(404).json({ error: 'Role not found.' }); return; }
    const parsed = roleBodySchema.extend({ expectedVersion: z.number().int().min(1) }).strict().safeParse(request.body);
    if (!parsed.success) { sendValidation(response, parsed.error); return; }
    const problem = customRolePermissionIssues(parsed.data.permissions);
    if (problem) { response.status(400).json({ error: problem, code: 'PERMISSION_NOT_ALLOWED' }); return; }
    if ((ORG_STAFF_ROLE_CODES as readonly string[]).some((code) => code.replace(/_/g, ' ') === parsed.data.name.toLowerCase())) { response.status(409).json({ error: 'That name belongs to a built-in role.', code: 'DUPLICATE' }); return; }
    const org = orgOf(request);
    json(response, await withTransaction(async (client): Promise<Outcome> => {
      const { rows: current } = await client.query(STAFF_OWNER_SQL.lockRole, [request.params.id, org]);
      if (!current[0]) return { status: 404, body: { error: 'Role not found.' } };
      const { rows } = await client.query(STAFF_OWNER_SQL.editRole, [request.params.id, org, parsed.data.expectedVersion, parsed.data.name, parsed.data.description, parsed.data.permissions]);
      if (!rows[0]) return { status: 409, body: { error: 'This role changed or is archived. Reload and try again.', code: 'ROLE_CHANGED' } };
      const before = new Set(current[0].permissions as string[]);
      const after = new Set(parsed.data.permissions);
      await audit(client, org, 'custom_role.edited', null, { roleId: request.params.id, added: [...after].filter((code) => !before.has(code)), removed: [...before].filter((code) => !after.has(code)) });
      return { status: 200, body: { role: rows[0] } };
    }));
  }));

  router.post('/center/staff/roles/:id/status', ...OWNER_GUARDS, requireCenterOwnerOnly, route(async (request, response) => {
    if (!uuid.safeParse(request.params.id).success) { response.status(404).json({ error: 'Role not found.' }); return; }
    const parsed = z.object({ status: z.enum(['active', 'archived']), expectedVersion: z.number().int().min(1) }).strict().safeParse(request.body);
    if (!parsed.success) { sendValidation(response, parsed.error); return; }
    const org = orgOf(request);
    json(response, await withTransaction(async (client): Promise<Outcome> => {
      const { rows: current } = await client.query(STAFF_OWNER_SQL.lockRole, [request.params.id, org]);
      if (!current[0]) return { status: 404, body: { error: 'Role not found.' } };
      if (parsed.data.status === 'archived') {
        const { rows: assigned } = await client.query(STAFF_OWNER_SQL.roleAssignments, [request.params.id, org]);
        if (Number(assigned[0].n) > 0) return { status: 409, body: { error: `${assigned[0].n} staff member${Number(assigned[0].n) === 1 ? ' holds' : 's hold'} this role. Change their roles first.`, code: 'ROLE_IN_USE', members: Number(assigned[0].n) } };
      }
      const { rows } = await client.query(STAFF_OWNER_SQL.roleStatus, [request.params.id, org, parsed.data.expectedVersion, parsed.data.status]);
      if (!rows[0]) return { status: 409, body: { error: 'This role changed. Reload and try again.', code: 'ROLE_CHANGED' } };
      await audit(client, org, 'custom_role.status_changed', null, { roleId: request.params.id, status: parsed.data.status });
      return { status: 200, body: { role: rows[0] } };
    }));
  }));

  router.get('/center/staff/departments', ...OWNER_GUARDS, requireCenterOwnerOnly, route(async (request, response) => {
    const parsed = z.object({ search: z.string().trim().max(80).default(''), status: z.enum(['all', 'active', 'inactive']).default('all') }).strict().safeParse(request.query);
    if (!parsed.success) { sendValidation(response, parsed.error); return; }
    const { rows } = await pool.query(STAFF_OWNER_SQL.departments, [orgOf(request), parsed.data.search ? likePattern(parsed.data.search) : null, parsed.data.status]);
    json(response, { status: 200, body: { departments: rows } });
  }));

  const departmentSchema = z.object({ name: z.string().trim().min(2).max(80), description: z.string().trim().max(300).default(''), headMemberId: uuid.nullable().default(null) }).strict();
  router.post('/center/staff/departments', ...OWNER_GUARDS, requireCenterOwnerOnly, route(async (request, response) => {
    const parsed = departmentSchema.safeParse(request.body);
    if (!parsed.success) { sendValidation(response, parsed.error); return; }
    const org = orgOf(request);
    json(response, await withTransaction(async (client): Promise<Outcome> => {
      if (parsed.data.headMemberId && !(await client.query(STAFF_OWNER_SQL.headCandidate, [parsed.data.headMemberId, org])).rows[0]) return { status: 404, body: { error: 'The department head must be one of your current staff.' } };
      const { rows } = await client.query(STAFF_OWNER_SQL.insertDepartment, [randomUUID(), org, parsed.data.name, parsed.data.description, parsed.data.headMemberId]);
      await audit(client, org, 'department.created', parsed.data.headMemberId, { departmentId: rows[0].id });
      return { status: 201, body: { department: rows[0] } };
    }));
  }));

  router.patch('/center/staff/departments/:id', ...OWNER_GUARDS, requireCenterOwnerOnly, route(async (request, response) => {
    if (!uuid.safeParse(request.params.id).success) { response.status(404).json({ error: 'Department not found.' }); return; }
    const parsed = departmentSchema.extend({ expectedVersion: z.number().int().min(1) }).strict().safeParse(request.body);
    if (!parsed.success) { sendValidation(response, parsed.error); return; }
    const org = orgOf(request);
    json(response, await withTransaction(async (client): Promise<Outcome> => {
      if (parsed.data.headMemberId && !(await client.query(STAFF_OWNER_SQL.headCandidate, [parsed.data.headMemberId, org])).rows[0]) return { status: 404, body: { error: 'The department head must be one of your current staff.' } };
      const { rows } = await client.query(STAFF_OWNER_SQL.editDepartment, [request.params.id, org, parsed.data.expectedVersion, parsed.data.name, parsed.data.description, parsed.data.headMemberId]);
      if (!rows[0]) return { status: 409, body: { error: 'This department changed or is not yours. Reload and try again.', code: 'DEPARTMENT_CHANGED' } };
      await audit(client, org, 'department.edited', parsed.data.headMemberId, { departmentId: request.params.id });
      return { status: 200, body: { department: rows[0] } };
    }));
  }));

  // Deactivating a department that still has staff needs a reassignment target (another active department, or
  // none); nothing is deleted.
  router.post('/center/staff/departments/:id/status', ...OWNER_GUARDS, requireCenterOwnerOnly, route(async (request, response) => {
    if (!uuid.safeParse(request.params.id).success) { response.status(404).json({ error: 'Department not found.' }); return; }
    const parsed = z.object({ status: z.enum(['active', 'inactive']), expectedVersion: z.number().int().min(1), reassignTo: uuid.nullable().optional() }).strict().safeParse(request.body);
    if (!parsed.success) { sendValidation(response, parsed.error); return; }
    const d = parsed.data;
    const org = orgOf(request);
    json(response, await withTransaction(async (client): Promise<Outcome> => {
      const { rows: current } = await client.query(STAFF_OWNER_SQL.lockDepartment, [request.params.id, org]);
      if (!current[0]) return { status: 404, body: { error: 'Department not found.' } };
      if (Number(current[0].version) !== d.expectedVersion || current[0].status === d.status) return { status: 409, body: { error: 'This department changed. Reload and try again.', code: 'DEPARTMENT_CHANGED' } };
      let moved = 0;
      if (d.status === 'inactive') {
        const { rows: members } = await client.query(STAFF_OWNER_SQL.departmentMembers, [request.params.id, org]);
        const count = Number(members[0].n);
        if (count > 0 && d.reassignTo === undefined) return { status: 409, body: { error: `${count} staff member${count === 1 ? ' is' : 's are'} in this department. Choose where to move them first.`, code: 'DEPARTMENT_IN_USE', members: count } };
        if (count > 0) {
          if (d.reassignTo === request.params.id) return { status: 400, body: { error: 'Choose a different department.' } };
          if (d.reassignTo && !(await client.query(STAFF_OWNER_SQL.activeDepartment, [d.reassignTo, org])).rows[0]) return { status: 404, body: { error: 'The department to move staff to is not active in your organization.' } };
          moved = (await client.query(STAFF_OWNER_SQL.moveDepartment, [request.params.id, org, d.reassignTo ?? null])).rows.length;
        }
      }
      const { rows } = await client.query(STAFF_OWNER_SQL.departmentStatus, [request.params.id, org, d.expectedVersion, d.status]);
      if (!rows[0]) return { status: 409, body: { error: 'This department changed. Reload and try again.', code: 'DEPARTMENT_CHANGED' } };
      await audit(client, org, 'department.status_changed', null, { departmentId: request.params.id, status: d.status, moved, movedTo: moved ? d.reassignTo ?? null : undefined });
      return { status: 200, body: { department: rows[0], moved } };
    }));
  }));

  router.get('/center/staff/activity', ...OWNER_GUARDS, requireCenterOwnerOnly, route(async (request, response) => {
    const parsed = z.object({ memberId: uuid.optional(), page: z.coerce.number().int().min(1).max(10_000).default(1) }).strict().safeParse(request.query);
    if (!parsed.success) { sendValidation(response, parsed.error); return; }
    const org = orgOf(request);
    const values = [org, [...MANAGEMENT_ACTIONS], parsed.data.memberId ?? null];
    const [rows, total] = await Promise.all([pool.query(STAFF_OWNER_SQL.activity, [...values, 20, (parsed.data.page - 1) * 20]), pool.query(STAFF_OWNER_SQL.activityTotal, values)]);
    json(response, { status: 200, body: { events: rows.rows, total: total.rows[0]?.total ?? 0, page: parsed.data.page, pageSize: 20 } });
  }));

  return router;
}
