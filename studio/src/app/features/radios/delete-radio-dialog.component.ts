import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { Radio } from '@radialla/contracts';
import { StudioStore } from '../../core/studio-store.service';

/** Asks before a radio is deleted; a notification, shown above the page, reports the result. */
@Component({
  selector: 'studio-delete-radio-dialog',
  templateUrl: './delete-radio-dialog.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DeleteRadioDialogComponent {
  readonly store = inject(StudioStore);
  /** Emitted once the radio is gone. */
  readonly deleted = output<Radio>();
  readonly pending = signal<Radio | null>(null);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  open(radio: Radio) {
    this.pending.set(radio);
    this.dialog().nativeElement.showModal();
  }

  close() {
    this.dialog().nativeElement.close();
    this.pending.set(null);
  }

  /** The dialog closes either way. */
  async confirm() {
    const radio = this.pending();
    if (!radio) return;
    const removed = await this.store.remove(radio.id);
    this.close();
    if (removed) this.deleted.emit(radio);
  }
}
