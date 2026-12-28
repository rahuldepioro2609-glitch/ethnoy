import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildNotificationPreferences,
  buildUnreadSummary,
  isValidBroadcastStatusTransition,
  mapBroadcastRow,
  mapNotificationRow,
  normalizeBroadcastDraftInput,
  normalizeNotificationInput,
  normalizeNotificationPreferencesPatch,
  sanitizeNotificationLimit,
} from './notificationsService.js';

test('sanitizeNotificationLimit clamps out-of-range and invalid values safely', () => {
  assert.equal(sanitizeNotificationLimit(undefined), 30);
  assert.equal(sanitizeNotificationLimit('not-a-number'), 30);
  assert.equal(sanitizeNotificationLimit(0), 1);
  assert.equal(sanitizeNotificationLimit(-10), 1);
  assert.equal(sanitizeNotificationLimit(250), 100);
  assert.equal(sanitizeNotificationLimit('15.9'), 15);
  assert.equal(sanitizeNotificationLimit(42), 42);
});

test('mapNotificationRow normalizes Date and null timestamps cleanly', () => {
  const created = new Date('2026-12-28T00:00:00.000Z');
  const read = new Date('2026-12-28T01:00:00.000Z');
  const mappedUnread = mapNotificationRow({
    id: 'notif-1',
    category: 'learning',
    title: 'Welcome to BalaTalent',
    body: 'Start your first learning path.',
    target_tab: 'learning',
    read_at: null,
    created_at: created,
  });
  assert.equal(mappedUnread.id, 'notif-1');
  assert.equal(mappedUnread.category, 'learning');
  assert.equal(mappedUnread.targetTab, 'learning');
  assert.equal(mappedUnread.readAt, null);
  assert.equal(mappedUnread.createdAt, '2026-12-28T00:00:00.000Z');

  const mappedRead = mapNotificationRow({
    id: 'notif-2',
    category: 'assessment',
    title: 'Badge verified',
    body: '',
    target_tab: null,
    read_at: read,
    created_at: '2026-12-28T00:30:00.000Z',
  });
  assert.equal(mappedRead.readAt, '2026-12-28T01:00:00.000Z');
  assert.equal(mappedRead.createdAt, '2026-12-28T00:30:00.000Z');
  assert.equal(mappedRead.targetTab, null);
});

test('normalizeNotificationInput trims, clamps, and validates fields safely', () => {
  const normalized = normalizeNotificationInput({
    userId: '  user-1  ',
    institutionId: '   ',
    category: 'jobs',
    title: `  ${'A'.repeat(200)}  `,
    body: `  ${'B'.repeat(700)}  `,
    targetTab: '  jobs  ',
  });
  assert.equal(normalized.userId, 'user-1');
  assert.equal(normalized.institutionId, null);
  assert.equal(normalized.category, 'jobs');
  assert.equal(normalized.title.length, 160);
  assert.equal(normalized.body.length, 600);
  assert.equal(normalized.targetTab, 'jobs');

  const noTab = normalizeNotificationInput({
    userId: 'user-2',
    category: 'learning',
    title: 'Enrolled',
    targetTab: '   ',
  });
  assert.equal(noTab.body, '');
  assert.equal(noTab.targetTab, null);

  assert.throws(() =>
    normalizeNotificationInput({
      userId: '   ',
      category: 'system',
      title: 'Valid title',
    }),
  );

  assert.throws(() =>
    normalizeNotificationInput({
      userId: 'user-3',
      category: 'system',
      title: '   ',
    }),
  );
});

test('buildNotificationPreferences defaults enabled and locks safety true (ADR-002)', () => {
  const prefs = buildNotificationPreferences([
    { category: 'jobs', enabled: false },
    { category: 'safety', enabled: false },
  ]);
  assert.equal(prefs.jobs, false);
  assert.equal(prefs.learning, true);
  assert.equal(prefs.safety, true);
});

test('normalizeNotificationPreferencesPatch validates types and refuses disabling safety', () => {
  const patch = normalizeNotificationPreferencesPatch({
    preferences: { jobs: false, learning: true, unknown_key: false },
  });
  assert.deepEqual(patch, { jobs: false, learning: true });

  assert.throws(() => normalizeNotificationPreferencesPatch({ safety: false }));
  assert.throws(() => normalizeNotificationPreferencesPatch({ jobs: 'no' }));
  assert.throws(() => normalizeNotificationPreferencesPatch({}));
  assert.throws(() => normalizeNotificationPreferencesPatch(null));
});

test('buildUnreadSummary aggregates category counts and total unread cleanly', () => {
  const summary = buildUnreadSummary([
    { category: 'learning', unread_count: 2 },
    { category: 'jobs', unread_count: 3 },
    { category: 'safety', unread_count: 1 },
  ]);
  assert.equal(summary.totalUnread, 6);
  assert.equal(summary.byCategory.learning, 2);
  assert.equal(summary.byCategory.jobs, 3);
  assert.equal(summary.byCategory.safety, 1);
  assert.equal(summary.byCategory.coding, 0);
});

test('normalizeBroadcastDraftInput enforces scope pairing and ADR-002 youth-safety', () => {
  const platformDraft = normalizeBroadcastDraftInput({
    scope: 'platform',
    audienceRole: 'all',
    category: 'system',
    title: '  Scheduled maintenance  ',
    body: '  Brief maintenance window on Sunday.  ',
    targetTab: '  learning  ',
  });
  assert.equal(platformDraft.scope, 'platform');
  assert.equal(platformDraft.institutionId, null);
  assert.equal(platformDraft.audienceRole, 'all');
  assert.equal(platformDraft.category, 'system');
  assert.equal(platformDraft.title, 'Scheduled maintenance');
  assert.equal(platformDraft.body, 'Brief maintenance window on Sunday.');
  assert.equal(platformDraft.targetTab, 'learning');

  const instJobsDraft = normalizeBroadcastDraftInput({
    scope: 'institution',
    institutionId: 'inst-1',
    audienceRole: 'center',
    category: 'jobs',
    title: 'Placement cell update',
  });
  assert.equal(instJobsDraft.institutionId, 'inst-1');
  assert.equal(instJobsDraft.body, '');
  assert.equal(instJobsDraft.targetTab, null);

  assert.throws(() =>
    normalizeBroadcastDraftInput({
      scope: 'institution',
      audienceRole: 'candidate',
      category: 'learning',
      title: 'Missing institutionId',
    }),
  );

  assert.throws(() =>
    normalizeBroadcastDraftInput({
      scope: 'platform',
      institutionId: 'inst-1',
      audienceRole: 'all',
      category: 'system',
      title: 'Unexpected institutionId',
    }),
  );

  // ADR-002: jobs broadcasts cannot target candidate/all audiences.
  assert.throws(() =>
    normalizeBroadcastDraftInput({
      scope: 'platform',
      audienceRole: 'candidate',
      category: 'jobs',
      title: 'Blocked learner jobs notice',
    }),
  );
  assert.throws(() =>
    normalizeBroadcastDraftInput({
      scope: 'platform',
      audienceRole: 'all',
      category: 'jobs',
      title: 'Blocked all jobs notice',
    }),
  );
});

test('isValidBroadcastStatusTransition and mapBroadcastRow enforce lifecycle', () => {
  assert.equal(isValidBroadcastStatusTransition('draft', 'ready_for_review'), true);
  assert.equal(isValidBroadcastStatusTransition('draft', 'archived'), true);
  assert.equal(isValidBroadcastStatusTransition('ready_for_review', 'draft'), true);
  assert.equal(isValidBroadcastStatusTransition('ready_for_review', 'archived'), true);
  assert.equal(isValidBroadcastStatusTransition('archived', 'draft'), true);
  assert.equal(isValidBroadcastStatusTransition('archived', 'ready_for_review'), false);
  assert.equal(isValidBroadcastStatusTransition('draft', 'draft'), false);

  const mapped = mapBroadcastRow({
    id: 'btbcast_1',
    scope: 'platform',
    institution_id: null,
    audience_role: 'all',
    category: 'safety',
    title: 'Safety reminder',
    body: 'Keep your account details private.',
    target_tab: null,
    status: 'draft',
    created_by_user_id: 'admin-1',
    created_at: new Date('2026-12-28T00:00:00.000Z'),
    updated_at: '2026-12-28T00:05:00.000Z',
  });
  assert.equal(mapped.id, 'btbcast_1');
  assert.equal(mapped.institutionId, null);
  assert.equal(mapped.createdAt, '2026-12-28T00:00:00.000Z');
  assert.equal(mapped.updatedAt, '2026-12-28T00:05:00.000Z');
});
