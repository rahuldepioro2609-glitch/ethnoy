import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../api';

type SubmissionModule = 'latest_updates' | 'question_papers' | 'results' | 'admit_cards' | 'merit_lists';
type Field = { key: string; label: string; required?: boolean; type?: 'textarea' | 'select' | 'number' | 'date'; options?: string[]; minLength?: number; maxLength?: number };
type Submission = {
  id: string;
  module: SubmissionModule;
  status: string;
  created_at: string;
  payload: Record<string, unknown>;
  review_comment?: string | null;
};
type DocumentOption = { version_id: string; category: string; version_number: number; approval_status: string };

const moduleFields: Record<SubmissionModule, Field[]> = {
  latest_updates: [
    { key: 'title', label: 'Notice title', required: true, minLength: 8, maxLength: 180 },
    { key: 'category', label: 'Category', type: 'select', required: true, options: ['Registration','Admit Card','Answer Key','Result','Circular'] },
    { key: 'summary', label: 'Summary', type: 'textarea', required: true, minLength: 10, maxLength: 500 },
    { key: 'full_content', label: 'Full notice', type: 'textarea', required: true, minLength: 10, maxLength: 8000 },
    { key: 'reference_number', label: 'Reference number', required: true, minLength: 3, maxLength: 80 },
    { key: 'documentReference', label: 'Supporting document', type: 'select' },
  ],
  question_papers: [
    { key: 'examCode', label: 'Exam code', required: true, minLength: 3, maxLength: 30 },
    { key: 'subject', label: 'Subject', required: true, minLength: 2, maxLength: 100 },
    { key: 'questionCount', label: 'Question count', type: 'number', required: true },
    { key: 'documentReference', label: 'Approved document version', type: 'select', required: true },
  ],
  results: [
    { key: 'examCode', label: 'Exam code', required: true, minLength: 3, maxLength: 30 },
    { key: 'batchId', label: 'Batch ID', required: true, minLength: 1, maxLength: 100 },
    { key: 'appearedCount', label: 'Candidates appeared', type: 'number', required: true },
    { key: 'publishedAt', label: 'Proposed release date', type: 'date', required: true },
    { key: 'documentReference', label: 'Approved document version', type: 'select', required: true },
  ],
  admit_cards: [
    { key: 'examCode', label: 'Exam code', required: true, minLength: 3, maxLength: 30 },
    { key: 'batchId', label: 'Batch ID', required: true, minLength: 1, maxLength: 100 },
    { key: 'issuedCount', label: 'Cards issued', type: 'number', required: true },
    { key: 'publishedAt', label: 'Proposed release date', type: 'date', required: true },
    { key: 'documentReference', label: 'Approved document version', type: 'select', required: true },
  ],
  merit_lists: [
    { key: 'examCode', label: 'Exam code', required: true, minLength: 3, maxLength: 30 },
    { key: 'batchId', label: 'Batch ID', required: true, minLength: 1, maxLength: 100 },
    { key: 'studentCount', label: 'Students listed', type: 'number', required: true },
    { key: 'category', label: 'Category', required: true, minLength: 1, maxLength: 50 },
    { key: 'documentReference', label: 'Approved document version', type: 'select', required: true },
  ],
};

const titles: Record<SubmissionModule, string> = {
  latest_updates: 'Notice or announcement',
  question_papers: 'Question paper',
  results: 'Results',
  admit_cards: 'Admit cards',
  merit_lists: 'Merit list',
};

export function InstituteApprovalSubmissionPanel() {
  const [module, setModule] = useState<SubmissionModule>('latest_updates');
  const [values, setValues] = useState<Record<string, string>>({});
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [documents, setDocuments] = useState<DocumentOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [mine, documentList] = await Promise.all([
        apiRequest<{ items: Submission[] }>('/api/approvals/mine'),
        apiRequest<{ documents: DocumentOption[] }>('/api/center/documents'),
      ]);
      setSubmissions(mine.items.filter((item) => Object.hasOwn(moduleFields, item.module)));
      setDocuments(documentList.documents.filter((item) => item.approval_status === 'approved'));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Organisation submissions could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const payload: Record<string, string | number> = {};
    for (const field of moduleFields[module]) {
      const value = values[field.key]?.trim() || '';
      if (field.type === 'number') {
        const numeric = Number(value);
        if (!Number.isSafeInteger(numeric) || numeric < 1) {
          setError(`${field.label} must be a positive whole number.`);
          return;
        }
        payload[field.key] = numeric;
      } else if (value) {
        payload[field.key] = value;
      } else if (field.required) {
        setError(`${field.label} is required.`);
        return;
      }
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/api/approvals', {
        method: 'POST',
        body: JSON.stringify({ module, payload }),
      });
      setValues({});
      setNotice(`${titles[module]} submitted for Super Admin review.`);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Submission could not be saved.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="institute-central-submissions">
      <header>
        <h2 id="institute-central-submissions" className="text-lg font-extrabold text-[#2A1B6B]">Notices and examination submissions</h2>
        <p className="mt-1 text-sm text-slate-600">Every item is saved to the central approval workflow. Rejected and pending items are not public; only eligible, approved content explicitly published by Super Admin can appear publicly.</p>
      </header>
      {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
      {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      <form onSubmit={(event) => void submit(event)} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
        <label className="block text-sm font-semibold text-slate-700">Submission type
          <select value={module} onChange={(event) => { setModule(event.target.value as SubmissionModule); setValues({}); setError(null); }} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5">
            {(Object.keys(moduleFields) as SubmissionModule[]).map((value) => <option key={value} value={value}>{titles[value]}</option>)}
          </select>
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          {moduleFields[module].map((field) => (
            <label key={field.key} className={`block text-sm font-semibold text-slate-700 ${field.type === 'textarea' ? 'sm:col-span-2' : ''}`}>
              {field.label}{field.required ? ' *' : ' (optional)'}
              {field.key === 'documentReference' ? (
                <select required={field.required} value={values[field.key] || ''} onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5">
                  <option value="">{field.required ? 'Select an approved document' : 'No attachment'}</option>
                  {documents.map((document) => <option key={document.version_id} value={document.version_id}>{document.category} · v{document.version_number}</option>)}
                </select>
              ) : field.type === 'select' ? (
                <select required={field.required} value={values[field.key] || ''} onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5">
                  <option value="">Choose category</option>
                  {field.options?.map((option) => <option key={option} value={option}>{option}</option>)}
                </select>
              ) : field.type === 'textarea' ? (
                <textarea required={field.required} minLength={field.minLength} maxLength={field.maxLength} rows={field.key === 'full_content' ? 5 : 3} value={values[field.key] || ''} onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5" />
              ) : (
                <input required={field.required} type={field.type || 'text'} minLength={field.minLength} maxLength={field.maxLength} min={field.type === 'number' ? 1 : undefined} value={values[field.key] || ''} onChange={(event) => setValues((current) => ({ ...current, [field.key]: event.target.value }))} className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2.5" />
              )}
            </label>
          ))}
        </div>
        <button type="submit" disabled={busy} className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60">{busy ? 'Submitting…' : 'Submit for review'}</button>
      </form>
      <div>
        <h3 className="font-bold text-slate-800">Submission history</h3>
        {loading ? <p role="status" className="mt-2 text-sm text-slate-600">Loading submissions…</p>
          : submissions.length ? <div className="mt-2 space-y-2">{submissions.map((item) => <article key={item.id} className="rounded-lg border border-slate-200 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm text-slate-800">{String(item.payload.title || item.payload.subject || titles[item.module])}</strong><span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold capitalize text-slate-700">{item.status.replaceAll('_', ' ')}</span></div>
            <p className="mt-1 text-xs text-slate-500">{item.module.replaceAll('_', ' ')} · Submitted {new Date(item.created_at).toLocaleString()}</p>
            {item.review_comment && <p className="mt-2 rounded bg-amber-50 p-2 text-sm text-amber-950"><strong>Super Admin feedback:</strong> {item.review_comment}</p>}
          </article>)}</div>
            : <p className="mt-2 text-sm text-slate-500">No notice or examination submissions yet.</p>}
      </div>
    </section>
  );
}
