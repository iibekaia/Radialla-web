import { Component, computed, inject, output } from '@angular/core';
import { PassportService } from '../../core/passport/passport.service';
import { sortPassport } from '../../core/passport/passport-storage.mjs';
import { LocalizationService } from '../../core/localization/localization.service';
import { COUNTRIES } from '../../shared/data/countries';
@Component({
  selector: 'app-radio-passport',
  standalone: true,
  templateUrl: './radio-passport.component.html',
  styleUrl: './radio-passport.component.css',
})
export class RadioPassportComponent {
  readonly selectCountry = output<string>();
  readonly i18n = inject(LocalizationService);
  readonly passport = inject(PassportService);
  readonly countries = COUNTRIES;
  readonly discovered = computed(
    () => COUNTRIES.filter((c) => this.passport.counts()[c.code]).length,
  );
  readonly badges = computed(() =>
    sortPassport(
      COUNTRIES.map((c) => ({
        code: c.code,
        label: this.i18n.country(c.name, c.code),
        count: this.passport.counts()[c.code] || 0,
        flag: 'flags/' + c.code.toLowerCase() + '.svg',
      })),
      this.passport.counts(),
      this.i18n.language(),
    ),
  );
}
