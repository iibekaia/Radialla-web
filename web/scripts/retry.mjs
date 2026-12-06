/**
 * Build-time retries for Radio Browser, which runs a single server: a stall there fails both of
 * its addresses at once, so the build waits it out instead of failing the deployment.
 */
export const RETRY_DELAYS = [5000, 20000];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Runs `task`, and after a failure waits the next delay and runs it again, until the delays run
 * out; then the last error is thrown. `onRetry(error, delay)` reports each retry.
 */
export async function retrying(
  task,
  { delays = RETRY_DELAYS, onRetry = () => {}, wait = sleep } = {},
) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await task();
    } catch (error) {
      if (attempt >= delays.length) throw error;
      onRetry(error, delays[attempt]);
      await wait(delays[attempt]);
    }
  }
}

/** Logs a retry in the build output. */
export const logRetry = (what) => (error, delay) =>
  console.warn(
    `SEO: Radio Browser ${what} failed (${error.message}); retrying in ${delay / 1000}s`,
  );
