import { StudioError, SESSION_SECONDS } from './service.mjs';

const COOKIE = 'radialla_studio';
export function createStudioRoutes(
  service,
  { webOrigin, studioOrigin, secureCookies = true, closed = false } = {},
) {
  const limits = new Map();
  function rateLimit(req, auth) {
    const now = Date.now();
    for (const [key, entry] of limits) if (entry.until <= now) limits.delete(key);
    const key = `${req.socket.remoteAddress}:${auth ? 'auth' : 'write'}`;
    if (!limits.has(key)) {
      if (limits.size >= 2000) throw new StudioError(429, 'busy');
      limits.set(key, { count: 0, until: now + 15 * 60000 });
    }
    if (++limits.get(key).count > (auth ? 25 : 100)) throw new StudioError(429, 'busy');
  }
  const cookie = (token, age) =>
    `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/api/studio; Max-Age=${age}${secureCookies ? '; Secure' : ''}`;
  return async (req, res, path) => {
    res.setHeader('Cache-Control', 'no-store');
    const send = (data, status = 200) => {
      res.writeHead(status);
      res.end(JSON.stringify(data));
    };
    const origin = req.headers.origin;
    const sameOrigin =
      origin === `https://${req.headers.host}` ||
      (!secureCookies && origin === `http://${req.headers.host}`);
    if (origin && !sameOrigin && origin !== webOrigin && origin !== studioOrigin)
      return send({ error: 'origin' }, 403);
    if (origin) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      res.end();
      return;
    }
    if (closed) {
      res.setHeader('Set-Cookie', cookie('', 0));
      // An open tab treats 401 as an ended session and leaves its workspace.
      return ['/api/studio/register', '/api/studio/login'].includes(path)
        ? send({ error: 'maintenance' }, 503)
        : send({ error: 'signInRequired' }, 401);
    }
    const token =
      (req.headers.cookie || '')
        .split(';')
        .map((c) => c.trim())
        .find((c) => c.startsWith(COOKIE + '='))
        ?.slice(COOKIE.length + 1) || '';
    try {
      if (req.method === 'GET' && path === '/api/studio/session')
        return send({ user: service.current(token) });
      if (req.method === 'GET' && path === '/api/studio/radios')
        return send({ radios: service.mine(token) });
      if (!['POST', 'PUT', 'DELETE'].includes(req.method)) return send({ error: 'method' }, 405);
      rateLimit(req, path.endsWith('/register') || path.endsWith('/login'));
      // A browser cross-site form cannot send JSON without a successful preflight.
      if (!req.headers['content-type']?.startsWith('application/json'))
        throw new StudioError(415, 'jsonRequired');
      const chunks = [];
      let size = 0;
      for await (const chunk of req) {
        size += chunk.length;
        if (size > 12000) throw new StudioError(413, 'bodyTooLarge');
        chunks.push(chunk);
      }
      const raw = Buffer.concat(chunks).toString('utf8');
      let body;
      try {
        body = JSON.parse(raw || '{}');
      } catch {
        throw new StudioError(400, 'invalidJson');
      }
      if (!body || typeof body !== 'object' || Array.isArray(body))
        throw new StudioError(400, 'invalidJson');
      if (req.method === 'POST' && ['/api/studio/register', '/api/studio/login'].includes(path)) {
        const result = await service[path.endsWith('/register') ? 'register' : 'login'](body);
        res.setHeader('Set-Cookie', cookie(result.token, SESSION_SECONDS));
        return send({ user: result.user }, path.endsWith('/register') ? 201 : 200);
      }
      if (req.method === 'POST' && path === '/api/studio/logout') {
        service.logout(token);
        res.setHeader('Set-Cookie', cookie('', 0));
        return send({ ok: true });
      }
      if (req.method === 'POST' && path === '/api/studio/radios')
        return send({ radio: service.create(token, body) }, 201);
      if (
        req.method === 'POST' &&
        /^\/api\/studio\/radios\/radialla-[a-f0-9-]{36}\/live-ticket$/.test(path)
      )
        return send(service.liveTicket(token, path.split('/').at(-2)));
      if (
        req.method === 'PUT' &&
        /^\/api\/studio\/radios\/radialla-[a-f0-9-]{36}\/visibility$/.test(path)
      )
        return send({ radio: service.setVisibility(token, path.split('/').at(-2), body.hidden) });
      if (req.method === 'PUT' && /^\/api\/studio\/radios\/radialla-[a-f0-9-]{36}$/.test(path))
        return send({ radio: service.update(token, path.split('/').at(-1), body) });
      if (req.method === 'DELETE' && /^\/api\/studio\/radios\/radialla-[a-f0-9-]{36}$/.test(path)) {
        service.remove(token, path.split('/').at(-1));
        return send({ ok: true });
      }
      send({ error: 'notFound' }, 404);
    } catch (error) {
      send(
        {
          error: error instanceof StudioError ? error.message : 'unavailable',
          fields: error instanceof StudioError ? error.fields : undefined,
        },
        error instanceof StudioError ? error.status : 500,
      );
    }
  };
}
