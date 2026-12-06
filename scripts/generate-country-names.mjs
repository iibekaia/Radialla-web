import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { LANGUAGES } from '../web/src/app/core/localization/localization.mjs';

// Bundle ICU/CLDR country names so translation does not depend on browser Intl data. One file
// per language, so the app loads only the names of the language it shows.
const countries = JSON.parse(
  await readFile(new URL('../web/src/app/shared/data/countries.json', import.meta.url), 'utf8'),
);
const directory = new URL('../web/src/app/core/localization/country-names/', import.meta.url);
await mkdir(directory, { recursive: true });
for (const { id } of LANGUAGES) {
  if (!Intl.DisplayNames.supportedLocalesOf([id]).length) throw Error(`Missing locale: ${id}`);
  const display = new Intl.DisplayNames([id], { type: 'region', fallback: 'none' });
  const names = Object.fromEntries(
    countries.map(({ code, name }) => [code, display.of(code) || name]),
  );
  await writeFile(new URL(`${id}.json`, directory), JSON.stringify(names, null, 2) + '\n');
}
