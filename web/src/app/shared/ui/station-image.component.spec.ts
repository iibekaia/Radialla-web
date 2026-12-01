import { TestBed } from '@angular/core/testing';
import {
  STATION_IMAGE_FALLBACK,
  StationImageService,
} from '../../core/catalog/station-image.service';
import { StationImageComponent } from './station-image.component';

const URL_OK = 'https://img.example.com/logo.png';

function create(url: string | null | undefined, loading?: 'lazy' | 'eager') {
  const fixture = TestBed.createComponent(StationImageComponent);
  fixture.componentInstance.imageUrl = url;
  if (loading) fixture.componentInstance.loading = loading;
  fixture.detectChanges();
  const img = (fixture.nativeElement as HTMLElement).querySelector('img') as HTMLImageElement;
  return { fixture, img };
}

describe('StationImageComponent', () => {
  it('shows the station image for a valid http(s) url', () => {
    const { img } = create(URL_OK);
    expect(img.getAttribute('src')).toBe(URL_OK);
    expect(img.getAttribute('referrerpolicy')).toBe('no-referrer');
    expect(img.getAttribute('alt')).toBe('');
  });

  it('uses the fallback logo for missing, invalid or unsafe urls', () => {
    for (const value of [
      null,
      undefined,
      '',
      'not a url',
      'javascript:alert(1)',
      'https://user:pw@img.example.com/a.png',
    ]) {
      expect(create(value).img.getAttribute('src')).toBe(STATION_IMAGE_FALLBACK);
    }
  });

  it('switches to the fallback after an image error and remembers the failure', () => {
    const { fixture, img } = create(URL_OK);
    img.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(img.getAttribute('src')).toBe(STATION_IMAGE_FALLBACK);

    expect(TestBed.inject(StationImageService).source(URL_OK)).toBe(STATION_IMAGE_FALLBACK);
    expect(create(URL_OK).img.getAttribute('src')).toBe(STATION_IMAGE_FALLBACK);
    expect(create('https://img.example.com/other.png').img.getAttribute('src')).toBe(
      'https://img.example.com/other.png',
    );
  });

  it('does not remember the fallback itself as a failure', () => {
    const { fixture, img } = create(null);
    img.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(img.getAttribute('src')).toBe(STATION_IMAGE_FALLBACK);
    expect(create(URL_OK).img.getAttribute('src')).toBe(URL_OK);
  });

  it('applies the loading mode', () => {
    // jsdom does not reflect the `loading` property to an attribute, so read the property.
    expect(create(URL_OK).img.loading).toBe('lazy');
    expect(create(URL_OK, 'eager').img.loading).toBe('eager');
  });
});
