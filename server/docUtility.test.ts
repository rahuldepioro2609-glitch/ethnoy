import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildDocxFromBlocks,
  buildPdfFromBlocks,
  extractBlocksFromPdf,
  extractParagraphsFromDocx,
  mergePdfsTextSafe,
} from './docUtility.js';
import {
  DOC_UTILITY_ANNUAL_FEE_INR,
  DOC_UTILITY_ANNUAL_FEE_PAISE,
  computeDocUtilityExpiryIso,
  resolveDocUtilityPack,
} from '../src/utils/docUtility.js';

test('resolveDocUtilityPack handles inactive, active, and expired states', () => {
  const inactive = resolveDocUtilityPack(null);
  assert.equal(inactive.status, 'inactive');
  assert.equal(inactive.isActive, false);
  assert.equal(inactive.feePaise, DOC_UTILITY_ANNUAL_FEE_PAISE);
  assert.equal(DOC_UTILITY_ANNUAL_FEE_INR, 300);

  const now = new Date('2026-12-11T10:00:00.000Z');
  const futureExpiry = computeDocUtilityExpiryIso(now);
  const active = resolveDocUtilityPack(
    { status: 'active', expiresAt: futureExpiry, totalConversions: 4 },
    now,
  );
  assert.equal(active.status, 'active');
  assert.equal(active.isActive, true);
  assert.equal(active.daysRemaining, 365);
  assert.equal(active.totalConversions, 4);

  const expired = resolveDocUtilityPack(
    { status: 'active', expiresAt: '2026-01-01T00:00:00.000Z' },
    now,
  );
  assert.equal(expired.status, 'expired');
  assert.equal(expired.isActive, false);
  assert.equal(expired.daysRemaining, 0);
});

test('DOCX roundtrip preserves headings and paragraphs', () => {
  const docx = buildDocxFromBlocks([
    { text: 'Growindia NGO Scholarship Notice', heading: true },
    { text: 'Applications close on 31 December 2026. Fee is Rs. 0.', heading: false },
  ]);
  assert.equal(docx[0], 0x50); // 'P'
  assert.equal(docx[1], 0x4b); // 'K'

  const blocks = extractParagraphsFromDocx(docx);
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].heading, true);
  assert.match(blocks[0].text, /Growindia NGO Scholarship Notice/);
  assert.match(blocks[1].text, /31 December 2026/);
});

test('PDF roundtrip and multi-PDF merge preserve text content', () => {
  const pdf1 = buildPdfFromBlocks(
    [{ text: 'First document paragraph for ELTNOY utility test.', heading: false }],
    'Part One',
  );
  const pdf2 = buildPdfFromBlocks(
    [{ text: 'Second document paragraph with verification ID 9981.', heading: false }],
    'Part Two',
  );

  assert.equal(pdf1.subarray(0, 5).toString('latin1'), '%PDF-');
  const extracted1 = extractBlocksFromPdf(pdf1);
  assert.ok(extracted1.some((b) => b.text.includes('Part One')));
  assert.ok(extracted1.some((b) => b.text.includes('ELTNOY utility test')));

  const merged = mergePdfsTextSafe(
    [
      { name: 'first.pdf', data: pdf1 },
      { name: 'second.pdf', data: pdf2 },
    ],
    'Combined Pack',
  );
  const mergedBlocks = extractBlocksFromPdf(merged);
  assert.ok(mergedBlocks.some((b) => b.text.includes('Combined Pack')));
  assert.ok(mergedBlocks.some((b) => b.text.includes('ELTNOY utility test')));
  assert.ok(mergedBlocks.some((b) => b.text.includes('verification ID 9981')));
});
