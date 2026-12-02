import { Station } from '../../shared/models/station';
import { Country } from '../../shared/data/countries';
import { LocationPoint } from '../../core/playback/autoplay-station.mjs';
import { MapArea } from '../../shared/stations/station-geometry';
export function filterStations(
  stations: Station[],
  country: Country | undefined,
  favoriteIds?: string[],
): Station[];
export interface StationView {
  country: Country | undefined;
  favoriteIds?: string[];
  area: MapArea | null;
  countries: Country[];
}
export function stationInView(station: Station, view: StationView): boolean;
export function areaStation(
  active: Station | null | undefined,
  visible: Station[],
  view: StationView,
): Station | undefined;
export function startupStation(
  catalog: Station[],
  restored: Station | null,
  visible: Station[],
  location: LocationPoint | null,
): Station | undefined;
export function adjacentStation(
  stations: Station[],
  activeId: string | undefined,
  delta: number,
): Station | undefined;
export function emptyStationMessage(
  countryName: string | undefined,
  favoritesOnly: boolean,
  loading: boolean,
  countryStationCount: number,
): { key: string; args: string[] };
