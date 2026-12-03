import { Component } from '@angular/core';
@Component({
  selector: 'app-loading-spinner',
  standalone: true,
  templateUrl: './loading-spinner.component.html',
  host: { 'aria-hidden': 'true' },
  styleUrl: './loading-spinner.component.css',
})
export class LoadingSpinnerComponent {}
