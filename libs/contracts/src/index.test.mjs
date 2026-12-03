import test from 'node:test';
import assert from 'node:assert/strict';
import {
  validateRadio,
  toPublicStation,
  radioStatus,
  streamUrlError,
  isStreamStationId,
} from './index.mjs';

export const radioDraft = {
  name: 'Tbilisi Waves',
  tagline: 'A place for jazz',
  description: 'Independent music and stories from Tbilisi.',
  genre: 'Jazz',
  language: 'ქართული',
  countryCode: 'GE',
  city: 'Tbilisi',
  region: '',
  address: 'Private studio',
  timezone: 'Asia/Tbilisi',
  website: 'https://example.com',
  imageUrl: '',
  contactEmail: 'owner@example.com',
  latitude: 41.7151,
  longitude: 44.8271,
  publicLocation: true,
};

test('radio registration requires actual coordinates, location consent and valid public links', () => {
  assert.equal(validateRadio(radioDraft).ok, true);
  for (const data of [
    { latitude: '' },
    { latitude: null },
    { longitude: NaN },
    { latitude: 91 },
    { longitude: -181 },
    { countryCode: 'XX' },
    { timezone: 'Tbilisi' },
    { publicLocation: false },
    { website: 'javascript:alert(1)' },
    { imageUrl: 'http://example.com/image.png' },
    { website: 'https://user:pass@example.com' },
    { description: 'short' },
  ])
    assert.equal(validateRadio({ ...radioDraft, ...data }).ok, false, JSON.stringify(data));
  assert.equal(validateRadio({ ...radioDraft, latitude: 0, longitude: 0 }).ok, true);
});

test('public projection cannot expose contact/address/ownership', () => {
  const draft = validateRadio({ ...radioDraft, ownerId: 'fake', password: 'secret' });
  assert.equal(draft.ok, true);
  assert.equal(draft.data.streamUrl, '');
  const record = toPublicStation({ ...draft.data, id: 'radialla-test', status: 'broadcasting' });
  assert.equal(record.streamUrl, null);
  assert.equal(record.status, 'not-broadcasting');
  for (const key of ['contactEmail', 'address', 'ownerId', 'password'])
    assert.equal(key in record, false);
});

test('an owner-set public stream makes the profile broadcasting', () => {
  for (const streamUrl of ['https://stream.example.com/live', 'http://45.12.3.4:8000/stream']) {
    const draft = validateRadio({ ...radioDraft, streamUrl: `  ${streamUrl} ` });
    assert.equal(draft.ok, true, streamUrl);
    assert.equal(draft.data.streamUrl, streamUrl);
    const record = toPublicStation({ ...draft.data, id: 'radialla-test' });
    assert.equal(record.streamUrl, streamUrl);
    assert.equal(record.status, 'broadcasting');
    assert.equal(radioStatus(draft.data), 'broadcasting');
  }
  // Profiles saved before streams existed have no streamUrl field.
  assert.equal(toPublicStation({ ...radioDraft, id: 'radialla-old' }).streamUrl, null);
});

test('stream links must be public continuous HTTP(S) audio, not playlists', () => {
  for (const [streamUrl, error] of [
    ['javascript:alert(1)', 'stream'],
    ['ftp://example.com/live', 'stream'],
    ['https://user:pass@example.com/live', 'stream'],
    ['https://example.com/' + 'a'.repeat(1000), 'stream'],
    ['http://localhost:8000/live', 'private'],
    ['http://studio.local/live', 'private'],
    ['http://192.168.1.10:8000/live', 'private'],
    ['http://172.20.0.1/live', 'private'],
    ['http://0x7f.1/live', 'private'],
    ['https://[::1]/live', 'private'],
    ['https://example.com/listen.pls', 'playlist'],
    ['https://example.com/live.m3u8?token=1', 'playlist'],
    ['https://example.com/live.M3U', 'playlist'],
  ]) {
    assert.equal(streamUrlError(streamUrl), error, streamUrl);
    assert.deepEqual(validateRadio({ ...radioDraft, streamUrl }).errors, { streamUrl: error });
  }
  assert.equal(streamUrlError('http://172.32.0.1/live'), null);
});

test('stream station IDs are catalog UUIDs or Studio radio IDs', () => {
  const uuid = '01234567-89ab-cdef-0123-456789abcdef';
  assert.equal(isStreamStationId(uuid), true);
  assert.equal(isStreamStationId('radialla-' + uuid), true);
  for (const id of ['radialla-test', 'other-' + uuid, 'http://127.0.0.1', '', null])
    assert.equal(isStreamStationId(id), false, String(id));
});

test('a Studio live broadcast makes the profile broadcasting, with or without a stream', () => {
  const liveUrl = 'https://live.example/live/radialla-test';
  const silent = { ...radioDraft, id: 'radialla-test', streamUrl: '' };
  assert.equal(toPublicStation(silent).liveUrl, null);
  assert.equal(toPublicStation(silent, liveUrl).liveUrl, liveUrl);
  assert.equal(toPublicStation(silent, liveUrl).status, 'broadcasting');
  assert.equal(radioStatus({ streamUrl: '', liveUrl }), 'broadcasting');
});
