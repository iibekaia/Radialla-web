import { Injectable, effect, inject, signal, untracked } from '@angular/core';
import { LocalizationService } from '../localization/localization.service';
import { languageFromPath } from '../localization/localization.mjs';
import { COUNTRIES } from '../../shared/data/countries';
import { countryAddress, countryFromPath } from './country-page.mjs';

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

/**
 * Keeps the address, title and description in step with the page being shown. A country page
 * (/en/radio/georgia/) opens on its country. On a language page, choosing a country moves the
 * address to that country's page, so a reload or a copied address keeps it; the root page
 * keeps its address. A station page (/en/radio/georgia/hereti-fm-9616a5b2/) opens on its
 * country and station and keeps its address until another station or language replaces it.
 * The title matches the one the build wrote for that page.
 */
@Injectable({ providedIn: 'root' })
export class PageRouteService {
  private readonly i18n = inject(LocalizationService);
  private readonly basePath = new URL(document.baseURI).pathname;
  /** The country the address named when the app started. */
  readonly initialCountry = countryFromPath(window.location.pathname, this.basePath, COUNTRIES);
  private readonly country = signal(this.initialCountry);
  private readonly stationPage = signal(readStationPage(this.basePath));
  /** The ID of the station the page was about when the app started. */
  readonly initialStation = this.stationPage()?.id ?? null;
  constructor() {
    effect(() => {
      const station = this.stationPage();
      const country = COUNTRIES.find((c) => c.code === this.country());
      const name = country && this.i18n.country(country.name, country.code);
      document.title = station
        ? station.title
        : name
          ? `${this.i18n.t('seoCountryTitle', name)} · Radialla`
          : `Radialla · ${this.i18n.t('seoTitle')}`;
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
      });
    });
  }
  showCountry(code: string | null) {
    this.country.set(COUNTRIES.find((c) => c.code === code)?.code ?? null);
    this.syncAddress();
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
  }
}
