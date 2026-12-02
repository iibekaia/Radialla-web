import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { Station } from '../../shared/models/station';
import { toggleStationFavorite } from '../catalog/station-deduplication.mjs';
import { CatalogService } from '../catalog/catalog.service';
import {
  FAVORITES_KEY,
  lookupStations,
  missingFavoriteIds,
  readFavorites,
  writeFavorites,
} from './favorites-storage.mjs';

/** Radio Browser lookups per page session for favorites the loaded catalog cannot show. */
const LOOKUP_LIMIT = 200;
const LOOKUP_BATCH = 16;
const LOOKUP_CONCURRENCY = 4;

@Injectable({ providedIn: 'root' })
export class FavoritesService {
  private readonly catalog = inject(CatalogService);
  private readonly favoriteIds = signal<string[]>(readFavorites());
  readonly ids = this.favoriteIds.asReadonly();
  readonly notice = signal('');
  private readonly pending = signal<string[]>([]);
  private readonly attempted = new Set<string>();
  private readonly resolving = signal(false);
  readonly loading = computed(() => this.resolving() || this.pending().length > 0);
  private destroyed = false;
  constructor() {
    const storage = (e: StorageEvent) => {
      if (e.key === FAVORITES_KEY || e.key === null) this.sync();
    };
    window.addEventListener('storage', storage);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('storage', storage);
      this.destroyed = true;
    });
    // Lookups wait for the startup catalog so they are not replaced by the demo fallback.
    effect(() => {
      if (this.catalog.playbackReady() && this.pending().length)
        untracked(() => void this.resolvePending());
    });
  }
  toggle(station: Station) {
    this.save(toggleStationFavorite(this.ids(), station));
  }
  private save(next: string[]) {
    this.favoriteIds.set(next);
    if (!writeFavorites(next)) this.notice.set('sessionFavorites');
  }
  /** Another tab changed (or cleared) saved favorites. */
  private sync() {
    const previous = this.ids();
    const next = readFavorites();
    if (next.length === previous.length && next.every((id, i) => id === previous[i])) return;
    this.favoriteIds.set(next);
    const known = new Set(previous);
    this.queueLookup(next.filter((id) => !known.has(id)));
  }
  private queueLookup(ids: string[]) {
    const fresh = ids.filter((id) => !this.attempted.has(id));
    if (fresh.length) this.pending.update((list) => [...new Set([...list, ...fresh])]);
  }
  /** Resolve uncached Radio Browser favorites so they appear in the Favorites list and cache. */
  private async resolvePending() {
    if (this.resolving()) return;
    this.resolving.set(true);
    try {
      while (!this.destroyed && this.pending().length) {
        const batch = this.pending().slice(0, LOOKUP_BATCH);
        this.pending.update((list) => list.slice(batch.length));
        const saved = new Set(this.ids());
        const ids = missingFavoriteIds(
          batch.filter((id) => saved.has(id)),
          this.catalog.stations(),
          LOOKUP_LIMIT - this.attempted.size,
        );
        for (const id of ids) this.attempted.add(id);
        if (!ids.length) continue;
        const found = await lookupStations(
          ids,
          (id) => this.catalog.findStation(id),
          LOOKUP_CONCURRENCY,
        );
        if (!this.destroyed) this.catalog.retain(found);
      }
    } finally {
      this.resolving.set(false);
    }
  }
}
