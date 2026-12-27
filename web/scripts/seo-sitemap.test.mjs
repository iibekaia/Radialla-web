import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { LANGUAGES } from '../src/app/core/localization/localization.mjs';
import { readCountryNames } from './country-names.mjs';
import { seoPages } from './seo-pages.mjs';
import {
  changeCounts,
  latest,
  pageChanges,
  pageFingerprint,
  readState,
  sitemapFiles,
  sitemapIndexXml,
  sitemapXml,
} from './seo-sitemap.mjs';

const json = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
const countryNames = await readCountryNames();
const countries = (await json('../src/app/shared/data/countries.json')).filter((c) =>
  ['GE', 'AM', 'TR'].includes(c.code),
);
const site = 'https://radialla.ge';
const station = (id, name, slug, countryCode) => ({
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
});
const stations = [
  station('9616a5b2', 'Hereti FM', 'hereti-fm-9616a5b2', 'GE'),
  station('44444444', 'რადიო აჭარა', 'რადიო-აჭარა-44444444', 'GE'),
  station('55555555', 'Lav Radio', 'lav-radio-55555555', 'AM'),
];
const [root, ...homes] = seoPages(LANGUAGES, site);
const pages = seoPages(LANGUAGES, site, countries, countryNames, stations);
const urls = (xml) => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);

test('a fingerprint changes with what a page says and nothing else', () => {
  const fingerprint = pageFingerprint('<title>Hereti FM</title>', '<main>Kakheti</main>');
  assert.match(fingerprint, /^[\w-]{16}$/);
  assert.equal(pageFingerprint('<title>Hereti FM</title>', '<main>Kakheti</main>'), fingerprint);
  assert.notEqual(pageFingerprint('<title>Hereti FM</title>', '<main>Tbilisi</main>'), fingerprint);
  assert.notEqual(pageFingerprint('ab', 'c'), pageFingerprint('a', 'bc'));
});

test('a page keeps its date until what it says changes', () => {
  const previous = {
    generated: '2026-12-01T10:00:00Z',
    pages: {
      'https://radialla.ge/en/': ['same', '2026-11-20T08:00:00Z'],
      'https://radialla.ge/ka/': ['old', '2026-11-20T08:00:00Z'],
      'https://radialla.ge/ru/': ['gone', '2026-11-20T08:00:00Z'],
    },
    removed: [],
  };
  const now = '2026-12-06T12:00:00Z';
  const state = pageChanges(
    new Map([
      ['https://radialla.ge/en/', 'same'],
      ['https://radialla.ge/ka/', 'new'],
      ['https://radialla.ge/tr/', 'first'],
    ]),
    previous,
    now,
  );
  assert.deepEqual(state, {
    generated: now,
    pages: {
      'https://radialla.ge/en/': ['same', '2026-11-20T08:00:00Z'],
      'https://radialla.ge/ka/': ['new', now],
      'https://radialla.ge/tr/': ['first', now],
    },
    removed: ['https://radialla.ge/ru/'],
  });
  assert.deepEqual(changeCounts(state, previous), { added: 1, changed: 1, removed: 1 });
});

test('without a usable previous record every page is new', () => {
  const fingerprints = new Map([['https://radialla.ge/en/', 'a']]);
  for (const previous of [null, 'x', { pages: {} }, { generated: 'x', pages: [] }]) {
    assert.equal(readState(previous), null);
    const state = pageChanges(fingerprints, previous, '2026-12-06T12:00:00Z');
    assert.deepEqual(state.pages, { 'https://radialla.ge/en/': ['a', '2026-12-06T12:00:00Z'] });
    assert.deepEqual(state.removed, []);
    assert.deepEqual(changeCounts(state, previous), { added: 1, changed: 0, removed: 0 });
  }
});

test('the sitemaps group home, country and each language’s station pages', () => {
  const files = sitemapFiles(pages);
  assert.deepEqual(
    files.map((file) => [file.name, file.pages.length]),
    [
      ['sitemap-pages.xml', homes.length],
      ['sitemap-countries.xml', countries.length * LANGUAGES.length],
      ['sitemap-stations-en.xml', 3],
      ['sitemap-stations-ka.xml', 2],
      ['sitemap-stations-hy.xml', 1],
    ],
  );
  assert.deepEqual(
    sitemapFiles(pages, 2)
      .filter((file) => file.name.startsWith('sitemap-stations-en'))
      .map((file) => [file.name, file.pages.length]),
    [
      ['sitemap-stations-en.xml', 2],
      ['sitemap-stations-en-2.xml', 1],
    ],
  );
  // The root's text has its canonical address on the Georgian page: only that one is listed.
  const listed = sitemapFiles(pages).flatMap((file) => file.pages);
  assert.equal(listed.length, pages.length - 1);
  assert.ok(!listed.some((page) => page.url === root.url));
});

test('a sitemap lists each page with its own date and all its language versions', () => {
  const dates = { 'https://radialla.ge/en/': '2026-11-20T08:00:00Z' };
  const xml = sitemapXml(homes, (page) => dates[page.url] || '2026-12-06T12:00:00Z');
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.deepEqual(
    urls(xml),
    homes.map((page) => page.url),
  );
  assert.equal(xml.match(/<xhtml:link /g).length, homes.length * (homes.length + 1));
  const entry = (url) => xml.split('<url>').find((part) => part.includes(`<loc>${url}</loc>`));
  assert.ok(entry('https://radialla.ge/en/').includes('<lastmod>2026-11-20T08:00:00Z</lastmod>'));
  assert.ok(entry('https://radialla.ge/ka/').includes('<lastmod>2026-12-06T12:00:00Z</lastmod>'));
});

test('a sitemap gives country and station pages their own alternates, percent-encoded', () => {
  const xml = sitemapXml(pages, () => '2026-12-06T12:00:00Z');
  const entry = (url) => xml.split('<url>').find((part) => part.includes(`<loc>${url}</loc>`));
  const turkey = entry('https://radialla.ge/hy/radio/turkiye/');
  assert.equal(turkey.match(/<xhtml:link /g).length, LANGUAGES.length + 1);
  assert.ok(turkey.includes('hreflang="x-default" href="https://radialla.ge/en/radio/turkiye/"'));
  const adjara = entry(
    `https://radialla.ge/ka/radio/georgia/${encodeURIComponent('რადიო-აჭარა-44444444')}/`,
  );
  assert.equal(adjara.match(/<xhtml:link /g).length, 3);
  assert.ok(!xml.includes('რადიო'));
});

test('the sitemap index lists each sitemap with its latest page date', () => {
  const dates = { 'https://radialla.ge/ka/': '2026-12-06T12:00:00Z' };
  const lastmodOf = (page) => dates[page.url] || '2026-11-20T08:00:00Z';
  assert.equal(latest(homes, lastmodOf), '2026-12-06T12:00:00Z');
  const files = sitemapFiles(pages).map((file) => ({
    ...file,
    lastmod: latest(file.pages, lastmodOf),
  }));
  const xml = sitemapIndexXml(files, site);
  assert.match(xml, /^<\?xml version="1.0" encoding="UTF-8"\?>\n<sitemapindex /);
  assert.deepEqual(
    urls(xml),
    files.map((file) => `${site}/${file.name}`),
  );
  assert.ok(
    xml.includes(
      '<loc>https://radialla.ge/sitemap-pages.xml</loc>\n    <lastmod>2026-12-06T12:00:00Z</lastmod>',
    ),
  );
  assert.ok(
    xml.includes(
      '<loc>https://radialla.ge/sitemap-countries.xml</loc>\n    <lastmod>2026-11-20T08:00:00Z</lastmod>',
    ),
  );
});
