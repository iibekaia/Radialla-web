import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { LocalizationService } from '../localization/localization.service';
import { languageFromPath, localizedPathname } from '../localization/localization.mjs';
import { COUNTRIES } from '../../shared/data/countries';
import {
  type PageLinks,
  countryAddress,
  countryFromPath,
  countryPagePath,
  countryTitleKey,
  pageLinks,
} from './country-page.mjs';

/** The station a station page is about, with the title and description the build wrote. */
interface StationPage {
  id: string;
  language: string | null;
  title: string;
  description: string;
}

/** Station pages carry the station's full ID; their address shows only part of it. */
function readStationPage(basePath: string): StationPage | null {
  const id = document.querySelector('meta[name="radialla-station"]')?.getAttribute('content');
  if (!id?.trim()) return null;
  return {
    id: id.trim(),
    language: languageFromPath(window.location.pathname, basePath),
    title: document.title,
    description: document.querySelector('meta[name="description"]')?.getAttribute('content') || '',
  };
}

/** The site the build named in the page's canonical address, or null on a page without one (404). */
function builtSite(): string | null {
  const href = document.querySelector('link[rel="canonical"]')?.getAttribute('href');
  try {
    return href ? new URL(href).origin : null;
  } catch {
    return null;
  }
}

/** Puts a page's canonical address, og:url and language versions in the head. */
function applyLinks({ canonical, alternates }: PageLinks) {
  const anchor = document.querySelector('link[rel="canonical"]');
  if (!anchor || anchor.getAttribute('href') === canonical) return;
  anchor.setAttribute('href', canonical);
  document.querySelector('meta[property="og:url"]')?.setAttribute('content', canonical);
  document.querySelectorAll('link[rel="alternate"][hreflang]').forEach((link) => link.remove());
  let last = anchor;
  for (const { hreflang, href } of alternates) {
    const link = document.createElement('link');
    link.rel = 'alternate';
    link.hreflang = hreflang;
    link.href = href;
    last.after(link);
    last = link;
  }
}

/**
 * Keeps the address, title and description in step with the page being shown. A country page
 * (/en/radio/georgia/) opens on its country. On a language page, choosing a country moves the
 * address to that country's page, so a reload or a copied address keeps it; the root page
 * keeps its address. A station page (/en/radio/georgia/hereti-fm-9616a5b2/) opens on its
 * country and station and keeps its address until another station or language replaces it.
 * The title matches the one the build wrote for that page, and the canonical address, og:url
 * and hreflang versions follow the address the way the build writes them, except on the root page:
 * its address follows the visitor's language, its canonical address does not.
 */
@Injectable({ providedIn: 'root' })
export class PageRouteService {
  private readonly i18n = inject(LocalizationService);
  private readonly basePath = new URL(document.baseURI).pathname;
  private readonly site = builtSite();
  /** The country the address named when the app started. */
  readonly initialCountry = countryFromPath(window.location.pathname, this.basePath, COUNTRIES);
  private readonly country = signal(this.initialCountry);
  private readonly stationPage = signal(readStationPage(this.basePath));
  /** The ID of the station the page was about when the app started. */
  readonly initialStation = this.stationPage()?.id ?? null;
  /** The station the page is about until another station or language replaces it. */
  readonly pageStation = computed(() => this.stationPage()?.id ?? null);
  /**
   * The app still shows the country or station the page was built about, so the text the build
   * wrote for it applies (in the page's language: see PageGuideComponent).
   */
  readonly showsBuiltPage = computed(
    () => this.country() === this.initialCountry && this.pageStation() === this.initialStation,
  );
  /** What the page's one main heading (H1) names: the site, the chosen country or the station. */
  readonly topic = computed<'site' | 'country' | 'station'>(() =>
    this.stationPage() ? 'station' : this.country() ? 'country' : 'site',
  );
  constructor() {
    effect(() => {
      const station = this.stationPage();
      const country = COUNTRIES.find((c) => c.code === this.country());
      const name = country && this.i18n.country(country.name, country.code);
      document.title = station
        ? station.title
        : name
          ? `${this.i18n.t(countryTitleKey(this.i18n.textLanguage(), country?.code), name)} · Radialla`
          : `${this.i18n.t('seoTitle')} · Radialla`;
      document
        .querySelector('meta[name="description"]')
        ?.setAttribute(
          'content',
          station
            ? station.description
            : name
              ? this.i18n.t('seoCountryDescription', name)
              : this.i18n.t('seoDescription'),
        );
    });
    // A station has pages in only some languages, and its title is in the page's language.
    effect(() => {
      const language = this.i18n.language();
      untracked(() => {
        if (this.stationPage() && this.stationPage()?.language !== language) this.leaveStation();
        else this.syncLinks();
      });
    });
  }
  showCountry(code: string | null) {
    this.country.set(COUNTRIES.find((c) => c.code === code)?.code ?? null);
    this.syncAddress();
  }
  /** A country's page in the language the text is in, for links that work in a new tab. */
  countryHref(code: string): string | null {
    const country = COUNTRIES.find((c) => c.code === code);
    return countryPagePath(this.basePath, this.i18n.textLanguage(), country);
  }
  /** The station page's station is no longer the one shown. */
  leaveStation() {
    if (!this.stationPage()) return;
    this.stationPage.set(null);
    this.syncAddress();
  }
  private syncAddress() {
    if (this.stationPage()) return;
    const country = COUNTRIES.find((c) => c.code === this.country()) || null;
    const { pathname, search, hash } = window.location;
    const path = countryAddress(pathname, this.basePath, country);
    if (path && path !== pathname) history.replaceState(history.state, '', path + search + hash);
    this.syncLinks();
  }
  /**
   * A station page keeps its built links; so do pages without a canonical address. The root
   * page's address follows the visitor's language, but it is still the root page: its canonical
   * address must not depend on the country a search engine visits from.
   */
  private syncLinks() {
    if (!this.site || this.stationPage()) return;
    // The address may not have caught up with a language change yet.
    const path =
      this.i18n.startedAtHome && !this.country()
        ? this.basePath
        : localizedPathname(window.location.pathname, this.basePath, this.i18n.language());
    const links = pageLinks(this.site, path, this.basePath, COUNTRIES);
    if (links) applyLinks(links);
  }
}
