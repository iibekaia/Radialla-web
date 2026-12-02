import test from 'node:test';
import assert from 'node:assert/strict';
import { playBadgeSound } from './badge-sound.mjs';
test('badge cue uses two quiet sine notes, fades out and releases its audio context', () => {
  const frequencies = [],
    amplitudes = [],
    tones = [];
  let closed = 0;
  const context = {
    currentTime: 0,
    state: 'running',
    destination: {},
    close: () => {
      closed++;
      return Promise.resolve();
    },
    createOscillator: () => {
      const tone = {
        frequency: { setValueAtTime: (value) => frequencies.push(value) },
        connect() {},
        start() {},
        stop() {},
      };
      tones.push(tone);
      return tone;
    },
    createGain: () => ({
      gain: { setValueAtTime() {}, linearRampToValueAtTime: (value) => amplitudes.push(value) },
      connect() {},
    }),
  };
  const stop = playBadgeSound(0.5, false, () => context);
  assert.deepEqual(frequencies, [523.25, 659.25]);
  assert.deepEqual(amplitudes, [0.0175, 0, 0.0175, 0]);
  assert.equal(tones[0].type, 'sine');
  tones[1].onended();
  stop();
  assert.equal(closed, 1);
});
test('muted, zero-volume and unsupported audio never interrupt badge notifications', () => {
  const fail = () => {
    throw Error('unsupported');
  };
  assert.doesNotThrow(() => playBadgeSound(1, false, fail));
  let created = 0;
  const factory = () => {
    created++;
    throw Error('must not create');
  };
  playBadgeSound(1, true, factory);
  playBadgeSound(0, false, factory);
  playBadgeSound(NaN, false, factory);
  assert.equal(created, 0);
});
