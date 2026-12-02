import { Component, ElementRef, effect, inject, viewChild } from '@angular/core';
import { IdlePlaybackService } from '../../core/playback/idle-playback.service';
import { ExplorerService } from '../explorer/explorer.service';
import { IconComponent } from '../../shared/ui/icon.component';
@Component({
  selector: 'app-idle-prompt',
  standalone: true,
  imports: [IconComponent],
  templateUrl: './idle-prompt.component.html',
  styleUrl: './idle-prompt.component.css',
})
export class IdlePromptComponent {
  readonly idle = inject(IdlePlaybackService);
  readonly vm = inject(ExplorerService);
  readonly dialog = viewChild<ElementRef<HTMLDialogElement>>('dialog');
  constructor() {
    effect(() => {
      const dialog = this.dialog()?.nativeElement;
      const prompted = this.idle.prompted();
      if (!dialog) return;
      if (prompted && !dialog.open) {
        this.vm.suspendForIdle();
        dialog.showModal();
      } else if (!prompted && dialog.open) dialog.close();
    });
  }
  discover() {
    this.idle.dismiss();
    void this.vm.discover();
  }
}
