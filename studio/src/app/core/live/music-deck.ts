import { Injectable, OnDestroy, computed, inject, signal } from '@angular/core';
import { Mixer } from './mixer';
import { isAudioFile, trackTitle } from './tracks';

export interface Track {
  readonly id: number;
  readonly name: string;
  readonly url: string;
  readonly duration: number | null;
  /** The browser could not play the file; the deck skips it. */
  readonly failed: boolean;
}

const seconds = (value: number) => (Number.isFinite(value) && value > 0 ? value : null);

/**
 * The owner's playlist of songs from their own computer, played through the mixer. Files stay
 * on the computer: the list lives only as long as the page.
 */
@Injectable()
export class MusicDeck implements OnDestroy {
  private readonly mixer = inject(Mixer);
  private readonly player = new Audio();
  private nextId = 1;
  readonly tracks = signal<readonly Track[]>([]);
  readonly currentId = signal<number | null>(null);
  readonly current = computed(() => this.tracks().find((t) => t.id === this.currentId()) ?? null);
  readonly playing = signal(false);
  readonly position = signal(0);
  readonly duration = computed(() => this.current()?.duration ?? 0);
  /** After the last song, start again from the first. */
  readonly repeat = signal(true);

  constructor() {
    const player = this.player;
    player.preload = 'auto';
    player.addEventListener('play', () => this.playing.set(true));
    player.addEventListener('pause', () => this.playing.set(false));
    player.addEventListener('timeupdate', () => this.position.set(player.currentTime));
    player.addEventListener('durationchange', () => {
      const id = this.currentId();
      const duration = seconds(player.duration);
      if (id !== null && duration) this.update(id, { duration });
    });
    player.addEventListener('ended', () => this.next());
    player.addEventListener('error', () => {
      const id = this.currentId();
      if (id === null) return;
      this.update(id, { failed: true });
      this.next();
    });
  }

  /** Adds the audio files among those picked or dropped, and says how many were left out. */
  add(files: Iterable<File>) {
    const added: Track[] = [];
    let skipped = 0;
    for (const file of files) {
      if (!isAudioFile(file)) {
        skipped++;
        continue;
      }
      const track = {
        id: this.nextId++,
        name: trackTitle(file.name),
        url: URL.createObjectURL(file),
        duration: null,
        failed: false,
      };
      added.push(track);
      this.measure(track);
    }
    this.tracks.update((list) => [...list, ...added]);
    return { added: added.length, skipped };
  }

  /** Plays the given track, or resumes the current one, or starts the list. */
  play(track = this.current() ?? this.neighbour(1)) {
    if (!track) return;
    this.mixer.attachMusic(this.player);
    if (track.id !== this.currentId()) {
      this.currentId.set(track.id);
      this.position.set(0);
      this.player.src = track.url;
    }
    // A file that cannot play reports through the error event.
    this.player.play()?.catch(() => {});
  }

  toggle() {
    if (this.playing()) this.player.pause();
    else this.play();
  }

  next() {
    const track = this.neighbour(1);
    if (track) this.play(track);
    else this.stop();
  }

  /** Past the first seconds, goes back to the start of the song, as players do. */
  previous() {
    const track = this.player.currentTime > 3 ? null : this.neighbour(-1);
    if (track) this.play(track);
    else this.seek(0);
  }

  seek(to: number) {
    this.player.currentTime = to;
    this.position.set(to);
  }

  remove(track: Track) {
    if (track.id === this.currentId()) this.stop();
    URL.revokeObjectURL(track.url);
    this.tracks.update((list) => list.filter((t) => t.id !== track.id));
  }

  /** The next or previous playable track, wrapping around when repeat is on. */
  private neighbour(offset: 1 | -1) {
    const list = this.tracks();
    let index = list.findIndex((t) => t.id === this.currentId());
    if (index < 0) index = offset > 0 ? -1 : list.length;
    for (let step = 0; step < list.length; step++) {
      index += offset;
      if (index < 0 || index >= list.length) {
        if (!this.repeat()) return null;
        index = (index + list.length) % list.length;
      }
      if (!list[index].failed) return list[index];
    }
    return null;
  }

  private stop() {
    this.player.pause();
    this.player.removeAttribute('src');
    this.player.load();
    this.currentId.set(null);
    this.position.set(0);
  }

  private update(id: number, change: Partial<Pick<Track, 'duration' | 'failed'>>) {
    this.tracks.update((list) => list.map((t) => (t.id === id ? { ...t, ...change } : t)));
  }

  /** Reads a song's length before it plays, for the list. */
  private measure(track: Track) {
    const probe = new Audio();
    probe.preload = 'metadata';
    probe.addEventListener(
      'loadedmetadata',
      () => {
        const duration = seconds(probe.duration);
        if (duration) this.update(track.id, { duration });
        probe.removeAttribute('src');
      },
      { once: true },
    );
    probe.src = track.url;
  }

  ngOnDestroy() {
    this.player.pause();
    this.player.removeAttribute('src');
    for (const track of this.tracks()) URL.revokeObjectURL(track.url);
  }
}
