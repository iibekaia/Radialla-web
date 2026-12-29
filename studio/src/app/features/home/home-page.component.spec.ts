import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Radio, RADIO_LIMIT } from '@radialla/contracts';
import { StudioStore } from '../../core/studio-store.service';
import { HomePageComponent } from './home-page.component';

const radio = (id: string, name: string, extra: Partial<Radio> = {}) =>
  ({
    id,
    name,
    imageUrl: '',
    status: 'not-broadcasting',
    publicLocation: false,
    createdAt: '2026-11-01T10:00:00Z',
    ...extra,
  }) as Radio;

function setup(radios: Radio[]) {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: StudioStore, useValue: { radios: signal(radios) } }],
  });
  const fixture = TestBed.createComponent(HomePageComponent);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  const stat = (label: string) =>
    Array.from(element.querySelectorAll('.home-stat')).find((tile) =>
      tile.querySelector('dt')?.textContent?.includes(label),
    ) as HTMLElement;
  return { element, stat };
}

describe('Studio home', () => {
  it('takes the first radio on air and sums up all of them', () => {
    const { element, stat } = setup([
      radio('radialla-one', 'Voice FM', { status: 'broadcasting', publicLocation: true }),
      radio('radialla-two', 'Talk FM', {
        publicLocation: true,
        updatedAt: '2026-12-02T09:00:00Z',
      }),
    ]);
    const cta = element.querySelector('.home-cta') as HTMLAnchorElement;
    expect(cta.getAttribute('href')).toBe('/radios/radialla-one/live');
    expect(cta.getAttribute('aria-label')).toBe('Voice FM — ეთერში გასვლა');
    expect(element.querySelector('.home-secondary')?.getAttribute('href')).toBe('/radios/new');

    const value = (label: string) =>
      stat(label).querySelector('.home-stat-value')?.textContent?.replace(/\s/g, '');
    expect(value('რადიოები')).toBe(`2/${RADIO_LIMIT}`);
    expect(
      stat('რადიოები').querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow'),
    ).toBe('2');
    expect(stat('რადიოები').textContent).toContain(`კიდევ ${RADIO_LIMIT - 2} რადიოს`);
    expect(value('სტრიმით')).toBe('1');
    expect(value('რუკაზე')).toBe('2');
    // The most recent change wins, whether a creation or an edit.
    const latest = stat('განახლდა');
    expect(latest.textContent).toContain('2 დეკემბერი');
    expect(latest.textContent).toContain('Talk FM');
    expect(latest.querySelector('a')?.getAttribute('href')).toBe('/radios/radialla-two/live');
  });

  it('leaves hidden radios out of the map figure', () => {
    const { stat } = setup([
      radio('radialla-one', 'Voice FM', { publicLocation: true, hidden: true }),
      radio('radialla-two', 'Talk FM', { publicLocation: true }),
    ]);
    expect(stat('რუკაზე').querySelector('.home-stat-value')?.textContent).toBe('1');
  });

  it('hides the way to add a radio once the limit is reached', () => {
    const radios = Array.from({ length: RADIO_LIMIT }, (_, i) => radio(`radialla-${i}`, `FM ${i}`));
    const { element, stat } = setup(radios);
    expect(element.querySelector('.home-secondary')).toBeNull();
    expect(stat('რადიოები').textContent).toContain('ლიმიტი შევსებულია');
  });

  it('welcomes a new owner with the first radio and how Studio works', () => {
    const { element } = setup([]);
    expect(element.querySelector('h1')?.textContent).toContain('პირველი რადიოთი');
    const cta = element.querySelector('.home-cta') as HTMLAnchorElement;
    expect(cta.getAttribute('href')).toBe('/radios/new');
    expect(cta.textContent).toContain('შექმენი პირველი რადიო');
    expect(element.querySelector('.home-stat')).toBeNull();
    expect(element.querySelectorAll('.home-step')).toHaveLength(3);
  });
});
