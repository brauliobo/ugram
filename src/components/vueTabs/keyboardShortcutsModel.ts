import type {StateSettings} from '@config/state';
import type {LangPackKey} from '@lib/langPack';

export type KeyboardShortcutCombo = readonly string[];

export type KeyboardShortcutRow = {
  id: string,
  action: LangPackKey,
  hint?: LangPackKey,
  kind: 'shortcut' | 'send' | 'newLine' | 'passcode',
  combos?: readonly KeyboardShortcutCombo[]
};

export type KeyboardShortcutSection = {
  id: string,
  name: LangPackKey,
  caption?: LangPackKey,
  rows: readonly KeyboardShortcutRow[]
};

const KEY_LABELS: Record<string, {mac: string, pc: string}> = {
  ctrl: {mac: '⌘', pc: 'Ctrl'},
  shift: {mac: '⇧', pc: 'Shift'},
  alt: {mac: '⌥', pc: 'Alt'},
  meta: {mac: '⌘', pc: 'Win'},
  enter: {mac: '↵', pc: 'Enter'},
  esc: {mac: 'Esc', pc: 'Esc'},
  space: {mac: 'Space', pc: 'Space'},
  up: {mac: '↑', pc: '↑'},
  down: {mac: '↓', pc: '↓'},
  left: {mac: '←', pc: '←'},
  right: {mac: '→', pc: '→'},
  plus: {mac: '+', pc: '+'},
  minus: {mac: '−', pc: '−'}
};

export const KEYBOARD_SHORTCUT_SECTIONS: readonly KeyboardShortcutSection[] = [
  {
    id: 'formatting',
    name: 'KeyboardShortcuts.Section.Formatting',
    caption: 'KeyboardShortcuts.Section.Formatting.Caption',
    rows: [
      {id: 'bold', action: 'KeyboardShortcuts.Action.Bold', kind: 'shortcut', combos: [['ctrl', 'B']]},
      {id: 'italic', action: 'KeyboardShortcuts.Action.Italic', kind: 'shortcut', combos: [['ctrl', 'I']]},
      {id: 'underline', action: 'KeyboardShortcuts.Action.Underline', kind: 'shortcut', combos: [['ctrl', 'U']]},
      {id: 'strikethrough', action: 'KeyboardShortcuts.Action.Strikethrough', kind: 'shortcut', combos: [['ctrl', 'S']]},
      {id: 'monospace', action: 'KeyboardShortcuts.Action.Monospace', kind: 'shortcut', combos: [['ctrl', 'M']]},
      {id: 'spoiler', action: 'KeyboardShortcuts.Action.Spoiler', kind: 'shortcut', combos: [['ctrl', 'P']]},
      {id: 'link', action: 'KeyboardShortcuts.Action.Link', kind: 'shortcut', combos: [['ctrl', 'K']]}
    ]
  },
  {
    id: 'messages',
    name: 'KeyboardShortcuts.Section.Messages',
    caption: 'KeyboardShortcuts.Section.Messages.Caption',
    rows: [
      {id: 'send', action: 'KeyboardShortcuts.Action.Send', kind: 'send'},
      {id: 'new-line', action: 'KeyboardShortcuts.Action.NewLine', kind: 'newLine'},
      {id: 'jump-to-input-start', action: 'KeyboardShortcuts.Action.JumpToInputStart', kind: 'shortcut', combos: [['ctrl', 'PageUp']]},
      {id: 'jump-to-input-end', action: 'KeyboardShortcuts.Action.JumpToInputEnd', kind: 'shortcut', combos: [['ctrl', 'PageDown']]}
    ]
  },
  {
    id: 'chat',
    name: 'KeyboardShortcuts.Section.Chat',
    rows: [
      {id: 'edit-last', action: 'KeyboardShortcuts.Action.EditLast', hint: 'KeyboardShortcuts.Hint.WhenInputEmpty', kind: 'shortcut', combos: [['up']]},
      {id: 'reply-to-previous', action: 'KeyboardShortcuts.Action.ReplyToPrevious', kind: 'shortcut', combos: [['ctrl', 'up']]},
      {id: 'next-chat', action: 'KeyboardShortcuts.Action.NextChat', kind: 'shortcut', combos: [['alt', 'down']]},
      {id: 'previous-chat', action: 'KeyboardShortcuts.Action.PreviousChat', kind: 'shortcut', combos: [['alt', 'up']]}
    ]
  },
  {
    id: 'navigation',
    name: 'KeyboardShortcuts.Section.Navigation',
    rows: [
      {id: 'open-search', action: 'KeyboardShortcuts.Action.OpenSearch', kind: 'shortcut', combos: [['ctrl', 'F']]},
      {id: 'saved-messages', action: 'KeyboardShortcuts.Action.SavedMessages', kind: 'shortcut', combos: [['ctrl', '0']]},
      {id: 'close-popup', action: 'KeyboardShortcuts.Action.ClosePopup', kind: 'shortcut', combos: [['esc']]}
    ]
  },
  {
    id: 'media-viewer',
    name: 'KeyboardShortcuts.Section.MediaViewer',
    rows: [
      {id: 'next-media', action: 'KeyboardShortcuts.Action.NextMedia', kind: 'shortcut', combos: [['right']]},
      {id: 'previous-media', action: 'KeyboardShortcuts.Action.PreviousMedia', kind: 'shortcut', combos: [['left']]},
      {id: 'zoom-in', action: 'KeyboardShortcuts.Action.ZoomIn', kind: 'shortcut', combos: [['ctrl', 'plus']]},
      {id: 'zoom-out', action: 'KeyboardShortcuts.Action.ZoomOut', kind: 'shortcut', combos: [['ctrl', 'minus']]}
    ]
  },
  {
    id: 'stories',
    name: 'KeyboardShortcuts.Section.Stories',
    rows: [
      {id: 'next-story', action: 'KeyboardShortcuts.Action.NextStory', kind: 'shortcut', combos: [['right']]},
      {id: 'previous-story', action: 'KeyboardShortcuts.Action.PreviousStory', kind: 'shortcut', combos: [['left']]},
      {id: 'play-pause-story', action: 'KeyboardShortcuts.Action.PlayPauseStory', kind: 'shortcut', combos: [['space']]},
      {id: 'close-stories', action: 'KeyboardShortcuts.Action.CloseStories', kind: 'shortcut', combos: [['down']]}
    ]
  },
  {
    id: 'media-editor',
    name: 'KeyboardShortcuts.Section.MediaEditor',
    rows: [
      {id: 'undo', action: 'KeyboardShortcuts.Action.Undo', kind: 'shortcut', combos: [['ctrl', 'Z']]},
      {id: 'redo', action: 'KeyboardShortcuts.Action.Redo', kind: 'shortcut', combos: [['ctrl', 'shift', 'Z'], ['ctrl', 'Y']]}
    ]
  },
  {
    id: 'other',
    name: 'KeyboardShortcuts.Section.Other',
    rows: [
      {id: 'lock-passcode', action: 'KeyboardShortcuts.Action.LockPasscode', hint: 'KeyboardShortcuts.Hint.LockPasscodeNotSet', kind: 'passcode'}
    ]
  }
] as const;

export function labelForKey(key: string, isApple: boolean): string {
  const lower = key.toLowerCase();
  const lookup = KEY_LABELS[lower];
  if(lookup) return isApple ? lookup.mac : lookup.pc;
  return key.length === 1 ? key.toUpperCase() : key;
}

export function formatShortcutCombo(combo: KeyboardShortcutCombo, isApple: boolean): string {
  return combo.map((key) => labelForKey(key, isApple)).join(' + ');
}

export function getNewLineKeys(sendShortcut: StateSettings['sendShortcut']): KeyboardShortcutCombo {
  return sendShortcut === 'ctrlEnter' ? ['enter'] : ['shift', 'enter'];
}

export function getPasscodeLockKeys(
  passcode: Pick<StateSettings['passcode'], 'enabled' | 'lockShortcutEnabled' | 'lockShortcut'> | undefined
): KeyboardShortcutCombo | undefined {
  if(!passcode?.enabled || !passcode.lockShortcutEnabled || !passcode.lockShortcut.length) return undefined;
  return [...passcode.lockShortcut, 'L'];
}
