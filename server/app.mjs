import { createServer } from 'node:http';
import { RADIO_PREFIX, isStreamStationId } from '@radialla/contracts';
import { createStaticFiles } from './http/static-files.mjs';
import { createSharePage } from './http/share-page.mjs';
import { createStationNames } from './catalog/station-names.mjs';
import { createMetadataProvider, readStationTrack } from './metadata/stream-metadata.mjs';
import { createStreamRelay } from './streaming/stream-relay.mjs';
import { resolveStationStream } from './streaming/station-stream.mjs';
import { createPairingRoutes } from './pairing/routes.mjs';
import { createPairingCoordinator } from './pairing/coordinator.mjs';
import { attachPairingWebSocket } from './pairing/websocket.mjs';
import { createMapPointsIndex } from './catalog/map-points.mjs';
import { createStudioRepository } from './studio/repository.mjs';
import { createStudioService } from './studio/service.mjs';
import { createStudioRoutes } from './studio/routes.mjs';
import { createCommunityRoutes } from './studio/catalog-routes.mjs';
import { createStudioSite } from './http/studio-site.mjs';
import { createLiveRegistry } from './live/live-registry.mjs';
import { createLiveStatusRoute, createLiveTickets } from './live/live-routes.mjs';
export function createApp(stations, config = {}) {
  const repository = config.studioRepository || createStudioRepository();
  // Closing Studio signs everyone out, so old sessions do not return when it reopens.
  if (config.studioClosed) repository.removeSessions();
  // Live broadcasting runs in the separate broadcaster service; config.live pairs the two.
  const live = createLiveRegistry(config.live);
  const studio = createStudioService(repository, {
    liveTicket: config.live && createLiveTickets(config.live),
  });
  const liveStatus = createLiveStatusRoute({ registry: live, secret: config.live?.secret });
  const studioRoutes = createStudioRoutes(studio, {
    webOrigin: config.webOrigin,
    studioOrigin: config.studioOrigin,
    secureCookies: config.secureCookies ?? true,
    closed: config.studioClosed,
  });
  const communityRoutes = createCommunityRoutes({
    publicStations: () => studio.publicStations(live.url),
    subscribe(listener) {
      const stopStudio = studio.subscribe(listener);
      const stopLive = live.subscribe(listener);
      return () => {
        stopStudio();
        stopLive();
      };
    },
  });
  const serveStudio = createStaticFiles(config.studioRoot);
  const studioSite = createStudioSite({
    studioOrigin: config.studioOrigin,
    listenerOrigin: config.siteUrl || config.webOrigin,
    legacyOrigin: config.legacyOrigin,
    closed: config.studioClosed,
    serveStudio,
  });
  // Studio radios play their owner's saved stream; other IDs resolve through Radio Browser.
  const resolveStream = (id, signal) =>
    id.startsWith(RADIO_PREFIX) ? studio.streamUrl(id) : resolveStationStream(id, signal);
  const metadata =
    config.metadataProvider || createMetadataProvider((id) => readStationTrack(id, resolveStream));
  const mapPoints = config.mapPoints || createMapPointsIndex();
  const relay = createStreamRelay({ resolveStream, ...config.streamRelay });
  const serveStatic = createStaticFiles(config.staticRoot);
  const sharePage = createSharePage({
    staticRoot: config.staticRoot,
    // The public site that shared links open; it is the CORS web origin unless set separately.
    siteUrl: config.siteUrl || config.webOrigin,
    stationName: (id) =>
      id.startsWith(RADIO_PREFIX)
        ? studio.publicRadio(id)?.name
        : (config.stationNames || catalogNames)(id),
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
    if (await liveStatus(req, res, path)) return;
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
    if (path === '/api/stream') {
      await relay(requestUrl.searchParams.get('station') || '', res);
      return;
    }
    if (path === '/api/now-playing') {
      res.setHeader('Cache-Control', 'no-store');
      const id = requestUrl.searchParams.get('station') || '';
      if (!isStreamStationId(id)) {
        res.writeHead(400);
        res.end(JSON.stringify({ track: null }));
        return;
      }
      try {
        // A Studio microphone broadcast has no song metadata to read.
        const unavailable = id.startsWith(RADIO_PREFIX) && !studio.publicRadio(id);
        res.end(JSON.stringify({ track: unavailable || live.url(id) ? null : await metadata(id) }));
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
  server.once('close', () => {
    live.close();
    repository.close();
  });
  return server;
}
