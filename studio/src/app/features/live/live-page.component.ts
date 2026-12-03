import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';
import { StudioStore } from '../../core/studio-store.service';
import { LiveBroadcast } from '../../core/live/live-broadcast.service';
import { Microphone } from '../../core/live/microphone';

@Component({
  selector: 'studio-live-page',
  templateUrl: './live-page.component.html',
  providers: [LiveBroadcast, Microphone],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:beforeunload)': 'confirmLeave($event)' },
})
export class LivePageComponent {
  /** Bound from /radios/:id/live. */
  readonly id = input.required<string>();
  readonly store = inject(StudioStore);
  readonly live = inject(LiveBroadcast);
  private readonly router = inject(Router);
  private readonly now = signal(Date.now());
  readonly radio = computed(() => this.store.radios().find((r) => r.id === this.id()) ?? null);
  readonly onAir = computed(() => this.live.state() === 'live');
  readonly busy = computed(() => this.live.state() === 'starting');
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

  back() {
    void this.router.navigateByUrl('/radios');
  }

  /** Leaving the page ends the broadcast, so the browser asks first while on air. */
  confirmLeave(event: BeforeUnloadEvent) {
    if (this.onAir()) event.preventDefault();
  }
}
