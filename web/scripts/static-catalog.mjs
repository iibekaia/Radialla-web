/**
 * The site's own copy of the catalog: each country's station count and its most-listened
 * stations, as files the app reads when Radio Browser does not answer. Search engines always
 * need them: Radio Browser's robots.txt turns every crawler away, and a page that lists no
 * stations is not worth indexing.
 */
import { STATIC_COUNTS_FILE, staticStationsFile } from '../src/app/core/catalog/static-catalog.mjs';

/** The files to write, by path. `stations` are station page records (seo-stations.mjs). */
export function staticCatalogFiles(counts, stations) {
  const files = new Map();
  if (counts?.length) files.set(STATIC_COUNTS_FILE, counts);
  for (const { countryCode, listing } of stations) {
    const file = staticStationsFile(countryCode);
    if (!files.has(file)) files.set(file, []);
    files.get(file).push(listing);
  }
  return files;
}
