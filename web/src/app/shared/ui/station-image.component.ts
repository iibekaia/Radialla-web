import { Component, Input, inject } from '@angular/core';
import { STATION_IMAGE_FALLBACK, StationImageService } from './station-image.service';

@Component({
  selector: 'app-station-image',
  standalone: true,
  templateUrl: './station-image.component.html',
  styleUrl: './station-image.component.css',
})
export class StationImageComponent {
  private readonly images = inject(StationImageService);
  @Input() loading: 'lazy' | 'eager' = 'lazy';
  src = STATION_IMAGE_FALLBACK;

  @Input() set imageUrl(value: string | null | undefined) {
    this.src = this.images.source(value);
  }

  useFallback() {
    this.images.markFailed(this.src);
    this.src = STATION_IMAGE_FALLBACK;
  }
}
