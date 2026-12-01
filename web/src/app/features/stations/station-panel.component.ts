import { FormsModule } from '@angular/forms';
import { NgSelectComponent, NgOptionComponent } from '@ng-select/ng-select';
import { Component, effect, inject, signal } from '@angular/core';
import { ExplorerService } from '../explorer/explorer.service';
import { StationImageComponent } from '../../shared/ui/station-image.component';
import { IconComponent } from '../../shared/ui/icon.component';
import { FAVORITES_FILE, MAX_IMPORT_BYTES } from '../../core/favorites/favorites-storage.mjs';

@Component({
  selector: 'app-station-panel',
  standalone: true,
  imports: [
    StationImageComponent,
    IconComponent,
    FormsModule,
    NgSelectComponent,
    NgOptionComponent,
  ],
  templateUrl: './station-panel.component.html',
  styleUrl: './station-panel.component.css',
})
export class StationPanelComponent {
  readonly vm = inject(ExplorerService);
  readonly displayLimit = signal(100);
  /** Result of the last favorites import, announced through a status region. */
  readonly transfer = signal<{ key: string; count: number } | null>(null);
  constructor() {
    effect(() => {
      this.vm.area();
      this.vm.onlyFavorites();
      this.vm.selectedCountry();
      this.displayLimit.set(100);
    });
    effect(() => {
      this.vm.onlyFavorites();
      this.transfer.set(null);
    });
  }
  exportFavorites() {
    this.transfer.set(null);
    const url = URL.createObjectURL(
      new Blob([this.vm.favorites.exportText()], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = FAVORITES_FILE;
    link.hidden = true;
    document.body.append(link);
    link.click();
    link.remove();
    // Some browsers start reading the file after click() returns.
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  async importFavorites(input: HTMLInputElement) {
    const file = input.files?.[0];
    // Reset so choosing the same file again still triggers a change event.
    input.value = '';
    if (!file) return;
    this.transfer.set(null);
    if (file.size > MAX_IMPORT_BYTES) return this.report('favoritesImportTooLarge');
    let text: string;
    try {
      text = await file.text();
    } catch {
      return this.report('favoritesImportInvalid');
    }
    const result = this.vm.favorites.importText(text);
    if (!result.ok)
      this.report(
        result.reason === 'tooLarge' ? 'favoritesImportTooLarge' : 'favoritesImportInvalid',
      );
    else if (result.added) this.report('favoritesImported', result.added);
    else this.report('favoritesImportNone');
  }
  private report(key: string, count = 0) {
    this.transfer.set({ key, count });
  }
}
