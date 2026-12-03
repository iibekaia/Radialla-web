/** Meters span the last 48 dB below full scale: quieter is 0, full scale is 1. */
const METER_RANGE_DB = 48;

/** A meter reading (0–1) from an RMS amplitude, on a decibel scale as studio meters use. */
export function meterLevel(rms: number) {
  if (!(rms > 0)) return 0;
  const db = 20 * Math.log10(rms);
  return Math.min(1, Math.max(0, (db + METER_RANGE_DB) / METER_RANGE_DB));
}

/** A fader position (0–100 %) as a gain: squared, so the slider feels even to the ear. */
export function volumeGain(percent: number) {
  const share = Math.min(100, Math.max(0, percent)) / 100;
  return share * share;
}

/** Speech above this meter reading (about −34 dBFS) lowers the music. */
export const VOICE_LEVEL = 0.3;
/** The music stays down this long after the last word, so pauses between words don't pump it. */
export const HOLD_SECONDS = 0.8;
/** Music gain while the host speaks: about −12 dB. */
export const DUCKED_GAIN = 0.25;

/** Whether the music should be lowered now, given the voice level and when speech was last heard. */
export function ducking(voiceLevel: number, now: number, lastVoiceAt: number) {
  const heardAt = voiceLevel >= VOICE_LEVEL ? now : lastVoiceAt;
  return { lastVoiceAt: heardAt, ducked: now - heardAt < HOLD_SECONDS };
}
