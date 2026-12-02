export const FAVORITES_KEY = 'radialla.favorites';
const RADIO_BROWSER_ID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

/** Stored favorites: any JSON array, keeping its string entries (unchanged legacy behavior). */
export function readFavorites(storage = () => localStorage) {
  try {
    const value = JSON.parse(storage().getItem(FAVORITES_KEY) || '[]');
    return Array.isArray(value) ? value.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

/** Returns false when storage is unavailable so callers can keep favorites for the session. */
export function writeFavorites(ids, storage = () => localStorage) {
  try {
    storage().setItem(FAVORITES_KEY, JSON.stringify(ids));
    return true;
  } catch {
    return false;
  }
}

/** Radio Browser UUID favorites that the loaded catalog cannot show yet (demo ids stay ids). */
export function missingFavoriteIds(ids, stations, limit = Infinity) {
  const known = new Set(
    stations.flatMap((station) => [station.id, ...(station.duplicateIds || [])]),
  );
  return [...new Set(ids)]
    .filter((id) => RADIO_BROWSER_ID.test(id) && !known.has(id))
    .slice(0, Math.max(0, limit));
}

/** Look stations up with at most `concurrency` requests in flight; failures are skipped. */
export async function lookupStations(ids, find, concurrency = 4) {
  const results = new Array(ids.length).fill(null);
  let next = 0;
  const worker = async () => {
    while (next < ids.length) {
      const index = next++;
      try {
        const station = await find(ids[index]);
        if (station?.id === ids[index]) results[index] = station;
      } catch {}
    }
  };
  const workers = Math.min(Math.max(1, Math.floor(concurrency) || 1), ids.length);
  await Promise.all(Array.from({ length: workers }, worker));
  return results.filter(Boolean);
}
