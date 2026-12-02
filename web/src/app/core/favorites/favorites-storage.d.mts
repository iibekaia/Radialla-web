import type { Station } from '../../shared/models/station';
type StorageProvider = () => Pick<Storage, 'getItem' | 'setItem'>;
export const FAVORITES_KEY: string;
export function readFavorites(storage?: StorageProvider): string[];
export function writeFavorites(ids: readonly string[], storage?: StorageProvider): boolean;
export function missingFavoriteIds(
  ids: readonly string[],
  stations: readonly Station[],
  limit?: number,
): string[];
export function lookupStations(
  ids: readonly string[],
  find: (id: string) => Promise<Station | null>,
  concurrency?: number,
): Promise<Station[]>;
