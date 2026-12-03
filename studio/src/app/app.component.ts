import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { Radio } from '@radialla/contracts';
import { StudioStore } from './core/studio-store.service';
import { AuthComponent } from './features/auth/auth.component';
import { RadioFormComponent } from './features/radios/radio-form.component';
import { RadioCardComponent } from './features/radios/radio-card.component';

@Component({
  selector: 'studio-root',
  imports: [AuthComponent, RadioFormComponent, RadioCardComponent],
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent {
  readonly store = inject(StudioStore);
  readonly creating = signal(false);
  readonly editing = signal<Radio | null>(null);
  readonly pendingDelete = signal<Radio | null>(null);
  readonly deleteDialog = viewChild.required<ElementRef<HTMLDialogElement>>('deleteDialog');
  constructor() {
    void this.store.initialize();
  }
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
    this.store.error.set('');
    this.store.notice.set('');
    this.creating.set(true);
    this.editing.set(null);
  }
  editRadio(radio: Radio) {
    this.store.error.set('');
    this.store.notice.set('');
    this.editing.set(radio);
    this.creating.set(true);
  }
}
