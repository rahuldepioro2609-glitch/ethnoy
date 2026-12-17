// Institute Workspace → Staff & Roles. Replaces the earlier owner panel. Built on SM-1 Organization Staff with the
// Product Owner decisions of 2026-11-29 (revoke / resend, owner suspension and removal, custom roles from a fixed
// catalogue, owner-visible staff events). Every figure and status comes from the server; nothing is decorative.
import React, { useCallback, useState } from 'react';
import { ChevronRight, Download, Layers, Mail, PauseCircle, RefreshCw, ShieldCheck, ShieldAlert, Timer, UserCheck, UserPlus, Users } from 'lucide-react';
import { indianDateTime } from '../../../utils/applicantsView';
import { TEMPLATE_ROLE_LABEL, type TemplateRole } from '../../../utils/staffPermissions';
import { DEFAULT_DIRECTORY_FILTERS, actionLabel, eventDetail, type DirectoryFilters, type StaffEvent } from '../../../utils/staffRolesView';
import { ErrorBox } from '../../workspace/finance/parts';
import { useWorkspaceResource } from '../../workspace/useWorkspaceResource';
import { saveFile } from '../../workspace/questionBank/importApi';
import { InvitePanel } from './InvitePanel';
import { StaffDirectory, type Lookup } from './StaffDirectory';
import { ActivityTab, DepartmentsTab, InvitationsTab, RolesTab } from './StaffTabs';

type Tab = 'directory' | 'invitations' | 'roles' | 'departments' | 'activity';
interface Overview {
  stats: { total: number; active: number; suspended: number; invited: number; assigned: number; pendingInvitations: number; expiredInvitations: number; roles: number };
  roleSummary: Array<{ key: string; name?: string; kind: 'template' | 'custom'; members: number }>;
  permissions: { total: number; customRoles: number; roles: number; assignedUsers: number };
  departments: Lookup['departments']; customRoles: Lookup['customRoles']; activity: StaffEvent[];
  accessControl: Array<{ key: string; ok: boolean; text: string }>;
}
const PALETTE = ['#16a34a', '#2563eb', '#f59e0b', '#7c3aed', '#0891b2', '#db2777', '#64748b', '#ea580c', '#0f766e', '#4f46e5'];

const Stat: React.FC<{ label: string; value: number | undefined; tone: string; icon: React.ReactNode }> = ({ label, value, tone, icon }) => (
  <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tone}`} aria-hidden="true">{icon}</span>
    <div className="min-w-0"><p className="text-xl font-black text-slate-900">{value === undefined ? '—' : value.toLocaleString('en-IN')}</p><p className="text-xs font-semibold text-slate-500">{label}</p></div>
  </div>
);

const RoleDonut: React.FC<{ parts: Array<{ label: string; value: number }>; roles: number }> = ({ parts, roles }) => {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  let start = 0;
  return (
    <div className="flex flex-wrap items-center gap-4">
      <svg viewBox="0 0 120 120" className="h-28 w-28 shrink-0" role="img" aria-label={`${roles} roles; ${total} role assignments`}>
        <circle cx="60" cy="60" r={radius} fill="none" stroke="#e2e8f0" strokeWidth="14" />
        {total > 0 && parts.map((part, index) => {
          const fraction = part.value / total;
          const circle = <circle key={part.label} cx="60" cy="60" r={radius} fill="none" stroke={PALETTE[index % PALETTE.length]} strokeWidth="14" strokeDasharray={`${fraction * circumference} ${circumference}`} strokeDashoffset={-start * circumference} transform="rotate(-90 60 60)" />;
          start += fraction;
          return circle;
        })}
        <text x="60" y="58" textAnchor="middle" fontSize="20" fontWeight="800" className="fill-slate-900">{roles}</text>
        <text x="60" y="74" textAnchor="middle" fontSize="10" className="fill-slate-500">Roles</text>
      </svg>
      <ul className="min-w-[150px] flex-1 space-y-1 text-sm">
        {parts.map((part, index) => <li key={part.label} className="flex items-center justify-between gap-2"><span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: PALETTE[index % PALETTE.length] }} aria-hidden="true" />{part.label}</span><span className="font-semibold">{part.value}</span></li>)}
      </ul>
      {total === 0 && <p className="w-full text-xs text-slate-500">No roles assigned yet.</p>}
    </div>
  );
};

export const StaffRolesSection: React.FC = () => {
  const [tab, setTab] = useState<Tab>('directory');
  const [inviting, setInviting] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [filters, setFilters] = useState<DirectoryFilters>({ ...DEFAULT_DIRECTORY_FILTERS });
  const [openId, setOpenId] = useState<string | null>(null);
  const overview = useWorkspaceResource<Overview>('/api/center/staff/overview');
  const changed = useCallback((text?: string) => { setRefreshKey((value) => value + 1); overview.reload(); if (text) setNotice({ ok: true, text }); }, [overview]);
  const onFilters = useCallback((patch: Partial<DirectoryFilters>) => setFilters((current) => ({ ...current, ...patch })), []);
  const o = overview.state.status === 'success' ? overview.state.data : null;
  const lookup: Lookup = { departments: o?.departments ?? [], customRoles: o?.customRoles ?? [] };
  const exportCsv = async () => {
    setNotice(null);
    try { const response = await fetch('/api/center/staff/export', { credentials: 'same-origin' }); if (!response.ok) throw new Error(); saveFile(await response.blob(), 'staff-list.csv'); setNotice({ ok: true, text: 'Staff list downloaded (mobile numbers masked). The download is recorded.' }); overview.reload(); } catch { setNotice({ ok: false, text: 'The staff list could not be downloaded.' }); }
  };
  const roleParts = (o?.roleSummary ?? []).map((role) => ({ label: role.kind === 'template' ? TEMPLATE_ROLE_LABEL[role.key as TemplateRole] : `${role.name} (custom)`, value: role.members }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-sm text-slate-600">Manage organisation staff, invitations, roles, permissions and departments.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => changed()} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-700"><RefreshCw className="h-4 w-4" aria-hidden="true" />Refresh</button>
          <button type="button" onClick={() => void exportCsv()} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-700"><Download className="h-4 w-4" aria-hidden="true" />Export CSV</button>
          <button type="button" onClick={() => { setInviting(true); setNotice(null); }} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-2 text-sm font-bold text-white"><UserPlus className="h-4 w-4" aria-hidden="true" />Invite Staff</button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6" aria-live="polite">
        <Stat label="Total staff" value={o?.stats.total} tone="bg-blue-50 text-blue-700" icon={<Users className="h-5 w-5" />} />
        <Stat label="Active staff" value={o?.stats.active} tone="bg-emerald-50 text-emerald-700" icon={<UserCheck className="h-5 w-5" />} />
        <Stat label="Pending invitations" value={o?.stats.pendingInvitations} tone="bg-amber-50 text-amber-700" icon={<Mail className="h-5 w-5" />} />
        <Stat label="Expired invitations" value={o?.stats.expiredInvitations} tone="bg-rose-50 text-rose-700" icon={<Timer className="h-5 w-5" />} />
        <Stat label="Suspended staff" value={o?.stats.suspended} tone="bg-slate-100 text-slate-700" icon={<PauseCircle className="h-5 w-5" />} />
        <Stat label="Staff roles" value={o?.stats.roles} tone="bg-violet-50 text-violet-700" icon={<Layers className="h-5 w-5" />} />
      </div>
      {overview.state.status === 'error' && <ErrorBox message={`Staff figures could not be loaded: ${overview.state.message}`} onRetry={overview.reload} />}
      {o && o.stats.total > 0 && o.stats.active === 0 && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">No staff account is active yet: after accepting, members must verify their mobile, which is not available until an SMS provider is approved, and then be activated by ELTNOY.</p>}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-4">
          {inviting && <InvitePanel lookup={lookup} onCancel={() => setInviting(false)} onDone={(text) => { setInviting(false); changed(text); }} />}
          {notice && <p role={notice.ok ? 'status' : 'alert'} className={`rounded-xl border p-3 text-sm ${notice.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-rose-200 bg-rose-50 text-rose-900'}`}>{notice.text}</p>}
          <div role="tablist" aria-label="Staff and roles sections" className="flex gap-1 overflow-x-auto border-b border-slate-200">
            {([['directory', 'Staff Directory'], ['invitations', 'Invitations'], ['roles', 'Roles & Permissions'], ['departments', 'Departments'], ['activity', 'Activity']] as const).map(([key, label]) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={`shrink-0 border-b-2 px-4 py-2.5 text-sm font-semibold ${tab === key ? 'border-brand-600 text-brand-800' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>{label}</button>
            ))}
          </div>
          {tab === 'directory' && <StaffDirectory filters={filters} onFilters={onFilters} lookup={lookup} refreshKey={refreshKey} onChanged={(text) => changed(text)} openId={openId} onOpen={setOpenId} />}
          {tab === 'invitations' && <InvitationsTab refreshKey={refreshKey} onChanged={(text) => changed(text)} />}
          {tab === 'roles' && <RolesTab refreshKey={refreshKey} onChanged={(text) => changed(text)} />}
          {tab === 'departments' && <DepartmentsTab refreshKey={refreshKey} lookup={lookup} onChanged={(text) => changed(text)} />}
          {tab === 'activity' && <ActivityTab refreshKey={refreshKey} />}

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="Role and permission overview">
              <h3 className="text-base font-extrabold text-eltnoy-navy-800">Role &amp; Permission Overview</h3>
              <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {([['Total roles', o?.permissions.roles], ['Total permissions', o?.permissions.total], ['Assigned users', o?.permissions.assignedUsers], ['Custom roles', o?.permissions.customRoles]] as const).map(([term, value]) => <div key={term} className="rounded-xl bg-slate-50 p-3 text-center"><dd className="text-xl font-black text-slate-900">{value ?? '—'}</dd><dt className="text-xs text-slate-500">{term}</dt></div>)}
              </dl>
            </section>
            <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="System access control">
              <h3 className="text-base font-extrabold text-eltnoy-navy-800">System Access Control</h3>
              {!o ? <p className="mt-2 text-xs text-slate-500">Loading…</p> : <ul className="mt-2 space-y-1.5 text-sm">{o.accessControl.map((item) => <li key={item.key} className="flex gap-2">{item.ok ? <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-brand-600" aria-hidden="true" /> : <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />}<span className={item.ok ? 'text-slate-800' : 'text-amber-900'}>{item.text}<span className="sr-only">{item.ok ? ' (in place)' : ' (not yet in effect)'}</span></span></li>)}</ul>}
            </section>
          </div>
        </div>

        <aside className="space-y-4" aria-label="Staff quick panels">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="Role summary">
            <h3 className="text-base font-extrabold text-eltnoy-navy-800">Role Summary</h3>
            <div className="mt-2">{o ? <RoleDonut parts={roleParts} roles={o.stats.roles} /> : <p className="text-xs text-slate-500">Loading…</p>}</div>
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="Recent activity">
            <div className="flex items-center justify-between"><h3 className="text-base font-extrabold text-eltnoy-navy-800">Recent Activity</h3><button type="button" onClick={() => setTab('activity')} className="text-xs font-bold text-brand-700 underline">View all</button></div>
            {!o ? <p className="mt-2 text-xs text-slate-500">Loading…</p> : o.activity.length === 0 ? <p className="mt-2 text-xs text-slate-500">No activity yet.</p> : <ul className="mt-2 space-y-2">{o.activity.map((event) => <li key={event.id} className="text-sm"><p className="font-semibold text-slate-800">{actionLabel(event.action)}{event.target_name ? ` · ${event.target_name}` : ''}</p>{eventDetail(event) && <p className="text-xs text-slate-600">{eventDetail(event)}</p>}<p className="text-[11px] text-slate-500">{indianDateTime(event.occurred_at)}</p></li>)}</ul>}
          </section>
        </aside>
      </div>
    </div>
  );
};
