import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { createStatus, STATUS_HEADER } from '@radialla/live-protocol';
import { createApp } from '../../server/app.mjs';
import { createBroadcaster } from '../../broadcaster/app.mjs';
import { createLiveSessions } from '../../broadcaster/live/sessions.mjs';
import { createStatusReporter } from '../../broadcaster/live/status-reporter.mjs';
import { fakeTranscoder } from '../../broadcaster/tests/fakes.mjs';
import { validStationCatalog } from '../../web/src/app/core/catalog/live-catalog.mjs';

const secret = 'l'.repeat(32);
const studioOrigin = 'http://studio.test';
const draft = {
  name: 'Voice Radio',
  tagline: '',
  description: 'Talk, interviews and stories from Tbilisi.',
  genre: 'Talk',
  language: 'Georgian',
  countryCode: 'GE',
  city: 'Tbilisi',
  region: '',
  address: '',
  timezone: 'Asia/Tbilisi',
  website: '',
  imageUrl: '',
  streamUrl: '',
  contactEmail: 'owner@example.com',
  latitude: 41.7151,
  longitude: 44.8271,
  publicLocation: true,
};
const listen = (server) =>
  new Promise((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve(`http://127.0.0.1:${server.address().port}`)),
  );
const stop = (server) => {
  server.closeAllConnections();
  return new Promise((resolve) => server.close(resolve));
};

async function startPlatform({ live = true, expiryMs } = {}) {
  const sessions = createLiveSessions({ transcode: fakeTranscoder });
  const broadcaster = createBroadcaster({ sessions, secret, origins: [studioOrigin] });
  const broadcasterUrl = await listen(broadcaster);
  const api = createApp([], {
    secureCookies: false,
    studioOrigin,
    live: live ? { secret, broadcasterUrl, expiryMs } : undefined,
  });
  const apiUrl = await listen(api);
  const reporter = createStatusReporter({ sessions, apiUrl, secret });
  const request = (path, method = 'GET', data, cookie = '') =>
    fetch(apiUrl + path, {
      method,
      headers: { 'Content-Type': 'application/json', Cookie: cookie, Origin: studioOrigin },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
  return {
    apiUrl,
    broadcasterUrl,
    request,
    async owner(email = 'owner@example.com') {
      const response = await request('/api/studio/register', 'POST', {
        email,
        password: 'a-secure-passphrase-123',
      });
      const cookie = response.headers.get('set-cookie').split(';')[0];
      const { radio } = await (await request('/api/studio/radios', 'POST', draft, cookie)).json();
      return { cookie, radio };
    },
    station: async (id) =>
      (await (await request('/api/community-stations')).json()).find((s) => s.id === id),
    async close() {
      reporter.stop();
      await stop(broadcaster);
      await stop(api);
    },
  };
}
const until = async (check) => {
  for (let i = 0; i < 100 && !(await check()); i++)
    await new Promise((resolve) => setTimeout(resolve, 20));
  assert.ok(await check());
};

test('Studio goes live through the broadcaster and the catalog follows', async () => {
  const platform = await startPlatform();
  try {
    const { cookie, radio } = await platform.owner();
    assert.equal((await platform.station(radio.id)).status, 'not-broadcasting');
    const ticketResponse = await platform.request(
      `/api/studio/radios/${radio.id}/live-ticket`,
      'POST',
      {},
      cookie,
    );
    assert.equal(ticketResponse.status, 200);
    const { ticket, url } = await ticketResponse.json();
    assert.equal(url, platform.broadcasterUrl.replace('http:', 'ws:') + '/ingest');
    const ws = new WebSocket(url, { headers: { Origin: studioOrigin } });
    await once(ws, 'open');
    const ready = once(ws, 'message');
    ws.send(JSON.stringify({ ticket }));
    assert.equal(JSON.parse((await ready)[0]).type, 'ready');
    // The broadcaster's heartbeat puts the radio on air in the public catalog.
    await until(async () => (await platform.station(radio.id)).liveUrl);
    const station = await platform.station(radio.id);
    assert.equal(station.liveUrl, `${platform.broadcasterUrl}/live/${radio.id}`);
    assert.equal(station.status, 'broadcasting');
    assert.equal(validStationCatalog([station]), true);
    const nowPlaying = await platform.request('/api/now-playing?station=' + radio.id);
    assert.deepEqual(await nowPlaying.json(), { track: null });
    const audio = await fetch(station.liveUrl);
    const reader = audio.body.getReader();
    ws.send(Buffer.from('voice'));
    assert.equal(new TextDecoder().decode((await reader.read()).value), 'voice');
    ws.close();
    await until(async () => !(await platform.station(radio.id)).liveUrl);
    assert.equal((await platform.station(radio.id)).status, 'not-broadcasting');
  } finally {
    await platform.close();
  }
});

test('only the owner gets a ticket, and only when live is configured', async () => {
  const platform = await startPlatform();
  const disabled = await startPlatform({ live: false });
  try {
    const { radio } = await platform.owner();
    const other = await platform.owner('other@example.com');
    const path = `/api/studio/radios/${radio.id}/live-ticket`;
    assert.equal((await platform.request(path, 'POST', {})).status, 401);
    assert.equal((await platform.request(path, 'POST', {}, other.cookie)).status, 404);
    const off = await disabled.owner();
    const response = await disabled.request(
      `/api/studio/radios/${off.radio.id}/live-ticket`,
      'POST',
      {},
      off.cookie,
    );
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error, 'liveUnavailable');
    assert.equal((await disabled.request('/api/live/status', 'POST', {})).status, 404);
  } finally {
    await platform.close();
    await disabled.close();
  }
});

test('the live list accepts only fresh signed heartbeats and expires without them', async () => {
  const platform = await startPlatform({ expiryMs: 150 });
  try {
    const { radio } = await platform.owner();
    const post = (status, signature = status.signature) =>
      fetch(platform.apiUrl + '/api/live/status', {
        method: 'POST',
        headers: { [STATUS_HEADER]: signature },
        body: status.body,
      });
    const forged = createStatus('f'.repeat(32), [radio.id]);
    assert.equal((await post(forged)).status, 401);
    assert.equal((await post(createStatus(secret, [radio.id]), 'bad')).status, 401);
    const now = Date.now();
    assert.equal((await post(createStatus(secret, [radio.id], now))).status, 204);
    assert.ok((await platform.station(radio.id)).liveUrl);
    // A delayed older heartbeat cannot undo a newer one.
    await post(createStatus(secret, [], now - 1000));
    assert.ok((await platform.station(radio.id)).liveUrl);
    await new Promise((resolve) => setTimeout(resolve, 200));
    assert.equal((await platform.station(radio.id)).liveUrl, null);
  } finally {
    await platform.close();
  }
});
