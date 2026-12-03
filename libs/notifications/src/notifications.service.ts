import { DestroyRef, Injectable, inject, signal } from '@angular/core';

export type NotificationKind = 'success' | 'error' | 'info';

export interface AppNotification {
  readonly id: number;
  readonly kind: NotificationKind;
  readonly message: string;
}

export interface NotifyOptions {
  /** Milliseconds on screen; 0 keeps it until it is closed. Defaults to reading time. */
  duration?: number;
}

/** At most this many are shown; a newer one replaces the oldest. */
export const NOTIFICATION_LIMIT = 4;

/** Reading time of about 16 characters a second: 4–12 s, and at least 7 s for errors. */
export function notificationDuration(kind: NotificationKind, message: string) {
  return Math.min(12_000, Math.max(kind === 'error' ? 7_000 : 4_000, 1_500 + message.length * 60));
}

interface Timer {
  remaining: number;
  started: number;
  handle?: ReturnType<typeof setTimeout>;
}

/** App-wide notifications: any service or component can show one; one outlet displays them. */
@Injectable({ providedIn: 'root' })
export class Notifications {
  private readonly state = signal<AppNotification[]>([]);
  readonly items = this.state.asReadonly();
  private readonly timers = new Map<number, Timer>();
  private nextId = 1;
  private paused = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.clear());
  }
  success(message: string, options?: NotifyOptions) {
    return this.show('success', message, options);
  }
  error(message: string, options?: NotifyOptions) {
    return this.show('error', message, options);
  }
  info(message: string, options?: NotifyOptions) {
    return this.show('info', message, options);
  }
  show(kind: NotificationKind, message: string, options: NotifyOptions = {}) {
    const duration = options.duration ?? notificationDuration(kind, message);
    // Repeating a message that is still visible restarts its time instead of stacking a copy.
    const same = this.state().find((item) => item.kind === kind && item.message === message);
    if (same) {
      this.schedule(same.id, duration);
      return same.id;
    }
    const id = this.nextId++;
    const items = [...this.state(), { id, kind, message }];
    for (const old of items.splice(0, Math.max(0, items.length - NOTIFICATION_LIMIT)))
      this.stop(old.id);
    this.state.set(items);
    this.schedule(id, duration);
    return id;
  }
  dismiss(id: number) {
    this.stop(id);
    this.state.update((items) => items.filter((item) => item.id !== id));
    if (!this.state().length) this.paused = false;
  }
  clear() {
    for (const id of [...this.timers.keys()]) this.stop(id);
    this.state.set([]);
    this.paused = false;
  }
  /** Holds every countdown, for example while the pointer or focus is on a notification. */
  pause() {
    if (this.paused) return;
    this.paused = true;
    const now = Date.now();
    for (const timer of this.timers.values()) {
      clearTimeout(timer.handle);
      timer.remaining -= now - timer.started;
    }
  }
  resume() {
    if (!this.paused) return;
    this.paused = false;
    for (const [id, timer] of this.timers) this.start(id, timer);
  }
  private schedule(id: number, duration: number) {
    this.stop(id);
    if (duration <= 0) return;
    const timer: Timer = { remaining: duration, started: Date.now() };
    this.timers.set(id, timer);
    if (!this.paused) this.start(id, timer);
  }
  private start(id: number, timer: Timer) {
    timer.started = Date.now();
    timer.handle = setTimeout(() => this.dismiss(id), Math.max(0, timer.remaining));
  }
  private stop(id: number) {
    clearTimeout(this.timers.get(id)?.handle);
    this.timers.delete(id);
  }
}
