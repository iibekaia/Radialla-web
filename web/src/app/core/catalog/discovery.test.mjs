import test from 'node:test';
import assert from 'node:assert/strict';
import { discoveryStation, randomItem } from './discovery.mjs';
test('discovery skips current, unplayable and recent stations, recycling history only when exhausted', () => {
  const stations = [
    { id: 'current', streamUrl: 'https://a' },
    { id: 'old', streamUrl: 'https://b' },
    { id: 'fresh', streamUrl: 'https://c' },
    { id: 'broken', streamUrl: null },
  ];
  assert.equal(discoveryStation(stations, ['old'], 'current', () => 0).id, 'fresh');
  assert.equal(discoveryStation(stations, ['old', 'fresh'], 'current', () => 0).id, 'old');
  assert.equal(discoveryStation([stations[0]], [], 'current'), null);
  assert.equal(
    randomItem([], () => 0),
    null,
  );
});
