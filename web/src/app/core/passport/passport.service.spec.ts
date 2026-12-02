import { TestBed } from '@angular/core/testing';
import { PassportService } from './passport.service';
describe('PassportService', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());
  it('counts station changes, ignores resume/reconnect and persists country totals', () => {
    const passport = TestBed.inject(PassportService);
    passport.record('one', 'GE');
    passport.record('one', 'GE');
    expect(passport.counts()['GE']).toBe(1);
    passport.record('two', 'FR');
    passport.record('one', 'GE');
    expect(passport.counts()).toEqual({ GE: 2, FR: 1 });
    expect(JSON.parse(localStorage.getItem('radialla.passport.v1')!)).toEqual({ GE: 2, FR: 1 });
    passport.record('unknown', 'XX');
    expect(passport.counts()).toEqual({ GE: 2, FR: 1 });
  });
});

describe('Passport badge awards', () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());
  it('queues each newly heard country once, without awards for revisits or invalid countries', () => {
    const passport = TestBed.inject(PassportService);
    passport.record('one', 'GE');
    passport.record('two', 'GE');
    passport.record('three', 'FR');
    passport.record('four', 'XX');
    expect(passport.awards()).toEqual(['GE', 'FR']);
    passport.dismissAward();
    expect(passport.awards()).toEqual(['FR']);
    passport.dismissAward();
    expect(passport.awards()).toEqual([]);
  });
  it('does not award countries already present in saved passport counts', () => {
    localStorage.setItem('radialla.passport.v1', JSON.stringify({ GE: 3 }));
    const passport = TestBed.inject(PassportService);
    passport.record('one', 'GE');
    expect(passport.awards()).toEqual([]);
    expect(passport.counts()['GE']).toBe(4);
  });
});
