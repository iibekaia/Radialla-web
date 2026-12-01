export type AnalyticsConsent = 'granted' | 'denied';
export type AnalyticsAction = 'load' | 'grant' | 'revoke' | 'none';
type StorageProvider = () => Pick<Storage, 'getItem' | 'setItem'>;
export const ANALYTICS_CONSENT_KEY: string;
export function parseConsent(value: unknown): AnalyticsConsent | null;
export function readConsent(storage?: StorageProvider): AnalyticsConsent | null;
export function writeConsent(value: unknown, storage?: StorageProvider): boolean;
export function createConsentStore(storage?: StorageProvider): {
  read(): AnalyticsConsent | null;
  write(value: unknown): boolean;
  readonly sessionOnly: boolean;
};
export function clarityConsentSignal(consent: AnalyticsConsent | null): {
  ad_Storage: 'denied';
  analytics_Storage: AnalyticsConsent;
};
export function analyticsAction(
  consent: AnalyticsConsent | null,
  signaled?: AnalyticsConsent | null,
): AnalyticsAction;
