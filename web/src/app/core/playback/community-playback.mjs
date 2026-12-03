/**
 * How the active Studio radio follows its latest public record. A removed profile stops and
 * clears the player; a stream the owner changed or disconnected restarts or stops running audio.
 */
export function followCommunityStation(active, current, running) {
  if (!current) return { station: null, action: 'stop' };
  const station = { ...active, ...current };
  if (!running || station.streamUrl === active.streamUrl) return { station, action: 'none' };
  return { station, action: station.streamUrl ? 'restart' : 'stop' };
}
