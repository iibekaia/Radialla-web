import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  effect,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { ExplorerService } from '../explorer/explorer.service';
import { PageRouteService } from '../../core/routing/page-route.service';
import { StationImageComponent } from '../../shared/ui/station-image.component';
import { IconComponent } from '../../shared/ui/icon.component';
import { PictureInPictureController } from './picture-in-picture-controller';
import {
  copyStationLink,
  facebookShareLink,
  stationLink,
  stationPreviewLink,
  xShareLink,
} from '../../core/sharing/station-link.mjs';
import { MediaSessionController } from '../../core/playback/media-session.mjs';
import { shortcutAction } from './keyboard-shortcuts.mjs';

/** How long the "Station link copied" confirmation stays visible. */
const SHARE_STATUS_MS = 3000;

@Component({
  selector: 'app-mini-player',
  standalone: true,
  imports: [StationImageComponent, IconComponent],
  templateUrl: './mini-player.component.html',
  styleUrl: './mini-player.component.css',
  host: { '(document:keydown)': 'onKeydown($event)' },
})
export class MiniPlayerComponent implements AfterViewInit, OnDestroy {
  readonly vm = inject(ExplorerService);
  private readonly route = inject(PageRouteService);
  /** On a station page, the playing station's name is the page's main heading. */
  readonly stationHeading = computed(() => {
    const station = this.vm.selected();
    return !!station && station.id === this.route.pageStation();
  });
  private readonly media: MediaSessionController;
  private readonly mediaState = computed(() => {
    const station = this.vm.selected() ?? null;
    return {
      station,
      track: this.vm.player.metadata.track(),
      country: station ? this.vm.i18n.country(station.country, station.countryCode) : '',
      playing: this.vm.player.playing(),
      loading: this.vm.player.loading(),
      visibleCount: this.vm.visible().length,
    };
  });
  readonly youtubeSearch = computed(() => {
    const track = this.vm.player.metadata.track();
    if (!this.vm.player.playing() || !track) return null;
    const query = [track.artist?.trim(), track.title.trim()].filter(Boolean).join(' ');
    const url = new URL('https://www.youtube.com/results');
    url.searchParams.set('search_query', query);
    return { url: url.href, query };
  });
  readonly playerElement = viewChild.required<ElementRef<HTMLElement>>('player');
  readonly pipOpen = signal(false);
  readonly shareStatus = signal('');
  readonly sharing = signal(false);
  readonly manualShareLink = signal('');
  /** Shared links open the sharer's language page, so link previews use that language. */
  private readonly sharedLink = computed(() => {
    const station = this.vm.selected();
    return station ? stationLink(this.vm.i18n.pageHref(), station.id, station.name) : null;
  });
  readonly socialLinks = computed(() => {
    const url = this.sharedLink();
    const station = this.vm.selected();
    if (!url || !station) return null;
    // Facebook takes the title only from the linked page, so it gets the server's preview page
    // with the station name; X carries the name in the post text and keeps the site link.
    const { shareBaseUrl, apiBaseUrl } = this.vm.catalog.config();
    const preview = stationPreviewLink(
      shareBaseUrl || apiBaseUrl,
      this.vm.i18n.language(),
      station.id,
      station.name,
      window.location.href,
    );
    return { facebook: facebookShareLink(preview || url), x: xShareLink(url, station.name) };
  });
  private pip?: PictureInPictureController;
  constructor() {
    this.media = new MediaSessionController(
      typeof navigator !== 'undefined' ? navigator.mediaSession : null,
      typeof MediaMetadata !== 'undefined' ? MediaMetadata : null,
      {
        toggle: () => this.vm.togglePlayback(),
        skip: (delta) => this.vm.skip(delta),
      },
      document.baseURI,
    );
    effect(() => this.media.sync(this.mediaState()));
    effect(() => {
      this.vm.selected()?.id;
      this.shareStatus.set('');
      this.manualShareLink.set('');
    });
    // The copy confirmation fades on its own; each new copy restarts the timer. A manual link
    // (clipboard blocked) stays, because the visitor still has to copy it.
    effect((onCleanup) => {
      if (!this.shareStatus()) return;
      const timer = setTimeout(() => this.shareStatus.set(''), SHARE_STATUS_MS);
      onCleanup(() => clearTimeout(timer));
    });
    effect(() => {
      const language = this.vm.i18n.language();
      const title = this.vm.selected()?.name || 'Radialla';
      this.pip?.update(language, title);
    });
  }
  ngAfterViewInit() {
    this.pip = new PictureInPictureController(this.playerElement().nativeElement, {
      playing: () => this.vm.player.playing(),
      changed: (open) => this.pipOpen.set(open),
    });
    this.pip.update(this.vm.i18n.language(), this.vm.selected()?.name || 'Radialla');
  }
  returnToTab() {
    this.pip?.returnToTab();
  }
  ngOnDestroy() {
    this.pip?.destroy();
    this.media.dispose();
  }

  onKeydown(event: KeyboardEvent) {
    const action = shortcutAction(event, { canSkip: this.vm.visible().length >= 2 });
    if (!action) return;
    event.preventDefault();
    if (action === 'toggle') this.vm.togglePlayback();
    else if (action === 'next') this.vm.skip(1);
    else if (action === 'previous') this.vm.skip(-1);
    else this.vm.player.toggleMute();
  }
  changeVolume(event: Event) {
    this.vm.player.setVolume(Number((event.target as HTMLInputElement).value) / 100);
  }
  async copyLink() {
    const station = this.vm.selected();
    if (!station || this.sharing()) return;
    this.sharing.set(true);
    this.shareStatus.set('');
    this.manualShareLink.set('');
    const url = stationLink(this.vm.i18n.pageHref(), station.id, station.name);
    try {
      const result = await copyStationLink(url);
      if (this.vm.selected()?.id !== station.id) return;
      if (result === 'copied') this.shareStatus.set('stationLinkCopied');
      if (result === 'manual') this.manualShareLink.set(url);
    } finally {
      this.sharing.set(false);
    }
  }
  selectShareLink(event: Event) {
    (event.target as HTMLInputElement).select();
  }
}
