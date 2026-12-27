/**
 * Country pages: <base><language>/radio/<country slug>/, for example /ka/radio/georgia/, and
 * the station pages below them: /ka/radio/georgia/hereti-fm-9616a5b2/. The build writes an
 * indexable copy of index.html for each (web/scripts/seo-pages.mjs). The app opens the country
 * such an address names and keeps a language page's address in step with the chosen country.
 * The root page has no country pages.
 */
import {
  LANGUAGES,
  languageCountry,
  languageFromPath,
  languagePath,
} from '../localization/localization.mjs';

export const COUNTRY_SEGMENT = 'radio';
/**
 * The language the root page is built in. The root shows the same page as this language's page,
 * so search engines are pointed to that one (its canonical address).
 */
export const ROOT_LANGUAGE = 'ka';

/**
 * The text a country page's title comes from. A language's own country has a title of its own,
 * in the words people there search with ("ქართული რადიო", not "საქართველო — რადიო").
 */
export function countryTitleKey(language, code) {
  return languageCountry(language) === code ? 'seoLocalCountryTitle' : 'seoCountryTitle';
}

/** ASCII slug of an English country name ("São Tomé and Príncipe" → "sao-tome-and-principe"). */
export function countrySlug(name) {
  return String(name ?? '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** The country's page in a language, or null without a language or a usable name. */
export function countryPagePath(basePath, language, country) {
  const page = languagePath(basePath, language);
  const slug = countrySlug(country?.name);
  if (!slug || page === languagePath(basePath, null)) return null;
  return `${page}${COUNTRY_SEGMENT}/${slug}/`;
}

/** A station's page below its country's page, or null where the country has no page. */
export function stationPagePath(basePath, language, country, stationSlug) {
  const page = countryPagePath(basePath, language, country);
  return page && stationSlug ? `${page}${stationSlug}/` : null;
}

/**
 * The code of the country a country or station page address names, or null for any other
 * address.
 */
export function countryFromPath(pathname, basePath, countries) {
  const language = languageFromPath(pathname, basePath);
  if (!language) return null;
  const [segment, slug, , ...rest] = pathname
    .slice(languagePath(basePath, language).length)
    .split('/');
  if (segment !== COUNTRY_SEGMENT || !slug || rest.some(Boolean)) return null;
  const wanted = slug.toLowerCase();
  return countries.find((c) => countrySlug(c.name) === wanted)?.code ?? null;
}

/**
 * The address that shows a country choice: the country's page, or the language page when no
 * country is chosen. Null on the root page, whose address stays as it is.
 */
export function countryAddress(pathname, basePath, country) {
  const language = languageFromPath(pathname, basePath);
  if (!language) return null;
  return countryPagePath(basePath, language, country) || languagePath(basePath, language);
}

/**
 * The canonical address and language versions of the root, a language page or a country page,
 * as the build writes them (web/scripts/seo-pages.mjs): each language's version, with English
 * as x-default. The root's canonical address is its language's page, which lists the versions.
 * Null for any other address (station pages), whose built tags stay.
 */
export function pageLinks(site, pathname, basePath, countries) {
  if (pathname === languagePath(basePath, null))
    return { canonical: site + languagePath(basePath, ROOT_LANGUAGE), alternates: [] };
  const language = languageFromPath(pathname, basePath);
  if (!language) return null;
  const version = (path, hreflang) => ({ hreflang, href: site + path });
  if (pathname === languagePath(basePath, language))
    return {
      canonical: site + pathname,
      alternates: [
        version(languagePath(basePath, 'en'), 'x-default'),
        ...LANGUAGES.map(({ id }) => version(languagePath(basePath, id), id)),
      ],
    };
  const country = countries.find((c) => c.code === countryFromPath(pathname, basePath, countries));
  if (!country || pathname !== countryPagePath(basePath, language, country)) return null;
  return {
    canonical: site + pathname,
    alternates: [
      version(countryPagePath(basePath, 'en', country), 'x-default'),
      ...LANGUAGES.map(({ id }) => version(countryPagePath(basePath, id, country), id)),
    ],
  };
}
