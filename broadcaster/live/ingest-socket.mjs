import { WebSocketServer, WebSocket } from 'ws';
import { readTicket } from '@radialla/live-protocol';

const CLOSE = {
  ticket: [4401, 'Invalid ticket'],
  live: [4409, 'Already live'],
  busy: [4429, 'No free live slot'],
  silent: [4408, 'No audio'],
  limit: [4410, 'Broadcast time limit'],
  transcoder: [4503, 'Transcoder unavailable'],
};

// The owner's ticket travels in the first frame, never in a URL or access log.
export function createIngestSocket({
  sessions,
  secret,
  origins,
  silenceMs = 15_000,
  maxBroadcastMs = 4 * 60 * 60 * 1000,
}) {
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 });
  sockets.on('connection', (ws) => {
    let session = null;
    let silence;
    const close = (reason) => ws.close(...CLOSE[reason]);
    const authTimer = setTimeout(() => close('ticket'), 5000);
    const limitTimer = setTimeout(() => close('limit'), maxBroadcastMs);
    const send = (message) => {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
    };
    const heard = () => {
      clearTimeout(silence);
      silence = setTimeout(() => close('silent'), silenceMs);
    };
    ws.on('error', () => {});
    ws.on('message', (data, binary) => {
      if (session) {
        if (binary) {
          heard();
          session.write(data);
        }
        return;
      }
      let ticket = null;
      try {
        if (!binary) ticket = readTicket(secret, JSON.parse(data.toString()).ticket);
      } catch {
        // An unreadable first frame is an invalid ticket.
      }
      if (!ticket) return close('ticket');
      clearTimeout(authTimer);
      const result = sessions.start(ticket.radioId);
      if (result.error) return close(result.error);
      session = result.session;
      session.on('listeners', (count) => send({ type: 'listeners', count }));
      session.once('end', (reason) => {
        if (reason === 'transcoder') close('transcoder');
        else ws.close(1000, 'Broadcast ended');
      });
      heard();
      send({ type: 'ready' });
    });
    let alive = true;
    ws.on('pong', () => {
      alive = true;
    });
    const heartbeat = setInterval(() => {
      if (!alive) return ws.terminate();
      alive = false;
      ws.ping();
    }, 20_000);
    heartbeat.unref();
    ws.once('close', () => {
      clearTimeout(authTimer);
      clearTimeout(limitTimer);
      clearTimeout(silence);
      clearInterval(heartbeat);
      session?.stop();
    });
  });
  return {
    upgrade(req, socket, head) {
      if (!origins.includes(req.headers.origin) || sockets.clients.size >= 20) {
        socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
        return;
      }
      sockets.handleUpgrade(req, socket, head, (ws) => sockets.emit('connection', ws));
    },
    close() {
      for (const ws of sockets.clients) ws.terminate();
      sockets.close();
    },
  };
}
