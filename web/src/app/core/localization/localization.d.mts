export const LANGUAGES: { id: string; name: string }[];
export function resolveLanguage(preference: string, countryCode?: string | null): string;
export function languageCountry(language: string): string | null;
export function languageFromPath(pathname: string, basePath?: string): string | null;
export function languagePath(basePath: string, language: string | null): string;
export function localizedPathname(
  pathname: string,
  basePath: string,
  language: string | null,
): string;
export function localizedHref(href: string, basePath: string, language: string | null): string;
export function translate(
  dictionaries: Record<string, Record<string, string>>,
  language: string,
  key: string,
  args?: Array<string | number>,
): string;
export function translateCountry(
  names: Record<string, Record<string, string>>,
  language: string,
  code: string | undefined,
  fallback: string,
): string;
