import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { createApp } from './app.mjs';
import { createMapPointsIndex } from './catalog/map-points.mjs';
import { createStudioRepository } from './studio/repository.mjs';
import { studioDatabaseLocation } from './studio/database-location.mjs';
const stations = JSON.parse(
  await readFile(new URL('../web/public/stations.json', import.meta.url), 'utf8'),
);
const database = studioDatabaseLocation();
if (database.warning) console.warn(database.warning);
let studioRepository;
try {
  studioRepository = createStudioRepository(database.path);
} catch (error) {
  console.error(
    `Cannot open the Studio database at ${database.path} as uid ${process.getuid?.() ?? '?'}. ` +
      'Its folder must be writable by this process; Railway mounts volumes as root, so set ' +
      'RAILWAY_RUN_UID=0 on a service that uses a volume.',
  );
  throw error;
}
const mapPoints = createMapPointsIndex();
const server = createApp(stations, {
  webOrigin: process.env.WEB_ORIGIN || 'http://localhost:4200',
  staticRoot: fileURLToPath(new URL('../web/dist/web/browser', import.meta.url)),
  mapPoints,
  studioRoot: fileURLToPath(new URL('../studio/dist/studio/browser', import.meta.url)),
  studioRepository,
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
