/** A point this close to a country's box (in degrees) still counts, for coarse coastlines. */
const NEAR_DEGREES = 1;
/** A station this close to the point identifies the side of an overlapping border. */
const NEAR_STATION_KM = 50;
const KM_PER_DEGREE = 111.2;

/**
 * Finds the country around a located point from the bundled country boxes, so GPS coordinates
 * never leave the browser. Boxes overlap near borders; the tie is settled by the IP-detected
 * country, then the country of the nearest known station, then the smallest box (which also
 * keeps enclaves such as San Marino). The returned bounds frame that country's mainland, or the
 * part that holds the point when it lies elsewhere (Alaska, French Guiana).
 */
export function locationCountry(point, countries, regions, { hint = null, stations = [] } = {}) {
  const { latitude, longitude } = point || {};
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  const scale = Math.cos((latitude * Math.PI) / 180);
  const candidates = [];
  for (const country of countries) {
    for (const box of regions[country.code] || [country.bounds]) {
      const [west, south, east, north] = box;
      const distance = Math.hypot(
        Math.max(west - longitude, 0, longitude - east) * scale,
        Math.max(south - latitude, 0, latitude - north),
      );
      if (distance <= NEAR_DEGREES)
        candidates.push({ country, box, distance, area: (east - west) * (north - south) });
    }
  }
  const inside = candidates.filter((c) => c.distance === 0);
  const pool = (inside.length ? inside : candidates).sort(
    (a, b) => a.distance - b.distance || a.area - b.area,
  );
  if (!pool.length) return null;
  const codes = new Set(pool.map((c) => c.country.code));
  const code =
    (hint && codes.has(hint) && hint) ||
    nearestStationCountry(point, stations, codes, scale) ||
    pool[0].country.code;
  const { country, box } = pool.find((c) => c.country.code === code);
  const bounds = country.bounds;
  // Countries crossing the antimeridian (Russia, Fiji) list the whole world as their bounds.
  const mainland = bounds[2] - bounds[0] < 180 && boundsContain(bounds, point);
  return { code, bounds: mainland ? bounds : box };
}

/** True when a point lies inside a [west, south, east, north] box. */
export function boundsContain(bounds, point) {
  const [west, south, east, north] = bounds;
  return (
    point.latitude >= south &&
    point.latitude <= north &&
    point.longitude >= west &&
    point.longitude <= east
  );
}

function nearestStationCountry(point, stations, codes, scale) {
  let best = null,
    bestDistance = NEAR_STATION_KM;
  for (const station of stations) {
    const code = station.countryCode?.toUpperCase();
    if (!code || !codes.has(code)) continue;
    if (!Number.isFinite(station.latitude) || !Number.isFinite(station.longitude)) continue;
    const distance =
      KM_PER_DEGREE *
      Math.hypot((station.longitude - point.longitude) * scale, station.latitude - point.latitude);
    if (distance <= bestDistance) {
      best = code;
      bestDistance = distance;
    }
  }
  return best;
}
