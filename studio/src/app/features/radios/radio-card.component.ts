import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { Radio, COUNTRIES } from '@radialla/contracts';

@Component({
  selector: 'studio-radio-card',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: ` <article class="panel overflow-hidden">
    <div class="radio-art relative flex h-40 items-end justify-between p-5">
      <span
        class="grid size-16 place-items-center overflow-hidden rounded-2xl bg-white text-3xl font-bold text-orange-600 shadow-sm"
      >
        @if (logo(); as src) {
          <img
            [src]="src"
            alt=""
            class="size-full object-contain"
            loading="lazy"
            decoding="async"
            referrerpolicy="no-referrer"
            (error)="failedLogo.set(src)"
          />
        } @else {
          {{ radio().name.slice(0, 1) }}
        }
      </span>
      <span class="rounded-full bg-white/95 px-3 py-1.5 text-xs font-medium text-stone-700"
        >ეთერის გარეშე</span
      >
    </div>
    <div class="p-5">
      <p class="text-xs font-semibold uppercase tracking-widest text-orange-700">
        {{ radio().genre }}
      </p>
      <h3 class="mt-2 break-words text-xl font-semibold">{{ radio().name }}</h3>
      <p class="mt-1 text-sm text-stone-500">
        {{ radio().city }} · {{ country(radio().countryCode) }}
      </p>
      <p class="mt-4 line-clamp-2 min-h-12 text-sm leading-6 text-stone-600">
        {{ radio().description }}
      </p>
      <div class="mt-5 flex items-center justify-end gap-1 border-t border-stone-100 pt-4">
        <a
          class="card-action text-stone-700 hover:bg-stone-100 hover:text-orange-600"
          [href]="stationUrl()"
          target="_blank"
          rel="noopener"
          title="ნახვა Radialla-ზე"
          [attr.aria-label]="radio().name + ' — ნახვა Radialla-ზე'"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
          </svg>
        </a>
        <button
          type="button"
          class="card-action text-stone-700 hover:bg-stone-100 hover:text-stone-950"
          [disabled]="busy()"
          (click)="edit.emit(radio())"
          title="რედაქტირება"
          [attr.aria-label]="radio().name + ' — რედაქტირება'"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 20h4L19 9l-4-4L4 16v4ZM13.5 6.5l4 4" />
          </svg>
        </button>
        <button
          type="button"
          class="card-action text-stone-500 hover:bg-red-50 hover:text-red-700"
          [disabled]="busy()"
          (click)="remove.emit(radio())"
          title="წაშლა"
          [attr.aria-label]="radio().name + ' — წაშლა'"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
          </svg>
        </button>
      </div>
    </div>
  </article>`,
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
  country(code: string) {
    return COUNTRIES.find((country) => country.code === code)?.name || code;
  }
}
