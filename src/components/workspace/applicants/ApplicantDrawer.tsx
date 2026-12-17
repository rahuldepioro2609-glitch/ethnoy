// Applicants & Verification: the details panel for one application. Everything shown comes from the server
// (GET /api/center/applications/:id and /:id/logs). Decisions go through the existing review route
// (POST /api/center/applications/:id/review), which checks the state, writes the history and the audit event
// in one transaction; this panel only shows the server's answer.
import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileText, History, Mail, Phone, RotateCcw, UserRound, X, XCircle } from 'lucide-react';
import { ApiError, apiRequest } from '../../../api';
import {
  PAYMENT_LABEL, REVIEW_STATUS_TONE, documentEntries, formDataEntries, indianDate, indianDateTime, indianMobile, reviewLabel, type ReviewStatus,
} from '../../../utils/applicantsView';
import { sendWorkspaceWrite } from '../useWorkspaceResource';

export interface ApplicationDetail {
  id: string; application_number: string; candidate_name: string; candidate_email: string; candidate_mobile: string;
  exam_id: string | null; exam_code: string | null; exam_title: string | null; form_data_json: unknown; documents_json: unknown;
  stage: string; payment_status: string; review_status: string; review_reason: string; created_at: string; updated_at: string;
}
interface LogRow { id: string; action: string; target_field: string; reason: string; created_at: string }

type Decision = 'verified' | 'correction_requested' | 'rejected' | 'flagged';
const DECISION: Readonly<Record<Decision, { label: string; confirm: string; needsReason: boolean; button: string }>> = Object.freeze({
  verified: { label: 'Approve / Verify', confirm: 'Verify this application?', needsReason: false, button: 'bg-brand-700 text-white hover:bg-brand-600' },
  correction_requested: { label: 'Return for correction', confirm: 'Return this application for correction?', needsReason: true, button: 'border border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100' },
  rejected: { label: 'Reject', confirm: 'Reject this application?', needsReason: true, button: 'border border-rose-300 bg-white text-rose-700 hover:bg-rose-50' },
  flagged: { label: 'Flag for review', confirm: 'Flag this application?', needsReason: true, button: 'border border-orange-300 bg-white text-orange-800 hover:bg-orange-50' },
});

const errorText = (error: unknown) => (error instanceof ApiError || error instanceof Error ? error.message : 'The request could not be completed.');

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => (
  <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ${REVIEW_STATUS_TONE[status as ReviewStatus] ?? 'bg-slate-100 text-slate-700 ring-slate-200'}`}>{reviewLabel(status)}</span>
);

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="grid grid-cols-[130px_minmax(0,1fr)] gap-2 py-1.5 text-sm">
    <dt className="text-slate-500">{label}</dt><dd className="break-words font-semibold text-slate-900">{children}</dd>
  </div>
);

export const ApplicantDrawer: React.FC<{ applicationId: string; onClose: () => void; onDecided: (message: string) => void }> = ({ applicationId, onClose, onDecided }) => {
  const [detail, setDetail] = useState<{ status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; application: ApplicationDetail }>({ status: 'loading' });
  const [logs, setLogs] = useState<{ status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; rows: LogRow[] }>({ status: 'loading' });
  const [tab, setTab] = useState<'details' | 'documents' | 'log'>('details');
  const [pending, setPending] = useState<{ decision: Decision; reason: string; targetField: string } | null>(null);
  const [acting, setActing] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let cancelled = false;
    setDetail({ status: 'loading' });
    setLogs({ status: 'loading' });
    const id = encodeURIComponent(applicationId);
    apiRequest<{ application: ApplicationDetail }>(`/api/center/applications/${id}`)
      .then((data) => { if (!cancelled) setDetail({ status: 'ready', application: data.application }); })
      .catch((error: unknown) => { if (!cancelled) setDetail({ status: 'error', message: errorText(error) }); });
    apiRequest<{ logs: LogRow[] }>(`/api/center/applications/${id}/logs`)
      .then((data) => { if (!cancelled) setLogs({ status: 'ready', rows: data.logs }); })
      .catch((error: unknown) => { if (!cancelled) setLogs({ status: 'error', message: errorText(error) }); });
    return () => { cancelled = true; };
  }, [applicationId, attempt]);

  useEffect(() => { closeRef.current?.focus(); }, [applicationId]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape' && !acting) onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [acting, onClose]);

  const decide = async () => {
    if (!pending || detail.status !== 'ready') return;
    setActing(true);
    setActionError(null);
    try {
      const result = await sendWorkspaceWrite<{ application: { application_number: string; review_status: string } }>(
        `/api/center/applications/${encodeURIComponent(applicationId)}/review`, 'POST',
        { action: pending.decision, reason: pending.reason.trim(), targetField: pending.targetField.trim() },
      );
      setPending(null);
      onDecided(`${result.application.application_number}: ${reviewLabel(result.application.review_status)}.`);
      setAttempt((value) => value + 1);
    } catch (error) {
      setActionError(errorText(error));
    } finally {
      setActing(false);
    }
  };

  const application = detail.status === 'ready' ? detail.application : null;
  const formData = application ? formDataEntries(application.form_data_json) : [];
  const documents = application ? documentEntries(application.documents_json) : [];
  const reasonOk = !pending || !DECISION[pending.decision].needsReason || pending.reason.trim().length >= 5;

  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="applicant-drawer-title">
      <button type="button" aria-label="Close applicant details" className="absolute inset-0 cursor-default bg-slate-900/30" onClick={() => { if (!acting) onClose(); }} />
      <aside className="relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <header className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 id="applicant-drawer-title" className="text-lg font-extrabold text-eltnoy-navy-800">Applicant details</h2>
          <button ref={closeRef} type="button" onClick={onClose} disabled={acting} aria-label="Close" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </header>

        <div className="flex-1 overflow-y-auto">
          {detail.status === 'loading' && <div className="space-y-3 p-5" role="status" aria-label="Loading applicant"><div className="h-16 animate-pulse rounded-xl bg-slate-100" /><div className="h-40 animate-pulse rounded-xl bg-slate-100" /></div>}
          {detail.status === 'error' && (
            <div role="alert" className="m-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900">
              {detail.message}<button type="button" className="ml-2 font-bold underline" onClick={() => setAttempt((value) => value + 1)}>Try again</button>
            </div>
          )}
          {application && (
            <>
              <section className="flex items-start gap-3 border-b border-slate-100 px-5 py-4">
                <span className="grid h-14 w-14 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-400" aria-hidden="true"><UserRound className="h-7 w-7" /></span>
                <div className="min-w-0">
                  <p className="break-words text-base font-extrabold text-slate-900">{application.candidate_name}</p>
                  <p className="text-xs text-slate-500">Application no. {application.application_number}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-700"><Phone className="h-3.5 w-3.5" aria-hidden="true" />{indianMobile(application.candidate_mobile)}</p>
                  <p className="flex items-center gap-1.5 break-all text-xs text-slate-700"><Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />{application.candidate_email || '—'}</p>
                  <div className="mt-2"><StatusBadge status={application.review_status} /></div>
                </div>
              </section>

              <div role="tablist" aria-label="Applicant sections" className="flex border-b border-slate-200 px-3">
                {([['details', 'Details', <UserRound key="i" className="h-4 w-4" />], ['documents', `Documents (${documents.length})`, <FileText key="i" className="h-4 w-4" />], ['log', 'Verification log', <History key="i" className="h-4 w-4" />]] as const).map(([key, label, icon]) => (
                  <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
                    className={`flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-semibold ${tab === key ? 'border-brand-600 text-brand-800' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>
                    <span aria-hidden="true">{icon}</span>{label}
                  </button>
                ))}
              </div>

              <div className="p-5">
                {tab === 'details' && (
                  <div className="space-y-4">
                    {application.review_reason && application.review_status !== 'verified' && application.review_status !== 'pending' && (
                      <p className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700"><span className="font-bold">Last decision reason:</span> {application.review_reason}</p>
                    )}
                    <dl className="divide-y divide-slate-100">
                      <Row label="Examination">{application.exam_title ? `${application.exam_title} (${application.exam_code})` : 'Not linked to an examination'}</Row>
                      <Row label="Applied on">{indianDate(application.created_at)}</Row>
                      <Row label="Form stage">{application.stage === 'submitted' ? 'Submitted' : application.stage}</Row>
                      <Row label="Application fee">{PAYMENT_LABEL[application.payment_status] ?? application.payment_status}</Row>
                      <Row label="Last updated">{indianDateTime(application.updated_at)}</Row>
                    </dl>
                    <div>
                      <h3 className="text-sm font-extrabold text-eltnoy-navy-800">Personal and academic details</h3>
                      {formData.length > 0 ? (
                        <dl className="mt-1 divide-y divide-slate-100">{formData.map((item) => <Row key={item.key} label={item.label}>{item.text}</Row>)}</dl>
                      ) : (
                        <p className="mt-1 rounded-lg border border-dashed border-slate-300 p-3 text-xs text-slate-600">
                          Not recorded. Applicants cannot apply through ELTNOY for Organisation examinations yet, so only the details your organisation recorded (name, mobile, email, fee status) are stored.
                        </p>
                      )}
                    </div>
                  </div>
                )}
                {tab === 'documents' && (
                  documents.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-600">
                      No documents. Document upload for Organisation examinations is not available on ELTNOY yet, so there is nothing to preview or download.
                    </p>
                  ) : (
                    <ul className="divide-y divide-slate-100">
                      {documents.map((item, index) => (
                        <li key={`${item.name}-${index}`} className="flex items-center justify-between gap-2 py-2 text-sm">
                          <span className="font-semibold text-slate-800">{item.name}</span>
                          <span className="text-xs text-slate-500">{item.status} · {item.uploadedAt}</span>
                        </li>
                      ))}
                    </ul>
                  )
                )}
                {tab === 'log' && (
                  logs.status === 'loading' ? <p role="status" className="text-sm text-slate-600">Loading history…</p>
                    : logs.status === 'error' ? <p role="alert" className="text-sm text-rose-800">{logs.message}</p>
                      : logs.rows.length === 0 ? <p className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-600">No decisions yet. The application is as it was recorded.</p>
                        : (
                          <ol className="space-y-3">
                            {logs.rows.map((log) => (
                              <li key={log.id} className="rounded-xl border border-slate-200 p-3 text-sm">
                                <div className="flex flex-wrap items-center justify-between gap-2"><StatusBadge status={log.action} /><span className="text-xs text-slate-500">{indianDateTime(log.created_at)}</span></div>
                                {log.target_field && <p className="mt-1 text-xs text-slate-700"><span className="font-bold">To correct:</span> {log.target_field}</p>}
                                {log.reason && <p className="mt-1 text-xs text-slate-700"><span className="font-bold">Reason:</span> {log.reason}</p>}
                                <p className="mt-1 text-[11px] text-slate-500">By your organisation account</p>
                              </li>
                            ))}
                          </ol>
                        )
                )}
              </div>
            </>
          )}
        </div>

        {application && (
          <footer className="border-t border-slate-200 bg-slate-50 p-4">
            {pending ? (
              <div className="space-y-2" role="group" aria-label="Confirm decision">
                <p className="text-sm font-bold text-slate-900">{DECISION[pending.decision].confirm}</p>
                {pending.decision === 'correction_requested' && (
                  <label className="block text-xs font-bold text-slate-700">What needs correction
                    <input className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" maxLength={100} value={pending.targetField} onChange={(event) => setPending({ ...pending, targetField: event.target.value })} placeholder="e.g. Class 12 marksheet, date of birth" />
                  </label>
                )}
                {DECISION[pending.decision].needsReason && (
                  <label className="block text-xs font-bold text-slate-700">Reason (at least 5 characters)<span className="text-rose-600" aria-hidden="true">*</span>
                    <textarea className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" rows={2} maxLength={500} value={pending.reason} onChange={(event) => setPending({ ...pending, reason: event.target.value })} />
                  </label>
                )}
                {actionError && <p role="alert" className="flex items-start gap-1 text-xs text-rose-800"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />{actionError}</p>}
                <div className="flex gap-2">
                  <button type="button" disabled={acting || !reasonOk} onClick={() => void decide()} className={`rounded-lg px-3 py-2 text-sm font-bold disabled:opacity-50 ${DECISION[pending.decision].button}`}>{acting ? 'Saving…' : `Confirm: ${DECISION[pending.decision].label}`}</button>
                  <button type="button" disabled={acting} onClick={() => { setPending(null); setActionError(null); }} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-700">Cancel</button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="grid grid-cols-3 gap-2">
                  {(['rejected', 'correction_requested', 'verified'] as const).map((decision) => (
                    <button key={decision} type="button" disabled={application.review_status === decision}
                      onClick={() => { setPending({ decision, reason: '', targetField: '' }); setActionError(null); }}
                      className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-2 text-xs font-bold disabled:cursor-not-allowed disabled:opacity-40 sm:text-sm ${DECISION[decision].button}`}>
                      {decision === 'rejected' ? <XCircle className="h-4 w-4" aria-hidden="true" /> : decision === 'verified' ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : <RotateCcw className="h-4 w-4" aria-hidden="true" />}
                      {decision === 'correction_requested' ? 'Return' : DECISION[decision].label}
                    </button>
                  ))}
                </div>
                <button type="button" disabled={application.review_status === 'flagged'} onClick={() => { setPending({ decision: 'flagged', reason: '', targetField: '' }); setActionError(null); }} className="text-xs font-bold text-orange-800 hover:underline disabled:opacity-40">Flag for further review</button>
              </div>
            )}
          </footer>
        )}
      </aside>
    </div>
  );
};
