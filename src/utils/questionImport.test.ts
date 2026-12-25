// Question Bank stage 2: the shared import format (server and screen use the same checks). Synthetic data only.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  IMPORT_COLUMNS, IMPORT_MAX_ROWS, bulkRowsToCsv, checkImportTable, errorReportCsv, normalizeQuestionText, parseCsv, templateCsv, toCsv,
} from './questionImport.ts';

const HEAD = ['subject', 'question_type', 'question_text', 'option_a', 'option_b', 'option_c', 'correct_answer', 'marks', 'negative_marks'];
const table = (...rows: string[][]) => [HEAD, ...rows];
const good = (text = 'Synthetic question one?') => ['Biology', 'mcq', text, 'One', 'Two', '', 'b', '2', '0.5'];

test('CSV: quotes, doubled quotes, commas, new lines inside cells, CR LF, BOM; an unclosed quote is refused', () => {
  assert.deepEqual(parseCsv('﻿a,b\r\n"x, y","say ""hi"""\r\n"line1\nline2",z'), [['a', 'b'], ['x, y', 'say "hi"'], ['line1\nline2', 'z']]);
  assert.deepEqual(parseCsv('a,b\n'), [['a', 'b']]);
  assert.throws(() => parseCsv('a,"b\n'), /never closed/);
});

test('file checks: unknown, repeated and missing columns, empty files and the row limit', () => {
  assert.match(checkImportTable([]).fileError!, /empty/);
  assert.match(checkImportTable([['subject', 'question_type', 'question_text', 'answer']]).fileError!, /Unknown column: answer/);
  assert.match(checkImportTable([['subject', 'subject', 'question_type', 'question_text']]).fileError!, /twice: subject/);
  assert.match(checkImportTable([['subject', 'question_text']]).fileError!, /Missing required column: question_type/);
  assert.match(checkImportTable([HEAD, ['', '', '']]).fileError!, /no question rows/);
  const many = table(...Array.from({ length: IMPORT_MAX_ROWS + 1 }, (_, i) => good(`Synthetic question ${i}?`)));
  assert.match(checkImportTable(many).fileError!, /at most 500/);
  assert.equal(checkImportTable(table(...Array.from({ length: IMPORT_MAX_ROWS }, (_, i) => good(`Synthetic question ${i}?`)))).fileError, null);
  assert.equal(checkImportTable([['Subject ', 'QUESTION_TYPE', 'question_text'], ['Biology', 'descriptive', 'Explain osmosis.']]).fileError, null, 'column names ignore case and spaces');
});

test('rows: values are normalised, defaults applied, and row numbers are the spreadsheet rows (blank rows skipped)', () => {
  const result = checkImportTable(table(good(), [], ['Physics', 'Multiple choice', 'Synthetic pick two?', 'A1', 'B1', 'C1', ' a , c ', '', ''], ['Chemistry', 'True/False', 'Synthetic statement.', '', '', '', 'TRUE', '1', '']));
  assert.deepEqual(result.issues, []);
  assert.deepEqual(result.rows.map((row) => row.row), [2, 4, 5]);
  const [mcq, multi, tf] = result.rows.map((row) => row.question!);
  assert.deepEqual([mcq.questionType, mcq.correctAnswer, mcq.difficulty, mcq.marks, mcq.negativeMarks, mcq.options], ['mcq', 'B', 'medium', 2, 0.5, { A: 'One', B: 'Two' }]);
  assert.deepEqual([multi.questionType, multi.correctAnswer, multi.marks], ['multi_select', 'A,C', 1]);
  assert.deepEqual([tf.questionType, tf.correctAnswer, tf.options], ['true_false', 'true', {}]);
});

test('rows: every problem is reported with its row and column; a bad row never yields a question', () => {
  const cases: Array<[string[], string, RegExp]> = [
    [['B', 'mcq', 'Synthetic?', 'One', 'Two', '', 'A', '1', '0'], 'subject', /2 to 80/],
    [['Biology', 'essay', 'Synthetic?', '', '', '', '', '1', '0'], 'question_type', /mcq, multi_select/],
    [['Biology', 'mcq', 'Hi', 'One', 'Two', '', 'A', '1', '0'], 'question_text', /3 to 4,000/],
    [['Biology', 'mcq', 'Synthetic?', 'One', '', 'Three', 'A', '1', '0'], 'option_c', /without gaps/],
    [['Biology', 'mcq', 'Synthetic?', 'One', 'Two', '', 'A,B', '1', '0'], 'correct_answer', /exactly one/],
    [['Biology', 'mcq', 'Synthetic?', 'One', 'Two', '', 'D', '1', '0'], 'correct_answer', /one of the options/],
    [['Biology', 'true_false', 'Synthetic?', '', '', '', 'yes', '1', '0'], 'correct_answer', /true" or "false/],
    [['Biology', 'descriptive', 'Synthetic?', 'One', '', '', '', '1', '0'], 'option_a', /no options/],
    [['Biology', 'mcq', 'Synthetic?', 'One', 'Two', '', 'A', 'two', '0'], 'marks', /number above 0/],
    [['Biology', 'mcq', 'Synthetic?', 'One', 'Two', '', 'A', '0', '0'], 'marks', /number above 0/],
    [['Biology', 'mcq', 'Synthetic?', 'One', 'Two', '', 'A', '1', '2'], 'negative_marks', /more than the marks/],
    [['Biology', 'mcq', 'Synthetic?', 'One', 'Two', '', 'A', '1', '-1'], 'negative_marks', /0 to 100/],
  ];
  for (const [cells, column, message] of cases) {
    const result = checkImportTable(table(cells));
    assert.equal(result.rows[0].question, null, `${column}: no question`);
    assert.ok(result.issues.some((issue) => issue.row === 2 && issue.column === column && message.test(issue.message)), `${column}: ${JSON.stringify(result.issues)}`);
  }
  const extra = checkImportTable([['subject', 'question_type', 'question_text'], ['Biology', 'descriptive', 'Synthetic?', 'stray']]);
  assert.match(extra.issues[0].message, /more cells/);
});

test('duplicates inside one file ignore case and spacing; the first copy stays', () => {
  const result = checkImportTable(table(good('Synthetic  question?'), good('synthetic question?  ')));
  assert.ok(result.rows[0].question);
  assert.equal(result.rows[1].question, null);
  assert.deepEqual(result.issues, [{ row: 3, column: 'question_text', message: 'Same question as row 2.' }]);
  assert.equal(normalizeQuestionText('  A\t\tB\nC '), 'a b c');
});

test('template is column names only; error report and CSV export cannot run formulas; bulk add keeps text as typed', () => {
  assert.equal(templateCsv(), `${IMPORT_COLUMNS.join(',')}\r\n`);
  assert.equal(errorReportCsv([{ row: 2, column: 'marks', message: '=HYPERLINK("x")' }]), 'row,column,problem\r\n2,marks,"\'=HYPERLINK(""x"")"\r\n');
  assert.equal(toCsv([['-1', '@x', 'plain']]), "'-1,'@x,plain\r\n");
  const csv = bulkRowsToCsv([{ subject: 'Maths', question_type: 'mcq', question_text: '-5 + 2 = ?, choose "one"', option_a: '-3', option_b: '=7', correct_answer: 'A' }]);
  const result = checkImportTable(parseCsv(csv));
  assert.deepEqual(result.issues, []);
  assert.equal(result.rows[0].question!.questionText, '-5 + 2 = ?, choose "one"');
  assert.deepEqual(result.rows[0].question!.options, { A: '-3', B: '=7' });
});
