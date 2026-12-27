// Runs after `ng build`: writes per-language, per-country and per-station index pages, the
// 404 page, the sitemaps, the record of when each page last changed and the site's own copy of
// the station catalog into the build output.
//
// Country counts and station lists come from Radio Browser. In CI a failed request fails the
// build, so a deployment never drops pages search engines already know; elsewhere the build
// warns and writes what it can. SEO_OFFLINE skips the requests.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { LANGUAGES } from '../src/app/core/localization/localization.mjs';
import { fetchCountryCounts } from '../src/app/core/catalog/radio-browser.mjs';
import {
  applySeo,
  notFoundPage,
  pagesWithStations,
  seoGuide,
  seoHead,
  seoPages,
  seoShell,
  SITE_URL,
} from './seo-pages.mjs';
import {
  STATE_FILE,
  changeCounts,
  latest,
  pageChanges,
  pageFingerprint,
  readState,
  sitemapFiles,
  sitemapIndexXml,
  sitemapXml,
} from './seo-sitemap.mjs';
import { fetchPageStations } from './seo-stations.mjs';
import { staticCatalogFiles } from './static-catalog.mjs';
import { logRetry, retrying } from './retry.mjs';
import { readCountryNames } from './country-names.mjs';
import { privacyPages } from './privacy-pages.mjs';

const dist = new URL('../dist/web/browser/', import.meta.url);
const site = (process.env.SITE_URL || SITE_URL).replace(/\/$/, '');
const offline = Boolean(process.env.SEO_OFFLINE);
const strict = Boolean(process.env.CI) && !offline;
const json = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
const dictionaries = Object.fromEntries(
  await Promise.all(
    LANGUAGES.map(async ({ id }) => [
      id,
      await json(`../src/app/core/localization/locales/${id}.json`),
    ]),
  ),
);
const countryNames = await readCountryNames();
const allCountries = await json('../src/app/shared/data/countries.json');

async function catalog(what, request, fallback) {
  if (offline) return fallback;
  try {
    return await request();
  } catch (error) {
    if (strict) throw Error(`SEO: Radio Browser ${what} unavailable: ${error.message}`);
    console.warn(`SEO: Radio Browser ${what} unavailable (${error.message})`);
    return fallback;
  }
}

/**
 * The deployed site's record of when each page last changed. Without one (the first deployment,
 * or the site does not answer) every page counts as changed.
 */
async function previousState() {
  if (offline) return null;
  try {
    const response = await fetch(`${site}/${STATE_FILE}`, { signal: AbortSignal.timeout(30000) });
    if (response.status === 404) return null;
    if (!response.ok) throw Error(`HTTP ${response.status}`);
    return readState(await response.json());
  } catch (error) {
    console.warn(`SEO: no previous ${STATE_FILE} (${error.message}); every page counts as changed`);
    return null;
  }
}

/** Country pages are only worth indexing where Radio Browser lists stations. */
const counts = await catalog(
  'country counts',
  () => retrying(() => fetchCountryCounts(), { onRetry: logRetry('country counts') }),
  null,
);
const countries = pagesWithStations(allCountries, counts);
if (!counts) console.warn(`SEO: writing all ${countries.length} country pages without counts`);
const stations = await catalog(
  'station lists',
  () => fetchPageStations(countries.map((c) => c.code)),
  [],
);

const template = await readFile(new URL('index.html', dist), 'utf8');
const pages = [
  ...seoPages(LANGUAGES, site, countries, countryNames, stations),
  ...privacyPages(LANGUAGES, site),
];
const fingerprints = new Map();
for (const page of pages) {
  const head = seoHead(page, pages, dictionaries, site);
  const shell = seoShell(page, LANGUAGES, dictionaries, pages);
  const guide = seoGuide(page, LANGUAGES, dictionaries, pages);
  fingerprints.set(page.url, pageFingerprint(head, shell, guide));
  const html = applySeo(template, { language: page.language, head, shell, guide });
  const directory = new URL(page.path, dist);
  await mkdir(directory, { recursive: true });
  await writeFile(new URL('index.html', directory), html);
}
const notFound = notFoundPage();
await writeFile(
  new URL(notFound.path, dist),
  applySeo(template, {
    language: notFound.language,
    head: seoHead(notFound, pages, dictionaries, site),
    shell: seoShell(notFound, LANGUAGES, dictionaries, pages),
  }),
);

for (const [path, content] of staticCatalogFiles(counts, stations)) {
  const file = new URL(path, dist);
  await mkdir(new URL('./', file), { recursive: true });
  await writeFile(file, JSON.stringify(content));
}

const previous = await previousState();
const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
const state = pageChanges(fingerprints, previous, now);
const lastmodOf = (page) => state.pages[page.url][1];
const files = sitemapFiles(pages).map((file) => ({
  ...file,
  lastmod: latest(file.pages, lastmodOf),
}));
for (const file of files)
  await writeFile(new URL(file.name, dist), sitemapXml(file.pages, lastmodOf));
await writeFile(new URL('sitemap.xml', dist), sitemapIndexXml(files, site));
await writeFile(new URL(STATE_FILE, dist), JSON.stringify(state));

const kinds = Object.groupBy(pages, (page) => page.kind);
const { added, changed, removed } = changeCounts(state, previous);
console.log(
  `SEO: wrote ${pages.length} pages (${kinds.country?.length ?? 0} country, ` +
    `${kinds.station?.length ?? 0} station for ${stations.length} stations) and ` +
    `${files.length} sitemaps for ${site}; since the last deployment ${added} new, ` +
    `${changed} changed, ${removed} removed`,
);
