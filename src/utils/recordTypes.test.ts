// Results & Records: shared rules (types, fields, outcomes, import, merit ordering). Synthetic data only.
import assert from 'node:assert/strict';
import test from 'node:test';
import { parseCsv } from './questionImport.ts';
import {
  RECORD_TYPES, TYPE_OUTCOMES, checkRecordInput, checkRecordTable, importColumnsFor, meritCriteriaFor, normalizeSession, orderForMerit, positionLabel,
  recordIssueReportCsv, recordTemplateCsv, recordsExportCsv,
} from './recordTypes.ts';

test('every type has its own outcomes; no type is forced into marks', () => {
  for (const type of RECORD_TYPES) assert.ok(TYPE_OUTCOMES[type].length >= 3, type);
  assert.deepEqual(TYPE_OUTCOMES.examination_result.slice(0, 3), ['pass', 'fail', 'absent']);
  assert.ok(!TYPE_OUTCOMES.award.includes('pass'));
  assert.deepEqual(importColumnsFor('award'), ['candidate_name', 'student_id', 'application_id', 'department', 'category', 'outcome', 'remarks', 'amount', 'award_title', 'position', 'certificate_number', 'organization', 'result_date']);
  assert.ok(!importColumnsFor('scholarship_result').includes('roll_number'), 'no roll number for scholarships');
  assert.ok(!importColumnsFor('competition_result').includes('amount'), 'no scholarship amount for competitions');
});

test('scholarship, competition and examination records each take only their fields', () => {
  const scholarship = checkRecordInput('scholarship_result', { candidateName: 'Synthetic Student', outcome: 'Selected', amount: '12000', category: 'OBC' });
  assert.deepEqual(scholarship.issues, []);
  assert.deepEqual([scholarship.value!.outcome, scholarship.value!.amount, scholarship.value!.marks], ['selected', 12000, null]);
  assert.match(checkRecordInput('scholarship_result', { candidateName: 'Synthetic', outcome: 'selected', rollNumber: 'R1' }).issues[0].message, /not used for this record type/);
  const competition = checkRecordInput('competition_result', { candidateName: 'Synthetic Team', outcome: 'runner-up', position: '2nd', score: 88 });
  assert.equal(competition.value!.outcome, 'runner_up');
  assert.match(checkRecordInput('competition_result', { candidateName: 'Synthetic', outcome: 'pass' }).issues[0].message, /Outcome must be one of/);
  const exam = checkRecordInput('examination_result', { candidateName: 'Synthetic', outcome: 'pass', marks: '487', maxMarks: '600', rollNumber: 'r-1' });
  assert.deepEqual([exam.value!.percentage, exam.value!.rollNumber], [81.17, 'R-1']);
  assert.match(checkRecordInput('examination_result', { candidateName: 'Synthetic', outcome: 'pass', maxMarks: '600' }).issues[0].message, /Marks obtained are required/);
  assert.deepEqual(checkRecordInput('examination_result', { candidateName: 'Synthetic', outcome: 'absent' }).issues, [], 'absent needs no marks');
  assert.match(checkRecordInput('examination_result', { candidateName: 'Synthetic', outcome: 'absent', marks: '1', maxMarks: '10' }).issues[0].message, /absent candidate has no marks/);
  assert.match(checkRecordInput('examination_result', { candidateName: 'Synthetic', outcome: 'pass', marks: '700', maxMarks: '600' }).issues[0].message, /cannot be more/);
  assert.match(checkRecordInput('award', { candidateName: 'Synthetic', outcome: 'awarded' }).issues[0].message, /Award is required/);
  assert.match(checkRecordInput('placement', { candidateName: 'Synthetic', outcome: 'selected' }).issues[0].message, /organisation is required/);
  assert.equal(checkRecordInput('award', { candidateName: 'Synthetic', outcome: 'awarded', awardTitle: 'Gold', resultDate: '05/01/2026' }).value!.resultDate, '2026-01-05');
  assert.match(checkRecordInput('award', { candidateName: 'Synthetic', outcome: 'awarded', awardTitle: 'Gold', resultDate: '31/02/2026' }).issues[0].message, /real date/);
  assert.match(checkRecordInput('selection_list', { candidateName: 'Synthetic', outcome: 'selected', selectionPriority: '1.5' }).issues[0].message, /whole number/);
});

test('sessions: academic and financial years, consecutive only', () => {
  assert.equal(normalizeSession('2025-26'), '2025-26');
  assert.equal(normalizeSession('2025 – 2026'), '2025-26');
  assert.equal(normalizeSession('fy 2025-26'), 'FY 2025-26');
  assert.equal(normalizeSession('2099-00'), null, 'end year must follow the start year');
  assert.equal(normalizeSession('2025-27'), null);
  assert.equal(normalizeSession('2025'), null);
});

test('import: columns per type, row problems, duplicates by IDs, blank rows skipped', () => {
  assert.equal(recordTemplateCsv('scheme_beneficiary'), 'candidate_name,student_id,application_id,department,category,outcome,remarks,selection_category,amount,result_date\r\n');
  assert.match(checkRecordTable('competition_result', [['candidate_name', 'outcome', 'amount']]).fileError!, /not used for competition result/);
  assert.match(checkRecordTable('award', [['candidate_name', 'outcome']]).fileError!, /Missing required column: award_title/);
  const csv = 'Candidate Name,Student ID,Outcome,Amount\nSynthetic A,S1,selected,5000\n,,,\nSynthetic B,s1,selected,\nSynthetic C,,maybe,\n';
  const result = checkRecordTable('scholarship_result', parseCsv(csv));
  assert.equal(result.fileError, null);
  assert.deepEqual(result.rows.map((row) => [row.row, Boolean(row.value)]), [[2, true], [4, false], [5, false]]);
  assert.deepEqual(result.issues.map((issue) => [issue.row, issue.column]), [[4, ''], [5, 'outcome']]);
  assert.match(result.issues[0].message, /as row 2/);
  assert.equal(recordIssueReportCsv([{ row: 5, column: 'outcome', message: '=cmd' }]), "row,column,problem\r\n5,outcome,'=cmd\r\n");
});

test('merit ordering: chosen criterion only, ties stay unresolved groups, missing values are not ranked', () => {
  assert.deepEqual(meritCriteriaFor('award'), [], 'nothing to order an award list by');
  assert.deepEqual(meritCriteriaFor('scholarship_result'), ['marks', 'percentage']);
  assert.deepEqual(meritCriteriaFor('selection_list'), ['marks', 'percentage', 'score', 'selection_priority']);
  const ordered = orderForMerit([
    { id: 'a', name: 'Synthetic A', value: 80 }, { id: 'b', name: 'Synthetic B', value: 90 }, { id: 'c', name: 'Synthetic C', value: 80 },
    { id: 'd', name: 'Synthetic D', value: null }, { id: 'e', name: 'Synthetic E', value: 70 },
  ], 'percentage');
  assert.deepEqual(ordered.entries.map((entry) => [entry.id, positionLabel(entry)]), [['b', '1'], ['a', '2–3 (tie)'], ['c', '2–3 (tie)'], ['e', '4']]);
  assert.deepEqual(ordered.unranked, ['d']);
  const priority = orderForMerit([{ id: 'x', name: 'X', value: 2 }, { id: 'y', name: 'Y', value: 1 }], 'selection_priority');
  assert.deepEqual(priority.entries.map((entry) => entry.id), ['y', 'x'], 'priority 1 comes first');
});

test('export of a published list is formula-safe and has the type columns', () => {
  const csv = recordsExportCsv('scholarship_result', [{ record_code: 'REC-1', candidate_name: '=HYPERLINK("x")', outcome: 'selected', amount: '5000.00', marks: null }]);
  const [head, row] = csv.trim().split('\r\n');
  assert.ok(head.startsWith('record_code,candidate_name,') && head.endsWith(',percentage'));
  assert.match(row, /^REC-1,"'=HYPERLINK\(""x""\)"/);
});
