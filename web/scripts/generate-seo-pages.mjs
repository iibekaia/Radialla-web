// Runs after `ng build`: writes per-language index pages and sitemap.xml into the build output.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { LANGUAGES } from '../src/app/core/localization/localization.mjs';
import { applySeo, seoHead, seoPages, seoShell, sitemapXml, SITE_URL } from './seo-pages.mjs';

const dist = new URL('../dist/web/browser/', import.meta.url);
const site = (process.env.SITE_URL || SITE_URL).replace(/\/$/, '');
const dictionaries = Object.fromEntries(
  await Promise.all(
    LANGUAGES.map(async ({ id }) => [
      id,
      JSON.parse(
        await readFile(
          new URL(`../src/app/core/localization/locales/${id}.json`, import.meta.url),
          'utf8',
        ),
      ),
    ]),
  ),
);
const template = await readFile(new URL('index.html', dist), 'utf8');
const pages = seoPages(LANGUAGES, site);
for (const page of pages) {
  const html = applySeo(template, {
    language: page.language,
    head: seoHead(page, pages, dictionaries, site),
    shell: seoShell(page, LANGUAGES, dictionaries),
  });
  const directory = new URL(page.path, dist);
  await mkdir(directory, { recursive: true });
  await writeFile(new URL('index.html', directory), html);
}
const lastmod = new Date().toISOString().slice(0, 10);
await writeFile(new URL('sitemap.xml', dist), sitemapXml(pages, lastmod));
console.log(`SEO: wrote ${pages.length} pages and sitemap.xml for ${site}`);
