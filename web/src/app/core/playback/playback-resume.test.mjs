import test from 'node:test';
import assert from 'node:assert/strict';
import { readPlaybackResume, writePlaybackResume } from './playback-resume.mjs';
test('reload resumes only the same station that was playing in this tab', () => {
  const values = new Map();
  const storage = () => ({
    getItem: (key) => values.get(key) || null,
    setItem: (key, value) => values.set(key, value),
  });
  assert.equal(readPlaybackResume('one', storage), false);
  writePlaybackResume('one', true, storage);
  assert.equal(readPlaybackResume('one', storage), true);
  assert.equal(readPlaybackResume('other', storage), false);
  assert.equal(readPlaybackResume(null, storage), false);
  writePlaybackResume('one', false, storage);
  assert.equal(readPlaybackResume('one', storage), false);
  const otherTab = () => ({ getItem: () => null });
  assert.equal(readPlaybackResume('one', otherTab), false);
});
test('corrupt or blocked storage never forces autoplay or breaks playback', () => {
  for (const value of ['broken', 'null', '{}', '{"stationId":"one","playing":"true"}']) {
    assert.equal(
      readPlaybackResume('one', () => ({ getItem: () => value })),
      false,
    );
  }
  const blocked = () => {
    throw Error('blocked');
  };
  assert.equal(readPlaybackResume('one', blocked), false);
  assert.doesNotThrow(() => writePlaybackResume('one', true, blocked));
});
