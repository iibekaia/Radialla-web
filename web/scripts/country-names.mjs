// Reads the app's per-language country names (scripts/generate-country-names.mjs) into one
// object, { en: { GE: 'Georgia', ... }, ka: { ... } }, for the build-time SEO pages.
import { readFile } from 'node:fs/promises';
import { LANGUAGES } from '../src/app/core/localization/localization.mjs';

export async function readCountryNames() {
  return Object.fromEntries(
    await Promise.all(
      LANGUAGES.map(async ({ id }) => [
        id,
        JSON.parse(
          await readFile(
            new URL(`../src/app/core/localization/country-names/${id}.json`, import.meta.url),
            'utf8',
          ),
        ),
      ]),
    ),
  );
}
