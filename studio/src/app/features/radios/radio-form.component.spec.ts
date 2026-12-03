import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StudioStore } from '../../core/studio-store.service';
import { RadioFormComponent } from './radio-form.component';

function setup() {
  const store = {
    user: signal({ email: 'me@example.com' }),
    busy: signal(false),
    create: vi.fn().mockResolvedValue(true),
    update: vi.fn().mockResolvedValue(true),
  };
  TestBed.configureTestingModule({ providers: [{ provide: StudioStore, useValue: store }] });
  const fixture = TestBed.createComponent(RadioFormComponent);
  fixture.detectChanges();
  return { fixture, component: fixture.componentInstance, store };
}
describe('radio registration', () => {
  it('prefills an existing profile and updates its original ID without creating another radio', async () => {
    const { fixture, component, store } = setup();
    const radio = {
      id: 'radialla-original',
      name: 'Anime FM',
      tagline: '',
      description: 'Independent music and stories from Tbilisi.',
      genre: 'Jazz',
      language: 'ქართული',
      countryCode: 'GE',
      city: 'Tbilisi',
      region: '',
      address: '',
      timezone: 'Asia/Tbilisi',
      website: '',
      imageUrl: '',
      contactEmail: 'me@example.com',
      latitude: 41.736031,
      longitude: 41.84002,
      publicLocation: true,
      createdAt: '2026-12-03T00:00:00Z',
      status: 'not-broadcasting',
    };
    fixture.componentRef.setInput('radio', radio);
    fixture.detectChanges();
    expect(component.form.controls.longitude.value).toBe(41.84002);
    expect(fixture.nativeElement.textContent).toContain('ცვლილებების შენახვა');
    component.form.controls.longitude.setValue(44.84002);
    const saved = vi.fn();
    component.saved.subscribe(saved);
    await component.submit();
    expect(store.create).not.toHaveBeenCalled();
    expect(store.update).toHaveBeenCalledWith(
      radio.id,
      expect.objectContaining({ longitude: 44.84002, name: radio.name }),
    );
    expect(saved).toHaveBeenCalledOnce();
    store.update.mockResolvedValue(false);
    saved.mockClear();
    await component.submit();
    expect(saved).not.toHaveBeenCalled();
  });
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
  it('explains an unusable stream link and saves a direct stream', async () => {
    const { fixture, component, store } = setup();
    component.form.patchValue({
      name: 'My Radio',
      description: 'Independent music and stories from Tbilisi.',
      genre: 'Jazz',
      city: 'Tbilisi',
      latitude: 41.7,
      longitude: 44.8,
      publicLocation: true,
      streamUrl: 'https://stream.example.com/listen.pls',
    });
    await component.submit();
    fixture.detectChanges();
    const hint = fixture.nativeElement.querySelector('#streamUrl-hint') as HTMLElement;
    expect(store.create).not.toHaveBeenCalled();
    expect(hint.textContent).toContain('პლეილისტის ფაილია');
    expect(fixture.nativeElement.querySelector('#streamUrl').getAttribute('aria-invalid')).toBe(
      'true',
    );
    component.form.controls.streamUrl.setValue('http://192.168.1.10:8000/live');
    await component.submit();
    fixture.detectChanges();
    expect(hint.textContent).toContain('ლოკალური ქსელის მისამართია');
    component.form.controls.streamUrl.setValue(' https://stream.example.com/live ');
    await component.submit();
    expect(store.create).toHaveBeenCalledWith(
      expect.objectContaining({ streamUrl: 'https://stream.example.com/live' }),
    );
  });
  it('opens a profile saved before stream links existed with an empty stream field', () => {
    const { fixture, component } = setup();
    component.form.controls.streamUrl.setValue('https://stale.example/live');
    fixture.componentRef.setInput('radio', {
      id: 'radialla-old',
      name: 'Old Radio',
      status: 'not-broadcasting',
    });
    fixture.detectChanges();
    expect(component.form.controls.streamUrl.value).toBe('');
  });
});
