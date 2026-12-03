import * as L from 'leaflet';
import { RADIO_PREFIX } from '@radialla/contracts';
import { Station } from '../../shared/models/station';
import { mapLocation } from '../../shared/stations/map-location.mjs';
import { COUNTRIES } from '../../shared/data/countries';
import { CatalogEntry } from '../../core/catalog/viewport-catalog.mjs';
import { MapPointIndex, unlocatedCount } from '../../core/catalog/map-points.mjs';
import { ClusterItem, clusterPoints } from './point-clusters.mjs';

import { LocalizationService } from '../../core/localization/localization.service';
import { createStationPicker, fitStationPicker } from './map-station-picker';

type Placement = {
  station: Station;
  latitude: number;
  longitude: number;
  approximate: boolean;
  capital?: string;
};

/** Owns marker grouping, labels and selection; the map component owns navigation. */
export class StationMarkers {
  private readonly markers: L.LayerGroup;
  constructor(
    private readonly map: L.Map,
    private readonly i18n: LocalizationService,
    private readonly onSelect: (station: Station) => void,
    private readonly onSelectCountry: (code: string) => void,
  ) {
    this.markers = L.layerGroup().addTo(map);
  }
  render(
    stations: Station[],
    active?: string,
    overview: CatalogEntry[] = [],
    points: MapPointIndex | null = null,
  ) {
    this.markers.clearLayers();
    const map = this.map,
      bounds = map.getBounds().pad(0.1),
      groups = new Map<string, Placement[]>();
    const center = map.getCenter().lng;
    if (points) this.renderPoints(points, overview, bounds, center);
    else for (const country of overview) this.renderCountry(country, bounds, center);
    const overviewMode = overview.length > 0 || points !== null;
    for (const station of stations) {
      if (
        overviewMode &&
        !station.id.startsWith(RADIO_PREFIX) &&
        (station.id !== active || !station.streamUrl)
      )
        continue;
      const location = mapLocation(station, COUNTRIES);
      if (!location) continue;
      const longitude = location.longitude + 360 * Math.round((center - location.longitude) / 360);
      const s = { station, ...location, longitude };
      if (!bounds.contains([s.latitude, longitude])) continue;
      const p = map.latLngToContainerPoint([s.latitude, longitude]);
      // Keep country placements separate from precise station clusters.
      const key = s.approximate
        ? `country:${s.latitude}:${s.longitude}`
        : station.id === active
          ? 'active'
          : `${Math.floor(p.x / 44)}:${Math.floor(p.y / 44)}`;
      const group = groups.get(key) || [];
      group.push(s);
      groups.set(key, group);
    }
    for (const group of groups.values()) {
      const s = group[0];
      const cluster = group.length > 1;
      const lat = group.reduce((n, s) => n + s.latitude, 0) / group.length,
        lon = group.reduce((n, s) => n + s.longitude, 0) / group.length;
      const approximate = s.approximate;
      const labelText =
        (cluster ? this.i18n.t('%@ რადიოსადგური', group.length) : s.station.name) +
        (approximate
          ? ` — ${this.i18n.t('approximateLocation')}${s.capital ? ` (${s.capital})` : ''}`
          : '');
      const marker = L.marker([lat, lon], {
        title: labelText,
        alt: labelText,
        icon: L.divIcon({
          className:
            'station-pin' +
            (group.every((s) => s.station.id.startsWith(RADIO_PREFIX)) ? ' community' : '') +
            (cluster ? ' cluster' : '') +
            (approximate ? ' approximate' : '') +
            (group.some((s) => s.station.id === active) ? ' active' : ''),
          html: cluster ? `<span>${this.i18n.number(group.length)}</span>` : '<span></span>',
          iconSize: [36, 36],
          iconAnchor: [18, 18],
        }),
      });
      const label = document.createElement('span');
      label.textContent = labelText;
      marker.bindTooltip(label, { direction: 'top' });
      const colocated = group.every(
        (point) => point.latitude === s.latitude && point.longitude === s.longitude,
      );
      if (approximate || (cluster && colocated)) {
        // Coincident markers cannot be separated by zooming. Offer every station directly.
        // A country capital can hold thousands of stations, so the list is built only when
        // the picker opens, not on every map redraw.
        const content = () =>
          createStationPicker(
            group.map(({ station }) => station),
            active,
            this.i18n.country(s.station.country, s.station.countryCode) || this.i18n.t('stations'),
            approximate
              ? this.i18n.t(s.capital ? 'countryLocationNotice' : 'countryAreaLocationNotice')
              : '',
            this.i18n,
            (station) => {
              this.onSelect(station);
              this.map.closePopup();
            },
          );
        // Opening the picker must not pan the map and trigger area autoplay.
        marker.bindPopup(content, {
          className: 'station-picker-popup',
          maxWidth: 340,
          minWidth: 220,
          autoPan: false,
        });
        marker.on('popupopen', () => {
          marker.closeTooltip();
          const popup = marker.getPopup();
          if (popup) fitStationPicker(popup, this.map);
        });
      } else {
        marker.on('click', () => {
          if (cluster) {
            map.fitBounds(
              L.latLngBounds(group.map((s) => [s.latitude, s.longitude] as L.LatLngTuple)),
              { maxZoom: Math.min(18, map.getZoom() + 3), padding: [30, 30] },
            );
          } else this.onSelect(s.station);
        });
      }
      marker.addTo(this.markers);
    }
  }

  /** World overview from real broadcaster positions, clustered so markers never overlap. */
  private renderPoints(
    index: MapPointIndex,
    countries: CatalogEntry[],
    bounds: L.LatLngBounds,
    center: number,
  ) {
    const items: ClusterItem[] = [];
    const add = (latitude: number, lng: number, count: number, located: number, code: string) => {
      const longitude = lng + 360 * Math.round((center - lng) / 360);
      if (!bounds.contains([latitude, longitude])) return;
      const { x, y } = this.map.latLngToContainerPoint([latitude, longitude]);
      items.push({ x, y, latitude, longitude, count, located, countryCode: code });
    };
    for (const point of index.points)
      add(point.latitude, point.longitude, point.count, point.count, point.countryCode);
    // Stations without coordinates count at the capital, where the loaded country places them.
    for (const country of countries) {
      const count = unlocatedCount(country, index);
      if (count > 0 && COUNTRIES.some((c) => c.code === country.code))
        add(country.latitude, country.longitude, count, 0, country.code);
    }
    for (const cluster of clusterPoints(items)) {
      const unlocated = cluster.located === 0;
      const country =
        unlocated && cluster.countries.length === 1
          ? countries.find((c) => c.code === cluster.countries[0])
          : undefined;
      const label = country
        ? `${this.i18n.country(country.name, country.code)} — ${this.i18n.t('countryUnlocated', cluster.count)}`
        : this.i18n.t('%@ რადიოსადგური — მიახლოება', cluster.count);
      const content = document.createElement('span');
      content.textContent = this.i18n.number(cluster.count);
      const marker = L.marker([cluster.latitude, cluster.longitude], {
        title: label,
        alt: label,
        icon: L.divIcon({
          className: 'station-pin cluster' + (unlocated ? ' approximate' : ''),
          html: content,
          iconSize: [40, 40],
          iconAnchor: [20, 20],
        }),
      });
      const tooltip = document.createElement('span');
      tooltip.textContent = label;
      marker.bindTooltip(tooltip, { direction: 'top' });
      // Only unlocated stations here: zooming cannot spread them, so load the country.
      // Otherwise zoom in; past the overview the closer view loads full country lists.
      marker.on('click', () =>
        country
          ? this.onSelectCountry(country.code)
          : this.map.fitBounds(
              [
                [cluster.south, cluster.west],
                [cluster.north, cluster.east],
              ],
              { maxZoom: Math.min(18, this.map.getZoom() + 3), padding: [30, 30] },
            ),
      );
      marker.addTo(this.markers);
    }
  }

  /** Fallback overview without the position index: one live count per country capital. */
  private renderCountry(country: CatalogEntry, bounds: L.LatLngBounds, center: number) {
    if (country.count <= 0 || !COUNTRIES.some((c) => c.code === country.code)) return;
    const longitude = country.longitude + 360 * Math.round((center - country.longitude) / 360);
    if (!bounds.contains([country.latitude, longitude])) return;
    const label = `${this.i18n.country(country.name, country.code)} — ${this.i18n.t('countryOverview', country.count)}`;
    const content = document.createElement('span');
    content.textContent = this.i18n.number(country.count);
    const marker = L.marker([country.latitude, longitude], {
      title: label,
      alt: label,
      icon: L.divIcon({
        className: 'station-pin cluster country-overview',
        html: content,
        iconSize: [40, 40],
        iconAnchor: [20, 20],
      }),
    });
    const tooltip = document.createElement('span');
    tooltip.textContent = label;
    marker.bindTooltip(tooltip, { direction: 'top' });
    marker.on('click', () => this.onSelectCountry(country.code));
    marker.addTo(this.markers);
  }

  destroy() {
    this.markers.remove();
  }
}
