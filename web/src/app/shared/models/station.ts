import type { RadioStatus } from '@radialla/contracts';

export interface Station {
  id: string;
  duplicateIds?: string[];
  name: string;
  country: string;
  countryCode?: string;
  genre: string;
  frequency: string;
  imageUrl?: string | null;
  streamUrl: string | null;
  /** A Studio radio's microphone broadcast, while its owner is live. */
  liveUrl?: string | null;
  latitude?: number;
  longitude?: number;
  /** Set only on Studio radios. */
  status?: RadioStatus;
}
