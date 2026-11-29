// Results & Records screens and helpers. Synthetic data only.
import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DEFAULT_RECORD_FILTERS, emptyRecordForm, headlineValue, listFormIssues, recordFormBody, recordFormFrom, recordFormIssues, recordSearchPath, type RecordRow } from '../../../utils/recordsView.ts';
import { RecordReviewPanel } from '../../admin/RecordReviewPanel.tsx';
import { RecordImport } from './RecordImport.tsx';
import { RecordsSection } from './RecordsSection.tsx';

const row = (o: Partial<RecordRow> = {}): RecordRow => ({ id: 'r1', record_code: 'REC-1', list_id: 'l1', candidate_name: 'Synthetic', student_id: '', application_id: 'SCH1', roll_number: '', department: '', category: 'OBC', outcome: 'selected', remarks: '', marks: '487.00', max_marks: '600.00', percentage: '81.17', score: null, grade: '', selection_priority: null, selection_category: '', amount: null, award_title: '', position: '', certificate_number: '', organization: '', result_date: null, version: 1, ...o });

test('search path carries only non-default filters', () => {
  assert.equal(recordSearchPath(DEFAULT_RECORD_FILTERS), '/api/center/records');
  assert.equal(recordSearchPath({ ...DEFAULT_RECORD_FILTERS, recordType: 'award', outcome: 'positive', listStatus: 'published', page: 2, pageSize: 25 }), '/api/center/records?recordType=award&outcome=positive&listStatus=published&page=2&pageSize=25');
});

test('record form follows the type: only its fields are sent; reload round-trips; the shared checks apply', () => {
  const form = { ...emptyRecordForm('competition_result'), candidateName: 'Synthetic Team', outcome: 'winner', position: '1st', score: '95' };
  assert.equal('amount' in form, false, 'no scholarship amount on a competition form');
  assert.deepEqual(recordFormBody('competition_result', { ...form, amount: '5' }), { candidateName: 'Synthetic Team', outcome: 'winner', score: '95', position: '1st' });
  assert.deepEqual(recordFormIssues('competition_result', form), []);
  assert.match(recordFormIssues('examination_result', { ...emptyRecordForm('examination_result'), candidateName: 'Synthetic', outcome: 'pass', maxMarks: '600' })[0].message, /Marks obtained are required/);
  const back = recordFormFrom('examination_result', row());
  assert.deepEqual([back.marks, back.maxMarks, back.outcome], ['487', '600', 'selected']);
  assert.equal(headlineValue('examination_result', row()), '487 / 600 (81.17%)');
  assert.equal(headlineValue('scholarship_result', row({ marks: null, max_marks: null, percentage: null, amount: '12000.00' })), '₹12,000');
  assert.deepEqual(listFormIssues({ recordType: 'award', title: 'Synthetic awards', session: '2025-26', department: '', examId: '', eligibilityCriteria: '', description: '' }), []);
  assert.match(listFormIssues({ recordType: 'award', title: 'Synthetic awards', session: '2025-26', department: '', examId: 'x', eligibilityCriteria: '', description: '' }).join(), /Only an examination result list/);
});

test('screens: real counts only, all six tabs, earlier examination results kept, no publish control for the Institute', () => {
  const section = renderToStaticMarkup(<RecordsSection />);
  for (const text of ['Total records', 'Draft records', 'Submitted for review', 'Approved records', 'Published records', 'Selected / eligible', 'Not selected', 'Pending verification', 'Results &amp; Records', 'Upload &amp; Validate', 'Merit Lists', 'Review &amp; Approval', 'Published Records', 'History &amp; Reports', 'Result upload workflow', 'Earlier examination results']) assert.ok(section.includes(text), text);
  assert.doesNotMatch(section, /Institute Workspace ›|Quick actions/, 'one page heading; no action card repeating the tabs');
  assert.doesNotMatch(section, /<p class="text-xl font-black text-slate-900">\d/, 'no figure before the server answers');
  assert.doesNotMatch(section, /<button[^>]*>(?:(?!<\/button>).)*>(?:Approve|Publish|Publish results)</i);
  assert.match(renderToStaticMarkup(<RecordImport list={null} onDone={() => undefined} />), /Choose a record list/);
  assert.match(renderToStaticMarkup(<RecordReviewPanel />), /Loading record lists/);
});
