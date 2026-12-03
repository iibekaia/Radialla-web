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
  templateUrl: './analytics-settings-button.component.html',
  styleUrl: './analytics-settings-button.component.css',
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
