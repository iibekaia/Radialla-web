import { Injectable, computed, effect, inject, signal, DestroyRef } from '@angular/core';
import { LanguagePreferenceService } from './language-preference.service';
import { CountryLocationService } from './country-location.service';
import { LANGUAGE_KEY, writeDisplayedLanguage } from './language-storage.mjs';
import {
  LANGUAGES,
  languageFromPath,
  languagePath,
  localizedHref,
  resolveLanguage,
  translate,
  translateCountry,
} from './localization.mjs';
import countryNames from './country-names.json';
import en from './locales/en.json';
import ka from './locales/ka.json';
import ru from './locales/ru.json';
import uk from './locales/uk.json';
import zh from './locales/zh-Hans.json';
import ko from './locales/ko.json';
import hy from './locales/hy.json';
import tr from './locales/tr.json';
const dictionaries: Record<string, Record<string, string>> = {
  en,
  ka,
  ru,
  uk,
  'zh-Hans': zh,
  ko,
  hy,
  tr,
};
@Injectable({ providedIn: 'root' })
export class LocalizationService {
  readonly preference = inject(LanguagePreferenceService);
  readonly languages = LANGUAGES;
  private readonly location = inject(CountryLocationService);
  private readonly basePath = new URL(document.baseURI).pathname;
  /** A language page URL (/ru/, /en/, ...) wins over saved and automatic choices. */
  private readonly pathLanguage = signal(languageFromPath(window.location.pathname, this.basePath));
  readonly language = computed(
    () => this.pathLanguage() || resolveLanguage(this.preference.value(), this.location.country()),
  );
  constructor() {
    const storage = (e: StorageEvent) => {
      if (e.key === LANGUAGE_KEY || e.key === null) this.preference.refresh();
    };
    window.addEventListener('storage', storage);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('storage', storage);
    });
    effect(() => {
      if (!this.pathLanguage() && this.preference.value() === 'auto') void this.location.detect();
    });
    effect(() => {
      document.documentElement.lang = this.language();
      // The root page's prebuilt loading screen reads this before the app starts next time.
      if (!this.pathLanguage()) writeDisplayedLanguage(this.language());
      document.title = `Radialla · ${this.t('seoTitle')}`;
      document
        .querySelector('meta[name="description"]')
        ?.setAttribute('content', this.t('seoDescription'));
    });
  }
  t(key: string, ...args: Array<string | number>) {
    return translate(
      dictionaries,
      this.language(),
      key,
      args.map((a) => (typeof a === 'number' ? this.number(a) : a)),
    );
  }
  /** The current address on the shown language's page, for links shared with others. */
  pageHref(href = window.location.href) {
    return localizedHref(href, this.basePath, this.language());
  }
  number(value: number) {
    return new Intl.NumberFormat(this.language()).format(value);
  }
  country(fallback: string, code?: string) {
    return translateCountry(countryNames, this.language(), code, fallback);
  }
  choose(value: string) {
    if (value !== 'auto' && !LANGUAGES.some((l) => l.id === value)) return;
    this.preference.save(value);
    if (!this.pathLanguage()) return;
    // Keep a language page URL in step with the manual choice so reloads and shared links match.
    const next = value === 'auto' ? null : value;
    this.pathLanguage.set(next);
    const { search, hash } = window.location;
    history.replaceState(history.state, '', languagePath(this.basePath, next) + search + hash);
  }
}
