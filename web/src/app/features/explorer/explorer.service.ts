import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import {
  chooseGroupStations,
  groupDuplicateStations,
  stationIsFavorite,
} from '../../core/catalog/station-deduplication.mjs';
import { CatalogService } from '../../core/catalog/catalog.service';
import { LocationPoint } from '../../core/playback/autoplay-station.mjs';
import { Station } from '../../shared/models/station';
import { FavoritesService } from '../../core/favorites/favorites.service';
import { PairingService } from '../../core/pairing/pairing.service';
import { PlaybackService } from '../../core/playback/playback.service';
import { StationFailoverController } from '../../core/playback/station-failover.mjs';
import { MapArea } from '../../shared/stations/station-geometry';
import { mapLocation } from '../../shared/stations/map-location.mjs';
import { stationInArea } from '../../shared/stations/station-area.mjs';
import { LocalizationService } from '../../core/localization/localization.service';
import { COUNTRIES } from '../../shared/data/countries';
import { overviewArea } from '../../core/catalog/viewport-catalog.mjs';
import { linkWithoutStation, stationIdFromLink } from '../../core/sharing/station-link.mjs';
import {
  areaStation,
  filterStations,
  startupStation,
  adjacentStation,
  emptyStationMessage,
} from './station-selection.mjs';

@Injectable({ providedIn: 'root' })
export class ExplorerService {
  readonly i18n = inject(LocalizationService);
  readonly catalog = inject(CatalogService);
  readonly favorites = inject(FavoritesService);
  readonly player = inject(PlaybackService);
  private readonly pairing = inject(PairingService);
  readonly listCollapsed = signal(false);
  readonly selectedCountry = signal<string | null>(null);
  readonly countries = computed(() =>
    COUNTRIES.map((c) => ({ ...c, label: this.i18n.country(c.name, c.code) })).sort((a, b) =>
      a.label.localeCompare(b.label, this.i18n.language()),
    ),
  );
  readonly onlyFavorites = signal(false);
  readonly area = signal<MapArea | null>(null);
  readonly followArea = signal(false);
  private readonly overview = computed(
    () => !this.selectedCountry() && !this.onlyFavorites() && overviewArea(this.area()),
  );
  readonly overviewCountries = computed(() =>
    this.overview() ? this.catalog.index().countries.filter((c) => c.count >= 0) : [],
  );
  readonly overviewPoints = computed(() => (this.overview() ? this.catalog.mapPoints() : null));
  private manualPlayback = false;
  private readonly sharedStationId = signal(stationIdFromLink(window.location.href));
  /** The station still named in the address bar; cleared once another station replaces it. */
  private linkedStationId = this.sharedStationId();
  private readonly activeStationId = computed(() => this.player.active()?.id ?? null);
  readonly sharedStationNotice = signal('');
  private resolvingSharedStation = false;
  private autoplayStarted = false;
  private readonly pendingAutoplay = signal(!!this.player.active());
  private readonly location = signal<LocationPoint | null>(null);
  /** Grouping runs only when the catalog changes, not on every station tap or favorite. */
  private readonly stationGroups = computed(() =>
    groupDuplicateStations(this.catalog.stations(), COUNTRIES),
  );
  readonly uniqueStations = computed(() =>
    chooseGroupStations(this.stationGroups(), this.favorites.ids(), this.player.active()?.id),
  );
  readonly favoriteCount = computed(
    () => this.uniqueStations().filter((s) => this.isFavorite(s)).length,
  );
  isFavorite(station: Station) {
    return stationIsFavorite(station, this.favorites.ids());
  }
  readonly mapStations = computed(() => {
    const code = this.selectedCountry();
    const country = COUNTRIES.find((c) => c.code === code);
    return filterStations(
      this.uniqueStations(),
      country,
      this.onlyFavorites() ? this.favorites.ids() : undefined,
    );
  });
  readonly visible = computed(() => {
    const favoritesOnly = this.onlyFavorites();
    const area = this.area();
    if (this.selectedCountry()) return this.mapStations();
    return this.mapStations().filter((s) => {
      const location = mapLocation(s, COUNTRIES);
      return favoritesOnly || stationInArea(location || s, area);
    });
  });
  readonly emptyMessage = computed(() => {
    const country = COUNTRIES.find((c) => c.code === this.selectedCountry());
    const message = emptyStationMessage(
      country ? this.i18n.country(country.name, country.code) : undefined,
      this.onlyFavorites(),
      this.catalog.loading(),
      this.mapStations().length,
    );
    return this.i18n.t(message.key, ...message.args);
  });
  readonly selected = computed<Station | undefined>(
    () => this.player.active() || this.visible()[0] || this.catalog.stations()[0],
  );
  private readonly failover = new StationFailoverController({
    state: () => ({
      id: this.player.active()?.id || null,
      failed: this.player.message() === 'streamError',
      playing: this.player.playing(),
    }),
    stations: () => this.visible(),
    relayAvailable: () => !!this.catalog.config().apiBaseUrl,
    play: (station) => this.playSelection(station),
  });
  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.sharedStationId.set(null);
      this.failover.destroy();
    });
    effect(() =>
      this.failover.update({
        id: this.player.active()?.id || null,
        failed: this.player.message() === 'streamError',
        playing: this.player.playing(),
      }),
    );
    // A controller selection has the same priority as a local manual selection.
    // Stop startup/area playback before it can replace the received station.
    let remoteRevision = -1;
    effect(() => {
      const command = this.pairing.remotePlayback();
      if (!command) {
        remoteRevision = -1;
        return;
      }
      if (command.revision <= remoteRevision) return;
      remoteRevision = command.revision;
      untracked(() => {
        this.cancelSharedSelection();
        this.failover.reset();
        this.followArea.set(false);
        this.pendingAutoplay.set(false);
        this.manualPlayback = true;
      });
    });
    void this.catalog.load();
    effect(() => {
      const area = this.area();
      const country = this.selectedCountry();
      const favorites = this.onlyFavorites();
      untracked(() => this.catalog.setViewport(area, country, favorites));
    });
    effect(() => {
      const id = this.sharedStationId();
      if (!id || !this.catalog.playbackReady() || this.resolvingSharedStation) return;
      this.resolvingSharedStation = true;
      this.sharedStationNotice.set('sharedStationLoading');
      void this.catalog.findStation(id).then((station) => {
        if (this.sharedStationId() !== id) return;
        this.sharedStationId.set(null);
        this.manualPlayback = true;
        this.pendingAutoplay.set(false);
        this.sharedStationNotice.set(station ? '' : 'sharedStationUnavailable');
        // A browser that denies autoplay leaves the station selected with a "press play" hint.
        if (station) void this.player.play(station);
      });
    });
    // While the link resolves, the restored station is shown and must not clear it. Afterwards
    // any other current station (picked, remote, failover, or the area moving on) replaces it.
    effect(() => {
      const active = this.activeStationId();
      const linked = this.linkedStationId;
      if (!linked || this.sharedStationId() || active === linked) return;
      this.linkedStationId = null;
      untracked(() =>
        history.replaceState(history.state, '', linkWithoutStation(window.location.href)),
      );
    });
    effect(() => {
      if (this.sharedStationId() || !this.pendingAutoplay() || !this.catalog.playbackReady())
        return;
      const station = startupStation(
        this.catalog.stations(),
        this.player.active(),
        this.visible(),
        this.location(),
      );
      if (!station) return;
      this.autoplayStarted = true;
      this.pendingAutoplay.set(false);
      untracked(() => {
        if (this.player.active()?.id !== station.id || !this.player.playing())
          void this.player.play(station);
      });
    });
    effect(() => {
      if (!this.followArea() || !this.catalog.playbackReady()) return;
      // visible() also changes with the area, filters and active station.
      const visible = this.visible();
      untracked(() => {
        // A station whose stream failed is not held; failover or the area picks another.
        const current = this.player.message() === 'streamError' ? null : this.player.active();
        const code = this.selectedCountry();
        const station = areaStation(current, visible, {
          country: COUNTRIES.find((c) => c.code === code),
          favoriteIds: this.onlyFavorites() ? this.favorites.ids() : undefined,
          area: this.area(),
          countries: COUNTRIES,
        });
        if (!station) return;
        if (
          this.player.active()?.id !== station.id ||
          (!this.player.playing() && !this.player.loading())
        )
          void this.player.play(station);
      });
    });
  }
  requestAutoplay(location: LocationPoint | null) {
    if (this.sharedStationId() || this.manualPlayback || this.autoplayStarted) return;
    this.location.set(location);
    this.pendingAutoplay.set(true);
  }
  onLocationSelected() {
    this.browseArea();
  }
  chooseCountry(code: string) {
    this.beginAreaPlayback();
    this.selectedCountry.set(code);
  }
  browseArea() {
    // Null removes the country restriction without moving the map to the world view.
    this.selectedCountry.set(null);
    this.beginAreaPlayback();
  }
  private beginAreaPlayback() {
    this.cancelSharedSelection();
    this.failover.reset();
    this.manualPlayback = true;
    this.pendingAutoplay.set(false);
    this.followArea.set(true);
  }
  choose(s: Station) {
    this.failover.reset();
    this.playSelection(s);
  }
  private playSelection(s: Station) {
    this.cancelSharedSelection();
    this.followArea.set(false);
    this.manualPlayback = true;
    this.pendingAutoplay.set(false);
    void this.player.play(s);
  }
  togglePlayback() {
    this.cancelSharedSelection();
    this.failover.reset();
    this.followArea.set(false);
    this.manualPlayback = true;
    this.pendingAutoplay.set(false);
    const s = this.selected();
    if (!s) return;
    this.player.playing() || this.player.loading() ? this.player.pause() : void this.player.play(s);
  }
  skip(delta: number) {
    const station = adjacentStation(this.visible(), this.selected()?.id, delta);
    if (station) this.choose(station);
  }
  private cancelSharedSelection() {
    this.sharedStationId.set(null);
    this.sharedStationNotice.set('');
  }
}
