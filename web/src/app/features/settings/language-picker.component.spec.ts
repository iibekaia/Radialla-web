import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LanguagePickerComponent } from './language-picker.component';
import { LocalizationService } from '../../core/localization/localization.service';
import { CountryLocationService } from '../../core/localization/country-location.service';

const STORAGE_KEY = 'radialla.language';

function setup() {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: CountryLocationService,
        useValue: { country: signal<string | null>(null), detect: () => Promise.resolve() },
      },
    ],
  });
  const fixture = TestBed.createComponent(LanguagePickerComponent);
  fixture.detectChanges();
  return { fixture, i18n: TestBed.inject(LocalizationService) };
}

describe('LanguagePickerComponent', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it('exposes the 8 supported languages', () => {
    const { i18n } = setup();
    expect(i18n.languages.map((l) => l.id).sort()).toEqual(
      ['en', 'hy', 'ka', 'ko', 'ru', 'tr', 'uk', 'zh-Hans'].sort(),
    );
  });

  it('lists every language as an option when opened', async () => {
    const { fixture, i18n } = setup();
    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('.ng-select-container') as HTMLElement).dispatchEvent(
      new MouseEvent('mousedown', { bubbles: true }),
    );
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const options = Array.from(el.querySelectorAll('.ng-option')).map((o) => o.textContent?.trim());
    expect(options).toEqual(i18n.languages.map((l) => l.name));
    expect(options).toHaveLength(8);
  });

  it('changes and persists the language through LocalizationService', async () => {
    const { fixture, i18n } = setup();
    const before = i18n.t('chooseLanguage');
    i18n.choose('ru');
    fixture.detectChanges();
    expect(i18n.language()).toBe('ru');
    expect(localStorage.getItem(STORAGE_KEY)).toBe('ru');
    // Until Russian text arrives the text stays in the language before, never a mix.
    expect(i18n.t('chooseLanguage')).toBe(before);
    await i18n.ready();
    fixture.detectChanges();
    expect(i18n.textLanguage()).toBe('ru');
    expect(i18n.t('chooseLanguage')).not.toBe(before);
    const picker = (fixture.nativeElement as HTMLElement).querySelector('.language-picker');
    expect(picker?.getAttribute('title')).toBe(i18n.t('chooseLanguage'));
  });

  it('ignores unknown language ids', () => {
    const { i18n } = setup();
    i18n.choose('xx');
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull();
    expect(i18n.language()).not.toBe('xx');
  });

  it('shows a notice when the choice cannot be stored', () => {
    const { fixture, i18n } = setup();
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    i18n.choose('ko');
    fixture.detectChanges();
    spy.mockRestore();
    expect(i18n.language()).toBe('ko');
    expect((fixture.nativeElement as HTMLElement).querySelector('.language-notice')).not.toBeNull();
  });
});
