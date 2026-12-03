import countries from './countries.json' with { type: 'json' };

export const COUNTRIES = countries;
export const RADIO_PREFIX = 'radialla-';
export const RADIO_STATUS = 'not-broadcasting';
export const RADIO_LIMIT = 5;

const lengths = {
  name: [2, 80],
  tagline: [0, 140],
  description: [20, 2000],
  genre: [2, 80],
  language: [2, 60],
  city: [2, 100],
  region: [0, 100],
  address: [0, 200],
  contactEmail: [3, 254],
};
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function validEmail(value) {
  return typeof value === 'string' && value.length <= 254 && emailPattern.test(value);
}

/** Shared transport validation; rejects missing/blank coordinates instead of coercing to zero. */
export function validateRadio(value) {
  const errors = {};
  const data = {};
  const input = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  for (const [key, [min, max]] of Object.entries(lengths)) {
    const text = typeof input[key] === 'string' ? input[key].trim() : '';
    data[key] = text;
    if (text.length < min || text.length > max) errors[key] = 'length';
  }
  if (!validEmail(data.contactEmail)) errors.contactEmail = 'email';
  data.countryCode = typeof input.countryCode === 'string' ? input.countryCode : '';
  if (!countries.some((country) => country.code === data.countryCode))
    errors.countryCode = 'country';
  data.timezone = typeof input.timezone === 'string' ? input.timezone : '';
  try {
    if (!data.timezone) throw Error();
    new Intl.DateTimeFormat('en', { timeZone: data.timezone });
  } catch {
    errors.timezone = 'timezone';
  }
  for (const [key, limit] of [
    ['latitude', 90],
    ['longitude', 180],
  ]) {
    const n = input[key];
    if (typeof n !== 'number' || !Number.isFinite(n) || Math.abs(n) > limit)
      errors[key] = 'coordinate';
    else data[key] = n;
  }
  for (const key of ['website', 'imageUrl']) {
    const text = typeof input[key] === 'string' ? input[key].trim() : '';
    data[key] = text;
    if (!text) continue;
    try {
      const url = new URL(text);
      if (url.protocol !== 'https:' || url.username || url.password || text.length > 1000)
        throw Error();
    } catch {
      errors[key] = 'https';
    }
  }
  if (input.publicLocation !== true) errors.publicLocation = 'consent';
  data.publicLocation = input.publicLocation === true;
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, data };
}

export function toPublicStation(radio) {
  const country = countries.find((item) => item.code === radio.countryCode);
  return {
    id: radio.id,
    name: radio.name,
    country: country?.name || radio.countryCode,
    countryCode: radio.countryCode,
    genre: radio.genre,
    frequency: '',
    imageUrl: radio.imageUrl || null,
    streamUrl: null,
    latitude: radio.latitude,
    longitude: radio.longitude,
    status: RADIO_STATUS,
    description: radio.description,
    city: radio.city,
  };
}
