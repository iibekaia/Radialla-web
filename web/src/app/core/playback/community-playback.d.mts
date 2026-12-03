import type { Station } from '../../shared/models/station';
export function followCommunityStation(
  active: Station,
  current: Station | undefined,
  running: boolean,
): { station: null; action: 'stop' } | { station: Station; action: 'none' | 'restart' | 'stop' };
