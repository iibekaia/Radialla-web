// Runs after `ng build`: writes per-language and per-country index pages and sitemap.xml into
// the build output.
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

const dist = new URL('../dist/web/browser/', import.meta.url);
const site = (process.env.SITE_URL || SITE_URL).replace(/\/$/, '');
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

/** Country pages are only worth indexing where Radio Browser lists stations. */
async function stationCounts() {
  if (process.env.SEO_OFFLINE) return null;
  try {
    return await fetchCountryCounts();
  } catch (error) {
    console.warn(`SEO: Radio Browser country counts unavailable (${error.message})`);
    return null;
  }
}
const counts = await stationCounts();
const countries = pagesWithStations(allCountries, counts);
if (!counts) console.warn(`SEO: writing all ${countries.length} country pages without counts`);

const template = await readFile(new URL('index.html', dist), 'utf8');
const pages = seoPages(LANGUAGES, site, countries, countryNames);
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
console.log(
  `SEO: wrote ${pages.length} pages (${countries.length} countries) and sitemap.xml for ${site}`,
);
