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
const canonical = () => document.querySelector('link[rel="canonical"]')?.getAttribute('href');
const ogUrl = () => document.querySelector('meta[property="og:url"]')?.getAttribute('content');
const alternates = () =>
  Array.from(document.querySelectorAll('link[rel="alternate"][hreflang]'), (link) => [
    link.getAttribute('hreflang'),
    link.getAttribute('href'),
  ]);

/** The canonical address and language versions the build wrote for a page. */
function builtLinks(url: string) {
  addHead('link', { rel: 'canonical', href: url });
  addHead('link', { rel: 'alternate', hreflang: 'en', href: url });
  addHead('meta', { property: 'og:url', content: url });
}

describe('PageRouteService', () => {
  afterEach(() => {
    for (const element of added.splice(0)) element.remove();
    document.querySelectorAll('link[rel="alternate"]').forEach((link) => link.remove());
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
    expect(document.title).toBe(`${en.seoTitle} · Radialla`);
  });

  it('adds the saved language at root and then follows country selection', () => {
    localStorage.setItem('radialla.language', 'ka');
    const { route } = open('/');
    expect(location.pathname).toBe('/ka/');
    route.showCountry('GE');
    TestBed.tick();
    expect(location.pathname).toBe('/ka/radio/georgia/');
    expect(document.title).toContain('Radialla');
  });

  it('updates the automatic root language after country detection, keeping query and hash', () => {
    const { i18n } = open('/?station=x#map');
    expect(location.pathname).toBe('/en/');
    const locationService = TestBed.inject(CountryLocationService);
    (locationService.country as ReturnType<typeof signal<string | null>>).set('GE');
    TestBed.tick();
    expect(i18n.language()).toBe('ka');
    expect(location.pathname + location.search + location.hash).toBe('/ka/?station=x#map');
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

  it('names the topic of the main heading: the site, then the country, then the station', () => {
    const { route } = open('/en/');
    expect(route.topic()).toBe('site');
    route.showCountry('GE');
    expect(route.topic()).toBe('country');
    TestBed.resetTestingModule();
    const station = open('/en/radio/georgia/hereti-fm-9616a5b2/', true).route;
    expect([station.topic(), station.pageStation()]).toEqual(['station', STATION_ID]);
    station.leaveStation();
    expect([station.topic(), station.pageStation()]).toEqual(['country', null]);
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

  it('moves the canonical address, og:url and language versions with the address', async () => {
    builtLinks('https://radialla.ge/en/');
    const { route, i18n } = open('/en/');
    route.showCountry('AM');
    expect(canonical()).toBe('https://radialla.ge/en/radio/armenia/');
    expect(ogUrl()).toBe('https://radialla.ge/en/radio/armenia/');
    expect(alternates().slice(0, 3)).toEqual([
      ['x-default', 'https://radialla.ge/en/radio/armenia/'],
      ['en', 'https://radialla.ge/en/radio/armenia/'],
      ['ka', 'https://radialla.ge/ka/radio/armenia/'],
    ]);
    expect(alternates()).toHaveLength(i18n.languages.length + 1);
    i18n.choose('ka');
    TestBed.tick();
    expect(location.pathname).toBe('/ka/radio/armenia/');
    expect(canonical()).toBe('https://radialla.ge/ka/radio/armenia/');
    route.showCountry(null);
    expect(canonical()).toBe('https://radialla.ge/ka/');
    expect(alternates()[0]).toEqual(['x-default', 'https://radialla.ge/en/']);
    await i18n.ready();
  });

  it("keeps the root page's canonical address whichever country it is visited from", () => {
    builtLinks('https://radialla.ge/ka/');
    const { route } = open('/');
    const country = TestBed.inject(CountryLocationService).country as ReturnType<
      typeof signal<string | null>
    >;
    for (const [code, address] of [
      ['US', '/en/'],
      ['GE', '/ka/'],
      ['TR', '/tr/'],
    ]) {
      country.set(code);
      TestBed.tick();
      expect(location.pathname).toBe(address);
      expect(canonical()).toBe('https://radialla.ge/ka/');
      expect(ogUrl()).toBe('https://radialla.ge/ka/');
    }
    // A country chosen there has a page of its own.
    route.showCountry('AM');
    expect(canonical()).toBe('https://radialla.ge/tr/radio/armenia/');
    route.showCountry(null);
    expect(canonical()).toBe('https://radialla.ge/ka/');
  });

  it('knows whether the page still shows what it was built about', () => {
    const { route } = open('/en/radio/georgia/hereti-fm-9616a5b2/', true);
    expect(route.showsBuiltPage()).toBe(true);
    route.leaveStation();
    expect(route.showsBuiltPage()).toBe(false);
    TestBed.resetTestingModule();
    document.querySelector('meta[name="radialla-station"]')?.remove();
    const country = open('/en/radio/georgia/').route;
    expect(country.showsBuiltPage()).toBe(true);
    country.showCountry('AM');
    expect(country.showsBuiltPage()).toBe(false);
    country.showCountry('GE');
    expect(country.showsBuiltPage()).toBe(true);
  });

  it('keeps the built links of a station page, the root and a page without a canonical address', () => {
    builtLinks('https://radialla.ge/en/radio/georgia/hereti-fm-9616a5b2/');
    const { route } = open('/en/radio/georgia/hereti-fm-9616a5b2/', true);
    route.showCountry('GE');
    expect(canonical()).toBe('https://radialla.ge/en/radio/georgia/hereti-fm-9616a5b2/');
    expect(alternates()).toEqual([
      ['en', 'https://radialla.ge/en/radio/georgia/hereti-fm-9616a5b2/'],
    ]);
    route.leaveStation();
    expect(canonical()).toBe('https://radialla.ge/en/radio/georgia/');
  });

  it('leaves the head of the 404 page alone', () => {
    const { route } = open('/en/');
    route.showCountry('AM');
    expect(location.pathname).toBe('/en/radio/armenia/');
    expect(canonical()).toBeUndefined();
    expect(alternates()).toEqual([]);
  });
});
