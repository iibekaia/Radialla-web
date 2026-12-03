import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../../server/app.mjs';
import { createStudioRepository } from '../../server/studio/repository.mjs';
import { validStationCatalog } from '../../web/src/app/core/catalog/live-catalog.mjs';

const draft = {
  name: 'City Radio',
  tagline: 'Our sound',
  description: 'Independent music and stories from our city.',
  genre: 'Jazz',
  language: 'Georgian',
  countryCode: 'GE',
  city: 'Tbilisi',
  region: '',
  address: 'Private address',
  timezone: 'Asia/Tbilisi',
  website: '',
  imageUrl: '',
  contactEmail: 'private@example.com',
  latitude: 41.7151,
  longitude: 44.8271,
  publicLocation: true,
};
async function start(config = {}) {
  const server = createApp([], { secureCookies: false, ...config });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    server,
    base,
    close: () => new Promise((resolve) => server.close(resolve)),
    request: (path, method = 'GET', data, cookie = '', extra = {}) =>
      fetch(base + path, {
        method,
        headers: { 'Content-Type': 'application/json', Cookie: cookie, ...extra },
        body: data === undefined ? undefined : JSON.stringify(data),
      }),
  };
}
async function register(app, email = 'owner@example.com') {
  const response = await app.request('/api/studio/register', 'POST', {
    email,
    password: 'a-secure-passphrase-123',
  });
  assert.equal(response.status, 201);
  assert.match(response.headers.get('set-cookie'), /HttpOnly; SameSite=Lax/);
  const { user } = await response.json();
  assert.equal(user.password, undefined);
  assert.equal(user.email, email);
  assert.equal('name' in user, false);
  return response.headers.get('set-cookie').split(';')[0];
}

test('Studio contract: registration, live publication, ownership, deletion, logout', async () => {
  const app = await start();
  const abort = new AbortController();
  let reader;
  try {
    assert.equal((await app.request('/api/studio/radios')).status, 401);
    assert.equal((await app.request('/api/studio/radios', 'POST', draft)).status, 401);
    const cookie = await register(app);
    assert.equal((await app.request('/api/studio/session', 'GET', undefined, cookie)).status, 200);
    const stream = await fetch(app.base + '/api/community-events', { signal: abort.signal });
    assert.equal(stream.headers.get('content-type'), 'text/event-stream');
    reader = stream.body.getReader();
    await reader.read();
    const changed = reader.read();
    const response = await app.request('/api/studio/radios', 'POST', draft, cookie);
    assert.equal(response.status, 201);
    const { radio } = await response.json();
    assert.ok(new TextDecoder().decode((await changed).value).includes('data: {}'));
    const catalogResponse = await app.request('/api/community-stations');
    assert.equal(catalogResponse.headers.get('cache-control'), 'no-store');
    const catalog = await catalogResponse.json();
    assert.equal(validStationCatalog(catalog), true);
    assert.equal(catalog[0].id, radio.id);
    assert.equal(catalog[0].streamUrl, null);
    assert.equal(catalog[0].status, 'not-broadcasting');
    assert.equal(catalog[0].latitude, draft.latitude);
    assert.equal(catalog[0].contactEmail, undefined);
    assert.equal(catalog[0].address, undefined);
    const other = await register(app, 'another@example.com');
    const radioPath = '/api/studio/radios/' + radio.id;
    const corrected = { ...draft, name: 'Updated City Radio', longitude: 44.84002 };
    assert.equal((await app.request(radioPath, 'PUT', corrected)).status, 401);
    assert.equal((await app.request(radioPath, 'PUT', corrected, other)).status, 404);
    assert.equal(
      (await app.request(radioPath, 'PUT', { ...corrected, longitude: 181 }, cookie)).status,
      400,
    );
    // The shared check misses some reserved IPv6 ranges; the API applies the relay's public test.
    const privateStream = await app.request(
      radioPath,
      'PUT',
      { ...corrected, streamUrl: 'http://[2001:db8::1]/live' },
      cookie,
    );
    assert.equal(privateStream.status, 400);
    assert.deepEqual((await privateStream.json()).fields, { streamUrl: 'private' });
    const editedEvent = reader.read();
    const updatedResponse = await app.request(
      radioPath,
      'PUT',
      { ...corrected, id: 'fake', streamUrl: 'https://stream.example/live', createdAt: 'fake' },
      cookie,
    );
    assert.equal(updatedResponse.status, 200);
    const updated = (await updatedResponse.json()).radio;
    assert.equal(updated.id, radio.id);
    assert.equal(updated.createdAt, radio.createdAt);
    assert.equal(updated.name, corrected.name);
    assert.equal(updated.status, 'broadcasting');
    assert.ok(updated.updatedAt);
    assert.ok(new TextDecoder().decode((await editedEvent).value).includes('data: {}'));
    const updatedCatalog = await (await app.request('/api/community-stations')).json();
    assert.equal(updatedCatalog.length, 1);
    assert.equal(updatedCatalog[0].longitude, corrected.longitude);
    assert.equal(updatedCatalog[0].streamUrl, 'https://stream.example/live');
    assert.equal(updatedCatalog[0].status, 'broadcasting');
    assert.equal(validStationCatalog(updatedCatalog), true);
    assert.equal(updatedCatalog[0].contactEmail, undefined);
    assert.equal(
      (await app.request('/api/studio/radios/' + radio.id, 'DELETE', {}, other)).status,
      404,
    );
    assert.equal(
      (await app.request('/api/studio/radios/' + radio.id, 'DELETE', {}, cookie)).status,
      200,
    );
    assert.deepEqual(await (await app.request('/api/community-stations')).json(), []);
    await app.request('/api/studio/logout', 'POST', {}, cookie);
    assert.equal((await app.request('/api/studio/session', 'GET', undefined, cookie)).status, 401);
  } finally {
    abort.abort();
    await reader?.cancel().catch(() => {});
    await app.close();
  }
});

test('Studio validates requests, rejects cross-site writes and limits each owner to five radios', async () => {
  const app = await start();
  try {
    assert.equal(
      (
        await app.request('/api/studio/register', 'POST', {}, '', {
          Origin: 'https://attacker.example',
        })
      ).status,
      403,
    );
    assert.equal(
      (await app.request('/api/studio/register', 'POST', {}, '', { 'Content-Type': 'text/plain' }))
        .status,
      415,
    );
    const cookie = await register(app);
    const invalid = await app.request(
      '/api/studio/radios',
      'POST',
      { ...draft, latitude: '' },
      cookie,
    );
    assert.equal(invalid.status, 400);
    assert.equal((await invalid.json()).fields.latitude, 'coordinate');
    for (let i = 0; i < 5; i++)
      assert.equal((await app.request('/api/studio/radios', 'POST', draft, cookie)).status, 201);
    const first = (await (await app.request('/api/studio/radios', 'GET', undefined, cookie)).json())
      .radios[0];
    assert.equal(
      (
        await app.request(
          '/api/studio/radios/' + first.id,
          'PUT',
          { ...draft, name: 'Edited at quota' },
          cookie,
        )
      ).status,
      200,
    );
    assert.equal((await app.request('/api/studio/radios', 'POST', draft, cookie)).status, 409);
    assert.equal(
      (
        await app.request('/api/studio/login', 'POST', {
          email: 'owner@example.com',
          password: 'incorrect-password',
        })
      ).status,
      401,
    );
  } finally {
    await app.close();
  }
});

test('accounts, sessions and radio profiles survive an API restart', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'radialla-studio-'));
  const filename = join(directory, 'studio.sqlite');
  let app = await start({ studioRepository: createStudioRepository(filename) });
  try {
    const cookie = await register(app);
    const { radio } = await (await app.request('/api/studio/radios', 'POST', draft, cookie)).json();
    await app.request(
      '/api/studio/radios/' + radio.id,
      'PUT',
      { ...draft, longitude: 44.84002 },
      cookie,
    );
    await app.close();
    app = await start({ studioRepository: createStudioRepository(filename) });
    assert.equal((await app.request('/api/studio/session', 'GET', undefined, cookie)).status, 200);
    assert.equal((await (await app.request('/api/community-stations')).json()).length, 1);
    assert.equal(
      (await (await app.request('/api/community-stations')).json())[0].longitude,
      44.84002,
    );
    const login = await app.request('/api/studio/login', 'POST', {
      email: 'owner@example.com',
      password: 'a-secure-passphrase-123',
    });
    assert.equal(login.status, 200);
  } finally {
    await app.close();
    await rm(directory, { recursive: true, force: true });
  }
});
