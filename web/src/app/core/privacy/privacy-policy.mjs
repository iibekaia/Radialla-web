import { LANGUAGES } from '../localization/localization.mjs';

/** Relative to the app's base URL, including on country and station pages. */
export function privacyPolicyPath(language) {
  const selected = LANGUAGES.find(({ id }) => id === language)?.id || 'en';
  return `${selected.toLowerCase()}/privacy/`;
}
