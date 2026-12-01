export const FAVORITES_KEY = 'radialla.favorites';
export const FAVORITES_FILE = 'radialla-favorites.json';
export const MAX_IMPORT_BYTES = 1024 * 1024;
export const MAX_FAVORITE_IDS = 5000;
export const MAX_ID_LENGTH = 128;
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

/** A trimmed id accepted by import/export, or null. */
export function favoriteId(value) {
  if (typeof value !== 'string') return null;
  const id = value.trim();
  // Station ids are short opaque tokens; control characters are never part of one.
  return id && id.length <= MAX_ID_LENGTH && !/[\u0000-\u001f\u007f]/.test(id) ? id : null;
}

const byteLength = (text) => new TextEncoder().encode(text).length;
const invalid = { ok: false, reason: 'invalid' };
const tooLarge = { ok: false, reason: 'tooLarge' };

/**
 * Parse an exported favorites file (or a plain JSON array of id strings).
 * Only ids are returned: names, countries, stream URLs and any other fields are ignored.
 * A single malformed entry rejects the whole file instead of importing part of it.
 */
export function parseFavoritesImport(text) {
  if (typeof text !== 'string') return invalid;
  if (text.length > MAX_IMPORT_BYTES || byteLength(text) > MAX_IMPORT_BYTES) return tooLarge;
  let value;
  try {
    value = JSON.parse(text.replace(/^﻿/, ''));
  } catch {
    return invalid;
  }
  let entries;
  if (Array.isArray(value)) {
    if (!value.every((entry) => typeof entry === 'string')) return invalid;
    entries = value;
  } else if (
    value &&
    typeof value === 'object' &&
    value.app === 'radialla' &&
    value.version === 1 &&
    Array.isArray(value.favorites)
  ) {
    if (
      !value.favorites.every(
        (entry) =>
          entry &&
          typeof entry === 'object' &&
          !Array.isArray(entry) &&
          typeof entry.id === 'string',
      )
    )
      return invalid;
    entries = value.favorites.map((entry) => entry.id);
  } else return invalid;
  if (entries.length > MAX_FAVORITE_IDS) return tooLarge;
  const ids = entries.map(favoriteId);
  if (ids.includes(null)) return invalid;
  return { ok: true, ids: [...new Set(ids)] };
}

/** Append imported ids that are not saved yet; existing favorites and their order are kept. */
export function mergeFavoriteIds(existing, imported, max = MAX_FAVORITE_IDS) {
  const ids = [...existing];
  const known = new Set(existing);
  const added = [];
  for (const id of imported) {
    if (ids.length >= max) break;
    if (known.has(id)) continue;
    known.add(id);
    ids.push(id);
    added.push(id);
  }
  return { ids, added };
}

const hint = (value, length) =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, length) : undefined;

/** Export file contents. Station metadata is included only as human-readable hints. */
export function serializeFavorites(ids, stations = [], now = new Date()) {
  const metadata = new Map();
  for (const station of stations)
    for (const id of [station.id, ...(station.duplicateIds || [])])
      if (!metadata.has(id)) metadata.set(id, station);
  // Only ids the importer accepts are written, so every export can be imported again.
  const valid = [...new Set(ids.map(favoriteId).filter(Boolean))].slice(0, MAX_FAVORITE_IDS);
  const file = (withHints) => ({
    app: 'radialla',
    version: 1,
    exportedAt: now.toISOString(),
    favorites: valid.map((id) => {
      const station = withHints ? metadata.get(id) : undefined;
      if (!station) return { id };
      const name = hint(station.name, 120);
      const country = hint(station.country, 80);
      const countryCode = /^[A-Z]{2}$/.test(station.countryCode || '')
        ? station.countryCode
        : undefined;
      return {
        id,
        ...(name ? { name } : {}),
        ...(country ? { country } : {}),
        ...(countryCode ? { countryCode } : {}),
      };
    }),
  });
  const readable = JSON.stringify(file(true), null, 2) + '\n';
  return byteLength(readable) <= MAX_IMPORT_BYTES ? readable : JSON.stringify(file(false));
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
