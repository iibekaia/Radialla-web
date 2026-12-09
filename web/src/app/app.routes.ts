import { Routes } from '@angular/router';
import { LANGUAGES } from './core/localization/localization.mjs';

const privacyPage = () =>
  import('./features/privacy/privacy-policy.component').then((m) => m.PrivacyPolicyComponent);

export const routes: Routes = [
  { path: 'privacy', loadComponent: privacyPage },
  ...LANGUAGES.map(({ id }) => ({
    path: `${id.toLowerCase()}/privacy`,
    loadComponent: privacyPage,
  })),
  {
    path: '**',
    loadComponent: () =>
      import('./features/explorer/explorer.component').then((m) => m.ExplorerComponent),
  },
];
