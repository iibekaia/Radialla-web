import { inject, provideAppInitializer } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { AppComponent } from './app/app.component';
import { LocalizationService } from './app/core/localization/localization.service';
import { provideRouter } from '@angular/router';
import { routes } from './app/app.routes';

// Each language's text is a chunk of its own: the first screen waits for its language, while
// the page's prebuilt loading screen stays up.
bootstrapApplication(AppComponent, {
  providers: [
    provideRouter(routes),
    provideAppInitializer(() => inject(LocalizationService).ready()),
  ],
}).catch(console.error);
