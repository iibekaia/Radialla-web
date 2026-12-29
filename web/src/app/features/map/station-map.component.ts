import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  effect,
  input,
  inject,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { LocalizationService } from '../../core/localization/localization.service';
import * as L from 'leaflet';
import { LocationPoint } from '../../core/playback/autoplay-station.mjs';
import { Station } from '../../shared/models/station';
import { SettingsControlsComponent } from '../settings/settings-controls.component';
import { IconComponent } from '../../shared/ui/icon.component';
import { MapArea } from '../../shared/stations/station-geometry';
import { COUNTRIES } from '../../shared/data/countries';
import { StationMarkers } from './station-markers';
import { mapLocation } from '../../shared/stations/map-location.mjs';
import { MapLocationController } from './map-location-controller';
import { PairingService } from '../../core/pairing/pairing.service';
import { CatalogEntry } from '../../core/catalog/viewport-catalog.mjs';
import { MapPointIndex } from '../../core/catalog/map-points.mjs';
import { CountryLocationService } from '../../core/localization/country-location.service';
import countryRegions from '../../shared/data/country-regions.json';
import { boundsContain, locationCountry } from './location-country.mjs';

import { FOCUS_ZOOM, LOCATION_ZOOM, MAP_LAYERS, WORLD_BOUNDS, worldZoom } from './map-layers';

@Component({
  selector: 'app-station-map',
  standalone: true,
  imports: [IconComponent, SettingsControlsComponent],
  templateUrl: './station-map.component.html',
  styleUrl: './station-map.component.css',
})
export class StationMapComponent implements AfterViewInit, OnDestroy {
  private readonly pairing = inject(PairingService);
  private readonly countryLocation = inject(CountryLocationService);
  readonly i18n = inject(LocalizationService);
  readonly stations = input<Station[]>([]);
  readonly overviewCountries = input<CatalogEntry[]>([]);
  readonly overviewPoints = input<MapPointIndex | null>(null);
  readonly selectCountry = output<string>();
  readonly activeId = input<string>();
  readonly focusedStation = input<Station | null>(null);
  readonly autoFocus = input(true);
  readonly zoomStationId = input<string | null>(null);
  readonly countryCode = input<string | null>(null);
  readonly browseArea = output<void>();
  readonly locationSelected = output<void>();
  private automaticMove = false;
  private destroyed = false;
  private browsing = false;
  private explored = false;
  private focusedStationId?: string;
  readonly favoritesOnly = input(false);
  readonly selectStation = output<Station>();
  readonly toggleFavorites = output<void>();
  readonly autoplayReady = output<LocationPoint | null>();
  readonly areaChange = output<MapArea>();
  readonly canvas = viewChild.required<ElementRef<HTMLDivElement>>('canvas');
  readonly layersOpen = signal(false);
  readonly layerId = signal('standard');
  readonly notice = signal('');
  readonly layers = MAP_LAYERS;
  private map?: L.Map;
  private tiles?: L.TileLayer;
  private markerRenderer?: StationMarkers;
  private observer?: ResizeObserver;
  private markerFrame?: number;
  private locationMarker?: L.CircleMarker;
  private readonly location = new MapLocationController({
    hasStationFocus: () => this.hasStationFocus(),
    notice: (key) => this.notice.set(key),
    ready: (point) => this.autoplayReady.emit(point),
    located: (point, automatic) => this.showLocation(point, automatic),
  });
  constructor() {
    let viewportRevision = -1;
    effect(() => {
      const viewport = this.pairing.remoteViewport();
      if (!viewport) {
        viewportRevision = -1;
        return;
      }
      if (viewport.revision <= viewportRevision) return;
      viewportRevision = viewport.revision;
      this.explored = true;
      // Leaflet move events read other signals; keep them out of this effect.
      untracked(() =>
        this.setAutomaticView([viewport.latitude, viewport.longitude], viewport.zoom),
      );
    });
    effect(() => {
      const stations = this.stations(),
        active = this.activeId();
      this.overviewCountries();
      this.overviewPoints();
      this.i18n.language();
      untracked(() => this.renderMarkers(stations, active));
    });
    effect(() => {
      const station = this.focusedStation();
      const zoom = station?.id === this.zoomStationId();
      if (station && this.autoFocus()) untracked(() => this.focus(station, zoom));
    });
    effect(() => {
      const code = this.countryCode();
      if (code !== null) untracked(() => this.focusCountry(code));
    });
  }
  ngAfterViewInit() {
    const canvas = this.canvas().nativeElement;
    const zoom = worldZoom(canvas.clientWidth, canvas.clientHeight);
    this.map = L.map(canvas, {
      zoomControl: false,
      worldCopyJump: true,
      minZoom: zoom,
      maxZoom: 18,
      maxBounds: WORLD_BOUNDS,
      maxBoundsViscosity: 1,
    }).setView([30, 35], zoom);
    this.markerRenderer = new StationMarkers(
      this.map,
      this.i18n,
      (s) => this.selectStation.emit(s),
      (code) => this.selectCountry.emit(code),
    );
    this.setLayer('standard');
    this.map.on('movestart', () => {
      if (!this.automaticMove) {
        this.browsing = true;
        this.explored = true;
      }
    });
    this.map.on('moveend', () => {
      this.renderMarkers(this.stations(), this.activeId());
      this.emitArea();
      if (this.browsing) {
        this.browsing = false;
        this.browseArea.emit();
      }
    });
    this.observer = new ResizeObserver(() => {
      const map = this.map;
      if (!map) return;
      map.invalidateSize();
      const zoom = worldZoom(canvas.clientWidth, canvas.clientHeight);
      // Hiding the panel widens the map; a zoom this forces is not the visitor browsing.
      if (map.getZoom() < zoom) this.setAutomaticView(map.getCenter(), zoom);
      map.setMinZoom(zoom);
    });
    this.observer.observe(canvas);
    this.renderMarkers(this.stations(), this.activeId());
    this.emitArea();
    const station = this.focusedStation();
    if (station) this.focus(station, true);
    // A country chosen before the map existed (a country page address) frames the map, and a
    // granted location no longer moves it.
    const country = this.countryCode();
    if (country) this.focusCountry(country);
    const viewport = this.pairing.remoteViewport();
    if (viewport) this.setAutomaticView([viewport.latitude, viewport.longitude], viewport.zoom);
    else void this.location.restore();
  }
  private emitArea() {
    if (!this.map) return;
    const b = this.map.getBounds();
    this.areaChange.emit({
      south: b.getSouth(),
      north: b.getNorth(),
      west: b.getWest(),
      east: b.getEast(),
    });
  }
  private renderMarkers(stations: Station[], active?: string) {
    if (this.markerFrame !== undefined) cancelAnimationFrame(this.markerFrame);
    const overview = this.overviewCountries();
    const points = this.overviewPoints();
    this.markerFrame = requestAnimationFrame(() => {
      this.markerFrame = undefined;
      this.markerRenderer?.render(stations, active, overview, points);
    });
  }

  focus(s: Station, zoom = false) {
    if (!this.map || this.focusedStationId === s.id) return;
    const location = mapLocation(s, COUNTRIES);
    if (!location) return;
    this.focusedStationId = s.id;
    this.automaticMove = true;
    try {
      if (zoom) {
        this.explored = true;
        this.map.setView(
          [location.latitude, location.longitude],
          Math.max(this.map.getZoom(), FOCUS_ZOOM),
          { animate: false },
        );
      } else {
        this.map.panTo([location.latitude, location.longitude], { animate: false });
      }
    } finally {
      this.automaticMove = false;
    }
  }

  private focusCountry(code: string) {
    const country = COUNTRIES.find((c) => c.code === code);
    this.fitArea(country?.bounds || [-180, -70, 180, 80]);
  }
  private fitArea([west, south, east, north]: number[]) {
    if (!this.map) return;
    this.automaticMove = true;
    this.explored = true;
    try {
      this.map.fitBounds(
        [
          [Math.max(-85, south), west],
          [Math.min(85, north), east],
        ],
        {
          animate: false,
          // Clear of the toolbar above and the zoom buttons beside the area.
          paddingTopLeft: [30, 60],
          paddingBottomRight: [60, 30],
          maxZoom: FOCUS_ZOOM,
        },
      );
    } finally {
      this.automaticMove = false;
    }
  }
  private setAutomaticView(point: L.LatLngExpression, zoom: number) {
    this.automaticMove = true;
    try {
      this.map?.setView(point, zoom, { animate: false });
    } finally {
      this.automaticMove = false;
    }
  }
  zoom(delta: number) {
    this.map?.setZoom(this.map.getZoom() + delta);
  }
  setLayer(id: string) {
    const layer = MAP_LAYERS.find((layer) => layer.id === id);
    if (!layer) return;
    this.layerId.set(id);
    this.layersOpen.set(false);
    if (!this.map) return;
    this.tiles?.remove();
    this.notice.set('');
    this.tiles = L.tileLayer(layer.url, {
      maxZoom: 18,
      attribution: layer.attribution,
      className: `map-tiles-${layer.id}`,
      crossOrigin: true,
    })
      .on('tileerror', () => this.notice.set('mapError'))
      .addTo(this.map);
  }
  private hasStationFocus() {
    const station = this.focusedStation();
    return !!station && !!mapLocation(station, COUNTRIES);
  }
  locate() {
    this.location.locate();
  }
  private showLocation(point: LocationPoint, automatic: boolean) {
    if (!this.map) return;
    const coordinates: L.LatLngExpression = [point.latitude, point.longitude];
    if (!automatic) {
      this.setAutomaticView(coordinates, LOCATION_ZOOM);
      this.explored = true;
    } else void this.frameCountry(point);
    this.locationMarker?.remove();
    this.locationMarker = L.circleMarker(coordinates, {
      radius: 7,
      color: '#fff',
      weight: 3,
      fillColor: '#2584ff',
      fillOpacity: 1,
    }).addTo(this.map);
    this.emitArea();
    if (!automatic) this.locationSelected.emit();
    else this.autoplayReady.emit(point);
  }
  /** An already granted location opens the map on the visitor's country. */
  private async frameCountry(point: LocationPoint) {
    // The IP lookup is shared with the catalog; it only settles overlapping border boxes.
    await this.countryLocation.detect();
    // A late location response must not override a user-selected area.
    if (!this.map || this.destroyed || this.explored) return;
    const country = locationCountry(point, COUNTRIES, countryRegions, {
      hint: this.countryLocation.country(),
      stations: [...(this.overviewPoints()?.points || []), ...this.stations()],
    });
    const station = this.focusedStation();
    const stationPoint = station && mapLocation(station, COUNTRIES);
    // Nor may it move the playing station off the map.
    if (country && (!stationPoint || boundsContain(country.bounds, stationPoint)))
      this.fitArea(country.bounds);
    else if (!country && !stationPoint) {
      this.setAutomaticView([point.latitude, point.longitude], LOCATION_ZOOM);
      this.explored = true;
    }
  }
  ngOnDestroy() {
    this.destroyed = true;
    if (this.markerFrame !== undefined) cancelAnimationFrame(this.markerFrame);
    this.location.destroy();
    this.markerRenderer?.destroy();
    this.observer?.disconnect();
    this.map?.remove();
  }
}
