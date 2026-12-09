import { BadgeNotificationComponent } from '../passport/badge-notification.component';
import { IdlePromptComponent } from '../player/idle-prompt.component';
import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ExplorerService } from '../explorer/explorer.service';
import { StationMapComponent } from '../map/station-map.component';
import { StationPanelComponent } from '../stations/station-panel.component';
import { MiniPlayerComponent } from '../player/mini-player.component';
import { IconComponent } from '../../shared/ui/icon.component';
import { AnalyticsConsentService } from '../../core/privacy/analytics-consent.service';
import { PageRouteService } from '../../core/routing/page-route.service';
import { PrivacyBannerComponent } from '../privacy/privacy-banner.component';
import { AnalyticsSettingsButtonComponent } from '../privacy/analytics-settings-button.component';
import { privacyPolicyPath } from '../../core/privacy/privacy-policy.mjs';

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
    AnalyticsSettingsButtonComponent,
  ],
  templateUrl: './explorer.component.html',
  styleUrl: './explorer.component.css',
})
export class ExplorerComponent {
  readonly headerHeight = signal<number | null>(null);
  private readonly header = viewChild.required<ElementRef<HTMLElement>>('header');
  readonly vm = inject(ExplorerService);
  readonly privacyUrl = computed(() => privacyPolicyPath(this.vm.i18n.textLanguage()));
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
