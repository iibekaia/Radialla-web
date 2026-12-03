import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { StudioStore } from '../../core/studio-store.service';
import { RadioEditorPageComponent } from './radio-editor-page.component';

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
  latitude: 41.7,
  longitude: 44.8,
  publicLocation: true,
  createdAt: '2026-12-03T00:00:00Z',
  status: 'not-broadcasting',
};

function setup(id?: string) {
  const store = {
    user: signal({ email: 'me@example.com' }),
    busy: signal(false),
    radios: signal([radio]),
  };
  TestBed.configureTestingModule({ providers: [{ provide: StudioStore, useValue: store }] });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  const fixture = TestBed.createComponent(RadioEditorPageComponent);
  if (id) fixture.componentRef.setInput('id', id);
  fixture.detectChanges();
  return { fixture, navigate, text: () => fixture.nativeElement.textContent as string };
}

describe('radio editor page', () => {
  it('opens an empty form for a new radio', () => {
    const { fixture, text } = setup();
    expect(text()).toContain('ახალი რადიო');
    expect(fixture.componentInstance.radio()).toBeNull();
  });
  it('loads the radio named in the URL for editing', () => {
    const { fixture, text } = setup(radio.id);
    expect(text()).toContain('რადიოს რედაქტირება');
    expect(fixture.componentInstance.radio()).toBe(radio);
  });
  it('explains a missing radio and leads back to the list', () => {
    const { fixture, navigate, text } = setup('radialla-someone-else');
    expect(text()).toContain('რადიო ვერ მოიძებნა');
    expect(fixture.nativeElement.querySelector('form')).toBeNull();
    fixture.nativeElement.querySelector('button').click();
    expect(navigate).toHaveBeenCalledWith('/radios');
  });
});
