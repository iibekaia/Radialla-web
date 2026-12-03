import test from 'node:test';
import assert from 'node:assert/strict';
import { validateRadio, toPublicStation } from './index.mjs';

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

test('public projection cannot expose contact/address/ownership or accept an injected stream', () => {
  const draft = validateRadio({
    ...radioDraft,
    streamUrl: 'https://malicious.example/live',
    ownerId: 'fake',
  });
  assert.equal(draft.ok, true);
  assert.equal(draft.data.streamUrl, undefined);
  const record = toPublicStation({
    ...draft.data,
    id: 'radialla-test',
    streamUrl: 'https://fake.example',
  });
  assert.equal(record.streamUrl, null);
  assert.equal(record.status, 'not-broadcasting');
  for (const key of ['contactEmail', 'address', 'ownerId', 'password'])
    assert.equal(key in record, false);
});
