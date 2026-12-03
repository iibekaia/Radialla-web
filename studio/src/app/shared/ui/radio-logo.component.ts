import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

/** A radio's logo, or the first letter of its name when there is none or it cannot load. */
@Component({
  selector: 'studio-radio-logo',
  host: { class: 'radio-logo' },
  template: `
    @if (logo(); as url) {
      <img
        [src]="url"
        alt=""
        class="size-full object-contain"
        loading="lazy"
        decoding="async"
        referrerpolicy="no-referrer"
        (error)="failed.set(url)"
      />
    } @else {
      {{ initial() }}
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RadioLogoComponent {
  readonly name = input.required<string>();
  readonly src = input<string | null | undefined>('');
  readonly failed = signal('');
  readonly logo = computed(() => {
    const url = this.src();
    return url && url !== this.failed() ? url : '';
  });
  readonly initial = computed(() => Array.from(this.name().trim())[0] ?? '');
}
