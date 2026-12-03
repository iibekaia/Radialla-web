import { Component } from '@angular/core';
import { LanguagePickerComponent } from './language-picker.component';
import { PairingComponent } from '../pairing/pairing.component';

@Component({
  selector: 'app-settings-controls',
  standalone: true,
  host: { class: 'map-settings' },
  imports: [LanguagePickerComponent, PairingComponent],
  templateUrl: './settings-controls.component.html',
  styleUrl: './settings-controls.component.css',
})
export class SettingsControlsComponent {}
