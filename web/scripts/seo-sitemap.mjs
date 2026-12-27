/**
 * Sitemaps for the build-time SEO pages, and the record of when each page last changed.
 *
 * sitemap.xml is an index of smaller sitemaps: the home pages, the country pages, and the
 * station pages of each language, so Search Console reports each group on its own.
 *
 * A page's <lastmod> is the time of the deployment that last changed what it says, not of the
 * latest build. The build publishes sitemap-state.json, {"generated": time, "pages": {url:
 * [fingerprint, lastmod]}, "removed": [url]}, and the next build reads the deployed copy:
 * a page whose fingerprint is unchanged keeps its lastmod. The pages whose lastmod equals
 * "generated", and the "removed" ones, are what changed in this deployment (see the IndexNow
 * step in .github/workflows/web.yml).
 */
import { createHash } from 'node:crypto';

export const STATE_FILE = 'sitemap-state.json';
/** The most URLs the sitemap protocol allows in one file. */
export const SITEMAP_LIMIT = 50000;

/** What a page says: the tags and text the build wrote for it, without the app's assets. */
export function pageFingerprint(...parts) {
  const hash = createHash('sha256');
  for (const part of parts) hash.update(String(part)).update('\0');
  return hash.digest('base64url').slice(0, 16);
}

/** The previous deployment's record, or null when there is none or it is not one. */
export function readState(value) {
  const valid =
    value &&
    typeof value === 'object' &&
    typeof value.generated === 'string' &&
    value.pages &&
    typeof value.pages === 'object' &&
    !Array.isArray(value.pages);
  return valid ? value : null;
}

/**
 * When each page last changed. `fingerprints` maps this build's URLs to their fingerprints; a
 * page the previous deployment had with the same fingerprint keeps its date, a new or changed
 * page gets `now`. Pages the previous deployment had and this build has not are `removed`.
 */
export function pageChanges(fingerprints, previous, now) {
  const before = readState(previous)?.pages || {};
  const pages = {};
  for (const [url, fingerprint] of fingerprints) {
    const [oldFingerprint, lastmod] = Array.isArray(before[url]) ? before[url] : [];
    const kept = oldFingerprint === fingerprint && typeof lastmod === 'string';
    pages[url] = [fingerprint, kept ? lastmod : now];
  }
  const removed = Object.keys(before).filter((url) => !fingerprints.has(url));
  return { generated: now, pages, removed };
}

/** How many pages are new, changed and removed since the previous deployment. */
export function changeCounts(state, previous) {
  const before = readState(previous)?.pages || {};
  const counts = { added: 0, changed: 0, removed: state.removed.length };
  for (const [url, [, lastmod]] of Object.entries(state.pages)) {
    if (lastmod !== state.generated) continue;
    if (before[url]) counts.changed++;
    else counts.added++;
  }
  return counts;
}

/**
 * The sitemap files: home pages, country pages, then station pages by language, each split
 * where it would pass the protocol's limit (sitemap-stations-en.xml, sitemap-stations-en-2.xml).
 * A page whose text has its canonical address elsewhere (the root) is not listed.
 */
export function sitemapFiles(pages, limit = SITEMAP_LIMIT) {
  const groups = new Map();
  for (const page of pages) {
    if (page.canonical && page.canonical !== page.url) continue;
    const name =
      page.kind === 'station'
        ? `sitemap-stations-${page.language.toLowerCase()}`
        : page.kind === 'country'
          ? 'sitemap-countries'
          : 'sitemap-pages';
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push(page);
  }
  return [...groups].flatMap(([name, group]) => {
    const files = [];
    for (let start = 0; start < group.length; start += limit) {
      const part = start / limit + 1;
      files.push({
        name: `${name}${part > 1 ? `-${part}` : ''}.xml`,
        pages: group.slice(start, start + limit),
      });
    }
    return files;
  });
}

/** The latest of the files' pages' dates. */
export function latest(pages, lastmodOf) {
  return pages.map(lastmodOf).reduce((a, b) => (b > a ? b : a), '');
}

export function sitemapXml(pages, lastmodOf) {
  const alternates = (page) =>
    (page.alternates || [])
      .map((p) => `    <xhtml:link rel="alternate" hreflang="${p.hreflang}" href="${p.url}"/>`)
      .join('\n');
  const urls = pages
    .map((p) => {
      const lastmod = lastmodOf(p);
      return [
        '  <url>',
        `    <loc>${p.url}</loc>`,
        lastmod && `    <lastmod>${lastmod}</lastmod>`,
        alternates(p),
        '  </url>',
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls}
</urlset>
`;
}

export function sitemapIndexXml(files, site) {
  const entries = files
    .map((file) =>
      [
        '  <sitemap>',
        `    <loc>${site}/${file.name}</loc>`,
        file.lastmod && `    <lastmod>${file.lastmod}</lastmod>`,
        '  </sitemap>',
      ]
        .filter(Boolean)
        .join('\n'),
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</sitemapindex>
`;
}
