import { TestBed } from '@angular/core/testing';
import { CommunityCatalogService } from './community-catalog.service';

const station = {
  id: 'radialla-test',
  name: 'My Radio',
  country: 'Georgia',
  countryCode: 'GE',
  genre: 'Jazz',
  frequency: '',
  imageUrl: null,
  streamUrl: null,
  latitude: 41.7,
  longitude: 44.8,
};
class FakeSource {
  static latest: FakeSource;
  onmessage: (() => void) | null = null;
  close = vi.fn();
  constructor(readonly url: string) {
    FakeSource.latest = this;
  }
}
afterEach(() => {
  TestBed.resetTestingModule();
  vi.unstubAllGlobals();
});

it('loads the same-origin slash API, updates removals live, and closes the event stream', async () => {
  const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify([station])));
  vi.stubGlobal('fetch', fetcher);
  vi.stubGlobal('EventSource', FakeSource);
  const service = TestBed.inject(CommunityCatalogService);
  await service.connect('/');
  expect(fetcher).toHaveBeenCalledWith('/api/community-stations', expect.anything());
  expect(FakeSource.latest.url).toBe('/api/community-events');
  expect(service.stations()[0].status).toBe('not-broadcasting');
  fetcher.mockResolvedValue(new Response('[]'));
  FakeSource.latest.onmessage?.();
  await vi.waitFor(() => expect(service.stations()).toEqual([]));
  const source = FakeSource.latest;
  TestBed.resetTestingModule();
  expect(source.close).toHaveBeenCalledOnce();
});

it('keeps the last successful snapshot on failure and plays only usable owner streams', async () => {
  const fetcher = vi.fn().mockResolvedValue(
    new Response(
      JSON.stringify([
        { ...station, streamUrl: 'https://stream.example/live' },
        { ...station, id: 'radialla-bad', streamUrl: 'javascript:alert(1)' },
      ]),
    ),
  );
  vi.stubGlobal('fetch', fetcher);
  vi.stubGlobal('EventSource', FakeSource);
  const service = TestBed.inject(CommunityCatalogService);
  await service.connect('https://api.example');
  expect(service.stations()[0]).toEqual(
    expect.objectContaining({ streamUrl: 'https://stream.example/live', status: 'broadcasting' }),
  );
  expect(service.stations()[1]).toEqual(
    expect.objectContaining({ streamUrl: null, status: 'not-broadcasting' }),
  );
  fetcher.mockRejectedValue(Error('offline'));
  await service.refresh();
  expect(service.stations()).toHaveLength(2);
  expect(service.loaded()).toBe(true);
});
