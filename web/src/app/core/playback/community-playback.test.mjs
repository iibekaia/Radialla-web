import test from 'node:test';
import assert from 'node:assert/strict';
import { followCommunityStation } from './community-playback.mjs';

const active = { id: 'radialla-a', name: 'Radio', streamUrl: 'https://one.example/live' };

test('a removed profile stops and clears the player', () => {
  assert.deepEqual(followCommunityStation(active, undefined, true), {
    station: null,
    action: 'stop',
  });
});

test('profile edits update the station without touching unchanged playback', () => {
  const result = followCommunityStation(active, { ...active, name: 'Renamed' }, true);
  assert.equal(result.action, 'none');
  assert.equal(result.station.name, 'Renamed');
});

test('a changed stream restarts running audio and a disconnected one stops it', () => {
  const moved = { ...active, streamUrl: 'https://two.example/live' };
  assert.equal(followCommunityStation(active, moved, true).action, 'restart');
  const silent = { ...active, streamUrl: null, status: 'not-broadcasting' };
  assert.equal(followCommunityStation(active, silent, true).action, 'stop');
  // Nothing is playing, so only the shown station changes.
  assert.equal(followCommunityStation(active, moved, false).action, 'none');
  assert.equal(followCommunityStation(active, silent, false).station.streamUrl, null);
});

test('going live or off air switches running playback between sources', () => {
  const live = { ...active, liveUrl: 'https://live.example/live/radialla-a' };
  assert.equal(followCommunityStation(active, live, true).action, 'restart');
  assert.equal(followCommunityStation(live, { ...live, liveUrl: null }, true).action, 'restart');
  const onlyLive = { ...live, streamUrl: null };
  assert.equal(
    followCommunityStation(onlyLive, { ...onlyLive, liveUrl: null }, true).action,
    'stop',
  );
});
