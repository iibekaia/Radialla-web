// A live Studio broadcast takes precedence over the radio's connected stream.
const source = (station) => station.liveUrl || station.streamUrl || null;

/**
 * How the active Studio radio follows its latest public record. A removed profile stops and
 * clears the player; when its audio source changes (the owner goes live or off air, or edits
 * the stream) running playback restarts on the new source or stops if there is none.
 */
export function followCommunityStation(active, current, running) {
  if (!current) return { station: null, action: 'stop' };
  const station = { ...active, ...current };
  if (!running || source(station) === source(active)) return { station, action: 'none' };
  return { station, action: source(station) ? 'restart' : 'stop' };
}
