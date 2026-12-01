import { Component, Injector, afterNextRender, inject } from '@angular/core';
import { AnalyticsConsentService } from '../../core/privacy/analytics-consent.service';
import { LocalizationService } from '../../core/localization/localization.service';
import {
  ANALYTICS_BANNER_ID,
  ANALYTICS_SETTINGS_BUTTON_ID,
  PrivacyIconComponent,
} from './privacy-icon.component';

/** Header button that reopens the analytics choice. */
@Component({
  selector: 'app-analytics-settings-button',
  standalone: true,
  imports: [PrivacyIconComponent],
  template: `<button
    type="button"
    class="analytics-settings"
    [id]="buttonId"
    [attr.aria-label]="i18n.t('analyticsSettings')"
    [title]="i18n.t('analyticsSettings')"
    [attr.aria-expanded]="consent.bannerVisible()"
    [attr.aria-controls]="consent.bannerVisible() ? bannerId : null"
    (click)="toggle()"
  >
    <app-privacy-icon />
  </button>`,
  styles: [
    `
      :host {
        display: inline-flex;
      }
      .analytics-settings {
        display: grid;
        place-items: center;
        width: 34px;
        height: 38px;
        padding: 0;
        border: 0;
        border-radius: 10px;
        color: var(--text);
        background: color-mix(in srgb, var(--text) 5%, var(--surface));
      }
      .analytics-settings:hover {
        background: color-mix(in srgb, var(--text) 9%, var(--surface));
      }
      .analytics-settings[aria-expanded='true'] {
        color: var(--accent);
      }
      app-privacy-icon {
        width: 19px;
        height: 19px;
      }
    `,
  ],
})
export class AnalyticsSettingsButtonComponent {
  readonly consent = inject(AnalyticsConsentService);
  readonly i18n = inject(LocalizationService);
  readonly buttonId = ANALYTICS_SETTINGS_BUTTON_ID;
  readonly bannerId = ANALYTICS_BANNER_ID;
  private readonly injector = inject(Injector);

  toggle() {
    if (this.consent.bannerVisible() && this.consent.consent() !== null) {
      this.consent.close();
      return;
    }
    this.consent.reopen();
    // Focus moves only on this explicit request, never when the banner first appears.
    afterNextRender(() => document.getElementById(ANALYTICS_BANNER_ID)?.focus(), {
      injector: this.injector,
    });
  }
}
