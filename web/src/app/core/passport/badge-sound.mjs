/** A quiet, short two-note cue. Unsupported or blocked audio stays silent. */
export function playBadgeSound(
  volume = 1,
  muted = false,
  createContext = () => new (globalThis.AudioContext || globalThis.webkitAudioContext)(),
) {
  if (muted || !Number.isFinite(volume) || volume <= 0) return () => {};
  let context;
  let timer;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    try {
      const result = context?.close();
      result?.catch(() => {});
    } catch {}
  };
  try {
    context = createContext();
    timer = setTimeout(close, 1200);
    if (context.state === 'suspended') context.resume().catch(close);
    const start = context.currentTime + 0.01;
    for (const [index, frequency] of [523.25, 659.25].entries()) {
      const tone = context.createOscillator();
      const gain = context.createGain();
      const at = start + index * 0.14;
      tone.type = 'sine';
      tone.frequency.setValueAtTime(frequency, at);
      gain.gain.setValueAtTime(0, at);
      gain.gain.linearRampToValueAtTime(0.035 * Math.min(1, volume), at + 0.025);
      gain.gain.linearRampToValueAtTime(0, at + 0.2);
      tone.connect(gain);
      gain.connect(context.destination);
      tone.start(at);
      tone.stop(at + 0.21);
      if (index === 1) tone.onended = close;
    }
  } catch {
    close();
  }
  return close;
}
