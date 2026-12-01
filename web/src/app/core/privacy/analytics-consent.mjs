export const ANALYTICS_CONSENT_KEY = 'radialla.analyticsConsent';

/** Only the two explicit choices count; anything else means "not decided yet". */
export function parseConsent(value) {
  return value === 'granted' || value === 'denied' ? value : null;
}

export function readConsent(storage = () => localStorage) {
  try {
    return parseConsent(storage().getItem(ANALYTICS_CONSENT_KEY));
  } catch {
    return null;
  }
}

/** Returns whether the choice was persisted. */
export function writeConsent(value, storage = () => localStorage) {
  const consent = parseConsent(value);
  if (!consent) return false;
  try {
    storage().setItem(ANALYTICS_CONSENT_KEY, consent);
    return true;
  } catch {
    return false;
  }
}

/**
 * Keeps the choice in memory for the current page when storage is blocked, so the
 * banner does not come back on every re-read during the same visit.
 */
export function createConsentStore(storage = () => localStorage) {
  let memory = null;
  let persisted = true;
  return {
    read() {
      if (!persisted) return memory;
      try {
        return parseConsent(storage().getItem(ANALYTICS_CONSENT_KEY));
      } catch {
        return memory;
      }
    },
    write(value) {
      const consent = parseConsent(value);
      if (!consent) return false;
      memory = consent;
      persisted = writeConsent(consent, storage);
      return persisted;
    },
    get sessionOnly() {
      return !persisted;
    },
  };
}

/** Radialla shows no ads, so ad storage is always denied. */
export function clarityConsentSignal(consent) {
  return {
    ad_Storage: 'denied',
    analytics_Storage: consent === 'granted' ? 'granted' : 'denied',
  };
}

/**
 * Decides what to do with Clarity for the current choice. `signaled` is the last
 * consent sent to a Clarity tag loaded in this page, or null when it is not loaded.
 */
export function analyticsAction(consent, signaled = null) {
  const granted = parseConsent(consent) === 'granted';
  if (signaled === null) return granted ? 'load' : 'none';
  if (signaled === 'granted') return granted ? 'none' : 'revoke';
  return granted ? 'grant' : 'none';
}
