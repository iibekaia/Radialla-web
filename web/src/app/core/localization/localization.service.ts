import {
  DestroyRef,
  Injectable,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
} from '@angular/core';
import { LanguagePreferenceService } from './language-preference.service';
import { CountryLocationService } from './country-location.service';
import { LANGUAGE_KEY, writeDisplayedLanguage } from './language-storage.mjs';
import {
  LANGUAGES,
  languageFromPath,
  localizedHref,
  localizedPathname,
  languagePath,
  resolveLanguage,
  translate,
  translateCountry,
} from './localization.mjs';
import { ENGLISH, LanguageData, loadLanguage } from './language-data';

@Injectable({ providedIn: 'root' })
export class LocalizationService {
  readonly preference = inject(LanguagePreferenceService);
  readonly languages = LANGUAGES;
  private readonly location = inject(CountryLocationService);
  private readonly basePath = new URL(document.baseURI).pathname;
  /** The app started on the root page, whose address follows the automatic language. */
  readonly startedAtHome = window.location.pathname === this.basePath;
  /** A language page URL (/ru/, /en/, ...) wins over saved and automatic choices. */
  private readonly pathLanguage = signal(languageFromPath(window.location.pathname, this.basePath));
  readonly language = computed(
    () => this.pathLanguage() || resolveLanguage(this.preference.value(), this.location.country()),
  );
  /** The text of every language loaded so far; English is always there. */
  private readonly loaded = signal<Record<string, LanguageData>>({ en: ENGLISH });
  private readonly loading = new Map<string, Promise<void>>();
  /**
   * The language the interface text is in: the chosen one once its text has loaded, until then
   * the one before, so switching never flashes English text.
   */
  readonly textLanguage = linkedSignal<
    { language: string; loaded: Record<string, LanguageData> },
    string
  >({
    source: () => ({ language: this.language(), loaded: this.loaded() }),
    computation: ({ language, loaded }, previous) =>
      loaded[language] ? language : (previous?.value ?? 'en'),
  });
  private readonly dictionaries = computed(() =>
    Object.fromEntries(Object.entries(this.loaded()).map(([id, data]) => [id, data.dictionary])),
  );
  private readonly countryNames = computed(() =>
    Object.fromEntries(Object.entries(this.loaded()).map(([id, data]) => [id, data.countries])),
  );
  constructor() {
    // Keep automatic detection reactive: writing the URL must not turn its initial
    // fallback language into an explicit language preference.
    effect(() => {
      const language = this.language();
      if (!this.startedAtHome || this.pathLanguage()) return;
      const { pathname, search, hash } = window.location;
      const path = languageFromPath(pathname, this.basePath)
        ? localizedPathname(pathname, this.basePath, language)
        : languagePath(this.basePath, language);
      if (path !== pathname) history.replaceState(history.state, '', path + search + hash);
    });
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
      const language = this.language();
      untracked(() => void this.load(language));
    });
    effect(() => {
      document.documentElement.lang = this.textLanguage();
      // The root page's prebuilt loading screen reads this before the app starts next time.
      if (!this.pathLanguage()) writeDisplayedLanguage(this.textLanguage());
      // The page title and description follow the page too: see PageRouteService.
    });
  }
  /** Loads a language's text once; a language that fails to load shows English until retried. */
  load(language: string): Promise<void> {
    if (this.loaded()[language]) return Promise.resolve();
    let pending = this.loading.get(language);
    if (!pending) {
      pending = loadLanguage(language).then(
        (data) => this.loaded.update((all) => ({ ...all, [language]: data })),
        (error: unknown) => {
          this.loading.delete(language);
          console.warn(`Radialla: no ${language} text`, error);
        },
      );
      this.loading.set(language, pending);
    }
    return pending;
  }
  /** Settles once the chosen language's text has loaded; the app waits for it to start. */
  ready(): Promise<void> {
    return this.load(this.language());
  }
  t(key: string, ...args: Array<string | number>) {
    return translate(
      this.dictionaries(),
      this.textLanguage(),
      key,
      args.map((a) => (typeof a === 'number' ? this.number(a) : a)),
    );
  }
  /** The current address on the shown language's page, for links shared with others. */
  pageHref(href = window.location.href) {
    return localizedHref(href, this.basePath, this.language());
  }
  number(value: number) {
    return new Intl.NumberFormat(this.textLanguage()).format(value);
  }
  country(fallback: string, code?: string) {
    return translateCountry(this.countryNames(), this.textLanguage(), code, fallback);
  }
  choose(value: string) {
    if (value !== 'auto' && !LANGUAGES.some((l) => l.id === value)) return;
    this.preference.save(value);
    if (!this.pathLanguage()) return;
    // Keep a language page URL in step with the manual choice so reloads and shared links match.
    const next = value === 'auto' ? null : value;
    this.pathLanguage.set(next);
    const { pathname, search, hash } = window.location;
    history.replaceState(
      history.state,
      '',
      localizedPathname(pathname, this.basePath, next) + search + hash,
    );
  }
}
