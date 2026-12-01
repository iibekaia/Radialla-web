import { Component } from '@angular/core';

/** Element ids shared by the consent banner and the header button that reopens it. */
export const ANALYTICS_BANNER_ID = 'analytics-consent';
export const ANALYTICS_SETTINGS_BUTTON_ID = 'analytics-settings';

@Component({
  selector: 'app-privacy-icon',
  standalone: true,
  template: `<svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.7"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path d="M12 3l7 3v5c0 4.5-3 8.4-7 10-4-1.6-7-5.5-7-10V6l7-3ZM9 12l2 2 4-4" />
  </svg>`,
  styles: [
    ':host{display:inline-flex;width:24px;height:24px;flex-shrink:0}svg{width:100%;height:100%}',
  ],
})
export class PrivacyIconComponent {}
