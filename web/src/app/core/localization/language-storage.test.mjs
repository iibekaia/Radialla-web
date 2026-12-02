import test from 'node:test';
import assert from 'node:assert/strict';
import { DISPLAYED_LANGUAGE_KEY, writeDisplayedLanguage } from './language-storage.mjs';

function memoryStorage() {
  const values = new Map();
  let writes = 0;
  return {
    getItem: (key) => (values.has(key) ? values.get(key) : null),
    setItem: (key, value) => {
      writes++;
      values.set(key, String(value));
    },
    get writes() {
      return writes;
    },
  };
}

test('the displayed language is saved once per change', () => {
  const storage = memoryStorage();
  assert.equal(
    writeDisplayedLanguage('ru', () => storage),
    true,
  );
  assert.equal(storage.getItem(DISPLAYED_LANGUAGE_KEY), 'ru');
  writeDisplayedLanguage('ru', () => storage);
  assert.equal(storage.writes, 1);
  writeDisplayedLanguage('ka', () => storage);
  assert.equal(storage.getItem(DISPLAYED_LANGUAGE_KEY), 'ka');
});

test('unavailable storage is reported instead of thrown', () => {
  assert.equal(
    writeDisplayedLanguage('en', () => {
      throw Error('blocked');
    }),
    false,
  );
});
