const KEY = 'radialla.playbackResume';
export function readPlaybackResume(stationId, storage = () => sessionStorage) {
  try {
    const value = JSON.parse(storage().getItem(KEY) || 'null');
    return !!stationId && value?.stationId === stationId && value?.playing === true;
  } catch {
    return false;
  }
}
export function writePlaybackResume(stationId, playing, storage = () => sessionStorage) {
  try {
    storage().setItem(KEY, JSON.stringify({ stationId, playing: playing === true }));
  } catch {}
}
