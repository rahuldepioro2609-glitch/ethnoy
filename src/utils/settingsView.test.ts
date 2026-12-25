// Settings & Support screen helpers. Synthetic data only.
import assert from 'node:assert/strict';
import test from 'node:test';
import { certificateHtml, dateText, formatBytes, ticketIssues, verifyUrlFor } from './settingsView.ts';

test('certificate copy escapes every value and loads nothing external', () => {
  const html = certificateHtml({ code: 'ELT-CERT-2026-ABCDEF0123', instituteName: '<script>alert(1)</script> & Co', instituteLoginId: 'ELT-INST-1', issuedAt: '2026-11-20T06:00:00Z', validTill: '2027-11-19' }, 'https://eltnoy.com/verify-certificate?code=ELT-CERT-2026-ABCDEF0123');
  assert.ok(!html.includes('<script>alert'));
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt; &amp; Co/);
  assert.match(html, /default-src 'none'/);
  assert.doesNotMatch(html, /<script|src=|href=/);
  assert.match(html, /19 Nov 2027/);
});

test('verify link uses the disclosed public host, falling back to eltnoy.com', () => {
  assert.equal(verifyUrlFor('eltnoy.com', 'ELT-CERT-2026-ABCDEF0123'), 'https://eltnoy.com/verify-certificate?code=ELT-CERT-2026-ABCDEF0123');
  assert.equal(verifyUrlFor('evil.test/x?', 'C'), 'https://eltnoy.com/verify-certificate?code=C');
  assert.equal(verifyUrlFor(undefined, 'C'), 'https://eltnoy.com/verify-certificate?code=C');
});

test('ticket form and formatting helpers', () => {
  assert.equal(ticketIssues({ category: '', subject: 'ab', description: 'short', priority: 'medium' }).length, 3);
  assert.deepEqual(ticketIssues({ category: 'Other', subject: 'Synthetic subject', description: 'Synthetic description', priority: 'low' }), []);
  assert.equal(formatBytes(2048), '2.0 KB');
  assert.equal(dateText('2026-11-20'), '20 Nov 2026');
  assert.equal(dateText(null), '—');
});
