import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FAVORITES_KEY,
  lookupStations,
  missingFavoriteIds,
  readFavorites,
  writeFavorites,
} from './favorites-storage.mjs';

const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const station = (id, extra = {}) => ({
  id,
  name: 'Radio ' + id,
  country: 'Georgia',
  countryCode: 'GE',
  genre: '',
  frequency: '',
  streamUrl: 'https://example.com/' + id,
  ...extra,
});
test('stored favorites keep their legacy validation and report write failures', () => {
  let saved = null;
  const storage = () => ({
    getItem: (key) => (key === FAVORITES_KEY ? saved : null),
    setItem: (key, value) => {
      assert.equal(key, FAVORITES_KEY);
      saved = value;
    },
  });
  assert.deepEqual(readFavorites(storage), []);
  assert.equal(writeFavorites(['a', uuid(1)], storage), true);
  assert.deepEqual(readFavorites(storage), ['a', uuid(1)]);
  saved = '["a",1,null,"b",{"id":"c"}]';
  assert.deepEqual(readFavorites(storage), ['a', 'b']);
  for (const value of ['{', '{"a":1}', '"a"', 'null']) {
    saved = value;
    assert.deepEqual(readFavorites(storage), []);
  }
  const blocked = () => {
    throw Error('Storage blocked');
  };
  assert.deepEqual(readFavorites(blocked), []);
  assert.equal(writeFavorites(['a'], blocked), false);
  const full = () => ({
    getItem: () => null,
    setItem: () => {
      throw Error('QuotaExceededError');
    },
  });
  assert.equal(writeFavorites(['a'], full), false);
});

test('only uncached Radio Browser favorites need a lookup', () => {
  const stations = [station(uuid(1)), station(uuid(2), { duplicateIds: [uuid(2), uuid(3)] })];
  assert.deepEqual(
    missingFavoriteIds(
      [uuid(1), uuid(3), 'demo', uuid(4), uuid(4), uuid(5).toUpperCase(), uuid(6)],
      stations,
    ),
    [uuid(4), uuid(5).toUpperCase(), uuid(6)],
  );
  assert.deepEqual(missingFavoriteIds([uuid(4), uuid(5), uuid(6)], stations, 2), [
    uuid(4),
    uuid(5),
  ]);
  assert.deepEqual(missingFavoriteIds([uuid(4)], stations, 0), []);
  assert.deepEqual(missingFavoriteIds(['not-a-uuid', '12'], []), []);
});

test('lookups run with bounded concurrency, keep input order and skip failures', async () => {
  let active = 0;
  let peak = 0;
  const calls = [];
  const find = async (id) => {
    calls.push(id);
    active++;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setTimeout(resolve, id.endsWith('2') ? 15 : 5));
    active--;
    if (id.endsWith('3')) throw Error('Network error');
    if (id.endsWith('4')) return null;
    if (id.endsWith('5')) return station('another-id');
    return station(id);
  };
  const ids = Array.from({ length: 10 }, (_, i) => uuid(i));
  const found = await lookupStations(ids, find, 4);
  assert.equal(peak, 4);
  assert.deepEqual(calls.sort(), [...ids].sort());
  assert.deepEqual(
    found.map((s) => s.id),
    ids.filter((id) => !/[345]$/.test(id)),
  );
  assert.deepEqual(await lookupStations([], find, 4), []);
  peak = 0;
  await lookupStations(ids.slice(0, 3), find, 0);
  assert.equal(peak, 1);
});
