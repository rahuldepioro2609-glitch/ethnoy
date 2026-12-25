// SM-1: Super Admin tab — Platform Staff management, Official ELTNOY Staff ID Cards & Organization Staff activation (Q115).
// Every action is authorized by the server (Super Admin only); this panel never decides access.
import React, { useCallback, useEffect, useState } from 'react';
import { ApiError, apiRequest } from '../../api';
import { generateQrSvgMarkup } from '../../utils/qrCode';
import { Button, Card, Checkbox, DataTable, EmptyState, ErrorState, LoadingState, SelectField, StatusBadge, TextField } from '../ui';
import { LiveMetricStrip } from '../admin/LiveMetricStrip';

interface Account {
  id: string; staffId: string; displayName: string; status: 'active' | 'deactivated'; mustChangePassword: boolean;
  department: { id: string; name: string } | null; roles: Array<{ id: string; name: string }>; permissions: string[]; createdAt: string;
}
interface StaffCardProfile {
  accountId: string;
  designation: string;
  contactEmail: string;
  contactPhone: string;
  joiningDate: string;
  photoDataUrl: string;
  updatedAt?: string;
}
interface Department { id: string; name: string }
interface Role { id: string; name: string; description: string; permissions: string[] }
interface AuditEvent { id: string; occurredAt: string; actorKind: string; action: string; targetAccountId: string | null }
interface OrgMember { id: string; organizationName: string; organizationLoginId: string; staffId: string; displayName: string; accepted: boolean; verified: boolean }

const MAX_STAFF_PHOTO_BYTES = 200 * 1024;
const errorText = (error: unknown) => (error instanceof Error ? error.message : 'The request could not be completed.');

const staffVerifyPath = (staffId: string) =>
  `/verify-staff?id=${encodeURIComponent(staffId.trim().toUpperCase())}`;

const staffVerifyUrl = (staffId: string) => {
  if (typeof window === 'undefined') return staffVerifyPath(staffId);
  const publicOrigin = window.location.origin
    .replace(/\/\/admin\./i, '//')
    .replace(/\.in$/i, '.com');
  return `${publicOrigin}${staffVerifyPath(staffId)}`;
};

const readPhotoDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    if (!/^image\/(jpeg|jpg|png|webp)$/i.test(file.type)) {
      reject(new Error('Staff photo must be a JPG, PNG, or WebP image.'));
      return;
    }
    if (file.size > MAX_STAFF_PHOTO_BYTES) {
      reject(new Error(`Staff photo must be 200 KB or smaller (selected file is ${Math.ceil(file.size / 1024)} KB).`));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected photo file.'));
    reader.readAsDataURL(file);
  });

export const PlatformStaffAdminPanel: React.FC = () => {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [profiles, setProfiles] = useState<Record<string, StaffCardProfile>>({});
  const [departments, setDepartments] = useState<Department[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [catalogueSize, setCatalogueSize] = useState(0);
  const [audit, setAudit] = useState<AuditEvent[]>([]);
  const [orgMembers, setOrgMembers] = useState<OrgMember[]>([]);
  const [orgVerificationReason, setOrgVerificationReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [notInstalled, setNotInstalled] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [form, setForm] = useState({
    staffId: '',
    displayName: '',
    initialPassword: '',
    departmentId: '',
    designation: '',
    contactEmail: '',
    contactPhone: '',
    joiningDate: new Date().toISOString().slice(0, 10),
    photoDataUrl: '',
  });
  const [departmentName, setDepartmentName] = useState('');
  const [roleForm, setRoleForm] = useState({ name: '', description: '' });
  const [editing, setEditing] = useState<{ id: string; departmentId: string; roleIds: string[] } | null>(null);
  const [editingProfile, setEditingProfile] = useState<StaffCardProfile | null>(null);
  const [previewCardAccount, setPreviewCardAccount] = useState<Account | null>(null);
  const [deactivating, setDeactivating] = useState<{ id: string; reason: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [accountData, profileData, departmentData, roleData, auditData, orgData] = await Promise.all([
        apiRequest<{ accounts: Account[] }>('/api/admin/platform-staff'),
        apiRequest<{ profiles: Record<string, StaffCardProfile> }>('/api/admin/platform-staff/profiles').catch(() => ({ profiles: {} })),
        apiRequest<{ departments: Department[] }>('/api/admin/platform-staff/departments'),
        apiRequest<{ roles: Role[]; permissionCatalogue: unknown[] }>('/api/admin/platform-staff/roles'),
        apiRequest<{ events: AuditEvent[] }>('/api/admin/platform-staff/audit'),
        apiRequest<{ members: OrgMember[]; verification: { reason: string } }>('/api/admin/organization-staff'),
      ]);
      setAccounts(accountData.accounts);
      setProfiles(profileData.profiles || {});
      setDepartments(departmentData.departments);
      setRoles(roleData.roles);
      setCatalogueSize(roleData.permissionCatalogue.length);
      setAudit(auditData.events.slice(0, 50));
      setOrgMembers(orgData.members);
      setOrgVerificationReason(orgData.verification.reason);
      setNotInstalled(false);
    } catch (error) {
      if (error instanceof ApiError && error.status === 503) setNotInstalled(true);
      else setLoadError(errorText(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const act = async (work: () => Promise<unknown>, success: string) => {
    setBusy(true);
    setNotice(null);
    try {
      await work();
      setNotice(success);
      await load();
    } catch (error) {
      setNotice(errorText(error));
    } finally {
      setBusy(false);
    }
  };

  const handlePrintStaffIdCard = (account: Account) => {
    const profile = profiles[account.id];
    const verifyUrl = staffVerifyUrl(account.staffId);
    const qrSvg = generateQrSvgMarkup(verifyUrl, 3);
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const win = window.open('', '_blank', 'width=520,height=720');
    if (!win) {
      setNotice('Please allow pop-ups in your browser to print the Staff ID Card.');
      return;
    }
    const initials = account.displayName.trim().slice(0, 2).toUpperCase() || 'EL';
    const photoHtml = profile?.photoDataUrl
      ? `<img src="${esc(profile.photoDataUrl)}" alt="${esc(account.displayName)}" style="width:92px;height:92px;border-radius:14px;object-fit:cover;border:3px solid #7C3AED;" />`
      : `<div style="width:92px;height:92px;border-radius:14px;background:#EDE9FE;color:#4C1D95;display:grid;place-items:center;font-size:28px;font-weight:900;border:3px solid #7C3AED;">${esc(initials)}</div>`;

    win.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>ELTNOY Staff ID Card - ${esc(account.staffId)}</title>
  <style>
    body { margin: 0; padding: 24px; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #F1F5F9; display: flex; justify-content: center; }
    .card { width: 350px; background: #FFFFFF; border-radius: 20px; overflow: hidden; border: 2px solid #4C1D95; box-shadow: 0 12px 32px rgba(15,23,42,0.16); }
    .hdr { background: linear-gradient(135deg, #1E1046, #5B21B6); color: #fff; padding: 16px 18px; text-align: center; }
    .hdr h1 { margin: 0; font-size: 16px; letter-spacing: 0.06em; }
    .hdr p { margin: 3px 0 0; font-size: 10px; opacity: 0.9; text-transform: uppercase; letter-spacing: 0.12em; }
    .body { padding: 18px; text-align: center; }
    .name { margin: 12px 0 2px; font-size: 18px; font-weight: 800; color: #0F172A; }
    .desig { margin: 0; font-size: 12px; font-weight: 700; color: #5B21B6; }
    .id-pill { display: inline-block; margin-top: 8px; padding: 4px 12px; border-radius: 999px; background: #EDE9FE; color: #4C1D95; font-family: monospace; font-size: 13px; font-weight: 800; }
    .grid { margin-top: 14px; text-align: left; font-size: 11px; border-top: 1px solid #E2E8F0; padding-top: 12px; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .lbl { font-size: 9px; text-transform: uppercase; color: #64748B; font-weight: 700; }
    .val { font-size: 11px; color: #0F172A; font-weight: 700; word-break: break-word; }
    .qr-wrap { margin-top: 14px; padding-top: 12px; border-top: 1px dashed #CBD5E1; display: flex; align-items: center; gap: 12px; text-align: left; }
    .qr-box { width: 78px; height: 78px; flex-shrink: 0; }
    .qr-box svg { width: 78px; height: 78px; display: block; }
    .ftr { background: #F8FAFC; padding: 10px 16px; font-size: 10px; color: #475569; text-align: center; border-top: 1px solid #E2E8F0; }
    @media print { body { background: #fff; padding: 0; } .card { box-shadow: none; } }
  </style>
</head>
<body>
  <div class="card">
    <div class="hdr">
      <h1>ELTNOY TECHNOLOGY PVT. LTD.</h1>
      <p>Official Staff Identity Card</p>
    </div>
    <div class="body">
      <div style="display:flex;justify-content:center;">${photoHtml}</div>
      <div class="name">${esc(account.displayName)}</div>
      <div class="desig">${esc(profile?.designation || account.roles.map((r) => r.name).join(', ') || 'Official Staff')}</div>
      <div class="id-pill">${esc(account.staffId)}</div>
      <div class="grid">
        <div><div class="lbl">Department</div><div class="val">${esc(account.department?.name || 'ELTNOY Operations')}</div></div>
        <div><div class="lbl">Status</div><div class="val">${esc(account.status === 'active' ? 'ACTIVE VERIFIED' : 'DEACTIVATED')}</div></div>
        <div><div class="lbl">Joining Date</div><div class="val">${esc(profile?.joiningDate || account.createdAt.slice(0, 10))}</div></div>
        <div><div class="lbl">Phone</div><div class="val">${esc(profile?.contactPhone || '—')}</div></div>
        <div style="grid-column:span 2;"><div class="lbl">Official Email</div><div class="val">${esc(profile?.contactEmail || '—')}</div></div>
      </div>
      <div class="qr-wrap">
        <div class="qr-box">${qrSvg}</div>
        <div>
          <div style="font-size:11px;font-weight:800;color:#0F172A;">Scan to Verify Online</div>
          <div style="font-size:10px;color:#475569;margin-top:2px;">Verify this Staff ID live on ELTNOY official portal:</div>
          <div style="font-size:9px;font-family:monospace;color:#5B21B6;margin-top:3px;word-break:break-all;">${esc(verifyUrl)}</div>
        </div>
      </div>
    </div>
    <div class="ftr">Authorized by ELTNOY Super Admin · Property of ELTNOY Technology Pvt. Ltd.</div>
  </div>
  <script>window.onload = function () { window.print(); };</script>
</body>
</html>`);
    win.document.close();
  };

  if (loading) return <LoadingState label="Loading staff management…" />;
  if (notInstalled) {
    return (
      <EmptyState
        title="Staff management is not installed yet"
        description="The reviewed staff migrations have not been applied to this database. Nothing can be created until they are approved and applied."
      />
    );
  }
  if (loadError) return <ErrorState description={loadError} onRetry={() => void load()} />;

  return (
    <div className="space-y-6">
      <Card
        title="Platform Staff & Official ELTNOY Staff IDs"
        description="Create main-website ELTNOY Staff IDs with designation, contact details, photo (max 200 KB), and online QR verification at /verify-staff."
      >
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
          <li>Permissions: {catalogueSize === 0 ? 'none can be granted yet. The permission catalogue (D-08) is awaiting approval, so roles are named groups only.' : `${catalogueSize} catalogue permissions available.`}</li>
          <li>Every Staff ID created here is immediately searchable and verifiable online at <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold">/verify-staff</code>.</li>
          <li>Deactivation is immediate, ends every session, and marks the online Staff ID record as Deactivated.</li>
        </ul>
        {notice && <p role="status" className="mt-4 rounded-lg bg-slate-100 p-3 text-sm text-slate-800">{notice}</p>}
      </Card>

      <LiveMetricStrip items={[
        { label: 'Staff accounts', value: accounts.length },
        { label: 'Active staff', value: accounts.filter((account) => account.status === 'active').length },
        { label: 'Deactivated staff', value: accounts.filter((account) => account.status === 'deactivated').length },
        { label: 'Configured roles', value: roles.length },
      ]} />

      <Card
        title="Create Official Staff ID & Account"
        headingLevel={3}
        description="Creates the staff login account and saves their online Staff ID Card record (photo max 200 KB). Give the initial password securely."
      >
        <form
          className="grid gap-4 md:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            const submittedStaffId = form.staffId.trim().toUpperCase();
            const profilePayload = {
              designation: form.designation.trim(),
              contactEmail: form.contactEmail.trim(),
              contactPhone: form.contactPhone.trim(),
              joiningDate: form.joiningDate.trim(),
              photoDataUrl: form.photoDataUrl,
            };
            const hasProfileDetails = Boolean(
              profilePayload.designation
              || profilePayload.contactEmail
              || profilePayload.contactPhone
              || profilePayload.joiningDate
              || profilePayload.photoDataUrl,
            );
            void act(async () => {
              const created = await apiRequest<{ account?: { id?: string } }>('/api/admin/platform-staff', {
                method: 'POST',
                body: JSON.stringify({
                  staffId: submittedStaffId,
                  displayName: form.displayName.trim(),
                  initialPassword: form.initialPassword,
                  departmentId: form.departmentId || null,
                }),
              });
              let createdId = created?.account?.id;
              if (!createdId && hasProfileDetails) {
                const refreshed = await apiRequest<{ accounts: Account[] }>('/api/admin/platform-staff');
                createdId = refreshed.accounts.find((a) => a.staffId.toUpperCase() === submittedStaffId)?.id;
              }
              if (createdId && hasProfileDetails) {
                await apiRequest(`/api/admin/platform-staff/${encodeURIComponent(createdId)}/profile`, {
                  method: 'PATCH',
                  body: JSON.stringify(profilePayload),
                });
              }
              setForm({
                staffId: '',
                displayName: '',
                initialPassword: '',
                departmentId: '',
                designation: '',
                contactEmail: '',
                contactPhone: '',
                joiningDate: new Date().toISOString().slice(0, 10),
                photoDataUrl: '',
              });
            }, `Staff ID ${submittedStaffId} created and live for online verification.`);
          }}
        >
          <TextField label="Staff ID" required value={form.staffId} onChange={(e) => setForm({ ...form, staffId: e.target.value })} hint="e.g. ELT-STF-001 (4–50 letters, digits, dots, underscores or hyphens)." autoComplete="off" />
          <TextField label="Full name" required value={form.displayName} onChange={(e) => setForm({ ...form, displayName: e.target.value })} autoComplete="off" />
          <TextField label="Initial password" required type="password" value={form.initialPassword} onChange={(e) => setForm({ ...form, initialPassword: e.target.value })} hint="At least 12 characters." autoComplete="new-password" />
          <SelectField label="Department" value={form.departmentId} onChange={(e) => setForm({ ...form, departmentId: e.target.value })} placeholder="No department" options={departments.map((d) => ({ value: d.id, label: d.name }))} />
          <TextField label="Designation" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} hint="e.g. Regional Coordinator, Support Officer" autoComplete="off" />
          <TextField label="Official Phone" value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} autoComplete="off" />
          <TextField label="Official Email" type="email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} autoComplete="off" />
          <TextField label="Joining Date" type="date" value={form.joiningDate} onChange={(e) => setForm({ ...form, joiningDate: e.target.value })} />
          <div className="md:col-span-2 space-y-2">
            <label className="block text-sm font-semibold text-slate-700">Staff Passport Photo (JPG / PNG / WebP, max 200 KB)</label>
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  void readPhotoDataUrl(file)
                    .then((dataUrl) => {
                      setForm((prev) => ({ ...prev, photoDataUrl: dataUrl }));
                      setNotice(null);
                    })
                    .catch((err: unknown) => setNotice(errorText(err)));
                }}
                className="block text-xs text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-violet-50 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-violet-700 hover:file:bg-violet-100"
              />
              {form.photoDataUrl && (
                <div className="flex items-center gap-2">
                  <img src={form.photoDataUrl} alt="Staff preview" className="h-12 w-12 rounded-lg border border-slate-200 object-cover" />
                  <Button type="button" size="sm" variant="ghost" onClick={() => setForm((prev) => ({ ...prev, photoDataUrl: '' }))}>Remove</Button>
                </div>
              )}
            </div>
          </div>
          <div className="md:col-span-2"><Button type="submit" loading={busy}>Create Staff ID &amp; Account</Button></div>
        </form>
      </Card>

      <Card title="Staff accounts & Online ID Cards" headingLevel={3}>
        <DataTable
          caption="Platform staff accounts"
          captionHidden
          rows={accounts}
          rowKey={(row) => row.id}
          emptyTitle="No staff accounts yet"
          columns={[
            { key: 'staffId', header: 'Staff ID', isRowHeader: true, render: (row) => <span className="font-mono font-semibold">{row.staffId}</span> },
            {
              key: 'name',
              header: 'Name & Designation',
              render: (row) => {
                const p = profiles[row.id];
                return (
                  <div className="flex items-center gap-2.5">
                    {p?.photoDataUrl ? (
                      <img src={p.photoDataUrl} alt={row.displayName} className="h-8 w-8 rounded-full border border-slate-200 object-cover shrink-0" />
                    ) : (
                      <span className="grid h-8 w-8 place-items-center rounded-full bg-violet-100 text-xs font-bold text-violet-800 shrink-0">
                        {row.displayName.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <div>
                      <div className="font-semibold text-slate-900">{row.displayName}</div>
                      {p?.designation && <div className="text-xs text-slate-500">{p.designation}</div>}
                    </div>
                  </div>
                );
              },
            },
            { key: 'department', header: 'Department', render: (row) => row.department?.name ?? '—' },
            { key: 'roles', header: 'Roles', render: (row) => (row.roles.length ? row.roles.map((r) => r.name).join(', ') : '—') },
            { key: 'status', header: 'Status', render: (row) => <StatusBadge status={row.status === 'active' ? 'approved' : 'rejected'} label={row.status === 'active' ? (row.mustChangePassword ? 'Active (initial password)' : 'Active') : 'Deactivated'} /> },
            {
              key: 'actions',
              header: 'Actions',
              render: (row) => (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" onClick={() => setPreviewCardAccount(row)}>ID Card</Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const existing = profiles[row.id];
                      setEditingProfile({
                        accountId: row.id,
                        designation: existing?.designation ?? '',
                        contactEmail: existing?.contactEmail ?? '',
                        contactPhone: existing?.contactPhone ?? '',
                        joiningDate: existing?.joiningDate ?? row.createdAt.slice(0, 10),
                        photoDataUrl: existing?.photoDataUrl ?? '',
                      });
                    }}
                  >
                    Edit ID Info
                  </Button>
                  {row.status === 'active' && (
                    <>
                      <Button size="sm" variant="secondary" onClick={() => setEditing({ id: row.id, departmentId: row.department?.id ?? '', roleIds: row.roles.map((r) => r.id) })}>Assignment</Button>
                      <Button size="sm" variant="danger" onClick={() => setDeactivating({ id: row.id, reason: '' })}>Deactivate</Button>
                    </>
                  )}
                </div>
              ),
            },
          ]}
        />

        {editingProfile && (
          <form
            className="mt-4 grid gap-3 rounded-lg border border-violet-200 bg-violet-50/40 p-4 md:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              void act(async () => {
                await apiRequest(`/api/admin/platform-staff/${encodeURIComponent(editingProfile.accountId)}/profile`, {
                  method: 'PATCH',
                  body: JSON.stringify({
                    designation: editingProfile.designation,
                    contactEmail: editingProfile.contactEmail,
                    contactPhone: editingProfile.contactPhone,
                    joiningDate: editingProfile.joiningDate,
                    photoDataUrl: editingProfile.photoDataUrl,
                  }),
                });
                setEditingProfile(null);
              }, 'Staff ID Card details updated.');
            }}
          >
            <div className="md:col-span-2">
              <p className="text-sm font-bold text-slate-900">
                Edit Staff ID Card Profile ({accounts.find((a) => a.id === editingProfile.accountId)?.staffId})
              </p>
            </div>
            <TextField label="Designation" value={editingProfile.designation} onChange={(e) => setEditingProfile({ ...editingProfile, designation: e.target.value })} />
            <TextField label="Official Phone" value={editingProfile.contactPhone} onChange={(e) => setEditingProfile({ ...editingProfile, contactPhone: e.target.value })} />
            <TextField label="Official Email" type="email" value={editingProfile.contactEmail} onChange={(e) => setEditingProfile({ ...editingProfile, contactEmail: e.target.value })} />
            <TextField label="Joining Date" type="date" value={editingProfile.joiningDate} onChange={(e) => setEditingProfile({ ...editingProfile, joiningDate: e.target.value })} />
            <div className="md:col-span-2 flex flex-wrap items-center gap-3">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  void readPhotoDataUrl(file)
                    .then((dataUrl) => setEditingProfile((prev) => (prev ? { ...prev, photoDataUrl: dataUrl } : prev)))
                    .catch((err: unknown) => setNotice(errorText(err)));
                }}
                className="block text-xs text-slate-600"
              />
              {editingProfile.photoDataUrl && (
                <img src={editingProfile.photoDataUrl} alt="Staff" className="h-12 w-12 rounded-lg border border-slate-200 object-cover" />
              )}
            </div>
            <div className="md:col-span-2 flex gap-2">
              <Button type="submit" size="sm" loading={busy}>Save ID Card Profile</Button>
              <Button type="button" size="sm" variant="ghost" onClick={() => setEditingProfile(null)}>Cancel</Button>
            </div>
          </form>
        )}

        {previewCardAccount && (() => {
          const p = profiles[previewCardAccount.id];
          const verifyUrl = staffVerifyUrl(previewCardAccount.staffId);
          const qrMarkup = generateQrSvgMarkup(verifyUrl, 3);
          return (
            <div className="mt-4 rounded-xl border-2 border-violet-300 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 mb-4">
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Official ELTNOY Staff ID Card — {previewCardAccount.staffId}</h4>
                  <p className="text-xs text-slate-500">Live online record: <a href={verifyUrl} target="_blank" rel="noopener noreferrer" className="font-mono text-violet-700 underline">{verifyUrl}</a></p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={() => handlePrintStaffIdCard(previewCardAccount)}>Print ID Card</Button>
                  <Button size="sm" variant="ghost" onClick={() => setPreviewCardAccount(null)}>Close</Button>
                </div>
              </div>
              <div className="mx-auto max-w-sm overflow-hidden rounded-2xl border-2 border-violet-800 bg-white shadow">
                <div className="bg-gradient-to-r from-[#1E1046] to-[#5B21B6] px-4 py-3 text-center text-white">
                  <p className="text-sm font-extrabold tracking-wide">ELTNOY TECHNOLOGY PVT. LTD.</p>
                  <p className="text-[10px] uppercase tracking-widest text-violet-200">Official Staff Identity Card</p>
                </div>
                <div className="p-4 text-center">
                  {p?.photoDataUrl ? (
                    <img src={p.photoDataUrl} alt={previewCardAccount.displayName} className="mx-auto h-24 w-24 rounded-xl border-2 border-violet-600 object-cover" />
                  ) : (
                    <div className="mx-auto grid h-24 w-24 place-items-center rounded-xl border-2 border-violet-600 bg-violet-100 text-2xl font-black text-violet-900">
                      {previewCardAccount.displayName.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <p className="mt-3 text-lg font-extrabold text-slate-900">{previewCardAccount.displayName}</p>
                  <p className="text-xs font-bold text-violet-700">{p?.designation || previewCardAccount.roles.map((r) => r.name).join(', ') || 'Official Staff'}</p>
                  <span className="mt-2 inline-block rounded-full bg-violet-100 px-3 py-1 font-mono text-xs font-extrabold text-violet-900">
                    {previewCardAccount.staffId}
                  </span>
                  <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-left text-xs">
                    <div><span className="block text-[10px] uppercase text-slate-400">Department</span><strong className="text-slate-800">{previewCardAccount.department?.name || 'ELTNOY Operations'}</strong></div>
                    <div><span className="block text-[10px] uppercase text-slate-400">Status</span><strong className={previewCardAccount.status === 'active' ? 'text-emerald-700' : 'text-rose-700'}>{previewCardAccount.status === 'active' ? 'Active Verified' : 'Deactivated'}</strong></div>
                    <div><span className="block text-[10px] uppercase text-slate-400">Joining Date</span><strong className="text-slate-800">{p?.joiningDate || previewCardAccount.createdAt.slice(0, 10)}</strong></div>
                    <div><span className="block text-[10px] uppercase text-slate-400">Phone</span><strong className="text-slate-800">{p?.contactPhone || '—'}</strong></div>
                    <div className="col-span-2"><span className="block text-[10px] uppercase text-slate-400">Official Email</span><strong className="text-slate-800 break-all">{p?.contactEmail || '—'}</strong></div>
                  </div>
                  <div className="mt-4 flex items-center gap-3 border-t border-dashed border-slate-200 pt-3 text-left">
                    <div className="h-16 w-16 shrink-0" dangerouslySetInnerHTML={{ __html: qrMarkup }} />
                    <div className="text-[11px] text-slate-600">
                      <p className="font-bold text-slate-900">Scan to Verify Online</p>
                      <p className="mt-0.5 break-all font-mono text-[10px] text-violet-700">{verifyUrl}</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}

        {editing && (
          <form
            className="mt-4 space-y-3 rounded-lg border border-slate-200 p-4"
            onSubmit={(event) => {
              event.preventDefault();
              void act(async () => {
                await apiRequest(`/api/admin/platform-staff/${encodeURIComponent(editing.id)}/assignment`, { method: 'PUT', body: JSON.stringify({ departmentId: editing.departmentId || null, roleIds: editing.roleIds }) });
                setEditing(null);
              }, 'Assignment saved.');
            }}
          >
            <SelectField label="Department" value={editing.departmentId} onChange={(e) => setEditing({ ...editing, departmentId: e.target.value })} placeholder="No department" options={departments.map((d) => ({ value: d.id, label: d.name }))} />
            <fieldset className="space-y-2">
              <legend className="text-sm font-semibold">Roles</legend>
              {roles.length === 0 && <p className="text-sm text-slate-500">No roles yet. Create one below.</p>}
              {roles.map((role) => (
                <Checkbox key={role.id} label={role.name} checked={editing.roleIds.includes(role.id)} onChange={(e) => setEditing({ ...editing, roleIds: e.target.checked ? [...editing.roleIds, role.id] : editing.roleIds.filter((id) => id !== role.id) })} />
              ))}
            </fieldset>
            <div className="flex gap-2"><Button type="submit" size="sm" loading={busy}>Save assignment</Button><Button type="button" size="sm" variant="ghost" onClick={() => setEditing(null)}>Cancel</Button></div>
          </form>
        )}
        {deactivating && (
          <form
            className="mt-4 space-y-3 rounded-lg border border-red-200 bg-red-50 p-4"
            onSubmit={(event) => {
              event.preventDefault();
              void act(async () => {
                await apiRequest(`/api/admin/platform-staff/${encodeURIComponent(deactivating.id)}/deactivate`, { method: 'POST', body: JSON.stringify({ reason: deactivating.reason }) });
                setDeactivating(null);
              }, 'Account deactivated. All of its sessions have ended.');
            }}
          >
            <TextField label="Reason for deactivation" required value={deactivating.reason} onChange={(e) => setDeactivating({ ...deactivating, reason: e.target.value })} hint="At least 10 characters. Recorded in the audit log." />
            <p className="text-xs text-red-900">Deactivation cannot be undone from the portal: reactivation is not available.</p>
            <div className="flex gap-2"><Button type="submit" size="sm" variant="danger" loading={busy}>Deactivate account</Button><Button type="button" size="sm" variant="ghost" onClick={() => setDeactivating(null)}>Cancel</Button></div>
          </form>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Departments" headingLevel={3}>
          <ul className="mb-4 space-y-1 text-sm">{departments.length ? departments.map((d) => <li key={d.id}>{d.name}</li>) : <li className="text-slate-500">No departments yet.</li>}</ul>
          <form className="flex items-end gap-2" onSubmit={(event) => { event.preventDefault(); void act(async () => { await apiRequest('/api/admin/platform-staff/departments', { method: 'POST', body: JSON.stringify({ name: departmentName }) }); setDepartmentName(''); }, 'Department created.'); }}>
            <TextField label="New department" required value={departmentName} onChange={(e) => setDepartmentName(e.target.value)} />
            <Button type="submit" size="sm" loading={busy}>Add</Button>
          </form>
        </Card>
        <Card title="Roles" headingLevel={3} description="Named groups only until the permission catalogue (D-08) is approved.">
          <ul className="mb-4 space-y-1 text-sm">{roles.length ? roles.map((r) => <li key={r.id}><span className="font-semibold">{r.name}</span>{r.description ? ` — ${r.description}` : ''} <span className="text-slate-500">({r.permissions.length} permissions)</span></li>) : <li className="text-slate-500">No roles yet.</li>}</ul>
          <form className="space-y-3" onSubmit={(event) => { event.preventDefault(); void act(async () => { await apiRequest('/api/admin/platform-staff/roles', { method: 'POST', body: JSON.stringify({ name: roleForm.name, description: roleForm.description || undefined }) }); setRoleForm({ name: '', description: '' }); }, 'Role created.'); }}>
            <TextField label="Role name" required value={roleForm.name} onChange={(e) => setRoleForm({ ...roleForm, name: e.target.value })} />
            <TextField label="Description" value={roleForm.description} onChange={(e) => setRoleForm({ ...roleForm, description: e.target.value })} />
            <Button type="submit" size="sm" loading={busy}>Add role</Button>
          </form>
        </Card>
      </div>

      <Card title="Organization Staff awaiting activation" headingLevel={3} description={`Q115: Super Admin activates each verified staff member. ${orgVerificationReason}`}>
        <DataTable
          caption="Organization staff awaiting activation"
          captionHidden
          rows={orgMembers}
          rowKey={(row) => row.id}
          emptyTitle="No invited organization staff"
          columns={[
            { key: 'org', header: 'Organization', isRowHeader: true, render: (row) => `${row.organizationName} (${row.organizationLoginId})` },
            { key: 'staff', header: 'Staff', render: (row) => `${row.displayName} · ${row.staffId}` },
            { key: 'accepted', header: 'Invitation', render: (row) => (row.accepted ? 'Accepted' : 'Not accepted') },
            { key: 'verified', header: 'Verification', render: (row) => <StatusBadge status={row.verified ? 'approved' : 'pending'} label={row.verified ? 'Verified' : 'Not verified'} /> },
            { key: 'action', header: 'Action', render: (row) => <Button size="sm" disabled={!row.verified || busy} title={row.verified ? undefined : 'Activation needs a completed verification'} onClick={() => void act(() => apiRequest(`/api/admin/organization-staff/${encodeURIComponent(row.id)}/activate`, { method: 'POST' }), 'Member activated.')}>Activate</Button> },
          ]}
        />
      </Card>

      <Card title="Recent staff audit events" headingLevel={3} description="Append-only. Visible to Super Admins only (A-12).">
        <DataTable
          caption="Recent platform staff audit events"
          captionHidden
          rows={audit}
          rowKey={(row) => row.id}
          emptyTitle="No events yet"
          columns={[
            { key: 'time', header: 'Time', isRowHeader: true, render: (row) => new Date(row.occurredAt).toLocaleString() },
            { key: 'actor', header: 'Actor', render: (row) => row.actorKind.replace('_', ' ') },
            { key: 'action', header: 'Action', render: (row) => <span className="font-mono text-xs">{row.action}</span> },
            { key: 'target', header: 'Account', render: (row) => accounts.find((a) => a.id === row.targetAccountId)?.staffId ?? '—' },
          ]}
        />
      </Card>
    </div>
  );
};
