// Super Admin (A-14): Institute support requests and the support contact settings, inside the existing Helpdesk tab.
import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../api';
import { TICKET_PRIORITIES, TICKET_STATUSES, TICKET_STATUS_LABEL, type TicketStatus } from '../../utils/instituteSettings';
import { TICKET_TONE, dateTimeText } from '../../utils/settingsView';
import { Badge } from '../workspace/finance/parts';
import { Conversation } from '../workspace/settings/SupportTab';
import { uploadFile, type SupportResources, type TicketDetail, type TicketRow } from '../workspace/settings/settingsApi';

const input = 'mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';
const errorText = (error: unknown) => (error instanceof Error ? error.message : 'The request could not be completed.');

export const InstituteSupportQueue: React.FC = () => {
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [list, setList] = useState<{ tickets: TicketRow[]; counts: Record<string, number> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<TicketDetail | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [change, setChange] = useState({ status: '', priority: '', note: '' });
  const notify = { ok: (text: string) => setNotice({ ok: true, text }), fail: (text: string) => setNotice({ ok: false, text }) };

  const load = useCallback(async () => {
    setError(null);
    const query = new URLSearchParams({ ...(status ? { status } : {}), ...(search.trim() ? { search: search.trim() } : {}) }).toString();
    try { setList(await apiRequest(`/api/admin/institute-support/tickets${query ? `?${query}` : ''}`)); } catch (e) { setError(errorText(e)); }
  }, [status, search]);
  useEffect(() => { void load(); }, [load]);
  const open = async (id: string) => {
    try { const d = await apiRequest<TicketDetail>(`/api/admin/institute-support/tickets/${encodeURIComponent(id)}`); setDetail(d); setChange({ status: d.ticket.status, priority: d.ticket.priority, note: '' }); } catch (e) { notify.fail(errorText(e)); }
  };

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h2 className="text-lg font-extrabold text-eltnoy-navy-800">Organisation support requests</h2><p className="text-sm text-slate-600">Requests raised from Organisation Workspace › Settings &amp; Support. Replies and status changes are kept permanently and shown to the organisation.</p></div>
        <div className="flex flex-wrap gap-2">
          <label className="text-xs font-bold text-slate-700">Status<select className={input} value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All</option>{TICKET_STATUSES.map((s) => <option key={s} value={s}>{TICKET_STATUS_LABEL[s]} ({list?.counts[s] ?? 0})</option>)}</select></label>
          <label className="text-xs font-bold text-slate-700">Search<input className={input} value={search} maxLength={80} onChange={(event) => setSearch(event.target.value)} placeholder="Code, subject, organisation" /></label>
        </div>
      </div>
      {notice && <p role={notice.ok ? 'status' : 'alert'} className={`rounded-lg p-3 text-sm ${notice.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>{notice.text}</p>}
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{error}</p>}
      {list && (list.tickets.length === 0 ? <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-sm text-slate-600">No organisation support requests{status ? ' with this status' : ''}.</p> : (
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="bg-slate-50 text-xs uppercase text-slate-500"><tr><th className="p-3">Ticket</th><th className="p-3">Organisation</th><th className="p-3">Subject</th><th className="p-3">Priority</th><th className="p-3">Status</th><th className="p-3">Updated</th><th className="p-3"><span className="sr-only">Open</span></th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {list.tickets.map((t) => (
                <tr key={t.id} className={detail?.ticket.id === t.id ? 'bg-blue-50/50' : ''}>
                  <td className="p-3 font-mono text-xs">{t.code}<span className="block font-sans text-slate-500">{t.category}</span></td>
                  <td className="p-3">{t.instituteName}</td>
                  <td className="p-3">{t.subject}{t.lastReplySide === 'institute' && <span className="block text-xs font-bold text-amber-700">Organisation replied</span>}</td>
                  <td className="p-3 capitalize">{t.priority}</td>
                  <td className="p-3"><Badge tone={TICKET_TONE[t.status] ?? 'slate'}>{TICKET_STATUS_LABEL[t.status as TicketStatus] ?? t.status}</Badge></td>
                  <td className="p-3 text-xs">{dateTimeText(t.updatedAt)}</td>
                  <td className="p-3"><button type="button" onClick={() => void open(t.id)} className="text-xs font-bold text-blue-800">Open</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
      {detail && (
        <div className="rounded-xl border border-blue-200 p-4">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div><p className="font-mono text-xs text-slate-500">{detail.ticket.code} · {detail.ticket.category} · {detail.ticket.instituteName} ({detail.ticket.instituteLoginId})</p><h3 className="text-base font-extrabold text-eltnoy-navy-800">{detail.ticket.subject}</h3></div>
            <button type="button" onClick={() => setDetail(null)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold">Close</button>
          </div>
          <Conversation detail={detail} base="admin" attachmentsEnabled notify={notify}
            onReply={async (body) => {
              try { await apiRequest(`/api/admin/institute-support/tickets/${encodeURIComponent(detail.ticket.id)}/messages`, { method: 'POST', body: JSON.stringify({ body }) }); await open(detail.ticket.id); await load(); notify.ok('Reply sent. The organisation sees it in Support & Help.'); } catch (e) { notify.fail(errorText(e)); throw e; }
            }}
            onAttach={async (file) => {
              try { await uploadFile(`/api/admin/institute-support/tickets/${encodeURIComponent(detail.ticket.id)}/attachments`, 'POST', file); await open(detail.ticket.id); notify.ok('Attachment added.'); } catch (e) { notify.fail(errorText(e)); }
            }}
            extra={detail.ticket.status !== 'closed' && (
              <form className="grid grid-cols-1 gap-2 rounded-lg bg-slate-50 p-3 md:grid-cols-4" aria-label="Change status" onSubmit={(event) => {
                event.preventDefault();
                void apiRequest(`/api/admin/institute-support/tickets/${encodeURIComponent(detail.ticket.id)}/status`, { method: 'POST', body: JSON.stringify({ status: change.status, priority: change.priority, note: change.note.trim() }) })
                  .then(async () => { notify.ok(change.status === 'closed' ? 'Request closed. It cannot be reopened.' : 'Status updated.'); await open(detail.ticket.id); await load(); })
                  .catch((e: unknown) => notify.fail(errorText(e)));
              }}>
                <label className="text-xs font-bold text-slate-700">Status<select className={input} value={change.status} onChange={(event) => setChange({ ...change, status: event.target.value })}>{TICKET_STATUSES.map((s) => <option key={s} value={s}>{TICKET_STATUS_LABEL[s]}</option>)}</select></label>
                <label className="text-xs font-bold text-slate-700">Priority<select className={input} value={change.priority} onChange={(event) => setChange({ ...change, priority: event.target.value })}>{TICKET_PRIORITIES.map((p) => <option key={p} value={p}>{p}</option>)}</select></label>
                <label className="text-xs font-bold text-slate-700 md:col-span-2">Note to the institute (optional)<input className={input} maxLength={1000} value={change.note} onChange={(event) => setChange({ ...change, note: event.target.value })} /></label>
                <div className="md:col-span-4"><button type="submit" disabled={change.status === detail.ticket.status && change.priority === detail.ticket.priority} className="rounded-lg bg-blue-900 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">Update status</button></div>
              </form>
            )} />
        </div>
      )}
      <SupportSettingsForm />
    </section>
  );
};

const SupportSettingsForm: React.FC = () => {
  const [form, setForm] = useState<SupportResources | null>(null);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);
  useEffect(() => { apiRequest<{ settings: SupportResources }>('/api/admin/support-settings').then((r) => setForm(r.settings)).catch((e: unknown) => setNotice({ ok: false, text: errorText(e) })); }, []);
  if (!form) return notice ? <p role="alert" className="text-sm text-rose-800">{notice.text}</p> : null;
  const field = (key: keyof SupportResources, label: string, type = 'text') => (
    <label className="text-xs font-bold text-slate-700">{label}<input type={type} className={input} value={String(form[key] ?? '')} onChange={(event) => setForm({ ...form, [key]: event.target.value })} /></label>
  );
  return (
    <form className="space-y-2 border-t border-slate-200 pt-4" aria-label="Support contact settings" onSubmit={(event) => {
      event.preventDefault();
      setNotice(null);
      void apiRequest<{ settings: SupportResources }>('/api/admin/support-settings', { method: 'PUT', body: JSON.stringify({ supportEmail: form.supportEmail.trim(), supportPhone: form.supportPhone.trim(), faqUrl: form.faqUrl.trim(), guidesUrl: form.guidesUrl.trim(), videosUrl: form.videosUrl.trim() }) })
        .then((r) => { setForm(r.settings); setNotice({ ok: true, text: 'Support contact settings saved. Organisations see them in Support & Help.' }); })
        .catch((e: unknown) => setNotice({ ok: false, text: errorText(e) }));
    }}>
      <h3 className="text-base font-extrabold text-eltnoy-navy-800">Support contact and help links</h3>
      <p className="text-xs text-slate-500">Shown to organisations. Leave a field empty to hide it. Links must start with https://.</p>
      <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
        {field('supportEmail', 'Support e-mail', 'email')}{field('supportPhone', 'Support phone', 'tel')}
        {field('faqUrl', 'FAQs link', 'url')}{field('guidesUrl', 'User guides link', 'url')}{field('videosUrl', 'Video tutorials link', 'url')}
      </div>
      {notice && <p role={notice.ok ? 'status' : 'alert'} className={`rounded-lg p-2 text-sm ${notice.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>{notice.text}</p>}
      <button type="submit" className="rounded-lg bg-blue-900 px-3 py-2 text-xs font-bold text-white">Save support settings</button>
    </form>
  );
};
