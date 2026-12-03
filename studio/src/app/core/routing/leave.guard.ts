import { CanDeactivateFn } from '@angular/router';

/** A page that would lose something on leaving says what, or null when leaving is safe. */
export interface LeaveWarning {
  leaveWarning(): string | null;
}

/** Leaving such a page inside Studio asks first, as the browser does for closing the tab. */
export const confirmLeaveGuard: CanDeactivateFn<LeaveWarning> = (page) => {
  const warning = page.leaveWarning();
  return !warning || window.confirm(warning);
};
