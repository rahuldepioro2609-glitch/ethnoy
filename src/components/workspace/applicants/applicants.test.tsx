// Applicants & Verification screens (server-rendered markup): honest states, no fake payment, no bulk actions.
import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ApplicationsPanel, REVIEW_LABEL } from '../ApplicationsPanel.tsx';
import { ApplicantDrawer, StatusBadge } from './ApplicantDrawer.tsx';

test('the screen starts in a loading state with real controls and no bulk selection', () => {
  const html = renderToStaticMarkup(<ApplicationsPanel />);
  assert.match(html, /Applicants &amp; Verification/);
  for (const label of ['All applications', 'Pending verification', 'Verified', 'Rejected', 'Name, application no., mobile or email', 'Verification status', 'Fee status', 'Rows per page', 'Refresh']) {
    assert.ok(html.includes(label), label);
  }
  assert.match(html, /Loading applications/);
  assert.doesNotMatch(html, /type="checkbox"/, 'no bulk selection: the server reviews one application at a time');
  assert.doesNotMatch(html, /<option value="paid"/, 'an Institute cannot filter or record "paid"');
  assert.match(html, /no payment is confirmed here/);
  assert.doesNotMatch(html, /2,846|2846/, 'no sample numbers');
});

test('status badges use the workflow names', () => {
  assert.match(renderToStaticMarkup(<StatusBadge status="correction_requested" />), /Returned for correction/);
  assert.match(renderToStaticMarkup(<StatusBadge status="verified" />), /Verified/);
  assert.equal(REVIEW_LABEL.pending, 'Pending');
});

test('the details panel opens as an accessible dialog and loads from the server', () => {
  const html = renderToStaticMarkup(<ApplicantDrawer applicationId="00000000-0000-4000-8000-000000000001" onClose={() => undefined} onDecided={() => undefined} />);
  assert.match(html, /role="dialog"/);
  assert.match(html, /aria-modal="true"/);
  assert.match(html, /Loading applicant/);
});
