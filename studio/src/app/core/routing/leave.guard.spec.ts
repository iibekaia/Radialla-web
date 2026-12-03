import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { confirmLeaveGuard } from './leave.guard';

const leave = (warning: string | null) =>
  confirmLeaveGuard(
    { leaveWarning: () => warning },
    {} as ActivatedRouteSnapshot,
    {} as RouterStateSnapshot,
    {} as RouterStateSnapshot,
  );

describe('confirm leave guard', () => {
  afterEach(() => vi.restoreAllMocks());

  it('lets a page without a warning go without asking', () => {
    const confirm = vi.spyOn(window, 'confirm');
    expect(leave(null)).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('asks first and stays when the visitor declines', () => {
    const confirm = vi
      .spyOn(window, 'confirm')
      .mockReturnValueOnce(false)
      .mockReturnValueOnce(true);
    expect(leave('ეთერი დასრულდება.')).toBe(false);
    expect(confirm).toHaveBeenCalledWith('ეთერი დასრულდება.');
    expect(leave('ეთერი დასრულდება.')).toBe(true);
  });
});
