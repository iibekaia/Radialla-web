import countries from '../data/countries.json' with { type: 'json' };
import regions from '../data/country-regions.json' with { type: 'json' };

/** Coarse coastlines and border towns: this far outside a country's boxes (in degrees) is fine. */
const NEAR_DEGREES = 1;

/** Inhabited islands that the coarse bundled boxes leave out: [west, south, east, north]. */
const OUTLYING_AREAS = {
  AU: [[159, -31.7, 159.2, -31.4]], // Lord Howe
  BQ: [[-63.3, 17.4, -62.9, 17.7]], // Saba, Sint Eustatius
  BR: [[-32.5, -3.9, -32.3, -3.8]], // Fernando de Noronha
  BS: [[-79.4, 20.9, -72.7, 27.3]],
  CK: [[-165.9, -22, -157.3, -8.9]],
  CL: [
    [-109.5, -27.2, -109.2, -27], // Easter Island
    [-80.9, -33.9, -78.7, -33.5], // Juan Fernández
  ],
  CO: [[-81.8, 12.4, -81.3, 13.4]], // San Andrés, Providencia
  CV: [[-25.4, 14.8, -22.6, 17.3]],
  DK: [[14.6, 54.9, 15.2, 55.4]], // Bornholm
  EC: [[-92.1, -1.5, -89.2, 1.7]], // Galápagos
  ES: [[-18.2, 27.6, -13.4, 29.5]], // Canary Islands
  FM: [[137.4, 5.2, 163.1, 10.2]],
  GB: [[-2.1, 59.8, -0.7, 60.9]], // Shetland
  GR: [[26.9, 35.8, 29.7, 37.1]], // Rhodes, Kos, Kastellorizo
  IN: [
    [92.2, 6.7, 94.3, 13.7], // Andaman and Nicobar
    [71.7, 8.2, 73.7, 12.4], // Lakshadweep
  ],
  IT: [[12.3, 35.4, 12.9, 35.9]], // Lampedusa
  JP: [
    [122.9, 24, 131.4, 30], // Ryukyu
    [142, 24.2, 142.3, 27.8], // Ogasawara
  ],
  KI: [[-157.6, 1.6, -157.1, 2.1]], // Kiritimati
  MH: [[160.8, 4.5, 172.1, 14.7]],
  MP: [[144.8, 14.1, 146.1, 20.6]],
  MU: [[63.3, -19.8, 63.5, -19.6]], // Rodrigues
  MV: [[72.6, -0.7, 73.8, 7.2]],
  NZ: [[-176.9, -44.4, -176.1, -43.7]], // Chatham
  PF: [[-154.8, -27.7, -134.4, -7.8]],
  PT: [
    [-17.3, 32.4, -16.2, 33.2], // Madeira
    [-31.3, 36.9, -25, 39.8], // Azores
  ],
  SC: [[46.2, -10.3, 56.3, -3.7]],
  SH: [
    [-14.5, -8.1, -14.2, -7.8], // Ascension
    [-12.8, -37.5, -12.2, -37], // Tristan da Cunha
  ],
  SJ: [[10, 74, 34, 81]],
  TO: [[-176.3, -22.4, -173.7, -15.5]],
  TV: [[176, -10.8, 179.9, -5.6]],
  US: [[-180, 51.2, -163, 55]], // Aleutians
  WF: [[-178.2, -14.4, -176.1, -13.2]],
};

/** Territories with their own code whose stations are often listed under the parent country. */
const TERRITORIES = {
  AU: ['CC', 'CX', 'NF'],
  CN: ['HK', 'MO'],
  DK: ['FO', 'GL'],
  FI: ['AX'],
  FR: ['BL', 'GF', 'GP', 'MF', 'MQ', 'NC', 'PF', 'PM', 'RE', 'WF', 'YT'],
  GB: ['AI', 'BM', 'FK', 'GG', 'GI', 'IM', 'JE', 'KY', 'MS', 'PN', 'SH', 'TC', 'VG'],
  NL: ['AW', 'BQ', 'CW', 'SX'],
  NO: ['SJ'],
  NZ: ['CK', 'NU', 'TK'],
  US: ['AS', 'GU', 'MP', 'PR', 'VI'],
};

const bounds = new Map(countries.map((country) => [country.code, country.bounds]));

function ownAreas(code) {
  const box = bounds.get(code);
  return [
    ...(regions[code] || []),
    ...(OUTLYING_AREAS[code] || []),
    // Countries crossing the antimeridian (Russia, Fiji) list the whole world as their bounds.
    ...(box && box[2] - box[0] <= 180 ? [box] : []),
  ];
}

const areas = new Map();
function countryAreas(code) {
  let boxes = areas.get(code);
  if (!boxes) {
    boxes = [code, ...(TERRITORIES[code] || [])].flatMap(ownAreas);
    areas.set(code, boxes);
  }
  return boxes;
}

/**
 * True when a point clearly lies outside the country, so the coordinates are a catalog mistake
 * (a Niger station pinned to Yakutsk). Compares with coarse boxes, so a point just across a
 * border passes; an unknown country proves nothing.
 */
export function outsideCountry(latitude, longitude, countryCode) {
  const boxes = countryAreas(countryCode?.toUpperCase());
  if (!boxes.length) return false;
  const scale = Math.cos((latitude * Math.PI) / 180);
  return !boxes.some(([west, south, east, north]) => {
    // The shorter way round, so that places beside the antimeridian stay close to each other.
    const beside = Math.min(
      (((west - longitude) % 360) + 360) % 360,
      (((longitude - east) % 360) + 360) % 360,
    );
    const across = longitude >= west && longitude <= east ? 0 : beside;
    const along = Math.max(south - latitude, 0, latitude - north);
    return Math.hypot(across * scale, along) <= NEAR_DEGREES;
  });
}
