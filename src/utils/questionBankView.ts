// Question Bank screens: pure helpers (no React). The server decides every rule (server/instituteWorkspace.ts);
// approval belongs to ELTNOY Super Admins (Product Owner decision 2026-11-29).
import { questionShapeError, type QuestionType } from './workspaceQuestions';
import type { ImportColumn, ImportIssue } from './questionImport';

export type QuestionStatus = 'draft' | 'in_review' | 'approved' | 'rejected' | 'archived';

export const QUESTION_STATUS_LABEL: Readonly<Record<QuestionStatus, string>> = Object.freeze({
  draft: 'Draft', in_review: 'Under ELTNOY review', approved: 'Approved by ELTNOY', rejected: 'Rejected by ELTNOY', archived: 'Archived',
});
export const QUESTION_STATUS_TONE: Readonly<Record<QuestionStatus, 'slate' | 'amber' | 'green' | 'red' | 'blue'>> = Object.freeze({
  draft: 'slate', in_review: 'amber', approved: 'green', rejected: 'red', archived: 'slate',
});
export const QUESTION_EVENT_LABEL: Readonly<Record<string, string>> = Object.freeze({
  created: 'Created', edited: 'Edited', submitted: 'Submitted for ELTNOY review', withdrawn: 'Withdrawn from review',
  approved: 'Approved by ELTNOY', rejected: 'Rejected by ELTNOY', returned: 'Returned by ELTNOY for correction', archived: 'Archived',
  opened: 'Tender opened', closed: 'Tender closed', cancelled: 'Tender cancelled', paper_generated: 'Paper version generated',
  paper_finalized: 'Paper version finalized', questions_reviewed: 'Tender questions reviewed',
});

export interface QuestionFilters {
  search: string; subject: string; topic: string; type: string; difficulty: string; status: string; source: string; from: string; to: string; page: number; pageSize: number;
}
export const DEFAULT_QUESTION_FILTERS: QuestionFilters = Object.freeze({ search: '', subject: '', topic: '', type: 'all', difficulty: 'all', status: 'all', source: 'all', from: '', to: '', page: 1, pageSize: 10 });

/** Request path for one page; only non-default parameters. */
export function questionSearchPath(f: QuestionFilters): string {
  const params = new URLSearchParams();
  const put = (key: string, value: string, empty: string) => { const v = value.trim(); if (v && v !== empty) params.set(key, v.slice(0, key === 'topic' ? 120 : 100)); };
  put('search', f.search, ''); put('subject', f.subject, ''); put('topic', f.topic, '');
  put('type', f.type, 'all'); put('difficulty', f.difficulty, 'all'); put('status', f.status, 'all'); put('source', f.source, 'all');
  if (/^\d{4}-\d{2}-\d{2}$/.test(f.from)) params.set('from', f.from);
  if (/^\d{4}-\d{2}-\d{2}$/.test(f.to)) params.set('to', f.to);
  if (f.page > 1) params.set('page', String(f.page));
  if (f.pageSize !== 10) params.set('pageSize', String(f.pageSize));
  const query = params.toString();
  return `/api/center/questions/search${query ? `?${query}` : ''}`;
}

/** Which bulk moves fit every selected question (the server checks again, all or nothing). */
export function bulkMovesFor(statuses: readonly string[]): Array<'submit' | 'withdraw' | 'archive'> {
  if (statuses.length === 0) return [];
  const moves: Array<'submit' | 'withdraw' | 'archive'> = [];
  if (statuses.every((status) => status === 'draft')) moves.push('submit');
  if (statuses.every((status) => status === 'in_review')) moves.push('withdraw');
  if (statuses.every((status) => ['draft', 'approved', 'rejected'].includes(status))) moves.push('archive');
  return moves;
}

export interface QuestionEditorForm {
  subject: string; topic: string; difficulty: 'easy' | 'medium' | 'hard'; questionType: QuestionType; questionText: string;
  options: Record<string, string>; correctAnswer: string; explanation: string; marks: string; negativeMarks: string; tags: string;
}
export const EDITOR_OPTION_KEYS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;
export const EMPTY_EDITOR: QuestionEditorForm = Object.freeze({
  subject: '', topic: '', difficulty: 'medium', questionType: 'mcq', questionText: '', options: { A: '', B: '', C: '', D: '' }, correctAnswer: '', explanation: '', marks: '1', negativeMarks: '0', tags: '',
}) as QuestionEditorForm;

const choice = (type: string) => type === 'mcq' || type === 'multi_select';

/** Only filled options, for choice questions; none otherwise. */
export function editorOptions(form: QuestionEditorForm): Record<string, string> {
  return choice(form.questionType) ? Object.fromEntries(Object.entries(form.options).map(([key, value]) => [key, value.trim()]).filter(([, value]) => value)) : {};
}

/** Problems before sending (the server checks again). */
export function editorIssues(form: QuestionEditorForm): string[] {
  const issues: string[] = [];
  if (form.subject.trim().length < 2) issues.push('Enter the subject.');
  if (form.questionText.trim().length < 3) issues.push('Write the question.');
  const marks = Number(form.marks);
  const negative = Number(form.negativeMarks);
  if (!(marks > 0 && marks <= 100)) issues.push('Marks must be more than 0 and at most 100.');
  if (!(negative >= 0 && negative <= 100)) issues.push('Negative marks must be 0 or more.');
  else if (negative > marks) issues.push('Negative marks cannot be more than the marks.');
  const shape = questionShapeError(form.questionType, editorOptions(form), form.correctAnswer.trim());
  if (shape) issues.push(shape);
  return issues;
}

export function editorBody(form: QuestionEditorForm): Record<string, unknown> {
  return {
    subject: form.subject.trim(), topic: form.topic.trim(), difficulty: form.difficulty, questionType: form.questionType, questionText: form.questionText.trim(),
    options: editorOptions(form), correctAnswer: form.correctAnswer.trim(), explanation: form.explanation.trim(), marks: Number(form.marks), negativeMarks: Number(form.negativeMarks), tags: form.tags.trim(),
  };
}

export function editorFromQuestion(q: Record<string, unknown>): QuestionEditorForm {
  const options = (q.options_json && typeof q.options_json === 'object' ? q.options_json : {}) as Record<string, string>;
  return {
    subject: String(q.subject ?? ''), topic: String(q.topic ?? ''), difficulty: (String(q.difficulty) as QuestionEditorForm['difficulty']) || 'medium',
    questionType: String(q.question_type) as QuestionType, questionText: String(q.question_text ?? ''),
    options: choice(String(q.question_type)) ? { A: '', B: '', C: '', D: '', ...options } : { A: '', B: '', C: '', D: '' },
    correctAnswer: String(q.correct_answer ?? ''), explanation: String(q.explanation ?? ''), marks: String(Number(q.marks)), negativeMarks: String(Number(q.negative_marks)), tags: String(q.tags ?? ''),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// Stage 2: bulk add and Excel / CSV import (server: POST /api/center/questions/import, all or nothing).

export const IMPORT_MAX_BYTES = 5 * 1024 * 1024;
export type ImportSource = 'csv' | 'xlsx' | 'bulk_add';
export const IMPORT_SOURCE_LABEL: Readonly<Record<ImportSource, string>> = Object.freeze({ csv: 'CSV file', xlsx: 'Excel file', bulk_add: 'Bulk add' });

export function importSourceFor(fileName: string): 'csv' | 'xlsx' | null {
  const lower = fileName.toLowerCase();
  return lower.endsWith('.csv') ? 'csv' : lower.endsWith('.xlsx') ? 'xlsx' : null;
}

/** The server allows file names without path or control characters, up to 120 characters. */
export function importRequestPath(p: { mode: 'check' | 'save'; source: ImportSource; fileName?: string; submit?: boolean }): string {
  const params = new URLSearchParams({ mode: p.mode, source: p.source });
  const name = (p.fileName ?? '').replace(/[\\/<>:"|?*\u0000-\u001f]/g, '_').trim().slice(0, 120);
  if (name) params.set('fileName', name);
  if (p.submit) params.set('submit', '1');
  return `/api/center/questions/import?${params.toString()}`;
}

export interface BulkCommon { subject: string; topic: string; questionType: QuestionType; difficulty: 'easy' | 'medium' | 'hard'; marks: string; negativeMarks: string }
export interface BulkRow { questionText: string; options: Record<string, string>; correctAnswer: string; explanation: string }
export const BULK_OPTION_KEYS = ['A', 'B', 'C', 'D'] as const;
export const BULK_MAX_ROWS = 25;
export const EMPTY_BULK_COMMON: BulkCommon = Object.freeze({ subject: '', topic: '', questionType: 'mcq', difficulty: 'medium', marks: '1', negativeMarks: '0' }) as BulkCommon;
export const emptyBulkRow = (): BulkRow => ({ questionText: '', options: { A: '', B: '', C: '', D: '' }, correctAnswer: '', explanation: '' });

const bulkRowBlank = (row: BulkRow) => !row.questionText.trim() && !Object.values(row.options).some((value) => value.trim()) && !row.correctAnswer.trim() && !row.explanation.trim();

/**
 * Rows for the import format. Blank cards are left out; `cards[i]` is the card index behind spreadsheet row i + 2,
 * so problems the server reports by row can be shown on the right card.
 */
export function bulkImportRows(common: BulkCommon, rows: readonly BulkRow[]): { rows: Array<Partial<Record<ImportColumn, string>>>; cards: number[] } {
  const choice = common.questionType === 'mcq' || common.questionType === 'multi_select';
  const out: Array<Partial<Record<ImportColumn, string>>> = [];
  const cards: number[] = [];
  rows.forEach((row, index) => {
    if (bulkRowBlank(row)) return;
    cards.push(index);
    out.push({
      subject: common.subject, topic: common.topic, difficulty: common.difficulty, question_type: common.questionType, question_text: row.questionText,
      ...(choice ? Object.fromEntries(BULK_OPTION_KEYS.map((key) => [`option_${key.toLowerCase()}`, row.options[key] ?? ''])) : {}),
      correct_answer: row.correctAnswer, explanation: row.explanation, marks: common.marks, negative_marks: common.negativeMarks,
    });
  });
  return { rows: out, cards };
}

/** Problems grouped by card (row 2 is the first card sent). */
export function issuesByCard(issues: readonly ImportIssue[], cards: readonly number[]): Map<number, ImportIssue[]> {
  const map = new Map<number, ImportIssue[]>();
  for (const issue of issues) {
    const card = cards[issue.row - 2];
    if (card === undefined) continue;
    map.set(card, [...(map.get(card) ?? []), issue]);
  }
  return map;
}

export const IMPORT_COLUMN_LABEL: Readonly<Record<string, string>> = Object.freeze({
  subject: 'Subject', topic: 'Topic', difficulty: 'Difficulty', question_type: 'Question type', question_text: 'Question',
  option_a: 'Option A', option_b: 'Option B', option_c: 'Option C', option_d: 'Option D', option_e: 'Option E', option_f: 'Option F',
  correct_answer: 'Correct answer', explanation: 'Explanation', marks: 'Marks', negative_marks: 'Negative marks', tags: 'Tags', '': 'Row',
});

// ---------------------------------------------------------------------------------------------------------------
// Stage 3: question sets (groups of ELTNOY-approved questions, at most 500 per set).
export const QUESTION_SET_MAX = 500;
export interface QuestionSetSummary {
  id: string; set_code: string; name: string; description: string; status: 'active' | 'archived'; version: number; created_at: string; updated_at: string;
  questions?: number; usable?: number; total_marks?: string; easy?: number; medium?: number; hard?: number; subjects?: string[];
}

export function questionSetListPath(p: { search?: string; status?: 'all' | 'active' | 'archived'; page?: number; pageSize?: 10 | 50 }): string {
  const params = new URLSearchParams();
  const search = (p.search ?? '').trim().slice(0, 100);
  if (search) params.set('search', search);
  if (p.status && p.status !== 'active') params.set('status', p.status);
  if (p.page && p.page > 1) params.set('page', String(p.page));
  if (p.pageSize && p.pageSize !== 10) params.set('pageSize', String(p.pageSize));
  const query = params.toString();
  return `/api/center/question-sets${query ? `?${query}` : ''}`;
}

/** "12 usable of 14 · 24 marks · 5 easy, 6 medium, 1 hard" — archived questions in a set are not usable. */
export function questionSetMix(s: QuestionSetSummary): string {
  const total = s.questions ?? 0;
  if (total === 0) return 'No questions yet';
  const usable = s.usable ?? 0;
  const parts = [usable === total ? `${total} question${total === 1 ? '' : 's'}` : `${usable} usable of ${total}`];
  const marks = Number(s.total_marks ?? 0);
  if (marks) parts.push(`${Number.isInteger(marks) ? marks : marks.toFixed(2)} marks`);
  const mix = ([['easy', s.easy], ['medium', s.medium], ['hard', s.hard]] as const).filter(([, n]) => n).map(([label, n]) => `${n} ${label}`);
  if (mix.length) parts.push(mix.join(', '));
  return parts.join(' · ');
}

/** Only approved questions can go into a set; the server and the database check again. */
export const canAddToSet = (statuses: readonly string[]): boolean => statuses.length > 0 && statuses.every((status) => status === 'approved');
