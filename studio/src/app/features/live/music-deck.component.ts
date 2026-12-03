import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Notifications } from '@radialla/notifications';
import { Mixer } from '../../core/live/mixer';
import { MusicDeck } from '../../core/live/music-deck';
import { clock } from '../../core/live/tracks';

/** Songs, the microphone channel and their faders, beside the live stage. */
@Component({
  selector: 'studio-music-deck',
  host: { class: 'block min-w-0' },
  templateUrl: './music-deck.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MusicDeckComponent {
  readonly onAir = input(false);
  readonly deck = inject(MusicDeck);
  readonly mixer = inject(Mixer);
  private readonly notifications = inject(Notifications);
  readonly clock = clock;
  readonly accept = 'audio/*,.mp3,.m4a,.aac,.wav,.ogg,.oga,.opus,.flac,.weba,.webm';
  readonly dragging = signal(false);
  readonly progress = computed(() => {
    const duration = this.deck.duration();
    return duration ? Math.min(100, (this.deck.position() / duration) * 100) : 0;
  });
  readonly total = computed(() =>
    this.deck.tracks().reduce((sum, track) => sum + (track.duration ?? 0), 0),
  );

  pick(event: Event) {
    const field = event.target as HTMLInputElement;
    this.add(Array.from(field.files ?? []));
    // Lets the same file be picked again after it was removed.
    field.value = '';
  }

  dragOver(event: DragEvent) {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    this.dragging.set(true);
  }

  dragLeave(event: DragEvent) {
    const area = event.currentTarget as Node;
    if (!area.contains(event.relatedTarget as Node | null)) this.dragging.set(false);
  }

  drop(event: DragEvent) {
    event.preventDefault();
    this.dragging.set(false);
    this.add(Array.from(event.dataTransfer?.files ?? []));
  }

  value(event: Event) {
    return Number((event.target as HTMLInputElement).value);
  }

  checked(event: Event) {
    return (event.target as HTMLInputElement).checked;
  }

  private add(files: File[]) {
    const { skipped } = this.deck.add(files);
    if (skipped)
      this.notifications.info(
        skipped === 1
          ? 'ერთი ფაილი აუდიო არ არის და სიაში არ დაემატა.'
          : `${skipped} ფაილი აუდიო არ არის და სიაში არ დაემატა.`,
      );
  }
}
