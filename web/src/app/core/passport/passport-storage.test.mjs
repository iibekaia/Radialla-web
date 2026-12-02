import test from 'node:test';
import assert from 'node:assert/strict';
import { readPassport, writePassport, sortPassport } from './passport-storage.mjs';
test('countries start alphabetically, then heard countries lead by count with alphabetical ties', () => {
  const countries = [
    { code: 'GE', label: 'Georgia' },
    { code: 'FR', label: 'France' },
    { code: 'AM', label: 'Armenia' },
    { code: 'DE', label: 'Germany' },
  ];
  assert.deepEqual(
    sortPassport(countries, {}).map((c) => c.code),
    ['AM', 'FR', 'GE', 'DE'],
  );
  assert.deepEqual(
    sortPassport(countries, { GE: 2, DE: 4, FR: 2 }).map((c) => c.code),
    ['DE', 'FR', 'GE', 'AM'],
  );
  assert.equal(countries[0].code, 'GE');
});
test('passport storage rejects corrupt counters and tolerates blocked storage', () => {
  assert.deepEqual(
    readPassport(() => ({
      getItem: () => JSON.stringify({ GE: 2, FR: -1, DE: 1.5, XX: '3', BAD: 7 }),
    })),
    { GE: 2 },
  );
  assert.deepEqual(
    readPassport(() => {
      throw Error('blocked');
    }),
    {},
  );
  assert.doesNotThrow(() =>
    writePassport({ GE: 1 }, () => {
      throw Error('blocked');
    }),
  );
});
