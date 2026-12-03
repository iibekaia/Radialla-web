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
  latitude?: number;
  longitude?: number;
  status?: 'not-broadcasting';
}
