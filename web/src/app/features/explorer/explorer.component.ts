import { BadgeNotificationComponent } from '../passport/badge-notification.component';
import { IdlePromptComponent } from '../player/idle-prompt.component';
import { Component, inject } from '@angular/core';
import { ExplorerService } from '../explorer/explorer.service';
import { StationMapComponent } from '../map/station-map.component';
import { StationPanelComponent } from '../stations/station-panel.component';
import { MiniPlayerComponent } from '../player/mini-player.component';
import { IconComponent } from '../../shared/ui/icon.component';
import { AnalyticsConsentService } from '../../core/privacy/analytics-consent.service';
import { PageRouteService } from '../../core/routing/page-route.service';
import { PrivacyBannerComponent } from '../privacy/privacy-banner.component';

@Component({
  selector: 'app-explorer',
  standalone: true,
  imports: [
    BadgeNotificationComponent,
    IdlePromptComponent,
    StationMapComponent,
    StationPanelComponent,
    MiniPlayerComponent,
    IconComponent,
    PrivacyBannerComponent,
  ],
  templateUrl: './explorer.component.html',
  styleUrl: './explorer.component.css',
})
export class ExplorerComponent {
  readonly vm = inject(ExplorerService);
  readonly route = inject(PageRouteService);
  /** Started here so Clarity loads as soon as stored consent allows it. */
  readonly analytics = inject(AnalyticsConsentService);
}
