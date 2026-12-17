// Organization Staff permission catalogue (Product Owner decision 2026-11-29: approves this fixed catalogue for
// custom roles, settling the catalogue part of D-08). Shared by the server and the screens.
//
// Boundaries (Q117, A-02, A-03, D-02): nothing here grants ELTNOY Super Admin powers (approval, publication,
// activation), money movement (credits, withdrawals, payments) or staff management. Staff management and institute
// settings stay with the Institute owner account; a staff member can therefore never grant roles or permissions,
// to anyone or to themselves. Staff cannot use Workspace modules yet (no staff work modules exist, and accounts
// cannot be activated until an SMS provider is approved, C-18), so these permissions are recorded and validated
// now and enforced by the modules when staff access to them is built.

export interface PermissionCategory { key: string; label: string; permissions: ReadonlyArray<{ code: string; label: string }> }
export const PERMISSION_CATEGORIES: readonly PermissionCategory[] = [
  { key: 'institute', label: 'Organisation Administration', permissions: [{ code: 'institute.view', label: 'View organisation profile and branches' }] },
  { key: 'exams', label: 'Examinations', permissions: [{ code: 'exams.view', label: 'View examinations' }, { code: 'exams.manage', label: 'Prepare and edit draft examinations' }] },
  { key: 'applications', label: 'Applications', permissions: [{ code: 'applications.view', label: 'View applications' }, { code: 'applications.manage', label: 'Manage assigned application workflows' }, { code: 'applications.decide', label: 'Approve or reject applications (Q118; never given by default)' }] },
  { key: 'verification', label: 'Verification', permissions: [{ code: 'verification.view', label: 'View verification status' }, { code: 'verification.manage', label: 'Verify application details and documents' }] },
  { key: 'questions', label: 'Question Bank', permissions: [{ code: 'questions.view', label: 'View questions (with answers)' }, { code: 'questions.manage', label: 'Write, import and submit questions' }] },
  { key: 'papers', label: 'Question Papers', permissions: [{ code: 'papers.view', label: 'View paper plans and versions (no answer keys)' }, { code: 'papers.manage', label: 'Plan papers and generate versions' }, { code: 'papers.answer_key', label: 'Read answer keys (each reading recorded)' }] },
  { key: 'admit_cards', label: 'Admit Cards', permissions: [{ code: 'admit_cards.view', label: 'View admit cards' }, { code: 'admit_cards.manage', label: 'Prepare admit-card drafts' }] },
  { key: 'results', label: 'Results', permissions: [{ code: 'results.view', label: 'View results and records' }, { code: 'results.manage', label: 'Prepare and submit result lists' }] },
  { key: 'attendance', label: 'Attendance', permissions: [{ code: 'attendance.view', label: 'View attendance' }, { code: 'attendance.manage', label: 'Mark attendance (assigned sessions)' }] },
  { key: 'cbt', label: 'CBT', permissions: [{ code: 'cbt.view', label: 'View CBT sessions and incidents' }, { code: 'cbt.manage', label: 'Review CBT incidents' }] },
  { key: 'reports', label: 'Reports', permissions: [{ code: 'reports.view', label: 'View reports' }, { code: 'reports.export', label: 'Export reports' }] },
  { key: 'payments', label: 'Payments', permissions: [{ code: 'payments.view', label: 'View fees and payments (read-only; no credits, withdrawals or payments)' }] },
  { key: 'staff', label: 'Staff Management', permissions: [{ code: 'staff.view', label: 'View the staff directory (managing staff stays with the owner)' }] },
  { key: 'settings', label: 'Organisation Settings', permissions: [{ code: 'settings.view', label: 'View organisation settings (changing them stays with the owner)' }] },
];
export const PERMISSION_CODES: readonly string[] = PERMISSION_CATEGORIES.flatMap((category) => category.permissions.map((permission) => permission.code));
export const PERMISSION_LABEL: Readonly<Record<string, string>> = Object.fromEntries(PERMISSION_CATEGORIES.flatMap((category) => category.permissions.map((permission) => [permission.code, permission.label])));
export const isCataloguePermission = (code: string): boolean => PERMISSION_CODES.includes(code);

/** Q117 role templates and the catalogue permissions each one carries (engineering mapping of the Q117 wording). */
export const TEMPLATE_ROLES = ['reviewer', 'verifier', 'application_manager', 'finance_viewer', 'invigilator', 'viewer'] as const;
export type TemplateRole = typeof TEMPLATE_ROLES[number];
export const TEMPLATE_ROLE_LABEL: Readonly<Record<TemplateRole, string>> = Object.freeze({
  reviewer: 'Reviewer', verifier: 'Verifier', application_manager: 'Application Manager', finance_viewer: 'Finance Viewer', invigilator: 'Invigilator', viewer: 'Viewer',
});
export const TEMPLATE_PERMISSIONS: Readonly<Record<TemplateRole, readonly string[]>> = Object.freeze({
  reviewer: ['applications.view', 'verification.view'],
  verifier: ['applications.view', 'verification.view', 'verification.manage'],
  application_manager: ['applications.view', 'applications.manage', 'verification.view'],
  finance_viewer: ['payments.view', 'reports.view'],
  invigilator: ['attendance.view', 'attendance.manage', 'cbt.view'],
  viewer: ['institute.view', 'exams.view', 'applications.view', 'admit_cards.view', 'results.view', 'reports.view'],
});

/** Everything a member may do: the union of their templates' and custom roles' permissions, catalogue only. */
export function effectivePermissions(templates: readonly string[], customRolePermissions: ReadonlyArray<readonly string[]>): string[] {
  const all = new Set<string>();
  for (const template of templates) for (const code of TEMPLATE_PERMISSIONS[template as TemplateRole] ?? []) all.add(code);
  for (const permissions of customRolePermissions) for (const code of permissions) if (isCataloguePermission(code)) all.add(code);
  return PERMISSION_CODES.filter((code) => all.has(code));
}

/** A custom role's permission list: catalogue codes only, no duplicates, 1 to 40. */
export function customRolePermissionIssues(permissions: readonly string[]): string | null {
  if (permissions.length === 0) return 'Choose at least one permission.';
  if (permissions.length > 40) return 'A role can have at most 40 permissions.';
  if (new Set(permissions).size !== permissions.length) return 'A permission is listed twice.';
  const unknown = permissions.filter((code) => !isCataloguePermission(code));
  if (unknown.length) return `Not in the permission catalogue: ${unknown.slice(0, 3).join(', ')}.`;
  return null;
}

/** Indian mobile shown as 98260***** in lists. */
export const maskMobile = (mobile: string): string => (/^\d{10}$/.test(mobile) ? `${mobile.slice(0, 5)}*****` : mobile ? '*****' : '');
