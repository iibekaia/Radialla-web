import {
  Component,
  ElementRef,
  ViewEncapsulation,
  computed,
  effect,
  inject,
  viewChild,
} from '@angular/core';
import { LocalizationService } from '../../core/localization/localization.service';
import { PageRouteService } from '../../core/routing/page-route.service';

/**
 * The text and links the build wrote for this page (seoGuide in web/scripts/seo-pages.mjs):
 * what the page is about, its country's stations and its other languages. They are the same
 * for visitors and search engines and need no request, so a page keeps them even when Radio
 * Browser does not answer. Once another country, station or language is shown they no longer
 * apply and are hidden. A page without them (a development build) shows nothing.
 */
@Component({
  selector: 'app-page-guide',
  standalone: true,
  templateUrl: './page-guide.component.html',
  styleUrl: './page-guide.component.css',
  // The build's elements carry no scoping attributes.
  encapsulation: ViewEncapsulation.None,
})
export class PageGuideComponent {
  private readonly route = inject(PageRouteService);
  private readonly i18n = inject(LocalizationService);
  private readonly content = document.getElementById('page-guide');
  private readonly slot = viewChild<ElementRef<HTMLElement>>('slot');
  readonly heading = this.content?.getAttribute('aria-label') ?? '';
  readonly visible = computed(
    () =>
      !!this.content &&
      this.route.showsBuiltPage() &&
      this.i18n.language() === this.content.getAttribute('lang'),
  );
  constructor() {
    // The heading labels the section now; the moved element needs no label of its own.
    effect(() => {
      const slot = this.slot()?.nativeElement;
      if (!slot || !this.content) return;
      this.content.removeAttribute('aria-label');
      slot.append(this.content);
    });
  }
}
