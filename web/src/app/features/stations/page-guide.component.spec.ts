import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PageGuideComponent } from './page-guide.component';
import { LocalizationService } from '../../core/localization/localization.service';
import { PageRouteService } from '../../core/routing/page-route.service';
describe('PageGuideComponent', () => {
  const language = signal('ka');
  const showsBuiltPage = signal(true);
  function setup(built = true) {
    if (built)
      document.body.insertAdjacentHTML(
        'beforeend',
        '<section id="page-guide" lang="ka" aria-label="ქართული რადიო"><p>აღწერა</p><a href="ka/radio/georgia/hereti-fm-9616a5b2/">Hereti FM</a></section>',
      );
    TestBed.configureTestingModule({
      providers: [
        { provide: LocalizationService, useValue: { language } },
        { provide: PageRouteService, useValue: { showsBuiltPage } },
      ],
    });
    const fixture = TestBed.createComponent(PageGuideComponent);
    fixture.detectChanges();
    return { fixture, host: fixture.nativeElement as HTMLElement };
  }
  beforeEach(() => {
    language.set('ka');
    showsBuiltPage.set(true);
  });
  afterEach(() => document.getElementById('page-guide')?.remove());
  it('shows the text and links the build wrote, headed by the topic of the page', () => {
    const { host } = setup();
    expect(host.querySelector('h2')?.textContent).toBe('ქართული რადიო');
    expect(host.textContent).toContain('აღწერა');
    expect(host.querySelector('a')?.getAttribute('href')).toBe(
      'ka/radio/georgia/hereti-fm-9616a5b2/',
    );
    // Moved, not copied: the page says it once.
    expect(document.querySelectorAll('#page-guide')).toHaveLength(1);
  });
  it('hides them while another country, station or language is shown', () => {
    const { fixture, host } = setup();
    showsBuiltPage.set(false);
    fixture.detectChanges();
    expect(host.querySelector('a')).toBeNull();
    showsBuiltPage.set(true);
    fixture.detectChanges();
    expect(host.querySelector('a')).not.toBeNull();
    language.set('ru');
    fixture.detectChanges();
    expect(host.querySelector('a')).toBeNull();
  });
  it('shows nothing on a page without them', () => {
    expect(setup(false).host.querySelector('section')).toBeNull();
  });
});
