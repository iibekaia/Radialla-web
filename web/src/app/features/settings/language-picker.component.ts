import { FormsModule } from '@angular/forms';
import {
  NgSelectComponent,
  NgOptionComponent,
  NgLabelTemplateDirective,
} from '@ng-select/ng-select';
import { Component, inject } from '@angular/core';
import { IconComponent } from '../../shared/ui/icon.component';
import { LocalizationService } from '../../core/localization/localization.service';
@Component({
  selector: 'app-language-picker',
  standalone: true,
  imports: [
    IconComponent,
    FormsModule,
    NgSelectComponent,
    NgOptionComponent,
    NgLabelTemplateDirective,
  ],
  templateUrl: './language-picker.component.html',
  styleUrl: './language-picker.component.css',
})
export class LanguagePickerComponent {
  readonly i18n = inject(LocalizationService);
}
