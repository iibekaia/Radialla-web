import test from 'node:test';
import assert from 'node:assert/strict';
import { communityStation } from './community-station.mjs';

const station = { id: 'radialla-test', name: 'My Radio', streamUrl: null, status: 'broadcasting' };

test('a Studio radio with a public HTTP(S) stream is broadcasting', () => {
  for (const streamUrl of ['https://stream.example.com/live', 'http://45.12.3.4:8000/live']) {
    const result = communityStation({ ...station, streamUrl });
    assert.equal(result.streamUrl, streamUrl);
    assert.equal(result.status, 'broadcasting');
  }
});

test('a Studio radio without a usable stream stays listed but not broadcasting', () => {
  for (const streamUrl of [null, '', 'javascript:alert(1)', 'https://user:pass@example.com/live']) {
    const result = communityStation({ ...station, streamUrl });
    assert.equal(result.streamUrl, null, String(streamUrl));
    assert.equal(result.status, 'not-broadcasting');
    assert.equal(result.name, 'My Radio');
  }
});

test('a Studio radio broadcasting live from Studio carries its live stream', () => {
  const liveUrl = 'https://live.radialla.test/live/radialla-test';
  const result = communityStation({ ...station, liveUrl });
  assert.equal(result.liveUrl, liveUrl);
  assert.equal(result.status, 'broadcasting');
  assert.equal(communityStation({ ...station, liveUrl: 'javascript:x' }).liveUrl, null);
  assert.equal(communityStation(station).liveUrl, null);
});
