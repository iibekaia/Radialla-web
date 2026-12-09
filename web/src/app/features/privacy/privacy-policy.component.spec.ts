import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CountryLocationService } from '../../core/localization/country-location.service';
import { LocalizationService } from '../../core/localization/localization.service';
import { LANGUAGES } from '../../core/localization/localization.mjs';
import { PrivacyPolicyComponent } from './privacy-policy.component';

describe('PrivacyPolicyComponent', () => {
  const originalUrl = window.location.href;
  const originalTitle = document.title;

  afterEach(() => {
    history.replaceState(null, '', originalUrl);
    document.title = originalTitle;
    localStorage.clear();
  });

  it('renders policy translations and updates the entire page when language changes', async () => {
    history.replaceState(null, '', '/en/privacy/');
    TestBed.configureTestingModule({
      providers: [
        {
          provide: CountryLocationService,
          useValue: { country: signal<string | null>(null), detect: () => Promise.resolve() },
        },
      ],
    });
    const fixture = TestBed.createComponent(PrivacyPolicyComponent);
    const i18n = TestBed.inject(LocalizationService);
    const el = fixture.nativeElement as HTMLElement;
    const titles = new Set<string>();
    for (const { id } of LANGUAGES) {
      i18n.choose(id);
      await i18n.ready();
      fixture.detectChanges();
      const title = el.querySelector('h1')?.textContent?.trim() || '';
      expect(title).toBe(i18n.t('privacyTitle'));
      titles.add(title);
      expect(el.querySelector('article')?.textContent).toContain(i18n.t('privacyIntro'));
      expect(el.querySelector('article')?.textContent).toContain(i18n.t('privacyChoicesText'));
      expect(el.querySelectorAll('article h2')).toHaveLength(6);
      expect(el.querySelector('footer a')?.getAttribute('href')).toBe(`${id.toLowerCase()}/`);
      expect(document.title).toBe(`${i18n.t('privacyTitle')} · Radialla`);
    }
    expect(titles.size).toBe(LANGUAGES.length);
  });
});
