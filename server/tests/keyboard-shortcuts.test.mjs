import test from 'node:test';
import assert from 'node:assert/strict';
import { shortcutAction } from '../../web/src/app/features/player/keyboard-shortcuts.mjs';

/** Fake DOM target: closest() matches when the selector mentions one of the keywords. */
function target(...keywords) {
  return {
    closest(selector) {
      return keywords.some((keyword) => selector.includes(keyword)) ? this : null;
    },
  };
}

const plain = {};
const key = (value, extra = {}) => ({ key: value, target: plain, ...extra });

test('maps play, skip and mute keys case-insensitively', () => {
  assert.equal(shortcutAction(key(' ')), 'toggle');
  assert.equal(shortcutAction(key('Spacebar')), 'toggle');
  assert.equal(shortcutAction(key('k')), 'toggle');
  assert.equal(shortcutAction(key('K')), 'toggle');
  assert.equal(shortcutAction(key('ArrowRight')), 'next');
  assert.equal(shortcutAction(key('n')), 'next');
  assert.equal(shortcutAction(key('N')), 'next');
  assert.equal(shortcutAction(key('ArrowLeft')), 'previous');
  assert.equal(shortcutAction(key('p')), 'previous');
  assert.equal(shortcutAction(key('P')), 'previous');
  assert.equal(shortcutAction(key('m')), 'mute');
  assert.equal(shortcutAction(key('M')), 'mute');
});

test('ignores unrelated keys and missing events', () => {
  assert.equal(shortcutAction(key('x')), null);
  assert.equal(shortcutAction(key('Enter')), null);
  assert.equal(shortcutAction(key('ArrowUp')), null);
  assert.equal(shortcutAction(key('Shift')), null);
  assert.equal(shortcutAction(null), null);
  assert.equal(shortcutAction(undefined), null);
  assert.equal(shortcutAction({}), null);
});

test('ignores events with Ctrl, Meta or Alt held', () => {
  for (const modifier of ['ctrlKey', 'metaKey', 'altKey']) {
    assert.equal(shortcutAction(key('k', { [modifier]: true })), null, modifier);
    assert.equal(shortcutAction(key('ArrowRight', { [modifier]: true })), null, modifier);
  }
});

test('ignores events already handled or during IME composition', () => {
  assert.equal(shortcutAction(key('k', { defaultPrevented: true })), null);
  assert.equal(shortcutAction(key('n', { defaultPrevented: true })), null);
  assert.equal(shortcutAction(key(' ', { isComposing: true })), null);
  assert.equal(shortcutAction(key('m', { isComposing: true })), null);
});

test('repeat is ignored for play/pause and mute but not for skipping', () => {
  assert.equal(shortcutAction(key(' ', { repeat: true })), null);
  assert.equal(shortcutAction(key('k', { repeat: true })), null);
  assert.equal(shortcutAction(key('m', { repeat: true })), null);
  assert.equal(shortcutAction(key('ArrowRight', { repeat: true })), 'next');
  assert.equal(shortcutAction(key('p', { repeat: true })), 'previous');
});

test('ignores editable targets', () => {
  for (const keyword of ['input', 'textarea', 'select']) {
    assert.equal(shortcutAction(key('k', { target: target(keyword) })), null, keyword);
    assert.equal(shortcutAction(key(' ', { target: target(keyword) })), null, keyword);
    assert.equal(shortcutAction(key('ArrowRight', { target: target(keyword) })), null, keyword);
  }
  assert.equal(
    shortcutAction({ key: 'm', target: { isContentEditable: true, closest: () => null } }),
    null,
  );
  assert.equal(
    shortcutAction(key('m', { target: target('[contenteditable]') })),
    null,
    'contenteditable',
  );
});

test('ignores ng-select, combobox, listbox, dialog, popover and Leaflet map targets', () => {
  for (const keyword of [
    'ng-select',
    '[role="combobox"]',
    '[role="listbox"]',
    'dialog',
    '[popover]',
    '.leaflet-container',
  ]) {
    const inside = target(keyword);
    assert.equal(shortcutAction(key('ArrowLeft', { target: inside })), null, keyword);
    assert.equal(shortcutAction(key('k', { target: inside })), null, keyword);
    assert.equal(shortcutAction(key('n', { target: inside })), null, keyword);
  }
});

test('arrow keys are ignored inside the station scroll area, letters still work', () => {
  const scroll = target('.station-scroll');
  assert.equal(shortcutAction(key('ArrowRight', { target: scroll })), null);
  assert.equal(shortcutAction(key('ArrowLeft', { target: scroll })), null);
  assert.equal(shortcutAction(key('n', { target: scroll })), 'next');
  assert.equal(shortcutAction(key('k', { target: scroll })), 'toggle');
});

test('Space is left to natively activatable elements, other keys are not', () => {
  for (const keyword of ['button', 'a[href]', 'summary', '[role="button"]', '[role="link"]']) {
    assert.equal(shortcutAction(key(' ', { target: target(keyword) })), null, keyword);
    assert.equal(shortcutAction(key('Spacebar', { target: target(keyword) })), null, keyword);
  }
  assert.equal(shortcutAction(key('k', { target: target('button') })), 'toggle');
  assert.equal(shortcutAction(key('m', { target: target('button') })), 'mute');
  assert.equal(shortcutAction(key('ArrowRight', { target: target('button') })), 'next');
});

test('next and previous need at least two visible stations', () => {
  assert.equal(shortcutAction(key('n'), { canSkip: false }), null);
  assert.equal(shortcutAction(key('ArrowLeft'), { canSkip: false }), null);
  assert.equal(shortcutAction(key('n'), { canSkip: true }), 'next');
  assert.equal(shortcutAction(key('k'), { canSkip: false }), 'toggle');
  assert.equal(shortcutAction(key('m'), { canSkip: false }), 'mute');
});

test('safe with non-element targets', () => {
  assert.equal(shortcutAction(key('k', { target: null })), 'toggle');
  assert.equal(shortcutAction(key('k', { target: undefined })), 'toggle');
  assert.equal(shortcutAction(key('k', { target: 'text' })), 'toggle');
  // A text node has no closest() but exposes its parent element.
  const parent = target('input');
  assert.equal(shortcutAction(key('k', { target: { parentElement: parent } })), null);
  const throwing = {
    closest() {
      throw new Error('detached');
    },
  };
  assert.equal(shortcutAction(key('k', { target: throwing })), 'toggle');
});

test('plain page targets without matches are handled', () => {
  assert.equal(shortcutAction(key(' ', { target: target('section') })), 'toggle');
});
