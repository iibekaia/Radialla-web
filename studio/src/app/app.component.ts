import { ChangeDetectionStrategy, Component, effect, inject, untracked } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { NotificationsComponent } from '@radialla/notifications';
import { StudioStore } from './core/studio-store.service';
import { RadioNavComponent } from './features/radios/radio-nav.component';

@Component({
  selector: 'studio-root',
  imports: [RouterOutlet, RouterLink, NotificationsComponent, RadioNavComponent],
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent {
  readonly store = inject(StudioStore);
  private readonly router = inject(Router);
  constructor() {
    void this.store.initialize();
    // Signing out, or a session that expires, leaves the workspace for the sign-in page.
    let signedIn = false;
    effect(() => {
      const user = this.store.user();
      if (signedIn && !user) untracked(() => void this.router.navigateByUrl('/login'));
      signedIn = !!user;
    });
  }
  logout() {
    void this.store.logout();
  }
}
