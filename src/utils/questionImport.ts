// Question Bank stage 2: one format for bulk add and Excel / CSV import. The server and the screen share this
// file, so a row the screen calls valid is checked by exactly the same rules on the server (which also checks
// duplicates against the stored bank). Imports are all or nothing. No sample questions are shipped: the
// template is column names only.
import { questionShapeError } from './workspaceQuestions.js';

export const IMPORT_MAX_ROWS = 500;
/** The worksheet an Excel import reads (the template's first sheet). */
export const IMPORT_SHEET = 'Questions';
export const IMPORT_OPTION_KEYS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;
export const IMPORT_COLUMNS = [
  'subject', 'topic', 'difficulty', 'question_type', 'question_text',
  'option_a', 'option_b', 'option_c', 'option_d', 'option_e', 'option_f',
  'correct_answer', 'explanation', 'marks', 'negative_marks', 'tags',
] as const;
export type ImportColumn = typeof IMPORT_COLUMNS[number];
const REQUIRED_COLUMNS: readonly ImportColumn[] = ['subject', 'question_type', 'question_text'];

/** What each column means; shown on screen and written to the Excel template's Instructions sheet. */
export const IMPORT_COLUMN_HELP: ReadonlyArray<readonly [string, string]> = [
  ['subject', 'Required. 2 to 80 characters.'],
  ['topic', 'Optional. Up to 120 characters.'],
  ['difficulty', 'easy, medium or hard. Empty means medium.'],
  ['question_type', 'Required. mcq (single choice), multi_select, true_false or descriptive.'],
  ['question_text', 'Required. 3 to 4,000 characters.'],
  ['option_a … option_f', 'Choice questions: at least options A and B. Leave empty for true_false and descriptive.'],
  ['correct_answer', 'mcq: one letter (B). multi_select: letters separated by commas (A,C). true_false: true or false. descriptive: optional model answer.'],
  ['explanation', 'Optional. Up to 2,000 characters.'],
  ['marks', 'Number above 0, up to 100. Empty means 1.'],
  ['negative_marks', 'Number from 0 up to the marks. Empty means 0.'],
  ['tags', 'Optional. Up to 200 characters.'],
];

export interface ImportedQuestion {
  subject: string; topic: string; difficulty: 'easy' | 'medium' | 'hard'; questionType: 'mcq' | 'multi_select' | 'true_false' | 'descriptive';
  questionText: string; options: Record<string, string>; correctAnswer: string; explanation: string; marks: number; negativeMarks: number; tags: string;
}
export interface ImportIssue { row: number; column: string; message: string }
export interface ImportRowResult { row: number; question: ImportedQuestion | null }
export interface ImportCheck { fileError: string | null; rows: ImportRowResult[]; issues: ImportIssue[] }

const TYPE_ALIASES: Readonly<Record<string, ImportedQuestion['questionType']>> = {
  mcq: 'mcq', 'single choice': 'mcq', single_choice: 'mcq', 'multiple choice': 'multi_select', multi_select: 'multi_select', 'multi select': 'multi_select',
  true_false: 'true_false', 'true/false': 'true_false', 'true false': 'true_false', descriptive: 'descriptive',
};

/** Same text, ignoring case and spacing: how duplicates are recognised in a file and against the bank. */
export function normalizeQuestionText(text: string): string {
  // ASCII white space only, matching the database check: lower(btrim(regexp_replace(text, '[ \t\n\r\f\v]+', ' ', 'g'))).
  return text.replace(/[ \t\n\r\f\v]+/g, ' ').replace(/^ | $/g, '').toLowerCase();
}

/** RFC 4180 CSV (quotes, doubled quotes, CR LF). A byte-order mark is dropped. Throws on an unclosed quote. */
export function parseCsv(text: string): string[][] {
  const source = text.startsWith('﻿') ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (quoted) {
      if (ch === '"') {
        if (source[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false;
      } else cell += ch;
      continue;
    }
    if (ch === '"' && cell === '') quoted = true;
    else if (ch === ',') { row.push(cell); cell = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && source[i + 1] === '\n') i += 1;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += ch;
  }
  if (quoted) throw new Error('The CSV file has a quote that is never closed.');
  if (cell !== '' || row.length > 0) { row.push(cell); rows.push(row); }
  return rows;
}

/** A spreadsheet cell that starts with = + - @ (or a tab or return) is prefixed so it is never run as a formula. */
export function safeCell(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

/** CSV text. `formulaSafe` (default) is for files people open in a spreadsheet; bulk add sends its cells as typed. */
export function toCsv(rows: ReadonlyArray<ReadonlyArray<string>>, formulaSafe = true): string {
  return rows.map((row) => row.map((value) => {
    const cell = formulaSafe ? safeCell(value) : value;
    return /[",\r\n]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell;
  }).join(',')).join('\r\n') + '\r\n';
}

export const templateCsv = (): string => toCsv([[...IMPORT_COLUMNS]]);

export function errorReportCsv(issues: readonly ImportIssue[]): string {
  return toCsv([['row', 'column', 'problem'], ...issues.map((issue) => [String(issue.row), issue.column, issue.message])]);
}

function numberCell(raw: string, fallback: number): number | null {
  if (raw === '') return fallback;
  if (!/^\d+(\.\d+)?$/.test(raw)) return null;
  return Number(raw);
}

function checkRow(values: Readonly<Record<string, string>>, row: number, issues: ImportIssue[]): ImportedQuestion | null {
  const before = issues.length;
  const add = (column: string, message: string) => issues.push({ row, column, message });
  const get = (column: ImportColumn) => (values[column] ?? '').trim();

  const subject = get('subject');
  if (subject.length < 2 || subject.length > 80) add('subject', 'Subject must be 2 to 80 characters.');
  const topic = get('topic');
  if (topic.length > 120) add('topic', 'Topic can be at most 120 characters.');
  const difficultyRaw = get('difficulty').toLowerCase() || 'medium';
  const difficulty = (['easy', 'medium', 'hard'] as const).find((value) => value === difficultyRaw);
  if (!difficulty) add('difficulty', 'Difficulty must be easy, medium or hard.');
  const questionType = TYPE_ALIASES[get('question_type').toLowerCase()];
  if (!questionType) add('question_type', 'Question type must be mcq, multi_select, true_false or descriptive.');
  const questionText = get('question_text');
  if (questionText.length < 3 || questionText.length > 4000) add('question_text', 'Question text must be 3 to 4,000 characters.');

  const options: Record<string, string> = {};
  let gap = false;
  for (const key of IMPORT_OPTION_KEYS) {
    const value = get(`option_${key.toLowerCase()}` as ImportColumn);
    if (value.length > 1000) add(`option_${key.toLowerCase()}`, 'An option can be at most 1,000 characters.');
    if (value) { if (gap) add(`option_${key.toLowerCase()}`, 'Fill the options in order, without gaps.'); options[key] = value; } else gap = true;
  }
  let correctAnswer = get('correct_answer');
  if (questionType === 'mcq' || questionType === 'multi_select') correctAnswer = correctAnswer.split(',').map((part) => part.trim().toUpperCase()).filter(Boolean).join(',');
  if (questionType === 'true_false') correctAnswer = correctAnswer.toLowerCase();
  if (correctAnswer.length > 500) add('correct_answer', 'The answer can be at most 500 characters.');
  const explanation = get('explanation');
  if (explanation.length > 2000) add('explanation', 'Explanation can be at most 2,000 characters.');
  const marks = numberCell(get('marks'), 1);
  if (marks === null || marks <= 0 || marks > 100) add('marks', 'Marks must be a number above 0 and at most 100.');
  const negativeMarks = numberCell(get('negative_marks'), 0);
  if (negativeMarks === null || negativeMarks > 100) add('negative_marks', 'Negative marks must be a number from 0 to 100.');
  else if (marks !== null && negativeMarks > marks) add('negative_marks', 'Negative marks cannot be more than the marks.');
  const tags = get('tags');
  if (tags.length > 200) add('tags', 'Tags can be at most 200 characters.');

  if (questionType) {
    const shape = questionShapeError(questionType, options, correctAnswer);
    if (shape) add(/answer|correct/i.test(shape) ? 'correct_answer' : 'option_a', shape);
  }
  if (issues.length > before || !difficulty || !questionType || marks === null || negativeMarks === null) return null;
  return { subject, topic, difficulty, questionType, questionText, options, correctAnswer, explanation, marks, negativeMarks, tags };
}

/**
 * Checks a sheet given as rows of cells (first row = column names). Row numbers are the spreadsheet's own
 * (the header is row 1). Blank rows are skipped. A file-level problem (columns, size) stops the check.
 */
export function checkImportTable(table: ReadonlyArray<ReadonlyArray<string>>): ImportCheck {
  const fail = (fileError: string): ImportCheck => ({ fileError, rows: [], issues: [] });
  if (table.length === 0) return fail('The file is empty.');
  const headers = table[0].map((cell) => cell.trim().toLowerCase());
  const unknown = headers.filter((header) => header && !(IMPORT_COLUMNS as readonly string[]).includes(header));
  if (unknown.length) return fail(`Unknown column${unknown.length === 1 ? '' : 's'}: ${unknown.slice(0, 5).join(', ')}. Use the template's column names.`);
  const repeated = headers.filter((header, index) => header && headers.indexOf(header) !== index);
  if (repeated.length) return fail(`Column listed twice: ${repeated[0]}.`);
  const missing = REQUIRED_COLUMNS.filter((column) => !headers.includes(column));
  if (missing.length) return fail(`Missing required column${missing.length === 1 ? '' : 's'}: ${missing.join(', ')}.`);

  const data = table.slice(1).map((cells, index) => ({ row: index + 2, cells })).filter(({ cells }) => cells.some((cell) => cell.trim() !== ''));
  if (data.length === 0) return fail('The file has no question rows.');
  if (data.length > IMPORT_MAX_ROWS) return fail(`A file can hold at most ${IMPORT_MAX_ROWS} questions; this one has ${data.length}. Split it into smaller files.`);

  const issues: ImportIssue[] = [];
  const seen = new Map<string, number>();
  const rows = data.map(({ row, cells }) => {
    if (cells.length > headers.length && cells.slice(headers.length).some((cell) => cell.trim() !== '')) {
      issues.push({ row, column: '', message: 'This row has more cells than there are column names.' });
    }
    const values: Record<string, string> = {};
    headers.forEach((header, index) => { if (header) values[header] = cells[index] ?? ''; });
    const question = checkRow(values, row, issues);
    if (question) {
      const key = normalizeQuestionText(question.questionText);
      const first = seen.get(key);
      if (first !== undefined) { issues.push({ row, column: 'question_text', message: `Same question as row ${first}.` }); return { row, question: null }; }
      seen.set(key, row);
    }
    return { row, question };
  });
  return { fileError: null, rows, issues };
}

/** Bulk add: the screen's rows in the import format, so they go through the same checks and history. */
export function bulkRowsToCsv(rows: ReadonlyArray<Readonly<Partial<Record<ImportColumn, string>>>>): string {
  return toCsv([[...IMPORT_COLUMNS], ...rows.map((row) => IMPORT_COLUMNS.map((column) => row[column] ?? ''))], false);
}
