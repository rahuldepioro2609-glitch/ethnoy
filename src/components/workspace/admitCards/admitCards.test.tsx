// Admit Cards: helpers and screens. Only stored states; no QR, photo, reporting time or release control.
import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ADMIT_TABS, admitSearchPath, cardStatus, eligibility, examTimeLabel, releaseNote, type AdmitRow } from '../../../utils/admitCardView.ts';
import { AdmitCardsPanel } from '../AdmitCardsPanel.tsx';
import { AdmitCardDrawer } from './AdmitCardDrawer.tsx';
import { AdmitCardPreview } from './AdmitCardPreview.tsx';

const exam = { exam_code: 'NUR-2027', title: 'B.Sc Nursing Entrance Examination 2027', exam_date: '2027-02-01', exam_time: '09:00', duration_minutes: 120, institute_name: 'Synthetic Institute', conducting_unit: 'Institute of Medical Sciences', instructions: 'Carry a photo identity document.', lifecycle_status: 'approved' };
const row: AdmitRow = {
  application_id: '00000000-0000-4000-8000-000000000001', application_number: 'APP-2027-ABC123', candidate_name: 'Synthetic Candidate', review_status: 'verified', payment_status: 'unpaid',
  applied_at: '2026-11-20T05:00:00Z', card_id: 'c1', roll_number: 'NUR-20-1A2B3C', center_code: 'IND-01', center_name: 'Indore Examination Centre', seat_number: 'S-1',
  card_exam_date: '2027-02-01', card_exam_time: '09:00', release_status: 'generated', generated_at: '2026-11-25T05:00:00Z', released_at: null,
};

test('helpers: request path, card states, eligibility and release notes follow stored states', () => {
  const url = new URL(admitSearchPath({ examId: row.application_id, tab: 'eligible', search: ' Asha ', page: 2, pageSize: 25 }), 'https://example.invalid');
  assert.deepEqual(Object.fromEntries(url.searchParams), { examId: row.application_id, tab: 'eligible', search: 'Asha', page: '2', pageSize: '25' });
  assert.equal(cardStatus(row).label, 'Draft · awaiting ELTNOY release');
  assert.equal(cardStatus({ ...row, review_status: 'rejected' }).label, 'Draft held: application no longer verified');
  assert.equal(cardStatus({ ...row, release_status: 'released' }).label, 'Released by ELTNOY');
  assert.equal(cardStatus({ ...row, card_id: null, release_status: null }).label, 'Not generated');
  assert.equal(cardStatus({ ...row, card_id: null, review_status: 'pending' }).label, 'Waiting for verification');
  assert.equal(eligibility('verified').label, 'Eligible');
  assert.match(releaseNote('draft'), /only after it approves this examination/);
  assert.match(releaseNote('approved'), /release queue/);
  assert.equal(examTimeLabel('14:30'), '02:30 PM IST');
  assert.equal(examTimeLabel('bad'), '—');
  assert.deepEqual(ADMIT_TABS.map((item) => item.key), ['all', 'eligible', 'draft', 'held', 'released', 'revoked', 'unverified', 'rejected']);
  assert.equal(ADMIT_TABS.some((item) => /submitted/i.test(item.label)), false, 'no invented "submitted" state');
});

test('the admit card preview shows only stored details and marks a draft as not valid', () => {
  const html = renderToStaticMarkup(<AdmitCardPreview row={row} exam={exam} template={null} />);
  for (const text of ['ELTNOY', 'Synthetic Institute', 'B.Sc Nursing Entrance Examination 2027', 'APP-2027-ABC123', 'NUR-20-1A2B3C', '01/02/2027', '09:00 AM IST', 'Indore Examination Centre (IND-01)', 'Carry a photo identity document.', 'Admit card (draft)', 'Draft · not valid', 'Photograph not available']) {
    assert.ok(html.includes(text.replace(/&/g, '&amp;')), text);
  }
  assert.doesNotMatch(html, /QR|qr_token|Reporting time|<img/i, 'no QR code, reporting time or photograph is invented');
  const released = renderToStaticMarkup(<AdmitCardPreview row={{ ...row, release_status: 'released', released_at: '2026-12-01T05:00:00Z' }} exam={exam} template={{ header_title: 'Admit Card 2027', instructions: '', show_photo: false }} />);
  assert.match(released, /Released by ELTNOY on 01\/12\/2026/);
  assert.match(released, /Admit Card 2027/);
  assert.doesNotMatch(released, /Draft · not valid|Photograph not available/);
});

test('screens: no release, submit, regenerate or download controls for the Institute', () => {
  const panel = renderToStaticMarkup(<AdmitCardsPanel />);
  assert.match(panel, /Release is controlled by ELTNOY \(D-02\)/);
  assert.match(panel, /Loading admit cards/);
  const drawer = renderToStaticMarkup(<AdmitCardDrawer row={row} exam={exam} template={null} onClose={() => undefined} />);
  assert.match(drawer, /in ELTNOY’s review queue/);
  for (const html of [panel, drawer]) {
    // Action buttons only; the "Released by ELTNOY" tab is a filter, not an action.
    assert.doesNotMatch(html, /<button(?![^>]*role="tab")[^>]*>(?:(?!<\/button>).)*(Release|Revoke|Submit for|Regenerate|Download|Print)/i);
  }
});
