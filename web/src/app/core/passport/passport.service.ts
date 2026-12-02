import { Injectable, signal } from '@angular/core';
import { COUNTRIES } from '../../shared/data/countries';
import { readPassport, writePassport } from './passport-storage.mjs';
@Injectable({ providedIn: 'root' })
export class PassportService {
  private readonly totals = signal(readPassport());
  readonly counts = this.totals.asReadonly();
  private readonly awardQueue = signal<string[]>([]);
  readonly awards = this.awardQueue.asReadonly();
  dismissAward() {
    this.awardQueue.update((queue) => queue.slice(1));
  }
  private lastStation: string | null = null;
  record(stationId: string, code?: string) {
    if (stationId === this.lastStation) return;
    this.lastStation = stationId;
    if (!code || !COUNTRIES.some((c) => c.code === code)) return;
    const firstListen = !this.totals()[code];
    this.totals.update((counts) => ({
      ...counts,
      [code]: Math.min(Number.MAX_SAFE_INTEGER, (counts[code] || 0) + 1),
    }));
    writePassport(this.totals());
    if (firstListen) this.awardQueue.update((queue) => [...queue, code]);
  }
}
