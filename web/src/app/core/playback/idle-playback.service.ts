import { DestroyRef, Injectable, effect, inject, signal } from '@angular/core';
import { PlaybackService } from './playback.service';
export const IDLE_TIMEOUT = 30 * 60 * 1000;
@Injectable({ providedIn: 'root' })
export class IdlePlaybackService {
  private readonly player = inject(PlaybackService);
  readonly prompted = signal(false);
  private lastActivity = Date.now();
  private armed = false;
  constructor() {
    effect(() => {
      if (this.player.playing() && !this.armed) {
        this.armed = true;
        this.lastActivity = Date.now();
      }
      if (this.player.playing() && this.prompted()) this.prompted.set(false);
    });
    const activity = () => this.activity();
    const check = () => this.check();
    const events = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'];
    for (const type of events)
      window.addEventListener(type, activity, { capture: true, passive: true });
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    const interval = setInterval(check, 1000);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(interval);
      for (const type of events) window.removeEventListener(type, activity, true);
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    });
  }
  activity() {
    this.check();
    this.lastActivity = Date.now();
  }
  check() {
    if (this.prompted() || !this.armed || (!this.player.playing() && !this.player.loading()))
      return;
    if (Date.now() - this.lastActivity < IDLE_TIMEOUT) return;
    this.player.pause();
    this.prompted.set(true);
  }
  dismiss() {
    this.lastActivity = Date.now();
    this.prompted.set(false);
  }
  resume() {
    const station = this.player.active();
    this.dismiss();
    if (station) void this.player.play(station);
  }
}
