import { createHmac, timingSafeEqual } from 'node:crypto';

// The API and the broadcaster share LIVE_SECRET and nothing else: no database, no sessions.
// Node-only: browsers never hold the secret.

export const TICKET_SECONDS = 60;
export const HEARTBEAT_MS = 20_000;
/** The API forgets a live radio when heartbeats stop for this long (broadcaster crash). */
export const LIVE_EXPIRY_MS = 60_000;
export const STATUS_HEADER = 'x-radialla-signature';
export const STATUS_MAX_SKEW_MS = 60_000;
export const STATUS_PATH = '/api/live/status';

/** Only outside production, so a local API and broadcaster pair without configuration. */
export const DEVELOPMENT_SECRET = 'radialla-local-development-live-secret';

export function validSecret(secret) {
  return typeof secret === 'string' && secret.length >= 32;
}

// The purpose prefix keeps a ticket signature from ever validating as a status, and vice versa.
const sign = (secret, purpose, text) =>
  createHmac('sha256', secret).update(`${purpose}.${text}`).digest('base64url');
function same(a, b) {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

/** A short-lived permission for the radio's owner to open one broadcast. */
export function createTicket(secret, radioId, now = Date.now()) {
  const body = Buffer.from(JSON.stringify({ radioId, exp: now + TICKET_SECONDS * 1000 })).toString(
    'base64url',
  );
  return `${body}.${sign(secret, 'ticket', body)}`;
}

export function readTicket(secret, ticket, now = Date.now()) {
  if (typeof ticket !== 'string' || ticket.length > 512) return null;
  const [body, signature, extra] = ticket.split('.');
  if (!body || !signature || extra !== undefined || !same(signature, sign(secret, 'ticket', body)))
    return null;
  try {
    const { radioId, exp } = JSON.parse(Buffer.from(body, 'base64url').toString());
    return typeof radioId === 'string' && Number.isFinite(exp) && exp > now ? { radioId } : null;
  } catch {
    return null;
  }
}

/** The broadcaster's heartbeat: the complete list of radios on air right now. */
export function createStatus(secret, live, now = Date.now()) {
  const body = JSON.stringify({ live, at: now });
  return { body, signature: sign(secret, 'status', body) };
}

export function readStatus(secret, body, signature, now = Date.now()) {
  if (typeof body !== 'string' || typeof signature !== 'string') return null;
  if (!same(signature, sign(secret, 'status', body))) return null;
  try {
    const { live, at } = JSON.parse(body);
    if (
      !Array.isArray(live) ||
      live.length > 1000 ||
      !live.every((id) => typeof id === 'string') ||
      !Number.isFinite(at) ||
      Math.abs(now - at) > STATUS_MAX_SKEW_MS
    )
      return null;
    return { live, at };
  } catch {
    return null;
  }
}
