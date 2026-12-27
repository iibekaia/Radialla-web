import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { JSDOM } from 'jsdom';
import { LANGUAGES } from '../src/app/core/localization/localization.mjs';
import { pageLinks } from '../src/app/core/routing/country-page.mjs';
import { readCountryNames } from './country-names.mjs';
import {
  PREVIEW_IMAGE,
  applySeo,
  escapeHtml,
  notFoundPage,
  pagesWithStations,
  stationLanguages,
  seoGuide,
  seoHead,
  seoPages,
  seoShell,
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
    guide: seoGuide(page, LANGUAGES, dictionaries),
  });
}

test('one root plus a lowercase path per interface language', () => {
  assert.deepEqual(
    pages.map((p) => [p.path, p.hreflang, p.language]),
    [
      ['', null, 'ka'],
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
  // What people search for comes first, the site's name last.
  assert.ok(html.includes(`<title>${dictionaries.ru.seoTitle} · Radialla</title>`));
  assert.ok(html.includes('<link rel="canonical" href="https://radialla.ge/ru/">'));
  for (const p of pages.filter((p) => p.hreflang))
    assert.ok(html.includes(`<link rel="alternate" hreflang="${p.hreflang}" href="${p.url}">`));
  assert.ok(
    html.includes('<link rel="alternate" hreflang="x-default" href="https://radialla.ge/en/">'),
  );
  assert.ok(html.includes('<meta property="og:locale" content="ru_RU">'));
  assert.ok(html.includes('<meta name="robots" content="index, follow, max-image-preview:large">'));
});

test('the root repeats the Georgian page, which is its canonical address', () => {
  const html = render(pages[0]);
  assert.match(html, /<html lang="ka"/);
  assert.ok(html.includes('<link rel="canonical" href="https://radialla.ge/ka/">'));
  assert.ok(html.includes('<meta property="og:url" content="https://radialla.ge/ka/">'));
  assert.ok(!html.includes('rel="alternate"'));
  assert.ok(html.includes(dictionaries.ka.seoDescription));
});

test('a page keeps its text and links once the app has replaced its loading screen', () => {
  for (const { id: language } of LANGUAGES) {
    const dom = new JSDOM(render(pages.find((p) => p.hreflang === language)), {
      runScripts: 'dangerously',
    });
    try {
      const { document } = dom.window;
      // What Angular does when it starts: everything inside app-root goes.
      document.querySelector('app-root').replaceChildren();
      const guide = document.getElementById('page-guide');
      assert.equal(guide.getAttribute('lang'), language);
      assert.equal(guide.getAttribute('aria-label'), dictionaries[language].seoTitle);
      assert.ok(guide.textContent.includes(dictionaries[language].seoDescription));
      assert.ok(guide.textContent.includes(dictionaries[language].seoAbout));
      assert.deepEqual(
        [...guide.querySelectorAll('a[hreflang]')].map((a) => a.getAttribute('href')),
        LANGUAGES.map(({ id }) => `${id.toLowerCase()}/`),
      );
      assert.equal(guide.closest('noscript'), null);
    } finally {
      dom.window.close();
    }
  }
});

test('a station name with replacement patterns is written as it is', () => {
  const html = applySeo(template, { language: 'en', head: '', shell: "<p>Ca$h $& $' FM</p>" });
  assert.ok(html.includes("<app-root><p>Ca$h $& $' FM</p></app-root>"));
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
    assert.equal(document.querySelector('noscript h1')?.textContent, dictionaries.en.seoTitle);
    const guide = document.getElementById('page-guide');
    assert.equal(guide.querySelectorAll('nav a').length, LANGUAGES.length);
    assert.ok(guide.textContent.includes(dictionaries.en.seoDescription));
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
    guide: seoGuide(page, LANGUAGES, dictionaries),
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

const countryNames = await readCountryNames();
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
    guide: seoGuide(page, LANGUAGES, dictionaries, withCountries),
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
      [...dom.window.document.querySelectorAll('#page-guide nav a')].map((a) =>
        a.getAttribute('href'),
      ),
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

const station = (id, name, slug, countryCode, extra = {}) => ({
  id: `${id}-0000-4000-8000-000000000000`,
  name,
  slug,
  countryCode,
  state: '',
  tags: [],
  languageCodes: [],
  frequency: '',
  homepage: null,
  logo: null,
  ...extra,
});
const hereti = station('9616a5b2', 'Hereti FM', 'hereti-fm-9616a5b2', 'GE', {
  state: 'Kakheti',
  tags: ['pop', 'news'],
  languageCodes: ['ka'],
  frequency: '101.3',
  homepage: 'https://hereti.ge/?a=1&b=2',
  logo: 'https://hereti.ge/logo.png',
});
const adjara = station('44444444', 'რადიო აჭარა', 'რადიო-აჭარა-44444444', 'GE');
const lav = station('55555555', 'Lav Radio', 'lav-radio-55555555', 'AM');
const nowhere = station('66666666', 'Radio Nowhere', 'radio-nowhere-66666666', 'ZZ');
const withStations = seoPages(LANGUAGES, site, someCountries, countryNames, [
  hereti,
  adjara,
  lav,
  nowhere,
]);
const stationPage = (s, language) =>
  withStations.find((p) => p.kind === 'station' && p.station === s && p.language === language);
function renderWithStations(page) {
  return applySeo(template, {
    language: page.language,
    head: seoHead(page, withStations, dictionaries, site),
    shell: seoShell(page, LANGUAGES, dictionaries, withStations),
    guide: seoGuide(page, LANGUAGES, dictionaries, withStations),
  });
}
const noscriptOf = (html) => new JSDOM(html).window.document.querySelector('noscript');
const guideOf = (html) => new JSDOM(html).window.document.getElementById('page-guide');

test('a station gets pages in English and its country’s app language', () => {
  assert.deepEqual(stationLanguages(LANGUAGES, 'GE'), ['en', 'ka']);
  assert.deepEqual(stationLanguages(LANGUAGES, 'AM'), ['en', 'hy']);
  assert.deepEqual(stationLanguages(LANGUAGES, 'TR'), ['en', 'tr']);
  assert.deepEqual(stationLanguages(LANGUAGES, 'US'), ['en']);
});

test('station pages follow the country pages, below their country, only where it has pages', () => {
  const stations = withStations.filter((p) => p.kind === 'station');
  assert.equal(withStations.length, withCountries.length + stations.length);
  assert.deepEqual(
    stations.map((p) => p.path),
    [
      'en/radio/georgia/hereti-fm-9616a5b2/',
      'ka/radio/georgia/hereti-fm-9616a5b2/',
      'en/radio/georgia/რადიო-აჭარა-44444444/',
      'ka/radio/georgia/რადიო-აჭარა-44444444/',
      'en/radio/armenia/lav-radio-55555555/',
      'hy/radio/armenia/lav-radio-55555555/',
    ],
  );
  // Addresses are percent-encoded; relative links keep the readable path.
  assert.equal(
    stationPage(adjara, 'ka').url,
    `https://radialla.ge/ka/radio/georgia/${encodeURIComponent('რადიო-აჭარა-44444444')}/`,
  );
  assert.deepEqual(
    stationPage(hereti, 'ka').alternates.map((p) => [p.hreflang, p.url]),
    [
      ['x-default', 'https://radialla.ge/en/radio/georgia/hereti-fm-9616a5b2/'],
      ['en', 'https://radialla.ge/en/radio/georgia/hereti-fm-9616a5b2/'],
      ['ka', 'https://radialla.ge/ka/radio/georgia/hereti-fm-9616a5b2/'],
    ],
  );
});

test('every language has station page strings with name and country placeholders', () => {
  for (const { id } of LANGUAGES)
    for (const [key, count] of [
      ['seoStationTitle', 2],
      ['seoStationDescription', 2],
      ['seoStationsIn', 1],
      ['seoStationWebsite', 0],
    ]) {
      assert.ok(dictionaries[id][key]?.trim(), `${id} ${key}`);
      assert.equal((dictionaries[id][key].match(/%@/g) || []).length, count, `${id} ${key}`);
    }
});

test('a station page names the station, tells the app its ID and is a radio station preview', () => {
  const page = stationPage(hereti, 'ka');
  const html = renderWithStations(page);
  const title = dictionaries.ka.seoStationTitle
    .replace('%@', 'Hereti FM')
    .replace('%@', countryNames.ka.GE);
  assert.match(html, /<html lang="ka"/);
  assert.ok(html.includes(`<title>${escapeHtml(title)} · Radialla</title>`));
  assert.ok(html.includes(`<meta name="radialla-station" content="${hereti.id}">`));
  assert.ok(html.includes('<meta property="og:type" content="music.radio_station">'));
  assert.ok(
    html.includes(
      '<link rel="canonical" href="https://radialla.ge/ka/radio/georgia/hereti-fm-9616a5b2/">',
    ),
  );
  assert.equal(html.match(/<link rel="alternate"/g).length, 3);
  // Applying the tags again replaces the station ID rather than adding a second one.
  const options = {
    language: page.language,
    head: seoHead(page, withStations, dictionaries, site),
    shell: seoShell(page, LANGUAGES, dictionaries, withStations),
    guide: seoGuide(page, LANGUAGES, dictionaries, withStations),
  };
  assert.equal(applySeo(html, options), html);
  assert.ok(!renderWithStations(countryPage('GE', 'ka')).includes('radialla-station'));
});

test('a station page describes the station as a broadcast service inside a breadcrumb', () => {
  const page = stationPage(hereti, 'en');
  const json = renderWithStations(page).match(
    /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
  )[1];
  const data = JSON.parse(json);
  assert.deepEqual(
    data['@graph'].map((node) => node['@type']),
    ['WebSite', 'Organization', 'ItemPage', 'RadioBroadcastService', 'BreadcrumbList'],
  );
  const [, , item, service, trail] = data['@graph'];
  assert.deepEqual(item.about, { '@id': `${page.url}#station` });
  assert.deepEqual(service, {
    '@type': 'RadioBroadcastService',
    '@id': `${page.url}#station`,
    name: 'Hereti FM',
    broadcastDisplayName: 'Hereti FM',
    url: page.url,
    areaServed: { '@type': 'Country', name: countryNames.en.GE },
    broadcastFrequency: '101.3 FM',
    inLanguage: ['ka'],
    category: ['pop', 'news'],
    logo: 'https://hereti.ge/logo.png',
    sameAs: 'https://hereti.ge/?a=1&b=2',
  });
  assert.deepEqual(
    trail.itemListElement.map((entry) => [entry.position, entry.name, entry.item]),
    [
      [1, 'Radialla', 'https://radialla.ge/en/'],
      [2, countryNames.en.GE, 'https://radialla.ge/en/radio/georgia/'],
      [3, 'Hereti FM', page.url],
    ],
  );
  // A station without optional facts claims none of them.
  const plain = JSON.parse(
    renderWithStations(stationPage(lav, 'hy')).match(
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
    )[1],
  )['@graph'][3];
  for (const key of ['broadcastFrequency', 'inLanguage', 'category', 'logo', 'sameAs'])
    assert.equal(plain[key], undefined, key);
});

test('a station page shows its facts and links its country’s stations', () => {
  const html = renderWithStations(stationPage(hereti, 'ka'));
  assert.equal(noscriptOf(html).querySelector('h1').textContent, 'Hereti FM');
  const content = guideOf(html);
  const facts = content.querySelectorAll('p')[1];
  assert.equal(facts.textContent, `Kakheti, ${countryNames.ka.GE} · 101.3 FM · pop, news`);
  assert.equal(facts.querySelector('a').getAttribute('href'), 'ka/radio/georgia/');
  const website = content.querySelector('a[rel="nofollow noopener"]');
  assert.equal(website.getAttribute('href'), 'https://hereti.ge/?a=1&b=2');
  assert.equal(website.textContent, dictionaries.ka.seoStationWebsite);
  assert.deepEqual(
    [...content.querySelectorAll('nav[aria-label] a')].map((a) => a.getAttribute('href')),
    ['en/radio/georgia/hereti-fm-9616a5b2/', 'ka/radio/georgia/hereti-fm-9616a5b2/'],
  );
  // Its country's other stations, never itself.
  assert.deepEqual(
    [...content.querySelectorAll('nav[aria-labelledby="seo-stations"] a')].map((a) => [
      a.textContent,
      a.getAttribute('href'),
    ]),
    [['რადიო აჭარა', 'ka/radio/georgia/რადიო-აჭარა-44444444/']],
  );
});

test('a country page links its station pages, in its language or else in English', () => {
  const links = (code, language) =>
    [
      ...guideOf(renderWithStations(countryPage(code, language))).querySelectorAll(
        'nav[aria-labelledby="seo-stations"] a',
      ),
    ].map((a) => [a.getAttribute('href'), a.getAttribute('hreflang')]);
  // By name in the page's language: Georgian sorts its own letters first.
  assert.deepEqual(links('GE', 'ka'), [
    ['ka/radio/georgia/რადიო-აჭარა-44444444/', null],
    ['ka/radio/georgia/hereti-fm-9616a5b2/', null],
  ]);
  assert.deepEqual(links('GE', 'ru'), [
    ['en/radio/georgia/hereti-fm-9616a5b2/', 'en'],
    ['en/radio/georgia/რადიო-აჭარა-44444444/', 'en'],
  ]);
  assert.deepEqual(links('TR', 'tr'), []);
  assert.equal(
    guideOf(renderWithStations(countryPage('GE', 'en'))).querySelector('#seo-stations').textContent,
    dictionaries.en.seoStationsIn.replace('%@', countryNames.en.GE),
  );
});

test('a home page links the country its language is from and its stations', () => {
  const home = (language) =>
    guideOf(renderWithStations(withStations.find((p) => p.hreflang === language)));
  const links = [...home('ka').querySelectorAll('nav[aria-labelledby="seo-stations"] a')];
  assert.deepEqual(
    links.map((a) => a.getAttribute('href')),
    [
      'ka/radio/georgia/',
      'ka/radio/georgia/რადიო-აჭარა-44444444/',
      'ka/radio/georgia/hereti-fm-9616a5b2/',
    ],
  );
  // English is no single country's; Turkey has no stations here.
  assert.equal(home('en').querySelector('#seo-stations'), null);
  assert.equal(home('tr').querySelector('#seo-stations'), null);
});

test('a language’s own country has a title in the words people there search with', () => {
  const title = (code, language) => {
    const html = renderWithCountries(countryPage(code, language));
    return html.match(/<title>([^<]*)<\/title>/)[1];
  };
  assert.equal(title('GE', 'ka'), `${dictionaries.ka.seoLocalCountryTitle} · Radialla`);
  assert.equal(title('AM', 'hy'), `${dictionaries.hy.seoLocalCountryTitle} · Radialla`);
  assert.equal(
    title('AM', 'ka'),
    `${dictionaries.ka.seoCountryTitle.replace('%@', countryNames.ka.AM)} · Radialla`,
  );
});

test('station links go by name, so a change in popularity does not change the pages', () => {
  const many = Array.from({ length: 25 }, (_, i) => {
    const n = String(i + 1).padStart(2, '0');
    return station(`000000${n}`, `Station ${n}`, `station-${n}-000000${n}`, 'GE');
  });
  const shell = (stations, slug) => {
    const all = seoPages(LANGUAGES, site, someCountries, countryNames, stations);
    const page = all.find((p) =>
      slug
        ? p.station?.slug === slug && p.language === 'en'
        : p.kind === 'country' && p.country.code === 'GE' && p.language === 'en',
    );
    return seoGuide(page, LANGUAGES, dictionaries, all);
  };
  const names = (html) =>
    [...guideOf(html).querySelectorAll('nav[aria-labelledby="seo-stations"] a')].map((a) =>
      Number(a.textContent.slice(-2)),
    );
  const reversed = [...many].reverse();
  const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  // A country page lists all its stations by name, whatever order Radio Browser gave them in.
  assert.deepEqual(names(shell(reversed)), range(1, 25));
  assert.equal(shell(reversed), shell(many));
  // A station page links the 20 after it by name, wrapping round, never itself.
  const tenth = shell(reversed, 'station-10-00000010');
  assert.deepEqual(names(tenth), [...range(1, 5), ...range(11, 25)]);
  assert.equal(tenth, shell(many, 'station-10-00000010'));
  assert.deepEqual(names(shell(many, 'station-25-00000025')), range(1, 20));
});

test('the 404 page is not indexed, links every language and country, and keeps the app', () => {
  const html = renderWithCountries(notFoundPage());
  const dom = new JSDOM(html, {
    url: 'https://radialla.ge/en/radio/georgia/gone-12345678/',
    runScripts: 'dangerously',
    beforeParse(window) {
      window.localStorage.setItem('radialla.language', 'ka');
    },
  });
  const { document } = dom.window;
  try {
    assert.equal(document.title, `${dictionaries.en.seoNotFoundTitle} · Radialla`);
    assert.equal(document.documentElement.lang, 'en');
    assert.equal(document.querySelector('meta[name="robots"]').content, 'noindex, follow');
    for (const selector of [
      'link[rel="canonical"]',
      'link[rel="alternate"]',
      'meta[property="og:url"]',
      'script[type="application/ld+json"]',
    ])
      assert.equal(document.querySelector(selector), null, selector);
    // A returning visitor's loading screen is in their language, and the app still starts.
    assert.equal(document.querySelector('.app-loading p').getAttribute('lang'), 'ka');
    assert.ok(document.querySelector('app-root > .app-loading'));
  } finally {
    dom.window.close();
  }
  assert.equal(guideOf(html), null);
  const content = noscriptOf(html);
  assert.equal(content.querySelector('h1').textContent, dictionaries.en.seoNotFoundTitle);
  assert.deepEqual(
    [...content.querySelectorAll('nav[aria-label] a')].map((a) => a.getAttribute('href')),
    LANGUAGES.map(({ id }) => `${id.toLowerCase()}/`),
  );
  assert.deepEqual(
    [...content.querySelectorAll('nav[aria-labelledby="seo-countries"] a')]
      .map((a) => a.getAttribute('href'))
      .sort(),
    withCountries
      .filter((p) => p.kind === 'country' && p.language === 'en')
      .map((p) => p.path)
      .sort(),
  );
});

test('the app moves to the same canonical address and versions the build wrote', () => {
  for (const page of withCountries) {
    assert.deepEqual(
      pageLinks(site, `/${page.path}`, '/', allCountries),
      {
        canonical: page.canonical || page.url,
        alternates: page.alternates.map((p) => ({ hreflang: p.hreflang, href: p.url })),
      },
      page.path,
    );
  }
});
