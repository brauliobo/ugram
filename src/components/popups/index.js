var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import ripple from '@components/ripple';
import animationIntersector from '@components/animationIntersector';
import appNavigationController from '@components/appNavigationController';
import { i18n, _i18n } from '@lib/langPack';
import findUpClassName from '@helpers/dom/findUpClassName';
import blurActiveElement from '@helpers/dom/blurActiveElement';
import ListenerSetter from '@helpers/listenerSetter';
import { attachClickEvent, simulateClickEvent } from '@helpers/dom/clickEvent';
import isSendShortcutPressed from '@helpers/dom/isSendShortcutPressed';
import cancelEvent from '@helpers/dom/cancelEvent';
import EventListenerBase from '@helpers/eventListenerBase';
import { addFullScreenListener, getFullScreenElement } from '@helpers/dom/fullScreen';
import { getOverlayRoot } from '@helpers/appWindow';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import overlayCounter from '@helpers/overlayCounter';
import Scrollable from '@components/scrollable';
import { getMiddleware } from '@helpers/middleware';
import ButtonIcon from '@components/buttonIcon';
import Icon from '@components/icon';
import toggleDisability from '@helpers/dom/toggleDisability';
import { render } from 'solid-js/web';
import MarkupTooltip from '@components/chat/markupTooltip';
const DEFAULT_APPEND_TO = document.body;
// Resolved lazily: a fullscreen element wins, otherwise the active app window's body (the tab, or the
// Document PiP window while the client is popped out).
const appendPopupTo = () => getFullScreenElement() || getOverlayRoot();
const onFullScreenChange = () => {
    PopupElement.reAppend();
};
addFullScreenListener(DEFAULT_APPEND_TO, onFullScreenChange);
class PopupElement extends EventListenerBase {
    constructor(className, options = {}) {
        super(false);
        this.element = document.createElement('div');
        this.container = document.createElement('div');
        this.header = document.createElement('div');
        this.title = document.createElement('div');
        this.hideWithCallback = (callback) => {
            this.addEventListener('closeAfterTimeout', callback);
            this.hide();
        };
        this.element.classList.add('popup');
        this.element.className = 'popup' + (className ? ' ' + className : '');
        this.element.setAttribute('role', 'dialog');
        this.element.setAttribute('aria-modal', 'true');
        this.container.classList.add('popup-container', 'z-depth-1');
        if (options.old) {
            this.element.classList.add('old');
        }
        if (overlayCounter.isDarkOverlayActive) {
            this.night = true;
            this.element.classList.add('night');
        }
        this.header.classList.add('popup-header');
        if (options.title) {
            this.title.classList.add('popup-title');
            if (typeof (options.title) === 'string') {
                _i18n(this.title, options.title);
            }
            else if (typeof (options.title) !== 'boolean') {
                this.title.append(options.title);
            }
            this.header.append(this.title);
        }
        this.isConfirmationNeededOnClose = options.isConfirmationNeededOnClose;
        this.middlewareHelper = getMiddleware();
        this.lateMiddlewareHelper = getMiddleware();
        this.listenerSetter = new ListenerSetter();
        this.managers = PopupElement.MANAGERS;
        this.confirmShortcutIsSendShortcut = options.confirmShortcutIsSendShortcut;
        if (options.closable) {
            this.btnClose = ButtonIcon('', { noRipple: true });
            this.btnClose.classList.add('popup-close');
            this.btnClose.setAttribute('aria-label', i18n('Close').textContent);
            // ripple(this.closeBtn);
            this.header.prepend(this.btnClose);
            if (options.onBackClick) {
                this.btnCloseAnimatedIcon = document.createElement('div');
                this.btnCloseAnimatedIcon.classList.add('animated-close-icon');
                this.btnClose.append(this.btnCloseAnimatedIcon);
            }
            else {
                this.btnClose.append(Icon('close'));
            }
            attachClickEvent(this.btnClose, () => {
                if (options.onBackClick && this.btnCloseAnimatedIcon.classList.contains('state-back')) {
                    if (options.onBackClick() !== false) {
                        this.btnCloseAnimatedIcon.classList.remove('state-back');
                    }
                }
                else {
                    this.hide();
                }
            }, { listenerSetter: this.listenerSetter });
        }
        this.withoutOverlay = options.withoutOverlay;
        if (this.withoutOverlay) {
            this.element.classList.add('no-overlay');
        }
        if (options.overlayClosable) {
            attachClickEvent(this.element, (e) => {
                if (findUpClassName(e.target, 'popup-container') || !e.target.isConnected) {
                    return;
                }
                this.hide();
            }, { listenerSetter: this.listenerSetter });
        }
        if (options.withConfirm) {
            this.btnConfirm = document.createElement('button');
            this.btnConfirm.classList.add('btn-primary', 'btn-color-primary');
            if (options.withConfirm !== true) {
                this.btnConfirm.append(i18n(options.withConfirm));
            }
            this.header.append(this.btnConfirm);
            // ripple(this.btnConfirm);
        }
        this.container.append(this.header);
        if (options.body) {
            this.body = document.createElement('div');
            this.body.classList.add('popup-body');
            this.container.append(this.body);
        }
        if (options.scrollable) {
            const scrollable = this.scrollable = new Scrollable(this.body);
            this.attachScrollableListeners();
            if (options.floatingHeader) {
                this.attachScrollableListeners(this.header);
                const background = document.createElement('div');
                background.classList.add('popup-header-background');
                this.header.prepend(background);
                this.header.classList.add('is-floating');
            }
            if (!this.body) {
                this.header.after(scrollable.container);
            }
        }
        if (options.footer) {
            this.footer = document.createElement('div');
            this.footer.classList.add('popup-footer');
            (this.body || this.container).append(this.footer);
            if (options.withFooterConfirm) {
                this.footer.append(this.btnConfirm);
            }
        }
        this.btnConfirmOnEnter = this.btnConfirm;
        this.setButtons(options.buttons);
        this.element.append(this.container);
        PopupElement.POPUPS.push(this);
    }
    setButtons(buttons) {
        this.buttons = buttons;
        if (this.buttonsEl) {
            this.buttonsEl.remove();
            this.buttonsEl = undefined;
        }
        if (!(buttons === null || buttons === void 0 ? void 0 : buttons.length)) {
            return;
        }
        const buttonsDiv = this.buttonsEl = document.createElement('div');
        buttonsDiv.classList.add('popup-buttons');
        const buttonsElements = buttons.map((b) => {
            const button = document.createElement('button');
            button.className = 'popup-button btn' + (b.isDanger ? ' danger' : ' primary');
            if (!b.noRipple) {
                ripple(button);
            }
            if (b.text) {
                button.append(b.text);
            }
            else if (b.langKey) {
                button.append(i18n(b.langKey, b.langArgs));
            }
            if (b.iconLeft || b.iconRight) {
                const i = Icon(b.iconLeft || b.iconRight, 'popup-button-icon', b.iconLeft ? 'left' : 'right');
                button.classList.add('with-icon');
                if (b.iconLeft)
                    button.prepend(i);
                else
                    button.append(i);
            }
            attachClickEvent(button, (e) => __awaiter(this, void 0, void 0, function* () {
                var _a;
                let result = (_a = b.callback) === null || _a === void 0 ? void 0 : _a.call(b, e);
                if (result !== undefined && result instanceof Promise) {
                    const toggle = toggleDisability([b.element], true);
                    try {
                        result = yield result;
                    }
                    catch (err) {
                        result = false;
                    }
                    if (result === false) {
                        toggle();
                    }
                }
                if (result === false) {
                    return;
                }
                this.hide();
            }), { listenerSetter: this.listenerSetter });
            return b.element = button;
        });
        if (!this.btnConfirmOnEnter && buttons.length === 2) {
            const button = buttons.find((button) => !button.isCancel);
            if (button) {
                this.btnConfirmOnEnter = button.element;
            }
        }
        if (buttons.length >= 3) {
            buttonsDiv.classList.add('is-vertical-layout');
        }
        buttonsDiv.append(...buttonsElements);
        this.container.append(buttonsDiv);
    }
    attachScrollableListeners(setClassOn) {
        return this.scrollable.attachBorderListeners(setClassOn);
    }
    onContentUpdate() {
        var _a, _b;
        (_b = (_a = this.scrollable) === null || _a === void 0 ? void 0 : _a.onAdditionalScroll) === null || _b === void 0 ? void 0 : _b.call(_a);
    }
    show(animate = true) {
        if (this.shown || this.destroyed) {
            return;
        }
        this.shown = true;
        this.navigationItem = {
            type: 'popup',
            onPop: () => {
                if (this.isConfirmationNeededOnClose) {
                    const result = this.isConfirmationNeededOnClose();
                    if (result) {
                        Promise.resolve(result).then(() => {
                            this.destroy();
                        });
                        return false;
                    }
                }
                return this.destroy();
            }
        };
        appNavigationController.pushItem(this.navigationItem);
        blurActiveElement(); // * hide mobile keyboard
        appendPopupTo().append(this.element);
        if (animate)
            void this.element.offsetWidth; // reflow
        this.element.classList.add('active');
        this.onContentUpdate();
        if (!this.withoutOverlay) {
            overlayCounter.isOverlayActive = true;
            animationIntersector.checkAnimations2(true);
        }
        // cannot add event instantly because keydown propagation will fire it
        // if(this.btnConfirmOnEnter) {
        setTimeout(() => {
            if (!this.element.classList.contains('active')) {
                return;
            }
            this.listenerSetter.add(document.body)('keydown', (e) => {
                if (!this.btnConfirmOnEnter ||
                    this.btnConfirmOnEnter.disabled ||
                    PopupElement.POPUPS[PopupElement.POPUPS.length - 1] !== this) {
                    return;
                }
                if (this.confirmShortcutIsSendShortcut ? isSendShortcutPressed(e) : e.key === 'Enter') {
                    simulateClickEvent(this.btnConfirmOnEnter);
                    cancelEvent(e);
                }
            });
        }, 0);
        // }
    }
    hide() {
        if (this.destroyed) {
            return;
        }
        if (!this.navigationItem) {
            this.destroy();
            return;
        }
        appNavigationController.backByItem(this.navigationItem);
    }
    forceHide() {
        return this.destroy();
    }
    destroy() {
        if (this.destroyed) {
            return;
        }
        this.destroyed = true;
        this.dispatchEvent('close');
        this.element.classList.add('hiding');
        this.element.classList.remove('active');
        this.listenerSetter.removeAll();
        this.middlewareHelper.destroy();
        MarkupTooltip.getInstance().hide();
        if (this.shown && !this.withoutOverlay) {
            overlayCounter.isOverlayActive = false;
        }
        appNavigationController.removeItem(this.navigationItem);
        this.navigationItem = undefined;
        indexOfAndSplice(PopupElement.POPUPS, this);
        // ! calm
        onFullScreenChange();
        setTimeout(() => {
            var _a;
            this.element.remove();
            this.dispatchEvent('closeAfterTimeout');
            this.cleanup();
            (_a = this.scrollable) === null || _a === void 0 ? void 0 : _a.destroy();
            this.lateMiddlewareHelper.destroy();
            if (this.shown && !this.withoutOverlay) {
                animationIntersector.checkAnimations2(false);
            }
        }, 250);
    }
    appendSolid(callback) {
        const div = document.createElement('div');
        (this.scrollable || this.body).prepend(div);
        const dispose = render(callback, div);
        this.addEventListener('closeAfterTimeout', dispose);
    }
    appendSolidBody(callback) {
        const dispose = render(callback, this.body);
        this.addEventListener('closeAfterTimeout', dispose);
    }
    static reAppend() {
        const target = appendPopupTo();
        this.POPUPS.forEach((popup) => {
            const { element, container } = popup;
            const parentElement = element.parentElement;
            if (parentElement && parentElement !== target && target !== container) {
                target.append(element);
            }
        });
    }
    static getPopups(popupConstructor) {
        return this.POPUPS.filter((element) => element instanceof popupConstructor);
    }
    static createPopup(ctor, ...args) {
        const popup = new ctor(...args);
        return popup;
    }
}
PopupElement.POPUPS = [];
export default PopupElement;
export const addCancelButton = (buttons) => {
    const button = buttons.find((b) => b.isCancel);
    if (!button) {
        buttons.push({
            langKey: 'Cancel',
            isCancel: true
        });
    }
    return buttons;
};
