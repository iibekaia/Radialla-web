export const MEDIA_ALBUM: string;

export interface MediaArtworkImage {
  src: string;
  sizes?: string;
  type?: string;
}

export interface MediaMetadataInit {
  title: string;
  artist: string;
  album: string;
  artwork: MediaArtworkImage[];
}

export type MediaPlaybackState = 'none' | 'paused' | 'playing';

export type MediaActionName = 'play' | 'pause' | 'stop' | 'nexttrack' | 'previoustrack';

export interface MediaSessionStationLike {
  name: string;
  imageUrl?: string | null;
}

export interface MediaSessionTrackLike {
  title: string;
  artist?: string | null;
}

export interface MediaSessionLike {
  metadata: unknown;
  playbackState: MediaPlaybackState;
  setActionHandler(action: MediaActionName, handler: (() => void) | null): void;
}

export interface MediaSessionActions {
  toggle(): void;
  skip(delta: number): void;
}

export interface MediaSessionState {
  station?: MediaSessionStationLike | null;
  track?: MediaSessionTrackLike | null;
  country?: string;
  playing?: boolean;
  loading?: boolean;
  visibleCount?: number;
}

export function mediaArtwork(
  imageUrl: string | null | undefined,
  baseURI: string,
): MediaArtworkImage[];

export function mediaMetadataInit(options: {
  station: MediaSessionStationLike | null | undefined;
  track?: MediaSessionTrackLike | null;
  playing: boolean;
  country?: string;
  baseURI: string;
}): MediaMetadataInit | null;

export function mediaPlaybackState(options: {
  station: MediaSessionStationLike | null | undefined;
  playing: boolean;
  loading: boolean;
}): MediaPlaybackState;

export class MediaSessionController {
  constructor(
    session: MediaSessionLike | null | undefined,
    MetadataConstructor: (new (init: MediaMetadataInit) => unknown) | null | undefined,
    actions: MediaSessionActions,
    baseURI?: string,
  );
  sync(state: MediaSessionState): void;
  dispose(): void;
}
