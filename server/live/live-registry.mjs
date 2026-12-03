import { EventEmitter } from 'node:events';
import { LIVE_EXPIRY_MS } from '@radialla/live-protocol';

/**
 * Radios the broadcaster reports on air, kept in memory only. When heartbeats stop (a crash
 * or redeploy) the list empties by itself, so listeners never see a radio stuck on air.
 */
export function createLiveRegistry({ broadcasterUrl = '', expiryMs = LIVE_EXPIRY_MS } = {}) {
  const events = new EventEmitter();
  let live = new Set();
  let reportedAt = 0;
  let expiry;
  const update = (next) => {
    const changed = next.size !== live.size || [...next].some((id) => !live.has(id));
    live = next;
    if (changed) events.emit('change');
  };
  return {
    /** Applies a heartbeat; an older one arriving late is ignored. */
    report(ids, at) {
      if (at < reportedAt) return;
      reportedAt = at;
      clearTimeout(expiry);
      update(new Set(ids));
      expiry = setTimeout(() => update(new Set()), expiryMs);
      expiry.unref();
    },
    url: (id) =>
      broadcasterUrl && live.has(id) ? `${broadcasterUrl}/live/${encodeURIComponent(id)}` : null,
    subscribe(listener) {
      events.on('change', listener);
      return () => events.off('change', listener);
    },
    close() {
      clearTimeout(expiry);
    },
  };
}
