// Tender to Question Paper: helpers and screens. Stored states only; no ELTNOY submission (F-5) and no
// paper-setter invitations (Q117 / D-08 / C-18).
import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  EMPTY_TENDER_FORM, defaultSections, expectedMarks, formFromTender, istInputToIso, isoToIstInput, tenderBody, tenderFormIssues, workflowSteps,
} from '../../../utils/tenderView.ts';
import { QuestionBankSection } from '../QuestionBankSection.tsx';
import { TenderPanel } from './TenderPanel.tsx';

test('workflow steps come from stored data; ELTNOY review is never shown as done', () => {
  const draft = workflowSteps({ status: 'draft', required_count: 10, approved: 0, paper_versions: 0, finalized: false });
  assert.deepEqual(draft.map((step) => step.state), ['done', 'current', 'todo', 'todo', 'todo', 'blocked']);
  const done = workflowSteps({ status: 'closed', required_count: 10, approved: 12, paper_versions: 2, finalized: true });
  assert.deepEqual(done.map((step) => step.state), ['done', 'done', 'done', 'done', 'done', 'blocked']);
  assert.equal(done.at(-1)!.label, 'ELTNOY review (F-5)');
});

test('India-time deadline input converts both ways', () => {
  assert.equal(istInputToIso('2026-11-30T23:59'), '2026-11-30T18:29:00.000Z');
  assert.equal(isoToIstInput('2026-11-30T18:29:00.000Z'), '2026-11-30T23:59');
  assert.equal(istInputToIso('30/11/2026'), null);
});

test('tender form checks and request body', () => {
  const now = Date.parse('2026-11-29T00:00:00Z');
  const form = { ...EMPTY_TENDER_FORM, examId: 'e1', subject: 'Biology', easyCount: '2', mediumCount: '3', hardCount: '1', marksPerQuestion: '2', negativeMarks: '0.5', deadline: '2026-12-10T17:00' };
  assert.deepEqual(tenderFormIssues(form, false, now), []);
  assert.ok(tenderFormIssues({ ...form, negativeMarks: '3' }, false, now).some((issue) => issue.includes('Negative')));
  assert.ok(tenderFormIssues({ ...form, marksPerQuestion: '1.1' }, false, now).some((issue) => issue.includes('0.25')));
  assert.ok(tenderFormIssues({ ...form, deadline: '2026-11-01T10:00' }, false, now).some((issue) => issue.includes('future')));
  assert.ok(tenderFormIssues({ ...form, easyCount: '0', mediumCount: '0', hardCount: '0' }, false, now).some((issue) => issue.includes('at least one')));
  const body = tenderBody(form, null);
  assert.deepEqual([body.examId, body.requiredCount, body.marksPerQuestion, body.deadline], ['e1', 6, 2, '2026-12-10T11:30:00.000Z']);
  const edit = tenderBody(form, { expectedUpdatedAt: '2026-11-28T10:00:00.000Z' });
  assert.equal('examId' in edit, false, 'the examination is fixed after creation');
  assert.equal(formFromTender({ exam_id: 'e1', subject: 'Bio', question_type: 'mcq', easy_count: 1, medium_count: 0, hard_count: 0, marks_per_question: '2.00', negative_marks: '0.00', deadline: '2026-12-10T11:30:00.000Z', languages: ['Hindi'] }).deadline, '2026-12-10T17:00');
  assert.deepEqual(defaultSections({ easy_count: 2, medium_count: 0, hard_count: 1 }).map((section) => [section.name, section.count, section.difficulty]), [['Section A (easy)', 2, 'easy'], ['Section B (hard)', 1, 'hard']]);
  assert.equal(expectedMarks([{ name: 'A', count: 3, difficulty: 'any', topic: '' }], 1.25), 3.75);
});

test('screens: real tabs only, honest limits, no ELTNOY submission or invitation controls', () => {
  const section = renderToStaticMarkup(<QuestionBankSection />);
  assert.match(section, /Tender requests/);
  assert.match(section, /role="tab"[^>]*>(?:(?!<\/button>).)*Question sets/, 'question sets have their own tab (stage 3)');
  const panel = renderToStaticMarkup(<TenderPanel />);
  assert.match(panel, /Paper setters cannot sign in to ELTNOY yet/);
  assert.match(panel, /waits for an ELTNOY decision \(F-5\)/);
  assert.match(panel, /Loading tenders/);
  assert.doesNotMatch(panel, /<button[^>]*>(?:(?!<\/button>).)*(Submit for ELTNOY|Publish|Invite|Download)/i);
});
