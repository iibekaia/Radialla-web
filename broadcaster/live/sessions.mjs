import { EventEmitter } from 'node:events';
import { startTranscoder } from './transcoder.mjs';

/**
 * One transcoded MP3 stream per radio, fanned out to listeners as it arrives. Nothing is
 * recorded: a short backlog only lets a new listener start without waiting for audio.
 */
export function createLiveSessions({
  transcode = startTranscoder,
  maxSessions = 3,
  maxListeners = 50,
  // About two seconds of 128 kbps audio.
  backlogBytes = 32 * 1024,
  slowListenerBytes = 256 * 1024,
} = {}) {
  const sessions = new Map();
  const events = new EventEmitter();

  function start(radioId) {
    if (sessions.has(radioId)) return { error: 'live' };
    if (sessions.size >= maxSessions) return { error: 'busy' };
    const transcoder = transcode();
    const listeners = new Set();
    const backlog = [];
    let backlogSize = 0;
    let ended = false;
    const session = new EventEmitter();
    const end = (reason) => {
      if (ended) return;
      ended = true;
      sessions.delete(radioId);
      transcoder.stop();
      for (const res of listeners) res.end();
      listeners.clear();
      session.emit('end', reason);
      events.emit('change');
    };
    transcoder.output.on('data', (chunk) => {
      backlog.push(chunk);
      backlogSize += chunk.length;
      while (backlogSize > backlogBytes && backlog.length > 1)
        backlogSize -= backlog.shift().length;
      for (const res of listeners) {
        // A listener that cannot keep up is dropped instead of buffering without bound.
        if (res.writableLength > slowListenerBytes) res.destroy();
        else res.write(chunk);
      }
    });
    void transcoder.done.then((error) => end(error ? 'transcoder' : 'ended'));
    session.write = (chunk) => {
      if (!ended) transcoder.input.write(chunk);
    };
    session.stop = () => end('stopped');
    session.listen = (res) => {
      if (listeners.size >= maxListeners) return false;
      res.writeHead(200, {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'no-store',
        'X-Accel-Buffering': 'no',
      });
      // Answer at once, even before the first audio, so players start buffering.
      res.flushHeaders?.();
      for (const chunk of backlog) res.write(chunk);
      listeners.add(res);
      session.emit('listeners', listeners.size);
      res.once('close', () => {
        if (listeners.delete(res)) session.emit('listeners', listeners.size);
      });
      return true;
    };
    sessions.set(radioId, session);
    events.emit('change');
    return { session };
  }

  return {
    start,
    /** 'ok' once the response streams audio; 'missing' or 'full' leave it untouched. */
    listen(radioId, res) {
      const session = sessions.get(radioId);
      if (!session) return 'missing';
      return session.listen(res) ? 'ok' : 'full';
    },
    live: () => [...sessions.keys()],
    subscribe(listener) {
      events.on('change', listener);
      return () => events.off('change', listener);
    },
    stopAll() {
      for (const session of [...sessions.values()]) session.stop();
    },
  };
}
