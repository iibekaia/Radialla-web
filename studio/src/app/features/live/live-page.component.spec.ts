import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Radio, User } from '@radialla/contracts';
import { StudioStore } from '../../core/studio-store.service';
import { LiveBroadcast, LiveState } from '../../core/live/live-broadcast.service';
import { Mixer } from '../../core/live/mixer';
import { MusicDeck } from '../../core/live/music-deck';
import { LivePageComponent } from './live-page.component';

const radio = { id: 'radialla-one', name: 'Voice FM', imageUrl: '' } as Radio;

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
  const radios = signal([radio]);
  const store = {
    user,
    radios,
    busy: signal(false),
    listenerBaseUrl: signal('https://radialla.test/'),
    remove: vi.fn(async (id: string) => {
      radios.update((items) => items.filter((item) => item.id !== id));
      return true;
    }),
  };
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: StudioStore, useValue: store }],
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
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  return { fixture, element, live, mixer, user, store, navigate, text };
}

// jsdom neither plays media nor opens modal dialogs; the music deck pauses its player when the page closes.
beforeEach(() => {
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
    this.open = true;
  });
  HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
    this.open = false;
  });
});
afterEach(() => {
  // Closes the page while the media stubs are still in place.
  TestBed.resetTestingModule();
  vi.restoreAllMocks();
  const dialog = HTMLDialogElement.prototype as Partial<HTMLDialogElement>;
  delete dialog.showModal;
  delete dialog.close;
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

  it('opens the radio’s editor', () => {
    const { element } = setup();
    const edit = element.querySelector('.live-header a.header-action') as HTMLAnchorElement;
    expect(edit.getAttribute('aria-label')).toBe('რადიოს რედაქტირება');
    expect(edit.getAttribute('href')).toBe('/radios/radialla-one/edit');
  });

  it('deletes the radio after asking, then goes back to my radios', async () => {
    const { fixture, element, store, navigate, text } = setup();
    const remove = element.querySelector('.header-action.danger') as HTMLButtonElement;
    expect(remove.getAttribute('aria-label')).toBe('რადიოს წაშლა');
    remove.click();
    fixture.detectChanges();
    const dialog = element.querySelector('dialog') as HTMLDialogElement;
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain('„Voice FM“');
    expect(store.remove).not.toHaveBeenCalled();
    (dialog.querySelector('.danger-button') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(store.remove).toHaveBeenCalledWith('radialla-one');
    expect(navigate).toHaveBeenCalledWith('/radios');
    // The page leaves quietly instead of reporting its own radio as missing.
    expect(text()).not.toContain('რადიო ვერ მოიძებნა');
  });

  it('keeps the radio from being deleted while it is on air', () => {
    const { fixture, element, live } = setup();
    const remove = element.querySelector('.header-action.danger') as HTMLButtonElement;
    expect(remove.disabled).toBe(false);
    live.state.set('live');
    fixture.detectChanges();
    expect(remove.disabled).toBe(true);
    expect(remove.title).toContain('ჯერ დაასრულე ეთერი');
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

  it('explains a radio that is missing or someone else’s', () => {
    const { element, text } = setup('radialla-other');
    expect(text()).toContain('რადიო ვერ მოიძებნა');
    expect(element.querySelector('.live-header')).toBeNull();
  });
});
