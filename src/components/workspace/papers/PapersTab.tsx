// Papers tab: section-based papers built from question sets (GET/POST /api/center/papers), with the earlier
// simple paper blueprints kept below so nothing already made is hidden.
import React, { useEffect, useState } from 'react';
import { FilePlus2, Search } from 'lucide-react';
import { indianDate } from '../../../utils/applicantsView';
import { emptyPaper } from '../../../utils/paperBuilderView';
import { Badge, Empty, ErrorBox, Pager, Skeleton, selectClass } from '../finance/parts';
import { QuestionBankPanel } from '../QuestionBankPanel';
import { useWorkspaceResource } from '../useWorkspaceResource';
import { PaperDetail, type PaperRow } from './PaperDetail';
import { PaperPlanEditor } from './PaperPlanEditor';

interface ListRow extends PaperRow { builds: number; last_question_count: number | null; last_total_marks: string | null }

export const PapersTab: React.FC<{ refreshKey: number; createRequested: boolean; onCreateOpened: () => void; onChanged: () => void }> = ({ refreshKey, createRequested, onCreateOpened, onChanged }) => {
  const [status, setStatus] = useState<'all' | 'draft' | 'final'>('all');
  const [searchText, setSearchText] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const params = new URLSearchParams({ ...(search ? { search } : {}), ...(status !== 'all' ? { status } : {}), ...(page > 1 ? { page: String(page) } : {}) }).toString();
  const list = useWorkspaceResource<{ papers: ListRow[]; total: number; page: number; pageSize: number; counts: { draft: number; final: number } }>(`/api/center/papers${params ? `?${params}` : ''}`);
  useEffect(() => { list.reload(); }, [refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (createRequested) { setOpenId(null); setCreating(true); onCreateOpened(); } }, [createRequested]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const timer = window.setTimeout(() => { if (search !== searchText.trim()) { setSearch(searchText.trim()); setPage(1); } }, 350);
    return () => window.clearTimeout(timer);
  }, [searchText, search]);

  if (creating) return <PaperPlanEditor initial={emptyPaper()} editing={null} onCancel={() => setCreating(false)} onSaved={(id) => { setCreating(false); setOpenId(id); list.reload(); onChanged(); }} />;
  if (openId) return <PaperDetail paperId={openId} onBack={() => { setOpenId(null); list.reload(); }} onChanged={onChanged} />;
  const data = list.state.status === 'success' ? list.state.data : null;
  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white shadow-sm" aria-label="Question papers">
        <div className="flex flex-wrap items-end gap-3 border-b border-slate-100 p-4">
          <div role="tablist" aria-label="Paper status" className="flex gap-1 rounded-xl border border-slate-200 p-1">
            {([['all', 'All'], ['draft', 'Draft'], ['final', 'Final']] as const).map(([key, label]) => (
              <button key={key} type="button" role="tab" aria-selected={status === key} onClick={() => { setStatus(key); setPage(1); }} className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${status === key ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200' : 'text-slate-600'}`}>
                {label}{data && key !== 'all' && <span className="ml-1 text-slate-500">({data.counts[key]})</span>}
              </button>
            ))}
          </div>
          <label className="min-w-[200px] flex-1 text-xs font-bold text-slate-700">Search<div className="relative mt-1"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden="true" /><input type="search" maxLength={100} className={`${selectClass} pl-9`} value={searchText} onChange={(event) => setSearchText(event.target.value)} placeholder="Paper title" /></div></label>
          <button type="button" onClick={() => setCreating(true)} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-2 text-sm font-bold text-white"><FilePlus2 className="h-4 w-4" aria-hidden="true" />Build question paper</button>
        </div>
        <div className="p-4">
          {list.state.status === 'loading' && <Skeleton rows={3} label="Loading papers" />}
          {list.state.status === 'error' && <ErrorBox message={list.state.message} onRetry={list.reload} />}
          {data && (data.papers.length === 0 ? <Empty>{search || status !== 'all' ? 'No papers match.' : 'No papers yet. Build one in sections from your question sets.'}</Empty> : (
            <ul className="grid gap-3 md:grid-cols-2">
              {data.papers.map((paper) => (
                <li key={paper.id}>
                  <button type="button" onClick={() => setOpenId(paper.id)} className="h-full w-full rounded-xl border border-slate-200 p-3 text-left transition hover:border-emerald-300 hover:bg-emerald-50/30">
                    <span className="flex flex-wrap items-center gap-2"><span className="font-extrabold text-slate-900">{paper.title}</span><span className="font-mono text-xs text-slate-500">{paper.paper_code}</span><Badge tone={paper.status === 'final' ? 'green' : 'amber'}>{paper.status === 'final' ? 'Final' : 'Draft'}</Badge></span>
                    <span className="mt-1 block text-sm text-slate-800">{paper.sections_json.length} section{paper.sections_json.length === 1 ? '' : 's'} · {paper.duration_minutes} min · {paper.builds ? `${paper.builds} version${paper.builds === 1 ? '' : 's'}, latest ${paper.last_question_count} questions, ${Number(paper.last_total_marks)} marks` : 'no version yet'}</span>
                    <span className="mt-0.5 block text-xs text-slate-500">{paper.exam_code ? `${paper.exam_code} · ` : ''}updated {indianDate(paper.updated_at)}</span>
                  </button>
                </li>
              ))}
            </ul>
          ))}
          {data && data.total > data.pageSize && <div className="mt-3"><Pager page={data.page} pageSize={data.pageSize} total={data.total} noun="papers" onPage={setPage} /></div>}
        </div>
      </section>
      <details className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
        <summary className="cursor-pointer text-sm font-bold text-slate-700">Earlier paper blueprints (simple lists of approved questions)</summary>
        <div className="mt-3"><QuestionBankPanel view="papers" /></div>
      </details>
    </div>
  );
};
