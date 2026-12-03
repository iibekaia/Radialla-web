import { Routes, UrlMatcher } from '@angular/router';
import { confirmLeaveGuard } from './core/routing/leave.guard';
import { FRESH_PER_PARAMS } from './core/routing/route-reuse';
import { signedInGuard, signedOutGuard } from './core/routing/session.guards';
import { AuthPageComponent } from './features/auth/auth-page.component';
import { HomePageComponent } from './features/home/home-page.component';
import { LivePageComponent } from './features/live/live-page.component';
import { RadioEditorPageComponent } from './features/radios/radio-editor-page.component';

/** One route for both account modes, so switching tabs keeps what was typed. */
const accountPage: UrlMatcher = (segments) =>
  segments.length === 1 && ['register', 'login'].includes(segments[0].path)
    ? { consumed: segments, posParams: { mode: segments[0] } }
    : null;

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'radios' },
  {
    matcher: accountPage,
    canActivate: [signedOutGuard],
    component: AuthPageComponent,
    title: 'Radialla Studio · შენი რადიო',
  },
  {
    path: 'radios',
    canActivate: [signedInGuard],
    children: [
      { path: '', component: HomePageComponent, title: 'Radialla Studio' },
      { path: 'new', component: RadioEditorPageComponent, title: 'ახალი რადიო · Radialla Studio' },
      {
        path: ':id/edit',
        component: RadioEditorPageComponent,
        title: 'რადიოს რედაქტირება · Radialla Studio',
      },
      {
        path: ':id/live',
        component: LivePageComponent,
        canDeactivate: [confirmLeaveGuard],
        data: { [FRESH_PER_PARAMS]: true },
        title: 'ეთერში გასვლა · Radialla Studio',
      },
    ],
  },
  { path: '**', redirectTo: 'radios' },
];
