export type ShortcutAction = 'toggle' | 'next' | 'previous' | 'mute';

export interface ShortcutEventLike {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  repeat?: boolean;
  isComposing?: boolean;
  defaultPrevented?: boolean;
  target?: unknown;
}

export function shortcutAction(
  event: ShortcutEventLike | null | undefined,
  options?: { canSkip?: boolean },
): ShortcutAction | null;
