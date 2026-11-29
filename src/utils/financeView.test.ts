// Payments & Fees helpers: Indian currency, exact rupee input, masking, withdrawal states, charts.
import assert from 'node:assert/strict';
import test from 'node:test';
import { runningTotal, categoryFee, chartPoints, donutSegments, inr, inrShort, istDay, maskName, maskReference, presetRange, rangeLabel, rupeesToPaise, withdrawalStep } from './financeView.ts';

test('Indian currency format from paise (text or number)', () => {
  assert.equal(inr('24850000'), '₹2,48,500');
  assert.equal(inr(125050), '₹1,250.50');
  assert.equal(inr('0'), '₹0');
  assert.equal(inr('abc'), '—');
  assert.equal(inrShort(42_000_000), '₹4.2L');
  assert.equal(inrShort(1_100_000_000), '₹1.1Cr');
  assert.equal(inrShort(95_000), '₹950');
});

test('rupees typed by the Institute become exact paise; anything else is refused', () => {
  assert.equal(rupeesToPaise('25000'), 2_500_000);
  assert.equal(rupeesToPaise('1,250.5'), 125_050);
  assert.equal(rupeesToPaise('0.01'), 1);
  for (const value of ['0', '-5', '1.234', 'abc', '', '1e5', '10000000001']) assert.equal(rupeesToPaise(value), null, value);
});

test('masking keeps names and references out of tables', () => {
  assert.equal(maskName('Priya Sharma'), 'P**** S*****');
  assert.equal(maskName('A'), 'A*');
  assert.equal(maskName(null), '—');
  assert.equal(maskReference('UTR1234567890'), '…7890');
  assert.equal(maskReference(null), '—');
});

test('withdrawal states map only to stored statuses', () => {
  assert.deepEqual(withdrawalStep('pending'), { step: 0, rejected: false, label: 'Requested · awaiting ELTNOY review' });
  assert.equal(withdrawalStep('approved').label, 'Approved · transfer pending');
  assert.equal(withdrawalStep('paid').step, 2);
  assert.equal(withdrawalStep('rejected').rejected, true);
  assert.equal(withdrawalStep('processing').label, 'Unknown', 'no invented "processing" state');
});

test('periods are India dates; charts scale to the data', () => {
  assert.equal(istDay(Date.parse('2026-11-27T19:00:00Z')), '2026-11-28');
  assert.deepEqual(presetRange('30', Date.parse('2026-11-27T19:00:00Z')), { from: '2026-10-30', to: '2026-11-28' });
  assert.equal(rangeLabel('2026-10-28', '2026-11-27'), '28 Oct – 27 Nov 2026');
  assert.deepEqual(chartPoints([0, 50, 100], 200, 100), [{ x: 0, y: 100 }, { x: 100, y: 50 }, { x: 200, y: 0 }]);
  assert.deepEqual(chartPoints([0, 0], 200, 100), [{ x: 0, y: 100 }, { x: 200, y: 100 }], 'all zero stays on the axis');
  assert.deepEqual(donutSegments([{ key: 'a', value: 3 }, { key: 'b', value: 0 }, { key: 'c', value: 1 }]), [{ key: 'a', start: 0, fraction: 0.75 }, { key: 'c', start: 0.75, fraction: 0.25 }]);
  assert.deepEqual(donutSegments([{ key: 'a', value: 0 }]), []);
  assert.equal(categoryFee({ categories: { obc: { fee: 40000, lateFee: 10000 } } }, 'obc', 'lateFee'), 10000);
  assert.equal(categoryFee(null, 'obc', 'fee'), null);
});

test('the credit chart plots a running total', () => {
  assert.deepEqual(runningTotal([0, 500, 0, 250]), [0, 500, 500, 750]);
  assert.deepEqual(runningTotal([]), []);
});
