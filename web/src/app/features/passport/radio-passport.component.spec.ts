import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RadioPassportComponent } from './radio-passport.component';
import { PassportService } from '../../core/passport/passport.service';
import { LocalizationService } from '../../core/localization/localization.service';
describe('RadioPassportComponent', () => {
  it('allows keyboard-accessible selection of heard and unheard countries and preserves flag styling', () => {
    TestBed.configureTestingModule({
      providers: [
        { provide: PassportService, useValue: { counts: signal({ GE: 2 }) } },
        {
          provide: LocalizationService,
          useValue: {
            country: (name: string) => name,
            language: () => 'en',
            t: (key: string, ...args: unknown[]) => [key, ...args].join(' '),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(RadioPassportComponent);
    fixture.detectChanges();
    const selected: string[] = [];
    fixture.componentInstance.selectCountry.subscribe((code) => selected.push(code));
    const buttons = fixture.nativeElement.querySelectorAll(
      '.badge',
    ) as NodeListOf<HTMLButtonElement>;
    expect(buttons[0].querySelector('img')?.getAttribute('src')).toBe('flags/ge.svg');
    expect(buttons[0].classList.contains('unheard')).toBe(false);
    buttons[0].click();
    const unheard = Array.from(buttons).find((button) => button.classList.contains('unheard'))!;
    unheard.click();
    expect(selected[0]).toBe('GE');
    expect(selected).toHaveLength(2);
    expect(selected[1]).not.toBe('GE');
  });
});
