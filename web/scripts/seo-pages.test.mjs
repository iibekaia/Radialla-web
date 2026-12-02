import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { LANGUAGES } from '../src/app/core/localization/localization.mjs';
import {
  PREVIEW_IMAGE,
  applySeo,
  escapeHtml,
  seoHead,
  seoPages,
  seoShell,
  sitemapXml,
} from './seo-pages.mjs';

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
const site = 'https://radialla.ge';
const pages = seoPages(LANGUAGES, site);
const template = `<!doctype html>
<html lang="ka" data-beasties-container>
  <head>
    <meta charset="utf-8">
    <title>Radialla</title>
    <base href="/">
    <meta name="theme-color" content="#0d0e0f">
    <meta name="description" content="old">
    <meta property="og:title" content="old">
  </head>
  <body>
    <app-root></app-root>
  </body>
</html>`;
function render(page) {
  return applySeo(template, {
    language: page.language,
    head: seoHead(page, pages, dictionaries, site),
    shell: seoShell(page, LANGUAGES, dictionaries),
  });
}

test('one x-default root plus a lowercase path per interface language', () => {
  assert.deepEqual(
    pages.map((p) => [p.path, p.hreflang, p.language]),
    [
      ['', 'x-default', 'ka'],
      ['en/', 'en', 'en'],
      ['ka/', 'ka', 'ka'],
      ['ru/', 'ru', 'ru'],
      ['uk/', 'uk', 'uk'],
      ['zh-hans/', 'zh-Hans', 'zh-Hans'],
      ['ko/', 'ko', 'ko'],
      ['hy/', 'hy', 'hy'],
      ['tr/', 'tr', 'tr'],
    ],
  );
  assert.ok(pages.every((p) => p.url.startsWith(`${site}/`) && p.url.endsWith('/')));
});

test('every language has a non-empty SEO title and description', () => {
  for (const { id } of LANGUAGES) {
    assert.ok(dictionaries[id].seoTitle?.trim(), id);
    assert.ok(dictionaries[id].seoDescription?.trim(), id);
    assert.ok(dictionaries[id].seoDescription.length <= 170, `${id} description too long`);
  }
});

test('a language page is self-canonical, lists every alternate and replaces old tags', () => {
  const page = pages.find((p) => p.language === 'ru');
  const html = render(page);
  assert.match(html, /<html lang="ru" data-beasties-container>/);
  assert.equal(html.match(/<title>/g).length, 1);
  assert.equal(html.match(/<meta name="description"/g).length, 1);
  assert.equal(html.match(/<meta property="og:title"/g).length, 1);
  assert.ok(!html.includes('content="old"'));
  assert.ok(html.includes(`<title>Radialla · ${dictionaries.ru.seoTitle}</title>`));
  assert.ok(html.includes('<link rel="canonical" href="https://radialla.ge/ru/">'));
  for (const p of pages)
    assert.ok(html.includes(`<link rel="alternate" hreflang="${p.hreflang}" href="${p.url}">`));
  assert.ok(html.includes('<meta property="og:locale" content="ru_RU">'));
  assert.ok(html.includes('<meta name="robots" content="index, follow, max-image-preview:large">'));
});

test('the root is the canonical x-default page with Georgian content', () => {
  const html = render(pages[0]);
  assert.match(html, /<html lang="ka"/);
  assert.ok(html.includes('<link rel="canonical" href="https://radialla.ge/">'));
  assert.ok(html.includes(dictionaries.ka.seoDescription));
});

test('crawlable text and language links live inside app-root', () => {
  const html = render(pages.find((p) => p.language === 'en'));
  const root = html.match(/<app-root>([\s\S]*)<\/app-root>/)[1];
  assert.ok(root.includes(`<h1>Radialla · ${dictionaries.en.seoTitle}</h1>`));
  assert.ok(root.includes(dictionaries.en.seoDescription));
  for (const { id } of LANGUAGES)
    assert.ok(root.includes(`href="${id.toLowerCase()}/" hreflang="${id}"`), id);
});

test('with JavaScript enabled the initial page shows a loader without flashing the article', () => {
  const dom = new JSDOM(render(pages[1]), { runScripts: 'dangerously' });
  try {
    const document = dom.window.document;
    assert.equal(document.querySelector('.app-loading')?.getAttribute('role'), 'status');
    assert.equal(
      document.querySelector('.app-loading p')?.textContent,
      dictionaries.en['ვამზადებთ რუკას'],
    );
    assert.equal(document.querySelector('.seo-shell'), null);
    assert.equal(document.querySelector('h1'), null);
    // Angular owns app-root: replacing its children removes the loader too.
    document.querySelector('app-root').replaceChildren(document.createElement('app-station-map'));
    assert.equal(document.querySelector('.app-loading'), null);
  } finally {
    dom.window.close();
  }
});

function loaderWith(page, stored) {
  const dom = new JSDOM(render(page), {
    url: page.url,
    runScripts: 'dangerously',
    beforeParse(window) {
      for (const [key, value] of Object.entries(stored)) window.localStorage.setItem(key, value);
    },
  });
  try {
    const loader = dom.window.document.querySelector('.app-loading p');
    return { text: loader.textContent, lang: loader.getAttribute('lang') };
  } finally {
    dom.window.close();
  }
}

test('the root loading screen follows the saved or last shown language', () => {
  const root = pages[0];
  const loading = (id) => dictionaries[id]['ვამზადებთ რუკას'];
  assert.deepEqual(loaderWith(root, { 'radialla.language': 'ru' }), {
    text: loading('ru'),
    lang: 'ru',
  });
  // Automatic language: the one the root page showed last time.
  assert.deepEqual(
    loaderWith(root, { 'radialla.language': 'auto', 'radialla.displayedLanguage': 'tr' }),
    { text: loading('tr'), lang: 'tr' },
  );
  // A saved choice wins over the last shown language (e.g. stored before this was remembered).
  assert.deepEqual(
    loaderWith(root, { 'radialla.language': 'zh-Hans', 'radialla.displayedLanguage': 'en' }),
    { text: loading('zh-Hans'), lang: 'zh-Hans' },
  );
  // First visits and unknown values keep the prebuilt Georgian text.
  for (const stored of [
    {},
    { 'radialla.language': 'auto' },
    { 'radialla.language': 'constructor', 'radialla.displayedLanguage': '__proto__' },
    { 'radialla.displayedLanguage': 'xx' },
  ])
    assert.deepEqual(loaderWith(root, stored), { text: loading('ka'), lang: null });
});

test('language pages keep their own loading language because their path wins', () => {
  const english = pages.find((p) => p.language === 'en');
  assert.ok(!render(english).includes('localStorage'));
  assert.equal(
    loaderWith(english, { 'radialla.language': 'ru' }).text,
    dictionaries.en['ვამზადებთ რუკას'],
  );
});

test('without JavaScript the description and language links remain visible instead of a spinner', () => {
  const dom = new JSDOM(render(pages[1]));
  try {
    const document = dom.window.document;
    assert.equal(
      dom.window.getComputedStyle(document.querySelector('.app-loading')).display,
      'none',
    );
    assert.equal(
      document.querySelector('noscript h1')?.textContent,
      `Radialla · ${dictionaries.en.seoTitle}`,
    );
    assert.equal(document.querySelectorAll('noscript nav a').length, LANGUAGES.length);
    assert.ok(
      document.querySelector('.seo-shell').textContent.includes(dictionaries.en.seoDescription),
    );
  } finally {
    dom.window.close();
  }
});

test('link previews use a wide image whose real size matches its tags', async () => {
  const html = render(pages.find((p) => p.language === 'ru'));
  const image = `${site}${PREVIEW_IMAGE.path}`;
  assert.ok(html.includes(`<meta property="og:image" content="${image}">`));
  assert.ok(html.includes(`<meta name="twitter:image" content="${image}">`));
  assert.ok(html.includes('<meta name="twitter:card" content="summary_large_image">'));
  assert.ok(html.includes(`<meta property="og:image:width" content="${PREVIEW_IMAGE.width}">`));
  assert.ok(html.includes(`<meta property="og:image:height" content="${PREVIEW_IMAGE.height}">`));
  // PNG signature, then the IHDR chunk with big-endian width and height.
  const png = await readFile(new URL(`../public${PREVIEW_IMAGE.path}`, import.meta.url));
  assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a');
  assert.equal(png.toString('ascii', 12, 16), 'IHDR');
  assert.deepEqual(
    [png.readUInt32BE(16), png.readUInt32BE(20)],
    [PREVIEW_IMAGE.width, PREVIEW_IMAGE.height],
  );
});

test('structured data is valid JSON and cannot close its script element', () => {
  const html = render(pages[1]);
  const json = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1];
  const data = JSON.parse(json);
  const types = data['@graph'].map((node) => node['@type']);
  assert.deepEqual(types, ['WebSite', 'Organization', 'WebApplication']);
  assert.equal(data['@graph'][2].url, 'https://radialla.ge/en/');
  assert.ok(!json.includes('<'));
});

test('applying SEO twice gives the same page', () => {
  const page = pages.find((p) => p.language === 'tr');
  const options = {
    language: page.language,
    head: seoHead(page, pages, dictionaries, site),
    shell: seoShell(page, LANGUAGES, dictionaries),
  };
  const once = applySeo(template, options);
  assert.equal(applySeo(once, options), once);
});

test('a template without the expected anchors fails loudly', () => {
  const options = { language: 'en', head: '', shell: '' };
  assert.throws(() => applySeo('<html><head></head><body><app-root></app-root></body>', options));
  assert.throws(() => applySeo('<html><head><meta name="theme-color"></head></html>', options));
});

test('HTML escaping covers attribute and text contexts', () => {
  assert.equal(
    escapeHtml(`<a href="x">'&'</a>`),
    '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
  );
});

test('the sitemap lists every page with all hreflang alternates', () => {
  const xml = sitemapXml(pages, '2026-12-02');
  assert.equal(xml.match(/<url>/g).length, pages.length);
  assert.equal(xml.match(/<xhtml:link /g).length, pages.length * pages.length);
  assert.ok(xml.includes('<loc>https://radialla.ge/zh-hans/</loc>'));
  assert.ok(xml.includes('<lastmod>2026-12-02</lastmod>'));
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
});
