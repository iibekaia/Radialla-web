import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import config from '../../scripts/railway-proxy.cjs';

test('Railway dev proxy validates TLS and keeps production/local session cookies separate', () => {
  const options = config['/api/**'];
  assert.equal(options.target, 'https://radialla-web-production.up.railway.app');
  assert.equal(options.secure, true);
  assert.equal(options.headers.Origin, options.target);
  assert.equal(
    options.bypass({ headers: { host: '127.0.0.1:4201', origin: 'http://127.0.0.1:4201' } }),
    undefined,
  );
  assert.equal(
    options.bypass({ headers: { host: '127.0.0.1:4201', origin: 'https://attacker.example' } }),
    false,
  );
  assert.equal(options.bypass({ headers: { host: 'attacker.example' } }), false);
  const proxy = new EventEmitter();
  options.configure(proxy);
  const headers = new Map();
  const request = {
    setHeader: (key, value) => headers.set(key, value),
    removeHeader: (key) => headers.delete(key),
  };
  proxy.emit('proxyReq', request, {
    headers: { cookie: 'radialla_studio=local; unrelated=private' },
  });
  assert.equal(headers.has('Cookie'), false);
  proxy.emit('proxyReq', request, {
    headers: { cookie: 'radialla_studio=local; radialla_railway_studio=remote; unrelated=private' },
  });
  assert.equal(headers.get('Cookie'), 'radialla_studio=remote');
  const response = {
    headers: {
      'set-cookie': [
        'radialla_studio=remote; HttpOnly; SameSite=Lax; Path=/api/studio; Max-Age=604800; Secure',
      ],
    },
  };
  proxy.emit('proxyRes', response);
  assert.deepEqual(response.headers['set-cookie'], [
    'radialla_railway_studio=remote; HttpOnly; SameSite=Lax; Path=/api/studio; Max-Age=604800',
  ]);
  const logout = {
    headers: {
      'set-cookie': [
        'radialla_studio=; HttpOnly; SameSite=Lax; Path=/api/studio; Max-Age=0; Secure',
      ],
    },
  };
  proxy.emit('proxyRes', logout);
  assert.match(logout.headers['set-cookie'][0], /^radialla_railway_studio=;.*Max-Age=0$/);
});
