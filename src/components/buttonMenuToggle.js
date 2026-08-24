var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import contextMenuController from '@helpers/contextMenuController';
import cancelEvent from '@helpers/dom/cancelEvent';
import { CLICK_EVENT_NAME, hasMouseMovedSinceDown } from '@helpers/dom/clickEvent';
import ListenerSetter from '@helpers/listenerSetter';
import ButtonIcon from '@components/buttonIcon';
import ButtonMenu from '@components/buttonMenu';
import filterAsync from '@helpers/array/filterAsync';
import { doubleRaf } from '@helpers/schedulers';
import callbackify from '@helpers/callbackify';
import { positionMenuTrigger } from '@helpers/positionMenu';
import { getOverlayRoot } from '@helpers/appWindow';
import { getFullScreenElement } from '@helpers/dom/fullScreen';
// TODO: refactor for attachClickEvent, because if move finger after touchstart, it will start anyway
export function ButtonMenuToggleHandler({ el, onOpen, options, onClose }) {
    const add = (options === null || options === void 0 ? void 0 : options.listenerSetter) ? options.listenerSetter.add(el) : el.addEventListener.bind(el);
    add(CLICK_EVENT_NAME, (e) => {
        if (!el.classList.contains('btn-menu-toggle') || hasMouseMovedSinceDown(e))
            return false;
        cancelEvent(e);
        if (el.classList.contains('menu-open')) {
            if (e.target && e.target.classList.contains('btn-menu')) {
                return;
            }
            contextMenuController.close();
        }
        else {
            const result = onOpen === null || onOpen === void 0 ? void 0 : onOpen(e);
            const open = (element) => {
                const openedMenu = element !== null && element !== void 0 ? element : el.querySelector('.btn-menu');
                if (!openedMenu) {
                    return;
                }
                contextMenuController.openBtnMenu(openedMenu, onClose, el);
            };
            callbackify(result, open);
        }
    });
}
export function filterButtonMenuItems(buttons) {
    return filterAsync(buttons, (button) => { var _a; return (button === null || button === void 0 ? void 0 : button.verify) ? (_a = button.verify()) !== null && _a !== void 0 ? _a : false : true; });
}
/**
 * A menu whose every item fails its verify has nothing to open, so hide its trigger.
 * Returns a function to call whenever something the verifies depend on has changed.
 */
export function createButtonMenuVisibility(button, buttons, hide) {
    let changeId = 0;
    return () => {
        const id = ++changeId;
        void filterButtonMenuItems(buttons).then((items) => {
            var _a;
            if (id === changeId) {
                button.classList.toggle('hide', ((_a = hide === null || hide === void 0 ? void 0 : hide()) !== null && _a !== void 0 ? _a : false) || !items.length);
            }
        });
    };
}
export default function ButtonMenuToggle({ buttonOptions, listenerSetter: attachListenerSetter, container, direction, buttons, onOpenBefore, onOpen, onClose, onCloseAfter, noIcon, icon = 'more', appendTo, positionPadding }) {
    if (buttonOptions) {
        buttonOptions.asDiv = true;
    }
    const button = container !== null && container !== void 0 ? container : ButtonIcon(noIcon ? undefined : icon, buttonOptions);
    const autoPosition = !appendTo;
    button.classList.add('btn-menu-toggle');
    const listenerSetter = new ListenerSetter();
    const clearCloseTimeout = () => {
        clearTimeout(closeTimeout);
        closeTimeout = undefined;
    };
    // * fix translation by deleting text elements on close
    const canDeleteTextElementsOnClose = buttons.filter((button) => !button.textElement);
    const previousButtons = buttons.slice();
    let element, closeTimeout, tempId = 0;
    ButtonMenuToggleHandler({
        el: button,
        onOpen: (e) => __awaiter(this, void 0, void 0, function* () {
            const _tempId = ++tempId;
            yield (onOpenBefore === null || onOpenBefore === void 0 ? void 0 : onOpenBefore(e));
            if (_tempId !== tempId)
                return;
            if (closeTimeout) {
                clearCloseTimeout();
                if (element === null || element === void 0 ? void 0 : element.isConnected) {
                    return element;
                }
            }
            const filteredButtons = yield filterButtonMenuItems(buttons);
            if (_tempId !== tempId)
                return;
            if (!filteredButtons.length) {
                return;
            }
            const newButtons = filteredButtons.slice().filter((button) => !previousButtons.includes(button));
            previousButtons.push(...newButtons);
            canDeleteTextElementsOnClose.push(...newButtons.filter((button) => !button.textElement));
            const _element = element = yield ButtonMenu({
                buttons: filteredButtons,
                listenerSetter
            });
            if (_tempId !== tempId)
                return;
            _element.classList.add(direction);
            if (direction === 'bottom-center') {
                _element.style.setProperty('--parent-half-width', ((container !== null && container !== void 0 ? container : button).clientWidth / 2) + 'px');
            }
            yield (onOpen === null || onOpen === void 0 ? void 0 : onOpen(e, _element));
            if (_tempId !== tempId)
                return;
            // Resolve the mount lazily so a menu opened while the client is popped out lands in the active
            // window's body (the Document PiP window), not the background tab. While an element is fullscreen
            // the browser paints ONLY the fullscreen subtree (its top layer), so a menu mounted on document.body
            // would be invisible — mount it inside the fullscreen element when the trigger lives there (e.g. the
            // video player's playback-rate / quality / live menus).
            const fullScreenElement = getFullScreenElement();
            const mountTarget = appendTo !== null && appendTo !== void 0 ? appendTo : ((fullScreenElement === null || fullScreenElement === void 0 ? void 0 : fullScreenElement.contains(button)) ? fullScreenElement : getOverlayRoot());
            mountTarget.append(_element);
            if (autoPosition) {
                positionMenuTrigger(button, _element, direction, positionPadding !== null && positionPadding !== void 0 ? positionPadding : { top: 8, bottom: 8 });
            }
            yield doubleRaf();
            if (_tempId !== tempId) {
                _element.remove();
            }
            return _element;
        }),
        options: {
            listenerSetter: attachListenerSetter
        },
        onClose: () => {
            ++tempId;
            clearCloseTimeout();
            onClose === null || onClose === void 0 ? void 0 : onClose();
            closeTimeout = window.setTimeout(() => {
                onCloseAfter === null || onCloseAfter === void 0 ? void 0 : onCloseAfter();
                closeTimeout = undefined;
                listenerSetter.removeAll();
                buttons.forEach((button) => {
                    var _a;
                    try {
                        (_a = button.dispose) === null || _a === void 0 ? void 0 : _a.call(button);
                    }
                    catch (_b) { }
                    button.element = undefined;
                });
                canDeleteTextElementsOnClose.forEach((button) => delete button.textElement);
                element.remove();
            }, 300);
        }
    });
    return button;
}
