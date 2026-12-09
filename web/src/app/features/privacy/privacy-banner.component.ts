import { Component, ElementRef, computed, inject } from '@angular/core';
import { AnalyticsConsentService } from '../../core/privacy/analytics-consent.service';
import { type AnalyticsConsent } from '../../core/privacy/analytics-consent.mjs';
import { LocalizationService } from '../../core/localization/localization.service';
import { privacyPolicyPath } from '../../core/privacy/privacy-policy.mjs';
import {
  ANALYTICS_BANNER_ID,
  ANALYTICS_SETTINGS_BUTTON_ID,
  PrivacyIconComponent,
} from './privacy-icon.component';

/** Non-blocking analytics consent banner; never takes focus on its own. */
@Component({
  selector: 'app-privacy-banner',
  standalone: true,
  imports: [PrivacyIconComponent],
  templateUrl: './privacy-banner.component.html',
  styleUrl: './privacy-banner.component.css',
})
export class PrivacyBannerComponent {
  readonly consent = inject(AnalyticsConsentService);
  readonly i18n = inject(LocalizationService);
  readonly bannerId = ANALYTICS_BANNER_ID;
  readonly privacyUrl = computed(() => privacyPolicyPath(this.i18n.textLanguage()));
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  choose(value: AnalyticsConsent) {
    const hadFocus = this.host.nativeElement.contains(document.activeElement);
    this.consent.choose(value);
    if (hadFocus) this.focusSettingsButton();
  }

  /** Escape closes a reopened banner; a first-time choice cannot be skipped this way. */
  dismiss() {
    if (this.consent.consent() === null) return;
    this.consent.close();
    this.focusSettingsButton();
  }

  private focusSettingsButton() {
    document.getElementById(ANALYTICS_SETTINGS_BUTTON_ID)?.focus();
  }
}
