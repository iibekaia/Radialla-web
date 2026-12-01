import { clarityConsentSignal } from './analytics-consent.mjs';

export const CLARITY_PROJECT_ID = 'zmdtnmucu9';

export function clarityTagUrl(projectId = CLARITY_PROJECT_ID) {
  return `https://www.clarity.ms/tag/${encodeURIComponent(projectId)}`;
}

/**
 * Microsoft's standard tag: a queue stub that records calls until the async
 * script arrives and replays them.
 */
export function installClarity(win, doc, projectId = CLARITY_PROJECT_ID) {
  win.clarity =
    win.clarity ||
    function () {
      (win.clarity.q = win.clarity.q || []).push(arguments);
    };
  const script = doc.createElement('script');
  script.async = true;
  script.src = clarityTagUrl(projectId);
  const first = doc.getElementsByTagName('script')[0];
  if (first?.parentNode) first.parentNode.insertBefore(script, first);
  else doc.head.appendChild(script);
  return script;
}

/** Consent API v2; a denial also erases Clarity cookies and stops tracking. */
export function signalClarityConsent(win, consent) {
  if (typeof win.clarity !== 'function') return;
  win.clarity('consentv2', clarityConsentSignal(consent));
  if (consent !== 'granted') win.clarity('consent', false);
}
