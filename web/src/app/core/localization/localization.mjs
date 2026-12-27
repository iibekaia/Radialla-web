export const LANGUAGES = [
  { id: 'en', name: 'English' },
  { id: 'ka', name: 'ქართული' },
  { id: 'ru', name: 'Русский' },
  { id: 'uk', name: 'Українська' },
  { id: 'zh-Hans', name: '简体中文' },
  { id: 'ko', name: '한국어' },
  { id: 'hy', name: 'Հայերեն' },
  { id: 'tr', name: 'Türkçe' },
];
const countryLanguages = {
  GE: 'ka',
  RU: 'ru',
  UA: 'uk',
  CN: 'zh-Hans',
  KR: 'ko',
  AM: 'hy',
  TR: 'tr',
};
export function resolveLanguage(preference, countryCode) {
  if (LANGUAGES.some((l) => l.id === preference)) return preference;
  const code = typeof countryCode === 'string' ? countryCode.trim().toUpperCase() : '';
  return /^[A-Z]{2}$/.test(code) ? countryLanguages[code] || 'en' : 'en';
}
/** The country whose language this is (Georgia for Georgian), or null: English has none. */
export function languageCountry(language) {
  return Object.keys(countryLanguages).find((code) => countryLanguages[code] === language) ?? null;
}
/** Language pages live at <base>/<lowercase id>/, e.g. /ru/ or /zh-hans/. */
export function languageFromPath(pathname, basePath = '/') {
  if (typeof pathname !== 'string' || typeof basePath !== 'string') return null;
  const base = basePath.endsWith('/') ? basePath : basePath + '/';
  if (!pathname.startsWith(base)) return null;
  const segment = pathname.slice(base.length).split('/')[0].toLowerCase();
  return LANGUAGES.find((l) => l.id.toLowerCase() === segment)?.id || null;
}

/** The path of a language page, or the base path for automatic language. */
export function languagePath(basePath, language) {
  const base = basePath.endsWith('/') ? basePath : basePath + '/';
  const known = LANGUAGES.find((l) => l.id === language);
  return known ? `${base}${known.id.toLowerCase()}/` : base;
}

/**
 * The same page in another language: swaps the language segment and keeps the page below it
 * (/en/radio/georgia/ → /ka/radio/georgia/). Pages below a language exist only on language
 * pages, so automatic language (null) leads to the base path.
 */
export function localizedPathname(pathname, basePath, language) {
  const target = languagePath(basePath, language);
  const current = languageFromPath(pathname, basePath);
  if (!current || target === languagePath(basePath, null)) return target;
  return target + pathname.slice(languagePath(basePath, current).length);
}

/**
 * The same address on a language page, keeping query and hash. Shared links use it so link
 * previews (built per language page) are in the sharer's interface language.
 */
export function localizedHref(href, basePath, language) {
  const url = new URL(href);
  url.pathname = localizedPathname(url.pathname, basePath, language);
  return url.href;
}

export function translate(dictionaries, language, key, args = []) {
  const format = dictionaries[language]?.[key] ?? dictionaries.en[key] ?? key;
  let index = 0;
  return format.replace(/%@/g, () => String(args[index++] ?? ''));
}

export function translateCountry(names, language, code, fallback) {
  const key = typeof code === 'string' ? code.toUpperCase() : '';
  return names[language]?.[key] || names.en?.[key] || fallback;
}
