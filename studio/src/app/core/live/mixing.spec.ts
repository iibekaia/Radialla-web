import { DUCKED_GAIN, HOLD_SECONDS, ducking, meterLevel, volumeGain } from './mixing';

describe('mixing rules', () => {
  it('meters on a decibel scale over the last 48 dB', () => {
    expect(meterLevel(0)).toBe(0);
    expect(meterLevel(1)).toBe(1);
    expect(meterLevel(2)).toBe(1);
    expect(meterLevel(10 ** (-24 / 20))).toBeCloseTo(0.5);
    expect(meterLevel(10 ** (-60 / 20))).toBe(0);
  });

  it('turns fader positions into gains that feel even', () => {
    expect(volumeGain(100)).toBe(1);
    expect(volumeGain(50)).toBe(0.25);
    expect(volumeGain(0)).toBe(0);
    expect(volumeGain(140)).toBe(1);
    expect(volumeGain(-5)).toBe(0);
  });

  it('lowers the music while the host speaks and holds it through short pauses', () => {
    expect(DUCKED_GAIN).toBeLessThan(1);
    let state = ducking(0.05, 10, -Infinity);
    expect(state.ducked).toBe(false);
    state = ducking(0.6, 10, state.lastVoiceAt);
    expect(state).toEqual({ lastVoiceAt: 10, ducked: true });
    state = ducking(0.05, 10 + HOLD_SECONDS / 2, state.lastVoiceAt);
    expect(state.ducked).toBe(true);
    state = ducking(0.05, 10 + HOLD_SECONDS, state.lastVoiceAt);
    expect(state.ducked).toBe(false);
  });
});
