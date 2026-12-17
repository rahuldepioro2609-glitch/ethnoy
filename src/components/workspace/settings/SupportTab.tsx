// Settings & Support → Support & Help: create a request (optional attachment), own requests with the conversation,
// and help resources from the support settings ELTNOY maintains. Only this institute's requests are ever loaded.
import React, { useRef, useState } from 'react';
import { BookOpen, HelpCircle, Mail, Paperclip, Phone, Send, Video } from 'lucide-react';
import { INSTITUTE_TICKET_PRIORITIES, TICKET_CATEGORIES, TICKET_STATUSES, TICKET_STATUS_LABEL, type TicketStatus } from '../../../utils/instituteSettings';
import { MEDIA_LABEL, TICKET_TONE, dateText, dateTimeText, extensionFor, formatBytes, ticketIssues, type TicketForm } from '../../../utils/settingsView';
import { apiRequest } from '../../../api';
import { Badge, Empty, ErrorBox, Panel, Skeleton, selectClass } from '../finance/parts';
import { useWorkspaceResource } from '../useWorkspaceResource';
import { ACCEPT_DOCUMENTS, openStoredFile, uploadFile, type SupportResources, type TicketDetail, type TicketRow } from './settingsApi';

type Notify = { ok: (text: string) => void; fail: (text: string) => void };
const emptyTicket = (): TicketForm => ({ category: '', subject: '', description: '', priority: 'medium' });
const inputClass = 'mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';
const MAX_ATTACHMENT = 10 * 1024 * 1024;

export const Conversation: React.FC<{ detail: TicketDetail; base: 'center' | 'admin'; onReply?: (body: string) => Promise<void>; onAttach?: (file: File) => Promise<void>; attachmentsEnabled: boolean; notify: Notify; extra?: React.ReactNode }> = ({ detail, base, onReply, onAttach, attachmentsEnabled, notify, extra }) => {
  const [reply, setReply] = useState('');
  const [sending, setSending] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const closed = detail.ticket.status === 'closed';
  const send = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!onReply || reply.trim().length < 2) return;
    setSending(true);
    try { await onReply(reply.trim()); setReply(''); } catch { /* the caller shows the error; the text stays for another try */ } finally { setSending(false); }
  };
  const open = async (id: string, mediaType: string) => {
    try {
      await openStoredFile(`/api/${base === 'center' ? 'center/support' : 'admin/institute-support'}/attachments/${encodeURIComponent(id)}/content`, mediaType, `attachment.${extensionFor(mediaType)}`, 'download');
    } catch (error) { notify.fail(error instanceof Error ? error.message : 'The attachment could not be opened.'); }
  };
  const who = (side: string) => (side === 'support' ? 'ELTNOY Support' : base === 'admin' ? detail.ticket.instituteName ?? 'Organisation' : 'Your organisation');
  return (
    <div className="space-y-3">
      <div className="rounded-xl bg-slate-50 p-3 text-sm">
        <p className="text-xs font-semibold text-slate-500">{who('institute')} · {dateTimeText(detail.ticket.createdAt)}</p>
        <p className="mt-1 whitespace-pre-wrap break-words text-slate-800">{detail.ticket.description}</p>
      </div>
      <ol className="space-y-2" aria-label="Conversation">
        {detail.messages.map((message) => message.kind === 'status' ? (
          <li key={message.id} className="text-center text-xs text-slate-500">{dateTimeText(message.createdAt)} · ELTNOY Support set the status to <span className="font-bold">{TICKET_STATUS_LABEL[message.statusAfter as TicketStatus] ?? message.statusAfter}</span>{message.body ? `: ${message.body}` : ''}</li>
        ) : (
          <li key={message.id} className={`rounded-xl p-3 text-sm ${message.side === 'support' ? 'mr-6 border border-emerald-200 bg-emerald-50' : 'ml-6 border border-slate-200 bg-white'}`}>
            <p className="text-xs font-semibold text-slate-500">{who(message.side)} · {dateTimeText(message.createdAt)}</p>
            <p className="mt-1 whitespace-pre-wrap break-words text-slate-800">{message.body}</p>
          </li>
        ))}
        {!detail.messages.some((m) => m.kind === 'reply') && <li className="text-xs text-slate-500">No replies yet.</li>}
      </ol>
      {detail.attachments.length > 0 && (
        <ul className="flex flex-wrap gap-2 text-xs" aria-label="Attachments">
          {detail.attachments.map((a, index) => <li key={a.id}><button type="button" onClick={() => void open(a.id, a.mediaType)} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2 py-1 font-semibold text-slate-700"><Paperclip className="h-3.5 w-3.5" aria-hidden="true" />Attachment {index + 1} ({MEDIA_LABEL[a.mediaType] ?? 'file'}, {formatBytes(a.sizeBytes)}, {a.side === 'support' ? 'ELTNOY' : 'institute'})</button></li>)}
        </ul>
      )}
      {extra}
      {closed ? <p className="rounded-lg bg-slate-100 p-2 text-xs text-slate-600">This request is closed. {base === 'center' ? 'Create a new request if you still need help.' : ''}</p> : onReply && (
        <form onSubmit={(event) => void send(event)} className="space-y-2" aria-label="Reply">
          <label className="block text-xs font-bold text-slate-700">Reply<textarea className={inputClass} rows={3} maxLength={4000} value={reply} onChange={(event) => setReply(event.target.value)} /></label>
          <div className="flex flex-wrap items-center gap-2">
            <button type="submit" disabled={sending || reply.trim().length < 2} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-50"><Send className="h-4 w-4" aria-hidden="true" />{sending ? 'Sending…' : 'Send reply'}</button>
            {onAttach && attachmentsEnabled && <>
              <button type="button" onClick={() => file.current?.click()} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-700"><Paperclip className="h-4 w-4" aria-hidden="true" />Attach file</button>
              <input ref={file} type="file" className="sr-only" tabIndex={-1} aria-label="Choose attachment" accept={ACCEPT_DOCUMENTS} onChange={(event) => { const f = event.target.files?.[0]; event.target.value = ''; if (f) void onAttach(f); }} />
            </>}
          </div>
        </form>
      )}
    </div>
  );
};

export const SupportTab: React.FC<{ attachmentsEnabled: boolean; notify: Notify }> = ({ attachmentsEnabled, notify }) => {
  const [status, setStatus] = useState('');
  const tickets = useWorkspaceResource<{ tickets: TicketRow[]; counts: Record<string, number> }>(`/api/center/support/tickets${status ? `?status=${status}` : ''}`);
  const resources = useWorkspaceResource<{ resources: SupportResources }>('/api/center/support/resources');
  const [form, setForm] = useState<TicketForm>(emptyTicket);
  const [attachment, setAttachment] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [touched, setTouched] = useState(false);
  const [detail, setDetail] = useState<TicketDetail | null>(null);
  const issues = ticketIssues(form);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadDetail = async (id: string) => {
    try { setDetail(await apiRequest<TicketDetail>(`/api/center/support/tickets/${encodeURIComponent(id)}`)); } catch (error) { notify.fail(error instanceof Error ? error.message : 'The request could not be loaded.'); }
  };
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setTouched(true);
    if (issues.length) return;
    if (attachment && attachment.size > MAX_ATTACHMENT) { notify.fail('The attachment is larger than 10 MB.'); return; }
    setSubmitting(true);
    try {
      const { ticket } = await apiRequest<{ ticket: TicketRow }>('/api/center/support/tickets', { method: 'POST', body: JSON.stringify({ category: form.category, subject: form.subject.trim(), description: form.description.trim(), priority: form.priority }) });
      let note = '';
      if (attachment) {
        try { await uploadFile(`/api/center/support/tickets/${encodeURIComponent(ticket.id)}/attachments`, 'POST', attachment); } catch (error) { note = ` The attachment was not added: ${error instanceof Error ? error.message : 'upload failed'}`; }
      }
      setForm(emptyTicket()); setAttachment(null); setTouched(false);
      tickets.reload();
      notify.ok(`Request ${ticket.code} submitted to ELTNOY Support.${note}`);
    } catch (error) {
      notify.fail(error instanceof Error ? error.message : 'The request could not be submitted.');
    } finally {
      setSubmitting(false);
    }
  };
  const set = (key: keyof TicketForm) => (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [key]: event.target.value }));
  const res = resources.state.status === 'success' ? resources.state.data.resources : null;
  const list = tickets.state.status === 'success' ? tickets.state.data.tickets : [];

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1.2fr_1.3fr_1fr]">
      <Panel title="Support & Help" description="Get help, raise a request or contact the ELTNOY support team.">
        <form onSubmit={(event) => void submit(event)} className="space-y-3" aria-label="Create support request" noValidate>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-xs font-bold text-slate-700">Category *<select className={`${selectClass} mt-1`} value={form.category} onChange={set('category')}><option value="">Select category</option>{TICKET_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}</select></label>
            <label className="text-xs font-bold text-slate-700">Priority<select className={`${selectClass} mt-1`} value={form.priority} onChange={set('priority')}>{INSTITUTE_TICKET_PRIORITIES.map((p) => <option key={p} value={p}>{p[0].toUpperCase() + p.slice(1)}</option>)}</select></label>
          </div>
          <label className="block text-xs font-bold text-slate-700">Subject *<input className={inputClass} maxLength={180} value={form.subject} onChange={set('subject')} placeholder="Enter request subject" /></label>
          <label className="block text-xs font-bold text-slate-700">Description *<textarea className={inputClass} rows={4} maxLength={4000} value={form.description} onChange={set('description')} placeholder="Describe your issue in detail…" /></label>
          <div className="flex flex-wrap items-center justify-between gap-2">
            {attachmentsEnabled ? (
              <div className="text-xs text-slate-600">
                <button type="button" onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1 font-bold text-slate-700"><Paperclip className="h-4 w-4" aria-hidden="true" />{attachment ? `${MEDIA_LABEL[attachment.type] ?? 'File'}, ${formatBytes(attachment.size)}` : 'Attach file (optional)'}</button>
                {attachment && <button type="button" onClick={() => setAttachment(null)} className="ml-2 font-bold text-rose-700">Remove</button>}
                <p>PDF, JPG, PNG (max 10 MB)</p>
                <input ref={fileRef} type="file" className="sr-only" tabIndex={-1} aria-label="Choose attachment" accept={ACCEPT_DOCUMENTS} onChange={(event) => { setAttachment(event.target.files?.[0] ?? null); event.target.value = ''; }} />
              </div>
            ) : <p className="text-xs text-slate-500">Attachments are not available yet on this server.</p>}
            <button type="submit" disabled={submitting} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-60"><Send className="h-4 w-4" aria-hidden="true" />{submitting ? 'Submitting…' : 'Submit Request'}</button>
          </div>
          {touched && issues.length > 0 && <ul className="list-disc space-y-0.5 pl-5 text-xs text-rose-800" role="alert">{issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>}
        </form>
      </Panel>

      <Panel title="My Support Requests" actions={<label className="text-xs font-bold text-slate-700"><span className="sr-only">Filter by status</span><select className={`${selectClass} w-40`} value={status} onChange={(event) => { setStatus(event.target.value); setDetail(null); }}><option value="">All statuses</option>{TICKET_STATUSES.map((s) => <option key={s} value={s}>{TICKET_STATUS_LABEL[s]}</option>)}</select></label>}>
        {tickets.state.status === 'loading' && <Skeleton rows={3} label="Loading requests" />}
        {tickets.state.status === 'error' && <ErrorBox message={tickets.state.message} onRetry={tickets.reload} />}
        {tickets.state.status === 'success' && (list.length === 0 ? <Empty>{status ? 'No requests with this status.' : 'You have not raised any support request yet.'}</Empty> : (
          <ul className="divide-y divide-slate-100">
            {list.map((t) => (
              <li key={t.id} className="py-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-500">#{t.code} · {t.category}</p>
                    <p className="break-words text-sm font-semibold text-slate-900">{t.subject}</p>
                    <p className="text-xs text-slate-500">Created {dateText(t.createdAt)} · Updated {dateTimeText(t.updatedAt)}{t.lastReplySide === 'support' ? ' · ELTNOY replied' : ''}</p>
                  </div>
                  <div className="flex items-center gap-2"><Badge tone={TICKET_TONE[t.status] ?? 'slate'}>{TICKET_STATUS_LABEL[t.status as TicketStatus] ?? t.status}</Badge>
                    <button type="button" aria-expanded={detail?.ticket.id === t.id} onClick={() => (detail?.ticket.id === t.id ? setDetail(null) : void loadDetail(t.id))} className="text-xs font-bold text-blue-800">{detail?.ticket.id === t.id ? 'Hide' : 'View conversation'}</button></div>
                </div>
                {detail?.ticket.id === t.id && (
                  <div className="mt-3">
                    <Conversation detail={detail} base="center" attachmentsEnabled={attachmentsEnabled} notify={notify}
                      onReply={async (text) => {
                        try { await apiRequest(`/api/center/support/tickets/${encodeURIComponent(t.id)}/messages`, { method: 'POST', body: JSON.stringify({ body: text }) }); await loadDetail(t.id); tickets.reload(); notify.ok('Reply sent to ELTNOY Support.'); } catch (error) { notify.fail(error instanceof Error ? error.message : 'The reply could not be sent.'); throw error; }
                      }}
                      onAttach={async (f) => {
                        try { await uploadFile(`/api/center/support/tickets/${encodeURIComponent(t.id)}/attachments`, 'POST', f); await loadDetail(t.id); notify.ok('Attachment added.'); } catch (error) { notify.fail(error instanceof Error ? error.message : 'The attachment could not be added.'); }
                      }} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        ))}
      </Panel>

      <Panel title="Help Resources">
        {resources.state.status === 'loading' && <Skeleton rows={3} label="Loading help resources" />}
        {resources.state.status === 'error' && <ErrorBox message={resources.state.message} onRetry={resources.reload} />}
        {res && (
          <ul className="space-y-3 text-sm">
            <Resource icon={<HelpCircle className="h-5 w-5" />} title="FAQs & Help Center" text="Answers to common questions." href={res.faqUrl} />
            <Resource icon={<BookOpen className="h-5 w-5" />} title="User Guides" text="Step-by-step guides for organisation users." href={res.guidesUrl} />
            <Resource icon={<Video className="h-5 w-5" />} title="Video Tutorials" text="Learn with short video tutorials." href={res.videosUrl} />
            <li className="flex gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-700" aria-hidden="true"><Phone className="h-5 w-5" /></span>
              <div className="min-w-0"><p className="font-bold text-slate-900">Contact ELTNOY Support</p>
                {res.supportEmail ? <a href={`mailto:${res.supportEmail}`} className="flex items-center gap-1 break-all text-xs font-semibold text-blue-800"><Mail className="h-3.5 w-3.5" aria-hidden="true" />{res.supportEmail}</a> : <p className="text-xs text-slate-500">E-mail not published yet.</p>}
                {res.supportPhone ? <a href={`tel:${res.supportPhone.replace(/[\s-]/g, '')}`} className="text-xs font-semibold text-blue-800">{res.supportPhone}</a> : <p className="text-xs text-slate-500">Phone number not published yet.</p>}
              </div>
            </li>
          </ul>
        )}
      </Panel>
    </div>
  );
};

const Resource: React.FC<{ icon: React.ReactNode; title: string; text: string; href: string }> = ({ icon, title, text, href }) => (
  <li className="flex gap-3">
    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-emerald-50 text-emerald-700" aria-hidden="true">{icon}</span>
    <div className="min-w-0">
      {href ? <a href={href} target="_blank" rel="noopener noreferrer" className="font-bold text-blue-800 hover:underline">{title}</a> : <p className="font-bold text-slate-900">{title}</p>}
      <p className="text-xs text-slate-500">{href ? text : 'Not published yet.'}</p>
    </div>
  </li>
);
