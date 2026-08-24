/*
 * https://github.com/morethanwords/tweb
 * Copyright (C) 2019-2021 Eduard Kuzmenko
 * https://github.com/morethanwords/tweb/blob/master/LICENSE
 */
import classNames from '@helpers/string/classNames';
import appImManager from '@lib/appImManager';
import showTooltip from '@components/tooltip';
let current;
let isListenerSet = false;
/**
 * A toast docked just below the chat topbar (and floating pinned plates).
 *
 * Mounted on the .chat element (sibling to .topbar / .bubbles), NOT inside
 * .bubbles: .bubbles is a transformed z-index:1 stacking context that would
 * trap the toast below the topbar (z-index:2) and chat input. Docking is done
 * by the chat-toast class (see _chatToast.scss).
 *
 * Only one toast is shown at a time — showing a new one hides the previous.
 */
export default function showChatToast(options) {
    var _a, _b, _c, _d;
    current === null || current === void 0 ? void 0 : current.hide();
    if (!isListenerSet) {
        isListenerSet = true;
        appImManager.addEventListener('peer_changed', () => {
            if (current === null || current === void 0 ? void 0 : current.closeOnPeerChange) {
                current.hide();
            }
        });
    }
    (_a = options.title) === null || _a === void 0 ? void 0 : _a.classList.add('text-bold');
    const { close } = showTooltip({
        element: appImManager.chat.container,
        container: appImManager.chat.container,
        mountOn: appImManager.chat.container,
        relative: true,
        vertical: 'top',
        class: classNames('chat-toast', `chat-toast--${(_b = options.animation) !== null && _b !== void 0 ? _b : 'slide'}`, options.class),
        icon: options.icon,
        textElement: (_c = options.title) !== null && _c !== void 0 ? _c : options.textElement,
        subtitleElement: options.title && options.textElement,
        rightElement: options.rightElement,
        onClose: () => {
            var _a;
            if (current === entry) {
                current = undefined;
            }
            (_a = options.onHide) === null || _a === void 0 ? void 0 : _a.call(options);
        }
    });
    const entry = current = {
        hide: close,
        closeOnPeerChange: (_d = options.closeOnPeerChange) !== null && _d !== void 0 ? _d : true
    };
    if (options.duration) {
        setTimeout(close, options.duration);
    }
    return { hide: close };
}
