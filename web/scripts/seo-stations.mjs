/**
 * Build-time station selection for station pages: each country's most-listened working
 * stations from Radio Browser, without repeats of the same name, with the details a station
 * page shows. The app resolves the station itself from its ID when the page opens; `listing` is
 * the station as the app lists it, for the site's own copy of the catalog (static-catalog.mjs).
 */
import {
  fetchPopularStationRows,
  normalizeStation,
} from '../src/app/core/catalog/radio-browser.mjs';
import { stationSlug } from '../src/app/core/sharing/station-link.mjs';
import { logRetry, retrying } from './retry.mjs';

export const STATIONS_PER_COUNTRY = 100;
/** Room for duplicates and unusable rows among the most-listened ones. */
const REQUEST_LIMIT = 120;

/** Readable name plus the start of the ID: unique and stable ("hereti-fm-9616a5b2"). */
export function stationPageSlug(name, id) {
  const slug = stationSlug(name).toLowerCase();
  const short = String(id ?? '')
    .replace(/[^0-9a-f]/gi, '')
    .slice(0, 8)
    .toLowerCase();
  return slug && short.length === 8 ? `${slug}-${short}` : '';
}

function words(value, pattern, limit) {
  if (typeof value !== 'string') return [];
  const seen = new Set();
  for (const word of value.split(',')) {
    const item = word.trim().replace(/\s+/g, ' ');
    if (item && item.length <= 40 && pattern.test(item)) seen.add(item);
    if (seen.size >= limit) break;
  }
  return [...seen];
}

function webAddress(value, protocols) {
  try {
    const url = new URL(String(value ?? '').trim());
    return protocols.includes(url.protocol) && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

/** A station page record, or null for rows a page cannot use. */
export function pageStation(raw) {
  const station = normalizeStation(raw);
  if (!station?.streamUrl || !station.countryCode) return null;
  // Some catalog names are stream addresses rather than station names.
  if (/:\/\/|^www\.|\.(?:m3u8?|pls|aac|mp3)\b/i.test(station.name)) return null;
  const slug = stationPageSlug(station.name, station.id);
  if (!slug) return null;
  const state = typeof raw.state === 'string' ? raw.state.trim() : '';
  return {
    id: station.id,
    name: station.name,
    slug,
    countryCode: station.countryCode,
    state: state.length <= 60 ? state : '',
    tags: words(raw.tags, /\S/, 5),
    languageCodes: words(raw.languagecodes, /^[a-z]{2,3}$/, 3),
    frequency: station.frequency,
    homepage: webAddress(raw.homepage, ['https:', 'http:']),
    logo: webAddress(raw.favicon, ['https:']),
    listing: station,
  };
}

/** The first `limit` usable stations, keeping only the first (most-listened) of each name. */
export function selectStations(rows, limit = STATIONS_PER_COUNTRY) {
  const seen = new Set();
  const stations = [];
  for (const raw of rows) {
    const station = pageStation(raw);
    if (!station) continue;
    const key = station.name.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ');
    if (seen.has(key)) continue;
    seen.add(key);
    stations.push(station);
    if (stations.length >= limit) break;
  }
  return stations;
}

/**
 * Every given country's stations, in the given country order, a few requests at a time.
 * A failed country is asked again after a pause (`retry`: retrying's options); one that still
 * fails fails the whole selection.
 */
export async function fetchPageStations(codes, fetcher = fetch, concurrency = 6, retry = {}) {
  const results = new Map();
  let next = 0;
  async function worker() {
    while (next < codes.length) {
      const code = codes[next++];
      const rows = await retrying(() => fetchPopularStationRows(code, REQUEST_LIMIT, fetcher), {
        onRetry: logRetry(`stations of ${code}`),
        ...retry,
      });
      results.set(code, selectStations(rows));
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, codes.length) }, worker));
  return codes.flatMap((code) => results.get(code));
}
