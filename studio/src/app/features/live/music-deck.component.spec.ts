import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Notifications } from '@radialla/notifications';
import { Mixer } from '../../core/live/mixer';
import { MusicDeck } from '../../core/live/music-deck';
import { MusicDeckComponent } from './music-deck.component';

function setup() {
  const mixer = {
    micOn: signal(true),
    micVolume: signal(100),
    musicVolume: signal(70),
    micLevel: signal(0),
    ducking: signal(true),
    ducked: signal(false),
    monitorOn: signal(true),
    attachMusic: vi.fn(),
    toggleMic: vi.fn(() => mixer.micOn.update((on) => !on)),
    setMicVolume: vi.fn(),
    setMusicVolume: vi.fn(),
    setDucking: vi.fn(),
  };
  const notifications = { info: vi.fn() };
  TestBed.configureTestingModule({
    providers: [
      MusicDeck,
      { provide: Mixer, useValue: mixer },
      { provide: Notifications, useValue: notifications },
    ],
  });
  const fixture = TestBed.createComponent(MusicDeckComponent);
  fixture.detectChanges();
  const element = fixture.nativeElement as HTMLElement;
  const pick = (...files: File[]) => {
    const field = element.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(field, 'files', { value: files, configurable: true });
    field.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  return { fixture, element, mixer, notifications, pick };
}

const urls = { createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL };
beforeEach(() => {
  Object.assign(URL, {
    createObjectURL: vi.fn((file: File) => `blob:${file.name}`),
    revokeObjectURL: vi.fn(),
  });
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    this.dispatchEvent(new Event('play'));
    return Promise.resolve();
  });
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (
    this: HTMLMediaElement,
  ) {
    this.dispatchEvent(new Event('pause'));
  });
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
});
afterEach(() => {
  TestBed.resetTestingModule();
  Object.assign(URL, urls);
  vi.restoreAllMocks();
});

describe('music deck', () => {
  it('lists picked songs, says which files were left out and plays from the list', () => {
    const { fixture, element, mixer, notifications, pick } = setup();
    expect(element.querySelector('.deck-drop')).not.toBeNull();
    pick(
      new File(['x'], 'Opening_Theme.mp3', { type: 'audio/mpeg' }),
      new File(['x'], 'cover.png'),
    );
    expect(notifications.info).toHaveBeenCalledWith(expect.stringContaining('ერთი ფაილი'));
    const tracks = element.querySelectorAll('.deck-track');
    expect(tracks).toHaveLength(1);
    expect(tracks[0].textContent).toContain('Opening Theme');
    (element.querySelector('.deck-track-main') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(element.querySelector('.deck-track.current')).not.toBeNull();
    expect(element.querySelector('.deck-play')?.getAttribute('aria-label')).toBe('პაუზა');
    // Before going live, only the owner hears the music.
    expect(element.querySelector('.deck-where')?.textContent).toContain('მხოლოდ შენ გესმის');
    mixer.monitorOn.set(false);
    fixture.detectChanges();
    expect(element.querySelector('.deck-where')?.textContent).toContain('ჯერ არავის ესმის');
    fixture.componentRef.setInput('onAir', true);
    fixture.detectChanges();
    expect(element.querySelector('.deck-where')?.textContent).toContain('ეთერში');
  });

  it('switches the microphone and moves the faders through the mixer', () => {
    const { fixture, element, mixer } = setup();
    const mic = element.querySelector('.deck-channel-icon') as HTMLButtonElement;
    mic.click();
    fixture.detectChanges();
    expect(mixer.toggleMic).toHaveBeenCalled();
    expect(mic.getAttribute('aria-pressed')).toBe('false');
    expect(element.textContent).toContain('გამორთულია');
    const music = element.querySelector('#music-volume') as HTMLInputElement;
    music.value = '40';
    music.dispatchEvent(new Event('input'));
    expect(mixer.setMusicVolume).toHaveBeenCalledWith(40);
    const ducking = element.querySelector('.deck-switch') as HTMLInputElement;
    ducking.click();
    expect(mixer.setDucking).toHaveBeenCalledWith(false);
  });
});
