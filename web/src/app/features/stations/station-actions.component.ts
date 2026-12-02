import { LoadingSpinnerComponent } from '../../shared/ui/loading-spinner.component';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { ExplorerService } from '../explorer/explorer.service';
import { RadioPassportComponent } from '../passport/radio-passport.component';
import { IconComponent } from '../../shared/ui/icon.component';
import { StationImageComponent } from '../../shared/ui/station-image.component';
@Component({
  selector: 'app-station-actions',
  standalone: true,
  imports: [LoadingSpinnerComponent, RadioPassportComponent, IconComponent, StationImageComponent],
  templateUrl: './station-actions.component.html',
  styleUrl: './station-actions.component.css',
})
export class StationActionsComponent {
  readonly vm = inject(ExplorerService);
  readonly section = signal<'favorites' | 'passport'>('favorites');
  readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly favoriteStations = computed(() =>
    this.vm.uniqueStations().filter((s) => this.vm.isFavorite(s)),
  );
  readonly title = computed(() =>
    this.section() === 'favorites' ? 'ფავორიტები' : 'radioPassport',
  );
  open(section: 'favorites' | 'passport') {
    this.section.set(section);
    this.dialog().nativeElement.showModal();
  }
  close() {
    this.dialog().nativeElement.close();
  }
  backdrop(event: MouseEvent) {
    const dialog = this.dialog().nativeElement;
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (
      event.clientX < box.left ||
      event.clientX > box.right ||
      event.clientY < box.top ||
      event.clientY > box.bottom
    )
      this.close();
  }
}
