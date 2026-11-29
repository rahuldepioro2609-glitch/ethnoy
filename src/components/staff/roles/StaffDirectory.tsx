// Staff Directory (GET /api/center/staff/directory) and the staff details panel (GET /api/center/staff/members/:id):
// edit details, change roles (PUT /api/center/staff/:id/roles), suspend / reactivate / remove, resend or revoke the
// invitation, and the member's own history. The server checks every action; this screen only offers what fits.
import React, { useCallback, useEffect, useState } from 'react';
import { Eye, Search, X } from 'lucide-react';
import { ApiError, apiRequest } from '../../../api';
import { indianDate, indianDateTime } from '../../../utils/applicantsView';
import { TEMPLATE_ROLES, TEMPLATE_ROLE_LABEL, type TemplateRole } from '../../../utils/staffPermissions';
import {
  INVITATION_LABEL, INVITATION_TONE, STAFF_STATUS_LABEL, STAFF_STATUS_TONE, actionLabel, actorLabel, directoryPath, eventDetail, onboardingStage,
  type DirectoryFilters, type InvitationState, type StaffEvent, type StaffStatus,
} from '../../../utils/staffRolesView';
import { Badge, Empty, ErrorBox, Pager, Skeleton, selectClass } from '../../workspace/finance/parts';
import { sendWorkspaceWrite, useWorkspaceResource } from '../../workspace/useWorkspaceResource';
import { InvitationCode } from './InvitePanel';

export interface DirectoryRow {
  id: string; staff_id: string; display_name: string; email: string; mobile: string; department_id: string | null; department_name: string | null; designation: string;
  status: StaffStatus; status_reason: string; accepted: boolean; verified: boolean; activated_at: string | null; created_at: string; version: number;
  roles: string[]; custom_roles: Array<{ id: string; name: string }>; invitation_state: InvitationState | null;
}
export interface Lookup { departments: Array<{ id: string; name: string; status: string }>; customRoles: Array<{ id: string; name: string; status: string }> }
const errorText = (error: unknown) => (error instanceof ApiError || error instanceof Error ? error.message : 'The request could not be completed.');
const roleNames = (row: Pick<DirectoryRow, 'roles' | 'custom_roles'>) => [...row.roles.map((code) => TEMPLATE_ROLE_LABEL[code as TemplateRole] ?? code), ...row.custom_roles.map((role) => role.name)];

const Details: React.FC<{ id: string; lookup: Lookup; onClose: () => void; onChanged: (message: string) => void }> = ({ id, lookup, onClose, onChanged }) => {
  const [state, setState] = useState<{ status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; member: DirectoryRow; invitations: Array<{ id: string; created_at: string; expires_at: string; state: InvitationState }>; activity: StaffEvent[] }>({ status: 'loading' });
  const [mode, setMode] = useState<null | 'edit' | 'roles' | { status: 'suspend' | 'reactivate' | 'remove' }>(null);
  const [edit, setEdit] = useState({ email: '', mobile: '', departmentId: '', designation: '' });
  const [roles, setRoles] = useState<{ roleCodes: string[]; customRoleIds: string[] }>({ roleCodes: [], customRoleIds: [] });
  const [reason, setReason] = useState('');
  const [code, setCode] = useState<{ code: string; staffId: string; expiresAt: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(async () => {
    try { const data = await apiRequest<{ member: DirectoryRow; invitations: Array<{ id: string; created_at: string; expires_at: string; state: InvitationState }>; activity: StaffEvent[] }>(`/api/center/staff/members/${encodeURIComponent(id)}`); setState({ status: 'ready', ...data }); } catch (error) { setState({ status: 'error', message: errorText(error) }); }
  }, [id]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { const key = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); }; window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key); }, [onClose]);
  const act = async (work: () => Promise<string>) => {
    setBusy(true); setMessage(null);
    try { const text = await work(); setMode(null); setReason(''); await load(); setMessage({ ok: true, text }); onChanged(text); } catch (error) { setMessage({ ok: false, text: errorText(error) }); } finally { setBusy(false); }
  };
  const Row: React.FC<{ term: string; children: React.ReactNode }> = ({ term, children }) => <div className="grid grid-cols-[130px_minmax(0,1fr)] gap-2 py-1 text-sm"><dt className="text-slate-500">{term}</dt><dd className="break-words font-semibold text-slate-900">{children}</dd></div>;
  const m = state.status === 'ready' ? state.member : null;
  const base = `/api/center/staff/members/${encodeURIComponent(id)}`;
  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="staff-details-title">
      <button type="button" aria-label="Close staff details" className="absolute inset-0 cursor-default bg-slate-900/30" onClick={onClose} />
      <aside className="relative flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
        <header className="flex items-center justify-between gap-2 border-b border-slate-200 px-5 py-4">
          <h2 id="staff-details-title" className="text-lg font-extrabold text-eltnoy-navy-800">{m ? m.display_name : 'Staff member'}</h2>
          <div className="flex items-center gap-2">{m && <Badge tone={STAFF_STATUS_TONE[m.status]}>{STAFF_STATUS_LABEL[m.status]}</Badge>}<button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button></div>
        </header>
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {state.status === 'loading' && <p role="status" className="text-sm text-slate-500">Loading…</p>}
          {state.status === 'error' && <ErrorBox message={state.message} onRetry={() => void load()} />}
          {m && state.status === 'ready' && (
            <>
              {m.status === 'invited' && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{onboardingStage(m)}</p>}
              {m.status_reason && <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">Reason: {m.status_reason}</p>}
              <dl className="rounded-xl bg-slate-50 p-3">
                <Row term="Staff ID">{m.staff_id}</Row><Row term="Email">{m.email || '—'}</Row><Row term="Mobile">{m.mobile || '—'}</Row>
                <Row term="Department">{m.department_name ?? '—'}</Row><Row term="Designation">{m.designation || '—'}</Row>
                <Row term="Roles">{roleNames(m).join(', ') || 'No role yet'}</Row>
                <Row term="Joined">{m.activated_at ? indianDate(m.activated_at) : 'Not activated yet'}</Row><Row term="Invited">{indianDateTime(m.created_at)}</Row>
              </dl>
              {m.status !== 'removed' && (
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={() => { setMode('edit'); setEdit({ email: m.email, mobile: m.mobile, departmentId: m.department_id ?? '', designation: m.designation }); }} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold text-slate-700">Edit details</button>
                  <button type="button" onClick={() => { setMode('roles'); setRoles({ roleCodes: [...m.roles], customRoleIds: m.custom_roles.map((role) => role.id) }); }} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold text-slate-700">Change roles</button>
                  {m.status === 'active' && <button type="button" onClick={() => setMode({ status: 'suspend' })} className="rounded-lg border border-amber-400 px-3 py-1.5 text-sm font-bold text-amber-800">Suspend</button>}
                  {m.status === 'suspended' && <button type="button" onClick={() => setMode({ status: 'reactivate' })} className="rounded-lg border border-brand-500 px-3 py-1.5 text-sm font-bold text-brand-800">Reactivate</button>}
                  {m.status === 'invited' && !m.accepted && <button type="button" disabled={busy} onClick={() => void act(async () => { const result = await sendWorkspaceWrite<{ invitationCode: string; staffId: string; expiresAt: string }>(`${base}/invitation/resend`, 'POST', {}); setCode({ code: result.invitationCode, staffId: result.staffId, expiresAt: result.expiresAt }); return 'A new invitation code was created; the old one no longer works.'; })} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold text-slate-700">Resend invitation</button>}
                  {m.status === 'invited' && !m.accepted && m.invitation_state === 'pending' && <button type="button" disabled={busy} onClick={() => void act(async () => { await sendWorkspaceWrite(`${base}/invitation/revoke`, 'POST', {}); return 'Invitation revoked.'; })} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold text-slate-700">Revoke invitation</button>}
                  <button type="button" onClick={() => setMode({ status: 'remove' })} className="rounded-lg border border-rose-300 px-3 py-1.5 text-sm font-bold text-rose-700">Remove</button>
                </div>
              )}
              {code && <InvitationCode code={code.code} staffId={code.staffId} expiresAt={code.expiresAt} onDone={() => setCode(null)} />}
              {mode === 'edit' && (
                <div className="grid grid-cols-1 gap-2 rounded-xl border border-slate-200 p-3" aria-label="Edit details">
                  <label className="text-xs font-bold text-slate-700">Email<input className={`${selectClass} mt-1`} maxLength={254} value={edit.email} onChange={(event) => setEdit({ ...edit, email: event.target.value })} /></label>
                  <label className="text-xs font-bold text-slate-700">Mobile<input className={`${selectClass} mt-1`} maxLength={20} value={edit.mobile} onChange={(event) => setEdit({ ...edit, mobile: event.target.value })} /></label>
                  <label className="text-xs font-bold text-slate-700">Department<select className={`${selectClass} mt-1`} value={edit.departmentId} onChange={(event) => setEdit({ ...edit, departmentId: event.target.value })}><option value="">No department</option>{lookup.departments.filter((dept) => dept.status === 'active' || dept.id === m.department_id).map((dept) => <option key={dept.id} value={dept.id}>{dept.name}</option>)}</select></label>
                  <label className="text-xs font-bold text-slate-700">Designation<input className={`${selectClass} mt-1`} maxLength={80} value={edit.designation} onChange={(event) => setEdit({ ...edit, designation: event.target.value })} /></label>
                  <p className="text-[11px] text-slate-500">The name and Staff ID cannot change; remove and re-invite to correct them.</p>
                  <div className="flex gap-2"><button type="button" disabled={busy} onClick={() => void act(async () => { await sendWorkspaceWrite(base, 'PATCH', { email: edit.email, mobile: edit.mobile, departmentId: edit.departmentId || null, designation: edit.designation, expectedVersion: m.version }); return 'Staff details saved.'; })} className="rounded-lg bg-eltnoy-navy-800 px-3 py-1.5 text-sm font-bold text-white">Save</button><button type="button" onClick={() => setMode(null)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold">Cancel</button></div>
                </div>
              )}
              {mode === 'roles' && (
                <div className="space-y-2 rounded-xl border border-slate-200 p-3" aria-label="Change roles">
                  <p className="text-sm font-bold text-slate-800">Roles</p>
                  {TEMPLATE_ROLES.map((code) => <label key={code} className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-brand-700" checked={roles.roleCodes.includes(code)} onChange={(event) => setRoles({ ...roles, roleCodes: event.target.checked ? [...roles.roleCodes, code] : roles.roleCodes.filter((item) => item !== code) })} />{TEMPLATE_ROLE_LABEL[code]}</label>)}
                  {lookup.customRoles.filter((role) => role.status === 'active').map((role) => <label key={role.id} className="flex items-center gap-2 text-sm"><input type="checkbox" className="h-4 w-4 accent-brand-700" checked={roles.customRoleIds.includes(role.id)} onChange={(event) => setRoles({ ...roles, customRoleIds: event.target.checked ? [...roles.customRoleIds, role.id] : roles.customRoleIds.filter((item) => item !== role.id) })} />{role.name} <span className="text-[11px] text-slate-500">(custom)</span></label>)}
                  <div className="flex gap-2"><button type="button" disabled={busy} onClick={() => void act(async () => { await sendWorkspaceWrite(`/api/center/staff/${encodeURIComponent(id)}/roles`, 'PUT', roles); return 'Roles saved.'; })} className="rounded-lg bg-eltnoy-navy-800 px-3 py-1.5 text-sm font-bold text-white">Save roles</button><button type="button" onClick={() => setMode(null)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold">Cancel</button></div>
                </div>
              )}
              {mode && typeof mode === 'object' && (
                <div role="alertdialog" aria-label="Confirm" className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                  <p className="font-bold">{mode.status === 'suspend' ? `Suspend ${m.display_name}? Their sessions end at once.` : mode.status === 'reactivate' ? `Reactivate ${m.display_name}?` : `Remove ${m.display_name}? This cannot be undone; their sessions and any open invitation end.`}</p>
                  {mode.status !== 'reactivate' && <label className="block text-xs font-bold">Reason (at least 5 characters)<textarea className={`${selectClass} mt-1`} rows={2} maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} /></label>}
                  <div className="flex gap-2"><button type="button" disabled={busy || (mode.status !== 'reactivate' && reason.trim().length < 5)} onClick={() => void act(async () => { await sendWorkspaceWrite(`${base}/status`, 'POST', { action: mode.status, reason: reason.trim(), expectedVersion: m.version }); return mode.status === 'suspend' ? 'Staff member suspended.' : mode.status === 'reactivate' ? 'Staff member reactivated.' : 'Staff member removed.'; })} className="rounded-lg bg-eltnoy-navy-800 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-50">Confirm</button><button type="button" onClick={() => { setMode(null); setReason(''); }} className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-bold">Cancel</button></div>
                </div>
              )}
              {message && <p role={message.ok ? 'status' : 'alert'} className={`rounded-lg p-2 text-sm ${message.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>{message.text}</p>}
              <section aria-label="Invitations"><h3 className="text-sm font-extrabold text-eltnoy-navy-800">Invitations</h3>
                {state.invitations.length === 0 ? <p className="text-xs text-slate-500">None.</p> : <ul className="mt-1 space-y-1 text-sm">{state.invitations.map((invitation) => <li key={invitation.id} className="flex justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5"><span>{indianDateTime(invitation.created_at)}</span><Badge tone={INVITATION_TONE[invitation.state]}>{INVITATION_LABEL[invitation.state]}</Badge></li>)}</ul>}
              </section>
              <section aria-label="History"><h3 className="text-sm font-extrabold text-eltnoy-navy-800">History</h3>
                {state.activity.length === 0 ? <p className="text-xs text-slate-500">Nothing recorded yet.</p> : <ol className="mt-1 space-y-1.5">{state.activity.map((event) => <li key={event.id} className="rounded-lg border border-slate-200 px-3 py-2 text-sm"><div className="flex flex-wrap justify-between gap-2"><span className="font-semibold">{actionLabel(event.action)}</span><span className="text-xs text-slate-500">{actorLabel(event.actor_kind)} · {indianDateTime(event.occurred_at)}</span></div>{eventDetail(event) && <p className="text-xs text-slate-600">{eventDetail(event)}</p>}</li>)}</ol>}
              </section>
            </>
          )}
        </div>
      </aside>
    </div>
  );
};

export const StaffDirectory: React.FC<{ filters: DirectoryFilters; onFilters: (patch: Partial<DirectoryFilters>) => void; lookup: Lookup; refreshKey: number; onChanged: (message: string) => void; openId: string | null; onOpen: (id: string | null) => void }> = ({ filters, onFilters, lookup, refreshKey, onChanged, openId, onOpen }) => {
  const list = useWorkspaceResource<{ members: DirectoryRow[]; total: number; page: number; pageSize: number }>(directoryPath(filters));
  const [searchText, setSearchText] = useState(filters.search);
  const [more, setMore] = useState(false);
  useEffect(() => { list.reload(); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const timer = window.setTimeout(() => { if (filters.search !== searchText.trim()) onFilters({ search: searchText.trim(), page: 1 }); }, 350); return () => window.clearTimeout(timer); }, [searchText, filters.search, onFilters]);
  const data = list.state.status === 'success' ? list.state.data : null;
  return (
    <div className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="grid grid-cols-1 gap-3 border-b border-slate-100 p-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))_auto]">
        <div><label htmlFor="staff-search" className="text-xs font-bold text-slate-700">Search</label><div className="relative mt-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" /><input id="staff-search" type="search" maxLength={100} className={`${selectClass} pl-9`} value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Staff ID, name, email or mobile" /></div></div>
        <label className="text-xs font-bold text-slate-700">Department<select className={`${selectClass} mt-1`} value={filters.departmentId} onChange={(event) => onFilters({ departmentId: event.target.value, page: 1 })}><option value="">All departments</option>{lookup.departments.map((dept) => <option key={dept.id} value={dept.id}>{dept.name}{dept.status === 'inactive' ? ' (inactive)' : ''}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-700">Role<select className={`${selectClass} mt-1`} value={filters.role} onChange={(event) => onFilters({ role: event.target.value, page: 1 })}><option value="">All roles</option>{TEMPLATE_ROLES.map((code) => <option key={code} value={code}>{TEMPLATE_ROLE_LABEL[code]}</option>)}{lookup.customRoles.map((role) => <option key={role.id} value={`custom:${role.id}`}>{role.name}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-700">Status<select className={`${selectClass} mt-1`} value={filters.status} onChange={(event) => onFilters({ status: event.target.value, page: 1 })}><option value="current">All current</option><option value="active">Active</option><option value="invited">Invited</option><option value="suspended">Suspended</option>{more && <><option value="removed">Removed</option><option value="all">Everyone, including removed</option></>}</select></label>
        <div className="flex items-end"><button type="button" aria-expanded={more} onClick={() => setMore(!more)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-700">{more ? 'Fewer filters' : 'More filters'}</button></div>
      </div>
      {list.state.status === 'loading' && !data && <div className="p-4"><Skeleton rows={5} label="Loading staff" /></div>}
      {list.state.status === 'error' && <div className="p-4"><ErrorBox message={list.state.message} onRetry={list.reload} /></div>}
      {data && data.members.length === 0 && <div className="p-4"><Empty>{filters.search || filters.departmentId || filters.role || filters.status !== 'current' ? 'No staff match these filters.' : 'No staff yet. Use “Invite Staff” to add the first member.'}</Empty></div>}
      {data && data.members.length > 0 && (
        <div className="relative overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <caption className="sr-only">Staff directory</caption>
            <thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="px-3 py-2">#</th><th className="px-3 py-2">Staff ID</th><th className="px-3 py-2">Staff name</th><th className="px-3 py-2">Email</th><th className="px-3 py-2">Mobile</th><th className="px-3 py-2">Department</th><th className="px-3 py-2">Designation</th><th className="px-3 py-2">Role</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Joined</th><th className="px-3 py-2 text-right">Actions</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.members.map((row, index) => (
                <tr key={row.id}>
                  <td className="px-3 py-2 text-xs text-slate-500">{(data.page - 1) * data.pageSize + index + 1}</td>
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-xs font-bold">{row.staff_id}</td>
                  <td className="whitespace-nowrap px-3 py-2 font-semibold">{row.display_name}</td>
                  <td className="max-w-[200px] truncate px-3 py-2 text-xs">{row.email || '—'}</td>
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{row.mobile || '—'}</td>
                  <td className="px-3 py-2 text-xs">{row.department_name ?? '—'}</td>
                  <td className="px-3 py-2 text-xs">{row.designation || '—'}</td>
                  <td className="px-3 py-2 text-xs">{roleNames(row).join(', ') || <span className="text-slate-400">No role</span>}</td>
                  <td className="px-3 py-2"><Badge tone={STAFF_STATUS_TONE[row.status]}>{row.status === 'invited' && row.invitation_state === 'expired' ? 'Invitation expired' : STAFF_STATUS_LABEL[row.status]}</Badge></td>
                  <td className="whitespace-nowrap px-3 py-2 text-xs">{row.activated_at ? indianDate(row.activated_at) : '—'}</td>
                  <td className="px-3 py-2 text-right"><button type="button" aria-label={`Open ${row.staff_id}`} onClick={() => onOpen(row.id)} className="rounded p-1 text-slate-600 hover:bg-slate-100"><Eye className="h-4 w-4" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {data && (
        <div className="flex flex-wrap items-center justify-between gap-2 p-3">
          <Pager page={data.page} pageSize={data.pageSize} total={data.total} noun="staff" onPage={(page) => onFilters({ page })} />
          <label className="text-xs text-slate-600">Rows per page <select className={`${selectClass} ml-1 inline-block w-auto py-1`} value={filters.pageSize} onChange={(event) => onFilters({ pageSize: Number(event.target.value), page: 1 })}>{[10, 25, 50].map((size) => <option key={size} value={size}>{size}</option>)}</select></label>
        </div>
      )}
      {openId && <Details id={openId} lookup={lookup} onClose={() => onOpen(null)} onChanged={(text) => { list.reload(); onChanged(text); }} />}
    </div>
  );
};
