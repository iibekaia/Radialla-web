import test from 'node:test';
import assert from 'node:assert/strict';
import { RETRY_DELAYS, retrying } from './retry.mjs';

test('a failed request waits each delay in turn and returns the first answer', async () => {
  const waits = [];
  const retries = [];
  let calls = 0;
  const result = await retrying(
    async () => {
      if (++calls < 3) throw Error(`stall ${calls}`);
      return 'rows';
    },
    {
      delays: [5, 20, 60],
      wait: async (ms) => waits.push(ms),
      onRetry: (error, delay) => retries.push([error.message, delay]),
    },
  );
  assert.equal(result, 'rows');
  assert.equal(calls, 3);
  assert.deepEqual(waits, [5, 20]);
  assert.deepEqual(retries, [
    ['stall 1', 5],
    ['stall 2', 20],
  ]);
});

test('the last error is thrown once the delays run out', async () => {
  let calls = 0;
  await assert.rejects(
    retrying(
      async () => {
        throw Error(`offline ${++calls}`);
      },
      { delays: [1, 1], wait: async () => {} },
    ),
    /offline 3/,
  );
  assert.equal(calls, 3);
});

test('the build waits 5 and then 20 seconds before giving up', () => {
  assert.deepEqual(RETRY_DELAYS, [5000, 20000]);
});
