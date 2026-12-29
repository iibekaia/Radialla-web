import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RADIO_LIMIT } from '@radialla/contracts';
import { StudioStore } from '../../core/studio-store.service';
import { RadioLogoComponent } from '../../shared/ui/radio-logo.component';

// Spelled out here: browsers without Georgian locale data would fall back to English.
const MONTHS = [
  'იანვარი',
  'თებერვალი',
  'მარტი',
  'აპრილი',
  'მაისი',
  'ივნისი',
  'ივლისი',
  'აგვისტო',
  'სექტემბერი',
  'ოქტომბერი',
  'ნოემბერი',
  'დეკემბერი',
];
const changeDate = (time: number) => {
  const date = new Date(time);
  return `${date.getDate()} ${MONTHS[date.getMonth()]}`;
};

/** Where Studio opens: a way on air, and what the owner's radios add up to. */
@Component({
  selector: 'studio-home-page',
  imports: [RouterLink, RadioLogoComponent],
  templateUrl: './home-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HomePageComponent {
  readonly store = inject(StudioStore);
  readonly limit = RADIO_LIMIT;
  /** The radio at the top of the sidebar, which the main button takes on air. */
  readonly first = computed(() => this.store.radios()[0] ?? null);
  readonly count = computed(() => this.store.radios().length);
  readonly left = computed(() => Math.max(0, RADIO_LIMIT - this.count()));
  readonly usage = computed(() => Math.min(100, (this.count() / RADIO_LIMIT) * 100));
  readonly streaming = computed(
    () => this.store.radios().filter((radio) => radio.status === 'broadcasting').length,
  );
  /** Hidden radios leave the public map until they are shown again. */
  readonly onMap = computed(
    () => this.store.radios().filter((radio) => radio.publicLocation && !radio.hidden).length,
  );
  readonly latest = computed(() => {
    const changed = (radio: { createdAt: string; updatedAt?: string }) =>
      Date.parse(radio.updatedAt || radio.createdAt) || 0;
    const radio = [...this.store.radios()].sort((a, b) => changed(b) - changed(a))[0];
    return radio ? { radio, date: changeDate(changed(radio)) } : null;
  });
}
