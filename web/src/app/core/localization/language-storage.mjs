/** Storage keys shared by the app and the prebuilt loading screen (web/scripts/seo-pages.mjs). */
export const LANGUAGE_KEY = 'radialla.language';
/** The language the language-neutral root page last showed, saved or detected automatically. */
export const DISPLAYED_LANGUAGE_KEY = 'radialla.displayedLanguage';

/** Remembers the shown language so the next visit's loading screen can use it before the app starts. */
export function writeDisplayedLanguage(language, storage = () => localStorage) {
  try {
    const store = storage();
    if (store.getItem(DISPLAYED_LANGUAGE_KEY) !== language)
      store.setItem(DISPLAYED_LANGUAGE_KEY, language);
    return true;
  } catch {
    return false;
  }
}
