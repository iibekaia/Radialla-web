/**
 * The site's own copy of the catalog, written by the build (web/scripts/static-catalog.mjs):
 * station counts by country and each country's most-listened stations. It stands in for Radio
 * Browser until that answers, and for visitors it does not answer, such as search engines.
 * A build without Radio Browser has no copy, and these requests then fail.
 */
import { validStationCatalog } from './live-catalog.mjs';

export const STATIC_COUNTS_FILE = 'catalog/countries.json';

export function staticStationsFile(code) {
  if (!/^[A-Z]{2}$/.test(code)) throw Error('Invalid country code');
  return `catalog/${code}.json`;
}

async function readJson(file, fetcher, signal) {
  const timeout = AbortSignal.timeout(10000);
  const response = await fetcher(file, {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok) throw Error('HTTP ' + response.status);
  return response.json();
}

export async function fetchStaticCounts(fetcher = fetch, signal) {
  const counts = await readJson(STATIC_COUNTS_FILE, fetcher, signal);
  const valid =
    Array.isArray(counts) &&
    counts.length > 0 &&
    counts.every(
      (c) => /^[A-Z]{2}$/.test(c?.code) && Number.isSafeInteger(c.count) && c.count >= 0,
    );
  if (!valid) throw Error('Invalid country counts');
  return counts;
}

export async function fetchStaticStations(code, fetcher = fetch, signal) {
  const stations = await readJson(staticStationsFile(code), fetcher, signal);
  if (!validStationCatalog(stations)) throw Error('Invalid station catalog');
  return stations.map((station) => ({ ...station, countryCode: code }));
}
