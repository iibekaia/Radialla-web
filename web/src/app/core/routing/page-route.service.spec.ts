import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PageRouteService } from './page-route.service';
import { LocalizationService } from '../localization/localization.service';
import { CountryLocationService } from '../localization/country-location.service';
import en from '../localization/locales/en.json';
import ru from '../localization/locales/ru.json';

const STATION_ID = '9616a5b2-0000-4000-8000-000000000000';
const STATION_TITLE = 'Hereti FM — listen live online (Georgia) · Radialla';
const added: Element[] = [];

function addHead(tag: string, attributes: Record<string, string>) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  document.head.append(element);
  added.push(element);
}

/** Opens the app on a built page: its address, and a station page's station tag and title. */
function open(path: string, station = false) {
  addHead('base', { href: '/' });
  addHead('meta', { name: 'description', content: station ? 'About Hereti FM' : 'Built' });
  if (station) addHead('meta', { name: 'radialla-station', content: STATION_ID });
  document.title = station ? STATION_TITLE : 'Built';
  history.replaceState(null, '', path);
  TestBed.configureTestingModule({
    providers: [
      {
        provide: CountryLocationService,
        useValue: { country: signal<string | null>(null), detect: () => Promise.resolve() },
      },
    ],
  });
  const route = TestBed.inject(PageRouteService);
  TestBed.tick();
  return { route, i18n: TestBed.inject(LocalizationService) };
}

const description = () =>
  document.querySelector('meta[name="description"]')?.getAttribute('content');

describe('PageRouteService', () => {
  afterEach(() => {
    for (const element of added.splice(0)) element.remove();
    history.replaceState(null, '', '/');
    localStorage.clear();
  });

  it('opens a country page on its country with its title', () => {
    const { route } = open('/en/radio/georgia/');
    expect(route.initialCountry).toBe('GE');
    expect(route.initialStation).toBeNull();
    expect(document.title).toBe(`${en.seoCountryTitle.replace('%@', 'Georgia')} · Radialla`);
    expect(description()).toBe(en.seoCountryDescription.replace('%@', 'Georgia'));
  });

  it('moves a language page between country pages and back', () => {
    const { route } = open('/en/?station=x#map');
    route.showCountry('AM');
    expect(location.pathname + location.search + location.hash).toBe(
      '/en/radio/armenia/?station=x#map',
    );
    route.showCountry(null);
    TestBed.tick();
    expect(location.pathname).toBe('/en/');
    expect(document.title).toBe(`Radialla · ${en.seoTitle}`);
  });

  it('keeps the root address but follows the country in the title', () => {
    const { route } = open('/');
    route.showCountry('GE');
    TestBed.tick();
    expect(location.pathname).toBe('/');
    expect(document.title).toContain('Radialla');
  });

  it('keeps a station page and its built title until its station is replaced', () => {
    const { route } = open('/en/radio/georgia/hereti-fm-9616a5b2/', true);
    expect(route.initialCountry).toBe('GE');
    expect(route.initialStation).toBe(STATION_ID);
    route.showCountry('GE');
    TestBed.tick();
    expect(location.pathname).toBe('/en/radio/georgia/hereti-fm-9616a5b2/');
    expect(document.title).toBe(STATION_TITLE);
    expect(description()).toBe('About Hereti FM');
    route.leaveStation();
    TestBed.tick();
    expect(location.pathname).toBe('/en/radio/georgia/');
    expect(document.title).toBe(`${en.seoCountryTitle.replace('%@', 'Georgia')} · Radialla`);
  });

  it('leaves a station page for its country page when the language changes', async () => {
    const { i18n } = open('/en/radio/georgia/hereti-fm-9616a5b2/', true);
    i18n.choose('ru');
    TestBed.tick();
    expect(location.pathname).toBe('/ru/radio/georgia/');
    await i18n.ready();
    TestBed.tick();
    expect(document.title).toBe(`${ru.seoCountryTitle.replace('%@', 'Грузия')} · Radialla`);
  });
});
