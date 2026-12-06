import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StationPanelComponent } from './station-panel.component';
import { ExplorerService } from '../explorer/explorer.service';
import { PageRouteService } from '../../core/routing/page-route.service';
describe('StationPanelComponent', () => {
  const index = signal({
    countries: [
      { code: 'GE', count: 31 },
      { code: 'AX', count: 0 },
    ],
  });
  const vm = {
    i18n: {
      t: (key: string, value?: string) => `${key}(${value})`,
      country: (name: string) => name,
    },
    countries: signal([
      { code: 'AX', name: 'Åland Islands', label: 'Åland Islands' },
      { code: 'GE', name: 'Georgia', label: 'Georgia' },
    ]),
    catalog: { index },
    area: signal(null),
    onlyFavorites: signal(false),
    selectedCountry: signal<string | null>(null),
  };
  function create() {
    TestBed.configureTestingModule({
      providers: [
        { provide: ExplorerService, useValue: vm },
        { provide: PageRouteService, useValue: { topic: signal('site') } },
      ],
    });
    return TestBed.runInInjectionContext(() => new StationPanelComponent());
  }
  it("gives the country menu each country's name and station count", () => {
    const panel = create();
    expect([...panel.options()]).toEqual([
      ['AX', { label: 'Åland Islands', count: 0 }],
      ['GE', { label: 'Georgia', count: 31 }],
    ]);
  });
  it('counts no stations while Radio Browser has not answered', () => {
    const counts = index();
    index.set({ countries: counts.countries.map((c) => ({ ...c, count: -1 })) });
    expect(create().options().get('GE')?.count).toBe(0);
    index.set(counts);
  });
  it('names the chosen country in the list heading', () => {
    const panel = create();
    expect(panel.countryHeading()).toBe('');
    vm.selectedCountry.set('GE');
    expect(panel.countryHeading()).toBe('stationsInCountry(Georgia)');
    vm.selectedCountry.set(null);
  });
});
