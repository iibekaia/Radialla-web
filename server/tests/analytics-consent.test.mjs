import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANALYTICS_CONSENT_KEY,
  analyticsAction,
  clarityConsentSignal,
  createConsentStore,
  parseConsent,
  readConsent,
  writeConsent,
} from '../../web/src/app/core/privacy/analytics-consent.mjs';
import {
  clarityTagUrl,
  installClarity,
  signalClarityConsent,
} from '../../web/src/app/core/privacy/clarity-tag.mjs';

function memoryStorage(initial = null) {
  const saved = new Map(initial === null ? [] : [[ANALYTICS_CONSENT_KEY, initial]]);
  return {
    saved,
    provider: () => ({
      getItem: (key) => (saved.has(key) ? saved.get(key) : null),
      setItem: (key, value) => {
        saved.set(key, String(value));
      },
    }),
  };
}

const blocked = () => {
  throw Error('Storage blocked');
};

test('only the exact stored choices count as consent', () => {
  assert.equal(ANALYTICS_CONSENT_KEY, 'radialla.analyticsConsent');
  assert.equal(parseConsent('granted'), 'granted');
  assert.equal(parseConsent('denied'), 'denied');
  for (const value of [null, undefined, '', 'true', 'GRANTED', ' granted', '"granted"', 1, {}])
    assert.equal(parseConsent(value), null, String(value));
});

test('consent round-trips through storage and rejects invalid values', () => {
  const { saved, provider } = memoryStorage();
  assert.equal(readConsent(provider), null);
  assert.equal(writeConsent('granted', provider), true);
  assert.equal(saved.get(ANALYTICS_CONSENT_KEY), 'granted');
  assert.equal(readConsent(provider), 'granted');
  assert.equal(writeConsent('denied', provider), true);
  assert.equal(readConsent(provider), 'denied');
  assert.equal(writeConsent('maybe', provider), false);
  assert.equal(readConsent(provider), 'denied');
  for (const value of ['yes', '{', 'null', 'granted ']) {
    saved.set(ANALYTICS_CONSENT_KEY, value);
    assert.equal(readConsent(provider), null, value);
  }
});

test('blocked storage reads as undecided and never throws', () => {
  assert.equal(readConsent(blocked), null);
  assert.doesNotThrow(() => writeConsent('granted', blocked));
  assert.equal(writeConsent('granted', blocked), false);
  const throwingSet = () => ({
    getItem: () => null,
    setItem: () => {
      throw Error('QuotaExceededError');
    },
  });
  assert.equal(writeConsent('denied', throwingSet), false);
});

test('the consent store keeps a session choice in memory when storage is blocked', () => {
  const store = createConsentStore(blocked);
  assert.equal(store.read(), null);
  assert.equal(store.write('granted'), false);
  assert.equal(store.sessionOnly, true);
  assert.equal(store.read(), 'granted');
  assert.equal(store.write('denied'), false);
  assert.equal(store.read(), 'denied');
  assert.equal(store.write('bogus'), false);
  assert.equal(store.read(), 'denied');

  // Readable but not writable storage (e.g. quota) must not bring the banner back.
  const readOnly = createConsentStore(() => ({
    getItem: () => null,
    setItem: () => {
      throw Error('QuotaExceededError');
    },
  }));
  readOnly.write('denied');
  assert.equal(readOnly.read(), 'denied');
});

test('the consent store follows storage changes made by other tabs', () => {
  const { saved, provider } = memoryStorage('granted');
  const store = createConsentStore(provider);
  assert.equal(store.read(), 'granted');
  assert.equal(store.write('denied'), true);
  assert.equal(store.sessionOnly, false);
  saved.set(ANALYTICS_CONSENT_KEY, 'granted');
  assert.equal(store.read(), 'granted');
  saved.delete(ANALYTICS_CONSENT_KEY);
  assert.equal(store.read(), null);
});

test('Clarity loads only after consent and is told about later changes', () => {
  assert.equal(analyticsAction(null), 'none');
  assert.equal(analyticsAction('denied'), 'none');
  assert.equal(analyticsAction('granted'), 'load');
  assert.equal(analyticsAction('granted', null), 'load');
  assert.equal(analyticsAction('granted', 'granted'), 'none');
  assert.equal(analyticsAction('denied', 'granted'), 'revoke');
  assert.equal(analyticsAction(null, 'granted'), 'revoke');
  assert.equal(analyticsAction('granted', 'denied'), 'grant');
  assert.equal(analyticsAction('denied', 'denied'), 'none');
  assert.equal(analyticsAction(null, 'denied'), 'none');
  assert.equal(analyticsAction('corrupt', null), 'none');
});

test('consent signals never grant ad storage', () => {
  assert.deepEqual(clarityConsentSignal('granted'), {
    ad_Storage: 'denied',
    analytics_Storage: 'granted',
  });
  for (const consent of ['denied', null])
    assert.deepEqual(clarityConsentSignal(consent), {
      ad_Storage: 'denied',
      analytics_Storage: 'denied',
    });
});

function fakePage() {
  const inserted = [];
  const existing = {
    parentNode: { insertBefore: (node, before) => inserted.push([node, before]) },
  };
  const doc = {
    createElement: (tag) => ({ tag }),
    getElementsByTagName: (tag) => (tag === 'script' ? [existing] : []),
    head: { appendChild: (node) => inserted.push([node, null]) },
  };
  return { win: {}, doc, inserted, existing };
}

test('the Clarity tag queues calls and loads the project script asynchronously', () => {
  assert.equal(clarityTagUrl(), 'https://www.clarity.ms/tag/zmdtnmucu9');
  const { win, doc, inserted, existing } = fakePage();
  const script = installClarity(win, doc);
  assert.equal(script.async, true);
  assert.equal(script.src, 'https://www.clarity.ms/tag/zmdtnmucu9');
  assert.deepEqual(inserted, [[script, existing]]);
  signalClarityConsent(win, 'granted');
  assert.deepEqual(
    win.clarity.q.map((args) => [...args]),
    [['consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' }]],
  );
  signalClarityConsent(win, 'denied');
  assert.deepEqual(
    win.clarity.q.slice(1).map((args) => [...args]),
    [
      ['consentv2', { ad_Storage: 'denied', analytics_Storage: 'denied' }],
      ['consent', false],
    ],
  );
});

test('the Clarity tag falls back to the head and keeps an existing queue', () => {
  const calls = [];
  const win = { clarity: (...args) => calls.push(args) };
  const appended = [];
  const doc = {
    createElement: () => ({}),
    getElementsByTagName: () => [],
    head: { appendChild: (node) => appended.push(node) },
  };
  const script = installClarity(win, doc);
  assert.deepEqual(appended, [script]);
  signalClarityConsent(win, 'granted');
  assert.deepEqual(calls, [['consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' }]]);
  assert.doesNotThrow(() => signalClarityConsent({}, 'denied'));
});
