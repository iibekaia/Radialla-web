import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { StudioStore } from '../studio-store.service';
import { signedInGuard, signedOutGuard } from './session.guards';

function run(guard: typeof signedInGuard, user: { email: string } | null) {
  const store = { user: signal(user), initialize: vi.fn().mockResolvedValue(undefined) };
  TestBed.configureTestingModule({ providers: [{ provide: StudioStore, useValue: store }] });
  const result = TestBed.runInInjectionContext(() =>
    guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
  ) as Promise<boolean | UrlTree>;
  return { store, result };
}
const url = (result: boolean | UrlTree) =>
  result instanceof UrlTree ? TestBed.inject(Router).serializeUrl(result) : result;

describe('session guards', () => {
  it('waits for the stored session and sends visitors to registration', async () => {
    const { store, result } = run(signedInGuard, null);
    expect(url(await result)).toBe('/register');
    expect(store.initialize).toHaveBeenCalledOnce();
  });
  it('opens the workspace for a signed-in creator', async () => {
    expect(await run(signedInGuard, { email: 'me@example.com' }).result).toBe(true);
  });
  it('keeps signed-in creators off the account pages', async () => {
    expect(url(await run(signedOutGuard, { email: 'me@example.com' }).result)).toBe('/radios');
  });
  it('shows the account pages to visitors', async () => {
    expect(await run(signedOutGuard, null).result).toBe(true);
  });
});
