import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { LANGUAGES } from '../src/app/core/localization/localization.mjs';
import {
  PREVIEW_IMAGE,
  applySeo,
  escapeHtml,
  pagesWithStations,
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

const countryNames = JSON.parse(
  await readFile(
    new URL('../src/app/core/localization/country-names.json', import.meta.url),
    'utf8',
  ),
);
const allCountries = JSON.parse(
  await readFile(new URL('../src/app/shared/data/countries.json', import.meta.url), 'utf8'),
);
const someCountries = allCountries.filter((c) => ['GE', 'AM', 'TR'].includes(c.code));
const withCountries = seoPages(LANGUAGES, site, someCountries, countryNames);
const countryPage = (code, language) =>
  withCountries.find(
    (p) => p.kind === 'country' && p.country.code === code && p.language === language,
  );
function renderWithCountries(page) {
  return applySeo(template, {
    language: page.language,
    head: seoHead(page, withCountries, dictionaries, site),
    shell: seoShell(page, LANGUAGES, dictionaries, withCountries),
  });
}

test('only countries with stations get pages, unless the counts are unavailable', () => {
  const counts = [
    { code: 'GE', count: 40 },
    { code: 'AM', count: 0 },
  ];
  assert.deepEqual(
    pagesWithStations(someCountries, counts).map((c) => c.code),
    ['GE'],
  );
  assert.equal(pagesWithStations(someCountries, null), someCountries);
  assert.equal(pagesWithStations(someCountries, []), someCountries);
});

test('every language page is followed by one page per language and country', () => {
  assert.equal(withCountries.length, pages.length + someCountries.length * LANGUAGES.length);
  assert.deepEqual(
    withCountries.slice(0, pages.length).map((p) => p.url),
    pages.map((p) => p.url),
  );
  const georgia = countryPage('GE', 'ka');
  assert.equal(georgia.path, 'ka/radio/georgia/');
  assert.equal(georgia.url, 'https://radialla.ge/ka/radio/georgia/');
  assert.equal(georgia.country.name, countryNames.ka.GE);
  assert.equal(countryPage('GE', 'zh-Hans').path, 'zh-hans/radio/georgia/');
  // A country's alternates are its own language versions, with English as x-default.
  assert.deepEqual(
    georgia.alternates.map((p) => [p.hreflang, p.url]),
    [
      ['x-default', 'https://radialla.ge/en/radio/georgia/'],
      ...LANGUAGES.map(({ id }) => [id, `https://radialla.ge/${id.toLowerCase()}/radio/georgia/`]),
    ],
  );
});

test('every language has country page strings with one country placeholder', () => {
  for (const { id } of LANGUAGES)
    for (const key of ['seoCountryTitle', 'seoCountryDescription', 'seoCountries']) {
      assert.ok(dictionaries[id][key]?.trim(), `${id} ${key}`);
      const placeholders = (dictionaries[id][key].match(/%@/g) || []).length;
      assert.equal(placeholders, key === 'seoCountries' ? 0 : 1, `${id} ${key}`);
    }
  for (const page of withCountries.filter((p) => p.kind === 'country')) {
    const description = dictionaries[page.language].seoCountryDescription.replace(
      '%@',
      page.country.name,
    );
    assert.ok(description.length <= 170, `${page.url} description too long`);
  }
});

test('a country page is self-canonical in its language with its own title', () => {
  const page = countryPage('GE', 'ru');
  const html = renderWithCountries(page);
  const name = countryNames.ru.GE;
  const heading = dictionaries.ru.seoCountryTitle.replace('%@', name);
  assert.match(html, /<html lang="ru"/);
  assert.ok(html.includes(`<title>${escapeHtml(heading)} · Radialla</title>`));
  assert.ok(html.includes('<link rel="canonical" href="https://radialla.ge/ru/radio/georgia/">'));
  assert.ok(
    html.includes(
      `<meta name="description" content="${escapeHtml(dictionaries.ru.seoCountryDescription.replace('%@', name))}">`,
    ),
  );
  assert.ok(
    html.includes('<meta property="og:url" content="https://radialla.ge/ru/radio/georgia/">'),
  );
  // Alternates name the same country in other languages, never the home pages.
  assert.equal(html.match(/<link rel="alternate"/g).length, LANGUAGES.length + 1);
  assert.ok(
    html.includes(
      '<link rel="alternate" hreflang="x-default" href="https://radialla.ge/en/radio/georgia/">',
    ),
  );
  assert.ok(!html.includes('<link rel="alternate" hreflang="en" href="https://radialla.ge/en/">'));
});

test('a country page describes itself as a collection inside a breadcrumb', () => {
  const page = countryPage('AM', 'tr');
  const html = renderWithCountries(page);
  const data = JSON.parse(
    html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1],
  );
  const [website, , collection, breadcrumb] = data['@graph'];
  assert.deepEqual(
    data['@graph'].map((node) => node['@type']),
    ['WebSite', 'Organization', 'CollectionPage', 'BreadcrumbList'],
  );
  // The site's languages come from the language pages only.
  assert.deepEqual(
    website.inLanguage,
    LANGUAGES.map((l) => l.id),
  );
  assert.equal(collection.url, 'https://radialla.ge/tr/radio/armenia/');
  assert.deepEqual(collection.about, { '@type': 'Country', name: countryNames.tr.AM });
  assert.deepEqual(
    breadcrumb.itemListElement.map((item) => [item.position, item.name, item.item]),
    [
      [1, 'Radialla', 'https://radialla.ge/tr/'],
      [2, countryNames.tr.AM, 'https://radialla.ge/tr/radio/armenia/'],
    ],
  );
});

test('without JavaScript a country page links home and to its other languages', () => {
  const dom = new JSDOM(renderWithCountries(countryPage('GE', 'en')));
  try {
    // Without scripting, noscript content is parsed as elements.
    const content = dom.window.document.querySelector('noscript');
    assert.equal(
      content.querySelector('h1').textContent,
      dictionaries.en.seoCountryTitle.replace('%@', countryNames.en.GE),
    );
    assert.equal(content.querySelector('p a').getAttribute('href'), 'en/');
    assert.deepEqual(
      [...content.querySelectorAll('nav a')].map((a) => a.getAttribute('href')),
      LANGUAGES.map(({ id }) => `${id.toLowerCase()}/radio/georgia/`),
    );
  } finally {
    dom.window.close();
  }
});

test('without JavaScript a home page lists its language’s country pages by name', () => {
  for (const page of [withCountries[0], withCountries.find((p) => p.hreflang === 'en')]) {
    const dom = new JSDOM(renderWithCountries(page));
    try {
      // Without scripting, noscript content is parsed as elements.
      const content = dom.window.document.querySelector('noscript');
      assert.equal(
        content.querySelector('h2').textContent,
        dictionaries[page.language].seoCountries,
      );
      const links = [...content.querySelectorAll('nav[aria-labelledby] a')];
      const expected = someCountries
        .map((c) => ({
          name: countryNames[page.language][c.code],
          path: countryPage(c.code, page.language).path,
        }))
        .sort((a, b) => a.name.localeCompare(b.name, page.language));
      assert.deepEqual(
        links.map((a) => [a.textContent, a.getAttribute('href')]),
        expected.map((c) => [c.name, c.path]),
      );
    } finally {
      dom.window.close();
    }
  }
});

test('the sitemap gives each country page its own language alternates', () => {
  const xml = sitemapXml(withCountries, '2026-12-06');
  assert.equal(xml.match(/<url>/g).length, withCountries.length);
  const entry = xml
    .split('<url>')
    .find((part) => part.includes('<loc>https://radialla.ge/hy/radio/turkiye/</loc>'));
  assert.equal(entry.match(/<xhtml:link /g).length, LANGUAGES.length + 1);
  assert.ok(entry.includes('hreflang="x-default" href="https://radialla.ge/en/radio/turkiye/"'));
});

test('the sitemap lists every page with all hreflang alternates', () => {
  const xml = sitemapXml(pages, '2026-12-02');
  assert.equal(xml.match(/<url>/g).length, pages.length);
  assert.equal(xml.match(/<xhtml:link /g).length, pages.length * pages.length);
  assert.ok(xml.includes('<loc>https://radialla.ge/zh-hans/</loc>'));
  assert.ok(xml.includes('<lastmod>2026-12-02</lastmod>'));
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
});
