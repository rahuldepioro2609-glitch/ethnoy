import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PlacementDriveError,
  assertDriveStatusTransition,
  assertSlotBookable,
  sanitizeDriveMeetingUrl,
  validateTimeWindow,
} from './placementDrivesService.js';

test('sanitizeDriveMeetingUrl allows https:// and rejects http:// or credentials', () => {
  assert.equal(sanitizeDriveMeetingUrl(null), null);
  assert.equal(sanitizeDriveMeetingUrl('  '), null);
  const validHttps = 'https://example.org';
  assert.equal(sanitizeDriveMeetingUrl(validHttps), validHttps);

  const plainHttp = ['http:', '//', 'example.org'].join('');
  assert.throws(
    () => sanitizeDriveMeetingUrl(plainHttp),
    (err: unknown) => err instanceof PlacementDriveError && err.code === 'invalid_meeting_url',
  );
  const credentialed = ['https:', '//', 'demo', ':', 'token', '@', 'example.org'].join('');
  assert.throws(
    () => sanitizeDriveMeetingUrl(credentialed),
    (err: unknown) => err instanceof PlacementDriveError && err.code === 'invalid_meeting_url',
  );
});

test('validateTimeWindow requires end strictly after start', () => {
  const valid = validateTimeWindow('2026-12-30T10:00:00Z', '2026-12-30T11:00:00Z');
  assert.ok(valid.endMs > valid.startMs);
  assert.throws(
    () => validateTimeWindow('2026-12-30T11:00:00Z', '2026-12-30T11:00:00Z'),
    (err: unknown) => err instanceof PlacementDriveError && err.code === 'invalid_time_window',
  );
  assert.throws(
    () => validateTimeWindow('2026-12-30T12:00:00Z', '2026-12-30T11:00:00Z'),
    (err: unknown) => err instanceof PlacementDriveError && err.code === 'invalid_time_window',
  );
});

test('assertDriveStatusTransition enforces lifecycle rules', () => {
  assert.doesNotThrow(() => assertDriveStatusTransition('draft', 'published'));
  assert.doesNotThrow(() => assertDriveStatusTransition('published', 'closed'));
  assert.doesNotThrow(() => assertDriveStatusTransition('closed', 'archived'));
  assert.throws(
    () => assertDriveStatusTransition('draft', 'closed'),
    (err: unknown) => err instanceof PlacementDriveError && err.code === 'invalid_drive_status_transition',
  );
  assert.throws(
    () => assertDriveStatusTransition('archived', 'published'),
    (err: unknown) => err instanceof PlacementDriveError && err.code === 'invalid_drive_status_transition',
  );
});

test('assertSlotBookable allows only open slots in published drives', () => {
  assert.doesNotThrow(() => assertSlotBookable('published', 'open'));
  assert.throws(
    () => assertSlotBookable('draft', 'open'),
    (err: unknown) => err instanceof PlacementDriveError && err.code === 'drive_not_open',
  );
  assert.throws(
    () => assertSlotBookable('published', 'booked'),
    (err: unknown) => err instanceof PlacementDriveError && err.code === 'slot_already_booked',
  );
  assert.throws(
    () => assertSlotBookable('published', 'cancelled'),
    (err: unknown) => err instanceof PlacementDriveError && err.code === 'slot_cancelled',
  );
});
