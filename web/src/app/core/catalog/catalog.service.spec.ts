import { TestBed } from '@angular/core/testing';
import { CatalogService } from './catalog.service';

const ID = '9616a5b2-0000-4000-8000-000000000000';
const copied = {
  id: ID,
  name: 'Hereti FM',
  country: 'Georgia',
  genre: '',
  frequency: '',
  streamUrl: 'https://stream.example.ge/live',
};
const live = {
  stationuuid: 'b806f342-0000-4000-8000-000000000000',
  name: 'Radio Fortuna',
  country: 'Georgia',
  countrycode: 'GE',
  url_resolved: 'https://stream.example.ge/fortuna',
};

/** The site's own files, with Radio Browser answering or turning the visitor away. */
function network(radioBrowser: boolean) {
  const reply = (body: unknown) => Promise.resolve(new Response(JSON.stringify(body)));
  return vi.fn((input: string) => {
    if (input === 'catalog/countries.json') return reply([{ code: 'GE', count: 32 }]);
    if (input === 'catalog/GE.json') return reply([copied]);
    if (radioBrowser && input.includes('/json/countrycodes'))
      return reply([{ name: 'GE', stationcount: 33 }]);
    if (radioBrowser && input.includes('/json/stations/search')) return reply([live]);
    return Promise.reject(new Error('blocked'));
  });
}
const georgia = (catalog: CatalogService) =>
  catalog.index().countries.find((c) => c.code === 'GE')?.count;
const names = (catalog: CatalogService) => catalog.stations().map((s) => s.name);

describe('CatalogService', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('lists a country from the site when Radio Browser turns the visitor away', async () => {
    vi.stubGlobal('fetch', network(false));
    const catalog = TestBed.inject(CatalogService);
    catalog.setViewport(null, 'GE');
    await catalog.load();
    await vi.waitFor(() => expect(catalog.loading()).toBe(false));
    expect(names(catalog)).toEqual(['Hereti FM']);
    expect(catalog.isDemo()).toBe(false);
    expect(georgia(catalog)).toBe(32);
  });

  it('keeps those stations when the demo list arrives after them', async () => {
    const demo = { ...copied, id: '1', name: 'Midnight Jazz', country: 'France', streamUrl: null };
    let answerDemo = () => {};
    const site = network(false);
    vi.stubGlobal(
      'fetch',
      vi.fn((input: string) =>
        input === 'stations.json'
          ? new Promise<Response>((resolve) => {
              answerDemo = () => resolve(new Response(JSON.stringify([demo])));
            })
          : site(input),
      ),
    );
    const catalog = TestBed.inject(CatalogService);
    const loaded = catalog.load();
    catalog.setViewport(null, 'GE');
    await vi.waitFor(() => expect(names(catalog)).toEqual(['Hereti FM']));
    answerDemo();
    await loaded;
    expect(names(catalog)).toEqual(['Hereti FM']);
  });

  it('finds the station of a page the same way', async () => {
    vi.stubGlobal('fetch', network(false));
    const catalog = TestBed.inject(CatalogService);
    expect((await catalog.findStation(ID, 'GE'))?.name).toBe('Hereti FM');
    expect(await catalog.findStation('b806f342-0000-4000-8000-000000000000', 'GE')).toBeNull();
  });

  it("replaces the site's copy with Radio Browser's own list and counts", async () => {
    vi.stubGlobal('fetch', network(true));
    const catalog = TestBed.inject(CatalogService);
    catalog.setViewport(null, 'GE');
    await catalog.load();
    await vi.waitFor(() => expect(names(catalog)).toEqual(['Radio Fortuna']));
    expect(georgia(catalog)).toBe(33);
  });
});
