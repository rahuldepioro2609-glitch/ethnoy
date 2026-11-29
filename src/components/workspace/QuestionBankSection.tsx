// Institute Workspace → Question Bank. Questions (server-side search, details, edit and resubmit, bulk moves),
// papers (the existing blueprint builder) and tender requests, with real counts, a workflow guide drawn from the
// data and recent activity from the Institute's own history. ELTNOY Super Admins approve questions (Product Owner
// decision 2026-11-29). Stage 2 adds bulk add, Excel / CSV import and import history; stage 3 adds question sets
// (groups of approved questions); stage 4 adds the section-based paper builder (papers from question sets).
import React, { useState } from 'react';
import { CheckCircle2, Circle, Clock3, FileSpreadsheet, FileText, FolderOpen, FolderPlus, Gavel, History, Layers, ListPlus, Lock, Plus, ShieldCheck, XCircle } from 'lucide-react';
import { indianDateTime } from '../../utils/applicantsView';
import { QUESTION_EVENT_LABEL, editorFromQuestion } from '../../utils/questionBankView';
import { BulkAddPanel } from './questionBank/BulkAddPanel';
import { ImportHistoryTab } from './questionBank/ImportHistoryTab';
import { ImportPanel } from './questionBank/ImportPanel';
import { QuestionEditor } from './questionBank/QuestionEditor';
import { PapersTab } from './papers/PapersTab';
import { QuestionSetsTab } from './questionBank/QuestionSetsTab';
import { QuestionsTab, type Counts } from './questionBank/QuestionsTab';
import { TenderPanel } from './tenders/TenderPanel';
import { useWorkspaceResource } from './useWorkspaceResource';

type Tab = 'questions' | 'sets' | 'papers' | 'imports' | 'tenders';
interface Activity { id: string; kind: string; action: string; actor_role: string; detail: string; created_at: string; subject: string }

const Stat: React.FC<{ label: string; value: number | undefined; tone: string; icon: React.ReactNode }> = ({ label, value, tone, icon }) => (
  <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${tone}`} aria-hidden="true">{icon}</span>
    <div><p className="text-xl font-black text-slate-900">{value === undefined ? '—' : value.toLocaleString('en-IN')}</p><p className="text-xs font-semibold text-slate-500">{label}</p></div>
  </div>
);

const ActionCard: React.FC<{ title: string; text: string; icon: React.ReactNode; primary?: boolean; onClick: () => void }> = ({ title, text, icon, primary, onClick }) => (
  <button type="button" onClick={onClick} className={`flex flex-col items-center gap-1 rounded-2xl border p-4 text-center shadow-sm transition hover:-translate-y-0.5 ${primary ? 'border-emerald-300 bg-emerald-50' : 'border-slate-200 bg-white hover:border-slate-300'}`}>
    <span className="text-[#0B2E59]" aria-hidden="true">{icon}</span>
    <span className="text-sm font-extrabold text-slate-900">{title}</span>
    <span className="text-xs text-slate-500">{text}</span>
  </button>
);

export const QuestionBankSection: React.FC = () => {
  const [tab, setTab] = useState<Tab>('questions');
  const [counts, setCounts] = useState<Counts | null>(null);
  const [editor, setEditor] = useState<null | 'new' | Record<string, unknown>>(null);
  const [panel, setPanel] = useState<null | 'bulk' | 'import'>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [createSet, setCreateSet] = useState(false);
  const [createPaper, setCreatePaper] = useState(false);
  const activity = useWorkspaceResource<{ activity: Activity[] }>('/api/center/questions/activity');
  const changed = () => { setRefreshKey((value) => value + 1); activity.reload(); };

  const steps = [
    { title: 'Add questions', text: 'Write, bulk add, import or collect them through a tender', done: (counts?.total ?? 0) > 0, available: true },
    { title: 'Review & approval', text: 'ELTNOY reviews and approves', done: (counts?.approved ?? 0) > 0, available: true },
    { title: 'Create question set', text: 'Group approved questions by subject or topic', done: (counts?.sets ?? 0) > 0, available: true },
    { title: 'Build question paper', text: 'Plan sections from question sets and generate versions', done: (counts?.papers ?? 0) > 0, available: true },
  ];

  return (
    <div className="space-y-4">
      <div>
        <p className="text-xs font-semibold text-slate-500">Institute Workspace › Question Bank</p>
        <h2 className="text-2xl font-black text-[#0B2E59]">Question Bank</h2>
        <p className="text-sm text-slate-600">Build, manage and organise a question repository for your examinations. ELTNOY reviews and approves every question.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6" aria-live="polite">
        <Stat label="Total questions" value={counts?.total} tone="bg-blue-50 text-blue-700" icon={<Layers className="h-5 w-5" />} />
        <Stat label="Approved" value={counts?.approved} tone="bg-emerald-600 text-white" icon={<CheckCircle2 className="h-5 w-5" />} />
        <Stat label="Under ELTNOY review" value={counts?.in_review} tone="bg-amber-400 text-white" icon={<Clock3 className="h-5 w-5" />} />
        <Stat label="Rejected" value={counts?.rejected} tone="bg-rose-600 text-white" icon={<XCircle className="h-5 w-5" />} />
        <Stat label="Drafts" value={counts?.draft} tone="bg-slate-100 text-slate-700" icon={<FileText className="h-5 w-5" />} />
        <Stat label="Papers" value={counts?.papers} tone="bg-violet-50 text-violet-700" icon={<FileText className="h-5 w-5" />} />
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="min-w-0 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <ActionCard primary title="Add question" text="Write a question and submit it for ELTNOY review" icon={<Plus className="h-6 w-6" />} onClick={() => { setTab('questions'); setPanel(null); setEditor('new'); setNotice(null); }} />
            <ActionCard title="Bulk add" text="Type several questions of one subject at once" icon={<ListPlus className="h-6 w-6" />} onClick={() => { setEditor(null); setPanel('bulk'); setNotice(null); }} />
            <ActionCard title="Import Excel / CSV" text="Upload up to 500 questions from the template" icon={<FileSpreadsheet className="h-6 w-6" />} onClick={() => { setEditor(null); setPanel('import'); setNotice(null); }} />
            <ActionCard title="Create question set" text="Group approved questions for papers" icon={<FolderPlus className="h-6 w-6" />} onClick={() => { setEditor(null); setPanel(null); setNotice(null); setTab('sets'); setCreateSet(true); }} />
            <ActionCard title="Build question paper" text="Sections from your question sets" icon={<FileText className="h-6 w-6" />} onClick={() => { setEditor(null); setPanel(null); setNotice(null); setTab('papers'); setCreatePaper(true); }} />
            <ActionCard title="Tender requests" text="Collect questions against a specification" icon={<Gavel className="h-6 w-6" />} onClick={() => setTab('tenders')} />
          </div>

          {editor && (
            <QuestionEditor
              key={editor === 'new' ? 'new' : String(editor.id)}
              editing={editor === 'new' ? null : { id: String(editor.id), version: Number(editor.version), form: editorFromQuestion(editor), tenderCode: (editor.tender_code as string | null) ?? null, wasRejected: editor.moderation_status === 'rejected' }}
              onCancel={() => setEditor(null)}
              onDone={(message) => { setEditor(null); setNotice(message); changed(); }}
            />
          )}
          {panel === 'bulk' && <BulkAddPanel onCancel={() => setPanel(null)} onDone={(message) => { setPanel(null); setNotice(message); setTab('questions'); changed(); }} />}
          {panel === 'import' && <ImportPanel onCancel={() => setPanel(null)} onDone={(message) => { setPanel(null); setNotice(message); setTab('imports'); changed(); }} />}
          {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{notice}</p>}

          <div role="tablist" aria-label="Question Bank sections" className="flex gap-1 overflow-x-auto border-b border-slate-200">
            {([['questions', 'Questions', <Layers key="i" className="h-4 w-4" />], ['sets', 'Question sets', <FolderOpen key="i" className="h-4 w-4" />], ['papers', 'Papers', <FileText key="i" className="h-4 w-4" />], ['imports', 'Import history', <History key="i" className="h-4 w-4" />], ['tenders', 'Tender requests', <Gavel key="i" className="h-4 w-4" />]] as const).map(([key, label, icon]) => (
              <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className={`flex shrink-0 items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-semibold ${tab === key ? 'border-emerald-600 text-emerald-800' : 'border-transparent text-slate-600 hover:text-slate-900'}`}>
                <span aria-hidden="true">{icon}</span>{label}
              </button>
            ))}
          </div>
          {/* Stays mounted (hidden) so the counts above stay current and filters survive a tab switch. */}
          <div hidden={tab !== 'questions'}><QuestionsTab refreshKey={refreshKey} onCounts={setCounts} onChanged={changed} onEdit={(question) => { setPanel(null); setEditor(question); setNotice(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }} /></div>
          {tab === 'sets' && <QuestionSetsTab refreshKey={refreshKey} createRequested={createSet} onCreateOpened={() => setCreateSet(false)} onChanged={changed} />}
          {tab === 'papers' && <PapersTab refreshKey={refreshKey} createRequested={createPaper} onCreateOpened={() => setCreatePaper(false)} onChanged={changed} />}
          {tab === 'imports' && <ImportHistoryTab refreshKey={refreshKey} />}
          {tab === 'tenders' && <TenderPanel />}
        </div>

        <aside className="space-y-4" aria-label="Question Bank guide">
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <h3 className="text-base font-extrabold text-[#0B2E59]">Question Bank workflow</h3>
            <ol className="mt-3 space-y-3">
              {steps.map((step, index) => (
                <li key={step.title} className="flex gap-3">
                  <span className="mt-0.5" aria-hidden="true">{!step.available ? <Lock className="h-5 w-5 text-slate-300" /> : step.done ? <CheckCircle2 className="h-5 w-5 text-emerald-600" /> : <Circle className="h-5 w-5 text-slate-300" />}</span>
                  <div><p className={`text-sm font-bold ${step.available ? 'text-slate-900' : 'text-slate-400'}`}>{index + 1}. {step.title}</p><p className="text-xs text-slate-500">{step.text}</p></div>
                  <span className="sr-only">{!step.available ? 'not available yet' : step.done ? 'done' : 'to do'}</span>
                </li>
              ))}
            </ol>
          </section>
          <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm" aria-label="Recent activity">
            <h3 className="text-base font-extrabold text-[#0B2E59]">Recent activity</h3>
            {activity.state.status === 'loading' && <p role="status" className="mt-2 text-xs text-slate-500">Loading…</p>}
            {activity.state.status === 'error' && <p role="alert" className="mt-2 text-xs text-rose-800">{activity.state.message}</p>}
            {activity.state.status === 'success' && (activity.state.data.activity.length === 0 ? <p className="mt-2 text-xs text-slate-500">No activity yet.</p> : (
              <ul className="mt-2 space-y-2">
                {activity.state.data.activity.map((item) => (
                  <li key={item.id} className="flex gap-2 text-sm">
                    <span className="mt-0.5" aria-hidden="true">{item.actor_role === 'eltnoy' ? <ShieldCheck className="h-4 w-4 text-emerald-600" /> : item.kind === 'tender' ? <Gavel className="h-4 w-4 text-sky-700" /> : <FileText className="h-4 w-4 text-slate-500" />}</span>
                    <div className="min-w-0"><p className="font-semibold text-slate-800">{item.subject}: {QUESTION_EVENT_LABEL[item.action] ?? item.action}</p><p className="text-[11px] text-slate-500">{item.actor_role === 'eltnoy' ? 'ELTNOY · ' : ''}{indianDateTime(item.created_at)}</p></div>
                  </li>
                ))}
              </ul>
            ))}
          </section>
          <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600">ELTNOY approves every question. Submitting finished papers to ELTNOY is not available yet.</p>
        </aside>
      </div>
    </div>
  );
};
