import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { StudioStore } from '../../core/studio-store.service';
import { RadioFormComponent } from './radio-form.component';

@Component({
  selector: 'studio-radio-editor-page',
  imports: [RadioFormComponent],
  templateUrl: './radio-editor-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RadioEditorPageComponent {
  /** Bound from /radios/:id/edit; absent on /radios/new. */
  readonly id = input<string>();
  readonly store = inject(StudioStore);
  private readonly router = inject(Router);
  readonly radio = computed(() => {
    const id = this.id();
    return id ? (this.store.radios().find((radio) => radio.id === id) ?? null) : null;
  });
  /** An edited radio returns to its live page, where editing starts; a new one to home. */
  back() {
    const radio = this.radio();
    void (radio
      ? this.router.navigate(['/radios', radio.id, 'live'])
      : this.router.navigateByUrl('/radios'));
  }
}
