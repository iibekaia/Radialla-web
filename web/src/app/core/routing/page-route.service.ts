import { Injectable, effect, inject, signal } from '@angular/core';
import { LocalizationService } from '../localization/localization.service';
import { COUNTRIES } from '../../shared/data/countries';
import { countryAddress, countryFromPath } from './country-page.mjs';

/**
 * Keeps the address, title and description in step with the page being shown. A country page
 * (/en/radio/georgia/) opens on its country. On a language page, choosing a country moves the
 * address to that country's page, so a reload or a copied address keeps it; the root page
 * keeps its address. The title matches the one the build wrote for that page.
 */
@Injectable({ providedIn: 'root' })
export class PageRouteService {
  private readonly i18n = inject(LocalizationService);
  private readonly basePath = new URL(document.baseURI).pathname;
  /** The country the address named when the app started. */
  readonly initialCountry = countryFromPath(window.location.pathname, this.basePath, COUNTRIES);
  private readonly country = signal(this.initialCountry);
  constructor() {
    effect(() => {
      const country = COUNTRIES.find((c) => c.code === this.country());
      const name = country && this.i18n.country(country.name, country.code);
      document.title = name
        ? `${this.i18n.t('seoCountryTitle', name)} · Radialla`
        : `Radialla · ${this.i18n.t('seoTitle')}`;
      document
        .querySelector('meta[name="description"]')
        ?.setAttribute(
          'content',
          name ? this.i18n.t('seoCountryDescription', name) : this.i18n.t('seoDescription'),
        );
    });
  }
  showCountry(code: string | null) {
    const country = COUNTRIES.find((c) => c.code === code) || null;
    this.country.set(country?.code ?? null);
    const { pathname, search, hash } = window.location;
    const path = countryAddress(pathname, this.basePath, country);
    if (path && path !== pathname) history.replaceState(history.state, '', path + search + hash);
  }
}
