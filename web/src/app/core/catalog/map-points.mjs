import { outsideCountry } from '../../shared/stations/country-area.mjs';

export const MAP_POINTS_TTL = 60 * 60 * 1000;

/**
 * Validates the API's compact position index; returns null for anything unexpected. Positions
 * outside their own country are left out, so those stations count as unlocated at its capital.
 */
export function decodeMapPoints(value) {
  if (
    value?.version !== 1 ||
    typeof value.generatedAt !== 'string' ||
    !Number.isFinite(Date.parse(value.generatedAt)) ||
    !Array.isArray(value.countries) ||
    !value.countries.every((code) => typeof code === 'string' && /^[A-Z]{2}$/.test(code)) ||
    !Array.isArray(value.points) ||
    value.points.length % 4 !== 0
  )
    return null;
  const points = [];
  const located = {};
  for (let i = 0; i < value.points.length; i += 4) {
    const [latitude, longitude, country, count] = value.points.slice(i, i + 4);
    if (
      !Number.isInteger(latitude) ||
      Math.abs(latitude) > 8500 ||
      !Number.isInteger(longitude) ||
      Math.abs(longitude) > 18000 ||
      !Number.isInteger(country) ||
      !value.countries[country] ||
      !Number.isInteger(count) ||
      count < 1
    )
      return null;
    const countryCode = value.countries[country];
    const point = { latitude: latitude / 100, longitude: longitude / 100, countryCode, count };
    if (outsideCountry(point.latitude, point.longitude, countryCode)) continue;
    points.push(point);
    located[countryCode] = (located[countryCode] || 0) + count;
  }
  return { generatedAt: value.generatedAt, points, located };
}

export async function fetchMapPoints(apiBaseUrl, fetcher = fetch, signal) {
  const timeout = AbortSignal.timeout(20000);
  const response = await fetcher(apiBaseUrl.replace(/\/$/, '') + '/api/map-points', {
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (!response.ok) throw Error('HTTP ' + response.status);
  const index = decodeMapPoints(await response.json());
  if (!index) throw Error('Invalid map index');
  return index;
}

/** Stations of a country that the position index cannot place (shown at its capital). */
export function unlocatedCount(entry, index) {
  return entry.count > 0 ? Math.max(0, entry.count - (index.located[entry.code] || 0)) : 0;
}
