import { Component } from '@angular/core';
@Component({
  selector: 'app-loading-spinner',
  standalone: true,
  template: '<span></span>',
  host: { 'aria-hidden': 'true' },
  styles: [
    `
      :host {
        display: inline-flex;
        width: 18px;
        height: 18px;
        flex-shrink: 0;
        color: var(--accent);
      }
      span {
        width: 100%;
        height: 100%;
        box-sizing: border-box;
        border: 2px solid currentColor;
        border-right-color: transparent;
        border-radius: 50%;
        animation: loading-spin 0.8s linear infinite;
      }
      @keyframes loading-spin {
        to {
          transform: rotate(360deg);
        }
      }
      @media (prefers-reduced-motion: reduce) {
        span {
          animation-duration: 2.4s;
        }
      }
    `,
  ],
})
export class LoadingSpinnerComponent {}
