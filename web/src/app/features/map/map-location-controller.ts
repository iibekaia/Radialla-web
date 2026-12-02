import { LocationPoint } from '../../core/playback/autoplay-station.mjs';

interface LocationCallbacks {
  hasStationFocus(): boolean;
  notice(key: 'locationUnavailable' | 'locationError' | ''): void;
  ready(point: LocationPoint | null): void;
  located(point: LocationPoint, automatic: boolean): void;
}

/** Permission checks and location requests are independent of Leaflet rendering. */
export class MapLocationController {
  private permission?: PermissionStatus;
  private requestPending = false;
  private destroyed = false;
  constructor(
    private readonly callbacks: LocationCallbacks,
    private readonly browser: Pick<Navigator, 'permissions' | 'geolocation'> = navigator,
  ) {}

  async restore() {
    // A restored station keeps playback priority, but a granted location still frames the map.
    const focused = this.callbacks.hasStationFocus();
    if (focused) this.callbacks.ready(null);
    try {
      if (!this.browser.permissions || !this.browser.geolocation) {
        if (!focused) this.callbacks.ready(null);
        return;
      }
      const permission = await this.browser.permissions.query({ name: 'geolocation' });
      if (this.destroyed) return;
      this.permission = permission;
      permission.onchange = () => {
        if (permission.state === 'granted') this.locate(true);
      };
      if (permission.state === 'granted') this.locate(true);
      else if (!focused) this.callbacks.ready(null);
    } catch {
      if (!this.destroyed && !focused) this.callbacks.ready(null);
    }
  }
  locate(automatic = false) {
    if (this.requestPending || this.destroyed) return;
    if (!this.browser.geolocation) {
      this.callbacks.notice('locationUnavailable');
      this.callbacks.ready(null);
      return;
    }
    this.requestPending = true;
    this.browser.geolocation.getCurrentPosition(
      (p) => {
        this.requestPending = false;
        if (this.destroyed) return;
        this.callbacks.notice('');
        this.callbacks.located(
          { latitude: p.coords.latitude, longitude: p.coords.longitude },
          automatic,
        );
      },
      () => {
        this.requestPending = false;
        if (this.destroyed) return;
        this.callbacks.notice('locationError');
        this.callbacks.ready(null);
      },
      { timeout: 10000, maximumAge: 60000 },
    );
  }
  destroy() {
    this.destroyed = true;
    if (this.permission) this.permission.onchange = null;
  }
}
