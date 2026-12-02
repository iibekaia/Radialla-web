import { Injectable } from '@angular/core';
import { playBadgeSound } from './badge-sound.mjs';
@Injectable({ providedIn: 'root' })
export class BadgeSoundService {
  play(volume: number, muted: boolean) {
    return playBadgeSound(volume, muted);
  }
}
