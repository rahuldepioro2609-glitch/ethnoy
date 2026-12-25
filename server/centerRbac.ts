import type { NextFunction, Request, Response } from 'express';
import { hashSessionToken, type AuthenticatedRequest } from './auth.js';
import { ORG_STAFF_COOKIE, type OrgStaffRoleCode, type OrgStaffSessionView } from './organizationStaff.js';
import { isPlausibleToken, readCookie } from './staffCommon.js';

export type CenterStaffRole = 'director' | 'administrator' | 'teacher' | 'examination_staff';
export type DelegatedOrgStaffRole = OrgStaffRoleCode;
export type AnyCenterRole = CenterStaffRole | DelegatedOrgStaffRole;

export type CenterPermission =
  | 'dashboard:read'
  | 'erp:read'
  | 'erp:write'
  | 'erp:attendance_write'
  | 'lms:read'
  | 'lms:write'
  | 'storage:purchase'
  | 'exams:read'
  | 'exams:write'
  | 'forms:read'
  | 'forms:write'
  | 'questions:read'
  | 'questions:write'
  | 'papers:read'
  | 'papers:write'
  | 'records:read'
  | 'records:write'
  | 'cbt:read'
  | 'cbt:write'
  | 'applications:read'
  | 'applications:write'
  | 'applications:review'
  | 'admit_cards:read'
  | 'admit_cards:write'
  | 'attendance:read'
  | 'attendance:write'
  | 'results:read'
  | 'results:write'
  | 'fees:read'
  | 'fees:write'
  | 'finance:read'
  | 'finance:write'
  | 'subscription:write'
  | 'staff:read'
  | 'staff:write'
  | 'reports:read'
  | 'reports:write'
  | 'website:read'
  | 'website:write'
  | 'profile:read'
  | 'profile:write'
  | 'settings:read'
  | 'settings:write'
  | 'documents:read'
  | 'documents:write'
  | 'support:read'
  | 'support:write'
  | 'interviews:read'
  | 'interviews:write'
  | 'training:read'
  | 'training:write'
  | 'csr:read'
  | 'csr:write'
  | 'launch_portal:read'
  | 'launch_portal:write'
  | 'doc_utility:use';

const ALL_CENTER_PERMISSIONS: readonly CenterPermission[] = [
  'dashboard:read',
  'erp:read',
  'erp:write',
  'erp:attendance_write',
  'lms:read',
  'lms:write',
  'storage:purchase',
  'exams:read',
  'exams:write',
  'forms:read',
  'forms:write',
  'questions:read',
  'questions:write',
  'papers:read',
  'papers:write',
  'records:read',
  'records:write',
  'cbt:read',
  'cbt:write',
  'applications:read',
  'applications:write',
  'applications:review',
  'admit_cards:read',
  'admit_cards:write',
  'attendance:read',
  'attendance:write',
  'results:read',
  'results:write',
  'fees:read',
  'fees:write',
  'finance:read',
  'finance:write',
  'subscription:write',
  'staff:read',
  'staff:write',
  'reports:read',
  'reports:write',
  'website:read',
  'website:write',
  'profile:read',
  'profile:write',
  'settings:read',
  'settings:write',
  'documents:read',
  'documents:write',
  'support:read',
  'support:write',
  'interviews:read',
  'interviews:write',
  'training:read',
  'training:write',
  'csr:read',
  'csr:write',
  'launch_portal:read',
  'launch_portal:write',
  'doc_utility:use',
] as const;

/**
 * Authoritative server-side Role-Permission Matrix for /api/center/* routes.
 * Hidden sidebar items are never a substitute for backend authorization.
 */
export const CENTER_ROLE_PERMISSIONS: Record<CenterStaffRole, ReadonlySet<CenterPermission>> = {
  director: new Set<CenterPermission>(ALL_CENTER_PERMISSIONS),
  administrator: new Set<CenterPermission>([
    'dashboard:read',
    'erp:read',
    'erp:write',
    'erp:attendance_write',
    'lms:read',
    'lms:write',
    'exams:read',
    'exams:write',
    'forms:read',
    'forms:write',
    'questions:read',
    'questions:write',
    'papers:read',
    'papers:write',
    'records:read',
    'records:write',
    'cbt:read',
    'cbt:write',
    'applications:read',
    'applications:write',
    'applications:review',
    'admit_cards:read',
    'admit_cards:write',
    'attendance:read',
    'attendance:write',
    'results:read',
    'fees:read',
    'fees:write',
    'finance:read',
    'finance:write',
    'staff:read',
    'staff:write',
    'reports:read',
    'reports:write',
    'website:read',
    'website:write',
    'profile:read',
    'profile:write',
    'settings:read',
    'settings:write',
    'documents:read',
    'documents:write',
    'support:read',
    'support:write',
    'interviews:read',
    'interviews:write',
    'training:read',
    'training:write',
    'csr:read',
    'csr:write',
    'launch_portal:read',
    'launch_portal:write',
    'doc_utility:use',
  ]),
  teacher: new Set<CenterPermission>([
    'dashboard:read',
    'erp:read',
    'erp:attendance_write',
    'lms:read',
    'lms:write',
    'exams:read',
    'questions:read',
    'questions:write',
    'papers:read',
    'attendance:read',
    'reports:read',
    'training:read',
    'doc_utility:use',
  ]),
  examination_staff: new Set<CenterPermission>([
    'dashboard:read',
    'exams:read',
    'exams:write',
    'forms:read',
    'forms:write',
    'questions:read',
    'questions:write',
    'papers:read',
    'papers:write',
    'records:read',
    'records:write',
    'cbt:read',
    'cbt:write',
    'applications:read',
    'applications:write',
    'applications:review',
    'admit_cards:read',
    'admit_cards:write',
    'attendance:read',
    'attendance:write',
    'results:read',
    'results:write',
    'reports:read',
    'reports:write',
    'interviews:read',
    'interviews:write',
  ]),
};

/**
 * Narrowly-scoped, deny-by-default permission mapping for delegated Organization Staff
 * authenticated via server-verified `elt_org_staff` sessions (server/organizationStaff.ts).
 * Delegated staff NEVER receive owner-only permissions (storage:purchase, subscription:write,
 * staff:write, fees:write, finance:write, website:write, settings:write, profile:write).
 */
export const DELEGATED_ORG_STAFF_PERMISSIONS: Record<DelegatedOrgStaffRole, ReadonlySet<CenterPermission>> = {
  viewer: new Set<CenterPermission>(['dashboard:read']),
  finance_viewer: new Set<CenterPermission>(['dashboard:read', 'fees:read', 'finance:read', 'reports:read']),
  reviewer: new Set<CenterPermission>(['dashboard:read', 'applications:read', 'applications:review', 'exams:read', 'forms:read', 'reports:read']),
  verifier: new Set<CenterPermission>(['dashboard:read', 'applications:read', 'applications:review', 'exams:read', 'documents:read']),
  application_manager: new Set<CenterPermission>([
    'dashboard:read',
    'applications:read',
    'applications:write',
    'applications:review',
    'admit_cards:read',
    'admit_cards:write',
    'exams:read',
    'forms:read',
    'reports:read',
  ]),
  invigilator: new Set<CenterPermission>(['dashboard:read', 'exams:read', 'attendance:read', 'attendance:write', 'cbt:read']),
};

/**
 * Private symbol ensures client JSON payloads or untrusted middleware cannot spoof a verified
 * delegated staff session onto `req.orgStaff`.
 */
const VERIFIED_ORG_STAFF_SYMBOL = Symbol('eltnoy.verifiedOrgStaff');

export interface VerifiedDelegatedOrgStaff {
  readonly memberId: string;
  readonly organizationId: string;
  readonly organizationName: string;
  readonly staffId: string;
  readonly displayName: string;
  readonly roles: readonly DelegatedOrgStaffRole[];
}

export interface CenterRbacRequest extends AuthenticatedRequest {
  [VERIFIED_ORG_STAFF_SYMBOL]?: VerifiedDelegatedOrgStaff;
  /** @deprecated Untrusted property; never read for authorization. Use getVerifiedOrgStaff(). */
  orgStaff?: {
    staffId?: string;
    organizationId?: string;
    roleKey?: string;
    roles?: readonly string[];
  };
}

export function getVerifiedOrgStaff(request: Request): VerifiedDelegatedOrgStaff | null {
  return (request as CenterRbacRequest)[VERIFIED_ORG_STAFF_SYMBOL] ?? null;
}

/**
 * Internal helper used by the trusted DB session bridge and isolated unit tests to attach
 * a server-verified delegated staff session. Never call with unverified client input.
 */
export function attachVerifiedOrgStaff(request: Request, session: OrgStaffSessionView): void {
  const frozen: VerifiedDelegatedOrgStaff = Object.freeze({
    memberId: String(session.memberId),
    organizationId: String(session.organizationId),
    organizationName: String(session.organizationName),
    staffId: String(session.staffId),
    displayName: String(session.displayName),
    roles: Object.freeze([...session.roles]),
  });
  (request as CenterRbacRequest)[VERIFIED_ORG_STAFF_SYMBOL] = frozen;
}

export type DelegatedOrgStaffSessionLoader = (tokenHash: string, now: Date) => Promise<OrgStaffSessionView | null>;

/**
 * Server-side middleware that bridges HttpOnly `elt_org_staff` sessions onto `/api/center/*`
 * strictly via database-backed token hash verification (expiry, revocation, active member,
 * approved organization). Never trusts client-supplied headers or body fields.
 */
export function createDelegatedOrgStaffBridge(
  loadSession: DelegatedOrgStaffSessionLoader,
  now: () => Date = () => new Date(),
) {
  return async (request: Request, _response: Response, next: NextFunction): Promise<void> => {
    try {
      const token = readCookie(request, ORG_STAFF_COOKIE);
      if (!isPlausibleToken(token)) {
        next();
        return;
      }
      const tokenHash = hashSessionToken(token);
      const session = await loadSession(tokenHash, now());
      if (session) {
        attachVerifiedOrgStaff(request, session);
      }
      next();
    } catch {
      // Fail closed: never attach a staff session on store error.
      next();
    }
  };
}

const ROLE_ALIASES: Record<string, CenterStaffRole> = {
  director: 'director',
  owner: 'director',
  principal: 'director',
  administrator: 'administrator',
  admin: 'administrator',
  school_admin: 'administrator',
  teacher: 'teacher',
  faculty: 'teacher',
  instructor: 'teacher',
  examination_staff: 'examination_staff',
  exam_staff: 'examination_staff',
  exam_controller: 'examination_staff',
};

const DELEGATED_ROLE_SET = new Set<string>(Object.keys(DELEGATED_ORG_STAFF_PERMISSIONS));

export function normalizeCenterRole(raw: unknown): CenterStaffRole | null {
  if (typeof raw !== 'string') return null;
  const key = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return ROLE_ALIASES[key] ?? null;
}

export function normalizeDelegatedOrgStaffRole(raw: unknown): DelegatedOrgStaffRole | null {
  if (typeof raw !== 'string') return null;
  const key = raw.trim().toLowerCase().replace(/[\s-]+/g, '_');
  return DELEGATED_ROLE_SET.has(key) ? (key as DelegatedOrgStaffRole) : null;
}

export function resolveCenterRole(request: Request): CenterStaffRole | null {
  const verifiedStaff = getVerifiedOrgStaff(request);
  if (verifiedStaff) {
    return null;
  }
  const req = request as CenterRbacRequest;
  const user = req.user as (AuthenticatedRequest['user'] & { centerRole?: string; staffRole?: string }) | undefined;
  if (!user || user.role !== 'center') return null;
  if (user.centerRole || user.staffRole) {
    return normalizeCenterRole(user.centerRole ?? user.staffRole);
  }
  return 'director';
}

export function resolveCenterInstituteId(request: Request): string | null {
  const verifiedStaff = getVerifiedOrgStaff(request);
  if (verifiedStaff?.organizationId) return verifiedStaff.organizationId;
  const req = request as CenterRbacRequest;
  if (req.user?.role === 'center' && req.user.id) return String(req.user.id);
  return null;
}

export function hasCenterPermission(role: CenterStaffRole | null, permission: CenterPermission): boolean {
  if (!role) return false;
  return CENTER_ROLE_PERMISSIONS[role]?.has(permission) ?? false;
}

export function hasDelegatedStaffPermission(
  roles: readonly string[] | null | undefined,
  permission: CenterPermission,
): boolean {
  if (!Array.isArray(roles) || roles.length === 0) return false;
  for (const raw of roles) {
    const normalized = normalizeDelegatedOrgStaffRole(raw);
    if (normalized && DELEGATED_ORG_STAFF_PERMISSIONS[normalized]?.has(permission)) {
      return true;
    }
  }
  return false;
}

export function assertInstituteOwnership(
  resourceInstituteId: string | null | undefined,
  actorInstituteId: string | null | undefined,
): boolean {
  if (!resourceInstituteId || !actorInstituteId) return false;
  return String(resourceInstituteId) === String(actorInstituteId);
}

function hasRequestedInstituteOverrideMismatch(request: Request, trustedInstituteId: string): boolean {
  const rawCandidates: unknown[] = [
    request.params?.instituteId,
    request.params?.organizationId,
    request.query?.instituteId,
    request.query?.organizationId,
    (request.body && typeof request.body === 'object' ? (request.body as Record<string, unknown>).instituteId : undefined),
    (request.body && typeof request.body === 'object' ? (request.body as Record<string, unknown>).organizationId : undefined),
  ];
  for (const raw of rawCandidates) {
    if (raw === undefined || raw === null) continue;
    const values = Array.isArray(raw) ? raw : [raw];
    for (const candidate of values) {
      if (candidate === undefined || candidate === null) continue;
      if (typeof candidate !== 'string') return true;
      const trimmed = candidate.trim();
      if (trimmed && trimmed !== trustedInstituteId) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Strictly restricts an endpoint to the primary Organization Owner (`user.role === 'center'`).
 * Delegated staff sessions are always denied with 403 OWNER_ONLY_ACTION.
 */
export function requireCenterOwnerOnly(request: Request, response: Response, next: NextFunction): void {
  const verifiedStaff = getVerifiedOrgStaff(request);
  if (verifiedStaff) {
    response.status(403).json({
      error: 'Only the primary Organization Owner (Director) may perform this action.',
      code: 'OWNER_ONLY_ACTION',
    });
    return;
  }
  const req = request as CenterRbacRequest;
  if (!req.user) {
    response.status(401).json({ error: 'Authentication required.', code: 'UNAUTHENTICATED' });
    return;
  }
  const role = resolveCenterRole(request);
  if (role !== 'director') {
    response.status(403).json({
      error: 'Only the primary Organization Owner (Director) may perform this action.',
      code: 'OWNER_ONLY_ACTION',
      role: role ?? 'unknown',
    });
    return;
  }
  next();
}

export function requireCenterPermission(permission: CenterPermission) {
  return (request: Request, response: Response, next: NextFunction): void => {
    const req = request as CenterRbacRequest;
    const verifiedStaff = getVerifiedOrgStaff(request);

    if (!req.user && !verifiedStaff) {
      response.status(401).json({ error: 'Authentication required.', code: 'UNAUTHENTICATED' });
      return;
    }

    if (verifiedStaff && req.user?.role === 'center' && req.user.id && String(req.user.id) !== verifiedStaff.organizationId) {
      response.status(403).json({
        error: 'Cross-institute access is forbidden.',
        code: 'CROSS_INSTITUTE_FORBIDDEN',
      });
      return;
    }

    const instituteId = resolveCenterInstituteId(request);
    if (!instituteId) {
      response.status(403).json({ error: 'You do not have access to this institution workspace.', code: 'FORBIDDEN_INSTITUTE' });
      return;
    }

    if (hasRequestedInstituteOverrideMismatch(request, instituteId)) {
      response.status(403).json({
        error: 'Cross-institute access is forbidden.',
        code: 'CROSS_INSTITUTE_FORBIDDEN',
      });
      return;
    }

    if (verifiedStaff) {
      if (!hasDelegatedStaffPermission(verifiedStaff.roles, permission)) {
        response.status(403).json({
          error: 'Your assigned staff role does not have permission to perform this action.',
          code: 'FORBIDDEN_ROLE_PERMISSION',
          requiredPermission: permission,
          roles: verifiedStaff.roles,
        });
        return;
      }
      next();
      return;
    }

    const role = resolveCenterRole(request);
    if (!hasCenterPermission(role, permission)) {
      response.status(403).json({
        error: 'Your assigned role does not have permission to perform this action.',
        code: 'FORBIDDEN_ROLE_PERMISSION',
        requiredPermission: permission,
        role: role ?? 'unknown',
      });
      return;
    }
    next();
  };
}
