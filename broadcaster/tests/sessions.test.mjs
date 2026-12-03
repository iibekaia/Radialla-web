import test from 'node:test';
import assert from 'node:assert/strict';
import { createLiveSessions } from '../live/sessions.mjs';
import { fakeTranscoder, FakeResponse, tick } from './fakes.mjs';

const radio = 'radialla-01234567-89ab-cdef-0123-456789abcdef';

test('one live session per radio, within the session limit', () => {
  const sessions = createLiveSessions({ transcode: fakeTranscoder, maxSessions: 2 });
  let changes = 0;
  sessions.subscribe(() => changes++);
  assert.ok(sessions.start(radio).session);
  assert.deepEqual(sessions.start(radio), { error: 'live' });
  assert.ok(sessions.start('radialla-two').session);
  assert.deepEqual(sessions.start('radialla-three'), { error: 'busy' });
  assert.deepEqual(sessions.live(), [radio, 'radialla-two']);
  assert.equal(changes, 2);
  assert.equal(sessions.listen('radialla-missing', new FakeResponse()), 'missing');
});

test('listeners get recent audio first, then live audio; stopping ends every listener', async () => {
  const sessions = createLiveSessions({ transcode: fakeTranscoder, backlogBytes: 4 });
  const { session } = sessions.start(radio);
  const counts = [];
  session.on('listeners', (count) => counts.push(count));
  session.write(Buffer.from('ab'));
  session.write(Buffer.from('cd'));
  session.write(Buffer.from('ef'));
  await tick();
  const listener = new FakeResponse();
  assert.equal(sessions.listen(radio, listener), 'ok');
  assert.equal(listener.headers['Content-Type'], 'audio/mpeg');
  // Only the backlog that fits (4 bytes) is replayed.
  assert.equal(listener.text(), 'cdef');
  session.write(Buffer.from('gh'));
  await tick();
  assert.equal(listener.text(), 'cdefgh');
  const ended = new Promise((resolve) => session.once('end', resolve));
  session.stop();
  assert.equal(await ended, 'stopped');
  assert.equal(listener.ended, true);
  assert.deepEqual(sessions.live(), []);
  assert.deepEqual(counts, [1, 0]);
});

test('slow listeners are dropped and the listener limit holds', async () => {
  const sessions = createLiveSessions({
    transcode: fakeTranscoder,
    maxListeners: 2,
    slowListenerBytes: 10,
  });
  const { session } = sessions.start(radio);
  const slow = new FakeResponse();
  const fast = new FakeResponse();
  sessions.listen(radio, slow);
  sessions.listen(radio, fast);
  assert.equal(sessions.listen(radio, new FakeResponse()), 'full');
  slow.writableLength = 11;
  session.write(Buffer.from('audio'));
  await tick();
  assert.equal(slow.destroyed, true);
  assert.equal(fast.text(), 'audio');
  assert.equal(sessions.listen(radio, new FakeResponse()), 'ok');
});

test('a failed transcoder ends the session and reports why', async () => {
  let transcoder;
  const sessions = createLiveSessions({ transcode: () => (transcoder = fakeTranscoder()) });
  const { session } = sessions.start(radio);
  const ended = new Promise((resolve) => session.once('end', resolve));
  transcoder.fail(Object.assign(new Error('spawn ffmpeg ENOENT'), { code: 'ENOENT' }));
  assert.equal(await ended, 'transcoder');
  assert.deepEqual(sessions.live(), []);
});
