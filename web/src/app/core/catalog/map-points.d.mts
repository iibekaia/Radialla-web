import type { CatalogEntry } from './viewport-catalog.mjs';
export interface MapPoint {
  latitude: number;
  longitude: number;
  countryCode: string;
  count: number;
}
export interface MapPointIndex {
  generatedAt: string;
  points: MapPoint[];
  located: Record<string, number>;
}
export const MAP_POINTS_TTL: number;
export function decodeMapPoints(value: unknown): MapPointIndex | null;
export function fetchMapPoints(
  apiBaseUrl: string,
  fetcher?: typeof fetch,
  signal?: AbortSignal,
): Promise<MapPointIndex>;
export function unlocatedCount(entry: CatalogEntry, index: MapPointIndex): number;
