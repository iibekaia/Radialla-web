import test from 'node:test';
import assert from 'node:assert/strict';
import {
  STATIONS_PER_COUNTRY,
  fetchPageStations,
  pageStation,
  selectStations,
  stationPageSlug,
} from './seo-stations.mjs';

const row = (name, id, extra = {}) => ({
  stationuuid: id,
  name,
  countrycode: 'GE',
  country: 'Georgia',
  url_resolved: 'https://stream.example.ge/live',
  ...extra,
});
const ID = '9616a5b2-1c3d-4e5f-8a9b-0c1d2e3f4a5b';

test('station page slugs are the lowercase name and the start of the ID', () => {
  assert.equal(stationPageSlug('Hereti FM', ID), 'hereti-fm-9616a5b2');
  assert.equal(stationPageSlug('Radio Fortuna 105.5', ID), 'radio-fortuna-105-5-9616a5b2');
  assert.equal(
    stationPageSlug('რადიო აჭარა (Radio Adjara)', ID),
    'რადიო-აჭარა-radio-adjara-9616a5b2',
  );
  assert.equal(stationPageSlug('Радио Рекорд', ID), 'радио-рекорд-9616a5b2');
  assert.equal(stationPageSlug('***', ID), '');
  assert.equal(stationPageSlug('Hereti FM', 'short'), '');
});

test('a page station keeps the details a page shows and drops unsafe addresses', () => {
  const station = pageStation(
    row('Hereti FM 101.3', ID, {
      state: ' Kakheti ',
      tags: 'pop, news ,pop,,talk,rock,jazz,folk',
      languagecodes: 'ka,ru,Georgian',
      homepage: 'http://hereti.ge/',
      favicon: 'http://hereti.ge/logo.png',
    }),
  );
  // The station as the app lists it, for the site's own copy of the catalog.
  const { listing, ...page } = station;
  assert.equal(listing.id, ID);
  assert.equal(listing.streamUrl, 'https://stream.example.ge/live');
  assert.deepEqual(page, {
    id: ID,
    name: 'Hereti FM 101.3',
    slug: 'hereti-fm-101-3-9616a5b2',
    countryCode: 'GE',
    state: 'Kakheti',
    tags: ['pop', 'news', 'talk', 'rock', 'jazz'],
    languageCodes: ['ka', 'ru'],
    frequency: '101.3',
    homepage: 'http://hereti.ge/',
    // A page loads its logo over HTTPS only.
    logo: null,
  });
  assert.equal(pageStation(row('Hereti', ID, { homepage: 'javascript:alert(1)' })).homepage, null);
  assert.equal(
    pageStation(row('Hereti', ID, { favicon: 'https://user:pass@cdn.example/logo.png' })).logo,
    null,
  );
});

test('rows without a stream, a country or a real name get no page', () => {
  assert.equal(pageStation(row('Hereti', ID, { url_resolved: '', url: '' })), null);
  assert.equal(pageStation(row('Hereti', ID, { countrycode: '' })), null);
  for (const name of [
    'https://nue01-edge01.itdc.ge/fm-batumi-93.7/tracks-a1/mono.m3u8',
    'www.radio.ge',
    'stream.mp3',
  ])
    assert.equal(pageStation(row(name, ID)), null, name);
  assert.equal(pageStation(null), null);
});

test('selection keeps the most-listened station of each name up to the limit', () => {
  const rows = [
    row('Hereti FM', '11111111-0000-4000-8000-000000000000'),
    row('hereti  fm', '22222222-0000-4000-8000-000000000000'),
    row('www.bad.ge', '33333333-0000-4000-8000-000000000000'),
    row('Radio Ar Daidardo', '44444444-0000-4000-8000-000000000000'),
    row('Avtoradio', '55555555-0000-4000-8000-000000000000'),
  ];
  assert.deepEqual(
    selectStations(rows).map((s) => s.slug),
    ['hereti-fm-11111111', 'radio-ar-daidardo-44444444', 'avtoradio-55555555'],
  );
  assert.equal(selectStations(rows, 2).length, 2);
  assert.equal(STATIONS_PER_COUNTRY, 100);
});

test('countries are fetched a few at a time and returned in the given order', async () => {
  let active = 0;
  let most = 0;
  const codes = ['GE', 'AM', 'TR', 'UA', 'AZ'];
  const stations = await fetchPageStations(
    codes,
    async (url) => {
      active++;
      most = Math.max(most, active);
      const code = new URL(url).searchParams.get('countrycode');
      // Later countries answer first.
      await new Promise((resolve) => setTimeout(resolve, 5 * (codes.length - codes.indexOf(code))));
      active--;
      const id = `${String(codes.indexOf(code)).repeat(8)}-0000-4000-8000-000000000000`;
      return { ok: true, json: async () => [row(`Radio ${code}`, id, { countrycode: code })] };
    },
    2,
  );
  assert.deepEqual(
    stations.map((s) => s.countryCode),
    codes,
  );
  assert.equal(most, 2);
});

test('a stalled country is asked again after a pause', async () => {
  const waits = [];
  let calls = 0;
  const stations = await fetchPageStations(
    ['GE'],
    async () => {
      // Both Radio Browser addresses stall once.
      if (++calls <= 2) throw Error('timeout');
      return { ok: true, json: async () => [row('Hereti FM', ID)] };
    },
    6,
    { wait: async (ms) => waits.push(ms), onRetry: () => {} },
  );
  assert.deepEqual(
    stations.map((s) => s.name),
    ['Hereti FM'],
  );
  assert.deepEqual(waits, [5000]);
});

test('a country that still fails after every retry fails the whole selection', async () => {
  let calls = 0;
  await assert.rejects(
    fetchPageStations(
      ['GE'],
      async () => {
        calls++;
        throw Error('offline');
      },
      6,
      { wait: async () => {}, onRetry: () => {} },
    ),
    /offline/,
  );
  // Three attempts, each on both addresses.
  assert.equal(calls, 6);
});
