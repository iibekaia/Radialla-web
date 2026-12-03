export interface Country { code: string; name: string; }
export const COUNTRIES: Country[];
export const RADIO_PREFIX: string;
export const RADIO_STATUS: 'not-broadcasting';
export const RADIO_LIMIT: number;
export interface RadioDraft {
  name: string; tagline: string; description: string; genre: string; language: string;
  countryCode: string; city: string; region: string; address: string; timezone: string;
  website: string; imageUrl: string; contactEmail: string;
  latitude: number; longitude: number; publicLocation: boolean;
}
export interface Radio extends RadioDraft {
  id: string; createdAt: string; updatedAt?: string; status: 'not-broadcasting';
}
export interface User { id: string; email: string; }
export interface PublicStation {
  id: string; name: string; country: string; countryCode: string; genre: string;
  frequency: string; imageUrl: string | null; streamUrl: null;
  latitude: number; longitude: number; status: 'not-broadcasting'; description: string; city: string;
}
export function validEmail(value: unknown): boolean;
export function validateRadio(value: unknown): { ok: true; data: RadioDraft } | { ok: false; errors: Record<string, string> };
export function toPublicStation(radio: Radio): PublicStation;
