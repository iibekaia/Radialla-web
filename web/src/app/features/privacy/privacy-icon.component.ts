import { Component } from '@angular/core';

/** Element ids shared by the consent banner and the header button that reopens it. */
export const ANALYTICS_BANNER_ID = 'analytics-consent';
export const ANALYTICS_SETTINGS_BUTTON_ID = 'analytics-settings';

@Component({
  selector: 'app-privacy-icon',
  standalone: true,
  templateUrl: './privacy-icon.component.html',
  styleUrl: './privacy-icon.component.css',
})
export class PrivacyIconComponent {}
