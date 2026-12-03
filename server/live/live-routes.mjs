import { createTicket, readStatus, STATUS_HEADER, STATUS_PATH } from '@radialla/live-protocol';

/** The broadcaster's ingest address for Studio, with a ticket for one radio. */
export function createLiveTickets({ secret, broadcasterUrl }) {
  const ingest = new URL('/ingest', broadcasterUrl);
  ingest.protocol = ingest.protocol === 'https:' ? 'wss:' : 'ws:';
  return (radioId) => ({ ticket: createTicket(secret, radioId), url: ingest.href });
}

/** Signed heartbeats from the broadcaster; nothing else may change the live list. */
export function createLiveStatusRoute({ registry, secret }) {
  return async (req, res, path) => {
    if (path !== STATUS_PATH) return false;
    const reply = (status) => {
      res.writeHead(status);
      res.end(status === 204 ? undefined : '{}');
    };
    if (!secret) return (reply(404), true);
    if (req.method !== 'POST') return (reply(405), true);
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 64 * 1024) return (reply(413), true);
      chunks.push(chunk);
    }
    const status = readStatus(
      secret,
      Buffer.concat(chunks).toString('utf8'),
      req.headers[STATUS_HEADER],
    );
    if (!status) return (reply(401), true);
    registry.report(status.live, status.at);
    reply(204);
    return true;
  };
}
