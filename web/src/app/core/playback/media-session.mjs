/** Pure Media Session helpers. The browser objects are injected so Node can test them. */
export const MEDIA_ALBUM = 'Radialla';

const APP_ICONS = [
  { file: 'android-chrome-192x192.png', sizes: '192x192', type: 'image/png' },
  { file: 'android-chrome-512x512.png', sizes: '512x512', type: 'image/png' },
];

const CLEARED_ACTIONS = ['play', 'pause', 'stop', 'nexttrack', 'previoustrack'];

function isHttpsUrl(value) {
  if (typeof value !== 'string' || !value) return false;
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

export function mediaArtwork(imageUrl, baseURI) {
  const artwork = [];
  if (isHttpsUrl(imageUrl)) artwork.push({ src: imageUrl });
  for (const icon of APP_ICONS) {
    artwork.push({
      src: new URL(icon.file, baseURI).href,
      sizes: icon.sizes,
      type: icon.type,
    });
  }
  return artwork;
}

/** Track data is shown only while playing; otherwise the station is the subject. */
export function mediaMetadataInit({ station, track, playing, country, baseURI }) {
  if (!station) return null;
  const trackTitle = typeof track?.title === 'string' ? track.title.trim() : '';
  const trackArtist = typeof track?.artist === 'string' ? track.artist.trim() : '';
  const showTrack = !!playing && !!trackTitle;
  return {
    title: showTrack ? trackTitle : station.name,
    artist: showTrack ? trackArtist || station.name : country || '',
    album: MEDIA_ALBUM,
    artwork: mediaArtwork(station.imageUrl, baseURI),
  };
}

export function mediaPlaybackState({ station, playing, loading }) {
  if (!station) return 'none';
  return playing || loading ? 'playing' : 'paused';
}

/**
 * Owns the navigator.mediaSession fields Radialla uses. It never touches
 * 'enterpictureinpicture', which the picture-in-picture controller registers.
 */
export class MediaSessionController {
  constructor(session, MetadataConstructor, actions, baseURI = 'http://localhost/') {
    this.session = session ?? null;
    this.MetadataConstructor = MetadataConstructor ?? null;
    this.actions = actions;
    this.baseURI = baseURI;
    this.state = { station: null, playing: false, loading: false, visibleCount: 0 };
  }

  /** state: { station, track, country, playing, loading, visibleCount } */
  sync(state) {
    if (!this.session) return;
    this.state = { ...this.state, ...state };
    const { station, track, playing, loading, country, visibleCount } = this.state;
    this.setField(() => {
      this.session.playbackState = mediaPlaybackState({ station, playing, loading });
    });
    this.setField(() => {
      const init = mediaMetadataInit({ station, track, playing, country, baseURI: this.baseURI });
      this.session.metadata =
        init && this.MetadataConstructor ? new this.MetadataConstructor(init) : null;
    });
    this.setHandler('play', () => {
      if (!this.state.playing && !this.state.loading) this.actions.toggle();
    });
    this.setHandler('pause', () => {
      if (this.state.playing || this.state.loading) this.actions.toggle();
    });
    this.setHandler('stop', () => {
      if (this.state.playing || this.state.loading) this.actions.toggle();
    });
    const canSkip = visibleCount >= 2;
    this.setHandler('nexttrack', canSkip ? () => this.actions.skip(1) : null);
    this.setHandler('previoustrack', canSkip ? () => this.actions.skip(-1) : null);
  }

  dispose() {
    if (!this.session) return;
    for (const action of CLEARED_ACTIONS) this.setHandler(action, null);
    this.setField(() => {
      this.session.metadata = null;
      this.session.playbackState = 'none';
    });
  }

  setHandler(action, handler) {
    this.setField(() => this.session.setActionHandler(action, handler));
  }

  /** Unsupported actions or fields throw in some browsers; that must not break the player. */
  setField(write) {
    try {
      write();
    } catch {
      // Ignore unsupported Media Session capabilities.
    }
  }
}
