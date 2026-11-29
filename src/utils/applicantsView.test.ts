// Applicants & Verification helpers: request building, paging, Indian formats, safe display of stored data.
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_SEARCH, documentEntries, fieldLabel, formDataEntries, indianDate, indianDateTime, indianMobile, pageButtons, pageCount,
  reviewLabel, searchPath,
} from './applicantsView.ts';

test('search path: only the parameters the server accepts, defaults left out, search trimmed and capped', () => {
  assert.equal(searchPath(DEFAULT_SEARCH), '/api/center/applications/search');
  const path = searchPath({ examId: '00000000-0000-4000-8000-000000000001', status: 'verified', payment: 'waived', search: '  Priya  ', page: 3, pageSize: 25 });
  const url = new URL(path, 'https://example.invalid');
  assert.deepEqual(Object.fromEntries(url.searchParams), { examId: '00000000-0000-4000-8000-000000000001', status: 'verified', payment: 'waived', search: 'Priya', page: '3', pageSize: '25' });
  assert.equal(new URL(searchPath({ ...DEFAULT_SEARCH, search: 'x'.repeat(150) }), 'https://example.invalid').searchParams.get('search')!.length, 100);
  assert.equal(new URL(searchPath({ ...DEFAULT_SEARCH, search: 'A&B=1' }), 'https://example.invalid').searchParams.get('search'), 'A&B=1', 'encoded, not split');
});

test('paging: page count and page buttons with gaps', () => {
  assert.equal(pageCount(0, 10), 1);
  assert.equal(pageCount(2846, 10), 285);
  assert.deepEqual(pageButtons(1, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(pageButtons(1, 285), [1, 2, null, 284, 285]);
  assert.deepEqual(pageButtons(50, 285), [1, 2, null, 49, 50, 51, null, 284, 285]);
  assert.deepEqual(pageButtons(3, 285), [1, 2, 3, 4, null, 284, 285]);
});

test('Indian formats: DD/MM/YYYY in India time, +91 mobile', () => {
  assert.equal(indianDate('2027-01-31T20:00:00Z'), '01/02/2027', 'after 18:30 UTC it is the next day in India');
  assert.equal(indianDate('not a date'), '—');
  assert.equal(indianDate(null), '—');
  assert.equal(indianDateTime('2027-02-01T04:30:00Z'), '01/02/2027, 10:00');
  assert.equal(indianMobile('9876543210'), '+91 98765 43210');
  assert.equal(indianMobile('+91-98765-43210'), '+91 98765 43210');
  assert.equal(indianMobile('12345'), '12345', 'not an Indian mobile: shown as recorded');
  assert.equal(indianMobile(''), '—');
});

test('status labels and stored data are shown safely', () => {
  assert.equal(reviewLabel('correction_requested'), 'Returned for correction');
  assert.equal(reviewLabel('nonsense'), 'Unknown');
  assert.equal(fieldLabel('father_name'), 'Father name');
  const entries = formDataEntries({ father_name: 'Synthetic Parent', aadhaar_number: '123412341234', qualifications: [{}, {}], category: '' });
  assert.deepEqual(entries.map((item) => [item.label, item.text]), [['Father name', 'Synthetic Parent'], ['Qualifications', '2 items'], ['Category', '—']]);
  assert.equal(entries.some((item) => item.key.includes('aadhaar')), false, 'an Aadhaar number is never displayed');
  assert.deepEqual(formDataEntries(null), []);
  assert.deepEqual(formDataEntries(['x']), []);
  assert.deepEqual(documentEntries([{ name: 'Photograph', status: 'uploaded', uploadedAt: '2027-02-01T05:00:00Z', url: 'https://example.invalid/x' }, 'Signature', 7]),
    [{ name: 'Photograph', status: 'Uploaded', uploadedAt: '01/02/2027' }, { name: 'Signature', status: 'Recorded', uploadedAt: '—' }]);
  assert.deepEqual(documentEntries('nope'), []);
});
