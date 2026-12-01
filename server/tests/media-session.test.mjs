import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MEDIA_ALBUM,
  MediaSessionController,
  mediaArtwork,
  mediaMetadataInit,
  mediaPlaybackState,
} from '../../web/src/app/core/playback/media-session.mjs';

const BASE = 'https://radialla.example/app/';
const station = { name: 'Radio One', imageUrl: 'https://img.example/logo.png' };

class FakeMetadata {
  constructor(init) {
    Object.assign(this, init);
  }
}

function fakeSession(unsupported = []) {
  const handlers = {};
  return {
    metadata: null,
    playbackState: 'none',
    handlers,
    setActionHandler(action, handler) {
      if (unsupported.includes(action)) throw new TypeError(`Unsupported: ${action}`);
      handlers[action] = handler;
    },
  };
}

function fakeActions() {
  const calls = [];
  return {
    calls,
    toggle: () => calls.push('toggle'),
    skip: (delta) => calls.push(`skip:${delta}`),
  };
}

test('artwork includes https station image and resolved app icons', () => {
  assert.deepEqual(mediaArtwork('https://img.example/a.png', BASE), [
    { src: 'https://img.example/a.png' },
    {
      src: 'https://radialla.example/app/android-chrome-192x192.png',
      sizes: '192x192',
      type: 'image/png',
    },
    {
      src: 'https://radialla.example/app/android-chrome-512x512.png',
      sizes: '512x512',
      type: 'image/png',
    },
  ]);
});

test('non-https or missing station images fall back to app icons only', () => {
  for (const imageUrl of [
    'http://img.example/a.png',
    '/local.png',
    '',
    null,
    undefined,
    'not a url',
  ]) {
    const artwork = mediaArtwork(imageUrl, BASE);
    assert.equal(artwork.length, 2, String(imageUrl));
    assert.ok(artwork.every((image) => image.src.startsWith('https://radialla.example/app/')));
  }
});

test('metadata uses the track while playing, with station name as artist fallback', () => {
  assert.deepEqual(
    mediaMetadataInit({
      station,
      track: { title: ' Song ', artist: ' Band ' },
      playing: true,
      country: 'Georgia',
      baseURI: BASE,
    }),
    {
      title: 'Song',
      artist: 'Band',
      album: MEDIA_ALBUM,
      artwork: mediaArtwork(station.imageUrl, BASE),
    },
  );
  const noArtist = mediaMetadataInit({
    station,
    track: { title: 'Song', artist: null },
    playing: true,
    country: 'Georgia',
    baseURI: BASE,
  });
  assert.equal(noArtist.title, 'Song');
  assert.equal(noArtist.artist, 'Radio One');
});

test('metadata falls back to station and localized country when not playing or no track', () => {
  const paused = mediaMetadataInit({
    station,
    track: { title: 'Song', artist: 'Band' },
    playing: false,
    country: 'Georgia',
    baseURI: BASE,
  });
  assert.equal(paused.title, 'Radio One');
  assert.equal(paused.artist, 'Georgia');
  assert.equal(paused.album, 'Radialla');

  const noTrack = mediaMetadataInit({
    station,
    track: null,
    playing: true,
    country: 'Georgia',
    baseURI: BASE,
  });
  assert.equal(noTrack.title, 'Radio One');
  assert.equal(noTrack.artist, 'Georgia');

  const blankTitle = mediaMetadataInit({
    station,
    track: { title: '   ', artist: 'Band' },
    playing: true,
    baseURI: BASE,
  });
  assert.equal(blankTitle.title, 'Radio One');
  assert.equal(blankTitle.artist, '');
});

test('no station means no metadata and state none', () => {
  assert.equal(mediaMetadataInit({ station: null, playing: true, baseURI: BASE }), null);
  assert.equal(mediaPlaybackState({ station: null, playing: true, loading: true }), 'none');
});

test('playback state is playing while playing or loading, paused when selected but idle', () => {
  assert.equal(mediaPlaybackState({ station, playing: true, loading: false }), 'playing');
  assert.equal(mediaPlaybackState({ station, playing: false, loading: true }), 'playing');
  assert.equal(mediaPlaybackState({ station, playing: false, loading: false }), 'paused');
});

test('sync writes metadata and state and registers transport handlers', () => {
  const session = fakeSession();
  const actions = fakeActions();
  const controller = new MediaSessionController(session, FakeMetadata, actions, BASE);
  controller.sync({
    station,
    track: { title: 'Song', artist: 'Band' },
    country: 'Georgia',
    playing: true,
    loading: false,
    visibleCount: 3,
  });
  assert.equal(session.playbackState, 'playing');
  assert.ok(session.metadata instanceof FakeMetadata);
  assert.equal(session.metadata.title, 'Song');
  assert.equal(session.metadata.album, 'Radialla');
  assert.equal(typeof session.handlers.nexttrack, 'function');
  assert.equal(typeof session.handlers.previoustrack, 'function');
  assert.equal(session.handlers.enterpictureinpicture, undefined);
});

test('play, pause and stop only toggle when the state requires it', () => {
  const session = fakeSession();
  const actions = fakeActions();
  const controller = new MediaSessionController(session, FakeMetadata, actions, BASE);

  controller.sync({ station, playing: false, loading: false, visibleCount: 1 });
  session.handlers.play();
  assert.deepEqual(actions.calls, ['toggle']);
  session.handlers.pause();
  session.handlers.stop();
  assert.deepEqual(actions.calls, ['toggle'], 'pause/stop are no-ops when idle');

  controller.sync({ station, playing: true, loading: false, visibleCount: 1 });
  session.handlers.play();
  assert.deepEqual(actions.calls, ['toggle'], 'play is a no-op while playing');
  session.handlers.pause();
  assert.deepEqual(actions.calls, ['toggle', 'toggle']);
  session.handlers.stop();
  assert.deepEqual(actions.calls, ['toggle', 'toggle', 'toggle']);

  controller.sync({ station, playing: false, loading: true, visibleCount: 1 });
  session.handlers.play();
  assert.equal(actions.calls.length, 3, 'play is a no-op while loading');
  session.handlers.stop();
  assert.equal(actions.calls.length, 4, 'stop works while loading');
});

test('next and previous track are registered only with at least two visible stations', () => {
  const session = fakeSession();
  const actions = fakeActions();
  const controller = new MediaSessionController(session, FakeMetadata, actions, BASE);
  controller.sync({ station, playing: true, visibleCount: 2 });
  session.handlers.nexttrack();
  session.handlers.previoustrack();
  assert.deepEqual(actions.calls, ['skip:1', 'skip:-1']);

  controller.sync({ station, playing: true, visibleCount: 1 });
  assert.equal(session.handlers.nexttrack, null);
  assert.equal(session.handlers.previoustrack, null);
});

test('unsupported actions throw in the browser but never break sync', () => {
  const session = fakeSession(['seekbackward', 'stop', 'nexttrack']);
  const actions = fakeActions();
  const controller = new MediaSessionController(session, FakeMetadata, actions, BASE);
  assert.doesNotThrow(() => controller.sync({ station, playing: true, visibleCount: 5 }));
  assert.equal(session.handlers.play === undefined, false);
  assert.equal(session.metadata.title, 'Radio One');
});

test('missing mediaSession and metadata constructor are safe no-ops', () => {
  const actions = fakeActions();
  const none = new MediaSessionController(null, FakeMetadata, actions, BASE);
  assert.doesNotThrow(() => none.sync({ station, playing: true }));
  assert.doesNotThrow(() => none.dispose());

  const session = fakeSession();
  const noCtor = new MediaSessionController(session, null, actions, BASE);
  noCtor.sync({ station, playing: true, visibleCount: 2 });
  assert.equal(session.metadata, null);
  assert.equal(session.playbackState, 'playing');
});

test('dispose clears handlers and metadata without touching picture-in-picture', () => {
  const session = fakeSession();
  session.handlers.enterpictureinpicture = 'pip-owned';
  const controller = new MediaSessionController(session, FakeMetadata, fakeActions(), BASE);
  controller.sync({ station, playing: true, visibleCount: 2 });
  controller.dispose();
  for (const action of ['play', 'pause', 'stop', 'nexttrack', 'previoustrack']) {
    assert.equal(session.handlers[action], null, action);
  }
  assert.equal(session.metadata, null);
  assert.equal(session.playbackState, 'none');
  assert.equal(session.handlers.enterpictureinpicture, 'pip-owned');
});
