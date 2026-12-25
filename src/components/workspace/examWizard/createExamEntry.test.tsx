// Both "Create Examination" entry points open the same wizard (CreateExamWizard through ExamManagementPanel).
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ExamManagementPanel } from '../ExamManagementPanel.tsx';

test('Exam Management shows the list; the sidebar entry opens the same wizard straight away', () => {
  const list = renderToStaticMarkup(<ExamManagementPanel />);
  assert.match(list, /id="workspace-exams-heading"/);
  assert.doesNotMatch(list, /id="create-exam-heading"/);
  const wizard = renderToStaticMarkup(<ExamManagementPanel startWizard onWizardExit={() => undefined} />);
  assert.match(wizard, /id="create-exam-heading"[^>]*>Create Examination</);
  assert.doesNotMatch(wizard, /id="workspace-exams-heading"/);
});

test('the sidebar Create Examination item goes to the wizard, not the old listing form', async () => {
  const portal = await readFile(new URL('../../RolePortal.tsx', import.meta.url), 'utf8');
  const item = portal.match(/\{ id: '([\w-]+)', label: 'Create Examination'/);
  assert.equal(item?.[1], 'institute-create-exam');
  assert.match(portal, /activeInstituteSection === 'institute-create-exam' && \(\s*<ExamManagementPanel key=\{createExamVisit\} startWizard/);
  assert.equal((portal.match(/<CreateExamWizard/g) ?? []).length, 0, 'no second wizard in the portal');
});
