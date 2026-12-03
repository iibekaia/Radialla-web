import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { RADIO_LIMIT } from '@radialla/contracts';
import { filter, map } from 'rxjs';
import { StudioStore } from '../../core/studio-store.service';
import { RadioLogoComponent } from '../../shared/ui/radio-logo.component';

/** The owner's radios in the sidebar: a way to add one, then each radio's live page. */
@Component({
  selector: 'studio-radio-nav',
  imports: [RouterLink, RouterLinkActive, RadioLogoComponent],
  templateUrl: './radio-nav.component.html',
  host: { class: 'block min-w-0' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RadioNavComponent {
  readonly store = inject(StudioStore);
  private readonly router = inject(Router);
  readonly limit = RADIO_LIMIT;
  readonly full = computed(() => this.store.radios().length >= RADIO_LIMIT);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map(() => this.router.url),
    ),
    { initialValue: this.router.url },
  );
  /** The radio whose live or edit page is open, so it stays highlighted on both. */
  readonly currentId = computed(() => {
    const match = /^\/radios\/([^/?#;]+)\/(?:live|edit)(?:[/?#;]|$)/.exec(this.url());
    return match ? decodeURIComponent(match[1]) : null;
  });
}
