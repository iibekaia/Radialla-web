import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  boundsContain,
  locationCountry,
} from '../../web/src/app/features/map/location-country.mjs';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const countries = read('../../web/src/app/shared/data/countries.json');
const regions = read('../../web/src/app/shared/data/country-regions.json');
const at = (latitude, longitude, options) =>
  locationCountry({ latitude, longitude }, countries, regions, options);

test('a located point opens on its own country, even where boxes overlap', () => {
  assert.equal(at(41.7151, 44.8271).code, 'GE'); // Tbilisi, also inside Turkey's and Russia's boxes
  assert.equal(at(41.6168, 41.6367).code, 'GE'); // Batumi
  assert.equal(at(40.18, 44.51).code, 'AM');
  assert.equal(at(50.45, 30.52).code, 'UA');
  assert.equal(at(37.57, 126.98).code, 'KR');
  assert.equal(at(55.75, 37.62).code, 'RU');
});
test('enclaves and microstates win over the country around them', () => {
  assert.equal(at(43.94, 12.45).code, 'SM');
  assert.equal(at(43.738, 7.424).code, 'MC');
  assert.equal(at(44.06, 12.57).code, 'IT'); // Rimini, just outside San Marino
});
test('the IP country settles overlapping border boxes only when its box holds the point', () => {
  // St Petersburg lies inside Finland's smaller box as well as Russia's.
  assert.equal(at(59.94, 30.31).code, 'FI');
  assert.equal(at(59.94, 30.31, { hint: 'RU' }).code, 'RU');
  // A VPN exit elsewhere does not move the visitor.
  assert.equal(at(41.7151, 44.8271, { hint: 'DE' }).code, 'GE');
});
test('nearby stations settle the border without an IP country', () => {
  const nice = { latitude: 43.7, longitude: 7.27 };
  assert.equal(at(nice.latitude, nice.longitude).code, 'IT');
  const stations = [
    { latitude: 43.71, longitude: 7.26, countryCode: 'fr' },
    { latitude: 45.07, longitude: 7.69, countryCode: 'IT' },
    { latitude: 43.7, longitude: 7.27, countryCode: 'XX' },
  ];
  assert.equal(at(nice.latitude, nice.longitude, { stations }).code, 'FR');
  // A station too far away is not evidence.
  assert.equal(at(nice.latitude, nice.longitude, { stations: stations.slice(1) }).code, 'IT');
});
test('the map frames the mainland, or the part of the country that holds the point', () => {
  assert.deepEqual(at(48.86, 2.35).bounds, countries.find((c) => c.code === 'FR').bounds);
  assert.deepEqual(at(41.01, 28.98).bounds, countries.find((c) => c.code === 'TR').bounds);
  const anchorage = at(61.2, -149.9);
  assert.equal(anchorage.code, 'US');
  assert.ok(boundsContain(anchorage.bounds, { latitude: 61.2, longitude: -149.9 }));
  // Russia's listed bounds span the whole world; its regional box is used instead.
  const moscow = at(55.75, 37.62).bounds;
  assert.ok(moscow[2] - moscow[0] < 180);
  assert.ok(boundsContain(moscow, { latitude: 55.75, longitude: 37.62 }));
});
test('open sea and invalid positions find no country', () => {
  assert.equal(at(0, -140), null);
  assert.equal(at(Number.NaN, 10), null);
  assert.equal(locationCountry(null, countries, regions), null);
});
