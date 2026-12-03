import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { Radio, COUNTRIES } from '@radialla/contracts';

@Component({
  selector: 'studio-radio-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './radio-card.component.html',
})
export class RadioCardComponent {
  readonly radio = input.required<Radio>();
  readonly listenerBaseUrl = input('/');
  readonly stationUrl = computed(() => {
    const url = new URL(this.listenerBaseUrl(), location.href);
    url.searchParams.set('station', this.radio().id);
    return url.href;
  });
  /** A logo that fails to load falls back to the name's first letter. */
  readonly failedLogo = signal('');
  readonly logo = computed(() => {
    const url = this.radio().imageUrl;
    return url && url !== this.failedLogo() ? url : '';
  });
  readonly busy = input(false);
  readonly remove = output<Radio>();
  readonly edit = output<Radio>();
  readonly goLive = output<Radio>();
  country(code: string) {
    return COUNTRIES.find((country) => country.code === code)?.name || code;
  }
}
