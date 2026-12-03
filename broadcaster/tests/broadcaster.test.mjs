import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { WebSocket } from 'ws';
import { createTicket } from '@radialla/live-protocol';
import { createBroadcaster } from '../app.mjs';
import { createLiveSessions } from '../live/sessions.mjs';
import { fakeTranscoder } from './fakes.mjs';

const secret = 's'.repeat(32);
const origin = 'http://studio.test';
const radio = 'radialla-01234567-89ab-cdef-0123-456789abcdef';

async function start(ingest = {}) {
  const sessions = createLiveSessions({ transcode: fakeTranscoder });
  const server = createBroadcaster({ sessions, secret, origins: [origin], ingest });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `127.0.0.1:${server.address().port}`;
  return {
    base: 'http://' + base,
    sessions,
    socket: (headers = { Origin: origin }) => new WebSocket(`ws://${base}/ingest`, { headers }),
    close: () => {
      server.closeAllConnections();
      return new Promise((resolve) => server.close(resolve));
    },
  };
}
const message = async (ws) => JSON.parse((await once(ws, 'message'))[0].toString());
const closed = async (ws) => (await once(ws, 'close'))[0];
async function goLive(app, radioId = radio) {
  const ws = app.socket();
  await once(ws, 'open');
  const ready = message(ws);
  ws.send(JSON.stringify({ ticket: createTicket(secret, radioId) }));
  assert.deepEqual(await ready, { type: 'ready' });
  return ws;
}

test('the owner goes live with a ticket and listeners hear the audio as it arrives', async () => {
  const app = await start();
  try {
    for (const path of ['/health', '/api/health'])
      assert.deepEqual(await (await fetch(app.base + path)).json(), { status: 'ok', live: 0 });
    assert.equal((await fetch(`${app.base}/live/${radio}`)).status, 404);
    const ws = await goLive(app);
    assert.deepEqual(app.sessions.live(), [radio]);
    const counted = message(ws);
    const response = await fetch(`${app.base}/live/${radio}`);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('content-type'), 'audio/mpeg');
    assert.deepEqual(await counted, { type: 'listeners', count: 1 });
    const reader = response.body.getReader();
    ws.send(Buffer.from('mp3 frames'));
    assert.equal(new TextDecoder().decode((await reader.read()).value), 'mp3 frames');
    ws.close();
    assert.equal((await reader.read()).done, true);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.deepEqual(app.sessions.live(), []);
  } finally {
    await app.close();
  }
});

test('ingest rejects other origins, bad tickets, a second broadcast and silence', async () => {
  const app = await start({ silenceMs: 300 });
  try {
    const foreign = app.socket({ Origin: 'https://attacker.example' });
    const [, response] = await once(foreign, 'unexpected-response');
    assert.equal(response.statusCode, 403);
    for (const frame of [JSON.stringify({ ticket: createTicket('x'.repeat(32), radio) }), 'nope']) {
      const ws = app.socket();
      await once(ws, 'open');
      ws.send(frame);
      assert.equal(await closed(ws), 4401);
    }
    const live = await goLive(app);
    const silenced = closed(live);
    const second = app.socket();
    await once(second, 'open');
    second.send(JSON.stringify({ ticket: createTicket(secret, radio) }));
    assert.equal(await closed(second), 4409);
    // No audio for silenceMs ends the broadcast.
    assert.equal(await silenced, 4408);
  } finally {
    await app.close();
  }
});

test('only GET is served and unknown paths are not found', async () => {
  const app = await start();
  try {
    assert.equal((await fetch(`${app.base}/live/${radio}`, { method: 'POST' })).status, 405);
    assert.equal((await fetch(`${app.base}/live/not-a-radio`)).status, 404);
  } finally {
    await app.close();
  }
});
