export interface CountryBox {
  code: string;
  /** west, south, east, north */
  bounds: number[];
}
export interface LocatedStation {
  latitude?: number;
  longitude?: number;
  countryCode?: string;
}
export interface LocationCountry {
  code: string;
  /** west, south, east, north */
  bounds: number[];
}
export function locationCountry(
  point: { latitude: number; longitude: number },
  countries: CountryBox[],
  regions: Record<string, number[][]>,
  options?: { hint?: string | null; stations?: Iterable<LocatedStation> },
): LocationCountry | null;
export function boundsContain(
  bounds: number[],
  point: { latitude: number; longitude: number },
): boolean;
