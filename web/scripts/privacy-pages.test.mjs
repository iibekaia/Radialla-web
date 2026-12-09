import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { LANGUAGES } from '../src/app/core/localization/localization.mjs';
import { privacyPolicyPath } from '../src/app/core/privacy/privacy-policy.mjs';
import { privacyPages } from './privacy-pages.mjs';
import { applySeo, seoHead, seoShell } from './seo-pages.mjs';
import { sitemapFiles } from './seo-sitemap.mjs';

test('direct policy URLs use Angular entry pages with existing locale titles and language alternates', async () => {
  const site = 'https://radialla.example';
  const pages = privacyPages(LANGUAGES, site);
  const template = (await readFile(new URL('../src/index.html', import.meta.url), 'utf8')).replace(
    '</body>',
    '<script src="main.js"></script></body>',
  );
  assert.equal(pages.length, LANGUAGES.length + 1);
  assert.equal(pages[0].path, 'privacy/');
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
  for (const { id } of LANGUAGES) {
    const page = pages.find((page) => page.language === id && page.hreflang === id);
    assert.equal(page.path, privacyPolicyPath(id));
    const head = seoHead(page, pages, dictionaries, site);
    const shell = seoShell(page, LANGUAGES, dictionaries, pages);
    const html = applySeo(template, { language: id, head, shell });
    assert.ok(html.includes(dictionaries[id].privacyTitle));
    assert.ok(html.includes(`<html lang="${id}">`));
    assert.ok(html.includes('<app-root>'));
    assert.ok(html.includes('src="main.js"'));
    assert.equal(page.alternates.length, LANGUAGES.length + 1);
    assert.ok(head.includes(`rel="canonical" href="${page.url}"`));
  }
  const files = sitemapFiles(pages);
  assert.equal(files[0].name, 'sitemap-pages.xml');
  assert.equal(files[0].pages.length, pages.length);
});
