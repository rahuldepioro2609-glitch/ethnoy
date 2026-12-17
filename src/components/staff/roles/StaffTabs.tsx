// Staff & Roles tabs: Invitations (history, resend, revoke), Roles & Permissions (the six Q117 roles and custom roles
// from the fixed catalogue), Departments (add, edit, head, deactivate with reassignment) and Activity (this
// organization's staff-management events). Every action is checked and recorded by the server.
import React, { useEffect, useMemo, useState } from 'react';
import { ApiError } from '../../../api';
import { indianDateTime } from '../../../utils/applicantsView';
import { PERMISSION_CATEGORIES, PERMISSION_CODES, PERMISSION_LABEL, TEMPLATE_ROLE_LABEL, customRolePermissionIssues, type TemplateRole } from '../../../utils/staffPermissions';
import { INVITATION_LABEL, INVITATION_TONE, actionLabel, actorLabel, eventDetail, type InvitationState, type StaffEvent } from '../../../utils/staffRolesView';
import { Badge, Empty, ErrorBox, Pager, Skeleton, selectClass } from '../../workspace/finance/parts';
import { sendWorkspaceWrite, useWorkspaceResource } from '../../workspace/useWorkspaceResource';
import { InvitationCode } from './InvitePanel';
import type { Lookup } from './StaffDirectory';

const errorText = (error: unknown) => (error instanceof ApiError || error instanceof Error ? error.message : 'The request could not be completed.');
const Feedback: React.FC<{ message: { ok: boolean; text: string } | null }> = ({ message }) => (message ? <p role={message.ok ? 'status' : 'alert'} className={`rounded-lg p-2 text-sm ${message.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>{message.text}</p> : null);

interface InvitationRow { id: string; member_id: string; staff_id: string; display_name: string; email: string; member_status: string; created_at: string; expires_at: string; used_at: string | null; revoked_at: string | null; state: InvitationState }
export const InvitationsTab: React.FC<{ refreshKey: number; onChanged: (message: string) => void }> = ({ refreshKey, onChanged }) => {
  const [status, setStatus] = useState<'all' | InvitationState>('all');
  const [page, setPage] = useState(1);
  const list = useWorkspaceResource<{ invitations: InvitationRow[]; total: number; page: number; pageSize: number }>(`/api/center/staff/invitations?status=${status}${page > 1 ? `&page=${page}` : ''}`);
  const [code, setCode] = useState<{ code: string; staffId: string; expiresAt: string } | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => { list.reload(); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (row: InvitationRow, action: 'resend' | 'revoke') => {
    setBusy(row.id); setMessage(null);
    try {
      const result = await sendWorkspaceWrite<{ invitationCode?: string; staffId?: string; expiresAt?: string }>(`/api/center/staff/members/${encodeURIComponent(row.member_id)}/invitation/${action}`, 'POST', {});
      if (action === 'resend' && result.invitationCode) setCode({ code: result.invitationCode, staffId: String(result.staffId), expiresAt: String(result.expiresAt) });
      const text = action === 'resend' ? `New invitation code for ${row.display_name}; the old one no longer works.` : `Invitation for ${row.display_name} revoked.`;
      setMessage({ ok: true, text }); list.reload(); onChanged(text);
    } catch (error) { setMessage({ ok: false, text: errorText(error) }); } finally { setBusy(null); }
  };
  const data = list.state.status === 'success' ? list.state.data : null;
  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="Invitations">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <p className="text-xs text-slate-500">Codes are single-use and expire after 72 hours. No email or SMS service is approved, so codes are handed over by you; none is shown again after it is created.</p>
        <label className="text-xs font-bold text-slate-700">Status<select className={`${selectClass} mt-1 w-40`} value={status} onChange={(event) => { setStatus(event.target.value as typeof status); setPage(1); }}><option value="all">All</option>{(Object.keys(INVITATION_LABEL) as InvitationState[]).map((key) => <option key={key} value={key}>{INVITATION_LABEL[key]}</option>)}</select></label>
      </div>
      {code && <InvitationCode {...code} onDone={() => setCode(null)} />}
      <Feedback message={message} />
      {list.state.status === 'loading' && <Skeleton rows={4} label="Loading invitations" />}
      {list.state.status === 'error' && <ErrorBox message={list.state.message} onRetry={list.reload} />}
      {data && (data.invitations.length === 0 ? <Empty>No invitations{status === 'all' ? ' yet' : ' with this status'}.</Empty> : (
        <div className="relative overflow-x-auto"><table className="min-w-full text-left text-sm"><caption className="sr-only">Invitations</caption>
          <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2">Staff</th><th className="px-3 py-2">Created</th><th className="px-3 py-2">Expires</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Delivery</th><th className="px-3 py-2 text-right">Actions</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{data.invitations.map((row) => {
            const open = row.member_status === 'invited' && row.state !== 'accepted';
            return <tr key={row.id}><td className="px-3 py-2"><p className="font-semibold">{row.display_name}</p><p className="font-mono text-[11px] text-slate-500">{row.staff_id}</p></td><td className="whitespace-nowrap px-3 py-2 text-xs">{indianDateTime(row.created_at)}</td><td className="whitespace-nowrap px-3 py-2 text-xs">{indianDateTime(row.expires_at)}</td><td className="px-3 py-2"><Badge tone={INVITATION_TONE[row.state]}>{INVITATION_LABEL[row.state]}</Badge></td><td className="px-3 py-2 text-xs">Not sent (handed over)</td>
              <td className="whitespace-nowrap px-3 py-2 text-right">{open && (row.state === 'pending' || row.state === 'expired') && <button type="button" disabled={busy === row.id} onClick={() => void act(row, 'resend')} className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold text-slate-700">Resend</button>}{open && row.state === 'pending' && <button type="button" disabled={busy === row.id} onClick={() => void act(row, 'revoke')} className="ml-1 rounded-lg border border-rose-300 px-2 py-1 text-xs font-bold text-rose-700">Revoke</button>}</td></tr>;
          })}</tbody></table></div>
      ))}
      {data && data.total > data.pageSize && <Pager page={data.page} pageSize={data.pageSize} total={data.total} noun="invitations" onPage={setPage} />}
    </section>
  );
};

interface CustomRole { id: string; name: string; description: string; permissions: string[]; status: 'active' | 'archived'; version: number; members: number }
interface RolesData { templates: Array<{ code: TemplateRole; permissions: string[]; members: number }>; customRoles: CustomRole[]; catalogueSize: number }
const PermissionPicker: React.FC<{ value: string[]; onChange: (codes: string[]) => void }> = ({ value, onChange }) => {
  const [search, setSearch] = useState('');
  const term = search.trim().toLowerCase();
  return (
    <div className="space-y-2">
      <input type="search" className={`${selectClass} max-w-sm`} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search permissions" aria-label="Search permissions" />
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {PERMISSION_CATEGORIES.map((category) => {
          const shown = category.permissions.filter((permission) => !term || permission.label.toLowerCase().includes(term) || category.label.toLowerCase().includes(term) || permission.code.includes(term));
          if (shown.length === 0) return null;
          return <fieldset key={category.key} className="rounded-lg border border-slate-200 p-2"><legend className="px-1 text-xs font-bold text-slate-700">{category.label}</legend>{shown.map((permission) => <label key={permission.code} className="flex items-start gap-2 py-0.5 text-sm"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-700" checked={value.includes(permission.code)} onChange={(event) => onChange(event.target.checked ? PERMISSION_CODES.filter((code) => code === permission.code || value.includes(code)) : value.filter((code) => code !== permission.code))} /><span>{permission.label}</span></label>)}</fieldset>;
        })}
      </div>
    </div>
  );
};
export const RolesTab: React.FC<{ refreshKey: number; onChanged: (message: string) => void }> = ({ refreshKey, onChanged }) => {
  const roles = useWorkspaceResource<RolesData>('/api/center/staff/roles');
  const [form, setForm] = useState<null | { id: string | null; version: number; name: string; description: string; permissions: string[] }>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => { roles.reload(); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = async (work: () => Promise<string>) => { setBusy(true); setMessage(null); try { const text = await work(); setForm(null); roles.reload(); setMessage({ ok: true, text }); onChanged(text); } catch (error) { setMessage({ ok: false, text: errorText(error) }); } finally { setBusy(false); } };
  const problem = form ? (form.name.trim().length < 3 ? 'Give the role a name of 3 to 60 characters.' : customRolePermissionIssues(form.permissions)) : null;
  const data = roles.state.status === 'success' ? roles.state.data : null;
  const List: React.FC<{ codes: readonly string[] }> = ({ codes }) => <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs text-slate-600">{codes.map((code) => <li key={code}>{PERMISSION_LABEL[code] ?? code}</li>)}</ul>;
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="Roles and permissions">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="max-w-2xl text-xs text-slate-500">Six built-in roles (Q117) and your custom roles, built only from the fixed permission catalogue. No role can approve or publish (that is ELTNOY's), move money, or manage staff (that stays with the institute owner). Staff cannot use Workspace modules yet, so permissions take effect when staff access is built.</p>
        <button type="button" onClick={() => setForm({ id: null, version: 1, name: '', description: '', permissions: [] })} className="rounded-lg bg-brand-700 px-3 py-1.5 text-sm font-bold text-white">Create custom role</button>
      </div>
      {form && (
        <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3" aria-label={form.id ? 'Edit custom role' : 'New custom role'}>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2"><label className="text-xs font-bold text-slate-700">Role name<input className={`${selectClass} mt-1`} maxLength={60} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label><label className="text-xs font-bold text-slate-700">Description<input className={`${selectClass} mt-1`} maxLength={300} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label></div>
          <PermissionPicker value={form.permissions} onChange={(permissions) => setForm({ ...form, permissions })} />
          {problem && <p className="text-xs text-slate-600">{problem}</p>}
          <div className="flex gap-2"><button type="button" disabled={busy || Boolean(problem)} onClick={() => void run(async () => { const body = { name: form.name.trim(), description: form.description.trim(), permissions: form.permissions }; if (form.id) await sendWorkspaceWrite(`/api/center/staff/roles/${encodeURIComponent(form.id)}`, 'PATCH', { ...body, expectedVersion: form.version }); else await sendWorkspaceWrite('/api/center/staff/roles', 'POST', body); return form.id ? 'Role saved.' : `Role “${body.name}” created.`; })} className="rounded-lg bg-eltnoy-navy-800 px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50">{form.id ? 'Save role' : 'Create role'}</button><button type="button" onClick={() => setForm(null)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold">Cancel</button></div>
        </div>
      )}
      <Feedback message={message} />
      {roles.state.status === 'loading' && <Skeleton rows={4} label="Loading roles" />}
      {roles.state.status === 'error' && <ErrorBox message={roles.state.message} onRetry={roles.reload} />}
      {data && (
        <>
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {data.templates.map((role) => <li key={role.code} className="rounded-xl border border-slate-200 p-3"><div className="flex items-center justify-between gap-2"><p className="font-bold">{TEMPLATE_ROLE_LABEL[role.code]} <span className="text-xs font-normal text-slate-500">built-in</span></p><span className="text-xs text-slate-600">{role.members} assigned</span></div><button type="button" aria-expanded={open === role.code} onClick={() => setOpen(open === role.code ? null : role.code)} className="mt-1 text-xs font-bold text-brand-800 underline">{role.permissions.length} permissions</button>{open === role.code && <List codes={role.permissions} />}</li>)}
            {data.customRoles.map((role) => <li key={role.id} className={`rounded-xl border p-3 ${role.status === 'archived' ? 'border-slate-200 bg-slate-50' : 'border-brand-200'}`}><div className="flex items-center justify-between gap-2"><p className="font-bold">{role.name} <span className="text-xs font-normal text-slate-500">{role.status === 'archived' ? 'archived' : 'custom'}</span></p><span className="text-xs text-slate-600">{role.members} assigned</span></div>{role.description && <p className="text-xs text-slate-600">{role.description}</p>}<button type="button" aria-expanded={open === role.id} onClick={() => setOpen(open === role.id ? null : role.id)} className="mt-1 text-xs font-bold text-brand-800 underline">{role.permissions.length} permissions</button>{open === role.id && <List codes={role.permissions} />}
              <div className="mt-2 flex gap-2">{role.status === 'active' && <button type="button" onClick={() => setForm({ id: role.id, version: role.version, name: role.name, description: role.description, permissions: [...role.permissions] })} className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold">Edit</button>}<button type="button" disabled={busy} onClick={() => void run(async () => { await sendWorkspaceWrite(`/api/center/staff/roles/${encodeURIComponent(role.id)}/status`, 'POST', { status: role.status === 'active' ? 'archived' : 'active', expectedVersion: role.version }); return role.status === 'active' ? 'Role archived.' : 'Role restored.'; })} className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold">{role.status === 'active' ? 'Archive' : 'Restore'}</button></div></li>)}
          </ul>
          <p className="text-xs text-slate-500">Permission catalogue: {data.catalogueSize} permissions in {PERMISSION_CATEGORIES.length} modules.</p>
        </>
      )}
    </section>
  );
};

interface Department { id: string; name: string; description: string; status: 'active' | 'inactive'; version: number; head_member_id: string | null; head_name: string | null; staff_count: number }
export const DepartmentsTab: React.FC<{ refreshKey: number; lookup: Lookup; onChanged: (message: string) => void }> = ({ refreshKey, lookup, onChanged }) => {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | 'active' | 'inactive'>('all');
  const list = useWorkspaceResource<{ departments: Department[] }>(`/api/center/staff/departments?status=${status}${search.trim() ? `&search=${encodeURIComponent(search.trim())}` : ''}`);
  const heads = useWorkspaceResource<{ members: Array<{ id: string; display_name: string; staff_id: string }> }>('/api/center/staff/directory?pageSize=50');
  const [form, setForm] = useState<null | { id: string | null; version: number; name: string; description: string; headMemberId: string }>(null);
  const [deactivate, setDeactivate] = useState<null | { dept: Department; reassignTo: string }>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { list.reload(); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = async (work: () => Promise<string>) => { setBusy(true); setMessage(null); try { const text = await work(); setForm(null); setDeactivate(null); list.reload(); setMessage({ ok: true, text }); onChanged(text); } catch (error) { setMessage({ ok: false, text: errorText(error) }); } finally { setBusy(false); } };
  const data = list.state.status === 'success' ? list.state.data : null;
  const candidates = heads.state.status === 'success' ? heads.state.data.members : [];
  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="Departments">
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-[180px] flex-1 text-xs font-bold text-slate-700">Search<input type="search" className={`${selectClass} mt-1`} maxLength={80} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Department name" /></label>
        <label className="text-xs font-bold text-slate-700">Status<select className={`${selectClass} mt-1 w-36`} value={status} onChange={(event) => setStatus(event.target.value as typeof status)}><option value="all">All</option><option value="active">Active</option><option value="inactive">Inactive</option></select></label>
        <button type="button" onClick={() => setForm({ id: null, version: 1, name: '', description: '', headMemberId: '' })} className="rounded-lg bg-brand-700 px-3 py-2 text-sm font-bold text-white">Add department</button>
      </div>
      {form && (
        <div className="grid grid-cols-1 gap-2 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 sm:grid-cols-3" aria-label={form.id ? 'Edit department' : 'New department'}>
          <label className="text-xs font-bold text-slate-700">Name<input className={`${selectClass} mt-1`} maxLength={80} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
          <label className="text-xs font-bold text-slate-700">Head (optional)<select className={`${selectClass} mt-1`} value={form.headMemberId} onChange={(event) => setForm({ ...form, headMemberId: event.target.value })}><option value="">No head</option>{candidates.map((member) => <option key={member.id} value={member.id}>{member.display_name} ({member.staff_id})</option>)}</select></label>
          <label className="text-xs font-bold text-slate-700">Description<input className={`${selectClass} mt-1`} maxLength={300} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
          <div className="flex gap-2 sm:col-span-3"><button type="button" disabled={busy || form.name.trim().length < 2} onClick={() => void run(async () => { const body = { name: form.name.trim(), description: form.description.trim(), headMemberId: form.headMemberId || null }; if (form.id) await sendWorkspaceWrite(`/api/center/staff/departments/${encodeURIComponent(form.id)}`, 'PATCH', { ...body, expectedVersion: form.version }); else await sendWorkspaceWrite('/api/center/staff/departments', 'POST', body); return form.id ? 'Department saved.' : `Department “${body.name}” added.`; })} className="rounded-lg bg-eltnoy-navy-800 px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50">Save</button><button type="button" onClick={() => setForm(null)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold">Cancel</button></div>
        </div>
      )}
      {deactivate && (
        <div role="alertdialog" aria-label="Deactivate department" className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
          <p className="font-bold">Deactivate “{deactivate.dept.name}”?{deactivate.dept.staff_count ? ` Its ${deactivate.dept.staff_count} staff member${deactivate.dept.staff_count === 1 ? '' : 's'} must move first.` : ''} Nothing is deleted.</p>
          {deactivate.dept.staff_count > 0 && <label className="block text-xs font-bold">Move staff to<select className={`${selectClass} mt-1 max-w-sm`} value={deactivate.reassignTo} onChange={(event) => setDeactivate({ ...deactivate, reassignTo: event.target.value })}><option value="none">No department</option>{lookup.departments.filter((dept) => dept.status === 'active' && dept.id !== deactivate.dept.id).map((dept) => <option key={dept.id} value={dept.id}>{dept.name}</option>)}</select></label>}
          <div className="flex gap-2"><button type="button" disabled={busy} onClick={() => void run(async () => { const result = await sendWorkspaceWrite<{ moved: number }>(`/api/center/staff/departments/${encodeURIComponent(deactivate.dept.id)}/status`, 'POST', { status: 'inactive', expectedVersion: deactivate.dept.version, ...(deactivate.dept.staff_count ? { reassignTo: deactivate.reassignTo === 'none' ? null : deactivate.reassignTo } : {}) }); return `Department deactivated${result.moved ? `; ${result.moved} staff moved` : ''}.`; })} className="rounded-lg bg-eltnoy-navy-800 px-3 py-1.5 text-xs font-bold text-white">Deactivate</button><button type="button" onClick={() => setDeactivate(null)} className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold">Cancel</button></div>
        </div>
      )}
      <Feedback message={message} />
      {list.state.status === 'loading' && <Skeleton rows={3} label="Loading departments" />}
      {list.state.status === 'error' && <ErrorBox message={list.state.message} onRetry={list.reload} />}
      {data && (data.departments.length === 0 ? <Empty>{search || status !== 'all' ? 'No departments match.' : 'No departments yet.'}</Empty> : (
        <div className="relative overflow-x-auto"><table className="min-w-full text-left text-sm"><caption className="sr-only">Departments</caption>
          <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2">Department</th><th className="px-3 py-2">Head</th><th className="px-3 py-2">Staff</th><th className="px-3 py-2">Status</th><th className="px-3 py-2 text-right">Actions</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{data.departments.map((dept) => <tr key={dept.id}><td className="px-3 py-2"><p className="font-semibold">{dept.name}</p>{dept.description && <p className="text-xs text-slate-500">{dept.description}</p>}</td><td className="px-3 py-2 text-xs">{dept.head_name ?? '—'}</td><td className="px-3 py-2">{dept.staff_count}</td><td className="px-3 py-2"><Badge tone={dept.status === 'active' ? 'green' : 'slate'}>{dept.status === 'active' ? 'Active' : 'Inactive'}</Badge></td>
            <td className="whitespace-nowrap px-3 py-2 text-right"><button type="button" onClick={() => setForm({ id: dept.id, version: dept.version, name: dept.name, description: dept.description, headMemberId: dept.head_member_id ?? '' })} className="rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold">Edit</button>{dept.status === 'active' ? <button type="button" onClick={() => setDeactivate({ dept, reassignTo: 'none' })} className="ml-1 rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold">Deactivate</button> : <button type="button" disabled={busy} onClick={() => void run(async () => { await sendWorkspaceWrite(`/api/center/staff/departments/${encodeURIComponent(dept.id)}/status`, 'POST', { status: 'active', expectedVersion: dept.version }); return 'Department reactivated.'; })} className="ml-1 rounded-lg border border-slate-300 px-2 py-1 text-xs font-bold">Reactivate</button>}</td></tr>)}</tbody></table></div>
      ))}
      <p className="text-[11px] text-slate-500">Assign staff to a department from their details (Staff Directory → open → Edit details).</p>
    </section>
  );
};

export const ActivityTab: React.FC<{ refreshKey: number }> = ({ refreshKey }) => {
  const [page, setPage] = useState(1);
  const list = useWorkspaceResource<{ events: StaffEvent[]; total: number; page: number; pageSize: number }>(`/api/center/staff/activity${page > 1 ? `?page=${page}` : ''}`);
  useEffect(() => { list.reload(); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const data = list.state.status === 'success' ? list.state.data : null;
  const rows = useMemo(() => data?.events ?? [], [data]);
  return (
    <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="Activity">
      <p className="text-xs text-slate-500">Recorded staff-management events for your organisation only, newest first. Sign-in events and ELTNOY's platform audit log are not shown here.</p>
      {list.state.status === 'loading' && <Skeleton rows={5} label="Loading activity" />}
      {list.state.status === 'error' && <ErrorBox message={list.state.message} onRetry={list.reload} />}
      {data && (rows.length === 0 ? <Empty>Nothing recorded yet.</Empty> : (
        <div className="relative overflow-x-auto"><table className="min-w-full text-left text-sm"><caption className="sr-only">Activity</caption>
          <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2">When</th><th className="px-3 py-2">Action</th><th className="px-3 py-2">Staff member</th><th className="px-3 py-2">By</th><th className="px-3 py-2">Details</th></tr></thead>
          <tbody className="divide-y divide-slate-100">{rows.map((event) => <tr key={event.id}><td className="whitespace-nowrap px-3 py-2 text-xs">{indianDateTime(event.occurred_at)}</td><td className="px-3 py-2 font-semibold">{actionLabel(event.action)}</td><td className="px-3 py-2 text-xs">{event.target_name ? `${event.target_name} (${event.target_staff_id})` : '—'}</td><td className="px-3 py-2 text-xs">{actorLabel(event.actor_kind)}</td><td className="px-3 py-2 text-xs text-slate-600">{eventDetail(event) || '—'}</td></tr>)}</tbody></table></div>
      ))}
      {data && data.total > data.pageSize && <Pager page={data.page} pageSize={data.pageSize} total={data.total} noun="events" onPage={setPage} />}
    </section>
  );
};
