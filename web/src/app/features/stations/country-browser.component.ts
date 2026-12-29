import { Component, computed, inject } from '@angular/core';
import { ExplorerService } from '../explorer/explorer.service';
import { PageRouteService } from '../../core/routing/page-route.service';

/**
 * Every country with stations as a real link to its country page, so the rendered app links
 * them for search engines too. A plain click chooses the country here; a click that asks for a
 * new tab or window follows the link.
 */
@Component({
  selector: 'app-country-browser',
  standalone: true,
  templateUrl: './country-browser.component.html',
  styleUrl: './country-browser.component.css',
})
export class CountryBrowserComponent {
  readonly vm = inject(ExplorerService);
  private readonly route = inject(PageRouteService);
  /** Countries Radio Browser lists stations for: the ones the build writes pages for. */
  readonly countries = computed(() => {
    const counts = new Map(this.vm.catalog.index().countries.map((c) => [c.code, c.count]));
    return this.vm
      .countries()
      .filter((c) => (counts.get(c.code) ?? 0) > 0)
      .map((c) => ({
        code: c.code,
        label: c.label,
        count: counts.get(c.code) ?? 0,
        href: this.route.countryHref(c.code),
      }));
  });
  choose(event: MouseEvent, code: string) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    this.vm.chooseCountry(code);
    const link = event.currentTarget as HTMLElement;
    link.closest('details')?.removeAttribute('open');
    // Short panels scroll as a whole instead of the list alone.
    for (const scroller of ['.station-scroll', '.station-list'])
      link.closest(scroller)?.scrollTo({ top: 0 });
  }
}
