import type { Station } from '../../shared/models/station';
type StorageProvider = () => Pick<Storage, 'getItem' | 'setItem'>;
export const FAVORITES_KEY: string;
export const FAVORITES_FILE: string;
export const MAX_IMPORT_BYTES: number;
export const MAX_FAVORITE_IDS: number;
export const MAX_ID_LENGTH: number;
export type FavoritesImport =
  | { ok: true; ids: string[] }
  | { ok: false; reason: 'invalid' | 'tooLarge' };
export function readFavorites(storage?: StorageProvider): string[];
export function writeFavorites(ids: readonly string[], storage?: StorageProvider): boolean;
export function favoriteId(value: unknown): string | null;
export function parseFavoritesImport(text: unknown): FavoritesImport;
export function mergeFavoriteIds(
  existing: readonly string[],
  imported: readonly string[],
  max?: number,
): { ids: string[]; added: string[] };
export function serializeFavorites(
  ids: readonly string[],
  stations?: readonly Station[],
  now?: Date,
): string;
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
