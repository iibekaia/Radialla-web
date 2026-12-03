import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { StudioStore } from '../studio-store.service';

/** The workspace needs an account; the stored session is loaded before deciding. */
export const signedInGuard: CanActivateFn = async () => {
  const store = inject(StudioStore);
  const router = inject(Router);
  await store.initialize();
  return store.user() ? true : router.parseUrl('/register');
};

/** Account pages are only for visitors who are not signed in. */
export const signedOutGuard: CanActivateFn = async () => {
  const store = inject(StudioStore);
  const router = inject(Router);
  await store.initialize();
  return store.user() ? router.parseUrl('/radios') : true;
};
