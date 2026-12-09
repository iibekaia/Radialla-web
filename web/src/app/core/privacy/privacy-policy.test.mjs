import test from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGES } from '../localization/localization.mjs';
import { privacyPolicyPath } from './privacy-policy.mjs';

test('policy links use the shown language and stay under the app base on deep pages', () => {
  for (const { id } of LANGUAGES) {
    const path = privacyPolicyPath(id);
    assert.equal(path, `${id.toLowerCase()}/privacy/`);
    assert.equal(new URL(path, 'https://example.com/radialla/').pathname, `/radialla/${path}`);
  }
  assert.equal(privacyPolicyPath('unknown'), 'en/privacy/');
});
