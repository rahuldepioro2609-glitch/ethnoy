// My Institute, My Website, the shared public site template and the Super Admin queues. Synthetic data only.
import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MyInstituteSection } from './MyInstituteSection.tsx';
import { MyWebsiteSection } from '../website/MyWebsiteSection.tsx';
import { InstituteSite, type SiteData } from '../../site/InstituteSite.tsx';
import { InstituteSitePage } from '../../site/InstituteSitePage.tsx';
import { ProfileRequestQueue } from '../../admin/ProfileRequestQueue.tsx';
import { WebsiteQueue } from '../../admin/WebsiteQueue.tsx';
import { NotificationBell } from '../../NotificationBell.tsx';

const site: SiteData = {
  site: { username: 'rosevalley', title: '', tagline: 'Synthetic tagline', about: 'Synthetic about text', socialLinks: { facebook: 'https://facebook.example/rv' }, importantLinks: [{ label: 'Synthetic board', url: 'https://board.example/' }], showSections: { examinations: true, admissions: true, recruitment: true, scholarships: false, notices: true, gallery: true, about: true, contact: true } },
  institute: { name: 'Rose Valley Synthetic School', type: 'Private', registrationNumber: 'REG/1', affiliation: 'Synthetic Board', address: 'Synthetic Road', state: 'Madhya Pradesh', district: 'Bhopal', pinCode: '462001', email: 'office@synthetic.test', phone: '+91 98765 00000', website: '', head: { name: 'Synthetic Principal', designation: 'Principal' } },
  media: { logo: null, banner: 'b1', gallery: [] },
  notices: [{ id: 'n1', title: 'Synthetic admission notice', body: 'Details', linkUrl: '', publishedAt: '2026-11-20T06:00:00Z' }],
  examinations: [{ id: 'e1', code: 'RV-2027', title: 'Synthetic Admission Test', category: 'Admission', mode: 'Offline', applicationOpens: '2027-01-01', applicationCloses: '2027-01-31', examDate: '2027-02-15', feeRupees: 500, status: 'registration_open', section: 'admissions' }],
  listings: [{ id: 'l1', type: 'teacher_recruitment', title: 'Synthetic teacher vacancy', description: '', eligibility: 'B.Ed', deadline: '2027-01-10', applyUrl: 'https://apply.example/rv' }],
};

test('My Institute: four tabs and no profile values before the server answers', () => {
  const html = renderToStaticMarkup(<MyInstituteSection />);
  for (const text of ['Institute Profile', 'Documents', 'Request Update', 'Approval History', 'Loading profile']) assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, /Verified<|Update Pending</);
});

test('My Website: six tabs, loading state first', () => {
  const html = renderToStaticMarkup(<MyWebsiteSection />);
  for (const text of ['Website Setup', 'Visual Website Editor', 'Info &amp; Notices', 'Theme &amp; Photos', 'Live Preview', 'Settings &amp; White-Label', 'Loading website']) assert.ok(html.includes(text), text);
});

test('public template: only the data given; sections respect visibility; real links only', () => {
  const html = renderToStaticMarkup(<InstituteSite data={site} candidatePortal="/login/candidate" mediaUrl={(id) => `/api/public/sites/rosevalley/media/${id}`} />);
  for (const text of ['Rose Valley Synthetic School', 'Synthetic tagline', 'Synthetic admission notice', 'Synthetic Admission Test', '₹500', 'Synthetic teacher vacancy', 'href="https://apply.example/rv"', 'Synthetic about text', 'Synthetic Principal', 'office@synthetic.test', 'href="/login/candidate?', 'src="/api/public/sites/rosevalley/media/b1"']) assert.ok(html.includes(text), text);
  assert.doesNotMatch(html, />Scholarships</, 'a hidden section is not shown');
  assert.match(html, /RV<\/span>|aria-hidden="true">RS</, 'initials stand in for a missing logo');
  assert.doesNotMatch(html, /Live Preview \(/);
  const preview = renderToStaticMarkup(<InstituteSite preview data={{ ...site, notices: [], examinations: [], listings: [] }} candidatePortal="/login/candidate" mediaUrl={(id) => id} />);
  for (const text of ['Live Preview (', 'No notices published yet.', 'No examinations are published at the moment.']) assert.ok(preview.includes(text), text);
  assert.match(renderToStaticMarkup(<InstituteSitePage username="rosevalley" onHome={() => undefined} />), /Loading the institute website/);
});

test('admin queues and the bell render their loading states without invented data', () => {
  const queue = renderToStaticMarkup(<ProfileRequestQueue />);
  for (const text of ['Institute Profile Update Requests', 'Loading requests', 'Request type', 'Submitted from']) assert.ok(queue.includes(text), text);
  assert.doesNotMatch(queue, /<p class="text-xl font-black text-eltnoy-navy-800">\d/);
  assert.match(renderToStaticMarkup(<WebsiteQueue />), /Institute websites/);
  assert.match(renderToStaticMarkup(<NotificationBell onOpenSection={() => undefined} />), /aria-label="Notifications"/);
});
