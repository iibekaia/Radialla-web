import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../app.mjs';
test('catalog contract, health, CORS and route boundaries', async () => {
  const stations = [{ id: 'demo' }];
  const server = createApp(stations, { webOrigin: 'https://radialla.example' });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const r = await fetch(base + '/api/stations', {
      headers: { Origin: 'https://radialla.example' },
    });
    assert.deepEqual(await r.json(), stations);
    assert.equal(r.headers.get('access-control-allow-origin'), 'https://radialla.example');
    assert.equal(
      (
        await fetch(base + '/api/stations', { headers: { Origin: 'https://other.example' } })
      ).headers.get('access-control-allow-origin'),
      null,
    );
    assert.equal((await fetch(base + '/missing')).status, 404);
    assert.equal((await fetch(base + '/api/stations', { method: 'POST' })).status, 405);
    assert.equal((await (await fetch(base + '/api/health')).json()).status, 'ok');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('now-playing exposes metadata only by station UUID and degrades to empty', async () => {
  const id = '01234567-89ab-cdef-0123-456789abcdef';
  const calls = [];
  const server = createApp([], {
    metadataProvider: async (value) => {
      calls.push(value);
      return { artist: 'Artist', title: 'Song' };
    },
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const response = await fetch(base + '/api/now-playing?station=' + id);
    assert.deepEqual(await response.json(), { track: { artist: 'Artist', title: 'Song' } });
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal((await fetch(base + '/api/now-playing?station=http://127.0.0.1')).status, 400);
    assert.equal((await fetch(base + '/api/now-playing')).status, 400);
    assert.deepEqual(calls, [id]);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('static hosting serves language pages, SEO files and directory redirects', async () => {
  const { mkdtemp, mkdir, writeFile, rm } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { join } = await import('node:path');
  const root = await mkdtemp(join(tmpdir(), 'radialla-static-'));
  await mkdir(join(root, 'ru'));
  await writeFile(join(root, 'index.html'), '<html lang="ka"></html>');
  await writeFile(join(root, 'ru', 'index.html'), '<html lang="ru"></html>');
  await writeFile(join(root, 'robots.txt'), 'User-agent: *\n');
  await writeFile(join(root, 'sitemap.xml'), '<urlset/>');
  const server = createApp([], { staticRoot: root });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}`;
    const home = await fetch(base + '/?station=x');
    assert.equal(home.headers.get('content-type'), 'text/html; charset=utf-8');
    assert.equal(await home.text(), '<html lang="ka"></html>');
    const ru = await fetch(base + '/ru/');
    assert.equal(ru.status, 200);
    assert.equal(await ru.text(), '<html lang="ru"></html>');
    const redirect = await fetch(base + '/ru?station=x', { redirect: 'manual' });
    assert.equal(redirect.status, 301);
    assert.equal(redirect.headers.get('location'), '/ru/?station=x');
    const robots = await fetch(base + '/robots.txt');
    assert.equal(robots.headers.get('content-type'), 'text/plain; charset=utf-8');
    const sitemap = await fetch(base + '/sitemap.xml');
    assert.equal(sitemap.headers.get('content-type'), 'application/xml; charset=utf-8');
    assert.equal((await fetch(base + '/de/')).status, 404);
    // A site with a 404 page answers unknown addresses with it; API routes keep their own.
    await writeFile(join(root, '404.html'), '<html lang="en">not found</html>');
    const missing = await fetch(base + '/en/radio/georgia/gone-12345678/');
    assert.equal(missing.status, 404);
    assert.equal(missing.headers.get('content-type'), 'text/html; charset=utf-8');
    assert.equal(await missing.text(), '<html lang="en">not found</html>');
    const api = await fetch(base + '/api/missing');
    assert.equal(api.status, 404);
    assert.notEqual(await api.text(), '<html lang="en">not found</html>');
    // An encoded slash must never become a protocol-relative (off-site) redirect.
    const encoded = await fetch(base + '/%2Fru', { redirect: 'manual' });
    assert.ok(!encoded.headers.get('location')?.startsWith('//'));
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await rm(root, { recursive: true, force: true });
  }
});
