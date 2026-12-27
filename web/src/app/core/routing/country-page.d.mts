export const COUNTRY_SEGMENT: string;
export const ROOT_LANGUAGE: string;
export function countryTitleKey(
  language: string,
  code: string | null | undefined,
): 'seoLocalCountryTitle' | 'seoCountryTitle';
export function countrySlug(name: string | null | undefined): string;
export function countryPagePath(
  basePath: string,
  language: string | null,
  country: { name: string } | null | undefined,
): string | null;
export function stationPagePath(
  basePath: string,
  language: string | null,
  country: { name: string } | null | undefined,
  stationSlug: string,
): string | null;
export function countryFromPath(
  pathname: string,
  basePath: string,
  countries: ReadonlyArray<{ code: string; name: string }>,
): string | null;
export function countryAddress(
  pathname: string,
  basePath: string,
  country: { name: string } | null | undefined,
): string | null;
export interface PageLinks {
  canonical: string;
  alternates: { hreflang: string; href: string }[];
}
export function pageLinks(
  site: string,
  pathname: string,
  basePath: string,
  countries: ReadonlyArray<{ code: string; name: string }>,
): PageLinks | null;
