// Payments & Fees screens (server-rendered markup): real figures only, honest "not connected" states,
// no payment verification or transfer controls for the Institute.
import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PaymentsFeesPanel } from '../PaymentsFeesPanel.tsx';
import { ExamFeesTab, OverviewTab, ReportsTab, type Overview } from './tabs.tsx';

const overview: Overview = {
  range: { from: '2026-10-30', to: '2026-11-28' },
  wallet: { balance_paise: '24850000', reserved_paise: '4850000', requested_paise: '4850000', approved_unpaid_paise: '0', total_credits_paise: '143200000', total_withdrawn_paise: '118350000', available_paise: '20000000' },
  period: { credits_paise: '500000', withdrawn_paise: '0', credit_count: 1, debit_count: 0 },
  trend: [{ day: '2026-11-27', credits_paise: '500000', withdrawn_paise: '0' }, { day: '2026-11-28', credits_paise: '0', withdrawn_paise: '0' }],
  feeTransactions: { total: 0, successful_paise: '0', successful: 0, pending: 0, failed: 0, refunded: 0 },
  applicationFees: { total: 3, unpaid: 2, waived: 1, paid: 0 },
  exams: [{ id: 'e1', exam_code: 'SNR-2027', title: 'Staff Nurse Recruitment 2027', academic_year: '2026-27', lifecycle_status: 'draft', fee_paise: '80000', fees: { categories: { general: { fee: 80000, lateFee: 10000 }, obc: { fee: 0, lateFee: 0 } }, correctionFee: null, exemptionNotes: '' }, late_deadline: null, applications: 3, unpaid: 2, waived: 1, paid: 0 }],
  recentEntries: [{ id: 'w1', entry_type: 'credit', amount_paise: '500000', description: 'Verified payment', payment_reference: 'UTR1234567890', transfer_reference: null, withdrawal_id: null, created_at: '2026-11-27T05:00:00Z' }],
};
const ok = { status: 'success' as const, data: overview };
const noop = () => undefined;

test('the panel starts loading, with the six sections and a period selector', () => {
  const html = renderToStaticMarkup(<PaymentsFeesPanel />);
  for (const label of ['Overview', 'Exam-wise fees', 'Transactions', 'Wallet', 'Withdrawal requests', 'Reports &amp; reconciliation', 'Last 30 days']) assert.ok(html.includes(label), label);
  assert.doesNotMatch(html, /12,84,000|2,48,500/, 'no sample figures');
});

test('overview: figures come from the server, fee collection is stated as not connected, masked references', () => {
  const html = renderToStaticMarkup(<OverviewTab state={ok} reload={noop} goTo={noop} />);
  assert.match(html, /₹2,48,500/);
  assert.match(html, /₹2,00,000/);
  assert.match(html, /Fee collection not connected/);
  assert.match(html, /Online fee collection is not connected/);
  assert.match(html, /…7890/);
  assert.doesNotMatch(html, /UTR1234567890/, 'full payment reference not shown in the summary');
  assert.doesNotMatch(html, /Verify payment|Approve withdrawal|Mark (as )?paid/i, 'no money actions for the Institute');
});

test('exam-wise fees and reconciliation use the stored configuration and wallet totals', () => {
  const fees = renderToStaticMarkup(<ExamFeesTab state={ok} reload={noop} />);
  assert.match(fees, /SNR-2027/);
  assert.match(fees, /Not collected on ELTNOY/);
  assert.match(fees, /Editable in Exam Management/);
  const reports = renderToStaticMarkup(<ReportsTab state={ok} reload={noop} range={overview.range} />);
  assert.match(reports, /On screen only/);
  assert.doesNotMatch(reports, /<(button|a)\b[^>]*>(?:(?!<\/\1>).)*(Download|Export|Excel|CSV)/i, 'no download or export control');
  assert.doesNotMatch(reports, /download=/i);
});
