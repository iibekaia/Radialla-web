import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Radio, User } from '@radialla/contracts';
import { AppComponent } from './app.component';
import { StudioStore } from './core/studio-store.service';

function setup(user: User | null) {
  const store = {
    user: signal<User | null>(user),
    busy: signal(false),
    ready: signal(true),
    listenerBaseUrl: signal('/'),
    radios: signal([{ id: 'radialla-one', name: 'Voice FM', genre: 'Jazz' } as Radio]),
    initialize: vi.fn().mockResolvedValue(undefined),
    logout: vi.fn().mockResolvedValue(true),
  };
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: StudioStore, useValue: store }],
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  const fixture = TestBed.createComponent(AppComponent);
  fixture.detectChanges();
  return { fixture, store, navigate };
}

describe('Studio shell account area', () => {
  it('shows the signed-in account with an icon button to sign out', () => {
    const { fixture, store, navigate } = setup({ id: 'u1', email: 'imeda@example.com' });
    const chip = fixture.nativeElement.querySelector('.account-chip') as HTMLElement;
    expect(chip.getAttribute('aria-label')).toBe('ანგარიში');
    expect(chip.title).toBe('imeda@example.com');
    expect(chip.querySelector('.account-avatar')?.textContent?.trim()).toBe('I');
    expect(chip.textContent).toContain('imeda@example.com');
    const logout = chip.querySelector('.account-logout') as HTMLButtonElement;
    expect(logout.getAttribute('aria-label')).toBe('გასვლა');
    expect(logout.textContent?.trim()).toBe('');
    logout.click();
    expect(store.logout).toHaveBeenCalledOnce();
    store.user.set(null);
    fixture.detectChanges();
    expect(navigate).toHaveBeenCalledWith('/login');
    expect(fixture.nativeElement.querySelector('.account-chip')).toBeNull();
  });

  it('keeps visitors without an account area', () => {
    const { fixture } = setup(null);
    expect(fixture.nativeElement.querySelector('.account-chip')).toBeNull();
    expect(fixture.nativeElement.querySelector('studio-radio-nav')).toBeNull();
  });

  it('keeps only the owner’s radios in the sidebar', () => {
    const { fixture } = setup({ id: 'u1', email: 'imeda@example.com' });
    const sidebar = fixture.nativeElement.querySelector('aside') as HTMLElement;
    const nav = sidebar.querySelector('studio-radio-nav') as HTMLElement;
    expect(sidebar.querySelectorAll('nav')).toHaveLength(1);
    expect(sidebar.textContent).not.toContain('ჩემი რადიოები');
    expect(sidebar.textContent).not.toContain('რადიოების მოსმენა');
    expect(sidebar.querySelector('a')?.getAttribute('href')).toBe('/radios');
    expect(nav.querySelector('.radio-nav-add')?.getAttribute('href')).toBe('/radios/new');
    expect(nav.querySelector('.radio-nav-item')?.textContent).toContain('Voice FM');
  });
});
