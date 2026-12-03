import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StudioStore } from '../../core/studio-store.service';
import { RadioFormComponent } from './radio-form.component';

function setup() {
  const store = {
    user: signal({ email: 'me@example.com' }),
    busy: signal(false),
    create: vi.fn().mockResolvedValue(true),
  };
  TestBed.configureTestingModule({ providers: [{ provide: StudioStore, useValue: store }] });
  const fixture = TestBed.createComponent(RadioFormComponent);
  fixture.detectChanges();
  return { fixture, component: fixture.componentInstance, store };
}
describe('radio registration', () => {
  it('does not turn empty coordinates into zero or submit without location consent', async () => {
    const { component, store } = setup();
    component.form.patchValue({
      name: 'My Radio',
      description: 'Independent music and stories from Tbilisi.',
      genre: 'Jazz',
      city: 'Tbilisi',
    });
    await component.submit();
    expect(store.create).not.toHaveBeenCalled();
    expect(component.errors()['latitude']).toBe('coordinate');
    expect(component.errors()['publicLocation']).toBe('consent');
  });
  it('submits a validated profile and closes only after successful persistence', async () => {
    const { component, store } = setup();
    const saved = vi.fn();
    component.saved.subscribe(saved);
    component.form.patchValue({
      name: '  My Radio  ',
      description: 'Independent music and stories from Tbilisi.',
      genre: 'Jazz',
      city: 'Tbilisi',
      latitude: 0,
      longitude: 0,
      publicLocation: true,
    });
    await component.submit();
    expect(store.create).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'My Radio', latitude: 0, longitude: 0 }),
    );
    expect(saved).toHaveBeenCalledOnce();
    store.create.mockResolvedValue(false);
    saved.mockClear();
    await component.submit();
    expect(saved).not.toHaveBeenCalled();
  });
});
