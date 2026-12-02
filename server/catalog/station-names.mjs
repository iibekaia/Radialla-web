import { fetchStationByUuid } from './radio-browser-station.mjs';

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const MAX_NAME_LENGTH = 120;

function cleanName(value) {
  if (typeof value !== 'string') return null;
  const name = value
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return name ? Array.from(name).slice(0, MAX_NAME_LENGTH).join('').trimEnd() : null;
}

/**
 * Verified station names for link previews: the bundled catalog first, then Radio Browser by
 * UUID. Names never come from the shared URL, so a link cannot put arbitrary text in a preview.
 */
export function createStationNames(
  stations = [],
  { find = fetchStationByUuid, timeoutMs = 2500, maxCached = 1000 } = {},
) {
  const local = new Map();
  for (const station of Array.isArray(stations) ? stations : []) {
    const name = cleanName(station?.name);
    if (typeof station?.id === 'string' && name) local.set(station.id, name);
  }
  const cache = new Map();
  return async (id) => {
    if (typeof id !== 'string') return null;
    if (local.has(id)) return local.get(id);
    if (!UUID.test(id)) return null;
    if (cache.has(id)) return cache.get(id);
    let name = null;
    // A regular timer, unlike AbortSignal.timeout(), keeps the process alive until it fires.
    const controller = new AbortController();
    const timer = setTimeout(
      () => controller.abort(new DOMException('Station lookup timed out', 'TimeoutError')),
      timeoutMs,
    );
    try {
      name = cleanName((await find(id, controller.signal))?.name);
    } catch {
    } finally {
      clearTimeout(timer);
    }
    // Only found names are kept, so a slow or failed lookup is retried by the next request.
    if (name) {
      cache.set(id, name);
      if (cache.size > maxCached) cache.delete(cache.keys().next().value);
    }
    return name;
  };
}
