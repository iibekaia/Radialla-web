import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { get } from 'node:http';
import { createApp } from '../../server/app.mjs';

test('Studio host serves the creator app at root, preserves assets/API, and links to the listener', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'radialla-domains-'));
  const web = join(directory, 'web');
  const studio = join(directory, 'studio');
  await mkdir(web);
  await mkdir(studio);
  await writeFile(join(web, 'index.html'), '<title>Listener</title>');
  await writeFile(
    join(studio, 'index.html'),
    '<base href="/studio/"><title>Creator Studio</title>',
  );
  await writeFile(join(studio, 'main.js'), 'console.log("Studio");');
  const server = createApp([], {
    staticRoot: web,
    studioRoot: studio,
    studioOrigin: 'https://studio.example',
    webOrigin: 'https://listener.example',
    legacyOrigin: 'https://legacy.example',
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  // Use native HTTP so the custom Host is sent unchanged (fetch may normalize it).
  const request = (path, host) =>
    new Promise((resolve, reject) => {
      get(base + path, { headers: { Host: host } }, (response) => {
        const chunks = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('error', reject);
        response.on('end', () =>
          resolve(
            new Response(Buffer.concat(chunks), {
              status: response.statusCode,
              headers: response.headers,
            }),
          ),
        );
      }).on('error', reject);
    });
  try {
    const page = await request('/', 'studio.example');
    assert.equal(page.status, 200);
    assert.match(await page.text(), /Creator Studio/);
    assert.match(await (await request('/studio/main.js', 'studio.example')).text(), /Studio/);
    const config = await (await request('/studio/config.json', 'studio.example')).json();
    assert.equal(config.listenerBaseUrl, 'https://listener.example');
    assert.equal(config.apiBaseUrl, '');
    assert.equal(
      (await request('/studio/?test=1', 'studio.example')).headers.get('location'),
      '/?test=1',
    );
    assert.equal(
      (await request('/?station=radialla-test', 'studio.example')).headers.get('location'),
      'https://listener.example/?station=radialla-test',
    );
    assert.equal((await request('/api/health', 'studio.example')).status, 200);
    assert.equal((await request('/api/studio/session', 'studio.example')).status, 401);
    assert.equal((await request('/api/health', 'legacy.example')).status, 200);
    assert.equal(
      (await request('/?station=abc', 'legacy.example')).headers.get('location'),
      'https://listener.example/?station=abc',
    );
    assert.equal(
      (await request('/ka/?station=abc', 'legacy.example')).headers.get('location'),
      'https://listener.example/ka/?station=abc',
    );
    assert.equal(
      (await request('/studio/', 'legacy.example')).headers.get('location'),
      'https://studio.example/',
    );
    assert.match(await (await request('/', 'localhost')).text(), /Listener/);
    assert.match(await (await request('/studio/', 'localhost')).text(), /Creator Studio/);
    assert.equal(
      (await request('/?next=https://attacker.example', 'legacy.example')).headers.get('location'),
      'https://listener.example/?next=https://attacker.example',
    );

    // Reloading or sharing a Studio page URL opens the app on that page.
    for (const path of ['/radios', '/radios/new', '/radios/radialla-one/edit', '/login']) {
      const deepLink = await request(path, 'studio.example');
      assert.equal(deepLink.status, 200, path);
      assert.match(await deepLink.text(), /Creator Studio/);
    }
    assert.match(
      await (await request('/studio/radios/radialla-one/edit', 'localhost')).text(),
      /Creator Studio/,
    );
    assert.equal((await request('/studio/missing.js', 'localhost')).status, 404);
    assert.equal((await request('/studio', 'localhost')).headers.get('location'), '/studio/');
    // Shared-host page URLs move to the Studio domain without leaving it.
    assert.equal(
      (await request('/studio/radios/new?x=1', 'studio.example')).headers.get('location'),
      '/radios/new?x=1',
    );
    assert.equal(
      (await request('/studio//attacker.example/radios', 'studio.example')).headers.get('location'),
      '/attacker.example/radios',
    );
    assert.equal(
      (await request('/studio/radios', 'legacy.example')).headers.get('location'),
      'https://studio.example/radios',
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await rm(directory, { recursive: true, force: true });
  }
});
