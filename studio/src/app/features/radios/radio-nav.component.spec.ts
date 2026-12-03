import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Radio, RADIO_LIMIT } from '@radialla/contracts';
import { StudioStore } from '../../core/studio-store.service';
import { RadioNavComponent } from './radio-nav.component';

const radio = (id: string, name: string, status: Radio['status'] = 'not-broadcasting') =>
  ({ id, name, genre: 'Jazz', imageUrl: '', status }) as Radio;

@Component({ template: '' })
class Page {}

/** The sidebar beside a routed page, as in the Studio shell. */
@Component({
  imports: [RadioNavComponent],
  template: '<studio-radio-nav />',
})
class Shell {}

async function setup(radios: Radio[], url = '/radios') {
  const store = { radios: signal(radios) };
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: '**', component: Page }]),
      { provide: StudioStore, useValue: store },
    ],
  });
  const harness = await RouterTestingHarness.create(url);
  const fixture = TestBed.createComponent(Shell);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  const items = () => Array.from(element.querySelectorAll<HTMLAnchorElement>('.radio-nav-item'));
  const add = () => element.querySelector('.radio-nav-add') as HTMLElement;
  return { harness, fixture, element, store, items, add };
}

describe('sidebar radios', () => {
  it('starts with a way to add a radio, set apart from the radios', async () => {
    const { element, items, add } = await setup([
      radio('radialla-one', 'Voice FM', 'broadcasting'),
      radio('radialla-two', 'Talk FM'),
    ]);
    const list = element.querySelector('.radio-nav-list') as HTMLElement;
    expect(list.firstElementChild).toBe(add());
    expect(add().getAttribute('href')).toBe('/radios/new');
    expect(add().textContent).toContain('ახალი რადიო');
    expect(add().nextElementSibling?.classList).toContain('radio-nav-divider');
    expect(element.querySelector('.radio-nav-head')?.textContent).toContain('2/' + RADIO_LIMIT);
    expect(items().map((item) => item.getAttribute('href'))).toEqual([
      '/radios/radialla-one/live',
      '/radios/radialla-two/live',
    ]);
    expect(items()[0].textContent).toContain('Voice FM');
    expect(items()[0].querySelector('.radio-nav-dot')).not.toBeNull();
    expect(items()[1].querySelector('.radio-nav-dot')).toBeNull();
  });

  it('keeps the open radio highlighted on its live and edit pages', async () => {
    const { harness, fixture, items } = await setup(
      [radio('radialla-one', 'Voice FM'), radio('radialla-two', 'Talk FM')],
      '/radios/radialla-two/live',
    );
    const current = () => items().map((item) => item.getAttribute('aria-current'));
    expect(current()).toEqual([null, 'page']);
    expect(items()[1].classList).toContain('active');
    await harness.navigateByUrl('/radios/radialla-one/edit');
    fixture.detectChanges();
    expect(current()).toEqual(['page', null]);
    await harness.navigateByUrl('/radios');
    fixture.detectChanges();
    expect(current()).toEqual([null, null]);
  });

  it('marks the add button while a new radio is being created', async () => {
    const { add } = await setup([radio('radialla-one', 'Voice FM')], '/radios/new');
    expect(add().classList).toContain('active');
    expect(add().getAttribute('aria-current')).toBe('page');
  });

  it('turns the add button off once the limit is reached', async () => {
    const radios = Array.from({ length: RADIO_LIMIT }, (_, i) => radio(`radialla-${i}`, `FM ${i}`));
    const { add, items } = await setup(radios);
    expect(add().tagName).toBe('SPAN');
    expect(add().getAttribute('aria-disabled')).toBe('true');
    expect(add().hasAttribute('href')).toBe(false);
    expect(items()).toHaveLength(RADIO_LIMIT);
  });

  it('shows only the add button before the first radio', async () => {
    const { element, add, items } = await setup([]);
    expect(add().getAttribute('href')).toBe('/radios/new');
    expect(element.querySelector('.radio-nav-divider')).toBeNull();
    expect(items()).toHaveLength(0);
  });
});
