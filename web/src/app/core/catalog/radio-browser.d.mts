import type { Station } from '../../shared/models/station';
export const RADIO_HOSTS: string[];
export function fetchRadioStation(
  id: string,
  fetcher?: typeof fetch,
  signal?: AbortSignal,
): Promise<Station | null>;
export function fetchCountryCounts(
  fetcher?: typeof fetch,
  signal?: AbortSignal,
): Promise<{ code: string; count: number }[]>;
export function normalizeStation(raw: unknown): Station | null;
export function fetchPopularStationRows(
  country: string,
  limit: number,
  fetcher?: typeof fetch,
  signal?: AbortSignal,
): Promise<Record<string, unknown>[]>;
export function fetchRadioPage(
  offset: number,
  limit?: number,
  country?: string,
  fetcher?: typeof fetch,
  signal?: AbortSignal,
): Promise<{ stations: Station[]; count: number }>;
