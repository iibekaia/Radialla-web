import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { AuthComponent, AuthMode } from './auth.component';

@Component({
  selector: 'studio-auth-page',
  host: { class: 'flex flex-1 flex-col' },
  imports: [AuthComponent],
  templateUrl: './auth-page.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AuthPageComponent {
  /** Bound from the /register or /login URL. */
  readonly mode = input<AuthMode>('register');
  private readonly router = inject(Router);
  changeMode(mode: AuthMode) {
    void this.router.navigate(['/', mode], { replaceUrl: true });
  }
  authenticated() {
    void this.router.navigateByUrl('/radios');
  }
}
