import { BadgeNotificationComponent } from './features/passport/badge-notification.component';
import { IdlePromptComponent } from './features/player/idle-prompt.component';
import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ExplorerService } from './features/explorer/explorer.service';
import { StationMapComponent } from './features/map/station-map.component';
import { StationPanelComponent } from './features/stations/station-panel.component';
import { MiniPlayerComponent } from './features/player/mini-player.component';
import { IconComponent } from './shared/ui/icon.component';
import { AnalyticsConsentService } from './core/privacy/analytics-consent.service';
import { PageRouteService } from './core/routing/page-route.service';
import { PrivacyBannerComponent } from './features/privacy/privacy-banner.component';
import { AnalyticsSettingsButtonComponent } from './features/privacy/analytics-settings-button.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [
    BadgeNotificationComponent,
    IdlePromptComponent,
    StationMapComponent,
    StationPanelComponent,
    MiniPlayerComponent,
    IconComponent,
    PrivacyBannerComponent,
    AnalyticsSettingsButtonComponent,
  ],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css',
})
export class AppComponent {
  readonly headerHeight = signal<number | null>(null);
  private readonly header = viewChild.required<ElementRef<HTMLElement>>('header');
  readonly vm = inject(ExplorerService);
  readonly route = inject(PageRouteService);
  /** Started here so Clarity loads as soon as stored consent allows it. */
  readonly analytics = inject(AnalyticsConsentService);
  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const element = this.header().nativeElement;
      const measure = () =>
        this.headerHeight.set(Math.ceil(element.getBoundingClientRect().height));
      measure();
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }
}
