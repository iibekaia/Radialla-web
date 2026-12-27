import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { LANGUAGES } from '../localization/localization.mjs';
import {
  countryAddress,
  countryFromPath,
  countryPagePath,
  countrySlug,
  countryTitleKey,
  pageLinks,
  stationPagePath,
} from './country-page.mjs';

const countries = JSON.parse(
  await readFile(new URL('../../shared/data/countries.json', import.meta.url), 'utf8'),
);
const georgia = countries.find((c) => c.code === 'GE');

test('country slugs are lowercase ASCII words', () => {
  assert.equal(countrySlug('Georgia'), 'georgia');
  assert.equal(countrySlug('São Tomé and Príncipe'), 'sao-tome-and-principe');
  assert.equal(countrySlug('Cocos (Keeling) Islands'), 'cocos-keeling-islands');
  assert.equal(countrySlug("Côte d'Ivoire"), 'cote-divoire');
  assert.equal(countrySlug('Trinidad & Tobago'), 'trinidad-and-tobago');
  assert.equal(countrySlug(''), '');
  assert.equal(countrySlug(undefined), '');
});

test('every country has its own non-empty slug', () => {
  const slugs = countries.map((c) => countrySlug(c.name));
  assert.ok(slugs.every((slug) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)));
  assert.equal(new Set(slugs).size, countries.length);
});

test('country pages live below each language page, never below the root', () => {
  assert.equal(countryPagePath('/', 'ka', georgia), '/ka/radio/georgia/');
  assert.equal(countryPagePath('/', 'zh-Hans', georgia), '/zh-hans/radio/georgia/');
  assert.equal(countryPagePath('/app/', 'en', georgia), '/app/en/radio/georgia/');
  assert.equal(countryPagePath('/', null, georgia), null);
  assert.equal(countryPagePath('/', 'de', georgia), null);
  assert.equal(countryPagePath('/', 'en', null), null);
});

test('a country page address names its country in every language', () => {
  for (const country of countries)
    for (const { id } of LANGUAGES)
      assert.equal(
        countryFromPath(countryPagePath('/', id, country), '/', countries),
        country.code,
        `${id} ${country.code}`,
      );
  assert.equal(countryFromPath('/EN/radio/Georgia', '/', countries), 'GE');
  assert.equal(countryFromPath('/app/ru/radio/georgia/', '/app/', countries), 'GE');
});

test('other addresses name no country', () => {
  for (const path of [
    '/',
    '/en/',
    '/radio/georgia/',
    '/de/radio/georgia/',
    '/en/radio/',
    '/en/radio/atlantis/',
    '/en/station/georgia/',
    '/en/radio/georgia/hereti-fm-9616a5b2/extra/',
  ])
    assert.equal(countryFromPath(path, '/', countries), null, path);
});

test('station pages live below their country page and name that country', () => {
  const path = stationPagePath('/', 'ka', georgia, 'რადიო-აჭარა-9616a5b2');
  assert.equal(path, '/ka/radio/georgia/რადიო-აჭარა-9616a5b2/');
  assert.equal(countryFromPath(path, '/', countries), 'GE');
  assert.equal(countryFromPath(encodeURI(path), '/', countries), 'GE');
  assert.equal(stationPagePath('/', null, georgia, 'hereti-fm-9616a5b2'), null);
  assert.equal(stationPagePath('/', 'en', georgia, ''), null);
});

test('a chosen country moves a language page to its country page and back', () => {
  assert.equal(countryAddress('/en/', '/', georgia), '/en/radio/georgia/');
  assert.equal(countryAddress('/en/radio/armenia/', '/', georgia), '/en/radio/georgia/');
  assert.equal(countryAddress('/en/radio/armenia/lav-radio-1a2b3c4d/', '/', null), '/en/');
  assert.equal(countryAddress('/en/radio/georgia/', '/', null), '/en/');
  // The root page keeps its address: it has no country pages.
  assert.equal(countryAddress('/', '/', georgia), null);
});

test('only a language’s own country has a title of its own', () => {
  assert.equal(countryTitleKey('ka', 'GE'), 'seoLocalCountryTitle');
  assert.equal(countryTitleKey('ka', 'AM'), 'seoCountryTitle');
  assert.equal(countryTitleKey('ru', 'GE'), 'seoCountryTitle');
  assert.equal(countryTitleKey('en', 'GB'), 'seoCountryTitle');
});

test('language and country pages list the same versions the build writes', () => {
  const site = 'https://radialla.ge';
  const country = pageLinks(site, '/ka/radio/georgia/', '/', countries);
  assert.equal(country.canonical, 'https://radialla.ge/ka/radio/georgia/');
  assert.deepEqual(country.alternates.slice(0, 3), [
    { hreflang: 'x-default', href: 'https://radialla.ge/en/radio/georgia/' },
    { hreflang: 'en', href: 'https://radialla.ge/en/radio/georgia/' },
    { hreflang: 'ka', href: 'https://radialla.ge/ka/radio/georgia/' },
  ]);
  assert.equal(country.alternates.length, LANGUAGES.length + 1);
  assert.ok(
    country.alternates.some((a) => a.href === 'https://radialla.ge/zh-hans/radio/georgia/'),
  );
  const home = pageLinks(site, '/ru/', '/', countries);
  assert.equal(home.canonical, 'https://radialla.ge/ru/');
  assert.deepEqual(home.alternates[0], { hreflang: 'x-default', href: 'https://radialla.ge/en/' });
  assert.deepEqual(home.alternates[5], {
    hreflang: 'zh-Hans',
    href: 'https://radialla.ge/zh-hans/',
  });
  // The root shows the Georgian page, so that is its canonical address.
  assert.deepEqual(pageLinks(site, '/', '/', countries), {
    canonical: 'https://radialla.ge/ka/',
    alternates: [],
  });
  // Below a base path, and nothing for addresses that are not language or country pages.
  assert.equal(
    pageLinks(site, '/app/ru/', '/app/', countries).alternates[0].href,
    `${site}/app/en/`,
  );
  for (const path of ['/en/radio/georgia/hereti-fm-9616a5b2/', '/en/radio/narnia/', '/de/'])
    assert.equal(pageLinks(site, path, '/', countries), null, path);
});
