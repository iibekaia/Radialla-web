import { APP_BASE_HREF } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { ApplicationConfig } from '@angular/core';
import { RouteReuseStrategy, provideRouter, withComponentInputBinding } from '@angular/router';
import { routes } from './app.routes';
import { studioBaseHref } from './core/routing/base-href';
import { StudioRouteReuse } from './core/routing/route-reuse';

export const appConfig: ApplicationConfig = {
  providers: [
    provideHttpClient(),
    provideRouter(routes, withComponentInputBinding()),
    { provide: RouteReuseStrategy, useClass: StudioRouteReuse },
    { provide: APP_BASE_HREF, useFactory: () => studioBaseHref(location.pathname) },
  ],
};
