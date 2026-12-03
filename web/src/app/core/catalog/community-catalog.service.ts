import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { RADIO_PREFIX, RADIO_STATUS } from '@radialla/contracts';
import { Station } from '../../shared/models/station';
import { validStationCatalog } from './live-catalog.mjs';

/** Server-owned records stay separate from the offline/upstream catalog cache. */
@Injectable({ providedIn: 'root' })
export class CommunityCatalogService {
  private readonly state = signal<Station[]>([]);
  readonly stations = this.state.asReadonly();
  readonly loaded = signal(false);
  private base: string | null = null;
  private source?: EventSource;
  private request?: Promise<void>;
  private pending = false;
  private destroyed = false;
  private readonly controller = new AbortController();
  private timer?: ReturnType<typeof setInterval>;
  private readonly visible = () => {
    if (document.visibilityState === 'visible') void this.refresh();
  };
  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.source?.close();
      this.controller.abort();
      clearInterval(this.timer);
      document.removeEventListener('visibilitychange', this.visible);
    });
  }
  async connect(base: string) {
    if (!base || this.destroyed) return;
    this.base = base.replace(/\/$/, '');
    await this.refresh();
    if (this.destroyed) return;
    if (typeof EventSource !== 'undefined') {
      this.source = new EventSource(this.base + '/api/community-events');
      this.source.onmessage = () => {
        void this.refresh();
      };
    }
    this.timer = setInterval(this.visible, 60000);
    document.addEventListener('visibilitychange', this.visible);
  }
  refresh(): Promise<void> {
    if (this.base === null || this.destroyed) return Promise.resolve();
    if (this.request) {
      this.pending = true;
      return this.request;
    }
    this.request = fetch(this.base + '/api/community-stations', {
      signal: AbortSignal.any([this.controller.signal, AbortSignal.timeout(10000)]),
      cache: 'no-store',
    })
      .then(async (response) => {
        if (!response.ok) throw Error('Community unavailable');
        const data: unknown = await response.json();
        if (!validStationCatalog(data)) throw Error('Invalid community catalog');
        if (!this.destroyed) {
          this.state.set(
            (data as Station[])
              .filter((s) => s.id.startsWith(RADIO_PREFIX))
              .map((s) => ({ ...s, streamUrl: null, status: RADIO_STATUS })),
          );
          this.loaded.set(true);
        }
      })
      .catch(() => {
        // The optional backend never blocks browsing; retain the last successful response.
      })
      .finally(() => {
        this.request = undefined;
        if (this.pending) {
          this.pending = false;
          void this.refresh();
        }
      });
    return this.request;
  }
}
