// Create or edit a section-based paper plan (POST /api/center/papers, PATCH /api/center/papers/:id). Each section
// draws from one of the Institute's active question sets: a number of questions picked at random (reproducible by
// seed when generated) or every approved question in the set, optionally by difficulty and with fixed marks.
import React, { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { ApiError, apiRequest } from '../../../api';
import { PAPER_MAX_SECTIONS, emptySection, paperBody, paperIssues, paperPlanTotals, paperWarnings, sectionAvailable, type PaperForm, type SectionForm } from '../../../utils/paperBuilderView';
import { questionSetListPath, type QuestionSetSummary } from '../../../utils/questionBankView';
import { DIFFICULTY_LABEL } from '../../../utils/workspaceQuestions';
import { selectClass } from '../finance/parts';
import { sendWorkspaceWrite } from '../useWorkspaceResource';

interface ExamOption { id: string; exam_code: string; title: string }
const errorText = (error: unknown) => (error instanceof ApiError || error instanceof Error ? error.message : 'The request could not be completed.');

export const PaperPlanEditor: React.FC<{ initial: PaperForm; editing: { id: string; version: number } | null; onSaved: (paperId: string) => void; onCancel: () => void }> = ({ initial, editing, onSaved, onCancel }) => {
  const [form, setForm] = useState<PaperForm>(initial);
  const [sets, setSets] = useState<QuestionSetSummary[] | null>(null);
  const [exams, setExams] = useState<ExamOption[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    Promise.all([apiRequest<{ sets: QuestionSetSummary[] }>(questionSetListPath({ status: 'active', pageSize: 50 })), apiRequest<{ exams: ExamOption[] }>('/api/center/exams').catch(() => ({ exams: [] }))])
      .then(([setData, examData]) => {
        if (!live) return;
        setSets(setData.sets);
        setExams(examData.exams ?? []);
        if (!editing && setData.sets[0]) setForm((current) => ({ ...current, sections: current.sections.map((section) => (section.setId ? section : { ...section, setId: setData.sets[0].id })) }));
      })
      .catch((caught) => { if (live) setLoadError(errorText(caught)); });
    return () => { live = false; };
  }, [editing]);

  const setMap = useMemo(() => new Map((sets ?? []).map((set) => [set.id, set])), [sets]);
  const issues = paperIssues(form);
  const warnings = paperWarnings(form, setMap);
  const totals = paperPlanTotals(form, setMap);
  const setSection = (index: number, patch: Partial<SectionForm>) => setForm({ ...form, sections: form.sections.map((section, i) => (i === index ? { ...section, ...patch } : section)) });
  const label = 'text-xs font-bold text-slate-700';

  const save = async () => {
    setBusy(true); setError(null);
    try {
      const body = paperBody(form);
      const result = editing
        ? await sendWorkspaceWrite<{ paper: { id: string } }>(`/api/center/papers/${encodeURIComponent(editing.id)}`, 'PATCH', { ...body, expectedVersion: editing.version })
        : await sendWorkspaceWrite<{ paper: { id: string } }>('/api/center/papers', 'POST', body);
      onSaved(result.paper.id);
    } catch (caught) { setError(errorText(caught)); } finally { setBusy(false); }
  };

  if (loadError) return <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-900">Question sets could not be loaded: {loadError}</p>;
  if (!sets) return <p role="status" className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">Loading question sets…</p>;
  if (sets.length === 0 && !editing) {
    return (
      <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950" aria-label="New paper">
        <p className="font-bold">Create a question set first.</p>
        <p className="mt-1">A paper is built in sections, and each section draws from a question set of approved questions. Create one in the Question sets tab, add approved questions, then come back.</p>
        <button type="button" onClick={onCancel} className="mt-3 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-sm font-bold">Close</button>
      </section>
    );
  }
  return (
    <section className="space-y-4 rounded-2xl border border-brand-200 bg-white p-4 shadow-sm sm:p-5" aria-label={editing ? 'Edit paper plan' : 'New paper'}>
      <div>
        <h3 className="text-base font-extrabold text-eltnoy-navy-800">{editing ? 'Edit paper plan' : 'Build a question paper'}</h3>
        <p className="text-xs text-slate-500">Plan the paper in sections. Each section draws approved questions from one question set. Saving does not pick questions; generating a version does, and each version is kept unchanged.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className={`${label} sm:col-span-2`}>Paper title<span className="text-rose-600">*</span><input className={`${selectClass} mt-1`} maxLength={160} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="e.g. Nursing entrance – paper 1" /></label>
        <label className={label}>Examination (optional)<select className={`${selectClass} mt-1`} value={form.examId} onChange={(event) => setForm({ ...form, examId: event.target.value })}><option value="">Not linked</option>{exams.map((exam) => <option key={exam.id} value={exam.id}>{exam.exam_code} – {exam.title}</option>)}</select></label>
        <label className={label}>Duration (minutes)<span className="text-rose-600">*</span><input type="number" min={10} max={600} className={`${selectClass} mt-1`} value={form.durationMinutes} onChange={(event) => setForm({ ...form, durationMinutes: event.target.value })} /></label>
        <label className={`${label} sm:col-span-2 lg:col-span-4`}>Instructions for candidates (optional)<textarea className={`${selectClass} mt-1`} rows={2} maxLength={4000} value={form.instructions} onChange={(event) => setForm({ ...form, instructions: event.target.value })} /></label>
      </div>

      <ol className="space-y-3">
        {form.sections.map((section, index) => {
          const set = setMap.get(section.setId);
          const available = sectionAvailable(section, set);
          return (
            <li key={index} className="rounded-xl border border-slate-200 p-3" aria-label={`Section ${index + 1}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-bold text-slate-800">Section {index + 1}</p>
                {form.sections.length > 1 && <button type="button" aria-label={`Remove section ${index + 1}`} onClick={() => setForm({ ...form, sections: form.sections.filter((_, i) => i !== index) })} className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"><Trash2 className="h-4 w-4" /></button>}
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-6">
                <label className={label}>Name<input className={`${selectClass} mt-1`} maxLength={80} value={section.name} onChange={(event) => setSection(index, { name: event.target.value })} /></label>
                <label className={`${label} lg:col-span-2`}>Question set
                  <select className={`${selectClass} mt-1`} value={section.setId} onChange={(event) => setSection(index, { setId: event.target.value })}>
                    <option value="">Choose a set</option>
                    {sets.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.usable ?? 0} approved)</option>)}
                    {section.setId && !set && <option value={section.setId}>Set not available (archived?)</option>}
                  </select>
                </label>
                <label className={label}>Difficulty<select className={`${selectClass} mt-1`} value={section.difficulty} onChange={(event) => setSection(index, { difficulty: event.target.value as SectionForm['difficulty'] })}><option value="any">Any</option>{(['easy', 'medium', 'hard'] as const).map((key) => <option key={key} value={key}>{DIFFICULTY_LABEL[key]}</option>)}</select></label>
                <label className={label}>Questions<select className={`${selectClass} mt-1`} value={section.mode} onChange={(event) => setSection(index, { mode: event.target.value as SectionForm['mode'] })}><option value="random">A number, picked at random</option><option value="all">All in the set</option></select></label>
                {section.mode === 'random'
                  ? <label className={label}>How many<input type="number" min={1} max={500} className={`${selectClass} mt-1`} value={section.count} onChange={(event) => setSection(index, { count: event.target.value })} /></label>
                  : <p className="self-end pb-2 text-xs text-slate-600">{available} now</p>}
                <label className={label}>Marks each (optional)<input type="number" min={0.25} max={100} step={0.25} className={`${selectClass} mt-1`} value={section.marksEach} onChange={(event) => setSection(index, { marksEach: event.target.value, ...(event.target.value === '' ? { negativeEach: '' } : {}) })} placeholder="Question’s own" /></label>
                <label className={label}>Negative each<input type="number" min={0} max={100} step={0.25} disabled={section.marksEach.trim() === ''} className={`${selectClass} mt-1`} value={section.negativeEach} onChange={(event) => setSection(index, { negativeEach: event.target.value })} placeholder="0" /></label>
              </div>
              {set && <p className="mt-1 text-[11px] text-slate-500">“{set.name}” has {set.usable ?? 0} approved: {set.easy ?? 0} easy, {set.medium ?? 0} medium, {set.hard ?? 0} hard.</p>}
            </li>
          );
        })}
      </ol>
      <button type="button" disabled={form.sections.length >= PAPER_MAX_SECTIONS} onClick={() => setForm({ ...form, sections: [...form.sections, emptySection(form.sections.length, sets[0]?.id ?? '')] })} className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-400 px-3 py-1.5 text-sm font-bold text-slate-700 disabled:opacity-50"><Plus className="h-4 w-4" aria-hidden="true" />Add section</button>

      <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-800" aria-live="polite">Planned: <span className="font-bold">{totals.questions} question{totals.questions === 1 ? '' : 's'}</span> in {form.sections.length} section{form.sections.length === 1 ? '' : 's'} · {totals.marks === null ? 'total marks are known when a version is generated (some sections use each question’s own marks)' : <span className="font-bold">{totals.marks} marks</span>} · {form.durationMinutes || '—'} minutes</p>
      {warnings.length > 0 && <ul className="list-disc space-y-0.5 rounded-lg bg-amber-50 p-3 pl-7 text-xs text-amber-900">{warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>}
      {issues.length > 0 && <ul className="list-disc space-y-0.5 rounded-lg bg-slate-50 p-3 pl-7 text-xs text-slate-700">{issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>}
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold text-slate-700">Cancel</button>
        <button type="button" disabled={busy || issues.length > 0} onClick={() => void save()} className="rounded-lg bg-eltnoy-navy-800 px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Saving…' : editing ? 'Save plan' : 'Save paper plan'}</button>
      </div>
    </section>
  );
};
