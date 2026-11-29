// Settings & Support screens. Synthetic data only.
import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SettingsSupportSection } from './SettingsSupportSection.tsx';
import { ComplianceTab, VerificationTab } from './SettingsTabs.tsx';
import { Conversation, SupportTab } from './SupportTab.tsx';
import type { DocumentCardData, SettingsOverview } from './settingsApi.ts';
import { COMPLIANCE_CATEGORIES, WORKSPACE_DOCUMENT_CATEGORIES, IDENTITY_ASSET_CATEGORIES } from '../../../utils/instituteSettings.ts';

const notify = { ok: () => undefined, fail: () => undefined };
const card = (category: string, extra: Partial<DocumentCardData> = {}): DocumentCardData => ({ category, documentId: null, status: 'not_uploaded', versionCount: 0, current: null, validTill: null, decidedAt: null, rejectionReason: null, ...extra });
const base: SettingsOverview = {
  today: '2026-11-29',
  institute: { id: 'i1', loginId: 'ELT-INST-1', name: 'Synthetic Institute', accountStatus: 'approved', registrationNumber: 'REG/1', registeredAddress: 'Synthetic Road', website: '', contactEmail: 'office@synthetic.test', registeredAt: '2026-01-01T00:00:00Z', instituteType: '', recognitionAuthority: '', registrationDate: null, authorizedPersonName: '', authorizedPersonDesignation: '', identityUpdatedAt: null },
  contacts: { mobile: { destination: '98******10', verified: true }, email: { destination: 'o***@synthetic.test', verified: false } },
  verification: { status: 'pending', decidedAt: null, verifiedAt: null, verificationId: null, timeline: [{ key: 'registered', label: 'Institute registered', at: '2026-01-01T00:00:00Z', done: true }, { key: 'certificate', label: 'Verification certificate issued', at: null, done: false }] },
  documents: WORKSPACE_DOCUMENT_CATEGORIES.map((c) => card(c)), identityAssets: IDENTITY_ASSET_CATEGORIES.map((c) => card(c)), certificates: [],
  compliance: { overall: 'not_assessed', items: COMPLIANCE_CATEGORIES.map((c) => ({ category: c.key, status: 'not_assessed', validTill: null, lastVerified: null, reason: null })) },
  latestChange: null,
  uploads: { enabled: false, replacementEnabled: false, maxBytes: null, allowedMediaTypes: [], attachmentsEnabled: false },
};

test('the section has three tabs, points to My Institute and shows no figures before the server answers', () => {
  const html = renderToStaticMarkup(<SettingsSupportSection onOpenMyInstitute={() => undefined} />);
  assert.match(html, /are in My Institute/);
  assert.doesNotMatch(html, />Institute Documents<|>Identity &amp; Registration</);
  for (const text of ['Verification &amp; Certificates', 'Compliance &amp; Approvals', 'Support &amp; Help', 'Loading settings']) assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /Institute Workspace ›|<h2[^>]*>Settings/, 'the page heading comes from the portal');
});

test('verification: no certificate or verification ID is shown without a real certificate', () => {
  const html = renderToStaticMarkup(<VerificationTab data={base} notify={notify} />);
  assert.match(html, /Not issued/);
  assert.doesNotMatch(html, /Download Certificate/);
  const issued = renderToStaticMarkup(<VerificationTab data={{ ...base, verification: { ...base.verification, status: 'verified', verificationId: 'ELT-CERT-2026-ABCDEF0123' }, certificates: [{ id: 'c1', code: 'ELT-CERT-2026-ABCDEF0123', status: 'valid', issuedAt: '2026-11-20T06:00:00Z', validTill: '2027-11-19', revokedAt: null, revokeReason: null }] }} notify={notify} />);
  for (const text of ['Download Certificate', 'ELT-CERT-2026-ABCDEF0123', 'Valid till: 19 Nov 2027', 'Verification Timeline']) assert.ok(issued.includes(text), text);
});

test('compliance: not assessed, never invented', () => {
  const compliance = renderToStaticMarkup(<ComplianceTab data={base} notify={notify} />);
  for (const c of COMPLIANCE_CATEGORIES) assert.ok(compliance.includes(c.label.replace('&', '&amp;')), c.label);
  assert.match(compliance, /has not recorded any compliance assessment/);
  assert.doesNotMatch(compliance, />Compliant</);
});

test('support: create form, own requests list and resources render; a closed conversation offers no reply', () => {
  const html = renderToStaticMarkup(<SupportTab attachmentsEnabled={false} notify={notify} />);
  for (const text of ['Create support request', 'Category *', 'Subject *', 'Description *', 'Priority', 'Submit Request', 'My Support Requests', 'Help Resources', 'Attachments are not available yet']) assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /Critical/);
  const detail = { ticket: { id: 't1', code: 'SUP-2611-ABCD1234', category: 'Other', subject: 'Synthetic', priority: 'medium', status: 'closed', createdAt: null, updatedAt: null, description: 'Synthetic description' }, messages: [{ id: 'm1', kind: 'reply', side: 'support', body: 'Synthetic answer', statusAfter: null, createdAt: null }], attachments: [] };
  const closed = renderToStaticMarkup(<Conversation detail={detail} base="center" onReply={async () => undefined} attachmentsEnabled notify={notify} />);
  assert.match(closed, /This request is closed/);
  assert.match(closed, /ELTNOY Support/);
  assert.doesNotMatch(closed, /Send reply/);
});
