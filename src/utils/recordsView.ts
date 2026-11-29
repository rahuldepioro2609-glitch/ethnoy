// Results & Records screens: pure helpers (no React). Rules live in src/utils/recordTypes.ts and the server.
import { RECORD_FIELDS, TYPE_FIELDS, TYPE_OUTCOMES, checkRecordInput, normalizeSession, type RecordField, type RecordType } from './recordTypes';

export type ListStatus = 'draft' | 'submitted' | 'returned' | 'approved' | 'published';
export const LIST_STATUS_LABEL: Readonly<Record<ListStatus, string>> = Object.freeze({
  draft: 'Draft', submitted: 'Submitted for ELTNOY review', returned: 'Returned for correction', approved: 'Approved by ELTNOY', published: 'Published by ELTNOY',
});
export const LIST_STATUS_TONE: Readonly<Record<ListStatus, 'slate' | 'amber' | 'red' | 'blue' | 'green'>> = Object.freeze({
  draft: 'slate', submitted: 'amber', returned: 'red', approved: 'blue', published: 'green',
});
export const EVENT_LABEL: Readonly<Record<string, string>> = Object.freeze({
  created: 'List created', edited: 'List details edited', record_added: 'Record added', record_edited: 'Record edited', records_removed: 'Records removed',
  imported: 'Records imported', merit_generated: 'Merit order generated', submitted: 'Submitted for ELTNOY review', withdrawn: 'Withdrawn from review',
  approved: 'Approved by ELTNOY', returned: 'Returned by ELTNOY for correction', published: 'Published by ELTNOY', exported: 'Exported',
});
export const isEditableList = (status: string) => status === 'draft' || status === 'returned';

export interface RecordListRow {
  id: string; list_code: string; record_type: RecordType; title: string; session_label: string; department: string; exam_id: string | null; exam_code?: string | null;
  eligibility_criteria: string; description: string; status: ListStatus; version: number; return_reason: string; submitted_merit_id: string | null;
  submitted_at: string | null; decided_at: string | null; published_at: string | null; created_at: string; updated_at: string; record_count: number;
  institute_name?: string;
}
export interface RecordRow {
  id: string; record_code: string; list_id: string; candidate_name: string; student_id: string; application_id: string; roll_number: string; department: string; category: string;
  outcome: string; remarks: string; marks: string | null; max_marks: string | null; percentage: string | null; score: string | null; grade: string; selection_priority: number | null;
  selection_category: string; amount: string | null; award_title: string; position: string; certificate_number: string; organization: string; result_date: string | null; version: number;
  record_type?: RecordType; list_title?: string; session_label?: string; list_status?: ListStatus;
}

export interface RecordFilters { search: string; recordType: string; listId: string; session: string; department: string; category: string; outcome: string; listStatus: string; page: number; pageSize: number }
export const DEFAULT_RECORD_FILTERS: RecordFilters = Object.freeze({ search: '', recordType: 'all', listId: '', session: '', department: '', category: '', outcome: 'all', listStatus: 'all', page: 1, pageSize: 10 });
export function recordSearchPath(f: RecordFilters): string {
  const params = new URLSearchParams();
  const put = (key: string, value: string, empty = '') => { const v = value.trim(); if (v && v !== empty) params.set(key, v.slice(0, 100)); };
  put('search', f.search); put('recordType', f.recordType, 'all'); put('listId', f.listId); put('session', f.session); put('department', f.department);
  put('category', f.category); put('outcome', f.outcome, 'all'); put('listStatus', f.listStatus, 'all');
  if (f.page > 1) params.set('page', String(f.page));
  if (f.pageSize !== 10) params.set('pageSize', String(f.pageSize));
  const query = params.toString();
  return `/api/center/records${query ? `?${query}` : ''}`;
}

export interface ListForm { recordType: RecordType; title: string; session: string; department: string; examId: string; eligibilityCriteria: string; description: string }
export const emptyListForm = (recordType: RecordType = 'scholarship_result'): ListForm => ({ recordType, title: '', session: '', department: '', examId: '', eligibilityCriteria: '', description: '' });
export function listFormIssues(f: ListForm): string[] {
  const issues: string[] = [];
  if (f.title.trim().length < 3 || f.title.trim().length > 160) issues.push('Give the scheme, programme or event a name of 3 to 160 characters.');
  if (!normalizeSession(f.session)) issues.push('Session must look like 2025-26 or FY 2025-26.');
  if (f.examId && f.recordType !== 'examination_result') issues.push('Only an examination result list can be linked to an examination.');
  return issues;
}
export const listFormBody = (f: ListForm) => ({ title: f.title.trim(), session: f.session.trim(), department: f.department.trim(), examId: f.examId || null, eligibilityCriteria: f.eligibilityCriteria.trim(), description: f.description.trim() });

/** One record's form: common fields plus the type's own; values as typed. */
export type RecordForm = Record<string, string>;
export const COMMON_RECORD_KEYS = ['candidateName', 'studentId', 'applicationId', 'department', 'category', 'outcome', 'remarks'] as const;
export const emptyRecordForm = (type: RecordType): RecordForm => ({
  ...Object.fromEntries([...COMMON_RECORD_KEYS, ...RECORD_FIELDS.filter((field) => TYPE_FIELDS[type][field])].map((key) => [key, ''])),
  outcome: TYPE_OUTCOMES[type][0],
});
const DB_KEY: Readonly<Record<string, keyof RecordRow>> = {
  candidateName: 'candidate_name', studentId: 'student_id', applicationId: 'application_id', department: 'department', category: 'category', outcome: 'outcome', remarks: 'remarks',
  rollNumber: 'roll_number', marks: 'marks', maxMarks: 'max_marks', score: 'score', grade: 'grade', selectionPriority: 'selection_priority', selectionCategory: 'selection_category',
  amount: 'amount', awardTitle: 'award_title', position: 'position', certificateNumber: 'certificate_number', organization: 'organization', resultDate: 'result_date',
};
export function recordFormFrom(type: RecordType, row: RecordRow): RecordForm {
  const form = emptyRecordForm(type);
  for (const key of Object.keys(form)) {
    const value = row[DB_KEY[key]];
    form[key] = value === null || value === undefined ? '' : key === 'marks' || key === 'maxMarks' || key === 'score' || key === 'amount' ? String(Number(value)) : String(value);
  }
  return form;
}
/** Only the keys the type uses, blanks dropped; the server checks again. */
export function recordFormBody(type: RecordType, form: RecordForm): Record<string, string> {
  const allowed = new Set<string>([...COMMON_RECORD_KEYS, ...RECORD_FIELDS.filter((field) => TYPE_FIELDS[type][field])]);
  return Object.fromEntries(Object.entries(form).filter(([key, value]) => allowed.has(key) && value.trim() !== '').map(([key, value]) => [key, value.trim()]));
}
export const recordFormIssues = (type: RecordType, form: RecordForm) => checkRecordInput(type, recordFormBody(type, form)).issues;
export const typeFields = (type: RecordType): RecordField[] => RECORD_FIELDS.filter((field) => TYPE_FIELDS[type][field]);

export const formatAmount = (value: string | number | null) => (value === null || value === '' ? '—' : `₹${Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`);
/** The figure worth showing in a table for a record of this type. */
export function headlineValue(type: RecordType, row: RecordRow): string {
  if (row.marks !== null && row.max_marks !== null) return `${Number(row.marks)} / ${Number(row.max_marks)}${row.percentage !== null ? ` (${Number(row.percentage)}%)` : ''}`;
  if (row.score !== null) return `Score ${Number(row.score)}`;
  if (row.amount !== null && (type === 'scholarship_result' || type === 'scheme_beneficiary' || type === 'award' || type === 'placement' || type === 'other')) return formatAmount(row.amount);
  if (row.award_title) return row.award_title + (row.position ? ` · ${row.position}` : '');
  if (row.position) return row.position;
  if (row.organization) return row.organization;
  if (row.selection_priority !== null) return `Priority ${row.selection_priority}`;
  return '—';
}
