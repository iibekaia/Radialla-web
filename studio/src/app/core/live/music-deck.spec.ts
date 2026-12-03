import { TestBed } from '@angular/core/testing';
import { Mixer } from './mixer';
import { MusicDeck } from './music-deck';

const song = (name: string, type = 'audio/mpeg') => new File(['x'], name, { type });

function setup() {
  const mixer = { attachMusic: vi.fn() };
  TestBed.configureTestingModule({ providers: [MusicDeck, { provide: Mixer, useValue: mixer }] });
  const deck = TestBed.inject(MusicDeck);
  const player = () => mixer.attachMusic.mock.calls[0][0] as HTMLAudioElement;
  const names = () => deck.tracks().map((track) => track.name);
  return { deck, mixer, player, names };
}

const urls = { createObjectURL: URL.createObjectURL, revokeObjectURL: URL.revokeObjectURL };
beforeEach(() => {
  Object.assign(URL, {
    createObjectURL: vi.fn((file: File) => `blob:${file.name}`),
    revokeObjectURL: vi.fn(),
  });
  // jsdom does not play media; the deck only needs the events a browser would send.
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
  it('adds only audio files and plays them in order through the mixer', () => {
    const { deck, mixer, player, names } = setup();
    expect(
      deck.add([song('One_Song.mp3'), song('notes.txt', 'text/plain'), song('Two.flac', '')]),
    ).toEqual({ added: 2, skipped: 1 });
    expect(names()).toEqual(['One Song', 'Two']);
    deck.toggle();
    expect(mixer.attachMusic).toHaveBeenCalledWith(expect.any(HTMLAudioElement));
    expect(deck.current()?.name).toBe('One Song');
    expect(deck.playing()).toBe(true);
    expect(player().getAttribute('src')).toBe('blob:One_Song.mp3');
    player().dispatchEvent(new Event('ended'));
    expect(deck.current()?.name).toBe('Two');
    player().dispatchEvent(new Event('ended'));
    expect(deck.current()?.name).toBe('One Song');
    deck.toggle();
    expect(deck.playing()).toBe(false);
  });

  it('stops after the last song when repeat is off', () => {
    const { deck, player } = setup();
    deck.add([song('a.mp3'), song('b.mp3')]);
    deck.repeat.set(false);
    deck.play(deck.tracks()[1]);
    player().dispatchEvent(new Event('ended'));
    expect(deck.current()).toBeNull();
    expect(deck.playing()).toBe(false);
  });

  it('skips a song the browser cannot play', () => {
    const { deck, player } = setup();
    deck.add([song('broken.mp3'), song('good.mp3')]);
    deck.play();
    player().dispatchEvent(new Event('error'));
    expect(deck.tracks()[0].failed).toBe(true);
    expect(deck.current()?.name).toBe('good');
    player().dispatchEvent(new Event('ended'));
    expect(deck.current()?.name).toBe('good');
  });

  it('removing the playing song stops it and frees the file', () => {
    const { deck, names } = setup();
    deck.add([song('a.mp3'), song('b.mp3')]);
    deck.play();
    deck.remove(deck.tracks()[0]);
    expect(deck.current()).toBeNull();
    expect(names()).toEqual(['b']);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:a.mp3');
    TestBed.resetTestingModule();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:b.mp3');
  });
});
