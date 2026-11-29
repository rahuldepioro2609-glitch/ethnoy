// Settings & Support screens. Synthetic data only.
import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SettingsSupportSection } from './SettingsSupportSection.tsx';
import { ComplianceTab, DocumentsTab, IdentityTab, VerificationTab } from './SettingsTabs.tsx';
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

test('the section has the five tabs and no figures before the server answers', () => {
  const html = renderToStaticMarkup(<SettingsSupportSection />);
  for (const text of ['Institute Documents', 'Verification &amp; Certificates', 'Identity &amp; Registration', 'Compliance &amp; Approvals', 'Support &amp; Help', 'Loading settings']) assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /Institute Workspace ›|<h2[^>]*>Settings/, 'the page heading comes from the portal');
});

test('documents: six cards, real statuses, no upload button while the switch is off', () => {
  const html = renderToStaticMarkup(<DocumentsTab data={base} onChanged={() => undefined} notify={notify} />);
  for (const category of WORKSPACE_DOCUMENT_CATEGORIES) assert.ok(html.includes(category.replace('’', '’')), category);
  assert.match(html, /Uploading is switched off/);
  assert.doesNotMatch(html, />Upload</);
  assert.match(html, /Pending verification/);
  const on = { ...base, uploads: { ...base.uploads, enabled: true, replacementEnabled: true, maxBytes: 10485760 }, documents: [card('PAN Card', { documentId: 'd1', status: 'rejected', versionCount: 2, rejectionReason: 'Synthetic: unreadable', current: { versionId: 'v2', version: 2, mediaType: 'application/pdf', sizeBytes: 2048, uploadedAt: '2026-11-10T06:00:00Z' } })] };
  const enabled = renderToStaticMarkup(<DocumentsTab data={on} onChanged={() => undefined} notify={notify} />);
  for (const text of ['Re-upload', 'View', 'Download', 'History (2)', 'Rejected: </span>Synthetic: unreadable', 'up to 10 MB']) assert.ok(enabled.includes(text), text);
});

test('verification: no certificate or verification ID is shown without a real certificate', () => {
  const html = renderToStaticMarkup(<VerificationTab data={base} notify={notify} />);
  assert.match(html, /Not issued/);
  assert.doesNotMatch(html, /Download Certificate/);
  const issued = renderToStaticMarkup(<VerificationTab data={{ ...base, verification: { ...base.verification, status: 'verified', verificationId: 'ELT-CERT-2026-ABCDEF0123' }, certificates: [{ id: 'c1', code: 'ELT-CERT-2026-ABCDEF0123', status: 'valid', issuedAt: '2026-11-20T06:00:00Z', validTill: '2027-11-19', revokedAt: null, revokeReason: null }] }} notify={notify} />);
  for (const text of ['Download Certificate', 'ELT-CERT-2026-ABCDEF0123', 'Valid till: 19 Nov 2027', 'Verification Timeline']) assert.ok(issued.includes(text), text);
});

test('identity: details, masked contacts, review notice, identity images; compliance: not assessed, never invented', () => {
  const html = renderToStaticMarkup(<IdentityTab data={{ ...base, latestChange: { id: 'p1', status: 'pending', createdAt: '2026-11-28T06:00:00Z', reviewedAt: null, fields: {} } }} onChanged={() => undefined} notify={notify} />);
  for (const text of ['Institute Registration Details', 'Authorized Person Details', '98******10', 'waiting for ELTNOY review', 'Institute Logo', 'Seal / Stamp', 'Digital Signature', 'Edit Details']) assert.ok(html.includes(text), text);
  assert.ok(!html.includes('9876543210'));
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
