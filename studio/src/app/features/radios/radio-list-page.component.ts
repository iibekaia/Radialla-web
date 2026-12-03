import {
  ChangeDetectionStrategy,
  Component,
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
  readonly deleteDialog = viewChild.required<ElementRef<HTMLDialogElement>>('deleteDialog');
  requestDelete(radio: Radio) {
    this.pendingDelete.set(radio);
    this.deleteDialog().nativeElement.showModal();
  }
  async confirmDelete() {
    const radio = this.pendingDelete();
    if (radio && (await this.store.remove(radio.id))) {
      this.deleteDialog().nativeElement.close();
      this.pendingDelete.set(null);
    }
  }
  newRadio() {
    this.clearMessages();
    void this.router.navigate(['/radios', 'new']);
  }
  editRadio(radio: Radio) {
    this.clearMessages();
    void this.router.navigate(['/radios', radio.id, 'edit']);
  }
  private clearMessages() {
    this.store.error.set('');
    this.store.notice.set('');
  }
}
