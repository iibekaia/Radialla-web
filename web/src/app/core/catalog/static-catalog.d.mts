import type { Station } from '../../shared/models/station';
export const STATIC_COUNTS_FILE: string;
export function staticStationsFile(code: string): string;
export function fetchStaticCounts(
  fetcher?: typeof fetch,
  signal?: AbortSignal,
): Promise<{ code: string; count: number }[]>;
export function fetchStaticStations(
  code: string,
  fetcher?: typeof fetch,
  signal?: AbortSignal,
): Promise<Station[]>;
