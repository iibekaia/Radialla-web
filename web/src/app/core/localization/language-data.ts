import en from './locales/en.json';
import enCountries from './country-names/en.json';

/** A language's interface text and country names. */
export interface LanguageData {
  dictionary: Record<string, string>;
  countries: Record<string, string>;
}

/** English is in the main bundle: it is the fallback for every other language. */
export const ENGLISH: LanguageData = { dictionary: en, countries: enCountries };

type Json = Promise<{ default: Record<string, string> }>;

/** Every other language is a chunk of its own, loaded when it is first shown. */
const LOADERS: Record<string, () => Promise<[Awaited<Json>, Awaited<Json>]>> = {
  ka: () => Promise.all([import('./locales/ka.json'), import('./country-names/ka.json')]),
  ru: () => Promise.all([import('./locales/ru.json'), import('./country-names/ru.json')]),
  uk: () => Promise.all([import('./locales/uk.json'), import('./country-names/uk.json')]),
  'zh-Hans': () =>
    Promise.all([import('./locales/zh-Hans.json'), import('./country-names/zh-Hans.json')]),
  ko: () => Promise.all([import('./locales/ko.json'), import('./country-names/ko.json')]),
  hy: () => Promise.all([import('./locales/hy.json'), import('./country-names/hy.json')]),
  tr: () => Promise.all([import('./locales/tr.json'), import('./country-names/tr.json')]),
};

export async function loadLanguage(id: string): Promise<LanguageData> {
  if (id === 'en') return ENGLISH;
  const load = LOADERS[id];
  if (!load) throw Error(`No text for language ${id}`);
  const [dictionary, countries] = await load();
  return { dictionary: dictionary.default, countries: countries.default };
}
