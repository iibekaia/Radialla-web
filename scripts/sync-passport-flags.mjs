import { readFile, writeFile, mkdir } from 'node:fs/promises';
const countries = JSON.parse(
  await readFile(new URL('../web/src/app/shared/data/countries.json', import.meta.url), 'utf8'),
);
const destination = new URL('../web/public/flags/', import.meta.url);
await mkdir(destination, { recursive: true });
const base = 'https://raw.githubusercontent.com/jdecked/twemoji/main/';
async function get(path) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(base + path, { signal: AbortSignal.timeout(20000) });
      if (!response.ok) throw Error(response.status + ' ' + path);
      return await response.text();
    } catch (error) {
      if (attempt === 2) throw error;
    }
  }
}
let next = 0;
await Promise.all(
  Array.from({ length: 8 }, async () => {
    while (next < countries.length) {
      const { code } = countries[next++];
      const points = [...code].map((char) => (127397 + char.charCodeAt(0)).toString(16)).join('-');
      const svg = await get('assets/svg/' + points + '.svg');
      if (
        !svg.includes('<svg') ||
        /<script|<foreignObject|\bon[a-z]+\s*=|(?:href|src)\s*=\s*["'](?:https?:|javascript:|data:)/i.test(
          svg,
        )
      )
        throw Error('Unsafe SVG for ' + code);
      await writeFile(new URL(code.toLowerCase() + '.svg', destination), svg);
    }
  }),
);
await writeFile(new URL('LICENSE-GRAPHICS', destination), await get('LICENSE-GRAPHICS'));
await writeFile(
  new URL('ATTRIBUTION.txt', destination),
  'Twemoji graphics by Twitter, Inc and other contributors.\nSource: https://github.com/jdecked/twemoji\nLicense: CC BY 4.0 https://creativecommons.org/licenses/by/4.0/\nOriginal SVGs are unmodified. CSS presentation may apply grayscale and shadows.\n',
);
console.log('Downloaded ' + countries.length + ' illustrated country flags and license.');
