import {
  ChangeDetectionStrategy,
  Component,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { StudioStore } from '../../core/studio-store.service';

export type AuthMode = 'register' | 'login';

@Component({
  selector: 'studio-auth',
  imports: [ReactiveFormsModule],
  templateUrl: './auth.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthComponent {
  readonly store = inject(StudioStore);
  readonly initialMode = input<AuthMode>('register');
  readonly mode = linkedSignal(() => this.initialMode());
  readonly modeChanged = output<AuthMode>();
  readonly authenticated = output<void>();
  readonly form = inject(FormBuilder).nonNullable.group({
    email: ['', [Validators.required, Validators.email, Validators.maxLength(254)]],
    password: ['', [Validators.required, Validators.minLength(12), Validators.maxLength(128)]],
  });
  readonly submitted = signal(false);
  /** The eye beside the password shows what was typed. */
  readonly passwordShown = signal(false);
  select(mode: AuthMode) {
    this.mode.set(mode);
    this.submitted.set(false);
    this.modeChanged.emit(mode);
  }
  async submit() {
    this.submitted.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    // Hidden again before sending, so password managers see a password field.
    this.passwordShown.set(false);
    if (await this.store.authenticate(this.mode(), this.form.getRawValue())) {
      this.form.reset();
      this.authenticated.emit();
    }
  }
}
