import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AnalyticsConsentService } from '../../core/privacy/analytics-consent.service';
import { LocalizationService } from '../../core/localization/localization.service';
import { LANGUAGES } from '../../core/localization/localization.mjs';
import { PrivacyBannerComponent } from './privacy-banner.component';

describe('PrivacyBannerComponent policy language', () => {
  it('updates the policy link when the displayed app language changes', () => {
    const language = signal('en');
    TestBed.configureTestingModule({
      providers: [
        {
          provide: LocalizationService,
          useValue: { textLanguage: language, t: (key: string) => key },
        },
        {
          provide: AnalyticsConsentService,
          useValue: { bannerVisible: signal(true), consent: signal(null) },
        },
      ],
    });
    const fixture = TestBed.createComponent(PrivacyBannerComponent);
    for (const { id } of LANGUAGES) {
      language.set(id);
      fixture.detectChanges();
      const link = (fixture.nativeElement as HTMLElement).querySelector('a');
      expect(link?.getAttribute('href')).toBe(`${id.toLowerCase()}/privacy/`);
      expect(link?.getAttribute('target')).toBe('_blank');
    }
  });
});
