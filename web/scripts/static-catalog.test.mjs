import test from 'node:test';
import assert from 'node:assert/strict';
import { staticCatalogFiles } from './static-catalog.mjs';

const record = (countryCode, name) => ({ countryCode, listing: { name } });

test('the catalog copy has the counts and one file per country with stations', () => {
  const counts = [
    { code: 'GE', count: 32 },
    { code: 'AM', count: 2 },
  ];
  const files = staticCatalogFiles(counts, [
    record('GE', 'Hereti FM'),
    record('AM', 'Lav Radio'),
    record('GE', 'რადიო აჭარა'),
  ]);
  assert.deepEqual(
    [...files],
    [
      ['catalog/countries.json', counts],
      ['catalog/GE.json', [{ name: 'Hereti FM' }, { name: 'რადიო აჭარა' }]],
      ['catalog/AM.json', [{ name: 'Lav Radio' }]],
    ],
  );
});

test('a build without Radio Browser writes no copy', () => {
  assert.equal(staticCatalogFiles(null, []).size, 0);
});
