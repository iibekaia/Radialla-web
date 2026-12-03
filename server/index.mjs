import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { createApp } from './app.mjs';
import { createMapPointsIndex } from './catalog/map-points.mjs';
import { resolve } from 'node:path';
import { createStudioRepository } from './studio/repository.mjs';
const stations = JSON.parse(
  await readFile(new URL('../web/public/stations.json', import.meta.url), 'utf8'),
);
const mapPoints = createMapPointsIndex();
const server = createApp(stations, {
  webOrigin: process.env.WEB_ORIGIN || 'http://localhost:4200',
  staticRoot: fileURLToPath(new URL('../web/dist/web/browser', import.meta.url)),
  mapPoints,
  studioRoot: fileURLToPath(new URL('../studio/dist/studio/browser', import.meta.url)),
  studioRepository: createStudioRepository(
    resolve(process.env.STUDIO_DB_PATH || 'data/studio.sqlite'),
  ),
  studioOrigin:
    process.env.STUDIO_ORIGIN ||
    (process.env.NODE_ENV === 'production'
      ? 'https://studio.radialla.ge'
      : 'http://localhost:4201'),
  legacyOrigin:
    process.env.NODE_ENV === 'production'
      ? 'https://radialla-web-production.up.railway.app'
      : undefined,
  secureCookies: process.env.NODE_ENV === 'production',
});
server.listen(Number(process.env.PORT) || 3000, '0.0.0.0', () => {
  console.log('Radialla API ready');
  // Warm the shared map index so the first visitors get real station positions.
  void mapPoints.refresh();
});
process.on('SIGTERM', () => {
  mapPoints.destroy();
  server.close(() => process.exit(0));
});
