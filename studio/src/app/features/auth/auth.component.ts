import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { StudioStore } from '../../core/studio-store.service';

@Component({
  selector: 'studio-auth',
  imports: [ReactiveFormsModule],
  templateUrl: './auth.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthComponent {
  readonly store = inject(StudioStore);
  readonly mode = signal<'register' | 'login'>('register');
  readonly form = inject(FormBuilder).nonNullable.group({
    name: ['', [Validators.maxLength(80)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    password: ['', [Validators.required, Validators.minLength(12), Validators.maxLength(128)]],
  });
  readonly submitted = signal(false);
  async submit() {
    this.submitted.set(true);
    this.form.markAllAsTouched();
    if (
      this.form.invalid ||
      (this.mode() === 'register' && this.form.controls.name.value.trim().length < 2)
    )
      return;
    if (await this.store.authenticate(this.mode(), this.form.getRawValue())) this.form.reset();
  }
}
