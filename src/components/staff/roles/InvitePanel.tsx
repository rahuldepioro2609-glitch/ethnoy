// Invite New Staff (POST /api/center/staff/invitations). Creating an invitation never activates anyone: the member
// accepts with the code, verifies their mobile (not available until an SMS provider is approved) and an ELTNOY Super
// Admin activates the account (Q115, Q116). No email or SMS service is approved for invitations, so the code is shown
// once here for the owner to hand over; nothing claims it was sent.
import React, { useState } from 'react';
import { Copy } from 'lucide-react';
import { ApiError } from '../../../api';
import { indianDateTime } from '../../../utils/applicantsView';
import { TEMPLATE_PERMISSIONS, TEMPLATE_ROLES, TEMPLATE_ROLE_LABEL } from '../../../utils/staffPermissions';
import { EMPTY_INVITE, inviteBody, inviteIssues, type InviteForm } from '../../../utils/staffRolesView';
import { selectClass } from '../../workspace/finance/parts';
import { sendWorkspaceWrite } from '../../workspace/useWorkspaceResource';
import type { Lookup } from './StaffDirectory';

export const InvitationCode: React.FC<{ code: string; staffId: string; expiresAt: string; onDone: () => void }> = ({ code, staffId, expiresAt, onDone }) => {
  const [copied, setCopied] = useState(false);
  return (
    <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950" role="status">
      <p className="font-bold">Invitation code for {staffId}, shown only once</p>
      <p className="text-xs">Not sent: no email or SMS service is approved for staff invitations. Give this code to the staff member yourself, with your organisation login ID and their Staff ID. It works once and expires {indianDateTime(expiresAt)}.</p>
      <div className="flex flex-wrap items-center gap-2"><code className="break-all rounded bg-white px-2 py-1 font-mono text-xs">{code}</code>
        <button type="button" onClick={() => { void navigator.clipboard?.writeText(code).then(() => setCopied(true)).catch(() => setCopied(false)); }} className="inline-flex items-center gap-1 rounded-lg border border-amber-400 bg-white px-2 py-1 text-xs font-bold"><Copy className="h-3.5 w-3.5" aria-hidden="true" />{copied ? 'Copied' : 'Copy'}</button>
        <button type="button" onClick={onDone} className="rounded-lg border border-amber-400 bg-white px-2 py-1 text-xs font-bold">I have saved it</button></div>
    </div>
  );
};

export const InvitePanel: React.FC<{ lookup: Lookup; onDone: (message: string) => void; onCancel: () => void }> = ({ lookup, onDone, onCancel }) => {
  const [form, setForm] = useState<InviteForm>({ ...EMPTY_INVITE, roleCodes: [], customRoleIds: [] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [issued, setIssued] = useState<{ code: string; staffId: string; expiresAt: string } | null>(null);
  const issues = inviteIssues(form);
  const label = 'text-xs font-bold text-slate-700';
  const send = async () => {
    setBusy(true); setError(null);
    try {
      const result = await sendWorkspaceWrite<{ member: { staffId: string; invitation: { expiresAt: string } }; invitationCode: string }>('/api/center/staff/invitations', 'POST', inviteBody(form));
      setIssued({ code: result.invitationCode, staffId: result.member.staffId, expiresAt: result.member.invitation.expiresAt });
    } catch (caught) { setError(caught instanceof ApiError || caught instanceof Error ? caught.message : 'The invitation could not be created.'); } finally { setBusy(false); }
  };
  if (issued) return <section className="space-y-3 rounded-2xl border border-brand-200 bg-white p-4 shadow-sm" aria-label="Invitation created"><h3 className="text-base font-extrabold text-eltnoy-navy-800">Invitation created for {form.displayName.trim()}</h3><InvitationCode {...issued} onDone={() => onDone(`Invitation created for ${form.displayName.trim()} (${issued.staffId}).`)} /></section>;
  return (
    <section className="space-y-3 rounded-2xl border border-brand-200 bg-white p-4 shadow-sm" aria-label="Invite new staff">
      <div><h3 className="text-base font-extrabold text-eltnoy-navy-800">Invite new staff</h3><p className="text-xs text-slate-500">The member accepts with a one-time code, then verifies their mobile, and ELTNOY activates the account. An invitation never gives access by itself.</p></div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className={label}>Full name<span className="text-rose-600">*</span><input className={`${selectClass} mt-1`} maxLength={120} value={form.displayName} onChange={(event) => setForm({ ...form, displayName: event.target.value })} /></label>
        <label className={label}>Mobile number<span className="text-rose-600">*</span><input className={`${selectClass} mt-1`} inputMode="tel" maxLength={20} value={form.mobile} onChange={(event) => setForm({ ...form, mobile: event.target.value })} placeholder="10 digits" /></label>
        <label className={label}>Email<input type="email" className={`${selectClass} mt-1`} maxLength={254} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} /></label>
        <label className={label}>Department<select className={`${selectClass} mt-1`} value={form.departmentId} onChange={(event) => setForm({ ...form, departmentId: event.target.value })}><option value="">No department</option>{lookup.departments.filter((dept) => dept.status === 'active').map((dept) => <option key={dept.id} value={dept.id}>{dept.name}</option>)}</select></label>
        <label className={label}>Designation<input className={`${selectClass} mt-1`} maxLength={80} value={form.designation} onChange={(event) => setForm({ ...form, designation: event.target.value })} placeholder="e.g. Verification Officer" /></label>
        <label className={label}>Staff ID (optional)<input className={`${selectClass} mt-1`} maxLength={50} value={form.staffId} onChange={(event) => setForm({ ...form, staffId: event.target.value })} placeholder="Generated if blank" /></label>
      </div>
      <fieldset className="rounded-xl bg-slate-50 p-3"><legend className="px-1 text-xs font-bold text-slate-700">Roles</legend>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {TEMPLATE_ROLES.map((code) => <label key={code} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-700" checked={form.roleCodes.includes(code)} onChange={(event) => setForm({ ...form, roleCodes: event.target.checked ? [...form.roleCodes, code] : form.roleCodes.filter((item) => item !== code) })} /><span>{TEMPLATE_ROLE_LABEL[code]} <span className="block text-[11px] text-slate-500">{TEMPLATE_PERMISSIONS[code].length} permissions</span></span></label>)}
          {lookup.customRoles.filter((role) => role.status === 'active').map((role) => <label key={role.id} className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-700" checked={form.customRoleIds.includes(role.id)} onChange={(event) => setForm({ ...form, customRoleIds: event.target.checked ? [...form.customRoleIds, role.id] : form.customRoleIds.filter((item) => item !== role.id) })} /><span>{role.name} <span className="text-[11px] text-slate-500">(custom)</span></span></label>)}
        </div>
      </fieldset>
      {issues.length > 0 && <ul className="list-disc space-y-0.5 rounded-lg bg-slate-50 p-3 pl-7 text-xs text-slate-700">{issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>}
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{error}</p>}
      <div className="flex justify-end gap-2"><button type="button" onClick={onCancel} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold text-slate-700">Cancel</button><button type="button" disabled={busy || issues.length > 0} onClick={() => void send()} className="rounded-lg bg-brand-700 px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Creating…' : 'Create invitation'}</button></div>
    </section>
  );
};
