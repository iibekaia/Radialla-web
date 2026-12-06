import { inject, provideAppInitializer } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { AppComponent } from './app/app.component';
import { LocalizationService } from './app/core/localization/localization.service';

// Each language's text is a chunk of its own: the first screen waits for its language, while
// the page's prebuilt loading screen stays up.
bootstrapApplication(AppComponent, {
  providers: [provideAppInitializer(() => inject(LocalizationService).ready())],
}).catch(console.error);
