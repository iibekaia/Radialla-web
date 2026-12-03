import { createServer } from 'node:http';
import { createStaticFiles } from './http/static-files.mjs';
import { createSharePage } from './http/share-page.mjs';
import { createStationNames } from './catalog/station-names.mjs';
import { createMetadataProvider } from './metadata/stream-metadata.mjs';
import { createStreamRelay } from './streaming/stream-relay.mjs';
import { createPairingRoutes } from './pairing/routes.mjs';
import { createPairingCoordinator } from './pairing/coordinator.mjs';
import { attachPairingWebSocket } from './pairing/websocket.mjs';
import { createMapPointsIndex } from './catalog/map-points.mjs';
import { createStudioRepository } from './studio/repository.mjs';
import { createStudioService } from './studio/service.mjs';
import { createStudioRoutes } from './studio/routes.mjs';
import { createCommunityRoutes } from './studio/catalog-routes.mjs';
import { createStudioSite } from './http/studio-site.mjs';
export function createApp(stations, config = {}) {
  const repository = config.studioRepository || createStudioRepository();
  const studio = createStudioService(repository);
  const studioRoutes = createStudioRoutes(studio, {
    webOrigin: config.webOrigin,
    studioOrigin: config.studioOrigin,
    secureCookies: config.secureCookies ?? true,
  });
  const communityRoutes = createCommunityRoutes(studio);
  const serveStudio = createStaticFiles(config.studioRoot);
  const studioSite = createStudioSite({
    studioOrigin: config.studioOrigin,
    listenerOrigin: config.siteUrl || config.webOrigin,
    legacyOrigin: config.legacyOrigin,
    serveStudio,
  });
  const metadata = config.metadataProvider || createMetadataProvider();
  const mapPoints = config.mapPoints || createMapPointsIndex();
  const relay = createStreamRelay(config.streamRelay);
  const serveStatic = createStaticFiles(config.staticRoot);
  const sharePage = createSharePage({
    staticRoot: config.staticRoot,
    // The public site that shared links open; it is the CORS web origin unless set separately.
    siteUrl: config.siteUrl || config.webOrigin,
    stationName:
      config.stationNames ||
      ((id) => studio.publicStations().find((s) => s.id === id)?.name || catalogNames(id)),
  });
  const catalogNames = createStationNames(stations);
  const coordinator = config.pairing?.coordinator || createPairingCoordinator();
  const pairing = createPairingRoutes({ ...config.pairing, coordinator });
  const server = createServer(async (req, res) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (config.webOrigin && req.headers.origin === config.webOrigin) {
      res.setHeader('Access-Control-Allow-Origin', config.webOrigin);
      res.setHeader('Vary', 'Origin');
    }
    const requestUrl = new URL(req.url, 'http://localhost');
    const path = requestUrl.pathname;
    if (path.startsWith('/api/studio/')) {
      await studioRoutes(req, res, path);
      return;
    }
    if (path.startsWith('/api/pairing/')) {
      await pairing(req, res, path, config.webOrigin);
      return;
    }
    if (req.method !== 'GET') {
      res.writeHead(405, { Allow: 'GET' });
      res.end(JSON.stringify({ error: 'Method not allowed' }));
      return;
    }
    if (communityRoutes(req, res, path)) return;
    if (await studioSite(req, res, requestUrl)) return;
    if (path === '/studio') {
      res.writeHead(301, { Location: '/studio/' });
      res.end();
      return;
    }
    if (path.startsWith('/studio/')) {
      const studioUrl = new URL(requestUrl);
      studioUrl.pathname = path.slice('/studio'.length);
      if (await serveStudio(studioUrl, res)) return;
    }
    if (path === '/api/stream') {
      await relay(requestUrl.searchParams.get('station') || '', res);
      return;
    }
    if (path === '/api/now-playing') {
      res.setHeader('Cache-Control', 'no-store');
      const id = requestUrl.searchParams.get('station') || '';
      if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)) {
        res.writeHead(400);
        res.end(JSON.stringify({ track: null }));
        return;
      }
      try {
        res.end(JSON.stringify({ track: await metadata(id) }));
      } catch {
        res.end(JSON.stringify({ track: null }));
      }
      return;
    }
    if (path === '/api/health') {
      res.end(JSON.stringify({ status: 'ok' }));
      return;
    }
    if (path === '/api/stations') {
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.end(JSON.stringify(stations));
      return;
    }
    if (path === '/api/map-points') {
      const index = await mapPoints.get();
      if (!index) {
        // Clients keep their country overview and retry later.
        res.writeHead(503, { 'Cache-Control': 'no-store', 'Retry-After': '60' });
        res.end(JSON.stringify({ error: 'Map index unavailable' }));
        return;
      }
      res.setHeader('Cache-Control', 'public, max-age=900');
      res.setHeader('ETag', index.etag);
      res.setHeader('Vary', [res.getHeader('Vary'), 'Accept-Encoding'].filter(Boolean).join(', '));
      if (req.headers['if-none-match'] === index.etag) {
        res.writeHead(304);
        res.end();
        return;
      }
      if (/\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
        res.setHeader('Content-Encoding', 'gzip');
        res.end(index.gzip);
      } else res.end(index.body);
      return;
    }
    if (await sharePage(requestUrl, res)) return;
    if (await serveStatic(requestUrl, res)) return;
    res.writeHead(404);
    res.end(JSON.stringify({ error: 'Not found' }));
  });
  attachPairingWebSocket(server, coordinator, config.webOrigin);
  server.once('close', () => repository.close());
  return server;
}
