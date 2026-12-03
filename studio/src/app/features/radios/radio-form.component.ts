import {
  ChangeDetectionStrategy,
  Component,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { COUNTRIES, Radio, validateRadio } from '@radialla/contracts';
import { StudioStore } from '../../core/studio-store.service';

@Component({
  selector: 'studio-radio-form',
  imports: [ReactiveFormsModule],
  templateUrl: './radio-form.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RadioFormComponent {
  readonly radio = input<Radio | null>(null);
  readonly store = inject(StudioStore);
  readonly cancel = output<void>();
  readonly saved = output<void>();
  readonly countries = COUNTRIES;
  readonly errors = signal<Record<string, string>>({});
  private readonly fb = inject(FormBuilder);
  readonly form = this.fb.group({
    name: this.fb.nonNullable.control('', [
      Validators.required,
      Validators.minLength(2),
      Validators.maxLength(80),
    ]),
    tagline: this.fb.nonNullable.control('', [Validators.maxLength(140)]),
    description: this.fb.nonNullable.control('', [
      Validators.required,
      Validators.minLength(20),
      Validators.maxLength(2000),
    ]),
    genre: this.fb.nonNullable.control('', [
      Validators.required,
      Validators.minLength(2),
      Validators.maxLength(80),
    ]),
    language: this.fb.nonNullable.control('ქართული', [
      Validators.required,
      Validators.minLength(2),
      Validators.maxLength(60),
    ]),
    countryCode: this.fb.nonNullable.control('GE', Validators.required),
    city: this.fb.nonNullable.control('', [
      Validators.required,
      Validators.minLength(2),
      Validators.maxLength(100),
    ]),
    region: this.fb.nonNullable.control('', Validators.maxLength(100)),
    address: this.fb.nonNullable.control('', Validators.maxLength(200)),
    timezone: this.fb.nonNullable.control('Asia/Tbilisi', Validators.required),
    latitude: this.fb.control<number | null>(null, [
      Validators.required,
      Validators.min(-90),
      Validators.max(90),
    ]),
    longitude: this.fb.control<number | null>(null, [
      Validators.required,
      Validators.min(-180),
      Validators.max(180),
    ]),
    website: this.fb.nonNullable.control('', Validators.maxLength(1000)),
    imageUrl: this.fb.nonNullable.control('', Validators.maxLength(1000)),
    streamUrl: this.fb.nonNullable.control('', Validators.maxLength(1000)),
    contactEmail: this.fb.nonNullable.control(this.store.user()?.email || '', [
      Validators.required,
      Validators.email,
      Validators.maxLength(254),
    ]),
    publicLocation: this.fb.nonNullable.control(false, Validators.requiredTrue),
  });
  readonly identityFields = [
    {
      key: 'name',
      label: 'რადიოს სახელი',
      placeholder: 'მაგალითად, ტალღა',
      max: 80,
      required: true,
    },
    {
      key: 'tagline',
      label: 'სლოგანი',
      placeholder: 'რამდენიმე სიტყვა შენს ხმაზე',
      max: 140,
      required: false,
    },
    {
      key: 'genre',
      label: 'ჟანრი / მიმართულება',
      placeholder: 'ჯაზი, ელექტრონული, საუბრები…',
      max: 80,
      required: true,
    },
    { key: 'language', label: 'მაუწყებლობის ენა', placeholder: 'ქართული', max: 60, required: true },
  ] as const;
  readonly placeFields = [
    { key: 'city', label: 'ქალაქი', placeholder: 'თბილისი', max: 100, required: true },
    { key: 'region', label: 'რეგიონი', placeholder: 'რეგიონი / შტატი', max: 100, required: false },
    {
      key: 'address',
      label: 'მისამართი',
      placeholder: 'საკონტაქტო მისამართი (არ გამოქვეყნდება)',
      max: 200,
      required: false,
    },
    {
      key: 'timezone',
      label: 'დროის სარტყელი',
      placeholder: 'Asia/Tbilisi',
      max: 100,
      required: true,
    },
  ] as const;
  readonly contactFields = [
    {
      key: 'contactEmail',
      label: 'საკონტაქტო ელფოსტა',
      placeholder: 'radio@example.com',
      type: 'email',
      required: true,
    },
    {
      key: 'website',
      label: 'ვებგვერდი',
      placeholder: 'https://example.com',
      type: 'url',
      required: false,
    },
    {
      key: 'imageUrl',
      label: 'ლოგოს HTTPS ბმული',
      placeholder: 'https://example.com/logo.png',
      type: 'url',
      required: false,
    },
  ] as const;
  readonly streamMessages: Record<string, string> = {
    stream: 'საჭიროა სრული HTTP ან HTTPS ბმული.',
    private: 'ეს ლოკალური ქსელის მისამართია. მსმენელებს საჯარო ბმული სჭირდებათ.',
    playlist: 'ეს პლეილისტის ფაილია (.m3u, .pls). ჩასვი მასში მითითებული პირდაპირი სტრიმის ბმული.',
  };
  streamError() {
    return this.streamMessages[this.errors()['streamUrl']] || this.streamMessages['stream'];
  }
  invalid(key: string) {
    const control = this.form.get(key);
    return !!this.errors()[key] || !!(control?.invalid && control.touched);
  }
  constructor() {
    effect(() => {
      const radio = this.radio();
      if (radio)
        untracked(() => {
          this.form.reset(radio);
          this.errors.set({});
        });
    });
  }
  async submit() {
    this.form.markAllAsTouched();
    const result = validateRadio(this.form.getRawValue());
    this.errors.set(result.ok ? {} : result.errors);
    if (this.form.invalid || !result.ok) return;
    const radio = this.radio();
    const saved = radio
      ? await this.store.update(radio.id, result.data)
      : await this.store.create(result.data);
    if (saved) this.saved.emit();
  }
}
