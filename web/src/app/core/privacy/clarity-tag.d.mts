import type { AnalyticsConsent } from './analytics-consent.mjs';
export const CLARITY_PROJECT_ID: string;
export function clarityTagUrl(projectId?: string): string;
export function installClarity(win: Window, doc: Document, projectId?: string): HTMLScriptElement;
export function signalClarityConsent(win: Window, consent: AnalyticsConsent | null): void;
