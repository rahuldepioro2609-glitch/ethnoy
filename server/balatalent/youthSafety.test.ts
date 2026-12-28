import assert from 'node:assert/strict';
import test from 'node:test';
import {
  deriveAgeBandFromDob,
  evaluateCapabilities,
  validateProfileMutation,
  YouthSafetyViolationError,
} from './youthSafety.js';

const FIXED_NOW = new Date('2026-12-27T00:00:00.000Z');

test('deriveAgeBandFromDob classifies minors and adults accurately on birthday boundary', () => {
  assert.equal(deriveAgeBandFromDob('2008-12-27', FIXED_NOW), 'adult_18_plus');
  assert.equal(deriveAgeBandFromDob('2008-12-28', FIXED_NOW), 'minor_under_18');
  assert.equal(deriveAgeBandFromDob('2012-05-10', FIXED_NOW), 'minor_under_18');
  assert.throws(
    () => deriveAgeBandFromDob('2030-01-01', FIXED_NOW),
    (err: unknown) => err instanceof YouthSafetyViolationError && err.code === 'INVALID_DATE_OF_BIRTH',
  );
});

test('evaluateCapabilities allows learning for minors but blocks recruitment and public portfolio', () => {
  const minorCaps = evaluateCapabilities({
    ageBand: 'minor_under_18',
    guardianConsentStatus: 'verified',
    profileVisibility: 'private',
    recruitmentEnabled: false,
  });
  assert.equal(minorCaps.learningEnabled, true);
  assert.equal(minorCaps.codingPracticeEnabled, true);
  assert.equal(minorCaps.recruitmentEligible, false);
  assert.equal(minorCaps.recruitmentActive, false);
  assert.equal(minorCaps.publicPortfolioAllowed, false);
  assert.equal(minorCaps.employerDiscoveryAllowed, false);

  const adultCaps = evaluateCapabilities({
    ageBand: 'adult_18_plus',
    guardianConsentStatus: 'not_required',
    profileVisibility: 'public',
    recruitmentEnabled: true,
  });
  assert.equal(adultCaps.recruitmentEligible, true);
  assert.equal(adultCaps.recruitmentActive, true);
  assert.equal(adultCaps.publicPortfolioAllowed, true);
  assert.equal(adultCaps.employerDiscoveryAllowed, true);
});

test('validateProfileMutation refuses public visibility or recruitment for minors/unknown', () => {
  const base = {
    ageBand: 'unknown' as const,
    dateOfBirth: null,
    profileVisibility: 'private' as const,
    recruitmentEnabled: false,
    headline: '',
    bio: '',
  };

  assert.throws(
    () => validateProfileMutation(base, { profileVisibility: 'public' }, FIXED_NOW),
    (err: unknown) => err instanceof YouthSafetyViolationError && err.code === 'MINOR_PROFILE_MUST_BE_PRIVATE',
  );

  assert.throws(
    () => validateProfileMutation(base, { recruitmentEnabled: true }, FIXED_NOW),
    (err: unknown) => err instanceof YouthSafetyViolationError && err.code === 'MINOR_RECRUITMENT_FORBIDDEN',
  );

  assert.throws(
    () => validateProfileMutation(base, { dateOfBirth: '2011-01-01', ageBand: 'adult_18_plus' }, FIXED_NOW),
    (err: unknown) => err instanceof YouthSafetyViolationError && err.code === 'DOB_AGE_BAND_MISMATCH',
  );

  const adultUpdate = validateProfileMutation(
    base,
    { dateOfBirth: '2004-06-15', profileVisibility: 'public', recruitmentEnabled: true, headline: 'CS Undergrad' },
    FIXED_NOW,
  );
  assert.equal(adultUpdate.ageBand, 'adult_18_plus');
  assert.equal(adultUpdate.profileVisibility, 'public');
  assert.equal(adultUpdate.recruitmentEnabled, true);
  assert.deepEqual(adultUpdate.changedFields.sort(), [
    'age_band',
    'date_of_birth',
    'headline',
    'profile_visibility',
    'recruitment_enabled',
  ]);
});
