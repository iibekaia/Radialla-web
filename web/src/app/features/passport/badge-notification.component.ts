import { Component, computed, effect, inject, untracked } from '@angular/core';
import { PassportService } from '../../core/passport/passport.service';
import { LocalizationService } from '../../core/localization/localization.service';
import { COUNTRIES } from '../../shared/data/countries';
import { PlaybackService } from '../../core/playback/playback.service';
import { BadgeSoundService } from '../../core/passport/badge-sound.service';
@Component({
  selector: 'app-badge-notification',
  standalone: true,
  templateUrl: './badge-notification.component.html',
  styleUrl: './badge-notification.component.css',
})
export class BadgeNotificationComponent {
  readonly passport = inject(PassportService);
  readonly i18n = inject(LocalizationService);
  private readonly sound = inject(BadgeSoundService);
  private readonly player = inject(PlaybackService);
  readonly awardCode = computed(() => this.passport.awards()[0] || null);
  readonly award = computed(() => {
    const country = COUNTRIES.find((country) => country.code === this.awardCode());
    return country
      ? {
          flag: 'flags/' + country.code.toLowerCase() + '.svg',
          label: this.i18n.country(country.name, country.code),
        }
      : null;
  });
  constructor() {
    effect((onCleanup) => {
      if (!this.awardCode()) return;
      const stopSound = untracked(() => this.sound.play(this.player.volume(), this.player.muted()));
      const timeout = setTimeout(() => this.passport.dismissAward(), 6000);
      onCleanup(() => {
        clearTimeout(timeout);
        stopSound();
      });
    });
  }
}
