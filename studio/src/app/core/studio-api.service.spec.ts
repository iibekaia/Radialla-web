import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { StudioApi } from './studio-api.service';

it('keeps Studio authentication on its origin while listener links use the configured public site', async () => {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  const api = TestBed.inject(StudioApi);
  const http = TestBed.inject(HttpTestingController);
  const configured = api.configure();
  http.expectOne('config.json').flush({ apiBaseUrl: '', listenerBaseUrl: 'https://radialla.ge/' });
  await configured;
  expect(api.listenerBaseUrl()).toBe('https://radialla.ge/');
  const session = api.session();
  const request = http.expectOne('/api/studio/session');
  expect(request.request.withCredentials).toBe(true);
  request.flush({ user: { id: 'owner', email: 'owner@example.com' } });
  await session;
  http.verify();
});
