/** Pure keyboard shortcut decisions for the player. DOM targets are duck-typed. */

const KEY_ACTIONS = {
  ' ': 'toggle',
  Spacebar: 'toggle',
  k: 'toggle',
  ArrowRight: 'next',
  n: 'next',
  ArrowLeft: 'previous',
  p: 'previous',
  m: 'mute',
};

const EDITABLE = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])';
const IGNORED_ZONE =
  'ng-select, [role="combobox"], [role="listbox"], dialog, [popover], .leaflet-container';
const NATIVELY_ACTIVATABLE =
  'button, a[href], summary, [role="button"], [role="link"], [role="checkbox"], [role="switch"], [role="tab"], [role="menuitem"]';
const SCROLL_AREA = '.station-scroll';

function normalizeKey(key) {
  if (typeof key !== 'string') return null;
  return key.length === 1 ? key.toLowerCase() : key;
}

/** Element.closest that tolerates non-element targets (text nodes, window, null). */
function closestOf(target, selector) {
  try {
    const element =
      typeof target?.closest === 'function' ? target : (target?.parentElement ?? null);
    return typeof element?.closest === 'function' ? element.closest(selector) : null;
  } catch {
    return null;
  }
}

function isEditable(target) {
  if (target?.isContentEditable === true) return true;
  return !!closestOf(target, EDITABLE);
}

/**
 * Returns 'toggle' | 'next' | 'previous' | 'mute' for a handled shortcut, or null.
 * options.canSkip is false when fewer than two stations are visible.
 */
export function shortcutAction(event, { canSkip = true } = {}) {
  if (!event) return null;
  const action = KEY_ACTIONS[normalizeKey(event.key)];
  if (!action) return null;
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  if (event.defaultPrevented || event.isComposing) return null;

  const skipping = action === 'next' || action === 'previous';
  if (event.repeat && !skipping) return null;
  if (skipping && !canSkip) return null;

  const target = event.target ?? null;
  if (closestOf(target, IGNORED_ZONE)) return null;
  if (isEditable(target)) return null;
  if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && closestOf(target, SCROLL_AREA)) {
    return null;
  }
  // Space already activates focused buttons and links; toggling as well would double-fire.
  const isSpace = event.key === ' ' || event.key === 'Spacebar';
  if (isSpace && closestOf(target, NATIVELY_ACTIVATABLE)) return null;
  return action;
}
