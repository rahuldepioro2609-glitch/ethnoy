// Question sets tab (GET/POST /api/center/question-sets): the Institute's sets of ELTNOY-approved questions, with
// search, active / archived filter, create, and the detail view. Sets feed the paper builder (stage 4).
import React, { useEffect, useState } from 'react';
import { FolderPlus, Search } from 'lucide-react';
import { ApiError } from '../../../api';
import { indianDate } from '../../../utils/applicantsView';
import { questionSetListPath, questionSetMix, type QuestionSetSummary } from '../../../utils/questionBankView';
import { Badge, Empty, ErrorBox, Pager, Skeleton, selectClass } from '../finance/parts';
import { sendWorkspaceWrite, useWorkspaceResource } from '../useWorkspaceResource';
import { QuestionSetDetail } from './QuestionSetDetail';

export const QuestionSetsTab: React.FC<{ refreshKey: number; createRequested: boolean; onCreateOpened: () => void; onChanged: () => void }> = ({ refreshKey, createRequested, onCreateOpened, onChanged }) => {
  const [status, setStatus] = useState<'active' | 'archived' | 'all'>('active');
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const [form, setForm] = useState<{ name: string; description: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const list = useWorkspaceResource<{ sets: QuestionSetSummary[]; total: number; page: number; pageSize: number; counts: { active: number; archived: number } }>(questionSetListPath({ search, status, page }));
  useEffect(() => { list.reload(); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // One-shot: the "Create question set" card opens the form once, not every time the tab is shown again.
  useEffect(() => { if (createRequested) { setOpenId(null); setForm({ name: '', description: '' }); setMessage(null); onCreateOpened(); } }, [createRequested]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const timer = window.setTimeout(() => { if (search !== searchText.trim()) { setSearch(searchText.trim()); setPage(1); } }, 350);
    return () => window.clearTimeout(timer);
  }, [searchText, search]);

  const create = async () => {
    if (!form) return;
    setBusy(true); setMessage(null);
    try {
      const result = await sendWorkspaceWrite<{ set: { id: string; name: string } }>('/api/center/question-sets', 'POST', form);
      setForm(null);
      list.reload();
      onChanged();
      setOpenId(result.set.id);
    } catch (error) {
      setMessage({ ok: false, text: error instanceof ApiError || error instanceof Error ? error.message : 'The question set could not be created.' });
    } finally { setBusy(false); }
  };

  if (openId) return <QuestionSetDetail setId={openId} onBack={() => { setOpenId(null); list.reload(); }} onChanged={onChanged} />;
  const data = list.state.status === 'success' ? list.state.data : null;
  return (
    <section className="rounded-2xl border border-slate-200 bg-white shadow-sm" aria-label="Question sets">
      <div className="flex flex-wrap items-end gap-3 border-b border-slate-100 p-4">
        <div role="tablist" aria-label="Set status" className="flex gap-1 rounded-xl border border-slate-200 p-1">
          {([['active', 'Active'], ['archived', 'Archived'], ['all', 'All']] as const).map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={status === key} onClick={() => { setStatus(key); setPage(1); }} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${status === key ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200' : 'text-slate-600'}`}>
              {label}{data && key !== 'all' && <span className="ml-1 text-slate-500">({data.counts[key]})</span>}
            </button>
          ))}
        </div>
        <label className="min-w-[200px] flex-1 text-xs font-bold text-slate-700">Search<div className="relative mt-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" /><input type="search" maxLength={100} className={`${selectClass} pl-9`} value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Set name or description" /></div></label>
        <button type="button" onClick={() => { setForm({ name: '', description: '' }); setMessage(null); }} className="inline-flex items-center gap-1.5 rounded-lg bg-brand-700 px-3 py-2 text-sm font-bold text-white"><FolderPlus className="h-4 w-4" aria-hidden="true" />Create question set</button>
      </div>
      {form && (
        <div className="grid gap-2 border-b border-slate-100 bg-emerald-50/40 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]" aria-label="New question set">
          <label className="text-xs font-bold text-slate-700">Name<span className="text-rose-600">*</span><input autoFocus className={`${selectClass} mt-1`} maxLength={120} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="e.g. Biology – cells, set A" /></label>
          <label className="text-xs font-bold text-slate-700">Description<input className={`${selectClass} mt-1`} maxLength={500} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Optional" /></label>
          <div className="flex items-end gap-2"><button type="button" disabled={busy || form.name.trim().length < 3} onClick={() => void create()} className="rounded-lg bg-eltnoy-navy-800 px-3 py-2 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Creating…' : 'Create'}</button><button type="button" onClick={() => setForm(null)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-bold text-slate-700">Cancel</button></div>
          <p className="text-xs text-slate-500 sm:col-span-3">A set groups questions ELTNOY has approved, for example by subject or topic, to build papers from later.</p>
        </div>
      )}
      {message && <p role={message.ok ? 'status' : 'alert'} className={`mx-4 mt-3 rounded-lg p-2 text-sm ${message.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'}`}>{message.text}</p>}
      <div className="p-4">
        {list.state.status === 'loading' && <Skeleton rows={3} label="Loading question sets" />}
        {list.state.status === 'error' && <ErrorBox message={list.state.message} onRetry={list.reload} />}
        {data && (data.sets.length === 0 ? <Empty>{search || status !== 'active' ? 'No question sets match.' : 'No question sets yet. Create one, then add approved questions to it.'}</Empty> : (
          <ul className="grid gap-3 md:grid-cols-2">
            {data.sets.map((set) => (
              <li key={set.id}>
                <button type="button" onClick={() => setOpenId(set.id)} className="h-full w-full rounded-xl border border-slate-200 p-3 text-left transition hover:border-brand-300 hover:bg-brand-50/30">
                  <span className="flex flex-wrap items-center gap-2"><span className="font-extrabold text-slate-900">{set.name}</span><span className="font-mono text-xs text-slate-500">{set.set_code}</span>{set.status === 'archived' && <Badge tone="slate">Archived</Badge>}</span>
                  {set.description && <span className="mt-0.5 block truncate text-xs text-slate-600">{set.description}</span>}
                  <span className="mt-1 block text-sm text-slate-800">{questionSetMix(set)}</span>
                  <span className="mt-0.5 block text-xs text-slate-500">{(set.subjects ?? []).slice(0, 4).join(', ')}{(set.subjects?.length ?? 0) > 4 ? ' …' : ''}{set.subjects?.length ? ' · ' : ''}updated {indianDate(set.updated_at)}</span>
                </button>
              </li>
            ))}
          </ul>
        ))}
        {data && data.total > data.pageSize && <div className="mt-3"><Pager page={data.page} pageSize={data.pageSize} total={data.total} noun="question sets" onPage={setPage} /></div>}
      </div>
    </section>
  );
};
