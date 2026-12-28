import { DestroyRef, Injectable, inject, signal, computed } from '@angular/core';
import { RADIO_PREFIX } from '@radialla/contracts';
import { CommunityCatalogService } from './community-catalog.service';
import { CatalogCacheService } from './catalog-cache.service';
import { LocalizationService } from '../localization/localization.service';
import { CountryLocationService } from '../localization/country-location.service';
import { Station } from '../../shared/models/station';
import { MapArea } from '../../shared/stations/station-geometry';
import {
  createLiveIndex,
  fetchLiveIndex,
  fetchCountryStations,
  validStationCatalog,
} from './live-catalog.mjs';
import { COUNTRIES } from '../../shared/data/countries';
import { fetchRadioStation } from './radio-browser.mjs';
import { fetchStaticCounts, fetchStaticStations } from './static-catalog.mjs';
import { MAP_POINTS_TTL, MapPointIndex, fetchMapPoints } from './map-points.mjs';
import countryRegions from '../../shared/data/country-regions.json';
import {
  CATALOG_TTL,
  INDEX_TTL,
  CatalogEntry,
  MapCatalogIndex,
  ViewportCatalogLoader,
  countriesInArea,
  overviewArea,
  freshTimestamp,
} from './viewport-catalog.mjs';
export interface Config {
  studioBaseUrl?: string;
  apiBaseUrl: string;
  /** Server for station link previews; defaults to apiBaseUrl (see server/http/share-page.mjs). */
  shareBaseUrl: string;
  iosUrl: string;
  androidUrl: string;
}
@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly catalogStations = signal<Station[]>([]);
  readonly community = inject(CommunityCatalogService);
  readonly stations = computed(() => [...this.catalogStations(), ...this.community.stations()]);
  private readonly i18n = inject(LocalizationService);
  private readonly location = inject(CountryLocationService);
  private readonly cache = inject(CatalogCacheService);
  private readonly status = signal<{ key: string; count?: number }>({ key: 'demo' });
  readonly mode = computed(() => {
    const status = this.status();
    return status.count === undefined
      ? this.i18n.t(status.key)
      : this.i18n.t(status.key, status.count);
  });
  private readonly initializing = signal(false);
  private readonly detailsLoading = signal(false);
  readonly loading = computed(() => this.initializing() || this.detailsLoading());
  readonly index = signal<MapCatalogIndex>(createLiveIndex(COUNTRIES, countryRegions));
  /** Real station positions for the world overview; null keeps the per-country summary. */
  readonly mapPoints = signal<MapPointIndex | null>(null);
  private mapPointsRequest?: Promise<void>;
  private mapPointsLoadedAt = 0;
  readonly playbackReady = signal(false);
  readonly isDemo = signal(true);
  readonly config = signal<Config>({
    apiBaseUrl: '',
    shareBaseUrl: '',
    iosUrl: '',
    androidUrl: '',
  });
  readonly studioUrl = computed(
    () => this.config().studioBaseUrl || this.config().apiBaseUrl.replace(/\/$/, '') + '/studio/',
  );
  private started = false;
  private ready = false;
  private destroyed = false;
  private readonly controller = new AbortController();
  private freshness: Record<string, number> = {};
  private viewport: { area: MapArea | null; country: string | null; favorites: boolean } = {
    area: null,
    country: null,
    favorites: false,
  };
  private readonly loader = new ViewportCatalogLoader({
    fetch: async (entry, signal) => {
      try {
        return await fetchCountryStations(entry.code, fetch, signal);
      } catch (error) {
        if (!signal.aborted) await this.showStatic(entry.code);
        throw error;
      }
    },
    isCached: (entry) => freshTimestamp(this.freshness[entry.cacheKey], CATALOG_TTL),
    received: (entry, stations) => {
      this.replaceCountry(entry, stations);
      // Only retain the current revision of this country's freshness marker.
      for (const key of Object.keys(this.freshness))
        if (key.startsWith(entry.code + ':')) delete this.freshness[key];
      this.freshness[entry.cacheKey] = Date.now();
      this.persist();
      this.status.set({ key: 'კატალოგი ჩაიტვირთა: %@ სადგური', count: this.stations().length });
    },
    loading: (value) => this.detailsLoading.set(value),
    failed: () => this.reportFailure(),
  });
  private readonly staticStations = new Map<string, Promise<void>>();
  private indexRequest?: Promise<void>;
  private readonly refresh = () => {
    if (this.ready && document.visibilityState === 'visible') {
      void this.refreshIndex().finally(() => this.scheduleViewport());
      void this.refreshMapPoints();
    }
  };
  constructor() {
    const refreshTimer = setInterval(this.refresh, 60000);
    document.addEventListener('visibilitychange', this.refresh);
    // A pending save is written before the page goes away.
    window.addEventListener('pagehide', this.flushPersist);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(refreshTimer);
      document.removeEventListener('visibilitychange', this.refresh);
      window.removeEventListener('pagehide', this.flushPersist);
      this.flushPersist();
      this.destroyed = true;
      this.controller.abort();
      this.loader.destroy();
    });
  }
  private async json(url: string, signal = this.controller.signal) {
    const response = await fetch(url, {
      signal: AbortSignal.any([signal, AbortSignal.timeout(10000)]),
    });
    if (!response.ok) throw Error('HTTP ' + response.status);
    return response.json();
  }
  async load() {
    if (this.started) return;
    this.started = true;
    this.initializing.set(true);
    try {
      const saved = this.cache.read();
      if (saved) {
        if (saved.stations.length) {
          this.catalogStations.set(saved.stations.filter((s) => !s.id.startsWith(RADIO_PREFIX)));
          this.isDemo.set(!saved.stations.some((s) => s.streamUrl));
          this.status.set({ key: 'cached' });
        }
        if (saved.index) this.index.set(saved.index);
        this.freshness = saved.countries;
      }
      if (!this.stations().length) {
        try {
          const demo = await this.json('stations.json');
          // The site's own copy of a country may have arrived first; the demo never replaces it.
          if (validStationCatalog(demo) && !this.stations().length) this.catalogStations.set(demo);
        } catch {}
      }
      try {
        const c = await this.json('config.json');
        this.config.set({
          apiBaseUrl: typeof c.apiBaseUrl === 'string' ? c.apiBaseUrl : '',
          studioBaseUrl:
            typeof c.studioBaseUrl === 'string' && /^https:\/\//.test(c.studioBaseUrl)
              ? c.studioBaseUrl
              : '',
          shareBaseUrl: typeof c.shareBaseUrl === 'string' ? c.shareBaseUrl : '',
          iosUrl: this.storeUrl(c.iosUrl, 'apps.apple.com'),
          androidUrl: this.storeUrl(c.androidUrl, 'play.google.com'),
        });
      } catch {}
      void this.community.connect(this.config().apiBaseUrl);
      this.playbackReady.set(true);
      void this.showStaticIndex();
      // Positions arrive in the background; the country overview is shown until then.
      void this.refreshMapPoints();
      // The Node API remains optional: catalog and browsing also work on static hosting.
      if (this.config().apiBaseUrl && this.isDemo()) {
        try {
          const data = await this.json(
            this.config().apiBaseUrl.replace(/\/$/, '') + '/api/stations',
          );
          if (validStationCatalog(data) && data.some((s) => s.streamUrl)) this.merge(data);
        } catch {}
      }
      await this.refreshIndex();
      await this.location.detect();
    } catch {
      this.reportFailure();
    } finally {
      if (!this.destroyed) {
        this.ready = true;
        this.playbackReady.set(true);
        this.initializing.set(false);
        this.scheduleViewport();
        this.persist();
      }
    }
  }
  setViewport(area: MapArea | null, country: string | null, favorites = false) {
    this.viewport = { area, country, favorites };
    if (country && !favorites) void this.showStatic(country);
    if (this.ready) this.scheduleViewport();
  }
  async discoveryCountry(code: string): Promise<Station[]> {
    try {
      const stations = await fetchCountryStations(code, fetch, this.controller.signal);
      this.retain(stations);
      return stations;
    } catch {
      return this.stations().filter((s) => s.countryCode === code);
    }
  }
  /** `country`: where the station is, if known, to find it while Radio Browser does not answer. */
  async findStation(id: string, country: string | null = null): Promise<Station | null> {
    if (id.startsWith(RADIO_PREFIX)) {
      await this.community.refresh();
      return this.community.stations().find((s) => s.id === id) || null;
    }
    const cached = this.stations().find((station) => station.id === id);
    if (cached) return cached;
    try {
      return await fetchRadioStation(id, fetch, this.controller.signal);
    } catch {
      if (country) await this.showStatic(country);
      return this.stations().find((station) => station.id === id) || null;
    }
  }
  /** Keeps stations resolved outside the viewport (synced favorites) listed and cached. */
  retain(found: Station[]) {
    const known = new Set(this.stations().map((station) => station.id));
    const fresh = found.filter(
      (station) => !known.has(station.id) && !station.id.startsWith(RADIO_PREFIX),
    );
    if (this.destroyed || !fresh.length) return;
    this.merge(fresh);
    this.persist();
  }
  private scheduleViewport() {
    const { area, country, favorites } = this.viewport;
    const entries = this.index().countries;
    let wanted: CatalogEntry[];
    if (favorites) wanted = [];
    else if (country) wanted = entries.filter((e) => e.code === country);
    else if (!overviewArea(area)) wanted = countriesInArea(entries, area);
    else wanted = entries.filter((e) => e.code === (this.location.country() || 'GE'));
    // One country is shown from the site's own copy at once; several only if they fail to load.
    if (wanted.length === 1) void this.showStatic(wanted[0].code);
    this.loader.update(wanted);
  }
  private reportFailure() {
    this.status.set({
      key: this.isDemo()
        ? 'catalogUnavailable'
        : this.staticStations.size
          ? 'cached'
          : 'catalogStopped',
      count: this.stations().length,
    });
  }
  /** Adds the site's own copy of a country's popular stations unless its live list has loaded. */
  private showStatic(code: string): Promise<void> {
    const listed = () => Object.keys(this.freshness).some((key) => key.startsWith(code + ':'));
    if (this.destroyed || listed()) return Promise.resolve();
    let request = this.staticStations.get(code);
    if (!request) {
      request = fetchStaticStations(code, fetch, this.controller.signal).then(
        (stations) => {
          if (this.destroyed || listed() || !stations.length) return;
          this.merge(stations);
          this.status.set({ key: 'cached' });
        },
        () => void this.staticStations.delete(code),
      );
      this.staticStations.set(code, request);
    }
    return request;
  }
  /** Shows the site's own station counts until Radio Browser's arrive; they never count as fresh. */
  private async showStaticIndex() {
    if (this.index().generatedAt) return;
    try {
      const counts = await fetchStaticCounts(fetch, this.controller.signal);
      if (!this.destroyed && !this.index().generatedAt)
        this.index.set(createLiveIndex(COUNTRIES, countryRegions, counts, 0));
    } catch {
      // The build had no Radio Browser to copy from.
    }
  }
  private refreshIndex(): Promise<void> {
    if (this.destroyed) return Promise.resolve();
    const timestamp = Date.parse(this.index().generatedAt);
    if (freshTimestamp(timestamp, INDEX_TTL)) return Promise.resolve();
    return (this.indexRequest ||= fetchLiveIndex(
      COUNTRIES,
      countryRegions,
      fetch,
      this.controller.signal,
    )
      .then((index) => {
        if (!this.destroyed) {
          this.index.set(index);
          this.persist();
        }
      })
      .catch(() => {
        // Keep the last counts and cached stations; country requests can still retry live.
      })
      .finally(() => {
        this.indexRequest = undefined;
      }));
  }
  private refreshMapPoints(): Promise<void> {
    const api = this.config().apiBaseUrl;
    if (this.destroyed || !api || freshTimestamp(this.mapPointsLoadedAt, MAP_POINTS_TTL))
      return Promise.resolve();
    // Failures keep the previous positions (or the country overview); the minute timer retries.
    return (this.mapPointsRequest ||= fetchMapPoints(api, fetch, this.controller.signal)
      .then((index) => {
        if (this.destroyed) return;
        this.mapPoints.set(index);
        this.mapPointsLoadedAt = Date.now();
      })
      .catch(() => {})
      .finally(() => {
        this.mapPointsRequest = undefined;
      }));
  }
  private replaceCountry(entry: CatalogEntry, page: Station[]) {
    const existing = this.isDemo()
      ? []
      : this.catalogStations().filter((s) =>
          s.countryCode ? s.countryCode !== entry.code : s.country !== entry.name,
        );
    const merged = new Map(existing.map((s) => [s.id, s]));
    for (const station of page) merged.set(station.id, station);
    this.catalogStations.set([...merged.values()]);
    this.isDemo.set(false);
  }
  private merge(page: Station[]) {
    if (!page.length) return;
    const merged = new Map((this.isDemo() ? [] : this.catalogStations()).map((s) => [s.id, s]));
    for (const station of page) merged.set(station.id, station);
    this.catalogStations.set([...merged.values()]);
    this.isDemo.set(false);
  }
  private persistPending = false;
  /**
   * Saving serializes up to 3 MB into localStorage, which blocks the page. Saves that follow
   * each other are written once, when the browser is idle rather than right after a tap.
   */
  private persist() {
    if (this.persistPending) return;
    this.persistPending = true;
    if (typeof requestIdleCallback === 'function')
      requestIdleCallback(this.flushPersist, { timeout: 2000 });
    else setTimeout(this.flushPersist, 1000);
  }
  private readonly flushPersist = () => {
    if (!this.persistPending) return;
    this.persistPending = false;
    this.cache.write({
      version: 3,
      stations: this.catalogStations(),
      countries: this.freshness,
      index: this.index(),
    });
  };
  private storeUrl(value: unknown, host: string) {
    try {
      const url = new URL(String(value));
      return url.protocol === 'https:' && url.hostname === host ? url.href : '';
    } catch {
      return '';
    }
  }
}
