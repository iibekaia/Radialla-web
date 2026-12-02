import { validCatalogIndex } from './viewport-catalog.mjs';
import { validStationCatalog } from './live-catalog.mjs';

/** Older catalogs remain usable offline, but only the current format can be fresh. */
export function restoreCatalogSnapshot(value) {
  const stations = Array.isArray(value) ? value : value?.stations;
  if (!validStationCatalog(stations)) return null;
  const current = value?.version === 3;
  const metadata =
    current &&
    value.countries &&
    typeof value.countries === 'object' &&
    !Array.isArray(value.countries)
      ? value.countries
      : {};
  const countries = Object.fromEntries(
    Object.entries(metadata).filter(
      ([key, time]) => /^[A-Z]{2}:(?:[0-9]+|unknown)$/.test(key) && Number.isFinite(time),
    ),
  );
  return {
    version: 3,
    stations,
    countries,
    index: current && validCatalogIndex(value.index) ? value.index : null,
  };
}

const encoder = new TextEncoder();
const byteLength = (value) => encoder.encode(JSON.stringify(value)).length;
/** Catalog stations are immutable objects shared between saves, so each is measured once. */
const stationSizes = new WeakMap();
function stationSize(station) {
  let size = stationSizes.get(station);
  if (size === undefined) stationSizes.set(station, (size = byteLength(station)));
  return size;
}

/** Bound localStorage usage; retain favorite metadata and the most recently loaded countries. */
export function compactCatalogSnapshot(snapshot, pinnedIds = [], maxBytes = 3_000_000) {
  const pinned = new Set(pinnedIds);
  const stations = new Map();
  const countries = {};
  const size = (station) => stationSize(station);
  const codesByName = new Map((snapshot.index?.countries || []).map((c) => [c.name, c.code]));
  let bytes = byteLength(snapshot.index) + 1024;
  const add = (station, force = false) => {
    if (stations.has(station.id)) return;
    const cost = size(station) + 1;
    if (force || bytes + cost <= maxBytes) {
      stations.set(station.id, station);
      bytes += cost;
    }
  };
  for (const station of snapshot.stations)
    if (pinned.has(station.id) || station.duplicateIds?.some((id) => pinned.has(id)))
      add(station, true);
  const groups = new Map();
  for (const station of snapshot.stations) {
    const code = station.countryCode || codesByName.get(station.country);
    const group = groups.get(code) || [];
    group.push(station);
    groups.set(code, group);
  }
  const retained = new Set();
  for (const [key, timestamp] of Object.entries(snapshot.countries).sort((a, b) => b[1] - a[1])) {
    const code = key.slice(0, 2);
    if (retained.has(code)) continue;
    const group = groups.get(code) || [];
    const cost =
      group.reduce((n, s) => n + (stations.has(s.id) ? 0 : size(s) + 1), 0) + key.length + 32;
    if (bytes + cost > maxBytes) continue;
    for (const station of group) add(station);
    countries[key] = timestamp;
    retained.add(code);
    bytes += key.length + 32;
  }
  // Legacy cached stations can still provide an offline catalog after migration.
  for (const station of snapshot.stations) add(station);
  return { version: 3, stations: [...stations.values()], countries, index: snapshot.index };
}
