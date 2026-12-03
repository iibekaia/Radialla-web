import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { StudioStore } from '../../core/studio-store.service';
import { LiveBroadcast } from '../../core/live/live-broadcast.service';
import { Mixer } from '../../core/live/mixer';
import { MusicDeck } from '../../core/live/music-deck';
import { LeaveWarning } from '../../core/routing/leave.guard';
import { RadioLogoComponent } from '../../shared/ui/radio-logo.component';
import { DeleteRadioDialogComponent } from '../radios/delete-radio-dialog.component';
import { MusicDeckComponent } from './music-deck.component';

const LEAVE_WARNING = 'ეთერი მიმდინარეობს და გვერდის დატოვება მას დაასრულებს. დავტოვო გვერდი?';

@Component({
  selector: 'studio-live-page',
  imports: [RouterLink, MusicDeckComponent, RadioLogoComponent, DeleteRadioDialogComponent],
  templateUrl: './live-page.component.html',
  providers: [LiveBroadcast, Mixer, MusicDeck],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:beforeunload)': 'confirmLeave($event)' },
})
export class LivePageComponent implements LeaveWarning {
  /** Bound from /radios/:id/live. */
  readonly id = input.required<string>();
  readonly store = inject(StudioStore);
  readonly live = inject(LiveBroadcast);
  readonly mixer = inject(Mixer);
  private readonly router = inject(Router);
  private readonly now = signal(Date.now());
  readonly radio = computed(() => this.store.radios().find((r) => r.id === this.id()) ?? null);
  /** Set once the owner deletes this radio here, while the page heads back to the list. */
  readonly deleted = signal(false);
  readonly onAir = computed(() => this.live.state() === 'live');
  readonly busy = computed(() => this.live.state() === 'starting');
  /** The level meter's bars, lit from the left as the voice gets louder. */
  readonly segments = [...Array(12).keys()];
  readonly elapsed = computed(() => {
    const started = this.live.startedAt();
    const seconds = started ? Math.max(0, Math.floor((this.now() - started) / 1000)) : 0;
    const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60];
    return (parts[0] ? parts : parts.slice(1)).map((n) => String(n).padStart(2, '0')).join(':');
  });
  readonly listenUrl = computed(() => {
    const url = new URL(this.store.listenerBaseUrl(), location.href);
    url.searchParams.set('station', this.id());
    return url.href;
  });

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 1000);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  toggle() {
    if (this.onAir() || this.busy()) this.live.stop();
    else void this.live.start(this.id());
  }

  leaveDeleted() {
    this.deleted.set(true);
    void this.router.navigateByUrl('/radios');
  }

  /** Leaving ends the broadcast; signing out leaves without asking, as nothing is left to keep. */
  leaveWarning() {
    return this.onAir() && this.store.user() ? LEAVE_WARNING : null;
  }

  /** Closing the tab ends the broadcast too, so the browser asks first while on air. */
  confirmLeave(event: BeforeUnloadEvent) {
    if (this.onAir()) event.preventDefault();
  }
}
