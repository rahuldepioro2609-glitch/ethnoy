// Question Bank stages 1 to 4: helpers and screens. ELTNOY approves; the Institute never sees approve or reject.
import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DEFAULT_QUESTION_FILTERS, EMPTY_BULK_COMMON, canAddToSet, questionSetListPath, questionSetMix, EMPTY_EDITOR, bulkImportRows, bulkMovesFor, editorBody, editorFromQuestion, editorIssues, emptyBulkRow, importRequestPath, importSourceFor, issuesByCard, questionSearchPath } from '../../../utils/questionBankView.ts';
import { bulkRowsToCsv, checkImportTable, parseCsv } from '../../../utils/questionImport.ts';
import { questionActions } from '../../../utils/workspaceQuestions.ts';
import { QuestionReviewPanel } from '../../admin/QuestionReviewPanel.tsx';
import { PaperDetail } from '../papers/PaperDetail.tsx';
import { PaperPlanEditor } from '../papers/PaperPlanEditor.tsx';
import { PapersTab } from '../papers/PapersTab.tsx';
import { emptyPaper } from '../../../utils/paperBuilderView.ts';
import { QuestionBankSection } from '../QuestionBankSection.tsx';
import { AddToSet } from './AddToSet.tsx';
import { BulkAddPanel } from './BulkAddPanel.tsx';
import { ImportHistoryTab } from './ImportHistoryTab.tsx';
import { ImportPanel } from './ImportPanel.tsx';
import { QuestionEditor } from './QuestionEditor.tsx';
import { QuestionSetDetail } from './QuestionSetDetail.tsx';
import { QuestionSetsTab } from './QuestionSetsTab.tsx';

test('search path carries only non-default filters; pages and dates are kept', () => {
  assert.equal(questionSearchPath(DEFAULT_QUESTION_FILTERS), '/api/center/questions/search');
  const url = new URL(questionSearchPath({ ...DEFAULT_QUESTION_FILTERS, search: ' QN-1A2B ', subject: 'Biology', status: 'rejected', from: '2026-11-01', to: 'bad', page: 3, pageSize: 25 }), 'https://example.invalid');
  assert.deepEqual(Object.fromEntries(url.searchParams), { search: 'QN-1A2B', subject: 'Biology', status: 'rejected', from: '2026-11-01', page: '3', pageSize: '25' });
});

test('bulk moves offered only when they fit every selected status; never approval', () => {
  assert.deepEqual(bulkMovesFor(['draft', 'draft']), ['submit', 'archive']);
  assert.deepEqual(bulkMovesFor(['in_review']), ['withdraw']);
  assert.deepEqual(bulkMovesFor(['draft', 'in_review']), []);
  assert.deepEqual(bulkMovesFor(['approved', 'rejected']), ['archive']);
  for (const status of ['draft', 'in_review', 'approved', 'rejected', 'archived']) {
    assert.equal(questionActions(status).some((action) => action.to === 'approved' || action.to === 'rejected'), false, status);
  }
});

test('editor checks shape and marks; body and reload round-trip', () => {
  const form = { ...EMPTY_EDITOR, subject: 'Biology', questionText: 'Which organelle produces energy?', options: { A: 'Nucleus', B: 'Mitochondria', C: '', D: '' }, correctAnswer: 'B', marks: '2', negativeMarks: '0.5' };
  assert.deepEqual(editorIssues(form), []);
  assert.ok(editorIssues({ ...form, correctAnswer: 'C' }).some((issue) => issue.includes('one of the options')));
  assert.ok(editorIssues({ ...form, negativeMarks: '3' }).some((issue) => issue.includes('Negative')));
  const body = editorBody(form);
  assert.deepEqual(body.options, { A: 'Nucleus', B: 'Mitochondria' }, 'empty options are dropped');
  const reloaded = editorFromQuestion({ subject: 'Biology', question_type: 'mcq', question_text: 'Q', options_json: { A: 'x', B: 'y' }, correct_answer: 'A', marks: '2.00', negative_marks: '0.50', difficulty: 'easy' });
  assert.deepEqual([reloaded.marks, reloaded.negativeMarks, reloaded.options.A], ['2', '0.5', 'x']);
});

test('screens: Institute sees ELTNOY review, no approve controls; only working tabs; Super Admin queue loads', () => {
  const section = renderToStaticMarkup(<QuestionBankSection />);
  for (const text of ['Question Bank', 'Total questions', 'Under ELTNOY review', 'Add question', 'Bulk add', 'Import Excel / CSV', 'Create question set', 'Question sets', 'Import history', 'Build question paper', 'Tender requests', 'Question Bank workflow', 'Recent activity']) assert.ok(section.includes(text), text);
  assert.doesNotMatch(section, /<button[^>]*>(?:(?!<\/button>).)*>(?:Approve|Reject)</i, 'the Institute never approves');
  assert.doesNotMatch(section, /<span class="sr-only">not available yet<\/span>/, 'every workflow step works now');
  const editor = renderToStaticMarkup(<QuestionEditor editing={null} onDone={() => undefined} onCancel={() => undefined} />);
  assert.match(editor, /Save and submit for ELTNOY review/);
  const review = renderToStaticMarkup(<QuestionReviewPanel />);
  assert.match(review, /Question review/);
  assert.match(review, /Awaiting review/);
  assert.match(review, /Loading questions/);
});

test('stage 2 helpers: request path, file type, bulk rows to the import format and problems back to the right card', () => {
  assert.equal(importSourceFor('Bank.XLSX'), 'xlsx');
  assert.equal(importSourceFor('bank.csv'), 'csv');
  assert.equal(importSourceFor('bank.xls'), null, 'old .xls files are not read');
  const url = new URL(importRequestPath({ mode: 'save', source: 'csv', fileName: 'C:\\docs\\my/bank?.csv', submit: true }), 'https://example.invalid');
  assert.deepEqual(Object.fromEntries(url.searchParams), { mode: 'save', source: 'csv', fileName: 'C__docs_my_bank_.csv', submit: '1' });
  assert.equal(new URL(importRequestPath({ mode: 'check', source: 'bulk_add' }), 'https://example.invalid').search, '?mode=check&source=bulk_add');

  const common = { ...EMPTY_BULK_COMMON, subject: 'Biology', marks: '2' };
  const rows = [{ ...emptyBulkRow(), questionText: 'Synthetic one?', options: { A: 'x', B: 'y', C: '', D: '' }, correctAnswer: 'A' }, emptyBulkRow(), { ...emptyBulkRow(), questionText: 'Synthetic three?', options: { A: 'x', B: 'y', C: '', D: '' }, correctAnswer: 'E' }];
  const built = bulkImportRows(common, rows);
  assert.deepEqual(built.cards, [0, 2], 'blank cards are skipped');
  const check = checkImportTable(parseCsv(bulkRowsToCsv(built.rows)));
  assert.equal(check.rows[0].question?.marks, 2);
  const byCard = issuesByCard(check.issues, built.cards);
  assert.deepEqual([...byCard.keys()], [2], 'the problem in spreadsheet row 3 belongs to the third card');
  const tf = bulkImportRows({ ...common, questionType: 'true_false' }, [{ ...emptyBulkRow(), questionText: 'Synthetic statement.', options: { A: 'ignored', B: '', C: '', D: '' }, correctAnswer: 'true' }]);
  assert.equal('option_a' in tf.rows[0], false, 'options are not sent for true/false');
  assert.deepEqual(checkImportTable(parseCsv(bulkRowsToCsv(tf.rows))).issues, []);
});

test('stage 2 screens: template and check before import; bulk add checks first; history loads', () => {
  const importer = renderToStaticMarkup(<ImportPanel onDone={() => undefined} onCancel={() => undefined} />);
  for (const text of ['Excel template (.xlsx)', 'CSV template', 'Choose file', 'Check file', 'Up to 500 questions']) assert.ok(importer.includes(text), text);
  assert.doesNotMatch(importer, />Import \d+ question/, 'nothing can be imported before the file is checked');
  const bulk = renderToStaticMarkup(<BulkAddPanel onDone={() => undefined} onCancel={() => undefined} />);
  assert.match(bulk, /Bulk add questions/);
  assert.match(bulk, /<button[^>]*disabled=""[^>]*>Add 0 questions</, 'adding is disabled until the rows are checked');
  assert.equal((bulk.match(/aria-label="Question \d+"/g) ?? []).length, 3);
  assert.match(renderToStaticMarkup(<ImportHistoryTab refreshKey={0} />), /Loading import history/);
});

test('stage 3 helpers: set list path, the mix line, and who may join a set', () => {
  assert.equal(questionSetListPath({}), '/api/center/question-sets');
  assert.equal(questionSetListPath({ search: ' cells ', status: 'archived', page: 2, pageSize: 50 }), '/api/center/question-sets?search=cells&status=archived&page=2&pageSize=50');
  assert.equal(questionSetMix({ id: 's', set_code: 'QS-1', name: 'S', description: '', status: 'active', version: 1, created_at: '', updated_at: '', questions: 0 }), 'No questions yet');
  assert.equal(questionSetMix({ id: 's', set_code: 'QS-1', name: 'S', description: '', status: 'active', version: 1, created_at: '', updated_at: '', questions: 3, usable: 2, total_marks: '4.50', easy: 2, medium: 0, hard: 0 }), '2 usable of 3 · 4.50 marks · 2 easy');
  assert.equal(canAddToSet(['approved', 'approved']), true);
  assert.equal(canAddToSet(['approved', 'in_review']), false);
  assert.equal(canAddToSet([]), false);
});

test('stage 3 screens: sets tab and detail load; add-to-set starts closed', () => {
  assert.match(renderToStaticMarkup(<QuestionSetsTab refreshKey={0} createRequested={false} onCreateOpened={() => undefined} onChanged={() => undefined} />), /Loading question sets/);
  assert.match(renderToStaticMarkup(<QuestionSetDetail setId="s1" onBack={() => undefined} onChanged={() => undefined} />), /Loading the question set/);
  const add = renderToStaticMarkup(<AddToSet questionIds={['q1']} onDone={() => undefined} onError={() => undefined} />);
  assert.match(add, />Add to question set</);
});

test('stage 4 screens: papers tab keeps earlier blueprints; builder and detail load; no ELTNOY submission control', () => {
  const tab = renderToStaticMarkup(<PapersTab refreshKey={0} createRequested={false} onCreateOpened={() => undefined} onChanged={() => undefined} />);
  assert.match(tab, /Loading papers/);
  assert.match(tab, /Build question paper/);
  assert.match(tab, /Earlier paper blueprints/);
  assert.match(renderToStaticMarkup(<PaperPlanEditor initial={emptyPaper()} editing={null} onSaved={() => undefined} onCancel={() => undefined} />), /Loading question sets/);
  assert.match(renderToStaticMarkup(<PaperDetail paperId="p1" onBack={() => undefined} onChanged={() => undefined} />), /Loading the paper/);
  for (const markup of [tab, renderToStaticMarkup(<QuestionBankSection />)]) assert.doesNotMatch(markup, /<button[^>]*>(?:(?!<\/button>).)*(Submit to ELTNOY|Send to ELTNOY|Publish)/i);
});
