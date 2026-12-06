import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  LANGUAGES,
  languageFromPath,
  languagePath,
  localizedHref,
  localizedPathname,
  resolveLanguage,
  translate,
  translateCountry,
} from './localization.mjs';
const dictionaries = Object.fromEntries(
  await Promise.all(
    LANGUAGES.map(async ({ id }) => [
      id,
      JSON.parse(await readFile(new URL(`./locales/${id}.json`, import.meta.url), 'utf8')),
    ]),
  ),
);
test('all eight app languages include every key and preserve placeholder counts', () => {
  assert.deepEqual(
    LANGUAGES.map((l) => l.id),
    ['en', 'ka', 'ru', 'uk', 'zh-Hans', 'ko', 'hy', 'tr'],
  );
  for (const [id, strings] of Object.entries(dictionaries)) {
    assert.deepEqual(Object.keys(strings).sort(), Object.keys(dictionaries.en).sort(), id);
    for (const [key, value] of Object.entries(strings)) {
      assert.equal(typeof value, 'string');
      assert.ok(value.trim(), `${id}: ${key}`);
      assert.equal(
        (value.match(/%@/g) || []).length,
        (dictionaries.en[key].match(/%@/g) || []).length,
        `${id}: ${key}`,
      );
    }
  }
});
test('manual choice wins; automatic detection follows country with English for unavailable or unsupported countries', () => {
  for (const [country, language] of Object.entries({
    GE: 'ka',
    RU: 'ru',
    UA: 'uk',
    CN: 'zh-Hans',
    KR: 'ko',
    AM: 'hy',
    TR: 'tr',
  })) {
    assert.equal(resolveLanguage('auto', country), language);
    assert.equal(resolveLanguage('en', country), 'en');
    assert.equal(resolveLanguage('ka', country), 'ka');
  }
  assert.equal(resolveLanguage('auto', ' ge '), 'ka');
  assert.equal(resolveLanguage('corrupt', 'TR'), 'tr');
  for (const country of ['FR', 'US', 'DE', 'bad_locale', 'toString', null, undefined])
    assert.equal(resolveLanguage('auto', country), 'en');
});
test('translation uses app placeholders, English fallback and preserves literal broadcaster text', () => {
  assert.equal(translate(dictionaries, 'ka', '%@ სადგური', ['12']), '12 სადგური');
  assert.equal(translate(dictionaries, 'tr', 'Language'), 'Dil');
  assert.equal(translate(dictionaries, 'unsupported', 'Language'), 'Language');
  assert.equal(translate(dictionaries, 'en', 'Artist - Song'), 'Artist - Song');
  assert.equal(translate(dictionaries, 'en', '%@ — ლოგო', ['Artist %@']), 'Artist %@ — logo');
});

const countryNames = Object.fromEntries(
  await Promise.all(
    LANGUAGES.map(async ({ id }) => [
      id,
      JSON.parse(await readFile(new URL(`./country-names/${id}.json`, import.meta.url), 'utf8')),
    ]),
  ),
);
const countries = JSON.parse(
  await readFile(new URL('../../shared/data/countries.json', import.meta.url), 'utf8'),
);
test('all 250 country labels are bundled for all eight languages without browser Intl dependencies', () => {
  const expectedGeorgia = {
    en: 'Georgia',
    ka: 'საქართველო',
    ru: 'Грузия',
    uk: 'Грузія',
    'zh-Hans': '格鲁吉亚',
    ko: '조지아',
    hy: 'Վրաստան',
    tr: 'Gürcistan',
  };
  for (const { id } of LANGUAGES) {
    assert.equal(Object.keys(countryNames[id]).length, countries.length);
    for (const { code, name } of countries) {
      const label = translateCountry(countryNames, id, code, name);
      assert.ok(label.trim(), `${id}: ${code}`);
      assert.notEqual(label, code, `${id}: ${code}`);
    }
    assert.equal(translateCountry(countryNames, id, 'GE', 'Georgia'), expectedGeorgia[id]);
  }
});
test('country translations normalize codes and safely fall back for unknown locales and stations without a code', () => {
  assert.equal(translateCountry(countryNames, 'ka', 'fr', 'France'), 'საფრანგეთი');
  assert.equal(translateCountry(countryNames, 'unsupported', 'GE', 'Fallback'), 'Georgia');
  assert.equal(translateCountry(countryNames, 'ka', undefined, 'Demo country'), 'Demo country');
  assert.equal(translateCountry(countryNames, 'ka', 'INVALID', 'Fallback'), 'Fallback');
});

test('language pages map their first path segment to an interface language', () => {
  assert.equal(languageFromPath('/ru/'), 'ru');
  assert.equal(languageFromPath('/ru'), 'ru');
  assert.equal(languageFromPath('/zh-hans/'), 'zh-Hans');
  assert.equal(languageFromPath('/ZH-HANS/'), 'zh-Hans');
  assert.equal(languageFromPath('/en/index.html'), 'en');
  assert.equal(languageFromPath('/'), null);
  assert.equal(languageFromPath('/de/'), null);
  assert.equal(languageFromPath('/russia/'), null);
  assert.equal(languageFromPath('/app/ka/', '/app/'), 'ka');
  assert.equal(languageFromPath('/ka/', '/app/'), null);
  assert.equal(languageFromPath(undefined), null);
});

test('language page paths round-trip and automatic language uses the base path', () => {
  for (const { id } of LANGUAGES) assert.equal(languageFromPath(languagePath('/', id)), id);
  assert.equal(languagePath('/', 'zh-Hans'), '/zh-hans/');
  assert.equal(languagePath('/app', 'tr'), '/app/tr/');
  assert.equal(languagePath('/', null), '/');
  assert.equal(languagePath('/', 'de'), '/');
});

test('localized addresses move to the language page and keep query and hash', () => {
  assert.equal(
    localizedHref('https://radialla.ge/?station=a%20b&name=Radio#map', '/', 'ru'),
    'https://radialla.ge/ru/?station=a%20b&name=Radio#map',
  );
  assert.equal(
    localizedHref('https://radialla.ge/ka/?station=x', '/', 'zh-Hans'),
    'https://radialla.ge/zh-hans/?station=x',
  );
  assert.equal(
    localizedHref('https://example.com/app/en/?station=x', '/app/', 'tr'),
    'https://example.com/app/tr/?station=x',
  );
  assert.equal(localizedHref('https://radialla.ge/ru/', '/', null), 'https://radialla.ge/');
});

test('another language keeps the page below the language segment', () => {
  assert.equal(
    localizedHref('https://radialla.ge/en/radio/georgia/?station=x', '/', 'ka'),
    'https://radialla.ge/ka/radio/georgia/?station=x',
  );
  assert.equal(
    localizedPathname('/app/zh-hans/radio/china/', '/app/', 'ko'),
    '/app/ko/radio/china/',
  );
  assert.equal(localizedPathname('/en', '/', 'tr'), '/tr/');
  // The root page has nothing below it; automatic language has no country pages.
  assert.equal(localizedPathname('/', '/', 'ru'), '/ru/');
  assert.equal(localizedPathname('/en/radio/georgia/', '/', null), '/');
});
