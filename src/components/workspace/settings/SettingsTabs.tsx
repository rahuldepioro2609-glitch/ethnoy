// Settings & Support tabs: Institute Documents, Verification & Certificates, Identity & Registration, Compliance & Approvals.
import React, { useState } from 'react';
import { Award, BadgeCheck, CalendarDays, CheckCircle2, Circle, Download, Landmark, Pencil, ShieldCheck } from 'lucide-react';
import { COMPLIANCE_CATEGORIES, COMPLIANCE_STATUS_LABEL, DOCUMENT_STATUS_LABEL, OVERALL_COMPLIANCE_LABEL } from '../../../utils/instituteSettings';
import {
  COMPLIANCE_TONE, DOCUMENT_TONE, VERIFICATION_LABEL, VERIFICATION_TONE, certificateHtml, dateText, dateTimeText, verifyUrlFor,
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
      <p className="flex flex-wrap items-center gap-2 text-base font-extrabold text-eltnoy-navy-800">Organisation Verification Status <Badge tone={VERIFICATION_TONE[data.verification.status] ?? 'slate'}>{VERIFICATION_LABEL[data.verification.status] ?? data.verification.status}</Badge></p>
      <p className="text-xs text-slate-600">{data.verification.status === 'verified' ? 'Your institute is verified and active on ELTNOY.' : data.verification.status === 'pending' ? 'ELTNOY has not completed the verification of your institute yet.' : data.verification.status === 'suspended' ? 'Your institute is suspended. Contact ELTNOY support.' : 'Verification was not approved. Check your documents and contact support.'}</p>
    </div>
    <div className="text-xs text-slate-600"><p className="font-bold text-slate-800">Last updated</p><p>{dateTimeText(data.verification.decidedAt)}</p></div>
    <div className="text-xs text-slate-600"><p className="font-bold text-slate-800">Verification ID</p><p>{data.verification.verificationId ?? 'Not issued'}</p></div>
  </section>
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
          <p className="text-xs text-slate-600">{current ? 'Your institute is verified and holds a valid ELTNOY verification certificate.' : 'A verification certificate is issued by ELTNOY only after your organisation is verified.'}</p>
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
            <li className="flex items-center justify-between gap-2 py-2"><span className="font-semibold text-slate-800">Organisation Verification Certificate</span>{current ? <Badge tone="green">Valid</Badge> : <Badge tone="slate">Not issued</Badge>}</li>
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
            <p className="text-xs font-semibold text-brand-800">Verified Organisation</p>
            <p className="mt-3 text-xs text-slate-600">Verification ID: {current.code}<br />Valid till: {dateText(current.validTill)}</p>
            <button type="button" disabled={busy} onClick={() => void download()} className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-60"><Download className="h-4 w-4" aria-hidden="true" />Download Certificate</button>
          </> : <p className="mt-3 text-xs text-slate-600">No certificate has been issued. ELTNOY issues it after verifying your organisation and documents.</p>}
        </section>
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
        <div className="min-w-0 flex-1"><p className="text-base font-extrabold text-eltnoy-navy-800">Compliance &amp; Approvals</p><p className="text-xs text-slate-600">Regulatory compliance, approvals and policy requirements for your organisation, as recorded by ELTNOY.</p></div>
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
        {data.compliance.overall === 'not_assessed' && <div className="p-4"><Empty>ELTNOY has not recorded any compliance assessment for your organisation yet.</Empty></div>}
      </Panel>
    </div>
  );
};
