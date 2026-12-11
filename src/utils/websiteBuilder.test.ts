import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_PORTAL_CONTROLS,
  builderDraftSchema,
  defaultBuilderContent,
  evaluateFormLimitStatus,
  resolvePortalControls,
} from './websiteBuilder.js';

test('resolvePortalControls sanitizes form limit rules and defaults safely', () => {
  const resolved = resolvePortalControls({
    portalControls: {
      ...DEFAULT_PORTAL_CONTROLS,
      forms: { ...DEFAULT_PORTAL_CONTROLS.forms, scholarship: true, job: false },
      limits: {
        scholarship: { maxApplications: 250.9, deadline: '2026-12-31', onePerApplicant: true },
        job: { maxApplications: -5, deadline: 'not-a-date', onePerApplicant: false },
        freeEducation: { maxApplications: null, deadline: '', onePerApplicant: true },
      },
    },
  });

  assert.equal(resolved.forms.scholarship, true);
  assert.equal(resolved.forms.job, false);
  assert.deepEqual(resolved.limits.scholarship, {
    maxApplications: 250,
    deadline: '2026-12-31',
    onePerApplicant: true,
  });
  assert.deepEqual(resolved.limits.job, {});
  assert.deepEqual(resolved.limits.freeEducation, {
    onePerApplicant: true,
  });
});

test('builderDraftSchema validates portalControls.limits strictly', () => {
  const base = defaultBuilderContent('ET-002', 'Grow India Foundation');
  const valid = builderDraftSchema.safeParse({
    organizationTypeCode: 'ET-002',
    templateFamily: 'premium_modern',
    ...base,
    portalControls: {
      ...base.portalControls,
      limits: {
        scholarship: { maxApplications: 100, deadline: '2026-12-31', onePerApplicant: true },
        job: { maxApplications: null, deadline: null, onePerApplicant: false },
      },
    },
  });
  assert.equal(valid.success, true);

  const badDate = builderDraftSchema.safeParse({
    organizationTypeCode: 'ET-002',
    templateFamily: 'premium_modern',
    ...base,
    portalControls: {
      ...base.portalControls,
      limits: {
        scholarship: { maxApplications: 100, deadline: '31-12-2026', onePerApplicant: true },
      },
    },
  });
  assert.equal(badDate.success, false);

  const badCap = builderDraftSchema.safeParse({
    organizationTypeCode: 'ET-002',
    templateFamily: 'premium_modern',
    ...base,
    portalControls: {
      ...base.portalControls,
      limits: {
        job: { maxApplications: 0, deadline: null, onePerApplicant: false },
      },
    },
  });
  assert.equal(badCap.success, false);
});

test('evaluateFormLimitStatus handles unlimited, seat caps, and IST deadlines accurately', () => {
  const unlimited = evaluateFormLimitStatus(undefined, 12, '2026-12-11');
  assert.equal(unlimited.open, true);
  assert.equal(unlimited.maxApplications, null);
  assert.equal(unlimited.remaining, null);
  assert.equal(unlimited.limitReached, false);
  assert.equal(unlimited.deadlinePassed, false);

  const openWithSeats = evaluateFormLimitStatus(
    { maxApplications: 50, deadline: '2026-12-11', onePerApplicant: true },
    42,
    '2026-12-11', // inclusive on last date
  );
  assert.equal(openWithSeats.open, true);
  assert.equal(openWithSeats.remaining, 8);
  assert.equal(openWithSeats.limitReached, false);
  assert.equal(openWithSeats.deadlinePassed, false);
  assert.equal(openWithSeats.onePerApplicant, true);

  const capReached = evaluateFormLimitStatus(
    { maxApplications: 50, deadline: '2026-12-31', onePerApplicant: false },
    50,
    '2026-12-11',
  );
  assert.equal(capReached.open, false);
  assert.equal(capReached.remaining, 0);
  assert.equal(capReached.limitReached, true);
  assert.equal(capReached.deadlinePassed, false);
  assert.ok(capReached.reason && capReached.reason.includes('50'));

  const expired = evaluateFormLimitStatus(
    { maxApplications: 50, deadline: '2026-12-10', onePerApplicant: false },
    10,
    '2026-12-11',
  );
  assert.equal(expired.open, false);
  assert.equal(expired.deadlinePassed, true);
  assert.equal(expired.limitReached, false);
  assert.ok(expired.reason && expired.reason.includes('2026-12-10'));
});
