import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchStaticCounts, fetchStaticStations, staticStationsFile } from './static-catalog.mjs';

const station = {
  id: '9616a5b2-0000-4000-8000-000000000000',
  name: 'Hereti FM',
  country: 'Georgia',
  genre: '',
  frequency: '',
  streamUrl: 'https://stream.example.ge/live',
};
const answer = (body, requests = []) => {
  return async (url) => {
    requests.push(url);
    return { ok: true, json: async () => body };
  };
};

test("the catalog copy is read from the site's own address", async () => {
  const requests = [];
  assert.deepEqual(await fetchStaticCounts(answer([{ code: 'GE', count: 32 }], requests)), [
    { code: 'GE', count: 32 },
  ]);
  assert.deepEqual(await fetchStaticStations('GE', answer([station], requests)), [
    { ...station, countryCode: 'GE' },
  ]);
  assert.deepEqual(requests, ['catalog/countries.json', 'catalog/GE.json']);
});

test('a missing or unusable copy fails instead of emptying the catalog', async () => {
  const missing = async () => ({ ok: false, status: 404 });
  await assert.rejects(fetchStaticCounts(missing), /404/);
  await assert.rejects(fetchStaticStations('GE', missing), /404/);
  for (const counts of [[], {}, [{ code: 'Georgia', count: 1 }], [{ code: 'GE', count: -1 }]])
    await assert.rejects(fetchStaticCounts(answer(counts)), /Invalid/);
  await assert.rejects(fetchStaticStations('GE', answer([{ id: '' }])), /Invalid/);
  assert.throws(() => staticStationsFile('../config'), /Invalid/);
});
