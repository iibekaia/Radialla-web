import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { User } from '@radialla/contracts';
import { StudioStore } from '../../core/studio-store.service';
import { LiveBroadcast, LiveState } from '../../core/live/live-broadcast.service';
import { Mixer } from '../../core/live/mixer';
import { MusicDeck } from '../../core/live/music-deck';
import { LivePageComponent } from './live-page.component';

const radio = { id: 'radialla-one', name: 'Voice FM', imageUrl: '' };

function setup(id = radio.id) {
  const live = {
    state: signal<LiveState>('idle'),
    error: signal(''),
    listeners: signal(0),
    startedAt: signal<number | null>(null),
    level: signal(0),
    start: vi.fn(),
    stop: vi.fn(),
  };
  const mixer = {
    micOn: signal(true),
    micVolume: signal(100),
    musicVolume: signal(70),
    micLevel: signal(0),
    ducking: signal(true),
    ducked: signal(false),
    monitorOn: signal(true),
    attachMusic: vi.fn(),
    toggleMonitor: vi.fn(() => mixer.monitorOn.update((on) => !on)),
  };
  const user = signal<User | null>({ id: 'u1', email: 'voice@example.com' });
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: StudioStore,
        useValue: {
          user,
          radios: signal([radio]),
          listenerBaseUrl: signal('https://radialla.test/'),
        },
      },
    ],
  });
  TestBed.overrideComponent(LivePageComponent, {
    set: {
      providers: [
        { provide: LiveBroadcast, useValue: live },
        { provide: Mixer, useValue: mixer },
        MusicDeck,
      ],
    },
  });
  const fixture = TestBed.createComponent(LivePageComponent);
  fixture.componentRef.setInput('id', id);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  const text = () => element.textContent as string;
  return { fixture, element, live, mixer, user, text };
}

// jsdom does not play media; the music deck pauses its player when the page closes.
beforeEach(() => vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {}));
afterEach(() => {
  // Closes the page while the media stubs are still in place.
  TestBed.resetTestingModule();
  vi.restoreAllMocks();
});

describe('live page', () => {
  it('starts and ends the broadcast from one microphone button', () => {
    const { fixture, element, live, text } = setup();
    expect(text()).toContain('Voice FM');
    expect(text()).toContain('მზად ხარ ეთერისთვის?');
    expect(element.querySelector('studio-music-deck')).not.toBeNull();
    const button = element.querySelector('.live-button') as HTMLButtonElement;
    button.click();
    expect(live.start).toHaveBeenCalledWith('radialla-one');
    live.state.set('live');
    live.startedAt.set(Date.now());
    live.listeners.set(2);
    live.level.set(0.5);
    fixture.detectChanges();
    expect(text()).toContain('ეთერში ხარ');
    expect(element.querySelector('.live-stats')?.textContent).toMatch(/00:00.*2/s);
    expect(element.querySelector('.live-stage')?.classList).toContain('on-air');
    expect(element.querySelector('[role="meter"]')?.getAttribute('aria-valuenow')).toBe('50');
    expect(element.querySelectorAll('.live-meter i.lit')).toHaveLength(6);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    const link = element.querySelector('a[target="_blank"]') as HTMLAnchorElement;
    expect(link.href).toBe('https://radialla.test/?station=radialla-one');
    button.click();
    expect(live.stop).toHaveBeenCalled();
  });

  it('mutes the sound on the owner’s side only, without touching the broadcast', () => {
    const { fixture, element, live, mixer } = setup();
    const mute = element.querySelector('.stage-button') as HTMLButtonElement;
    expect(mute.getAttribute('aria-label')).toBe('ხმის გათიშვა მხოლოდ შენთან');
    expect(mute.getAttribute('aria-pressed')).toBe('false');
    mute.click();
    fixture.detectChanges();
    expect(mixer.toggleMonitor).toHaveBeenCalledOnce();
    expect(mute.getAttribute('aria-pressed')).toBe('true');
    expect(mute.classList).toContain('muted');
    // The crossed-out speaker says it all; no label beside it.
    expect(mute.textContent?.trim()).toBe('');
    expect(live.stop).not.toHaveBeenCalled();
  });

  it('leads back to my radios', () => {
    const { element } = setup();
    const back = element.querySelector('a.back-link') as HTMLAnchorElement;
    expect(back.textContent).toContain('ჩემი რადიოები');
    expect(back.getAttribute('href')).toBe('/radios');
  });

  it('shows why the broadcast stopped', () => {
    const { fixture, live, element } = setup();
    live.state.set('error');
    live.error.set('ეთერი დასრულდა.');
    fixture.detectChanges();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('ეთერი დასრულდა.');
  });

  it('asks before the tab closes only while on air', () => {
    const { fixture, live } = setup();
    const leave = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(leave()).toBe(false);
    live.state.set('live');
    fixture.detectChanges();
    expect(leave()).toBe(true);
  });

  it('warns before leaving for another Studio page only while on air and signed in', () => {
    const { fixture, live, user } = setup();
    const page = fixture.componentInstance;
    expect(page.leaveWarning()).toBeNull();
    live.state.set('live');
    expect(page.leaveWarning()).toContain('ეთერი მიმდინარეობს');
    user.set(null);
    expect(page.leaveWarning()).toBeNull();
  });

  it('explains a radio that is missing or someone else’s, with the way back', () => {
    const { element, text } = setup('radialla-other');
    expect(text()).toContain('რადიო ვერ მოიძებნა');
    expect(element.querySelector('a.back-link')?.getAttribute('href')).toBe('/radios');
  });
});
