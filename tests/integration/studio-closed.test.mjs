import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { get } from 'node:http';
import { createApp } from '../../server/app.mjs';
import { createStudioRepository } from '../../server/studio/repository.mjs';

const account = { email: 'owner@example.com', password: 'a-secure-passphrase-123' };

async function start(config) {
  const server = createApp([], { studioOrigin: 'https://studio.example', ...config });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    close: () => new Promise((resolve) => server.close(resolve)),
    api: (path, method = 'GET', data, cookie = '') =>
      fetch(base + '/api/studio/' + path, {
        method,
        headers: { 'Content-Type': 'application/json', Cookie: cookie },
        body: data && JSON.stringify(data),
      }),
    // Native HTTP sends the custom Host unchanged (fetch may normalize it).
    page: (path, host = 'studio.example') =>
      new Promise((resolve, reject) => {
        get(base + path, { headers: { Host: host } }, (response) => {
          let body = '';
          response.on('data', (chunk) => (body += chunk));
          response.on('error', reject);
          response.on('end', () =>
            resolve({ status: response.statusCode, headers: response.headers, body }),
          );
        }).on('error', reject);
      }),
  };
}

test('closing Studio signs everyone out, refuses sign-in and keeps the accounts', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'radialla-closed-'));
  const open = (studioClosed) =>
    start({
      studioClosed,
      studioRepository: createStudioRepository(join(directory, 'studio.sqlite')),
    });
  let app = await open(false);
  try {
    const registered = await app.api('register', 'POST', account);
    const cookie = registered.headers.get('set-cookie').split(';')[0];
    assert.equal((await app.api('session', 'GET', undefined, cookie)).status, 200);
    await app.close();

    app = await open(true);
    for (const [path, method] of [
      ['session', 'GET'],
      ['radios', 'GET'],
      ['radios', 'POST'],
    ]) {
      const response = await app.api(path, method, method === 'POST' ? {} : undefined, cookie);
      assert.equal(response.status, 401, `${method} ${path}`);
      assert.deepEqual(await response.json(), { error: 'signInRequired' });
      assert.match(response.headers.get('set-cookie'), /^radialla_studio=; .*Max-Age=0/);
    }
    for (const path of ['login', 'register']) {
      const response = await app.api(path, 'POST', account);
      assert.equal(response.status, 503, path);
      assert.deepEqual(await response.json(), { error: 'maintenance' });
    }
    await app.close();

    app = await open(false);
    assert.equal((await app.api('session', 'GET', undefined, cookie)).status, 401);
    assert.equal((await app.api('login', 'POST', account)).status, 200);
  } finally {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  }
});

test('a closed Studio answers its addresses with the maintenance page only', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'radialla-closed-'));
  const web = join(directory, 'web');
  const studio = join(directory, 'studio');
  await mkdir(web);
  await mkdir(join(studio, 'fonts'), { recursive: true });
  await writeFile(join(web, 'index.html'), 'Listener');
  await writeFile(join(studio, 'index.html'), 'Creator Studio');
  await writeFile(join(studio, 'maintenance.html'), 'Maintenance');
  await writeFile(join(studio, 'main.js'), 'Bundle');
  await writeFile(join(studio, 'radio-logo-128.png'), 'Logo');
  await writeFile(join(studio, 'fonts/dachi-the-lynx.otf'), 'Font');
  const app = await start({
    studioClosed: true,
    staticRoot: web,
    studioRoot: studio,
    webOrigin: 'https://listener.example',
  });
  try {
    for (const path of ['/', '/login', '/register', '/radios/radialla-one/live']) {
      const page = await app.page(path);
      assert.equal(page.status, 200, path);
      assert.equal(page.body, 'Maintenance', path);
      assert.equal(page.headers['cache-control'], 'no-store', path);
    }
    assert.equal((await app.page('/studio/radios', 'localhost')).body, 'Maintenance');
    assert.equal((await app.page('/studio/', 'localhost')).body, 'Maintenance');
    assert.equal((await app.page('/studio/radio-logo-128.png')).body, 'Logo');
    assert.equal((await app.page('/studio/fonts/dachi-the-lynx.otf')).body, 'Font');
    for (const path of ['/studio/main.js', '/studio/index.html'])
      assert.equal((await app.page(path)).status, 404, path);
    // The listener site keeps working, including links to stations on the Studio host.
    assert.equal((await app.page('/', 'listener.example')).body, 'Listener');
    assert.equal(
      (await app.page('/?station=abc')).headers.location,
      'https://listener.example/?station=abc',
    );
  } finally {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  }
});
