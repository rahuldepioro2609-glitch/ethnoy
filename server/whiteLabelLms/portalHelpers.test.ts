import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeLearningProgress,
  computeStudyStreak,
  generateOpaqueCode,
} from './portalHelpers.js';

describe('white-label LMS portal helpers', () => {
  it('computes learning progress percentages accurately from real counts', () => {
    const empty = computeLearningProgress({ completed: 0, inProgress: 0, notStarted: 0 });
    assert.equal(empty.total, 0);
    assert.equal(empty.percent, 0);

    const active = computeLearningProgress({ completed: 28, inProgress: 12, notStarted: 8 });
    assert.equal(active.total, 48);
    assert.equal(active.percent, 58);
  });

  it('computes Mon-Sun study streak accurately without fabricating activity', () => {
    const now = new Date('2026-12-27T12:00:00.000Z'); // Sunday
    const empty = computeStudyStreak([], now);
    assert.equal(empty.streakDays, 0);
    assert.equal(empty.activeDaysThisWeek, 0);
    assert.equal(empty.weekDays.length, 7);

    const sixDay = computeStudyStreak(
      ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26'],
      now,
    );
    assert.equal(sixDay.streakDays, 6);
    assert.equal(sixDay.activeDaysThisWeek, 6);
    assert.equal(sixDay.weekDays[0]?.day, 'Mon');
    assert.equal(sixDay.weekDays[6]?.active, false);
  });

  it('generates opaque uppercase referral/coupon codes', () => {
    assert.equal(generateOpaqueCode('tcci!', 'a1b2c3d4e5'), 'TCCI-A1B2C3D4');
  });
});
