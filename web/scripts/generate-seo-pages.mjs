// Runs after `ng build`: writes per-language, per-country and per-station index pages and
// sitemap.xml into the build output.
//
// Country counts and station lists come from Radio Browser. In CI a failed request fails the
// build, so a deployment never drops pages search engines already know; elsewhere the build
// warns and writes what it can. SEO_OFFLINE skips the requests.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { LANGUAGES } from '../src/app/core/localization/localization.mjs';
import { fetchCountryCounts } from '../src/app/core/catalog/radio-browser.mjs';
import {
  applySeo,
  pagesWithStations,
  seoHead,
  seoPages,
  seoShell,
  sitemapXml,
  SITE_URL,
} from './seo-pages.mjs';
import { fetchPageStations } from './seo-stations.mjs';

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
const countryNames = await json('../src/app/core/localization/country-names.json');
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

/** Country pages are only worth indexing where Radio Browser lists stations. */
const counts = await catalog('country counts', () => fetchCountryCounts(), null);
const countries = pagesWithStations(allCountries, counts);
if (!counts) console.warn(`SEO: writing all ${countries.length} country pages without counts`);
const stations = await catalog(
  'station lists',
  () => fetchPageStations(countries.map((c) => c.code)),
  [],
);

const template = await readFile(new URL('index.html', dist), 'utf8');
const pages = seoPages(LANGUAGES, site, countries, countryNames, stations);
for (const page of pages) {
  const html = applySeo(template, {
    language: page.language,
    head: seoHead(page, pages, dictionaries, site),
    shell: seoShell(page, LANGUAGES, dictionaries, pages),
  });
  const directory = new URL(page.path, dist);
  await mkdir(directory, { recursive: true });
  await writeFile(new URL('index.html', directory), html);
}
const lastmod = new Date().toISOString().slice(0, 10);
await writeFile(new URL('sitemap.xml', dist), sitemapXml(pages, lastmod));
const kinds = Object.groupBy(pages, (page) => page.kind);
console.log(
  `SEO: wrote ${pages.length} pages (${kinds.country?.length ?? 0} country, ` +
    `${kinds.station?.length ?? 0} station for ${stations.length} stations) and sitemap.xml for ${site}`,
);
