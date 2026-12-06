import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';

/** Radio Browser's one server, then all.api, which resolves to whichever servers it runs. */
const RADIO_HOSTS = ['de1.api.radio-browser.info', 'all.api.radio-browser.info'];
const PAGE_SIZE = 5000;
const MAX_PAGES = 40;
export const MAP_POINTS_TTL = 60 * 60 * 1000;
const RETRY_AFTER_FAILURE = 5 * 60 * 1000;

/**
 * Compact, display-only station positions: [lat×100, lon×100, country index, count, …].
 * Rounding to ~1 km merges stations in the same place; identities stay with the live catalog.
 */
export function encodeMapPoints(rows, now = Date.now()) {
  const seen = new Set();
  const cells = new Map();
  for (const row of rows) {
    const id = row?.stationuuid;
    const code = typeof row?.countrycode === 'string' ? row.countrycode.trim().toUpperCase() : '';
    const latitude = row?.geo_lat,
      longitude = row?.geo_long;
    if (typeof id !== 'string' || !id || seen.has(id) || !/^[A-Z]{2}$/.test(code)) continue;
    // Matches the web map's own placement rules for broadcaster coordinates.
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;
    if (Math.abs(latitude) > 85 || Math.abs(longitude) > 180) continue;
    seen.add(id);
    const key = `${Math.round(latitude * 100)}:${Math.round(longitude * 100)}:${code}`;
    cells.set(key, (cells.get(key) || 0) + 1);
  }
  const countries = [...new Set([...cells.keys()].map((key) => key.split(':')[2]))].sort();
  const indexOf = new Map(countries.map((code, index) => [code, index]));
  const points = [];
  for (const [key, count] of cells) {
    const [latitude, longitude, code] = key.split(':');
    points.push(Number(latitude), Number(longitude), indexOf.get(code), count);
  }
  return { version: 1, generatedAt: new Date(now).toISOString(), countries, points };
}

async function fetchPage(offset, fetcher, signal) {
  let lastError;
  for (const host of RADIO_HOSTS) {
    const url = new URL(`https://${host}/json/stations/search`);
    url.search = new URLSearchParams({
      hidebroken: 'true',
      has_geo_info: 'true',
      order: 'stationuuid',
      limit: String(PAGE_SIZE),
      offset: String(offset),
    }).toString();
    try {
      const response = await fetcher(url.href, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]),
        headers: { 'User-Agent': 'Radialla-Web/0.1' },
      });
      if (!response.ok) throw Error('HTTP ' + response.status);
      const rows = await response.json();
      if (!Array.isArray(rows)) throw Error('Invalid radio catalog');
      return rows;
    } catch (error) {
      signal.throwIfAborted();
      lastError = error;
    }
  }
  throw lastError;
}

/** Fetches only stations with coordinates; keeps just the fields the map needs per page. */
export async function fetchGeoStations(fetcher = fetch, signal = new AbortController().signal) {
  const rows = [];
  for (let page = 0, offset = 0; page < MAX_PAGES; page++) {
    const batch = await fetchPage(offset, fetcher, signal);
    for (const { stationuuid, countrycode, geo_lat, geo_long } of batch)
      rows.push({ stationuuid, countrycode, geo_lat, geo_long });
    offset += batch.length;
    if (batch.length < PAGE_SIZE) return rows;
  }
  throw Error('Radio catalog exceeded the page limit');
}

/**
 * One shared, hourly index for every visitor, so browsers never page through the
 * worldwide catalog themselves. Refreshes lazily and keeps the last good index on failure.
 */
export function createMapPointsIndex({
  load = fetchGeoStations,
  ttl = MAP_POINTS_TTL,
  clock = Date.now,
} = {}) {
  let current = null;
  let pending = null;
  let failedAt = -Infinity;
  const controller = new AbortController();
  function refresh() {
    if (pending) return pending;
    pending = load(fetch, controller.signal)
      .then((rows) => {
        const payload = encodeMapPoints(rows, clock());
        if (!payload.points.length) throw Error('Empty map index');
        const body = Buffer.from(JSON.stringify(payload));
        current = {
          builtAt: clock(),
          body,
          gzip: gzipSync(body),
          etag: `"${createHash('sha1').update(body).digest('base64url')}"`,
        };
      })
      .catch(() => {
        failedAt = clock();
      })
      .finally(() => {
        pending = null;
      });
    return pending;
  }
  return {
    refresh,
    /** Current index, starting a background refresh when stale; waits briefly only when empty. */
    async get(wait = 15000) {
      const now = clock();
      const due = !current || now - current.builtAt >= ttl;
      if (due && !pending && now - failedAt >= RETRY_AFTER_FAILURE) void refresh();
      if (!current && pending) {
        let timer;
        await Promise.race([
          pending,
          new Promise((resolve) => (timer = setTimeout(resolve, wait))),
        ]);
        clearTimeout(timer);
      }
      return current;
    },
    destroy() {
      controller.abort();
    },
  };
}
