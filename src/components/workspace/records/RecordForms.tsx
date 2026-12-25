// Results & Records: the record list form (type, scheme / programme / event, session …) and the single-record form,
// whose fields follow the list's record type (nothing irrelevant is asked). The server checks everything again.
import React, { useEffect, useState } from 'react';
import { ApiError, apiRequest } from '../../../api';
import { OUTCOME_LABEL, RECORD_FIELD_LABEL, RECORD_TYPES, RECORD_TYPE_LABEL, RECORD_TYPE_SUBJECT, TYPE_FIELDS, TYPE_OUTCOMES, type RecordType } from '../../../utils/recordTypes';
import {
  COMMON_RECORD_KEYS, emptyListForm, emptyRecordForm, listFormBody, listFormIssues, recordFormBody, recordFormFrom, recordFormIssues, typeFields,
  type ListForm, type RecordForm, type RecordListRow, type RecordRow,
} from '../../../utils/recordsView';
import { selectClass } from '../finance/parts';
import { sendWorkspaceWrite } from '../useWorkspaceResource';

const errorText = (error: unknown) => (error instanceof ApiError || error instanceof Error ? error.message : 'The request could not be completed.');
const label = 'text-xs font-bold text-slate-700';

export const ListFormPanel: React.FC<{ editing: RecordListRow | null; initialType?: RecordType; onSaved: (list: RecordListRow) => void; onCancel: () => void }> = ({ editing, initialType, onSaved, onCancel }) => {
  const [form, setForm] = useState<ListForm>(() => (editing
    ? { recordType: editing.record_type, title: editing.title, session: editing.session_label, department: editing.department, examId: editing.exam_id ?? '', eligibilityCriteria: editing.eligibility_criteria, description: editing.description }
    : emptyListForm(initialType)));
  const [exams, setExams] = useState<Array<{ id: string; exam_code: string; title: string }>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (form.recordType === 'examination_result') apiRequest<{ exams: Array<{ id: string; exam_code: string; title: string }> }>('/api/center/exams').then((data) => setExams(data.exams ?? [])).catch(() => setExams([])); }, [form.recordType]);
  const issues = listFormIssues(form);
  const save = async () => {
    setBusy(true); setError(null);
    try {
      const result = editing
        ? await sendWorkspaceWrite<{ list: RecordListRow }>(`/api/center/record-lists/${encodeURIComponent(editing.id)}`, 'PATCH', { ...listFormBody(form), expectedVersion: editing.version })
        : await sendWorkspaceWrite<{ list: RecordListRow }>('/api/center/record-lists', 'POST', { recordType: form.recordType, ...listFormBody(form) });
      onSaved(result.list);
    } catch (caught) { setError(errorText(caught)); } finally { setBusy(false); }
  };
  return (
    <section className="space-y-3 rounded-2xl border border-brand-200 bg-white p-4 shadow-sm" aria-label={editing ? 'Edit record list' : 'New record list'}>
      <div>
        <h3 className="text-base font-extrabold text-eltnoy-navy-800">{editing ? 'Edit list details' : 'Create a results / records list'}</h3>
        <p className="text-xs text-slate-500">A list holds one kind of record for one scheme, programme, competition or examination and session. ELTNOY reviews and publishes it.</p>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className={label}>Record type<span className="text-rose-600">*</span>
          <select className={`${selectClass} mt-1`} disabled={Boolean(editing)} value={form.recordType} onChange={(event) => setForm({ ...form, recordType: event.target.value as RecordType, examId: '' })}>
            {RECORD_TYPES.map((type) => <option key={type} value={type}>{RECORD_TYPE_LABEL[type]}</option>)}
          </select>
        </label>
        <label className={`${label} lg:col-span-2`}>{RECORD_TYPE_SUBJECT[form.recordType]} name<span className="text-rose-600">*</span><input className={`${selectClass} mt-1`} maxLength={160} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="e.g. Post Matric Scholarship 2026" /></label>
        <label className={label}>Academic session / financial year<span className="text-rose-600">*</span><input className={`${selectClass} mt-1`} maxLength={20} value={form.session} onChange={(event) => setForm({ ...form, session: event.target.value })} placeholder="2025-26 or FY 2025-26" /></label>
        <label className={label}>Department (optional)<input className={`${selectClass} mt-1`} maxLength={80} value={form.department} onChange={(event) => setForm({ ...form, department: event.target.value })} /></label>
        <label className={label}>Eligibility criteria (optional)<input className={`${selectClass} mt-1`} maxLength={200} value={form.eligibilityCriteria} onChange={(event) => setForm({ ...form, eligibilityCriteria: event.target.value })} placeholder="e.g. ≥ 75% as per scheme" /></label>
        {form.recordType === 'examination_result' && <label className={label}>Examination (optional)<select className={`${selectClass} mt-1`} value={form.examId} onChange={(event) => setForm({ ...form, examId: event.target.value })}><option value="">Not linked</option>{exams.map((exam) => <option key={exam.id} value={exam.id}>{exam.exam_code} – {exam.title}</option>)}</select></label>}
        <label className={`${label} sm:col-span-2 lg:col-span-3`}>Description (optional)<input className={`${selectClass} mt-1`} maxLength={500} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
      </div>
      {issues.length > 0 && <ul className="list-disc space-y-0.5 rounded-lg bg-slate-50 p-3 pl-7 text-xs text-slate-700">{issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>}
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{error}</p>}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold text-slate-700">Cancel</button>
        <button type="button" disabled={busy || issues.length > 0} onClick={() => void save()} className="rounded-lg bg-eltnoy-navy-800 px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Saving…' : editing ? 'Save details' : 'Create list'}</button>
      </div>
    </section>
  );
};

const COMMON_LABEL: Readonly<Record<string, string>> = { candidateName: 'Candidate name', studentId: 'Student ID', applicationId: 'Application ID', department: 'Department', category: 'Category', outcome: 'Outcome / status', remarks: 'Remarks' };

export const RecordEntryForm: React.FC<{ list: RecordListRow; editing: RecordRow | null; onSaved: (message: string, keepOpen: boolean) => void; onCancel: () => void }> = ({ list, editing, onSaved, onCancel }) => {
  const type = list.record_type;
  const [form, setForm] = useState<RecordForm>(() => (editing ? recordFormFrom(type, editing) : emptyRecordForm(type)));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const issues = recordFormIssues(type, form);
  const set = (key: string, value: string) => setForm({ ...form, [key]: value });
  const save = async (another: boolean) => {
    setBusy(true); setError(null);
    try {
      if (editing) await sendWorkspaceWrite(`/api/center/record-lists/${encodeURIComponent(list.id)}/records/${encodeURIComponent(editing.id)}`, 'PATCH', { ...recordFormBody(type, form), expectedVersion: editing.version });
      else await sendWorkspaceWrite(`/api/center/record-lists/${encodeURIComponent(list.id)}/records`, 'POST', recordFormBody(type, form));
      if (another) { setForm(emptyRecordForm(type)); setError(null); }
      onSaved(editing ? 'Record saved.' : `Record added for ${form.candidateName.trim()}.`, another);
    } catch (caught) { setError(errorText(caught)); } finally { setBusy(false); }
  };
  const input = (key: string, title: string, required = false) => {
    const numeric = ['marks', 'maxMarks', 'score', 'amount', 'selectionPriority'].includes(key);
    return (
      <label key={key} className={`${label} ${key === 'remarks' ? 'sm:col-span-2 lg:col-span-3' : ''}`}>{title}{required && <span className="text-rose-600">*</span>}
        <input type={key === 'resultDate' ? 'date' : numeric ? 'number' : 'text'} step={numeric ? 'any' : undefined} className={`${selectClass} mt-1`} value={form[key] ?? ''} onChange={(event) => set(key, event.target.value)} list={key === 'category' ? 'record-category-options' : undefined} />
      </label>
    );
  };
  return (
    <section className="space-y-3 rounded-2xl border border-brand-200 bg-white p-4 shadow-sm" aria-label={editing ? 'Edit record' : 'Add record'}>
      <div>
        <h3 className="text-base font-extrabold text-eltnoy-navy-800">{editing ? `Edit ${editing.record_code}` : 'Add a single record'}</h3>
        <p className="text-xs text-slate-500">{RECORD_TYPE_LABEL[type]} · {list.title} · {list.session_label}. Only the fields this record type uses are shown.</p>
      </div>
      <datalist id="record-category-options">{['General', 'OBC', 'SC', 'ST', 'EWS'].map((item) => <option key={item} value={item} />)}</datalist>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {input('candidateName', COMMON_LABEL.candidateName, true)}
        <label className={label}>{COMMON_LABEL.outcome}<span className="text-rose-600">*</span><select className={`${selectClass} mt-1`} value={form.outcome} onChange={(event) => set('outcome', event.target.value)}>{TYPE_OUTCOMES[type].map((outcome) => <option key={outcome} value={outcome}>{OUTCOME_LABEL[outcome]}</option>)}</select></label>
        {COMMON_RECORD_KEYS.filter((key) => !['candidateName', 'outcome', 'remarks'].includes(key)).map((key) => input(key, `${COMMON_LABEL[key]} (optional)`))}
        {typeFields(type).map((field) => input(field, `${RECORD_FIELD_LABEL[field]}${TYPE_FIELDS[type][field] === 'required' ? '' : ' (optional)'}`, TYPE_FIELDS[type][field] === 'required'))}
        {input('remarks', `${COMMON_LABEL.remarks} (optional)`)}
      </div>
      {form.marks && form.maxMarks && Number(form.maxMarks) > 0 && <p className="text-xs text-slate-600">Percentage: {Math.round((Number(form.marks) / Number(form.maxMarks)) * 10000) / 100}% (worked out from the marks)</p>}
      {issues.length > 0 && <ul className="list-disc space-y-0.5 rounded-lg bg-slate-50 p-3 pl-7 text-xs text-slate-700">{issues.map((issue) => <li key={issue.field + issue.message}>{issue.message}</li>)}</ul>}
      {error && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">{error}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" onClick={onCancel} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-bold text-slate-700">{editing ? 'Cancel' : 'Close'}</button>
        {!editing && <button type="button" disabled={busy || issues.length > 0} onClick={() => void save(true)} className="rounded-lg border border-eltnoy-navy-800 px-3 py-1.5 text-sm font-bold text-eltnoy-navy-800 disabled:opacity-50">Save and add another</button>}
        <button type="button" disabled={busy || issues.length > 0} onClick={() => void save(false)} className="rounded-lg bg-eltnoy-navy-800 px-3 py-1.5 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Saving…' : editing ? 'Save record' : 'Save record'}</button>
      </div>
    </section>
  );
};
