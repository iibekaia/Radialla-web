import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import {
  ANALYTICS_CONSENT_KEY,
  type AnalyticsConsent,
  analyticsAction,
  createConsentStore,
} from './analytics-consent.mjs';
import { installClarity, signalClarityConsent } from './clarity-tag.mjs';

/** Loads Microsoft Clarity only after the visitor accepts analytics. */
@Injectable({ providedIn: 'root' })
export class AnalyticsConsentService {
  private readonly store = createConsentStore();
  private readonly consentState = signal<AnalyticsConsent | null>(this.store.read());
  readonly consent = this.consentState.asReadonly();
  private readonly reopened = signal(false);
  readonly bannerVisible = computed(() => this.consent() === null || this.reopened());
  /** Last consent sent to the Clarity tag in this page; null while it is not loaded. */
  private signaled: AnalyticsConsent | null = null;

  constructor() {
    const storage = (e: StorageEvent) => {
      if (e.key === ANALYTICS_CONSENT_KEY || e.key === null) this.apply(this.store.read());
    };
    window.addEventListener('storage', storage);
    inject(DestroyRef).onDestroy(() => {
      window.removeEventListener('storage', storage);
    });
    this.apply(this.consent());
  }

  choose(value: AnalyticsConsent) {
    this.store.write(value);
    this.reopened.set(false);
    this.apply(value);
  }

  reopen() {
    this.reopened.set(true);
  }

  close() {
    this.reopened.set(false);
  }

  private apply(consent: AnalyticsConsent | null) {
    this.consentState.set(consent);
    const action = analyticsAction(consent, this.signaled);
    if (action === 'none') return;
    if (action === 'load') installClarity(window, document);
    signalClarityConsent(window, consent);
    this.signaled = consent === 'granted' ? 'granted' : 'denied';
  }
}
