/*
 * https://github.com/morethanwords/tweb
 * Copyright (C) 2019-2021 Eduard Kuzmenko
 * https://github.com/morethanwords/tweb/blob/master/LICENSE
 */
// * keys that move the caret but never emit an `input` event
const CARET_MOVE_KEYS = new Set([
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    'Home',
    'End',
    'PageUp',
    'PageDown'
]);
// * single-char content keys handled here for completeness; the length-based
// * branch below already covers every printable character (e.key is the char)
const CONTENT_EDIT_KEYS = new Set([
    'Backspace',
    'Delete',
    'Enter'
]);
export default function classifyInputKeyup(e) {
    const key = e.key;
    // * caret-navigation keys move the caret WITHOUT firing an `input` event, so keyup is the
    // * only chance to re-check autocomplete — and this holds even with a modifier held: Cmd+←/→
    // * (macOS line start/end), Option+←/→ and Ctrl+←/→ (word jump) are caret moves, not text
    // * entry. So this MUST be checked before the modifier-combo guard below.
    if (CARET_MOVE_KEYS.has(key)) {
        return 'caret-move';
    }
    // * a modifier combo (Ctrl/Meta/Alt held) is a shortcut, not text entry; markdown
    // * shortcuts are applied in keydown and emit their own input event when they change
    // * content, so keyup has nothing extra to do
    if (e.ctrlKey || e.metaKey || e.altKey) {
        return 'skip';
    }
    // * printable characters report a single-codepoint e.key (e.g. 'a', '本', ':') — these
    // * always fire an `input` event, so the input handler already covered them
    if (key && Array.from(key).length === 1) {
        return 'content-handled';
    }
    if (CONTENT_EDIT_KEYS.has(key)) {
        return 'content-handled';
    }
    // * everything else (Shift, Control, Alt, Meta, CapsLock, Tab, Escape, F-keys,
    // * Dead, Process/IME composition keys, ...) changes neither content nor caret
    return 'skip';
}
