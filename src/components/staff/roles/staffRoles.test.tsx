// Staff & Roles screens. Synthetic data only.
import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { InvitationCode, InvitePanel } from './InvitePanel.tsx';
import { StaffRolesSection } from './StaffRolesSection.tsx';

test('the dashboard has the six cards, five tabs and side panels, with no figure before the server answers', () => {
  const html = renderToStaticMarkup(<StaffRolesSection />);
  for (const text of ['Total staff', 'Active staff', 'Pending invitations', 'Expired invitations', 'Suspended staff', 'Staff roles', 'Staff Directory', 'Invitations', 'Roles &amp; Permissions', 'Departments', 'Activity', 'Role Summary', 'Recent Activity', 'Role &amp; Permission Overview', 'System Access Control', 'Invite Staff', 'Export CSV']) assert.ok(html.includes(text), text);
  // One page heading (the portal's) and no action card repeating the tabs and header buttons.
  assert.doesNotMatch(html, /Institute Workspace ›|Quick Actions/);
  assert.doesNotMatch(html, /<p class="text-xl font-black text-slate-900">\d/, 'no number before the overview loads');
  assert.doesNotMatch(html, /lucide-shield-check/, 'no access-control tick before the server says so');
});

test('invite form asks for the brief\'s fields; the code view says it was not sent', () => {
  const form = renderToStaticMarkup(<InvitePanel lookup={{ departments: [], customRoles: [] }} onDone={() => undefined} onCancel={() => undefined} />);
  for (const text of ['Full name', 'Mobile number', 'Email', 'Department', 'Designation', 'Staff ID (optional)', 'Roles', 'Reviewer', 'Finance Viewer']) assert.ok(form.includes(text), text);
  assert.match(form, /never gives access by itself/);
  const code = renderToStaticMarkup(<InvitationCode code="abc" staffId="STF-1" expiresAt="2026-12-02T10:00:00.000Z" onDone={() => undefined} />);
  assert.match(code, /Not sent: no email or SMS service is approved/);
  assert.match(code, /shown only once/);
});
