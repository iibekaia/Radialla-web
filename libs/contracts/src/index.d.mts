export interface Country {
  code: string;
  name: string;
}
export const COUNTRIES: Country[];
export const RADIO_PREFIX: string;
export type RadioStatus = 'broadcasting' | 'not-broadcasting';
export type StreamUrlError = 'stream' | 'private' | 'playlist';
export const RADIO_LIMIT: number;
export interface RadioDraft {
  name: string;
  tagline: string;
  description: string;
  genre: string;
  language: string;
  countryCode: string;
  city: string;
  region: string;
  address: string;
  timezone: string;
  website: string;
  imageUrl: string;
  streamUrl: string;
  contactEmail: string;
  latitude: number;
  longitude: number;
  publicLocation: boolean;
}
export interface Radio extends RadioDraft {
  id: string;
  createdAt: string;
  updatedAt?: string;
  status: RadioStatus;
  hidden?: boolean;
}
export interface User {
  id: string;
  email: string;
}
export interface PublicStation {
  id: string;
  name: string;
  country: string;
  countryCode: string;
  genre: string;
  frequency: string;
  imageUrl: string | null;
  streamUrl: string | null;
  liveUrl: string | null;
  latitude: number;
  longitude: number;
  status: RadioStatus;
  description: string;
  city: string;
}
export function radioStatus(radio: {
  streamUrl?: string | null;
  liveUrl?: string | null;
}): RadioStatus;
export function isStreamStationId(id: unknown): id is string;
export function streamUrlError(value: string): StreamUrlError | null;
export function validEmail(value: unknown): boolean;
export function validateRadio(
  value: unknown,
): { ok: true; data: RadioDraft } | { ok: false; errors: Record<string, string> };
export function toPublicStation(radio: Radio, liveUrl?: string | null): PublicStation;
