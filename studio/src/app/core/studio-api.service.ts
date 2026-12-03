import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Radio, RadioDraft, User } from '@radialla/contracts';

@Injectable({ providedIn: 'root' })
export class StudioApi {
  private readonly http = inject(HttpClient);
  private base = '';
  private readonly listenerState = signal('/');
  readonly listenerBaseUrl = this.listenerState.asReadonly();
  async configure() {
    const config = await firstValueFrom(
      this.http.get<{ apiBaseUrl?: string; listenerBaseUrl?: string }>('config.json'),
    );
    const listener = new URL(config.listenerBaseUrl || '/', location.href);
    if (!['http:', 'https:'].includes(listener.protocol) || listener.username || listener.password)
      throw Error('Invalid listener URL');
    this.listenerState.set(listener.href);
    const value = config.apiBaseUrl?.trim() || '';
    if (value) {
      const url = new URL(value, location.href);
      if (url.origin !== location.origin) throw Error('Studio must share the API origin');
      this.base = url.href.replace(/\/$/, '');
    }
  }
  private url(path: string) {
    return this.base + '/api/studio/' + path;
  }
  session() {
    return firstValueFrom(
      this.http.get<{ user: User }>(this.url('session'), { withCredentials: true }),
    );
  }
  authenticate(mode: 'register' | 'login', data: { email: string; password: string }) {
    return firstValueFrom(
      this.http.post<{ user: User }>(this.url(mode), data, { withCredentials: true }),
    );
  }
  logout() {
    return firstValueFrom(this.http.post(this.url('logout'), {}, { withCredentials: true }));
  }
  radios() {
    return firstValueFrom(
      this.http.get<{ radios: Radio[] }>(this.url('radios'), { withCredentials: true }),
    );
  }
  create(data: RadioDraft) {
    return firstValueFrom(
      this.http.post<{ radio: Radio }>(this.url('radios'), data, { withCredentials: true }),
    );
  }
  remove(id: string) {
    return firstValueFrom(
      this.http.delete(this.url('radios/' + encodeURIComponent(id)), {
        body: {},
        withCredentials: true,
      }),
    );
  }
  /** A one-minute ticket and the broadcaster address for going live with this radio. */
  liveTicket(id: string) {
    return firstValueFrom(
      this.http.post<{ ticket: string; url: string }>(
        this.url('radios/' + encodeURIComponent(id) + '/live-ticket'),
        {},
        { withCredentials: true },
      ),
    );
  }
  update(id: string, data: RadioDraft) {
    return firstValueFrom(
      this.http.put<{ radio: Radio }>(this.url('radios/' + encodeURIComponent(id)), data, {
        withCredentials: true,
      }),
    );
  }
  setVisibility(id: string, hidden: boolean) {
    return firstValueFrom(
      this.http.put<{ radio: Radio }>(
        this.url('radios/' + encodeURIComponent(id) + '/visibility'),
        { hidden },
        { withCredentials: true },
      ),
    );
  }
}
