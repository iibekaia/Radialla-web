import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { PlaybackService } from '../../core/playback/playback.service';
import { BadgeSoundService } from '../../core/passport/badge-sound.service';
import { BadgeNotificationComponent } from './badge-notification.component';
import { PassportService } from '../../core/passport/passport.service';
import { LocalizationService } from '../../core/localization/localization.service';
describe('BadgeNotificationComponent', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });
  it('announces queued countries with illustrated flags, automatically advances without a close button and plays one cue per badge', () => {
    vi.useFakeTimers();
    const playBadgeSound = vi.fn(() => vi.fn());
    const awards = signal<string[]>([]);
    const volume = signal(1);
    vi.clearAllMocks();
    const dismissAward = vi.fn(() => awards.update((queue) => queue.slice(1)));
    TestBed.configureTestingModule({
      providers: [
        { provide: BadgeSoundService, useValue: { play: playBadgeSound } },
        { provide: PlaybackService, useValue: { volume, muted: signal(false) } },
        { provide: PassportService, useValue: { awards, dismissAward } },
        {
          provide: LocalizationService,
          useValue: {
            country: (name: string) => name,
            t: (key: string, ...args: string[]) => [key, ...args].join(' '),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(BadgeNotificationComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('aside')).toBeNull();
    awards.set(['GE', 'FR']);
    fixture.detectChanges();
    expect(el.querySelector('img')?.getAttribute('src')).toBe('flags/ge.svg');
    expect(el.textContent).toContain('Georgia');
    expect(playBadgeSound).toHaveBeenCalledTimes(1);
    volume.set(0.5);
    fixture.detectChanges();
    expect(playBadgeSound).toHaveBeenCalledTimes(1);
    expect(el.querySelector('button')).toBeNull();
    vi.advanceTimersByTime(6000);
    fixture.detectChanges();
    expect(el.querySelector('img')?.getAttribute('src')).toBe('flags/fr.svg');
    expect(playBadgeSound).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(6000);
    fixture.detectChanges();
    expect(el.querySelector('aside')).toBeNull();
    expect(dismissAward).toHaveBeenCalledTimes(2);
  });
});
