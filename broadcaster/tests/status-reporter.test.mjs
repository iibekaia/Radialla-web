import test from 'node:test';
import assert from 'node:assert/strict';
import { readStatus, STATUS_HEADER } from '@radialla/live-protocol';
import { createStatusReporter } from '../live/status-reporter.mjs';
import { createLiveSessions } from '../live/sessions.mjs';
import { fakeTranscoder, tick } from './fakes.mjs';

const secret = 's'.repeat(32);

test('every live change is reported to the API as a signed status', async () => {
  const calls = [];
  const sessions = createLiveSessions({ transcode: fakeTranscoder });
  const reporter = createStatusReporter({
    sessions,
    apiUrl: 'https://api.example',
    secret,
    fetcher: async (url, init) => calls.push({ url: String(url), init }),
  });
  try {
    await reporter.send();
    sessions.start('radialla-one');
    await tick();
    await tick();
    assert.equal(calls[0].url, 'https://api.example/api/live/status');
    const statuses = calls.map(({ init }) =>
      readStatus(secret, init.body, init.headers[STATUS_HEADER]),
    );
    assert.deepEqual(
      statuses.map((status) => status.live),
      [[], ['radialla-one']],
    );
  } finally {
    reporter.stop();
  }
});

test('reports in flight are coalesced and failures wait for the next heartbeat', async () => {
  let release;
  let calls = 0;
  const sessions = createLiveSessions({ transcode: fakeTranscoder });
  const reporter = createStatusReporter({
    sessions,
    apiUrl: 'https://api.example',
    secret,
    fetcher: () => {
      calls++;
      return new Promise((_, reject) => (release = () => reject(Error('offline'))));
    },
  });
  try {
    const first = reporter.send();
    reporter.send();
    reporter.send();
    assert.equal(calls, 1);
    release();
    await first;
    await tick();
    // The two requests made while the first was in flight become one follow-up.
    assert.equal(calls, 2);
    release();
  } finally {
    reporter.stop();
  }
});
