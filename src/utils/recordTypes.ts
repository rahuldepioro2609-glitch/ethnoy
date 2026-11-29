// Results & Records (universal module): record types, the fields and outcomes each type allows, input checks,
// import format and merit ordering. Shared by the server (server/instituteWorkspace.ts) and the screens, so both
// apply the same rules. Merit ordering never breaks ties and never assigns rank numbers inside a tie: tie-break
// and rank numbering rules are open (policy register ML-1, ML-2).
import { safeCell, toCsv } from './questionImport.js';

export const RECORD_TYPES = [
  'scholarship_result', 'selection_list', 'competition_result', 'admission_result', 'examination_result',
  'academic_record', 'award', 'scheme_beneficiary', 'placement', 'other',
] as const;
export type RecordType = typeof RECORD_TYPES[number];
export const RECORD_TYPE_LABEL: Readonly<Record<RecordType, string>> = Object.freeze({
  scholarship_result: 'Scholarship result', selection_list: 'Merit / selection list', competition_result: 'Competition result',
  admission_result: 'Admission result', examination_result: 'Examination result', academic_record: 'Academic record',
  award: 'Award / achievement', scheme_beneficiary: 'Government scheme beneficiaries', placement: 'Placement / internship selection',
  other: 'Other official record',
});
/** What the list's name stands for, per type ("Scheme", "Competition", …). */
export const RECORD_TYPE_SUBJECT: Readonly<Record<RecordType, string>> = Object.freeze({
  scholarship_result: 'Scholarship', selection_list: 'Selection', competition_result: 'Competition', admission_result: 'Admission',
  examination_result: 'Examination', academic_record: 'Programme', award: 'Award', scheme_beneficiary: 'Scheme', placement: 'Drive / organisation', other: 'Record',
});

export const OUTCOMES = [
  'selected', 'not_selected', 'eligible', 'not_eligible', 'qualified', 'disqualified', 'winner', 'runner_up', 'awarded',
  'pass', 'fail', 'absent', 'pending', 'under_verification', 'withheld',
] as const;
export type Outcome = typeof OUTCOMES[number];
export const OUTCOME_LABEL: Readonly<Record<Outcome, string>> = Object.freeze({
  selected: 'Selected', not_selected: 'Not selected', eligible: 'Eligible', not_eligible: 'Not eligible', qualified: 'Qualified',
  disqualified: 'Disqualified', winner: 'Winner', runner_up: 'Runner-up', awarded: 'Awarded', pass: 'Pass', fail: 'Fail', absent: 'Absent',
  pending: 'Pending', under_verification: 'Under verification', withheld: 'Withheld',
});
export const POSITIVE_OUTCOMES: readonly Outcome[] = ['selected', 'eligible', 'qualified', 'winner', 'runner_up', 'awarded', 'pass'];
export const NEGATIVE_OUTCOMES: readonly Outcome[] = ['not_selected', 'not_eligible', 'disqualified', 'fail', 'absent'];
export const PENDING_OUTCOMES: readonly Outcome[] = ['pending', 'under_verification'];
export const outcomeTone = (outcome: string): 'green' | 'red' | 'amber' | 'slate' =>
  (POSITIVE_OUTCOMES as readonly string[]).includes(outcome) ? 'green' : (NEGATIVE_OUTCOMES as readonly string[]).includes(outcome) ? 'red' : (PENDING_OUTCOMES as readonly string[]).includes(outcome) ? 'amber' : 'slate';

const COMMON_OUTCOMES: readonly Outcome[] = ['pending', 'under_verification', 'withheld'];
export const TYPE_OUTCOMES: Readonly<Record<RecordType, readonly Outcome[]>> = Object.freeze({
  scholarship_result: ['selected', 'not_selected', 'eligible', 'not_eligible', ...COMMON_OUTCOMES],
  selection_list: ['selected', 'not_selected', 'eligible', 'not_eligible', 'qualified', 'disqualified', ...COMMON_OUTCOMES],
  competition_result: ['winner', 'runner_up', 'qualified', 'disqualified', 'awarded', ...COMMON_OUTCOMES],
  admission_result: ['selected', 'not_selected', 'eligible', 'not_eligible', ...COMMON_OUTCOMES],
  examination_result: ['pass', 'fail', 'absent', ...COMMON_OUTCOMES],
  academic_record: ['pass', 'fail', 'qualified', ...COMMON_OUTCOMES],
  award: ['awarded', ...COMMON_OUTCOMES],
  scheme_beneficiary: ['eligible', 'not_eligible', 'selected', 'not_selected', ...COMMON_OUTCOMES],
  placement: ['selected', 'not_selected', ...COMMON_OUTCOMES],
  other: [...OUTCOMES],
});

/** Type-specific fields (camelCase in requests; snake_case in import files and the database). */
export const RECORD_FIELDS = [
  'rollNumber', 'marks', 'maxMarks', 'score', 'grade', 'selectionPriority', 'selectionCategory', 'amount', 'awardTitle',
  'position', 'certificateNumber', 'organization', 'resultDate',
] as const;
export type RecordField = typeof RECORD_FIELDS[number];
export const RECORD_FIELD_LABEL: Readonly<Record<RecordField, string>> = Object.freeze({
  rollNumber: 'Roll number', marks: 'Marks obtained', maxMarks: 'Maximum marks', score: 'Score', grade: 'Grade', selectionPriority: 'Selection priority',
  selectionCategory: 'Selection category', amount: 'Amount (₹)', awardTitle: 'Award', position: 'Position', certificateNumber: 'Certificate number',
  organization: 'Institution / organisation', resultDate: 'Result date',
});
type Rule = 'required' | 'optional';
export const TYPE_FIELDS: Readonly<Record<RecordType, Readonly<Partial<Record<RecordField, Rule>>>>> = Object.freeze({
  scholarship_result: { marks: 'optional', maxMarks: 'optional', amount: 'optional', selectionCategory: 'optional', resultDate: 'optional' },
  selection_list: { marks: 'optional', maxMarks: 'optional', score: 'optional', selectionPriority: 'optional', selectionCategory: 'optional', resultDate: 'optional' },
  competition_result: { score: 'optional', position: 'optional', awardTitle: 'optional', certificateNumber: 'optional', organization: 'optional', resultDate: 'optional' },
  admission_result: { rollNumber: 'optional', marks: 'optional', maxMarks: 'optional', score: 'optional', selectionPriority: 'optional', selectionCategory: 'optional', resultDate: 'optional' },
  examination_result: { rollNumber: 'optional', marks: 'optional', maxMarks: 'required', grade: 'optional', resultDate: 'optional' },
  academic_record: { rollNumber: 'optional', marks: 'optional', maxMarks: 'optional', grade: 'optional', resultDate: 'optional' },
  award: { awardTitle: 'required', position: 'optional', amount: 'optional', certificateNumber: 'optional', organization: 'optional', resultDate: 'optional' },
  scheme_beneficiary: { amount: 'optional', selectionCategory: 'optional', resultDate: 'optional' },
  placement: { organization: 'required', selectionCategory: 'optional', amount: 'optional', resultDate: 'optional' },
  other: Object.fromEntries(RECORD_FIELDS.map((field) => [field, 'optional'])) as Partial<Record<RecordField, Rule>>,
});
export const fieldsFor = (type: RecordType): RecordField[] => RECORD_FIELDS.filter((field) => TYPE_FIELDS[type][field]);

export interface RecordValue {
  candidateName: string; studentId: string; applicationId: string; department: string; category: string; outcome: Outcome; remarks: string;
  rollNumber: string; marks: number | null; maxMarks: number | null; percentage: number | null; score: number | null; grade: string;
  selectionPriority: number | null; selectionCategory: string; amount: number | null; awardTitle: string; position: string;
  certificateNumber: string; organization: string; resultDate: string | null;
}
export interface FieldIssue { field: string; message: string }
const COMMON_KEYS = ['candidateName', 'studentId', 'applicationId', 'department', 'category', 'outcome', 'remarks'] as const;
export const RECORD_INPUT_KEYS: readonly string[] = [...COMMON_KEYS, ...RECORD_FIELDS];

const text = (value: unknown) => (value === undefined || value === null ? '' : String(value).trim());
function num(value: unknown): number | null | 'bad' {
  const raw = text(value);
  if (raw === '') return null;
  if (!/^-?\d+(\.\d+)?$/.test(raw)) return 'bad';
  return Number(raw);
}

/**
 * Checks one record for a type. Fields the type does not use must be empty; required ones must be filled.
 * Percentage is computed from marks and maximum marks (never typed). Unknown keys are refused by the caller.
 */
export function checkRecordInput(type: RecordType, input: Readonly<Record<string, unknown>>): { value: RecordValue | null; issues: FieldIssue[] } {
  const issues: FieldIssue[] = [];
  const add = (field: string, message: string) => issues.push({ field, message });
  const allowed = TYPE_FIELDS[type];
  const limit = (field: string, max: number, label: string) => { const v = text(input[field]); if (v.length > max) add(field, `${label} can be at most ${max} characters.`); return v; };
  const candidateName = text(input.candidateName);
  if (candidateName.length < 2 || candidateName.length > 120) add('candidateName', 'Candidate name must be 2 to 120 characters.');
  const studentId = limit('studentId', 40, 'Student ID');
  const applicationId = limit('applicationId', 40, 'Application ID');
  const department = limit('department', 80, 'Department');
  const category = limit('category', 40, 'Category');
  const remarks = limit('remarks', 500, 'Remarks');
  const outcomeRaw = text(input.outcome).toLowerCase().replace(/[\s-]+/g, '_');
  const outcome = TYPE_OUTCOMES[type].find((item) => item === outcomeRaw);
  if (!outcome) add('outcome', `Outcome must be one of: ${TYPE_OUTCOMES[type].map((item) => OUTCOME_LABEL[item]).join(', ')}.`);

  for (const field of RECORD_FIELDS) {
    const filled = text(input[field]) !== '';
    if (!allowed[field] && filled) add(field, `${RECORD_FIELD_LABEL[field]} is not used for this record type.`);
    if (allowed[field] === 'required' && !filled && !(field === 'maxMarks' && outcome === 'absent')) add(field, `${RECORD_FIELD_LABEL[field]} is required for this record type.`);
  }
  const numeric = (field: RecordField, min: number, max: number, integer = false): number | null => {
    if (!allowed[field]) return null;
    const value = num(input[field]);
    if (value === 'bad' || (value !== null && (value < min || value > max || (integer && !Number.isInteger(value))))) { add(field, `${RECORD_FIELD_LABEL[field]} must be ${integer ? 'a whole number' : 'a number'} from ${min} to ${max.toLocaleString('en-IN')}.`); return null; }
    return value;
  };
  const marks = numeric('marks', 0, 100_000);
  const maxMarks = numeric('maxMarks', 0.01, 100_000);
  const score = numeric('score', -100_000, 1_000_000);
  const selectionPriority = numeric('selectionPriority', 1, 1_000_000, true);
  const amount = numeric('amount', 0, 100_000_000);
  if (marks !== null && maxMarks !== null && marks > maxMarks) add('marks', 'Marks obtained cannot be more than the maximum marks.');
  if (marks !== null && maxMarks === null && allowed.maxMarks) add('maxMarks', 'Give the maximum marks with the marks obtained.');
  if (outcome === 'absent' && marks !== null) add('marks', 'An absent candidate has no marks.');
  if (type === 'examination_result' && outcome && outcome !== 'absent' && marks === null && !['pending', 'under_verification', 'withheld'].includes(outcome)) add('marks', 'Marks obtained are required for a pass or fail.');
  const resultDateRaw = allowed.resultDate ? text(input.resultDate) : '';
  let resultDate: string | null = null;
  if (resultDateRaw) {
    const iso = /^\d{4}-\d{2}-\d{2}$/.test(resultDateRaw) ? resultDateRaw : /^(\d{2})[/-](\d{2})[/-](\d{4})$/.test(resultDateRaw) ? resultDateRaw.replace(/^(\d{2})[/-](\d{2})[/-](\d{4})$/, '$3-$2-$1') : '';
    const date = iso ? new Date(`${iso}T00:00:00Z`) : null;
    if (!date || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) add('resultDate', 'Result date must be a real date (DD/MM/YYYY or YYYY-MM-DD).');
    else resultDate = iso;
  }
  const value: RecordValue = {
    candidateName, studentId, applicationId, department, category, outcome: outcome ?? 'pending', remarks,
    rollNumber: allowed.rollNumber ? limit('rollNumber', 60, 'Roll number').toUpperCase() : '',
    marks, maxMarks, percentage: marks !== null && maxMarks !== null && marks <= maxMarks ? Math.round((marks / maxMarks) * 10000) / 100 : null,
    score, grade: allowed.grade ? limit('grade', 10, 'Grade') : '', selectionPriority, selectionCategory: allowed.selectionCategory ? limit('selectionCategory', 80, 'Selection category') : '',
    amount, awardTitle: allowed.awardTitle ? limit('awardTitle', 160, 'Award') : '', position: allowed.position ? limit('position', 60, 'Position') : '',
    certificateNumber: allowed.certificateNumber ? limit('certificateNumber', 60, 'Certificate number') : '', organization: allowed.organization ? limit('organization', 160, 'Institution / organisation') : '', resultDate,
  };
  return { value: issues.length ? null : value, issues };
}

/** "2025-26", "2025-2026" or "FY 2025-26" (consecutive years), normalised to "2025-26" / "FY 2025-26". */
export function normalizeSession(raw: string): string | null {
  const match = /^(FY\s*)?(\d{4})\s*[-–/]\s*(\d{2}|\d{4})$/i.exec(raw.trim());
  if (!match) return null;
  const start = Number(match[2]);
  const end = match[3].length === 2 ? Math.floor(start / 100) * 100 + Number(match[3]) : Number(match[3]);
  if (start < 2000 || start > 2100 || end !== start + 1) return null;
  return `${match[1] ? 'FY ' : ''}${start}-${String(end % 100).padStart(2, '0')}`;
}

// --- Import format ----------------------------------------------------------------------------------------------
export const RECORD_IMPORT_SHEET = 'Records';
export const RECORD_IMPORT_MAX_ROWS = 2000;
const snake = (key: string) => key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
export const importColumnsFor = (type: RecordType): string[] => [...COMMON_KEYS, ...fieldsFor(type)].map(snake);
const KEY_BY_COLUMN: Readonly<Record<string, string>> = Object.fromEntries(RECORD_INPUT_KEYS.map((key) => [snake(key), key]));
export const recordTemplateCsv = (type: RecordType): string => toCsv([importColumnsFor(type)]);
export const recordImportHelp = (type: RecordType): Array<[string, string]> => [
  ['candidate_name', 'Required. 2 to 120 characters.'], ['student_id', 'Optional. Up to 40 characters; must be unique in the list.'],
  ['application_id', 'Optional. Up to 40 characters; must be unique in the list.'], ['department', 'Optional.'], ['category', 'Optional, for example General, OBC, SC, ST, EWS.'],
  ['outcome', `Required. One of: ${TYPE_OUTCOMES[type].map((item) => item).join(', ')}.`], ['remarks', 'Optional. Up to 500 characters.'],
  ...fieldsFor(type).map((field): [string, string] => [snake(field), `${TYPE_FIELDS[type][field] === 'required' ? 'Required' : 'Optional'}. ${RECORD_FIELD_LABEL[field]}${field === 'resultDate' ? ' (DD/MM/YYYY)' : ''}.`]),
];

export interface RecordImportRow { row: number; value: RecordValue | null }
export interface RecordImportIssue { row: number; column: string; message: string }
const identity = (value: RecordValue) => [value.studentId && `s:${value.studentId.toLowerCase()}`, value.applicationId && `a:${value.applicationId.toLowerCase()}`, value.rollNumber && `r:${value.rollNumber.toLowerCase()}`].filter(Boolean) as string[];
export const recordIdentityKeys = identity;

/** Checks an import table (first row = column names). Row numbers are the sheet's; blank rows are skipped. */
export function checkRecordTable(type: RecordType, table: ReadonlyArray<ReadonlyArray<string>>): { fileError: string | null; rows: RecordImportRow[]; issues: RecordImportIssue[] } {
  const fail = (fileError: string) => ({ fileError, rows: [], issues: [] });
  if (table.length === 0) return fail('The file is empty.');
  const columns = importColumnsFor(type);
  const headers = table[0].map((cell) => cell.trim().toLowerCase().replace(/[\s-]+/g, '_'));
  const unknown = headers.filter((header) => header && !columns.includes(header));
  if (unknown.length) {
    const otherType = unknown.filter((header) => KEY_BY_COLUMN[header]);
    return fail(otherType.length ? `These columns are not used for ${RECORD_TYPE_LABEL[type].toLowerCase()}: ${otherType.slice(0, 5).join(', ')}. Download this type's template.` : `Unknown column${unknown.length === 1 ? '' : 's'}: ${unknown.slice(0, 5).join(', ')}. Use the template's column names.`);
  }
  const repeated = headers.filter((header, index) => header && headers.indexOf(header) !== index);
  if (repeated.length) return fail(`Column listed twice: ${repeated[0]}.`);
  for (const required of ['candidate_name', 'outcome', ...fieldsFor(type).filter((field) => TYPE_FIELDS[type][field] === 'required').map(snake)]) {
    if (!headers.includes(required)) return fail(`Missing required column: ${required}.`);
  }
  const data = table.slice(1).map((cells, index) => ({ row: index + 2, cells })).filter(({ cells }) => cells.some((cell) => cell.trim() !== ''));
  if (data.length === 0) return fail('The file has no records.');
  if (data.length > RECORD_IMPORT_MAX_ROWS) return fail(`A file can hold at most ${RECORD_IMPORT_MAX_ROWS.toLocaleString('en-IN')} records; this one has ${data.length.toLocaleString('en-IN')}. Split it.`);
  const issues: RecordImportIssue[] = [];
  const seen = new Map<string, number>();
  const rows = data.map(({ row, cells }) => {
    if (cells.length > headers.length && cells.slice(headers.length).some((cell) => cell.trim() !== '')) issues.push({ row, column: '', message: 'This row has more cells than there are column names.' });
    const input: Record<string, string> = {};
    headers.forEach((header, index) => { if (header) input[KEY_BY_COLUMN[header]] = cells[index] ?? ''; });
    const checked = checkRecordInput(type, input);
    for (const issue of checked.issues) issues.push({ row, column: snake(issue.field), message: issue.message });
    if (!checked.value) return { row, value: null };
    const keys = identity(checked.value);
    const clash = keys.map((key) => seen.get(key)).find((other) => other !== undefined);
    if (clash !== undefined) { issues.push({ row, column: '', message: `Same Student ID, Application ID or roll number as row ${clash}.` }); return { row, value: null }; }
    keys.forEach((key) => seen.set(key, row));
    return { row, value: checked.value };
  });
  issues.sort((a, b) => a.row - b.row);
  return { fileError: null, rows, issues };
}

export function recordIssueReportCsv(issues: readonly RecordImportIssue[]): string {
  return toCsv([['row', 'column', 'problem'], ...issues.map((issue) => [String(issue.row), issue.column, issue.message])]);
}

// --- Merit ordering ---------------------------------------------------------------------------------------------
export const MERIT_CRITERIA = ['marks', 'percentage', 'score', 'selection_priority'] as const;
export type MeritCriterion = typeof MERIT_CRITERIA[number];
export const MERIT_CRITERION_LABEL: Readonly<Record<MeritCriterion, string>> = Object.freeze({ marks: 'Marks obtained (highest first)', percentage: 'Percentage (highest first)', score: 'Score (highest first)', selection_priority: 'Selection priority (1 first)' });
/** Criteria a type can be ordered by (only fields the type records). */
export function meritCriteriaFor(type: RecordType): MeritCriterion[] {
  const fields = TYPE_FIELDS[type];
  return MERIT_CRITERIA.filter((criterion) => (criterion === 'marks' || criterion === 'percentage' ? fields.marks : criterion === 'score' ? fields.score : fields.selectionPriority));
}
export interface MeritInput { id: string; name: string; value: number | null }
export interface MeritEntry { id: string; name: string; value: number; from: number; to: number; tie: boolean }
/**
 * Orders records by one criterion. Equal values form a tie group sharing a position range ("2–3"); no tie-break is
 * applied and no single rank is given inside a tie (ML-1, ML-2 are open). Records without a value are listed as
 * not ranked. Name only fixes the display order inside a tie.
 */
export function orderForMerit(records: readonly MeritInput[], criterion: MeritCriterion): { entries: MeritEntry[]; unranked: string[] } {
  const ascending = criterion === 'selection_priority';
  const ranked = records.filter((record) => record.value !== null && Number.isFinite(record.value))
    .sort((a, b) => (ascending ? a.value! - b.value! : b.value! - a.value!) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  const entries: MeritEntry[] = [];
  let index = 0;
  while (index < ranked.length) {
    let end = index;
    while (end + 1 < ranked.length && ranked[end + 1].value === ranked[index].value) end += 1;
    for (let i = index; i <= end; i += 1) entries.push({ id: ranked[i].id, name: ranked[i].name, value: ranked[i].value!, from: index + 1, to: end + 1, tie: end > index });
    index = end + 1;
  }
  return { entries, unranked: records.filter((record) => record.value === null || !Number.isFinite(record.value)).map((record) => record.id) };
}
export const positionLabel = (entry: Pick<MeritEntry, 'from' | 'to' | 'tie'>) => (entry.tie ? `${entry.from}–${entry.to} (tie)` : String(entry.from));

/** A published list's CSV export (formula-safe). */
export function recordsExportCsv(type: RecordType, rows: ReadonlyArray<Record<string, unknown>>): string {
  const columns = ['record_code', ...importColumnsFor(type), ...(TYPE_FIELDS[type].marks ? ['percentage'] : [])];
  return toCsv([columns, ...rows.map((row) => columns.map((column) => (row[column] === null || row[column] === undefined ? '' : String(row[column]))))]);
}
export { safeCell };
