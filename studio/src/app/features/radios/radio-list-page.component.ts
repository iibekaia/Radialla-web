import {
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { Radio } from '@radialla/contracts';
import { StudioStore } from '../../core/studio-store.service';
import { RadioCardComponent } from './radio-card.component';

@Component({
  selector: 'studio-radio-list-page',
  imports: [RadioCardComponent],
  templateUrl: './radio-list-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RadioListPageComponent {
  readonly store = inject(StudioStore);
  private readonly router = inject(Router);
  readonly pendingDelete = signal<Radio | null>(null);
  readonly broadcasting = computed(
    () => this.store.radios().filter((radio) => radio.status === 'broadcasting').length,
  );
  readonly deleteDialog = viewChild.required<ElementRef<HTMLDialogElement>>('deleteDialog');
  requestDelete(radio: Radio) {
    this.pendingDelete.set(radio);
    this.deleteDialog().nativeElement.showModal();
  }
  /** The dialog closes either way: a notification, shown above the page, reports the result. */
  async confirmDelete() {
    const radio = this.pendingDelete();
    if (!radio) return;
    await this.store.remove(radio.id);
    this.deleteDialog().nativeElement.close();
    this.pendingDelete.set(null);
  }
  newRadio() {
    void this.router.navigate(['/radios', 'new']);
  }
  goLive(radio: Radio) {
    void this.router.navigate(['/radios', radio.id, 'live']);
  }
  editRadio(radio: Radio) {
    void this.router.navigate(['/radios', radio.id, 'edit']);
  }
}
