import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CSR_STEPS,
  computeCsrBudgetSummary,
  computeStepProgressPercent,
  createDefaultCsrFormData,
  generateAiCsrProjectReport,
  maskAccountNumber,
} from './csrFunding.js';

test('CSR Funding form defines exact 9 steps and accurate progress percentage', () => {
  assert.equal(CSR_STEPS.length, 9);
  assert.equal(CSR_STEPS[1].label, 'Management Details');
  assert.equal(computeStepProgressPercent(1), 11);
  assert.equal(computeStepProgressPercent(2), 22);
  assert.equal(computeStepProgressPercent(9), 100);
});

test('automatic budget calculator computes total and CSR requested accurately', () => {
  const summary = computeCsrBudgetSummary(
    [
      { id: '1', category: 'Program', description: 'Kits', quantity: 10, unitCostInr: 5000 },
      { id: '2', category: 'Staff', description: 'Coordinators', quantity: 12, unitCostInr: 15000 },
    ],
    30000,
  );
  assert.equal(summary.totalBudgetInr, 230000);
  assert.equal(summary.ownContributionInr, 30000);
  assert.equal(summary.csrRequestedInr, 200000);
});

test('account masking protects sensitive digits and AI report includes key fields', () => {
  assert.equal(maskAccountNumber('123456789012'), '••••••••9012');
  const data = createDefaultCsrFormData('Grow India Foundation');
  data.projectTitle = 'Rural Digital Literacy';
  data.chairmanName = 'Ramesh Verma';
  data.authorisedRepresentative = 'Rahul Dhakad';
  const report = generateAiCsrProjectReport(data);
  assert.ok(report.includes('Grow India Foundation'));
  assert.ok(report.includes('Rural Digital Literacy'));
  assert.ok(report.includes('Ramesh Verma'));
  assert.ok(report.includes('CSR Funding Requested'));
});
