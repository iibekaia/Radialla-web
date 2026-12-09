import { Component, computed, effect, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { LocalizationService } from '../../core/localization/localization.service';
import { LanguagePickerComponent } from '../settings/language-picker.component';

@Component({
  selector: 'app-privacy-policy',
  standalone: true,
  imports: [LanguagePickerComponent],
  templateUrl: './privacy-policy.component.html',
  styleUrl: './privacy-policy.component.css',
})
export class PrivacyPolicyComponent {
  readonly i18n = inject(LocalizationService);
  readonly homeUrl = computed(() => `${this.i18n.textLanguage().toLowerCase()}/`);
  private readonly title = inject(Title);
  private readonly meta = inject(Meta);
  constructor() {
    effect(() => {
      this.title.setTitle(`${this.i18n.t('privacyTitle')} · Radialla`);
      this.meta.updateTag({ name: 'description', content: this.i18n.t('privacyDescription') });
    });
  }
}
