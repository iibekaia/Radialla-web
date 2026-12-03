import { studioBaseHref } from './base-href';

it.each([
  ['/', '/'],
  ['/radios/radialla-one/edit', '/'],
  ['/studio', '/studio/'],
  ['/studio/', '/studio/'],
  ['/studio/radios/new', '/studio/'],
  ['/studiox/radios', '/'],
])('routes %s from base %s', (path, base) => {
  expect(studioBaseHref(path)).toBe(base);
});
