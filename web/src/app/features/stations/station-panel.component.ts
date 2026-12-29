import { LoadingSpinnerComponent } from '../../shared/ui/loading-spinner.component';
import { StationActionsComponent } from './station-actions.component';
import { CountryBrowserComponent } from './country-browser.component';
import { PageGuideComponent } from './page-guide.component';
import { FormsModule } from '@angular/forms';
import {
  NgSelectComponent,
  NgOptionComponent,
  NgOptionTemplateDirective,
} from '@ng-select/ng-select';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { COUNTRIES } from '../../shared/data/countries';
import { ExplorerService } from '../explorer/explorer.service';
import { PageRouteService } from '../../core/routing/page-route.service';
import { StationImageComponent } from '../../shared/ui/station-image.component';
import { IconComponent } from '../../shared/ui/icon.component';
import { privacyPolicyPath } from '../../core/privacy/privacy-policy.mjs';
import { AnalyticsSettingsButtonComponent } from '../privacy/analytics-settings-button.component';

@Component({
  selector: 'app-station-panel',
  standalone: true,
  imports: [
    LoadingSpinnerComponent,
    StationActionsComponent,
    CountryBrowserComponent,
    PageGuideComponent,
    StationImageComponent,
    IconComponent,
    AnalyticsSettingsButtonComponent,
    FormsModule,
    NgSelectComponent,
    NgOptionComponent,
    NgOptionTemplateDirective,
  ],
  templateUrl: './station-panel.component.html',
  styleUrl: './station-panel.component.css',
})
export class StationPanelComponent {
  readonly vm = inject(ExplorerService);
  readonly route = inject(PageRouteService);
  readonly privacyUrl = computed(() => privacyPolicyPath(this.vm.i18n.textLanguage()));
  readonly displayLimit = signal(100);
  /** Each country's name and station count (0 until Radio Browser's counts arrive) for the menu. */
  readonly options = computed(() => {
    const counts = new Map(this.vm.catalog.index().countries.map((c) => [c.code, c.count]));
    return new Map(
      this.vm
        .countries()
        .map((c) => [c.code, { label: c.label, count: Math.max(counts.get(c.code) ?? 0, 0) }]),
    );
  });
  /** With a country chosen, the list's heading names it; on a country page it is the H1. */
  readonly countryHeading = computed(() => {
    const country = COUNTRIES.find((c) => c.code === this.vm.selectedCountry());
    return country
      ? this.vm.i18n.t('stationsInCountry', this.vm.i18n.country(country.name, country.code))
      : '';
  });
  constructor() {
    effect(() => {
      this.vm.area();
      this.vm.onlyFavorites();
      this.vm.selectedCountry();
      this.displayLimit.set(100);
    });
  }
}
