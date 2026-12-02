import test from 'node:test';
import assert from 'node:assert/strict';
import {
  stationIdFromLink,
  stationLink,
  stationSlug,
  linkWithoutStation,
  shareStationLink,
  facebookShareLink,
  stationPreviewLink,
  xShareLink,
} from './station-link.mjs';
import { fetchRadioStation } from '../catalog/radio-browser.mjs';

const id = '12345678-1234-1234-1234-123456789abc';

test('Facebook sharing preserves the complete station link, including encoded station IDs', () => {
  const station = stationLink('https://example.com/radio/?language=ka#map', 'რადიო & სხვა');
  const facebook = new URL(facebookShareLink(station));
  assert.equal(facebook.origin, 'https://www.facebook.com');
  assert.equal(facebook.pathname, '/sharer/sharer.php');
  assert.equal(facebook.searchParams.get('u'), station);
  assert.equal(stationIdFromLink(facebook.searchParams.get('u')), 'რადიო & სხვა');
});

test('preview links use the configured server and the shown language', () => {
  const page = 'https://radialla.ge/ru/?station=old#map';
  assert.equal(
    stationPreviewLink('https://api.example.app', 'ru', id, 'Hereti FM', page),
    `https://api.example.app/s/ru/?station=${id}&name=Hereti-FM`,
  );
  assert.equal(
    stationPreviewLink('https://share.example/', 'zh-Hans', 'demo-1', null, page),
    'https://share.example/s/zh-hans/?station=demo-1',
  );
  // A same-origin API ("/") resolves against the current page.
  assert.equal(
    stationPreviewLink('/', 'ka', id, 'Radio', 'https://radialla-web.up.railway.app/en/'),
    `https://radialla-web.up.railway.app/s/ka/?station=${id}&name=Radio`,
  );
  for (const base of ['', '  ', null, undefined, 'javascript:alert(1)'])
    assert.equal(stationPreviewLink(base, 'ru', id, 'Radio', page), null, String(base));
});

test('X sharing attaches the complete station link and the station name as post text', () => {
  const station = stationLink('https://radialla.ge/ru/#map', 'რადიო & სხვა', 'Radio Fortuna');
  const x = new URL(xShareLink(station, ' Radio Fortuna & Co '));
  assert.equal(x.origin, 'https://x.com');
  assert.equal(x.pathname, '/intent/tweet');
  assert.equal(x.searchParams.get('url'), station);
  assert.equal(x.searchParams.get('text'), 'Radio Fortuna & Co');
  assert.equal(stationIdFromLink(x.searchParams.get('url')), 'რადიო & სხვა');
  assert.equal(new URL(xShareLink(station, '  ')).searchParams.has('text'), false);
});

test('station links round-trip IDs and preserve static hosting paths and other URL state', () => {
  for (const id of ['demo-1', 'ქართული / რადიო? &=#', '12345678-1234-1234-1234-123456789abc']) {
    const url = stationLink('https://example.com/radio/?language=ka&station=old#map', id);
    assert.equal(stationIdFromLink(url), id);
    assert.equal(new URL(url).pathname, '/radio/');
    assert.equal(new URL(url).searchParams.get('language'), 'ka');
    assert.equal(new URL(url).hash, '#map');
    assert.equal(new URL(url).searchParams.getAll('station').length, 1);
  }
  for (const url of [
    'broken',
    'https://example.com',
    'https://example.com/?station=',
    'https://example.com/?station=%20',
    `https://example.com/?station=${'x'.repeat(201)}`,
  ]) {
    assert.equal(stationIdFromLink(url), null);
  }
});

test('shared links end with the readable station name without affecting the station ID', () => {
  const url = new URL(
    stationLink(
      'https://radialla.ge/?station=old&name=Old-Radio&language=ka',
      id,
      'Radio Fortuna 105.5',
    ),
  );
  assert.equal(url.search, `?language=ka&station=${id}&name=Radio-Fortuna-105-5`);
  assert.equal(stationIdFromLink(url.href), id);
  // A station without a usable name drops the previous station's name.
  for (const name of [undefined, null, '', ' ~ ! ']) {
    const plain = new URL(stationLink('https://radialla.ge/?station=old&name=Old', id, name));
    assert.equal(plain.search, `?station=${id}`);
  }
  // Non-Latin names stay readable once decoded; the hash still comes after the query.
  const georgian = stationLink('https://radialla.ge/#map', id, 'რადიო „იმედი“');
  assert.equal(new URL(georgian).searchParams.get('name'), 'რადიო-იმედი');
  assert.equal(new URL(georgian).hash, '#map');
});

test('clearing a replaced shared station keeps the rest of the page address', () => {
  const shared = stationLink('https://radialla.ge/ka/?language=ka#map', id, 'Radio Fortuna');
  assert.equal(linkWithoutStation(shared), 'https://radialla.ge/ka/?language=ka#map');
  assert.equal(
    linkWithoutStation(`https://radialla.ge/?station=${id}&name=Radio`),
    'https://radialla.ge/',
  );
  assert.equal(stationIdFromLink(linkWithoutStation(shared)), null);
  assert.equal(linkWithoutStation('https://radialla.ge/ka/'), 'https://radialla.ge/ka/');
});

test('station slugs collapse punctuation and stay short without splitting characters', () => {
  assert.equal(stationSlug('  Radio   Tbilisi -- FM! '), 'Radio-Tbilisi-FM');
  assert.equal(stationSlug('Ｒａｄｉｏ １'), 'Radio-1');
  assert.equal(stationSlug('Radio & Rock / 24-7'), 'Radio-Rock-24-7');
  assert.equal(stationSlug('a'.repeat(59) + ' bcd'), 'a'.repeat(59));
  assert.equal(Array.from(stationSlug('🎵'.repeat(10) + 'რ'.repeat(100))).length, 60);
  assert.equal(stationSlug(undefined), '');
});

test('sharing uses the native share sheet, handles cancellation, and falls back to copy', async () => {
  const url = stationLink('https://example.com/', id);
  let copied;
  const clipboard = {
    writeText: async (text) => {
      copied = text;
    },
  };
  assert.equal(
    await shareStationLink(url, 'Radio', {
      share: async (data) => assert.deepEqual(data, { title: 'Radio', url }),
      clipboard,
    }),
    'shared',
  );
  assert.equal(copied, undefined);
  assert.equal(
    await shareStationLink(url, 'Radio', {
      share: async () => {
        throw new DOMException('Cancelled', 'AbortError');
      },
      clipboard,
    }),
    'cancelled',
  );
  assert.equal(copied, undefined);
  assert.equal(
    await shareStationLink(url, 'Radio', {
      share: async () => {
        throw Error('Unavailable');
      },
      clipboard,
    }),
    'copied',
  );
  assert.equal(copied, url);
  assert.equal(await shareStationLink(url, 'Radio', { clipboard }), 'copied');
  assert.equal(await shareStationLink(url, 'Radio', {}), 'manual');
  assert.equal(
    await shareStationLink(url, 'Radio', {
      clipboard: {
        writeText: async () => {
          throw Error('Permission denied');
        },
      },
    }),
    'manual',
  );
});

test('a shared live station can be resolved directly without loading its country or backend', async () => {
  const urls = [];
  const station = await fetchRadioStation(id, async (url) => {
    urls.push(new URL(url));
    return {
      ok: true,
      json: async () => [
        {
          stationuuid: id,
          name: 'Shared Radio',
          countrycode: 'GE',
          url_resolved: 'https://example.com/live',
        },
      ],
    };
  });
  assert.equal(urls.length, 1);
  assert.equal(urls[0].pathname, `/json/stations/byuuid/${id}`);
  assert.equal(station.id, id);
  assert.equal(station.streamUrl, 'https://example.com/live');
  assert.equal(station.countryCode, 'GE');
});

test('UUID lookup rejects arbitrary IDs, ignores unrelated rows, and retries another mirror', async () => {
  await fetchRadioStation('../../../../../server/invalid', () => assert.fail('Invalid ID fetched'));
  assert.equal(await fetchRadioStation(id, async () => ({ ok: true, json: async () => [] })), null);
  assert.equal(
    await fetchRadioStation(id, async () => ({
      ok: true,
      json: async () => [{ stationuuid: 'another', name: 'Wrong radio' }],
    })),
    null,
  );
  let requests = 0;
  const station = await fetchRadioStation(id, async () => {
    if (++requests === 1) throw Error('First mirror offline');
    return { ok: true, json: async () => [{ stationuuid: id, name: 'Radio' }] };
  });
  assert.equal(requests, 2);
  assert.equal(station.id, id);
  await assert.rejects(
    fetchRadioStation(id, async () => {
      throw Error('Offline');
    }),
    /Offline/,
  );
});
