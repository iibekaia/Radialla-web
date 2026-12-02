import type { Station } from '../../shared/models/station';
export function randomItem<T>(items: T[], random?: () => number): T | null;
export function discoveryStation(
  stations: Station[],
  recent?: string[],
  activeId?: string | null,
  random?: () => number,
): Station | null;
