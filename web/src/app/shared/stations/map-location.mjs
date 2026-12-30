import { outsideCountry } from './country-area.mjs';
import { stationInArea } from './station-area.mjs';

/** Country lookups by code and name, built once per country list (it runs for every station). */
const lookups = new WeakMap();
function findCountry(countries, station) {
  let lookup = lookups.get(countries);
  if (!lookup) {
    lookup = { codes: new Map(), names: new Map() };
    // First match wins, as with Array.prototype.find.
    for (const country of countries) {
      if (!lookup.codes.has(country.code)) lookup.codes.set(country.code, country);
      if (!lookup.names.has(country.name)) lookup.names.set(country.name, country);
    }
    lookups.set(countries, lookup);
  }
  return station.countryCode
    ? lookup.codes.get(station.countryCode.toUpperCase())
    : lookup.names.get(station.country);
}

/**
 * Display-only placement: never store capital placements as broadcaster coordinates.
 * Coordinates outside the station's own country are a mistake, so the country wins.
 */
export function mapLocation(station, countries) {
  const country = findCountry(countries, station);
  if (
    Number.isFinite(station.latitude) &&
    Number.isFinite(station.longitude) &&
    Math.abs(station.latitude) <= 85 &&
    Math.abs(station.longitude) <= 180 &&
    !outsideCountry(station.latitude, station.longitude, country?.code)
  )
    return { latitude: station.latitude, longitude: station.longitude, approximate: false };
  if (!country) return null;
  const capital = country.capital;
  if (
    capital &&
    Number.isFinite(capital.latitude) &&
    Number.isFinite(capital.longitude) &&
    Math.abs(capital.latitude) <= 85 &&
    Math.abs(capital.longitude) <= 180
  )
    return {
      latitude: capital.latitude,
      longitude: capital.longitude,
      approximate: true,
      capital: capital.name,
    };
  // Uninhabited territories without a capital retain an approximate area marker.
  const [west, south, east, north] = country.bounds;
  const center = { latitude: country.latitude, longitude: country.longitude };
  // Some reference centers fall outside the country's focus bounds (or the map's poles).
  if (stationInArea(center, { west, south, east, north })) return { ...center, approximate: true };
  const span = (((east - west) % 360) + 360) % 360 || 360;
  const longitude = ((((west + span / 2 + 180) % 360) + 360) % 360) - 180;
  const latitude = (Math.max(-85, south) + Math.min(85, north)) / 2;
  return { latitude, longitude, approximate: true };
}
