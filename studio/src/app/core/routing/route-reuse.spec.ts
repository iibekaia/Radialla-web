import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RouteReuseStrategy, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { FRESH_PER_PARAMS, StudioRouteReuse } from './route-reuse';

@Component({ template: '' })
class Page {}

async function pages(data: Record<string, unknown>) {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([{ path: 'radios/:id', component: Page, data }]),
      { provide: RouteReuseStrategy, useClass: StudioRouteReuse },
    ],
  });
  const harness = await RouterTestingHarness.create();
  const first = await harness.navigateByUrl('/radios/a', Page);
  const sameRadio = await harness.navigateByUrl('/radios/a?from=list', Page);
  const otherRadio = await harness.navigateByUrl('/radios/b', Page);
  return { first, sameRadio, otherRadio };
}

describe('route reuse', () => {
  it('opens a fresh page for another radio when the route asks for it', async () => {
    const { first, sameRadio, otherRadio } = await pages({ [FRESH_PER_PARAMS]: true });
    expect(sameRadio).toBe(first);
    expect(otherRadio).not.toBe(first);
  });

  it('keeps Angular’s reuse for every other page', async () => {
    const { first, otherRadio } = await pages({});
    expect(otherRadio).toBe(first);
  });
});
