import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { Notifications } from './notifications.service';

const icons = {
  success: 'M6 12.5l4 4 8-9',
  error: 'M12 7v6M12 17h.01',
  info: 'M12 11v6M12 7h.01',
};

/**
 * Shows the app's notifications in the bottom-left corner. Place it once in the root component.
 * Countdowns pause while the pointer or keyboard focus is on a notification.
 */
@Component({
  selector: 'radialla-notifications',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './notifications.component.html',
  styleUrl: './notifications.component.css',
})
export class NotificationsComponent {
  readonly notifications = inject(Notifications);
  /** Accessible name of the notification list, in the app's language. */
  readonly label = input('Notifications');
  /** Accessible name and tooltip of each close button. */
  readonly closeLabel = input('Close');
  protected readonly icons = icons;
  protected hovered = false;
  protected focused = false;
  protected sync() {
    if (this.hovered || this.focused) this.notifications.pause();
    else this.notifications.resume();
  }
  /** A removed notification reports no pointer or focus leaving, so the others resume here. */
  protected close(id: number) {
    this.notifications.dismiss(id);
    this.hovered = false;
    this.focused = false;
    this.sync();
  }
  protected leaveFocus(event: FocusEvent) {
    const next = event.relatedTarget as Node | null;
    if (next && (event.currentTarget as Node).contains(next)) return;
    this.focused = false;
    this.sync();
  }
}
