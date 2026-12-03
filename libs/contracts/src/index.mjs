import countries from './countries.json' with { type: 'json' };

export const COUNTRIES = countries;
export const RADIO_PREFIX = 'radialla-';
export const RADIO_LIMIT = 5;

/**
 * A profile broadcasts while its owner is live from Studio or has connected a stream; whether
 * a connected stream is up right now is not probed.
 */
export function radioStatus(radio) {
  return radio.liveUrl || radio.streamUrl ? 'broadcasting' : 'not-broadcasting';
}

// Catalog (Radio Browser UUID) and Studio station IDs whose stream the API resolves itself.
const STREAM_STATION_ID = /^(?:radialla-)?[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export function isStreamStationId(id) {
  return typeof id === 'string' && STREAM_STATION_ID.test(id);
}

// Listeners cannot reach the creator's own network; the API also rejects any non-public IP.
function localHost(hostname) {
  const host = hostname.replace(/\.$/, '').toLowerCase();
  if (/(?:^|\.)(?:localhost|local|internal|home\.arpa)$/.test(host)) return true;
  if (host.startsWith('[')) return /^\[(?:::1?\]|f[cd]|fe[89ab]|::ffff:)/.test(host);
  const ip = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(host);
  if (!ip) return false;
  const [a, b] = [Number(ip[1]), Number(ip[2])];
  return (
    [0, 10, 127].includes(a) ||
    a >= 224 ||
    (a === 100 && b >= 64 && b < 128) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b < 32) ||
    (a === 192 && b === 168)
  );
}

/** A continuous HTTP(S) audio stream (Icecast/Shoutcast); playlist files need their own parser. */
export function streamUrlError(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) throw Error();
    if (value.length > 1000) return 'stream';
    if (localHost(url.hostname)) return 'private';
    if (/\.(?:m3u8?|pls|asx|xspf)$/i.test(url.pathname)) return 'playlist';
    return null;
  } catch {
    return 'stream';
  }
}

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
  data.streamUrl = typeof input.streamUrl === 'string' ? input.streamUrl.trim() : '';
  const streamError = streamUrlError(data.streamUrl);
  if (streamError) errors.streamUrl = streamError;
  if (input.publicLocation !== true) errors.publicLocation = 'consent';
  data.publicLocation = input.publicLocation === true;
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, data };
}

/** liveUrl: the broadcaster's MP3 stream while the owner is live from Studio. */
export function toPublicStation(radio, liveUrl = null) {
  const country = countries.find((item) => item.code === radio.countryCode);
  return {
    id: radio.id,
    name: radio.name,
    country: country?.name || radio.countryCode,
    countryCode: radio.countryCode,
    genre: radio.genre,
    frequency: '',
    imageUrl: radio.imageUrl || null,
    streamUrl: radio.streamUrl || null,
    liveUrl,
    latitude: radio.latitude,
    longitude: radio.longitude,
    status: radioStatus({ streamUrl: radio.streamUrl, liveUrl }),
    description: radio.description,
    city: radio.city,
  };
}
