/*
 * https://github.com/morethanwords/tweb
 * Copyright (C) 2019-2021 Eduard Kuzmenko
 * https://github.com/morethanwords/tweb/blob/master/LICENSE
 */
/**
 * The window whose viewport the app's layout should track. Normally the tab's own `window`; while the
 * client is popped out into a Document Picture-in-Picture window the whole app DOM lives in THAT
 * window, so every viewport-driven measurement (column widths, `--vh`, mediaSizes breakpoints) must
 * read its size instead — otherwise the moved app keeps sizing itself to the now-background tab.
 *
 * Single source of truth: `windowSize`, `mediaSizes`, `updateColumnWidths` and the `--vh` setter all
 * read `getAppWindow()` and re-subscribe via `onAppWindowChange`. When it equals `window` (no PiP)
 * everything behaves exactly as before — flipping it is the only thing PiP does to the metrics layer.
 */
let activeWindow = typeof window !== 'undefined' ? window : undefined;
const listeners = new Set();
const beforeListeners = new Set();
export function getAppWindow() {
    return activeWindow;
}
/**
 * The body where transient overlays (context menus, popups, tooltips, the media viewer) should mount.
 * It's the active app window's body — so an overlay opened while the client is popped out lands in the
 * Document PiP window instead of the now-background tab. The whole app lives in one window at a time,
 * so this single atomic target is all the overlay layer needs.
 */
export function getOverlayRoot() {
    return activeWindow.document.body;
}
export function setAppWindow(win) {
    const prev = activeWindow;
    if (!win || win === prev)
        return;
    // Fire BEFORE flipping the active window — while the app DOM is still in the old window at its old
    // size and nothing (mediaSizes, column widths) has reflowed yet. The chat uses this to snapshot its
    // true pre-move scroll position before the PiP move rewraps the bubbles.
    beforeListeners.forEach((listener) => {
        try {
            listener(win, prev);
        }
        catch (_a) { }
    });
    activeWindow = win;
    listeners.forEach((listener) => {
        try {
            listener(win, prev);
        }
        catch (_a) { }
    });
}
/** Subscribe to active-window changes. Callback gets `(newWindow, previousWindow)`. */
export function onAppWindowChange(cb) {
    listeners.add(cb);
    return () => listeners.delete(cb);
}
/**
 * Subscribe to the moment JUST BEFORE the active window changes — fired while the DOM is still in the
 * outgoing window at its current size, before any metric (mediaSizes / column widths / `--vh`) has
 * recomputed. Use it to capture pre-reflow state (e.g. scroll position). Callback gets `(next, prev)`.
 */
export function onBeforeAppWindowChange(cb) {
    beforeListeners.add(cb);
    return () => beforeListeners.delete(cb);
}
export function bindActiveWindowListener(getTarget, type, listener, options) {
    let target;
    const attach = (win) => {
        target = getTarget(win);
        target.addEventListener(type, listener, options);
    };
    const detach = () => target === null || target === void 0 ? void 0 : target.removeEventListener(type, listener, options);
    attach(activeWindow);
    const off = onAppWindowChange((win) => {
        detach();
        attach(win);
    });
    return () => {
        detach();
        off();
    };
}
