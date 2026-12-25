// Institute Workspace → My Institute: approved profile, documents, field-level update requests and their history.
// The approved profile changes only after Super Admin approval; every value here comes from the API.
import React, { useMemo, useRef, useState } from 'react';
import { Building2, CheckCircle2, ClipboardList, FileText, History, Info, PenSquare, Send, ShieldCheck, Upload, UserCheck, X } from 'lucide-react';
import { apiRequest } from '../../../api';
import {
  PROFILE_FIELDS, PROFILE_GROUPS, REQUEST_STATUS_LABEL, fieldByKey, validateChanges, type ProfileGroup, type RequestStatus,
} from '../../../utils/instituteProfile';
import { dateText, dateTimeText, formatBytes, MEDIA_LABEL, extensionFor } from '../../../utils/settingsView';
import { Badge, Empty, ErrorBox, Panel, Skeleton } from '../finance/parts';
import { useWorkspaceResource } from '../useWorkspaceResource';
import { DocumentCard } from '../settings/DocumentCard';
import { openStoredFile, uploadFile, ACCEPT_DOCUMENTS, type SettingsOverview } from '../settings/settingsApi';

interface Profile { instituteId: string; registrationStatus: string; verificationStatus: string; badge: 'verified' | 'pending_verification' | 'rejected' | 'update_pending'; registeredAt: string | null; updatedAt: string | null; values: Record<string, string>; openRequest: { id: string; requestNumber: string | null; status: string } | null }
interface RequestRow { id: string; requestNumber: string | null; legacy: boolean; title: string; fields: string[]; currentValues: Record<string, string>; requestedValues: Record<string, string>; reason: string; status: string; submittedAt: string | null; reviewedAt: string | null; reviewedBy: string | null; rejectionReason: string | null; clarificationMessage: string | null; clarificationResponse: string | null }
interface RequestDetail { request: RequestRow; events: Array<{ id: string; action: string; side: string; message: string; at: string | null }>; documents: Array<{ id: string; mediaType: string; sizeBytes: number; uploadedAt: string | null }> }
type Tab = 'profile' | 'documents' | 'request' | 'history';
type Notify = { ok: (text: string) => void; fail: (error: unknown) => void };

const BADGE: Record<Profile['badge'], [string, 'green' | 'amber' | 'red' | 'blue']> = { verified: ['Verified', 'green'], pending_verification: ['Pending Verification', 'amber'], rejected: ['Rejected', 'red'], update_pending: ['Update Pending', 'blue'] };
export const REQUEST_TONE: Record<string, 'green' | 'amber' | 'red' | 'blue' | 'slate'> = { pending: 'amber', under_review: 'blue', clarification_required: 'amber', approved: 'green', rejected: 'red', withdrawn: 'slate' };
const EVENT_LABEL: Record<string, string> = { submitted: 'Organisation submitted request', under_review: 'Super Admin reviewing', clarification_requested: 'ELTNOY asked for clarification', clarification_responded: 'Organisation responded', document_added: 'Supporting document added', approved: 'Approved — official profile updated', rejected: 'Rejected — profile unchanged', withdrawn: 'Withdrawn by the organisation' };
const input = 'mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';
const errorText = (error: unknown) => (error instanceof Error ? error.message : 'The request could not be completed.');
const shown = (key: string, value: string | undefined) => (value ? (fieldByKey(key)?.inputType === 'date' ? dateText(value) : value) : '');

export const MyInstituteSection: React.FC<{ initialTab?: Tab }> = ({ initialTab = 'profile' }) => {
  const [tab, setTab] = useState<Tab>(initialTab);
  const profile = useWorkspaceResource<{ profile: Profile; uploads: { enabled: boolean; maxBytes: number } }>('/api/center/profile');
  const requests = useWorkspaceResource<{ requests: RequestRow[] }>('/api/center/profile/requests');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const notify: Notify = { ok: (text) => setMessage({ ok: true, text }), fail: (error) => setMessage({ ok: false, text: errorText(error) }) };
  const refresh = () => { profile.reload(); requests.reload(); };
  const p = profile.state.status === 'success' ? profile.state.data : null;
  const list = requests.state.status === 'success' ? requests.state.data.requests : [];
  const tabs: Array<[Tab, string, React.ReactNode]> = [['profile', 'Organisation Profile', <Building2 key="p" className="h-4 w-4" />], ['documents', 'Documents', <FileText key="d" className="h-4 w-4" />], ['request', 'Request Update', <PenSquare key="r" className="h-4 w-4" />], ['history', 'Approval History', <History key="h" className="h-4 w-4" />]];

  return (
    <div className="space-y-4">
      <div role="tablist" aria-label="My Organisation sections" className="flex gap-1 overflow-x-auto rounded-xl border border-brand-100 bg-white p-1">
        {tabs.map(([key, label, icon]) => <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => { setTab(key); setMessage(null); }} className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-bold ${tab === key ? 'bg-gradient-to-r from-brand-800 to-brand-600 text-white shadow-sm' : 'text-slate-600 hover:bg-brand-50'}`}>{icon}{label}</button>)}
      </div>
      {message && <p role={message.ok ? 'status' : 'alert'} className={`rounded-xl border p-3 text-sm ${message.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-rose-200 bg-rose-50 text-rose-900'}`}>{message.text}</p>}
      {profile.state.status === 'loading' && tab !== 'documents' && <Skeleton rows={6} label="Loading profile" />}
      {profile.state.status === 'error' && tab !== 'documents' && <ErrorBox message={`Profile could not be loaded: ${profile.state.message}`} onRetry={profile.reload} />}
      {p && tab === 'profile' && <ProfileTab profile={p.profile} onRequest={() => setTab('request')} />}
      {tab === 'documents' && <DocumentsTab notify={notify} />}
      {p && tab === 'request' && <RequestTab profile={p.profile} uploadsEnabled={p.uploads.enabled} requests={list} notify={notify} onDone={(text) => { notify.ok(text); refresh(); setTab('history'); }} onHistory={() => setTab('history')} />}
      {tab === 'history' && (requests.state.status === 'loading' ? <Skeleton rows={4} label="Loading requests" /> : requests.state.status === 'error' ? <ErrorBox message={requests.state.message} onRetry={requests.reload} /> : <HistoryTab requests={list} uploadsEnabled={p?.uploads.enabled ?? false} notify={notify} onChanged={refresh} />)}
    </div>
  );
};

const ProfileTab: React.FC<{ profile: Profile; onRequest: () => void }> = ({ profile, onRequest }) => {
  const [label, tone] = BADGE[profile.badge];
  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-brand-100 bg-white p-4 shadow-sm">
        <span className="grid h-12 w-12 place-items-center rounded-xl bg-brand-50 text-brand-700" aria-hidden="true"><Building2 className="h-6 w-6" /></span>
        <div className="min-w-0 flex-1"><p className="flex flex-wrap items-center gap-2 text-lg font-extrabold text-eltnoy-navy-800">{profile.values.instituteName || 'Organisation'} <Badge tone={tone}>{label}</Badge></p>
          <p className="text-xs text-slate-600">Organisation ID {profile.instituteId} · Registration {profile.registrationStatus || '—'} · Registered {dateText(profile.registeredAt)}{profile.updatedAt ? ` · Profile updated ${dateTimeText(profile.updatedAt)}` : ''}</p></div>
        <button type="button" onClick={onRequest} disabled={Boolean(profile.openRequest)} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50"><PenSquare className="h-4 w-4" aria-hidden="true" />Request Update</button>
      </section>
      {profile.openRequest && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Request {profile.openRequest.requestNumber ?? ''} is {REQUEST_STATUS_LABEL[profile.openRequest.status as RequestStatus]?.toLowerCase() ?? profile.openRequest.status}. Your official profile below stays unchanged until a Super Admin approves it.</p>}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {PROFILE_GROUPS.map((group) => (
          <Panel key={group.key} title={group.label}>
            <dl className="divide-y divide-slate-100">{PROFILE_FIELDS.filter((f) => f.group === group.key).map((f) => (
              <div key={f.key} className="grid grid-cols-1 gap-0.5 py-1.5 sm:grid-cols-[13rem_1fr]"><dt className="text-xs font-semibold text-slate-500">{f.label}</dt><dd className="break-words text-sm text-slate-900">{shown(f.key, profile.values[f.key]) || <span className="text-slate-400">Not provided</span>}</dd></div>
            ))}</dl>
          </Panel>
        ))}
      </div>
    </div>
  );
};

const DocumentsTab: React.FC<{ notify: Notify }> = ({ notify }) => {
  const overview = useWorkspaceResource<SettingsOverview>('/api/center/settings/overview');
  if (overview.state.status === 'loading') return <Skeleton rows={6} label="Loading documents" />;
  if (overview.state.status === 'error') return <ErrorBox message={`Documents could not be loaded: ${overview.state.message}`} onRetry={overview.reload} />;
  const data = overview.state.data;
  const changed = (text: string) => { notify.ok(text); overview.reload(); };
  return (
    <div className="space-y-4">
      <Panel title="Organisation Documents" description="Uploading a new version sends it to ELTNOY for verification; earlier versions and decisions are kept.">
        {!data.uploads.enabled && <p role="note" className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Uploading is switched off on this server until ELTNOY enables private document storage. Documents already uploaded can still be viewed.</p>}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">{data.documents.map((doc) => <DocumentCard key={doc.category} doc={doc} uploadsEnabled={data.uploads.enabled} replacementEnabled={data.uploads.replacementEnabled} onChanged={changed} onError={(text) => notify.fail(new Error(text))} />)}</div>
      </Panel>
      <Panel title="Identity images" description="Logo, seal / stamp and digital signature (PNG or JPG).">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">{data.identityAssets.map((doc) => <DocumentCard key={doc.category} doc={doc} imagesOnly uploadsEnabled={data.uploads.enabled} replacementEnabled={data.uploads.replacementEnabled} onChanged={changed} onError={(text) => notify.fail(new Error(text))} />)}</div>
      </Panel>
    </div>
  );
};

const RequestTab: React.FC<{ profile: Profile; uploadsEnabled: boolean; requests: RequestRow[]; notify: Notify; onDone: (text: string) => void; onHistory: () => void }> = ({ profile, uploadsEnabled, requests, notify, onDone, onHistory }) => {
  const [group, setGroup] = useState<ProfileGroup | 'documents'>('details');
  const [values, setValues] = useState<Record<string, string>>({});
  const [checked, setChecked] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [touched, setTouched] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const changes = useMemo(() => Object.fromEntries(checked.map((k) => [k, values[k] ?? ''])), [checked, values]);
  const validation = validateChanges(changes, profile.values);
  const issues = [...(validation.ok ? [] : validation.issues), ...(reason.trim().length < 10 ? [{ field: 'reason', message: 'Give a reason of at least 10 characters.' }] : [])];
  const fieldIssue = (key: string) => (validation.ok ? undefined : validation.issues.find((i) => i.field === key)?.message);
  const toggle = (key: string) => setChecked((c) => (c.includes(key) ? c.filter((k) => k !== key) : [...c, key]));
  const reset = () => { setChecked([]); setValues({}); setReason(''); setFile(null); setTouched(false); };
  const submit = async () => {
    setBusy(true);
    try {
      const { request } = await apiRequest<{ request: { id: string; requestNumber: string } }>('/api/center/profile/requests', { method: 'POST', body: JSON.stringify({ changes, reason: reason.trim() }) });
      let note = '';
      if (file) { try { await uploadFile(`/api/center/profile/requests/${encodeURIComponent(request.id)}/documents`, 'POST', file); } catch (e) { note = ` The supporting document was not added: ${errorText(e)}`; } }
      reset(); setConfirming(false);
      onDone(`Request ${request.requestNumber} submitted for Super Admin approval. Your official profile remains unchanged until it is approved.${note}`);
    } catch (e) { setConfirming(false); notify.fail(e); } finally { setBusy(false); }
  };

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <Panel title="Request Profile Update" description="Submit a request to update your organisation details. It will be sent to Super Admin for approval.">
        {profile.openRequest ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p>You already have a request in progress ({profile.openRequest.requestNumber ?? 'earlier request'}, {REQUEST_STATUS_LABEL[profile.openRequest.status as RequestStatus] ?? profile.openRequest.status}). Wait for its decision or withdraw it in Approval History.</p>
            <button type="button" onClick={onHistory} className="mt-2 font-bold underline">Open Approval History</button>
          </div>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); setTouched(true); if (!issues.length) setConfirming(true); }} className="space-y-4" aria-label="Request profile update" noValidate>
            <label className="block text-xs font-bold text-slate-700">Update type *
              <select className={input} value={group} onChange={(e) => { setGroup(e.target.value as ProfileGroup | 'documents'); setChecked([]); }}>
                {PROFILE_GROUPS.map((g) => <option key={g.key} value={g.key}>{g.request}</option>)}
                <option value="documents">Update Organisation Documents</option>
              </select>
            </label>
            {group === 'documents' ? (
              <p className="rounded-lg bg-brand-50 p-3 text-sm text-brand-900">Documents are updated by uploading a new version in the Documents tab. Each new version goes to ELTNOY for verification and earlier versions are kept, so no separate request is needed.</p>
            ) : <>
              <fieldset><legend className="text-xs font-bold text-slate-700">Fields to update *</legend>
                <div className="mt-1 grid grid-cols-1 gap-2 sm:grid-cols-2">{PROFILE_FIELDS.filter((f) => f.group === group).map((f) => <label key={f.key} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={checked.includes(f.key)} onChange={() => toggle(f.key)} />{f.label}</label>)}</div>
              </fieldset>
              {checked.map((key) => { const f = fieldByKey(key)!; const err = touched ? fieldIssue(key) : undefined; return (
                <div key={key} className="rounded-xl border border-brand-100 p-3">
                  <p className="text-xs font-bold text-slate-700">{f.label}</p>
                  <p className="mt-1 text-xs text-slate-500">Current approved value: <span className="font-semibold text-slate-800">{shown(key, profile.values[key]) || 'Not provided'}</span></p>
                  <label className="mt-2 block text-xs font-bold text-brand-800">New value *
                    {f.multiline ? <textarea className={input} rows={2} value={values[key] ?? ''} onChange={(e) => setValues({ ...values, [key]: e.target.value })} aria-invalid={Boolean(err)} />
                      : <input className={input} type={f.inputType ?? 'text'} value={values[key] ?? ''} placeholder={f.placeholder} onChange={(e) => setValues({ ...values, [key]: e.target.value })} aria-invalid={Boolean(err)} />}
                  </label>
                  {err && <p className="mt-1 text-xs text-rose-700">{err}</p>}
                </div>
              ); })}
              <label className="block text-xs font-bold text-slate-700">Reason for update *<textarea className={input} rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
              <div>
                <p className="text-xs font-bold text-slate-700">Supporting document <span className="font-normal text-slate-500">(PDF, JPG, PNG — max 10 MB)</span></p>
                {uploadsEnabled ? (
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    {file && <span className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs"><FileText className="h-4 w-4 text-rose-600" aria-hidden="true" />{MEDIA_LABEL[file.type] ?? 'File'}, {formatBytes(file.size)}<button type="button" aria-label="Remove document" onClick={() => setFile(null)}><X className="h-3.5 w-3.5" aria-hidden="true" /></button></span>}
                    <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1 rounded-lg border border-dashed border-brand-300 px-3 py-2 text-xs font-bold text-brand-800"><Upload className="h-3.5 w-3.5" aria-hidden="true" />Upload Document</button>
                    <input ref={fileRef} type="file" className="sr-only" tabIndex={-1} aria-label="Choose supporting document" accept={ACCEPT_DOCUMENTS} onChange={(e) => { const f = e.target.files?.[0] ?? null; e.target.value = ''; if (f && f.size > 10 * 1024 * 1024) notify.fail(new Error('The document is larger than 10 MB.')); else setFile(f); }} />
                  </div>
                ) : <p className="mt-1 text-xs text-slate-500">Document upload is switched off on this server; explain the change in the reason, or attach the document later when uploads are enabled.</p>}
              </div>
              {touched && issues.length > 0 && <ul role="alert" className="list-disc space-y-0.5 pl-5 text-xs text-rose-800">{[...new Set(issues.map((i) => i.message))].map((m) => <li key={m}>{m}</li>)}</ul>}
              <div className="flex flex-wrap justify-end gap-2">
                <button type="button" onClick={reset} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700">Cancel</button>
                <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-brand-800 to-brand-600 px-4 py-2 text-sm font-bold text-white"><Send className="h-4 w-4" aria-hidden="true" />Submit for Super Admin Approval</button>
              </div>
            </>}
          </form>
        )}
      </Panel>
      <div className="space-y-4">
        <Panel title="Approval Workflow" description="Your request will be reviewed by Super Admin.">
          <ol className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {([['You', 'Submit request', <Building2 key="a" className="h-6 w-6" />], ['Super Admin', 'Review & approval', <UserCheck key="b" className="h-6 w-6" />], ['Profile updated', '(after approval)', <CheckCircle2 key="c" className="h-6 w-6" />]] as const).map(([title, text, icon], i) => (
              <li key={title} className={`flex flex-col items-center rounded-xl border p-3 text-center ${i === 1 ? 'border-brand-300 bg-brand-50' : 'border-slate-200'}`}><span className="text-brand-700" aria-hidden="true">{icon}</span><span className="mt-1 text-sm font-bold text-eltnoy-navy-800">{title}</span><span className="text-xs text-slate-600">{text}</span></li>
            ))}
          </ol>
        </Panel>
        <Panel title="Request Status" description="Track your profile update requests." actions={<button type="button" onClick={onHistory} className="text-xs font-bold text-brand-700">View all requests →</button>}>
          {requests.length ? <ul className="divide-y divide-slate-100">{requests.slice(0, 4).map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><div className="min-w-0"><p className="text-sm font-bold text-slate-900">{r.title}</p><p className="text-xs text-slate-500">{r.requestNumber ?? 'Earlier request'} · {dateTimeText(r.submittedAt)}</p></div><Badge tone={REQUEST_TONE[r.status] ?? 'slate'}>{REQUEST_STATUS_LABEL[r.status as RequestStatus] ?? r.status}</Badge></li>
          ))}</ul> : <Empty>No requests yet.</Empty>}
        </Panel>
        <p className="flex gap-2 rounded-xl border border-brand-100 bg-brand-50/60 p-3 text-sm text-brand-950"><Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /><span><span className="font-bold">Note:</span> once submitted, your request is sent to the Super Admin for verification and approval. You will be notified when it is approved or rejected.</span></p>
      </div>

      {confirming && (
        <div role="dialog" aria-modal="true" aria-labelledby="confirm-request-title" className="fixed inset-0 z-50 grid place-items-center bg-slate-900/50 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-5 shadow-2xl">
            <h3 id="confirm-request-title" className="text-lg font-extrabold text-eltnoy-navy-800">Submit for Super Admin approval?</h3>
            <p className="mt-1 text-sm text-slate-600">Your official profile stays unchanged until the request is approved.</p>
            <table className="mt-3 w-full text-left text-sm"><thead className="text-xs text-slate-500"><tr><th className="py-1">Field</th><th className="py-1">Current</th><th className="py-1">Requested</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{checked.map((k) => <tr key={k}><td className="py-1.5 font-semibold">{fieldByKey(k)?.label}</td><td className="py-1.5 text-slate-600">{shown(k, profile.values[k]) || '—'}</td><td className="py-1.5 font-semibold text-brand-800">{shown(k, values[k]?.trim())}</td></tr>)}</tbody></table>
            <div className="mt-4 flex justify-end gap-2"><button type="button" autoFocus onClick={() => setConfirming(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold">Go back</button><button type="button" disabled={busy} onClick={() => void submit()} className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Submitting…' : 'Submit request'}</button></div>
          </div>
        </div>
      )}
    </div>
  );
};

const HistoryTab: React.FC<{ requests: RequestRow[]; uploadsEnabled: boolean; notify: Notify; onChanged: () => void }> = ({ requests, uploadsEnabled, notify, onChanged }) => {
  const [open, setOpen] = useState<RequestDetail | null>(null);
  const [response, setResponse] = useState('');
  const load = async (id: string) => { try { setOpen(await apiRequest<RequestDetail>(`/api/center/profile/requests/${encodeURIComponent(id)}`)); setResponse(''); } catch (e) { notify.fail(e); } };
  const act = async (path: string, payload: unknown, text: string) => { try { await apiRequest(path, { method: 'POST', body: JSON.stringify(payload) }); notify.ok(text); onChanged(); if (open) await load(open.request.id); } catch (e) { notify.fail(e); } };
  const fileRef = useRef<HTMLInputElement>(null);
  if (!requests.length) return <Empty>No profile update requests yet.</Empty>;
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <Panel title="Approval History" padded={false}>
        <ul className="divide-y divide-slate-100">{requests.map((r) => (
          <li key={r.id}><button type="button" onClick={() => void load(r.id)} aria-current={open?.request.id === r.id ? 'true' : undefined} className={`flex w-full flex-wrap items-center justify-between gap-2 px-4 py-3 text-left hover:bg-brand-50/40 ${open?.request.id === r.id ? 'bg-brand-50/60' : ''}`}>
            <span className="min-w-0"><span className="block text-sm font-bold text-slate-900">{r.title}</span><span className="block text-xs text-slate-500">{r.requestNumber ?? 'Earlier request'} · {dateTimeText(r.submittedAt)}{r.fields.length ? ` · ${r.fields.map((f) => fieldByKey(f)?.label ?? f).join(', ')}` : ''}</span></span>
            <Badge tone={REQUEST_TONE[r.status] ?? 'slate'}>{REQUEST_STATUS_LABEL[r.status as RequestStatus] ?? r.status}</Badge>
          </button></li>
        ))}</ul>
      </Panel>
      {open ? (
        <Panel title={open.request.title} description={`${open.request.requestNumber ?? 'Earlier request'} · submitted ${dateTimeText(open.request.submittedAt)}`}>
          <p className={`rounded-lg p-3 text-sm ${open.request.status === 'approved' ? 'bg-emerald-50 text-emerald-900' : open.request.status === 'rejected' ? 'bg-rose-50 text-rose-900' : 'bg-amber-50 text-amber-900'}`}>
            {open.request.status === 'approved' ? 'Profile successfully updated following Super Admin approval.' : open.request.status === 'rejected' ? `Rejected: ${open.request.rejectionReason ?? ''}` : open.request.status === 'withdrawn' ? 'You withdrew this request.' : open.request.status === 'clarification_required' ? `ELTNOY asked: ${open.request.clarificationMessage ?? ''}` : 'Your request is awaiting Super Admin review. Your official profile remains unchanged.'}
          </p>
          {open.request.fields.length > 0 && (
            <div className="relative mt-3 overflow-x-auto"><table className="w-full min-w-[420px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-500"><tr><th className="p-2">Field</th><th className="p-2">Approved value then</th><th className="p-2">Requested value</th></tr></thead>
              <tbody className="divide-y divide-slate-100">{open.request.fields.map((k) => <tr key={k}><td className="p-2 font-semibold">{fieldByKey(k)?.label ?? k}</td><td className="p-2 text-slate-600">{shown(k, open.request.currentValues[k]) || '—'}</td><td className="p-2 font-semibold text-brand-800">{shown(k, open.request.requestedValues[k]) || '(remove)'}</td></tr>)}</tbody></table></div>
          )}
          {open.request.reason && <p className="mt-2 text-sm text-slate-700"><span className="font-semibold">Reason:</span> {open.request.reason}</p>}
          {open.request.reviewedBy && <p className="text-xs text-slate-500">Reviewed by {open.request.reviewedBy} on {dateTimeText(open.request.reviewedAt)}</p>}
          {open.documents.length > 0 && <ul className="mt-2 flex flex-wrap gap-2 text-xs">{open.documents.map((d, i) => <li key={d.id}><button type="button" onClick={() => void openStoredFile(`/api/center/profile/documents/${encodeURIComponent(d.id)}/content`, d.mediaType, `supporting-document.${extensionFor(d.mediaType)}`, 'download').catch(notify.fail)} className="rounded-lg border border-slate-300 px-2 py-1 font-semibold">Document {i + 1} ({MEDIA_LABEL[d.mediaType] ?? 'file'}, {formatBytes(d.sizeBytes)})</button></li>)}</ul>}
          <h4 className="mt-4 flex items-center gap-1 text-sm font-extrabold text-slate-800"><ClipboardList className="h-4 w-4" aria-hidden="true" />Timeline</h4>
          <ol className="mt-2 space-y-2 border-l-2 border-brand-200 pl-4">{open.events.map((e) => <li key={e.id} className="relative"><span className="absolute -left-[1.35rem] top-1 h-2.5 w-2.5 rounded-full bg-brand-600" aria-hidden="true" /><p className="text-sm font-semibold text-slate-800">{EVENT_LABEL[e.action] ?? e.action}</p><p className="text-xs text-slate-500">{dateTimeText(e.at)}{e.message ? ` — ${e.message}` : ''}</p></li>)}</ol>
          {open.request.status === 'clarification_required' && (
            <form className="mt-4 space-y-2" onSubmit={(e) => { e.preventDefault(); void act(`/api/center/profile/requests/${encodeURIComponent(open.request.id)}/respond`, { message: response.trim() }, 'Clarification sent; the request is back with ELTNOY.'); }}>
              <label className="block text-xs font-bold text-slate-700">Your response (at least 10 characters)<textarea className={input} rows={3} maxLength={1000} value={response} onChange={(e) => setResponse(e.target.value)} /></label>
              <button type="submit" disabled={response.trim().length < 10} className="rounded-lg bg-brand-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Send response &amp; resubmit</button>
            </form>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {['pending', 'under_review', 'clarification_required'].includes(open.request.status) && uploadsEnabled && <>
              <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1 rounded-lg border border-brand-300 px-3 py-1.5 text-xs font-bold text-brand-800"><Upload className="h-3.5 w-3.5" aria-hidden="true" />Add supporting document</button>
              <input ref={fileRef} type="file" className="sr-only" tabIndex={-1} aria-label="Choose supporting document" accept={ACCEPT_DOCUMENTS} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void uploadFile(`/api/center/profile/requests/${encodeURIComponent(open.request.id)}/documents`, 'POST', f).then(() => { notify.ok('Document added.'); void load(open.request.id); }).catch(notify.fail); }} />
            </>}
            {['pending', 'clarification_required'].includes(open.request.status) && <button type="button" onClick={() => { if (window.confirm('Withdraw this request? Your profile stays as it is.')) void act(`/api/center/profile/requests/${encodeURIComponent(open.request.id)}/withdraw`, {}, 'Request withdrawn.'); }} className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-bold text-rose-700">Withdraw request</button>}
          </div>
        </Panel>
      ) : <Panel title="Request details"><p className="flex items-center gap-2 text-sm text-slate-500"><ShieldCheck className="h-4 w-4" aria-hidden="true" />Choose a request to see its details and timeline.</p></Panel>}
    </div>
  );
};
