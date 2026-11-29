// Settings & Support tabs: Institute Documents, Verification & Certificates, Identity & Registration, Compliance & Approvals.
import React, { useState } from 'react';
import { Award, BadgeCheck, CalendarDays, CheckCircle2, Circle, Download, Landmark, Pencil, ShieldCheck } from 'lucide-react';
import { COMPLIANCE_CATEGORIES, COMPLIANCE_STATUS_LABEL, DOCUMENT_STATUS_LABEL, OVERALL_COMPLIANCE_LABEL } from '../../../utils/instituteSettings';
import {
  COMPLIANCE_TONE, DOCUMENT_TONE, VERIFICATION_LABEL, VERIFICATION_TONE, certificateHtml, dateText, dateTimeText, identityBody, identityIssues,
  verifyUrlFor, type IdentityForm,
} from '../../../utils/settingsView';
import { apiRequest } from '../../../api';
import { Badge, Empty, Panel } from '../finance/parts';
import { saveFile } from '../questionBank/importApi';
import { DocumentCard } from './DocumentCard';
import type { SettingsOverview } from './settingsApi';

type Notify = { ok: (text: string) => void; fail: (text: string) => void };
const VerificationBanner: React.FC<{ data: SettingsOverview }> = ({ data }) => (
  <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
    <span className="grid h-12 w-12 place-items-center rounded-xl bg-blue-50 text-blue-800" aria-hidden="true"><Landmark className="h-6 w-6" /></span>
    <div className="min-w-0 flex-1">
      <p className="flex flex-wrap items-center gap-2 text-base font-extrabold text-eltnoy-navy-800">Institute Verification Status <Badge tone={VERIFICATION_TONE[data.verification.status] ?? 'slate'}>{VERIFICATION_LABEL[data.verification.status] ?? data.verification.status}</Badge></p>
      <p className="text-xs text-slate-600">{data.verification.status === 'verified' ? 'Your institute is verified and active on ELTNOY.' : data.verification.status === 'pending' ? 'ELTNOY has not completed the verification of your institute yet.' : data.verification.status === 'suspended' ? 'Your institute is suspended. Contact ELTNOY support.' : 'Verification was not approved. Check your documents and contact support.'}</p>
    </div>
    <div className="text-xs text-slate-600"><p className="font-bold text-slate-800">Last updated</p><p>{dateTimeText(data.verification.decidedAt)}</p></div>
    <div className="text-xs text-slate-600"><p className="font-bold text-slate-800">Verification ID</p><p>{data.verification.verificationId ?? 'Not issued'}</p></div>
  </section>
);

export const DocumentsTab: React.FC<{ data: SettingsOverview; onChanged: (text: string) => void; notify: Notify }> = ({ data, onChanged, notify }) => (
  <div className="space-y-4">
    <VerificationBanner data={data} />
    <Panel title="Institution Documents" description="Upload and manage the mandatory documents for your institute. Each re-upload is kept as a new version; ELTNOY verifies the latest one.">
      {!data.uploads.enabled && <p role="note" className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Uploading is switched off on this server until ELTNOY enables private document storage. Documents already uploaded can still be viewed.</p>}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {data.documents.map((doc) => <DocumentCard key={doc.category} doc={doc} uploadsEnabled={data.uploads.enabled} replacementEnabled={data.uploads.replacementEnabled} onChanged={onChanged} onError={notify.fail} />)}
      </div>
      <p className="mt-3 text-xs text-slate-500">PDF, JPG or PNG{data.uploads.maxBytes ? `, up to ${Math.round(data.uploads.maxBytes / (1024 * 1024))} MB` : ''}. The server checks the real file type and size.</p>
    </Panel>
  </div>
);

export const VerificationTab: React.FC<{ data: SettingsOverview; notify: Notify }> = ({ data, notify }) => {
  const current = data.certificates.find((c) => c.status === 'valid') ?? null;
  const [busy, setBusy] = useState(false);
  const download = async () => {
    if (!current) return;
    setBusy(true);
    try {
      const [{ certificate }, hosts] = await Promise.all([
        apiRequest<{ certificate: { code: string; instituteName: string; instituteLoginId: string; issuedAt: string | null; validTill: string | null } }>(`/api/center/settings/certificates/${encodeURIComponent(current.id)}`),
        apiRequest<{ hostnames: Record<string, string> }>('/api/surface-hostnames').catch(() => ({ hostnames: {} as Record<string, string> })),
      ]);
      saveFile(certificateHtml(certificate, verifyUrlFor(hosts.hostnames.marketing, certificate.code)), `${certificate.code}.html`, 'text/html;charset=utf-8');
      notify.ok('Certificate downloaded. Open it in a browser to print or save as PDF.');
    } catch (error) {
      notify.fail(error instanceof Error ? error.message : 'The certificate could not be downloaded.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <span className="grid h-12 w-12 place-items-center rounded-full bg-emerald-50 text-emerald-700" aria-hidden="true"><BadgeCheck className="h-7 w-7" /></span>
        <div className="min-w-0 flex-1">
          <p className="text-base font-extrabold text-eltnoy-navy-800">Verification &amp; Certification</p>
          <p className="text-xs text-slate-600">{current ? 'Your institute is verified and holds a valid ELTNOY verification certificate.' : 'A verification certificate is issued by ELTNOY only after your institute is verified.'}</p>
        </div>
        <div className="text-xs text-slate-600"><p className="font-bold text-slate-800">Verification ID</p><p>{current?.code ?? 'Not issued'}</p></div>
        <div className="text-xs text-slate-600"><p className="font-bold text-slate-800">Verified on</p><p>{dateText(data.verification.verifiedAt)}</p></div>
      </section>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_1.4fr_1fr]">
        <Panel title="Verification Timeline">
          <ol className="space-y-3">
            {data.verification.timeline.map((step) => (
              <li key={step.key} className="flex gap-3">
                {step.done ? <CheckCircle2 className="h-5 w-5 shrink-0 text-brand-600" aria-hidden="true" /> : <Circle className="h-5 w-5 shrink-0 text-slate-300" aria-hidden="true" />}
                <div><p className={`text-sm font-bold ${step.done ? 'text-slate-900' : 'text-slate-500'}`}>{step.label}<span className="sr-only">{step.done ? ' (done)' : ' (not yet)'}</span></p><p className="text-xs text-slate-500">{step.at ? dateTimeText(step.at) : 'Not yet'}</p></div>
              </li>
            ))}
          </ol>
        </Panel>
        <Panel title="Certificates & Verifications">
          <ul className="divide-y divide-slate-100 text-sm">
            <li className="flex items-center justify-between gap-2 py-2"><span className="font-semibold text-slate-800">Institute Verification Certificate</span>{current ? <Badge tone="green">Valid</Badge> : <Badge tone="slate">Not issued</Badge>}</li>
            {data.documents.map((doc) => (
              <li key={doc.category} className="flex items-center justify-between gap-2 py-2"><span className="text-slate-700">{doc.category} verification</span><Badge tone={DOCUMENT_TONE[doc.status]}>{DOCUMENT_STATUS_LABEL[doc.status]}</Badge></li>
            ))}
          </ul>
          {data.certificates.some((c) => c.status !== 'valid') && (
            <div className="mt-3 border-t border-slate-100 pt-3 text-xs text-slate-600">
              <p className="font-bold text-slate-800">Earlier certificates</p>
              {data.certificates.filter((c) => c.status !== 'valid').map((c) => <p key={c.id}>{c.code}: {c.status === 'revoked' ? `revoked ${dateText(c.revokedAt)}${c.revokeReason ? ` (${c.revokeReason})` : ''}` : `expired ${dateText(c.validTill)}`}</p>)}
            </div>
          )}
        </Panel>
        <section className="rounded-2xl border-2 border-emerald-200 bg-emerald-50/40 p-4 text-center shadow-sm">
          <Award className="mx-auto h-8 w-8 text-brand-700" aria-hidden="true" />
          <p className="mt-1 text-sm font-black tracking-wide text-eltnoy-navy-800">ELTNOY</p>
          <p className="text-sm font-bold text-slate-800">Verification Certificate</p>
          {current ? <>
            <p className="mt-3 text-base font-extrabold text-eltnoy-navy-800">{data.institute.name}</p>
            <p className="text-xs font-semibold text-brand-800">Verified Institute</p>
            <p className="mt-3 text-xs text-slate-600">Verification ID: {current.code}<br />Valid till: {dateText(current.validTill)}</p>
            <button type="button" disabled={busy} onClick={() => void download()} className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-60"><Download className="h-4 w-4" aria-hidden="true" />Download Certificate</button>
          </> : <p className="mt-3 text-xs text-slate-600">No certificate has been issued. ELTNOY issues it after verifying your institute and documents.</p>}
        </section>
      </div>
    </div>
  );
};

const emptyForm = (data: SettingsOverview): IdentityForm => ({
  displayName: data.institute.name, contactEmail: data.institute.contactEmail, registrationNumber: data.institute.registrationNumber,
  registeredAddress: data.institute.registeredAddress, website: data.institute.website, instituteType: data.institute.instituteType,
  recognitionAuthority: data.institute.recognitionAuthority, registrationDate: data.institute.registrationDate ?? '',
  authorizedPersonName: data.institute.authorizedPersonName, authorizedPersonDesignation: data.institute.authorizedPersonDesignation,
});
const inputClass = 'mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';
const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="grid grid-cols-1 gap-0.5 py-1.5 sm:grid-cols-[11rem_1fr]"><dt className="text-xs font-semibold text-slate-500">{label}</dt><dd className="break-words text-sm text-slate-900">{children || <span className="text-slate-400">Not provided</span>}</dd></div>
);

export const IdentityTab: React.FC<{ data: SettingsOverview; onChanged: (text: string) => void; notify: Notify }> = ({ data, onChanged, notify }) => {
  const [form, setForm] = useState<IdentityForm | null>(null);
  const [saving, setSaving] = useState(false);
  const pending = data.latestChange?.status === 'pending';
  const issues = form ? identityIssues(form, data.today) : [];
  const set = (key: keyof IdentityForm) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm((f) => (f ? { ...f, [key]: event.target.value } : f));
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form || issues.length) return;
    setSaving(true);
    try {
      await apiRequest('/api/center/profile-changes', { method: 'POST', body: JSON.stringify(identityBody(form)) });
      setForm(null);
      onChanged('Change request sent. ELTNOY reviews it; your current verified details stay in place until it is approved.');
    } catch (error) {
      notify.fail(error instanceof Error ? error.message : 'The change request could not be sent.');
    } finally {
      setSaving(false);
    }
  };
  const field = (key: keyof IdentityForm, label: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="text-xs font-bold text-slate-700">{label}<input className={inputClass} value={form![key]} onChange={set(key)} {...extra} /></label>
  );
  const mobile = data.contacts.mobile; const email = data.contacts.email;
  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <span className="grid h-12 w-12 place-items-center rounded-xl bg-emerald-50 text-emerald-700" aria-hidden="true"><ShieldCheck className="h-6 w-6" /></span>
        <div className="min-w-0 flex-1"><p className="text-base font-extrabold text-eltnoy-navy-800">Institute Identity &amp; Registration</p><p className="text-xs text-slate-600">Manage your institute's identity details, registration information and official IDs. Changes are reviewed by ELTNOY before they replace verified details.</p></div>
        <button type="button" disabled={pending || form !== null} onClick={() => setForm(emptyForm(data))} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50"><Pencil className="h-4 w-4" aria-hidden="true" />Edit Details</button>
      </section>
      {pending && <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">A change request sent on {dateTimeText(data.latestChange!.createdAt)} is waiting for ELTNOY review. You can send another after it is decided.</p>}
      {data.latestChange && data.latestChange.status === 'rejected' && <p className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">Your last change request was not approved ({dateTimeText(data.latestChange.reviewedAt)}). Your details are unchanged.</p>}
      {form && (
        <form onSubmit={(event) => void submit(event)} className="rounded-2xl border border-brand-200 bg-white p-4 shadow-sm" aria-label="Request identity change">
          <h3 className="text-base font-extrabold text-eltnoy-navy-800">Request a change</h3>
          <p className="text-xs text-slate-500">All fields are sent for review together. Verified mobile and e-mail are changed through sign-in verification, not here.</p>
          <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-2">
            {field('displayName', 'Institute name *')}{field('registrationNumber', 'Registration number *')}
            {field('instituteType', 'Institute type', { placeholder: 'e.g. Govt. Recognized / Registered' })}{field('recognitionAuthority', 'Recognition authority')}
            {field('registrationDate', 'Registration date', { type: 'date', max: data.today })}{field('contactEmail', 'Contact e-mail *', { type: 'email' })}
            {field('authorizedPersonName', 'Authorized person name')}{field('authorizedPersonDesignation', 'Designation')}
            {field('website', 'Website', { type: 'url', placeholder: 'https://' })}
            <label className="text-xs font-bold text-slate-700 md:col-span-2">Registered address *<textarea className={inputClass} rows={2} value={form.registeredAddress} onChange={set('registeredAddress')} /></label>
          </div>
          {issues.length > 0 && <ul className="mt-3 list-disc space-y-0.5 pl-5 text-xs text-rose-800">{issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>}
          <div className="mt-3 flex flex-wrap gap-2">
            <button type="submit" disabled={saving || issues.length > 0} className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{saving ? 'Sending…' : 'Send for review'}</button>
            <button type="button" onClick={() => setForm(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-bold text-slate-700">Cancel</button>
          </div>
        </form>
      )}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel title="Institute Registration Details">
          <dl className="divide-y divide-slate-100">
            <Row label="Institute ID">{data.institute.loginId}</Row><Row label="Institute name">{data.institute.name}</Row>
            <Row label="Type">{data.institute.instituteType}</Row><Row label="Registration no.">{data.institute.registrationNumber}</Row>
            <Row label="Recognition authority">{data.institute.recognitionAuthority}</Row><Row label="Registration date">{data.institute.registrationDate ? dateText(data.institute.registrationDate) : ''}</Row>
            <Row label="Status"><Badge tone={VERIFICATION_TONE[data.verification.status] ?? 'slate'}>{VERIFICATION_LABEL[data.verification.status] ?? data.verification.status}</Badge></Row>
            <Row label="Last updated">{dateTimeText(data.institute.identityUpdatedAt ?? data.verification.decidedAt)}</Row>
          </dl>
        </Panel>
        <div className="space-y-4">
          <Panel title="Authorized Person Details">
            <dl className="divide-y divide-slate-100">
              <Row label="Name">{data.institute.authorizedPersonName}</Row><Row label="Designation">{data.institute.authorizedPersonDesignation}</Row>
              <Row label="Mobile">{mobile.destination ? <>{mobile.destination} <Badge tone={mobile.verified ? 'green' : 'amber'}>{mobile.verified ? 'Verified' : 'Not verified'}</Badge></> : ''}</Row>
              <Row label="E-mail">{email.destination ? <>{email.destination} <Badge tone={email.verified ? 'green' : 'amber'}>{email.verified ? 'Verified' : 'Not verified'}</Badge></> : ''}</Row>
              <Row label="ID proof">{(() => { const proof = data.documents.find((d) => d.category === 'Authorized Person’s ID Proof'); return proof ? <Badge tone={DOCUMENT_TONE[proof.status]}>{DOCUMENT_STATUS_LABEL[proof.status]}</Badge> : ''; })()}</Row>
            </dl>
          </Panel>
          <Panel title="Institute Identity Assets" description="Logo, seal / stamp and digital signature (PNG or JPG). ELTNOY reviews them like other documents.">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3 xl:grid-cols-1 2xl:grid-cols-3">
              {data.identityAssets.map((doc) => <DocumentCard key={doc.category} doc={doc} imagesOnly uploadsEnabled={data.uploads.enabled} replacementEnabled={data.uploads.replacementEnabled} onChanged={onChanged} onError={notify.fail} />)}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
};

interface ComplianceRecord { id: string; status: string; recordedStatus: string; validTill: string | null; reason: string; decidedAt: string | null; current: boolean }
export const ComplianceTab: React.FC<{ data: SettingsOverview; notify: Notify }> = ({ data, notify }) => {
  const [open, setOpen] = useState<{ category: string; records: ComplianceRecord[] } | null>(null);
  const view = async (category: string) => {
    if (open?.category === category) { setOpen(null); return; }
    try {
      const reply = await apiRequest<{ records: ComplianceRecord[] }>(`/api/center/settings/compliance/${encodeURIComponent(category)}`);
      setOpen({ category, records: reply.records });
    } catch (error) {
      notify.fail(error instanceof Error ? error.message : 'The details could not be loaded.');
    }
  };
  const overallTone = data.compliance.overall === 'compliant' ? 'green' : data.compliance.overall === 'action_required' ? 'red' : data.compliance.overall === 'in_progress' ? 'amber' : 'slate';
  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <span className="grid h-12 w-12 place-items-center rounded-xl bg-emerald-50 text-emerald-700" aria-hidden="true"><ShieldCheck className="h-6 w-6" /></span>
        <div className="min-w-0 flex-1"><p className="text-base font-extrabold text-eltnoy-navy-800">Compliance &amp; Approvals</p><p className="text-xs text-slate-600">Regulatory compliance, approvals and policy requirements for your institute, as recorded by ELTNOY.</p></div>
        <div className="text-right text-xs"><p className="font-bold text-slate-700">Overall status</p><Badge tone={overallTone}>{OVERALL_COMPLIANCE_LABEL[data.compliance.overall]}</Badge></div>
      </section>
      <Panel title="Compliance register" padded={false}>
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="px-4 py-2">#</th><th className="px-4 py-2">Compliance / Approval</th><th className="px-4 py-2">Status</th><th className="px-4 py-2">Valid till</th><th className="px-4 py-2">Last verified</th><th className="px-4 py-2">Action</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {COMPLIANCE_CATEGORIES.map((category, index) => {
                const item = data.compliance.items.find((i) => i.category === category.key)!;
                return (
                  <React.Fragment key={category.key}>
                    <tr>
                      <td className="px-4 py-2.5 text-slate-500">{index + 1}</td>
                      <td className="px-4 py-2.5 font-semibold text-slate-900">{category.label}</td>
                      <td className="px-4 py-2.5"><Badge tone={COMPLIANCE_TONE[item.status] ?? 'slate'}>{COMPLIANCE_STATUS_LABEL[item.status] ?? item.status}</Badge></td>
                      <td className="px-4 py-2.5 text-slate-700">{item.validTill ? dateText(item.validTill) : '—'}</td>
                      <td className="px-4 py-2.5 text-slate-700">{item.lastVerified ? dateText(item.lastVerified) : '—'}</td>
                      <td className="px-4 py-2.5">{item.lastVerified ? <button type="button" aria-expanded={open?.category === category.key} onClick={() => void view(category.key)} className="rounded-lg border border-blue-200 px-2.5 py-1 text-xs font-bold text-blue-800">{open?.category === category.key ? 'Hide' : 'View'}</button> : <span className="text-xs text-slate-400">No record</span>}</td>
                    </tr>
                    {open?.category === category.key && (
                      <tr><td colSpan={6} className="bg-slate-50 px-4 py-3">
                        <ol className="space-y-2 text-xs">{open.records.map((record) => (
                          <li key={record.id} className="flex flex-wrap items-start gap-2">
                            <CalendarDays className="h-4 w-4 text-slate-400" aria-hidden="true" />
                            <span className="font-semibold text-slate-800">{dateTimeText(record.decidedAt)}</span>
                            <Badge tone={COMPLIANCE_TONE[record.status] ?? 'slate'}>{COMPLIANCE_STATUS_LABEL[record.status] ?? record.status}</Badge>
                            {record.current ? <span className="font-bold text-brand-800">Current</span> : <span className="text-slate-500">Earlier record</span>}
                            {record.validTill && <span className="text-slate-600">valid till {dateText(record.validTill)}</span>}
                            <span className="basis-full pl-6 text-slate-700">{record.reason}</span>
                          </li>
                        ))}</ol>
                      </td></tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        {data.compliance.overall === 'not_assessed' && <div className="p-4"><Empty>ELTNOY has not recorded any compliance assessment for your institute yet.</Empty></div>}
      </Panel>
    </div>
  );
};
