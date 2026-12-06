import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { CountryBrowserComponent } from './country-browser.component';
import { ExplorerService } from '../explorer/explorer.service';
import { PageRouteService } from '../../core/routing/page-route.service';
describe('CountryBrowserComponent', () => {
  const index = signal({
    countries: [
      { code: 'GE', count: 31 },
      { code: 'AM', count: 0 },
      { code: 'DE', count: 1200 },
    ],
  });
  const vm = {
    i18n: { t: (key: string) => key, number: (n: number) => String(n) },
    countries: signal([
      { code: 'AM', label: 'Armenia' },
      { code: 'DE', label: 'Germany' },
      { code: 'GE', label: 'Georgia' },
    ]),
    catalog: { index },
    chooseCountry: vi.fn(),
  };
  const route = { countryHref: (code: string) => `/en/radio/${code.toLowerCase()}/` };
  function setup() {
    TestBed.configureTestingModule({
      providers: [
        { provide: ExplorerService, useValue: vm },
        { provide: PageRouteService, useValue: route },
      ],
    });
    const fixture = TestBed.createComponent(CountryBrowserComponent);
    fixture.detectChanges();
    const links = () => [...fixture.nativeElement.querySelectorAll('a')] as HTMLAnchorElement[];
    return { fixture, links };
  }
  beforeEach(() => vi.clearAllMocks());
  it('links every country that has stations to its country page', () => {
    const { links } = setup();
    expect(links().map((a) => [a.getAttribute('href'), a.textContent?.trim()])).toEqual([
      ['/en/radio/de/', 'Germany 1200'],
      ['/en/radio/ge/', 'Georgia 31'],
    ]);
  });
  it('shows nothing while the station counts are unknown', () => {
    const counts = index();
    index.set({ countries: counts.countries.map((c) => ({ ...c, count: -1 })) });
    const { fixture } = setup();
    expect(fixture.nativeElement.querySelector('details')).toBeNull();
    index.set(counts);
  });
  it('chooses the country on a plain click and leaves other clicks to the link', () => {
    const { fixture, links } = setup();
    const details = fixture.nativeElement.querySelector('details') as HTMLDetailsElement;
    details.open = true;
    const plain = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
    links()[1].dispatchEvent(plain);
    expect(plain.defaultPrevented).toBe(true);
    expect(vm.chooseCountry).toHaveBeenCalledWith('GE');
    expect(details.open).toBe(false);
    const newTab = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
    links()[0].dispatchEvent(newTab);
    expect(newTab.defaultPrevented).toBe(false);
    expect(vm.chooseCountry).toHaveBeenCalledTimes(1);
  });
});
