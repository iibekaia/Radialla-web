type StorageProvider = () => Pick<Storage, 'getItem' | 'setItem'>;
export function readPlaybackResume(stationId: string | null, storage?: StorageProvider): boolean;
export function writePlaybackResume(
  stationId: string | null,
  playing: boolean,
  storage?: StorageProvider,
): void;
