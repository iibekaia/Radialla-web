import { createStatus, HEARTBEAT_MS, STATUS_HEADER, STATUS_PATH } from '@radialla/live-protocol';

/** Tells the API which radios are on air: right after every change, then on a heartbeat. */
export function createStatusReporter({
  sessions,
  apiUrl,
  secret,
  fetcher = fetch,
  interval = HEARTBEAT_MS,
}) {
  const url = new URL(STATUS_PATH, apiUrl);
  let pending = null;
  let again = false;
  function send() {
    if (pending) {
      again = true;
      return pending;
    }
    const { body, signature } = createStatus(secret, sessions.live());
    pending = fetcher(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', [STATUS_HEADER]: signature },
      body,
      signal: AbortSignal.timeout(5000),
    })
      .then(() => {})
      .catch(() => {
        // The next heartbeat retries; the API forgets stale live radios on its own.
      })
      .finally(() => {
        pending = null;
        if (again) {
          again = false;
          void send();
        }
      });
    return pending;
  }
  const unsubscribe = sessions.subscribe(() => void send());
  const timer = setInterval(() => void send(), interval);
  timer.unref();
  return {
    send,
    stop() {
      clearInterval(timer);
      unsubscribe();
    },
  };
}
