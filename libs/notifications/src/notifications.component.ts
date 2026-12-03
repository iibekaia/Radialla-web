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
  template: `<ol
    class="stack"
    aria-live="polite"
    [attr.aria-label]="label()"
    (focusin)="focused = true; sync()"
    (focusout)="leaveFocus($event)"
  >
    @for (item of notifications.items(); track item.id) {
      <li
        class="notification"
        [class]="item.kind"
        [attr.role]="item.kind === 'error' ? 'alert' : null"
        (pointerenter)="hovered = true; sync()"
        (pointerleave)="hovered = false; sync()"
      >
        <span class="icon" aria-hidden="true"
          ><svg viewBox="0 0 24 24"><path [attr.d]="icons[item.kind]" /></svg
        ></span>
        <p>{{ item.message }}</p>
        <button
          type="button"
          class="close"
          [attr.aria-label]="closeLabel()"
          [title]="closeLabel()"
          (click)="close(item.id)"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" /></svg>
        </button>
      </li>
    }
  </ol>`,
  styles: `
    :host {
      position: fixed;
      left: 16px;
      bottom: 16px;
      z-index: 1000;
      pointer-events: none;
    }
    .stack {
      display: flex;
      flex-direction: column;
      gap: 8px;
      width: min(380px, calc(100vw - 32px));
      margin: 0;
      padding: 0;
      list-style: none;
    }
    .notification {
      display: flex;
      align-items: flex-start;
      gap: 10px;
      padding: 12px 10px 12px 14px;
      border: 1px solid var(--radialla-notification-border, #e7e5e4);
      border-radius: 14px;
      background: var(--radialla-notification-surface, #fff);
      color: var(--radialla-notification-text, #1c1917);
      box-shadow: 0 10px 30px #1c19171f;
      font: inherit;
      font-size: 14px;
      line-height: 1.55;
      pointer-events: auto;
      animation: notification-in 180ms ease-out;
    }
    p {
      flex: 1;
      min-width: 0;
      margin: 0;
      overflow-wrap: anywhere;
    }
    svg {
      width: 100%;
      height: 100%;
      fill: none;
      stroke: currentColor;
      stroke-width: 2;
      stroke-linecap: round;
      stroke-linejoin: round;
    }
    .icon {
      flex-shrink: 0;
      width: 22px;
      height: 22px;
      margin-top: 1px;
      padding: 3px;
      box-sizing: border-box;
      border-radius: 999px;
      color: #fff;
    }
    .success .icon {
      background: var(--radialla-notification-success, #059669);
    }
    .error .icon {
      background: var(--radialla-notification-error, #dc2626);
    }
    .info .icon {
      background: var(--radialla-notification-info, #2563eb);
    }
    .close {
      flex-shrink: 0;
      width: 28px;
      height: 28px;
      margin: -3px 0;
      padding: 5px;
      border: 0;
      border-radius: 8px;
      background: transparent;
      color: var(--radialla-notification-muted, #78716c);
      cursor: pointer;
    }
    .close:hover {
      background: var(--radialla-notification-hover, #f5f5f4);
      color: inherit;
    }
    .close:focus-visible {
      outline: 2px solid currentColor;
      outline-offset: 1px;
    }
    @keyframes notification-in {
      from {
        opacity: 0;
        transform: translateY(8px);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .notification {
        animation: none;
      }
    }
    @media (max-width: 480px) {
      :host {
        left: 12px;
        right: 12px;
        bottom: 12px;
      }
      .stack {
        width: auto;
      }
    }
  `,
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
