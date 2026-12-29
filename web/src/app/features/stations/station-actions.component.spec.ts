import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { StationActionsComponent } from './station-actions.component';
import { ExplorerService } from '../explorer/explorer.service';
describe('StationActionsComponent', () => {
  const station = { id: 'one', name: 'Radio', country: 'Georgia', countryCode: 'GE' };
  const vm = {
    i18n: {
      t: (key: string) => key,
      number: (n: number) => String(n),
      country: (name: string) => name,
    },
    uniqueStations: signal([station]),
    isFavorite: () => true,
    favoriteCount: signal(1),
    selected: signal(station),
    selectedCountry: signal<string | null>(null),
    countries: signal([]),
    discovering: signal(false),
    discoveryNotice: signal(''),
    catalog: { playbackReady: signal(true), studioUrl: signal('https://studio.example/') },
    favorites: { ids: signal(['one']), notice: signal(''), loading: signal(false) },
    choose: vi.fn(),
    discover: vi.fn(async () => {}),
  };
  function setup() {
    TestBed.configureTestingModule({ providers: [{ provide: ExplorerService, useValue: vm }] });
    const fixture = TestBed.createComponent(StationActionsComponent);
    fixture.detectChanges();
    const dialog = fixture.nativeElement.querySelector('dialog') as HTMLDialogElement;
    dialog.showModal = vi.fn(() => dialog.setAttribute('open', ''));
    dialog.close = vi.fn(() => dialog.removeAttribute('open'));
    return { fixture, dialog, component: fixture.componentInstance };
  }
  beforeEach(() => {
    vi.clearAllMocks();
    vm.discoveryNotice.set('');
  });
  it('opens favorites in a dialog and selecting a station closes it', () => {
    const { fixture, dialog } = setup();
    fixture.nativeElement.querySelector('.action-bar button').click();
    fixture.detectChanges();
    expect(dialog.showModal).toHaveBeenCalledTimes(1);
    expect(dialog.querySelectorAll('.station-row')).toHaveLength(1);
    (dialog.querySelector('.station-select') as HTMLButtonElement).click();
    expect(vm.choose).toHaveBeenCalledWith(station);
    expect(dialog.close).toHaveBeenCalled();
  });
  it('starts discovery directly without opening a dialog and disables repeat clicks', () => {
    const { fixture, dialog } = setup();
    const button = fixture.nativeElement.querySelectorAll(
      '.action-bar button',
    )[1] as HTMLButtonElement;
    button.click();
    expect(vm.discover).toHaveBeenCalledTimes(1);
    expect(dialog.showModal).not.toHaveBeenCalled();
    vm.discovering.set(true);
    fixture.detectChanges();
    expect(button.disabled).toBe(true);
    expect(button.querySelector('app-loading-spinner')).not.toBeNull();
    button.click();
    expect(vm.discover).toHaveBeenCalledTimes(1);
    vm.discovering.set(false);
  });
  it('shows a visible label on every action, ending with a link to create a radio', () => {
    const { fixture } = setup();
    const actions = [...fixture.nativeElement.querySelectorAll('.action-bar > *')] as HTMLElement[];
    expect(actions.map((action) => action.getAttribute('aria-label'))).toEqual([
      'ფავორიტები (1)',
      'discover',
      'radioPassport',
      'creatorStudio',
    ]);
    expect(actions.map((action) => action.querySelector('.action-label')?.textContent)).toEqual([
      'ფავორიტები',
      'discover',
      'radioPassport',
      'creatorStudio',
    ]);
    const create = actions[3] as HTMLAnchorElement;
    expect(create.tagName).toBe('A');
    expect(create.href).toBe('https://studio.example/');
    expect(create.title).toBe('creatorStudio');
  });
  it('does not dismiss when clicking inside the dialog content', () => {
    const { component, dialog } = setup();
    component.open('favorites');
    component.backdrop({ target: dialog.querySelector('header') } as unknown as MouseEvent);
    expect(dialog.close).not.toHaveBeenCalled();
  });
});
