import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../../api';
import { CheckCircle2, Clock3, RefreshCw, Send, XCircle } from 'lucide-react';
import { LiveMetricStrip } from './LiveMetricStrip';

type ApprovalItem = {
  id: string;
  module: string;
  source_record_id: string | null;
  owner_id: string;
  status: string;
  current_version: number;
  published_version: number | null;
  created_at: string;
  payload: Record<string, unknown>;
  review_comment?: string | null;
  owner_name?: string;
  owner_login_id?: string | null;
  owner_email?: string;
  payment_verified?: boolean;
  payment_verified_by?: string | null;
};

const publiclyPublishable = new Set(['exam_forms', 'latest_updates', 'mock_tests']);
const verificationSources = [
  ['bank_statement', 'Bank statement'],
  ['payment_gateway_dashboard', 'Payment gateway dashboard'],
  ['merchant_statement', 'Merchant statement'],
  ['other_trusted_source', 'Other trusted transaction source'],
] as const;

export function CentralApprovalQueue() {
  const [items, setItems] = useState<ApprovalItem[]>([]);
  const [comments, setComments] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [moduleFilter, setModuleFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [historyId, setHistoryId] = useState<string | null>(null);
  const [history, setHistory] = useState<Record<string, Array<Record<string, unknown>>>>({});

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: '30' });
      if (search) params.set('search', search);
      if (moduleFilter) params.set('module', moduleFilter);
      if (statusFilter) params.set('status', statusFilter);
      const response = await apiRequest<{ items: ApprovalItem[]; total: number }>(`/api/admin/approvals?${params}`);
      setItems(response.items);
      setTotal(response.total);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The approval queue could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [moduleFilter, page, search, statusFilter]);

  useEffect(() => { void refresh(); }, [refresh]);

  const act = async (item: ApprovalItem, operation: 'review' | 'publish', status?: string) => {
    const comment = comments[item.id]?.trim() || '';
    if (operation === 'review' && (status === 'rejected' || status === 'changes_requested') && comment.length < 3) {
      setError('Add a reason before rejecting or requesting changes.');
      return;
    }
    const action = operation === 'publish' ? 'publish this approved public content'
      : status === 'approved' ? 'approve this submission'
        : status === 'rejected' ? 'reject this submission'
          : status === 'changes_requested' ? 'request changes for this submission'
            : 'mark this submission under review';
    if (!window.confirm(`Are you sure you want to ${action}?`)) return;
    setBusyId(item.id);
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/admin/approvals/${encodeURIComponent(item.id)}/${operation}`, {
        method: 'POST',
        ...(operation === 'review' ? { body: JSON.stringify({ status, comment }) } : { body: JSON.stringify({}) }),
      });
      setNotice(operation === 'publish' ? 'Approved content published.' : `Approval status updated to ${status?.replaceAll('_', ' ')}.`);
      setComments((values) => ({ ...values, [item.id]: '' }));
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The approval action could not be completed.');
    } finally {
      setBusyId(null);
    }
  };

  const loadHistory = async (item: ApprovalItem) => {
    if (historyId === item.id) {
      setHistoryId(null);
      return;
    }
    setHistoryId(item.id);
    if (history[item.id]) return;
    try {
      const result = await apiRequest<{ history: Array<Record<string, unknown>> }>(
        `/api/approvals/${encodeURIComponent(item.id)}/history`,
      );
      setHistory((current) => ({ ...current, [item.id]: result.history }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Review history could not be loaded.');
    }
  };

  const pendingOnPage = items.filter((item) => item.status === 'pending_review' || item.status === 'under_review').length;
  const approvedOnPage = items.filter((item) => item.status === 'approved').length;
  const publishedOnPage = items.filter((item) => item.published_version != null).length;

  const verifyPayment = async (event: React.FormEvent<HTMLFormElement>, item: ApprovalItem) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const note = String(form.get('verificationNote') || '').trim();
    if (note.length < 10) {
      setError('Provide at least 10 characters describing how the trusted transaction source was checked.');
      return;
    }
    if (!window.confirm('Record that you independently verified this payment against the selected trusted source? A different Super Admin must approve the credit.')) return;
    setBusyId(item.id);
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/admin/approvals/${encodeURIComponent(item.id)}/verify-payment`, {
        method: 'POST',
        body: JSON.stringify({
          verificationSource: String(form.get('verificationSource') || ''),
          transactionReference: String(form.get('transactionReference') || '').trim(),
          amountPaise: Number(item.payload.amountPaise),
          verificationNote: note,
        }),
      });
      setNotice('Trusted-source verification recorded. A different Super Admin must approve the credit.');
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Payment verification could not be recorded.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section aria-labelledby="central-approval-heading" className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div>
          <h2 id="central-approval-heading" className="text-lg font-extrabold text-[#2A1B6B]">Central approval queue</h2>
          <p className="mt-1 text-sm text-slate-600">Review source-linked submissions. Only eligible public content can be published.</p>
        </div>
        <button type="button" onClick={() => void refresh()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-700 disabled:opacity-60">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </header>
      {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {!loading && !error && <LiveMetricStrip items={[
        { label: 'Matching submissions', value: total },
        { label: 'Pending on this page', value: pendingOnPage },
        { label: 'Approved on this page', value: approvedOnPage },
        { label: 'Published on this page', value: publishedOnPage },
      ]} />}
      <form onSubmit={(event) => { event.preventDefault(); setPage(1); setSearch(searchInput.trim()); }} className="grid gap-2 rounded-2xl border border-eltnoy-border bg-white p-4 shadow-sm sm:grid-cols-[1fr_180px_180px_auto]">
        <input value={searchInput} onChange={(event) => setSearchInput(event.target.value)} maxLength={120} placeholder="Search organisation, submission, or reference" aria-label="Search approval queue" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        <select value={moduleFilter} onChange={(event) => { setModuleFilter(event.target.value); setPage(1); }} aria-label="Filter by submission type" className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
          <option value="">All submission types</option>
          {['institute_registration','institute_approvals','exam_forms','latest_updates','question_papers','results','admit_cards','merit_lists','institution_documents','payment_wallet_requests'].map((module) => <option key={module} value={module}>{module.replaceAll('_', ' ')}</option>)}
        </select>
        <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }} aria-label="Filter by status" className="rounded-lg border border-slate-300 px-3 py-2 text-sm">
          <option value="">All statuses</option>
          {['pending_review','under_review','approved','rejected','changes_requested','published'].map((status) => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}
        </select>
        <button type="submit" className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-bold text-white hover:bg-brand-600">Search</button>
      </form>
      {loading ? <p role="status" className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">Loading approval items…</p>
        : items.length === 0 ? <p className="rounded-xl border border-slate-200 bg-white p-5 text-sm text-slate-600">There are no approval items.</p>
          : <div className="space-y-3">{items.map((item) => {
            const pending = item.status === 'pending_review' || item.status === 'under_review';
            const canPublish = item.status === 'approved' && publiclyPublishable.has(item.module);
            const walletCredit = item.module === 'payment_wallet_requests' && item.payload?.requestType === 'credit';
            const attachedDocument = typeof item.payload?.documentReference === 'string'
              ? item.payload.documentReference
              : '';
            return <article key={item.id} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-extrabold capitalize text-[#2A1B6B]">{item.module.replaceAll('_', ' ')}</h3>
                    <span className="rounded-full bg-violet-50 px-2.5 py-1 text-xs font-bold capitalize text-violet-800">{item.status.replaceAll('_', ' ')}</span>
                    <span className="text-xs text-slate-500">Version {item.current_version}</span>
                  </div>
                  <p className="mt-1 break-words text-xs text-slate-500">{item.owner_name || 'Owner'}{item.owner_login_id ? ` · ${item.owner_login_id}` : item.owner_email ? ` · ${item.owner_email}` : ''} · ID {item.owner_id}{item.source_record_id ? ` · Record ${item.source_record_id}` : ''}</p>
                  <p className="mt-1 text-xs text-slate-500">Submitted {new Date(String(item.created_at)).toLocaleString()}</p>
                  <p className="mt-2 break-words text-sm text-slate-700">{String(item.payload?.title || item.payload?.displayName || item.payload?.requestType || item.payload?.examCode || item.payload?.applicationId || 'Submission')}</p>
                  {Boolean(attachedDocument) && <p className="mt-2 break-all text-xs text-slate-600">Attached document reference: {attachedDocument}</p>}
                  <dl className="mt-3 grid gap-x-5 gap-y-1 text-xs sm:grid-cols-2">
                    {Object.entries(item.payload || {}).filter(([key]) => !['title','displayName','documentReference'].includes(key)).map(([key, value]) => <div key={key} className="flex gap-2"><dt className="shrink-0 font-semibold capitalize text-slate-600">{key.replaceAll('_', ' ')}:</dt><dd className="min-w-0 break-words text-slate-700">{String(value ?? '—')}</dd></div>)}
                  </dl>
                  {item.review_comment && <p className="mt-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-950"><strong>Previous review note:</strong> {item.review_comment}</p>}
                </div>
                {item.published_version != null && <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700"><CheckCircle2 className="h-4 w-4" /> Published v{item.published_version}</span>}
              </div>
              <button type="button" onClick={() => void loadHistory(item)} className="mt-3 text-xs font-bold text-purple-800 underline">{historyId === item.id ? 'Hide history' : 'View complete history'}</button>
              {historyId === item.id && <ol className="mt-3 space-y-2 border-l-2 border-slate-200 pl-4">{(history[item.id] || []).map((entry, index) => <li key={`${String(entry.id)}-${index}`} className="text-xs text-slate-700"><strong>{String(entry.from_status || 'created')} → {String(entry.to_status).replaceAll('_', ' ')}</strong> · {String(entry.actor_id)} · {new Date(String(entry.created_at)).toLocaleString()}{entry.comment ? <p className="mt-1 whitespace-pre-wrap">{String(entry.comment)}</p> : null}</li>)}</ol>}
              {walletCredit && pending && !item.payment_verified && <form onSubmit={(event) => void verifyPayment(event, item)} className="mt-4 grid gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 sm:grid-cols-2">
                <p className="sm:col-span-2 text-sm font-bold text-amber-950">Manual trusted-source verification — no payment gateway is connected.</p>
                <label className="text-xs font-semibold text-slate-700">Trusted source
                  <select name="verificationSource" required className="mt-1 block w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm">{verificationSources.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select>
                </label>
                <label className="text-xs font-semibold text-slate-700">Requested amount
                  <input value={`₹${(Number(item.payload.amountPaise) / 100).toFixed(2)}`} readOnly className="mt-1 block w-full rounded border border-slate-300 bg-slate-100 px-3 py-2 text-sm" />
                </label>
                <label className="text-xs font-semibold text-slate-700">Transaction reference
                  <input name="transactionReference" required minLength={3} maxLength={120} pattern="[A-Za-z0-9._/-]+" defaultValue={String(item.payload.reference || '')} className="mt-1 block w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm" />
                </label>
                <label className="text-xs font-semibold text-slate-700">Verification notes
                  <textarea name="verificationNote" required minLength={10} maxLength={1000} rows={2} className="mt-1 block w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm" placeholder="State how the reference and exact amount were verified in the trusted source." />
                </label>
                <button type="submit" disabled={busyId === item.id} className="rounded bg-amber-800 px-3 py-2 text-sm font-bold text-white disabled:opacity-60">Record verification</button>
              </form>}
              {walletCredit && item.payment_verified && <p className="mt-3 rounded bg-emerald-50 p-3 text-xs text-emerald-900">Payment verified by Super Admin {item.payment_verified_by || ''}. Approval by a different Super Admin is required to post the credit.</p>}
              {pending && <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
                <label className="block text-sm font-semibold text-slate-700">Review note
                  <textarea value={comments[item.id] || ''} onChange={(event) => setComments((values) => ({ ...values, [item.id]: event.target.value }))} maxLength={2000} rows={2} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Required for rejection or requested changes" />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={busyId === item.id} onClick={() => void act(item, 'review', 'under_review')} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-700 disabled:opacity-60"><Clock3 className="h-4 w-4" /> Mark in review</button>
                  <button type="button" disabled={busyId === item.id || (walletCredit && !item.payment_verified)} onClick={() => void act(item, 'review', 'approved')} className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white disabled:opacity-60"><CheckCircle2 className="h-4 w-4" /> Approve</button>
                  <button type="button" disabled={busyId === item.id} onClick={() => void act(item, 'review', 'changes_requested')} className="inline-flex items-center gap-1 rounded-lg border border-amber-300 px-3 py-2 text-sm font-bold text-amber-900 disabled:opacity-60"><Send className="h-4 w-4" /> Request changes</button>
                  <button type="button" disabled={busyId === item.id} onClick={() => void act(item, 'review', 'rejected')} className="inline-flex items-center gap-1 rounded-lg border border-rose-300 px-3 py-2 text-sm font-bold text-rose-700 disabled:opacity-60"><XCircle className="h-4 w-4" /> Reject</button>
                </div>
              </div>}
              {canPublish && <div className="mt-4 border-t border-slate-100 pt-4"><button type="button" disabled={busyId === item.id} onClick={() => void act(item, 'publish')} className="rounded-lg bg-purple-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-60">Publish approved version</button></div>}
            </article>;
          })}</div>}
      {!loading && total > 0 && <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3 text-sm">
        <span className="text-slate-600">Page {page} · {total} matching submissions</span>
        <div className="flex gap-2">
          <button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)} className="rounded border border-slate-300 px-3 py-1.5 font-semibold disabled:opacity-50">Previous</button>
          <button type="button" disabled={page * 30 >= total} onClick={() => setPage((value) => value + 1)} className="rounded border border-slate-300 px-3 py-1.5 font-semibold disabled:opacity-50">Next</button>
        </div>
      </div>}
    </section>
  );
}
