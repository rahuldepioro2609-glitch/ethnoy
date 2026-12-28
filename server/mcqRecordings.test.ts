import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeBoundedProgressUpdate,
  decodeRecordingCursor,
  encodeRecordingCursor,
  mapEnhancedRecordingRow,
  parseYouTubeVideoId,
  signPlaybackToken,
  validateTransitionToPublished,
  verifyPlaybackToken,
} from './mcqRecordings.js';

test('parseYouTubeVideoId accepts valid official YouTube links and rejects non-YouTube URLs', () => {
  assert.equal(parseYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(parseYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=42'), 'dQw4w9WgXcQ');
  assert.equal(parseYouTubeVideoId('https://www.youtube.com/embed/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(parseYouTubeVideoId('https://www.youtube.com/live/dQw4w9WgXcQ?feature=share'), 'dQw4w9WgXcQ');
  assert.equal(parseYouTubeVideoId('https://youtube.com/shorts/dQw4w9WgXcQ'), 'dQw4w9WgXcQ');
  assert.equal(parseYouTubeVideoId('https://evil.example.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(parseYouTubeVideoId('https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(parseYouTubeVideoId('javascript:alert(1)'), null);
  assert.equal(parseYouTubeVideoId('https://www.youtube.com/watch?v=short'), null);
});

test('playback token signs, verifies, rejects tampering, and expires cleanly', () => {
  const now = 1_750_000_000;
  const token = signPlaybackToken({
    recordingId: 'mcqv-12345678',
    actorId: 'student-1',
    version: 3,
    exp: now + 900,
  });
  const ok = verifyPlaybackToken(token, now + 60);
  assert.deepEqual(ok, {
    recordingId: 'mcqv-12345678',
    actorId: 'student-1',
    version: 3,
    exp: now + 900,
  });
  assert.equal(verifyPlaybackToken(token, now + 901), null, 'expired token must be rejected');
  assert.equal(verifyPlaybackToken(`${token}tampered`, now + 10), null, 'tampered token must be rejected');
  assert.equal(verifyPlaybackToken('invalid-format', now + 10), null);
});

test('computeBoundedProgressUpdate excludes skipped seeks and caps watched delta', () => {
  // User jumps straight from 0s to 500s while only 5 wall seconds elapsed.
  const jumped = computeBoundedProgressUpdate({
    prevResumeSeconds: 0,
    prevWatchedSeconds: 0,
    prevMaxPositionSeconds: 0,
    prevCompleted: false,
    reportedPositionSeconds: 500,
    reportedDeltaSeconds: 500,
    durationSeconds: 600,
    elapsedWallSeconds: 5,
  });
  assert.equal(jumped.resumeSeconds, 500);
  assert.equal(jumped.maxPositionSeconds, 500);
  assert.equal(jumped.watchedSeconds <= 11, true, `expected bounded watched delta <= 11, got ${jumped.watchedSeconds}`);
  assert.equal(jumped.completed, false, 'seeking ahead must not mark recording completed');

  // Normal completion at >= 90% of duration.
  const done = computeBoundedProgressUpdate({
    prevResumeSeconds: 530,
    prevWatchedSeconds: 530,
    prevMaxPositionSeconds: 530,
    prevCompleted: false,
    reportedPositionSeconds: 545,
    reportedDeltaSeconds: 15,
    durationSeconds: 600,
    elapsedWallSeconds: 15,
  });
  assert.equal(done.watchedSeconds, 545);
  assert.equal(done.completed, true);
});

test('validateTransitionToPublished enforces media ready, batch requirement, and trash check', () => {
  assert.deepEqual(
    validateTransitionToPublished({ mediaState: 'processing', visibility: 'public', batchIdsCount: 0, deletedAt: null }),
    { ok: false, code: 'MEDIA_NOT_READY', message: 'Cannot publish while media state is "processing". Wait until processing finishes.' },
  );
  assert.deepEqual(
    validateTransitionToPublished({ mediaState: 'ready', visibility: 'batches', batchIdsCount: 0, deletedAt: null }),
    { ok: false, code: 'BATCH_REQUIRED', message: 'Assign at least one LMS batch before publishing to batches.' },
  );
  assert.deepEqual(
    validateTransitionToPublished({ mediaState: 'ready', visibility: 'public', batchIdsCount: 0, deletedAt: '2026-12-27T00:00:00Z' }),
    { ok: false, code: 'IN_TRASH', message: 'Restore this recording from Trash before publishing.' },
  );
  assert.deepEqual(
    validateTransitionToPublished({ mediaState: 'ready', visibility: 'batches', batchIdsCount: 2, deletedAt: null }),
    { ok: true },
  );
});

test('cursor encoding and decoding round-trips cleanly and rejects invalid ids', () => {
  const cursor = encodeRecordingCursor('2026-12-27T10:00:00.000Z', 'mcqv-abc12345');
  assert.deepEqual(decodeRecordingCursor(cursor), {
    createdAt: '2026-12-27T10:00:00.000Z',
    id: 'mcqv-abc12345',
  });
  assert.equal(decodeRecordingCursor('not-base64-json'), null);
});

test('mapEnhancedRecordingRow handles legacy rows and YouTube embeds conservatively', () => {
  const legacyPrivate = mapEnhancedRecordingRow({
    id: 'mcqv-legacy1',
    teacher_id: 'teacher-1',
    teacher_name: 'Rahul Sir',
    title: 'Legacy Class',
    subject: 'Maths',
    is_public: false,
    status: 'active',
    size_bytes: 1024,
    duration_seconds: 120,
    created_at: '2026-12-01T00:00:00Z',
  });
  assert.equal(legacyPrivate.publicationState, 'draft');
  assert.equal(legacyPrivate.visibility, 'private');
  assert.equal(legacyPrivate.isPublic, false);
  assert.equal(legacyPrivate.streamUrl, '/api/public/mcq-studio/recordings/mcqv-legacy1/stream');

  const yt = mapEnhancedRecordingRow({
    id: 'mcql-yt1234',
    teacher_id: 'teacher-1',
    title: 'YouTube Lesson',
    subject: 'Polity',
    external_provider: 'youtube',
    external_video_id: 'dQw4w9WgXcQ',
    publication_state: 'published',
    visibility: 'batches',
    is_public: false,
    status: 'active',
    created_at: '2026-12-27T00:00:00Z',
  }, ['batch-1'], ['SSC CGL Batch A']);
  assert.equal(yt.isPublic, false);
  assert.equal(yt.visibility, 'batches');
  assert.deepEqual(yt.batchTitles, ['SSC CGL Batch A']);
  assert.equal(yt.streamUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ');
});
