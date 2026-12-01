import { fileURLToPath } from 'node:url';
import { readFile } from 'node:fs/promises';
import { createApp } from './app.mjs';
import { createMapPointsIndex } from './catalog/map-points.mjs';
const stations = JSON.parse(
  await readFile(new URL('../web/public/stations.json', import.meta.url), 'utf8'),
);
const mapPoints = createMapPointsIndex();
const server = createApp(stations, {
  webOrigin: process.env.WEB_ORIGIN || 'http://localhost:4200',
  staticRoot: fileURLToPath(new URL('../web/dist/web/browser', import.meta.url)),
  mapPoints,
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
