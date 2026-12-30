import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { outsideCountry } from './country-area.mjs';
const countries = JSON.parse(
  await readFile(new URL('../data/countries.json', import.meta.url), 'utf8'),
);

test('positions in another part of the world are outside the country', () => {
  for (const [place, latitude, longitude, code] of [
    ['Yakutsk', 61.87, 130.94, 'NE'],
    ['Berlin', 52.5, 13.4, 'DK'],
    ['Ibiza', 39, 1.3, 'RU'],
    ['swapped Bangkok', 100.5, 13.8, 'TH'],
    ['Munich', 48.1, 11.5, 'GR'],
    ['Sao Paulo', -23.8, -45.4, 'PT'],
  ])
    assert.equal(outsideCountry(latitude, longitude, code), true, `${place} ${code}`);
});

test('islands, exclaves, border towns and overseas territories stay in their country', () => {
  for (const [place, latitude, longitude, code] of [
    ['Yakutsk', 62.03, 129.73, 'RU'],
    ['Kaliningrad', 54.7, 20.5, 'RU'],
    ['Chukotka', 66, -172, 'RU'],
    ['Las Palmas', 28.1, -15.4, 'ES'],
    ['Melilla', 35.3, -2.9, 'ES'],
    ['Funchal', 32.7, -16.9, 'PT'],
    ['Ponta Delgada', 37.7, -25.7, 'PT'],
    ['Rhodes', 36.4, 28.2, 'GR'],
    ['Bornholm', 55.1, 14.9, 'DK'],
    ['Honolulu', 21.3, -157.8, 'US'],
    ['Anchorage', 61.2, -149.9, 'US'],
    ['San Juan', 18.4, -66.1, 'US'],
    ['Martinique', 14.6, -61, 'FR'],
    ['Taveuni', -16.9, -179.9, 'FJ'],
    ['Sukhumi', 43, 41, 'GE'],
    ['Batumi', 41.64, 41.64, 'ge'],
  ])
    assert.equal(outsideCountry(latitude, longitude, code), false, `${place} ${code}`);
});

test('every capital lies in its own country and an unknown country rejects nothing', () => {
  for (const { code, capital } of countries.filter((c) => c.capital))
    assert.equal(outsideCountry(capital.latitude, capital.longitude, code), false, code);
  assert.equal(outsideCountry(61.87, 130.94, 'XX'), false);
  assert.equal(outsideCountry(61.87, 130.94, undefined), false);
});
