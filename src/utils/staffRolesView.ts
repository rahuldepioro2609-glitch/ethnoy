// Staff & Roles screens: pure helpers (no React). Rules live in server/organizationStaff*.ts and
// src/utils/staffPermissions.ts.
import { PERMISSION_LABEL, TEMPLATE_ROLE_LABEL, type TemplateRole } from './staffPermissions';

export type StaffStatus = 'invited' | 'active' | 'suspended' | 'removed';
export const STAFF_STATUS_LABEL: Readonly<Record<StaffStatus, string>> = Object.freeze({ invited: 'Invited', active: 'Active', suspended: 'Suspended', removed: 'Removed' });
export const STAFF_STATUS_TONE: Readonly<Record<StaffStatus, 'amber' | 'green' | 'red' | 'slate'>> = Object.freeze({ invited: 'amber', active: 'green', suspended: 'red', removed: 'slate' });
export type InvitationState = 'pending' | 'expired' | 'accepted' | 'revoked';
export const INVITATION_LABEL: Readonly<Record<InvitationState, string>> = Object.freeze({ pending: 'Pending', expired: 'Expired', accepted: 'Accepted', revoked: 'Revoked' });
export const INVITATION_TONE: Readonly<Record<InvitationState, 'amber' | 'slate' | 'green' | 'red'>> = Object.freeze({ pending: 'amber', expired: 'slate', accepted: 'green', revoked: 'red' });

/** What stage an invited member is at, in plain words (Q116: accept, verify mobile, Super Admin activates). */
export function onboardingStage(member: { status: string; accepted: boolean; verified: boolean; invitation_state: string | null }): string {
  if (member.status !== 'invited') return '';
  if (!member.accepted) return member.invitation_state === 'pending' ? 'Waiting for the member to accept the invitation' : member.invitation_state === 'expired' ? 'Invitation expired: resend it' : member.invitation_state === 'revoked' ? 'Invitation revoked: resend it or remove the member' : 'No open invitation';
  if (!member.verified) return 'Accepted; mobile verification is not available yet (no SMS provider approved)';
  return 'Verified; waiting for ELTNOY Super Admin activation';
}

export interface StaffEvent { id: string; occurred_at: string; actor_kind: string; action: string; target_member_id: string | null; target_staff_id: string | null; target_name: string | null; details: Record<string, unknown> }
const ACTION_LABEL: Readonly<Record<string, string>> = Object.freeze({
  'member.invited': 'Staff invited', 'member.invitation_accepted': 'Invitation accepted', 'invitation.resent': 'Invitation resent', 'invitation.revoked': 'Invitation revoked',
  'member.activated': 'Account activated by ELTNOY', 'member.activation_refused': 'Activation refused by ELTNOY', 'member.roles_changed': 'Roles changed', 'member.edited': 'Staff details edited',
  'member.suspended': 'Staff suspended', 'member.reactivated': 'Staff reactivated', 'member.removed': 'Staff removed', 'members.exported': 'Staff list downloaded',
  'custom_role.created': 'Custom role created', 'custom_role.edited': 'Role permissions changed', 'custom_role.status_changed': 'Custom role archived or restored',
  'department.created': 'Department added', 'department.edited': 'Department edited', 'department.status_changed': 'Department status changed',
});
export const actionLabel = (action: string) => ACTION_LABEL[action] ?? action;
export const actorLabel = (kind: string) => (kind === 'organization_owner' ? 'Organisation owner' : kind === 'super_admin' ? 'ELTNOY' : kind === 'org_staff' ? 'Staff member' : 'Invitee');
const roleName = (code: string) => TEMPLATE_ROLE_LABEL[code as TemplateRole] ?? code;
const FIELD_LABEL: Readonly<Record<string, string>> = { email: 'email', mobile: 'mobile', department_id: 'department', designation: 'designation' };
/** One line of detail for an event, from the recorded (non-personal) details only. */
export function eventDetail(event: Pick<StaffEvent, 'action' | 'details'>): string {
  const d = event.details ?? {};
  switch (event.action) {
    case 'member.roles_changed': {
      const before = (d.before as string[] | undefined) ?? [];
      const after = (d.after as string[] | undefined) ?? [];
      const added = after.filter((code) => !before.includes(code)).map(roleName);
      const removed = before.filter((code) => !after.includes(code)).map(roleName);
      const custom = JSON.stringify(d.customBefore ?? []) !== JSON.stringify(d.customAfter ?? []) ? 'custom roles changed' : '';
      return [added.length ? `added ${added.join(', ')}` : '', removed.length ? `removed ${removed.join(', ')}` : '', custom].filter(Boolean).join('; ') || 'no change';
    }
    case 'member.edited': return `Changed ${((d.fields as string[] | undefined) ?? []).map((field) => FIELD_LABEL[field] ?? field).join(', ') || 'nothing'}`;
    case 'member.suspended': case 'member.removed': return d.reason ? `Reason: ${String(d.reason)}` : '';
    case 'custom_role.edited': {
      const added = ((d.added as string[] | undefined) ?? []).map((code) => PERMISSION_LABEL[code] ?? code);
      const removed = ((d.removed as string[] | undefined) ?? []).map((code) => PERMISSION_LABEL[code] ?? code);
      return [added.length ? `added: ${added.join('; ')}` : '', removed.length ? `removed: ${removed.join('; ')}` : ''].filter(Boolean).join(' · ');
    }
    case 'custom_role.status_changed': case 'department.status_changed': return `${String(d.status ?? '')}${d.moved ? ` · ${String(d.moved)} staff moved` : ''}`;
    case 'invitation.resent': return 'A new code replaced the old one (72 hours)';
    case 'members.exported': return `${String(d.rowCount ?? 0)} rows`;
    case 'member.invited': return d.delivery === 'manual' ? 'Code handed over by the owner (no email or SMS service)' : '';
    default: return '';
  }
}

export interface DirectoryFilters { search: string; departmentId: string; role: string; status: string; page: number; pageSize: number }
export const DEFAULT_DIRECTORY_FILTERS: DirectoryFilters = Object.freeze({ search: '', departmentId: '', role: '', status: 'current', page: 1, pageSize: 10 });
export function directoryPath(f: DirectoryFilters): string {
  const params = new URLSearchParams();
  if (f.search.trim()) params.set('search', f.search.trim().slice(0, 100));
  if (f.departmentId) params.set('departmentId', f.departmentId);
  if (f.role) params.set('role', f.role);
  if (f.status !== 'current') params.set('status', f.status);
  if (f.page > 1) params.set('page', String(f.page));
  if (f.pageSize !== 10) params.set('pageSize', String(f.pageSize));
  const query = params.toString();
  return `/api/center/staff/directory${query ? `?${query}` : ''}`;
}

export interface InviteForm { displayName: string; email: string; mobile: string; departmentId: string; designation: string; staffId: string; roleCodes: string[]; customRoleIds: string[] }
export const EMPTY_INVITE: InviteForm = Object.freeze({ displayName: '', email: '', mobile: '', departmentId: '', designation: '', staffId: '', roleCodes: [], customRoleIds: [] }) as InviteForm;
export function inviteIssues(f: InviteForm): string[] {
  const issues: string[] = [];
  if (f.displayName.trim().length < 2 || f.displayName.trim().length > 120) issues.push('Full name must be 2 to 120 characters.');
  if (f.email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.trim())) issues.push('Enter a valid email address.');
  const mobile = f.mobile.replace(/[\s-]/g, '').replace(/^(\+91|91|0)(?=\d{10}$)/, '');
  if (!/^[6-9]\d{9}$/.test(mobile)) issues.push('Enter the 10-digit mobile number (needed for verification).');
  if (f.staffId.trim() && !/^[A-Za-z0-9._-]{4,50}$/.test(f.staffId.trim())) issues.push('Staff ID: 4 to 50 letters, digits, dots, underscores or hyphens (or leave it blank).');
  if (f.designation.length > 80) issues.push('Designation can be at most 80 characters.');
  return issues;
}
export const inviteBody = (f: InviteForm) => ({
  displayName: f.displayName.trim(), email: f.email.trim(), mobile: f.mobile.trim(), designation: f.designation.trim(),
  ...(f.staffId.trim() ? { staffId: f.staffId.trim() } : {}), ...(f.departmentId ? { departmentId: f.departmentId } : {}), roleCodes: f.roleCodes, customRoleIds: f.customRoleIds,
});
