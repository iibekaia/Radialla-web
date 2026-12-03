import { createServer } from 'node:http';
import { createIngestSocket } from './live/ingest-socket.mjs';

/** Studio sends microphone audio to /ingest; listeners play /live/<radio id> as MP3. */
export function createBroadcaster({ sessions, secret, origins, ingest = {} }) {
  const socket = createIngestSocket({ sessions, secret, origins, ...ingest });
  const server = createServer((req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const json = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(data));
    };
    if (req.method !== 'GET') return json(405, { error: 'Method not allowed' });
    const path = new URL(req.url, 'http://localhost').pathname;
    // Also answer the API's health path: Railway may apply the repository's root
    // railway.json health check (/api/health) to every service built from it.
    if (path === '/health' || path === '/api/health')
      return json(200, { status: 'ok', live: sessions.live().length });
    const station = /^\/live\/(radialla-[0-9a-f-]{36})$/i.exec(path)?.[1];
    if (!station) return json(404, { error: 'Not found' });
    const result = sessions.listen(station, res);
    if (result === 'missing') json(404, { error: 'Not live' });
    else if (result === 'full') json(503, { error: 'Listener limit reached' });
  });
  server.on('upgrade', (req, socketStream, head) => {
    if (new URL(req.url, 'http://localhost').pathname === '/ingest')
      socket.upgrade(req, socketStream, head);
    else socketStream.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');
  });
  server.once('close', () => {
    socket.close();
    sessions.stopAll();
  });
  return server;
}
