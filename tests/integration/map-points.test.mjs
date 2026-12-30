import test from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import {
  createMapPointsIndex,
  encodeMapPoints,
  fetchGeoStations,
} from '../../server/catalog/map-points.mjs';
import { createApp } from '../../server/app.mjs';
import { clusterPoints } from '../../web/src/app/features/map/point-clusters.mjs';
import { decodeMapPoints, unlocatedCount } from '../../web/src/app/core/catalog/map-points.mjs';

const row = (id, countrycode, geo_lat, geo_long) => ({
  stationuuid: id,
  countrycode,
  geo_lat,
  geo_long,
});

test('encoding merges stations in one place and drops unusable positions', () => {
  const payload = encodeMapPoints(
    [
      row('a', 'US', 38.9072, -77.0369),
      row('b', 'US', 38.9068, -77.0371),
      row('b', 'US', 38.9068, -77.0371),
      row('c', 'GE', 41.7151, 44.8271),
      row('d', 'ge', 42.27, 42.7),
      row('e', 'US', 89, 0),
      row('f', 'US', null, 10),
      row('g', '', 10, 10),
      row('h', 'DE', 52.52, 200),
    ],
    Date.UTC(2026, 11, 1),
  );
  assert.equal(payload.version, 1);
  assert.equal(payload.generatedAt, '2026-12-01T00:00:00.000Z');
  assert.deepEqual(payload.countries, ['GE', 'US']);
  assert.deepEqual(payload.points, [3891, -7704, 1, 2, 4172, 4483, 0, 1, 4227, 4270, 0, 1]);
  const decoded = decodeMapPoints(JSON.parse(JSON.stringify(payload)));
  assert.deepEqual(decoded.located, { US: 2, GE: 2 });
  assert.deepEqual(decoded.points[0], {
    latitude: 38.91,
    longitude: -77.04,
    countryCode: 'US',
    count: 2,
  });
});

test('decoding rejects malformed indexes and counts unlocated stations per country', () => {
  const valid = { version: 1, generatedAt: '2026-12-01T00:00:00Z', countries: ['US'] };
  assert.equal(decodeMapPoints(null), null);
  assert.equal(decodeMapPoints({ ...valid, version: 2, points: [] }), null);
  assert.equal(decodeMapPoints({ ...valid, points: [1, 2, 0] }), null);
  assert.equal(decodeMapPoints({ ...valid, points: [9000, 0, 0, 1] }), null);
  assert.equal(decodeMapPoints({ ...valid, points: [0, 0, 1, 1] }), null);
  assert.equal(decodeMapPoints({ ...valid, points: [0, 0, 0, 0] }), null);
  assert.equal(decodeMapPoints({ ...valid, countries: ['usa'], points: [] }), null);
  const index = decodeMapPoints({ ...valid, points: [3891, -7704, 0, 7] });
  assert.equal(unlocatedCount({ code: 'US', count: 10 }, index), 3);
  // Counts and positions refresh separately; never show a negative remainder.
  assert.equal(unlocatedCount({ code: 'US', count: 5 }, index), 0);
  assert.equal(unlocatedCount({ code: 'GE', count: 4 }, index), 4);
  assert.equal(unlocatedCount({ code: 'GE', count: -1 }, index), 0);
});

test('positions outside their country count as unlocated stations of that country', () => {
  const payload = encodeMapPoints([
    row('a', 'NE', 13.51, 2.11),
    row('b', 'NE', 61.87, 130.94),
    row('c', 'RU', 62.03, 129.73),
  ]);
  const index = decodeMapPoints(payload);
  assert.deepEqual(index.located, { NE: 1, RU: 1 });
  assert.equal(index.points.length, 2);
  assert.equal(unlocatedCount({ code: 'NE', count: 2 }, index), 1);
});

test('geo stations are paged with mirror failover and trimmed to map fields', async () => {
  const requests = [];
  const fetcher = async (url) => {
    const parsed = new URL(url);
    requests.push(`${parsed.hostname}:${parsed.searchParams.get('offset')}`);
    assert.equal(parsed.searchParams.get('has_geo_info'), 'true');
    assert.equal(parsed.searchParams.get('hidebroken'), 'true');
    if (parsed.hostname.startsWith('de1') && parsed.searchParams.get('offset') === '5000')
      return new Response('busy', { status: 503 });
    const offset = Number(parsed.searchParams.get('offset'));
    const size = offset === 0 ? 5000 : 2;
    return Response.json(
      Array.from({ length: size }, (_, i) => ({
        ...row(`id-${offset + i}`, 'US', 1, 2),
        name: 'dropped',
        url: 'https://example.com',
      })),
    );
  };
  const rows = await fetchGeoStations(fetcher);
  assert.equal(rows.length, 5002);
  assert.deepEqual(Object.keys(rows[0]).sort(), [
    'countrycode',
    'geo_lat',
    'geo_long',
    'stationuuid',
  ]);
  assert.deepEqual(requests, [
    'de1.api.radio-browser.info:0',
    'de1.api.radio-browser.info:5000',
    'all.api.radio-browser.info:5000',
  ]);
});

test('the shared index loads lazily, serves stale data while refreshing and backs off', async () => {
  let now = 0;
  let calls = 0;
  let next = () => Promise.resolve([row('a', 'US', 1, 2)]);
  const index = createMapPointsIndex({
    clock: () => now,
    ttl: 1000,
    load: () => {
      calls++;
      return next();
    },
  });
  const first = await index.get();
  assert.equal(calls, 1);
  assert.deepEqual(JSON.parse(first.body).points, [100, 200, 0, 1]);
  assert.deepEqual(gunzipSync(first.gzip), first.body);
  assert.equal(await index.get(), first);
  assert.equal(calls, 1);

  now = 1000;
  let release;
  next = () => new Promise((resolve) => (release = resolve));
  assert.equal(await index.get(), first, 'stale index is served during refresh');
  assert.equal(calls, 2);
  release([row('a', 'US', 1, 2), row('b', 'GE', 3, 4)]);
  await index.refresh();
  const second = await index.get();
  assert.notEqual(second.etag, first.etag);

  now = 2000;
  next = () => Promise.reject(Error('offline'));
  assert.equal(await index.get(), second, 'failure keeps the last good index');
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls, 3);
  assert.equal(await index.get(), second);
  now = 2000 + 60_000;
  await index.get();
  assert.equal(calls, 3, 'no retry storm right after a failure');
  now = 2000 + 5 * 60_000;
  await index.get();
  assert.equal(calls, 4);
});

test('an empty index answers 503 after a bounded wait', async () => {
  const index = createMapPointsIndex({ load: () => new Promise(() => {}) });
  assert.equal(await index.get(10), null);
  const failed = createMapPointsIndex({ load: async () => [] });
  assert.equal(await failed.get(), null, 'an empty upstream result is not published');
});

test('map-points route serves compressed, cacheable positions with CORS', async () => {
  let ready = false;
  const mapPoints = createMapPointsIndex({
    load: async () => {
      if (!ready) throw Error('not yet');
      return [row('a', 'US', 38.91, -77.04)];
    },
  });
  const server = createApp([], { webOrigin: 'https://radialla.example', mapPoints });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const url = `http://127.0.0.1:${server.address().port}/api/map-points`;
    const unavailable = await fetch(url);
    assert.equal(unavailable.status, 503);
    assert.equal(unavailable.headers.get('cache-control'), 'no-store');

    ready = true;
    await mapPoints.refresh();
    const response = await fetch(url, { headers: { Origin: 'https://radialla.example' } });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-encoding'), 'gzip');
    assert.equal(response.headers.get('cache-control'), 'public, max-age=900');
    assert.equal(response.headers.get('vary'), 'Origin, Accept-Encoding');
    assert.equal(response.headers.get('access-control-allow-origin'), 'https://radialla.example');
    assert.deepEqual(decodeMapPoints(await response.json()).located, { US: 1 });

    const etag = response.headers.get('etag');
    const cached = await fetch(url, { headers: { 'If-None-Match': etag } });
    assert.equal(cached.status, 304);
    assert.equal((await fetch(url, { method: 'POST' })).status, 405);
  } finally {
    mapPoints.destroy();
    await new Promise((resolve) => server.close(resolve));
  }
});

test('overview clusters keep markers apart; capitals join clusters without moving them', () => {
  const item = (x, count, located, countryCode, latitude = x / 10) => ({
    x,
    y: 0,
    latitude,
    longitude: x / 10,
    count,
    located,
    countryCode,
  });
  const clusters = clusterPoints(
    [
      item(0, 100, 100, 'US'),
      item(2, 30, 0, 'US'),
      item(50, 1, 1, 'CA'),
      item(100, 50, 50, 'MX'),
      item(400, 0, 0, 'GE'),
      // A large unlocated capital must not become a seed that swallows located neighbours.
      item(150, 5000, 0, 'GT'),
      item(600, 5, 0, 'AM'),
      item(620, 3, 0, 'AZ'),
    ],
    56,
  );
  assert.deepEqual(
    clusters.map(({ count, located, countries }) => ({ count, located, countries })),
    [
      { count: 131, located: 101, countries: ['CA', 'US'] },
      { count: 5050, located: 50, countries: ['GT', 'MX'] },
      { count: 8, located: 0, countries: ['AM', 'AZ'] },
    ],
  );
  const [first, second] = clusters;
  assert.equal(first.south, 0);
  assert.equal(first.east, 5);
  assert.ok(Math.abs(first.x - 50 / 101) < 1e-9, 'located, count-weighted position');
  assert.equal(second.x, 100, 'the joined capital does not move the cluster');
  assert.equal(second.east, 15);
  for (const a of clusters)
    for (const b of clusters)
      if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 40, 'markers do not overlap');
  assert.deepEqual(clusterPoints([]), []);
});
