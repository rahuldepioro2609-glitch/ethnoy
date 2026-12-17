// Admit Cards: the side panel for one applicant. Details come from the list row and the application
// (GET /api/center/applications/:id); history from the review log (GET /:id/logs) and the card's own dates.
// No release, revoke or regenerate control: those are not Institute actions (D-02 / A-06).
import React, { useEffect, useRef, useState } from 'react';
import { CreditCard, History, UserRound, X } from 'lucide-react';
import { ApiError, apiRequest } from '../../../api';
import { PAYMENT_LABEL, indianDate, indianDateTime, indianMobile, reviewLabel } from '../../../utils/applicantsView';
import { cardStatus, eligibility, type AdmitRow } from '../../../utils/admitCardView';
import { Badge } from '../finance/parts';
import { AdmitCardPreview, type PreviewExam, type PreviewTemplate } from './AdmitCardPreview';

interface LogRow { id: string; action: string; target_field: string; reason: string; created_at: string }
interface ApplicationContact { candidate_email: string; candidate_mobile: string }

const errorText = (error: unknown) => (error instanceof ApiError || error instanceof Error ? error.message : 'The request could not be completed.');
const REVIEW_TONE: Readonly<Record<string, 'green' | 'amber' | 'red' | 'blue' | 'slate'>> = Object.freeze({ verified: 'green', pending: 'amber', correction_requested: 'blue', flagged: 'amber', rejected: 'red' });

export const AdmitCardDrawer: React.FC<{ row: AdmitRow; exam: PreviewExam & { lifecycle_status: string }; template: PreviewTemplate | null; onClose: () => void }> = ({ row, exam, template, onClose }) => {
  const [tab, setTab] = useState<'details' | 'card' | 'history'>(row.card_id ? 'card' : 'details');
  const [contact, setContact] = useState<{ status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; data: ApplicationContact }>({ status: 'loading' });
  const [logs, setLogs] = useState<{ status: 'loading' } | { status: 'error'; message: string } | { status: 'ready'; rows: LogRow[] }>({ status: 'loading' });
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let cancelled = false;
    const id = encodeURIComponent(row.application_id);
    setContact({ status: 'loading' });
    setLogs({ status: 'loading' });
    apiRequest<{ application: ApplicationContact }>(`/api/center/applications/${id}`)
      .then((data) => { if (!cancelled) setContact({ status: 'ready', data: data.application }); })
      .catch((error: unknown) => { if (!cancelled) setContact({ status: 'error', message: errorText(error) }); });
    apiRequest<{ logs: LogRow[] }>(`/api/center/applications/${id}/logs`)
      .then((data) => { if (!cancelled) setLogs({ status: 'ready', rows: data.logs }); })
      .catch((error: unknown) => { if (!cancelled) setLogs({ status: 'error', message: errorText(error) }); });
    return () => { cancelled = true; };
  }, [row.application_id]);
  useEffect(() => { closeRef.current?.focus(); }, [row.application_id]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const status = cardStatus(row);
  const eligible = eligibility(row.review_status);
  const history = [
    ...(row.generated_at ? [{ key: 'generated', at: row.generated_at, title: 'Draft admit card generated', detail: `Roll number ${row.roll_number}` }] : []),
    ...(row.released_at ? [{ key: 'released', at: row.released_at, title: row.release_status === 'revoked' ? 'Released, later revoked by ELTNOY' : 'Released by ELTNOY', detail: '' }] : []),
    ...(logs.status === 'ready' ? logs.rows.map((log) => ({ key: log.id, at: log.created_at, title: `Application ${reviewLabel(log.action).toLowerCase()}`, detail: [log.target_field && `To correct: ${log.target_field}`, log.reason && `Reason: ${log.reason}`].filter(Boolean).join(' · ') })) : []),
    { key: 'applied', at: row.applied_at, title: 'Application recorded', detail: '' },
  ].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));

  return (
    <div className="fixed inset-0 z-40 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="admit-drawer-title">
      <button type="button" aria-label="Close applicant details" className="absolute inset-0 cursor-default bg-slate-900/30" onClick={onClose} />
      <aside className="relative flex h-full w-full max-w-md flex-col bg-white shadow-2xl">
        <header className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 id="admit-drawer-title" className="text-lg font-extrabold text-eltnoy-navy-800">Applicant details</h2>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </header>
        <section className="flex items-start gap-3 border-b border-slate-100 px-5 py-4">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-slate-100 text-slate-400" aria-hidden="true"><UserRound className="h-6 w-6" /></span>
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-2 text-base font-extrabold text-slate-900">{row.candidate_name}<Badge tone={REVIEW_TONE[row.review_status] ?? 'slate'}>{reviewLabel(row.review_status)}</Badge></p>
            <p className="text-xs text-slate-500">Application no. {row.application_number}</p>
            <p className="text-xs text-slate-600">Eligibility: <span className="font-bold">{eligible.label}</span></p>
          </div>
        </section>
        <div role="tablist" aria-label="Applicant sections" className="flex border-b border-slate-200 px-3">
          {([['details', 'Details', <UserRound key="i" className="h-4 w-4" />], ['card', 'Admit card', <CreditCard key="i" className="h-4 w-4" />], ['history', 'History', <History key="i" className="h-4 w-4" />]] as const).map(([key, label, icon]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={`flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-semibold ${tab === key ? 'border-brand-600 text-brand-800' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>
              <span aria-hidden="true">{icon}</span>{label}
            </button>
          ))}
        </div>
        <div className="flex-1 overflow-y-auto p-5">
          {tab === 'details' && (
            <dl className="space-y-2 text-sm">
              {[
                ['Examination', `${exam.title} (${exam.exam_code})`],
                ['Applied on', indianDate(row.applied_at)],
                ['Verification', reviewLabel(row.review_status)],
                ['Eligibility', eligible.label],
                ['Application fee', PAYMENT_LABEL[row.payment_status] ?? row.payment_status],
                ['Admit card', status.label],
                ['Mobile', contact.status === 'ready' ? indianMobile(contact.data.candidate_mobile) : contact.status === 'loading' ? 'Loading…' : '—'],
                ['Email', contact.status === 'ready' ? (contact.data.candidate_email || '—') : contact.status === 'loading' ? 'Loading…' : '—'],
              ].map(([label, value]) => (
                <div key={label} className="grid grid-cols-[120px_minmax(0,1fr)] gap-2"><dt className="text-slate-500">{label}</dt><dd className="break-words font-semibold text-slate-900">{value}</dd></div>
              ))}
              {contact.status === 'error' && <p role="alert" className="text-xs text-rose-800">{contact.message}</p>}
              <p className="rounded-lg border border-dashed border-slate-300 p-3 text-xs text-slate-600">Personal and academic details are not recorded for Organisation applications yet; only what your organisation recorded is shown.</p>
            </dl>
          )}
          {tab === 'card' && (row.card_id ? (
            <div className="space-y-3">
              <AdmitCardPreview row={row} exam={exam} template={template} />
              <p className="rounded-lg bg-sky-50 p-3 text-xs text-sky-900">
                {row.release_status === 'generated'
                  ? (row.review_status === 'verified' ? 'This draft is in ELTNOY’s review queue. ELTNOY releases it to the candidate; your institute cannot.' : 'This draft is held: the application is no longer verified, so ELTNOY will not release it.')
                  : row.release_status === 'released' ? 'ELTNOY released this admit card. Only ELTNOY can revoke it.' : 'ELTNOY revoked this admit card.'}
              </p>
            </div>
          ) : (
            <p className="rounded-lg border border-dashed border-slate-300 p-4 text-sm text-slate-600">
              {row.review_status === 'verified' ? 'No admit card yet. Use “Generate drafts” on the Admit Cards page; it creates drafts for every verified application of this examination that has none.' : 'Admit cards are generated only for verified applications.'}
            </p>
          ))}
          {tab === 'history' && (
            <>
              {logs.status === 'error' && <p role="alert" className="mb-2 text-xs text-rose-800">Review history could not be loaded: {logs.message}</p>}
              {logs.status === 'loading' && <p role="status" className="mb-2 text-xs text-slate-500">Loading review history…</p>}
              <ol className="space-y-2">
                {history.map((item) => (
                  <li key={item.key} className="rounded-xl border border-slate-200 p-3 text-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2"><span className="font-semibold text-slate-900">{item.title}</span><span className="text-xs text-slate-500">{indianDateTime(item.at)}</span></div>
                    {item.detail && <p className="mt-1 text-xs text-slate-600">{item.detail}</p>}
                  </li>
                ))}
              </ol>
            </>
          )}
        </div>
      </aside>
    </div>
  );
};
