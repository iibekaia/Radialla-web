import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FAVORITES_KEY,
  MAX_FAVORITE_IDS,
  MAX_ID_LENGTH,
  MAX_IMPORT_BYTES,
  favoriteId,
  lookupStations,
  mergeFavoriteIds,
  missingFavoriteIds,
  parseFavoritesImport,
  readFavorites,
  serializeFavorites,
  writeFavorites,
} from '../../web/src/app/core/storage/favorites.mjs';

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
const file = (favorites, extra = {}) =>
  JSON.stringify({
    app: 'radialla',
    version: 1,
    exportedAt: '2026-01-01T00:00:00.000Z',
    favorites,
    ...extra,
  });
const invalid = { ok: false, reason: 'invalid' };
const tooLarge = { ok: false, reason: 'tooLarge' };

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

test('import accepts the export format and plain id arrays, returning trimmed unique ids only', () => {
  assert.deepEqual(
    parseFavoritesImport(
      file([
        {
          id: ` ${uuid(1)} `,
          name: 'Radio',
          country: 'Georgia',
          countryCode: 'GE',
          streamUrl: 'http://attacker.example/stream',
          imageUrl: 'javascript:alert(1)',
        },
        { id: '7' },
        { id: uuid(1) },
      ]),
    ),
    { ok: true, ids: [uuid(1), '7'] },
  );
  assert.deepEqual(parseFavoritesImport('["a", " b ", "a"]'), { ok: true, ids: ['a', 'b'] });
  assert.deepEqual(parseFavoritesImport('[]'), { ok: true, ids: [] });
  assert.deepEqual(parseFavoritesImport(file([])), { ok: true, ids: [] });
  // A UTF-8 byte order mark from some editors is tolerated; unknown top-level fields are ignored.
  assert.deepEqual(parseFavoritesImport('﻿' + file([{ id: 'x' }], { extra: true })), {
    ok: true,
    ids: ['x'],
  });
  assert.deepEqual(
    parseFavoritesImport(JSON.stringify({ app: 'radialla', version: 1, favorites: [{ id: 'x' }] })),
    {
      ok: true,
      ids: ['x'],
    },
  );
});

test('import rejects malformed files, foreign formats and invalid ids as a whole', () => {
  for (const text of [
    '',
    '{',
    'not json',
    'null',
    '42',
    '"id"',
    '{}',
    '{"favorites":[{"id":"a"}]}',
    JSON.stringify({ app: 'other', version: 1, favorites: [{ id: 'a' }] }),
    JSON.stringify({ app: 'Radialla', version: 1, favorites: [{ id: 'a' }] }),
    JSON.stringify({ app: 'radialla', version: 2, favorites: [{ id: 'a' }] }),
    JSON.stringify({ app: 'radialla', version: '1', favorites: [{ id: 'a' }] }),
    JSON.stringify({ app: 'radialla', version: 1 }),
    JSON.stringify({ app: 'radialla', version: 1, favorites: { id: 'a' } }),
    file(['a']),
    file([{ id: 'a' }, null]),
    file([{ id: 'a' }, [{ id: 'b' }]]),
    file([{ id: 5 }]),
    file([{ name: 'No id' }]),
    file([{ id: '   ' }]),
    file([{ id: 'x'.repeat(MAX_ID_LENGTH + 1) }]),
    file([{ id: 'line\nbreak' }]),
    '[1, 2]',
    '["a", null]',
    '["a", ["b"]]',
    '["a", {"id": "b"}]',
    '[""]',
    '["  "]',
    JSON.stringify(['x'.repeat(MAX_ID_LENGTH + 1)]),
    JSON.stringify([{ id: 'a' }]),
  ])
    assert.deepEqual(parseFavoritesImport(text), invalid, text.slice(0, 80));
  for (const value of [undefined, null, 5, {}, ['a']])
    assert.deepEqual(parseFavoritesImport(value), invalid);
});

test('import enforces the file size and id count limits', () => {
  const max = Array.from({ length: MAX_FAVORITE_IDS }, (_, i) => String(i));
  assert.equal(parseFavoritesImport(JSON.stringify(max)).ids.length, MAX_FAVORITE_IDS);
  assert.deepEqual(parseFavoritesImport(JSON.stringify([...max, 'extra'])), tooLarge);
  assert.deepEqual(parseFavoritesImport(file([...max, 'extra'].map((id) => ({ id })))), tooLarge);
  assert.equal(
    parseFavoritesImport(JSON.stringify([favoriteId('x'.repeat(MAX_ID_LENGTH))])).ok,
    true,
  );
  const padded = (length) => '["a"]' + ' '.repeat(length - 5);
  assert.deepEqual(parseFavoritesImport(padded(MAX_IMPORT_BYTES)), { ok: true, ids: ['a'] });
  assert.deepEqual(parseFavoritesImport(padded(MAX_IMPORT_BYTES + 1)), tooLarge);
  // The limit counts UTF-8 bytes, not characters.
  const multibyte = '["a"]' + ' '.repeat(MAX_IMPORT_BYTES / 2);
  assert.ok(multibyte.length < MAX_IMPORT_BYTES);
  assert.deepEqual(parseFavoritesImport(multibyte), tooLarge);
});

test('favorite ids are trimmed, bounded and free of control characters', () => {
  assert.equal(favoriteId('  abc  '), 'abc');
  assert.equal(favoriteId('x'.repeat(MAX_ID_LENGTH)), 'x'.repeat(MAX_ID_LENGTH));
  for (const value of ['', '  ', 'x'.repeat(MAX_ID_LENGTH + 1), 'a\tb', 'a\u0000', 7, null, {}])
    assert.equal(favoriteId(value), null);
});

test('merge appends only new ids and never removes or reorders existing favorites', () => {
  assert.deepEqual(mergeFavoriteIds(['b', 'a'], ['a', 'c', 'c', 'd']), {
    ids: ['b', 'a', 'c', 'd'],
    added: ['c', 'd'],
  });
  assert.deepEqual(mergeFavoriteIds(['a'], ['a']), { ids: ['a'], added: [] });
  assert.deepEqual(mergeFavoriteIds(['a'], []), { ids: ['a'], added: [] });
  assert.deepEqual(mergeFavoriteIds([], ['x']), { ids: ['x'], added: ['x'] });
  assert.deepEqual(mergeFavoriteIds(['a', 'b'], ['c', 'd', 'e'], 3), {
    ids: ['a', 'b', 'c'],
    added: ['c'],
  });
  // Existing favorites above the cap are kept; nothing new is added.
  assert.deepEqual(mergeFavoriteIds(['a', 'b', 'c'], ['d'], 2), {
    ids: ['a', 'b', 'c'],
    added: [],
  });
  const existing = ['a'];
  mergeFavoriteIds(existing, ['b']);
  assert.deepEqual(existing, ['a']);
});

test('export writes the versioned format with metadata hints and round-trips through import', () => {
  const now = new Date('2026-12-01T10:20:30.000Z');
  const stations = [
    station(uuid(1), { duplicateIds: [uuid(1), uuid(2)] }),
    station('demo', { name: '  Demo FM ', country: 'საქართველო', countryCode: undefined }),
    station(uuid(3), { name: '', country: '', countryCode: 'unknown' }),
  ];
  const text = serializeFavorites(
    [uuid(2), 'demo', uuid(3), 'unknown', 'demo', '  '],
    stations,
    now,
  );
  const value = JSON.parse(text);
  assert.deepEqual(value, {
    app: 'radialla',
    version: 1,
    exportedAt: '2026-12-01T10:20:30.000Z',
    favorites: [
      { id: uuid(2), name: 'Radio ' + uuid(1), country: 'Georgia', countryCode: 'GE' },
      { id: 'demo', name: 'Demo FM', country: 'საქართველო' },
      { id: uuid(3) },
      { id: 'unknown' },
    ],
  });
  assert.ok(!text.includes('streamUrl') && !text.includes('example.com'));
  assert.deepEqual(parseFavoritesImport(text), {
    ok: true,
    ids: [uuid(2), 'demo', uuid(3), 'unknown'],
  });
  assert.deepEqual(JSON.parse(serializeFavorites([], [], now)).favorites, []);
  assert.match(JSON.parse(serializeFavorites(['a'])).exportedAt, /^\d{4}-\d\d-\d\dT/);
});

test('large exports stay within the import limit', () => {
  const ids = Array.from({ length: MAX_FAVORITE_IDS + 10 }, (_, i) => uuid(i));
  const stations = ids.map((id) =>
    station(id, { name: 'სადგური '.repeat(20), country: 'საქართველო '.repeat(10) }),
  );
  const text = serializeFavorites(ids, stations);
  assert.ok(new TextEncoder().encode(text).length <= MAX_IMPORT_BYTES);
  // Hints are dropped when they would make the file too large to import again.
  assert.ok(!text.includes('სადგური'));
  const parsed = parseFavoritesImport(text);
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.ids, ids.slice(0, MAX_FAVORITE_IDS));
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
