import { readPlaybackResume, writePlaybackResume } from './playback-resume.mjs';
import { PassportService } from '../passport/passport.service';
import { Injectable, OnDestroy, computed, effect, inject, signal, untracked } from '@angular/core';
import { RADIO_PREFIX, isStreamStationId } from '@radialla/contracts';
import { AudioSession, PlaybackStatus } from './audio-session.mjs';
import { NowPlayingService } from './now-playing.service';
import { CatalogService } from '../catalog/catalog.service';
import { Station } from '../../shared/models/station';
import { readLastStation, writeLastStation } from './last-station.mjs';
import { followCommunityStation } from './community-playback.mjs';
import { readVolume, writeVolume } from './volume.mjs';
import { PairingService } from '../pairing/pairing.service';

const STATUS_MESSAGES: Record<PlaybackStatus, string> = {
  loading: 'იტვირთება აუდიო…',
  blocked: 'blocked',
  playing: 'live',
  paused: 'რადიო შეჩერებულია',
  error: 'streamError',
};

@Injectable({ providedIn: 'root' })
export class PlaybackService implements OnDestroy {
  private readonly passport = inject(PassportService);
  readonly metadata = inject(NowPlayingService);
  private readonly catalog = inject(CatalogService);
  private readonly pairing = inject(PairingService);
  private metadataStation: string | null = null;
  private playbackRequest = 0;
  private readonly savedStation = readLastStation();
  private readonly savedCommunityId = this.savedStation?.id.startsWith(RADIO_PREFIX)
    ? this.savedStation.id
    : null;
  private readonly restoring = signal(Boolean(this.savedCommunityId));
  readonly restoringStation = this.restoring.asReadonly();
  readonly active = signal<Station | null>(this.savedCommunityId ? null : this.savedStation);
  readonly resumeOnStartup = readPlaybackResume(this.savedStation?.id || null);
  readonly playing = signal(false);
  readonly loading = signal(false);
  readonly message = signal(this.active() ? STATUS_MESSAGES.paused : '');
  private readonly savedVolume = readVolume();
  private readonly volumeLevel = signal(this.savedVolume.volume);
  private readonly mutedState = signal(this.savedVolume.muted);
  readonly volume = this.volumeLevel.asReadonly();
  readonly muted = computed(() => this.mutedState() || this.volumeLevel() === 0);
  private readonly session = new AudioSession((status) => {
    this.playing.set(status === 'playing');
    this.loading.set(status === 'loading');
    const station = this.active();
    if (status === 'playing' && station) {
      writeLastStation(station);
      writePlaybackResume(station.id, true);
      this.passport.record(station.id, station.countryCode);
    }
    if (status === 'playing' && station && this.metadataStation !== station.id) {
      this.metadataStation = station.id;
      this.metadata.start(station.id, this.catalog.config().apiBaseUrl);
    } else if (status === 'error' || status === 'paused') {
      this.clearMetadata();
    }
    if (status === 'blocked' || status === 'error') writePlaybackResume(station?.id || null, false);
    this.message.set(STATUS_MESSAGES[status]);
  });

  constructor() {
    if (this.savedCommunityId) {
      const id = this.savedCommunityId;
      const restore = effect(() => {
        if (!this.catalog.playbackReady()) return;
        restore.destroy();
        // A saved Studio station can reappear only after the public catalog confirms it.
        void this.catalog.findStation(id).then((station) => {
          if (this.playbackRequest === 0 && station) {
            this.active.set(station);
            this.message.set(STATUS_MESSAGES.paused);
          }
          this.restoring.set(false);
        });
      });
    }
    effect(() => {
      const active = this.active();
      if (!active?.id.startsWith(RADIO_PREFIX) || !this.catalog.community.loaded()) return;
      const current = this.catalog.community.stations().find((station) => station.id === active.id);
      const running = untracked(() => this.playing() || this.loading());
      const { station, action } = followCommunityStation(active, current, running);
      if (station && JSON.stringify(station) === JSON.stringify(active)) return;
      untracked(() => {
        if (action === 'restart') {
          void this.play(station);
          return;
        }
        if (action === 'stop') this.pause();
        this.active.set(station);
        if (station?.status === 'not-broadcasting') this.message.set('notBroadcasting');
      });
    });
    let revision = -1;
    effect(() => {
      const command = this.pairing.remotePlayback();
      if (!command) {
        revision = -1;
        return;
      }
      if (command.revision <= revision) return;
      revision = command.revision;
      if (command.type === 'pause') {
        this.pause();
        return;
      }
      const request = ++this.playbackRequest;
      void this.catalog.findStation(command.stationId).then((station) => {
        if (
          !station ||
          request !== this.playbackRequest ||
          command !== this.pairing.remotePlayback()
        )
          return;
        if (command.type === 'play') void this.play(station);
        else this.select(station);
      });
    });
    this.applyVolume();
  }

  setVolume(value: number) {
    if (!Number.isFinite(value)) return;
    this.volumeLevel.set(Math.max(0, Math.min(1, value)));
    this.mutedState.set(false);
    this.applyVolume();
  }

  toggleMute() {
    if (this.volumeLevel() === 0) {
      this.setVolume(1);
      return;
    }
    this.mutedState.update((value) => !value);
    this.applyVolume();
  }

  private applyVolume() {
    this.session.setVolume(this.volumeLevel(), this.mutedState());
    writeVolume(this.volumeLevel(), this.mutedState());
  }

  select(station: Station) {
    this.pause();
    this.active.set(station);
    if (station.status === 'not-broadcasting') this.message.set('notBroadcasting');
  }

  async play(station: Station) {
    this.select(station);
    const source = station.liveUrl || station.streamUrl;
    if (!source) {
      this.message.set(station.status === 'not-broadcasting' ? 'notBroadcasting' : 'missingStream');
      return;
    }
    try {
      const url = new URL(source);
      if (url.username || url.password || !['http:', 'https:'].includes(url.protocol)) {
        this.message.set('ამ სადგურის ბმული არასწორია');
        return;
      }
      // A live Studio broadcast comes straight from the broadcaster service.
      if (url.protocol === 'http:' && !station.liveUrl) {
        const base = this.catalog.config().apiBaseUrl;
        if (!base || !isStreamStationId(station.id)) {
          this.message.set('serverRequired');
          return;
        }
        await this.session.play(
          base.replace(/\/$/, '') + '/api/stream?station=' + encodeURIComponent(station.id),
        );
        return;
      }
      await this.session.play(url.href);
    } catch {
      this.message.set('ამ სადგურის ბმული არასწორია');
    }
  }

  pause() {
    writePlaybackResume(this.active()?.id || null, false);
    this.playbackRequest++;
    this.clearMetadata();
    this.session.stop();
    this.playing.set(false);
    this.loading.set(false);
    this.message.set(STATUS_MESSAGES.paused);
  }

  private clearMetadata() {
    this.metadataStation = null;
    this.metadata.stop();
  }

  ngOnDestroy() {
    this.playbackRequest++;
    this.clearMetadata();
    this.session.stop();
  }
}
