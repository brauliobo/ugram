var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { attachClickEvent } from '@helpers/dom/clickEvent';
import { getAppWindow } from '@helpers/appWindow';
import findUpAsChild from '@helpers/dom/findUpAsChild';
import EventListenerBase from '@helpers/eventListenerBase';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import safeAssign from '@helpers/object/safeAssign';
import appNavigationController from '@components/appNavigationController';
import findUpClassName from '@helpers/dom/findUpClassName';
import liteMode from '@helpers/liteMode';
const KEEP_OPEN = false;
const TOGGLE_TIMEOUT = 200;
const ANIMATION_DURATION = 200;
export default class DropdownHover extends EventListenerBase {
    constructor(options) {
        super(false);
        this.onButtonClick = (button, e) => {
            const type = 'click';
            const ignore = !this.ignoreMouseOut.has(type);
            if (ignore && !this.ignoreMouseOut.size) {
                button && this.ignoreButtons.add(button);
                setTimeout(() => {
                    // Click-outside-to-close on the active window — the dropdown opens in whichever window the app
                    // is in (the tab, or the Document PiP window), so a main-`window` listener never sees the
                    // outside click there and the panel won't dismiss. Same `w` for add + detach so they match.
                    const w = getAppWindow();
                    if (this.suppressOutClick) {
                        const options = { capture: true };
                        w.addEventListener('mousedown', this.onMouseDownOut, options);
                        w.addEventListener('click', this.onClickOut, options);
                        this.detachClickEvent = () => {
                            w.removeEventListener('mousedown', this.onMouseDownOut, options);
                            w.removeEventListener('click', this.onClickOut, options);
                        };
                    }
                    else {
                        this.detachClickEvent = attachClickEvent(w, this.onClickOut, { capture: true });
                    }
                }, 0);
            }
            this.setIgnoreMouseOut(type, ignore);
            this.toggle(ignore);
        };
        this.onClickOut = (e) => {
            const target = e.target;
            if (e.isTrusted && this.isOutClickTarget(target)) {
                if (this.suppressOutClick) {
                    e.stopImmediatePropagation();
                    e.preventDefault();
                }
                this.toggle(false);
            }
        };
        // swallow the mousedown that precedes the out-click, otherwise handlers that
        // act on mousedown (e.g. the chat list opening a peer) fire before we close
        this.onMouseDownOut = (e) => {
            const target = e.target;
            if (e.isTrusted && this.isOutClickTarget(target)) {
                e.stopImmediatePropagation();
                e.preventDefault();
            }
        };
        this.onMouseOut = (e) => {
            if (KEEP_OPEN || !this.isActive())
                return;
            this.clearTimeout('toggle');
            if (this.ignoreMouseOut.size) {
                return;
            }
            const toElement = e.toElement;
            if (toElement && findUpAsChild(toElement, this.element)) {
                return;
            }
            this.setTimeout('toggle', () => {
                this.toggle(false);
            }, TOGGLE_TIMEOUT);
        };
        this.toggle = (enable) => __awaiter(this, void 0, void 0, function* () {
            var _a;
            // if(!this.element) return;
            const willBeActive = (!!this.element.style.display && enable === undefined) || enable;
            if (this.init) {
                if (willBeActive) {
                    this.init();
                    this.init = null;
                }
                else {
                    return;
                }
            }
            if (willBeActive === this.isActive()) {
                return;
            }
            const delay = IS_TOUCH_SUPPORTED || !liteMode.isAvailable('animations') ? 0 : ANIMATION_DURATION;
            if ((this.element.style.display && enable === undefined) || enable) {
                const res = this.dispatchResultableEvent('open');
                yield Promise.all(res);
                this.element.style.display = '';
                void this.element.offsetLeft; // reflow
                this.element.classList.add('active');
                this.dispatchEvent('openAfterLayout');
                appNavigationController.pushItem(this.navigationItem = {
                    type: 'dropdown',
                    onPop: () => {
                        this.toggle(false);
                    }
                });
                this.clearTimeout('toggle');
                this.setTimeout('done', () => {
                    this.forceClose = false;
                    this.dispatchEvent('opened');
                }, delay);
                // ! can't use together with resizeObserver
                /* if(isTouchSupported) {
                  const height = this.element.scrollHeight + appImManager.chat.input.inputContainer.scrollHeight - 10;
                  console.log('[ESG]: toggle: enable height', height);
                  appImManager.chat.bubbles.scrollable.scrollTop += height;
                } */
                /* if(touchSupport) {
                  this.restoreScroll();
                } */
            }
            else {
                this.dispatchEvent('close');
                this.ignoreMouseOut.clear();
                this.ignoreButtons.clear();
                this.element.classList.remove('active');
                appNavigationController.removeItem(this.navigationItem);
                (_a = this.detachClickEvent) === null || _a === void 0 ? void 0 : _a.call(this);
                this.detachClickEvent = undefined;
                this.clearTimeout('toggle');
                this.setTimeout('done', () => {
                    this.element.style.display = 'none';
                    this.forceClose = false;
                    this.dispatchEvent('closed');
                }, delay);
                /* if(isTouchSupported) {
                  const scrollHeight = this.container.scrollHeight;
                  if(scrollHeight) {
                    const height = this.container.scrollHeight + appImManager.chat.input.inputContainer.scrollHeight - 10;
                    appImManager.chat.bubbles.scrollable.scrollTop -= height;
                  }
                } */
                /* if(touchSupport) {
                  this.restoreScroll();
                } */
            }
            // animationIntersector.checkAnimations(false, EMOTICONSSTICKERGROUP);
        });
        safeAssign(this, options);
        this.forceClose = false;
        this.inited = false;
        this.ignoreMouseOut = new Set();
        this.ignoreButtons = new Set();
        this.timeouts = {};
    }
    attachButtonListener(button, listenerSetter) {
        let firstTime = true;
        if (IS_TOUCH_SUPPORTED) {
            attachClickEvent(button, () => {
                if (firstTime) {
                    firstTime = false;
                    this.toggle(true);
                }
                else {
                    this.toggle();
                }
            }, { listenerSetter });
        }
        else {
            listenerSetter.add(button)('mouseover', (e) => {
                if (firstTime) {
                    listenerSetter.add(button)('mouseout', (e) => {
                        this.clearTimeout('toggle');
                        this.onMouseOut(e);
                    });
                    firstTime = false;
                }
                this.setTimeout('toggle', () => {
                    this.toggle(true);
                }, TOGGLE_TIMEOUT);
            });
            attachClickEvent(button, this.onButtonClick.bind(this, button), { listenerSetter });
        }
    }
    isOutClickTarget(target) {
        return !findUpAsChild(target, this.element) &&
            !Array.from(this.ignoreButtons).some((button) => findUpAsChild(target, button) || target === button) &&
            this.ignoreMouseOut.size <= 1 &&
            (!this.ignoreOutClickClassName || !findUpClassName(target, this.ignoreOutClickClassName));
    }
    clearTimeout(type) {
        if (this.timeouts[type] !== undefined) {
            clearTimeout(this.timeouts[type]);
            delete this.timeouts[type];
        }
    }
    setTimeout(type, cb, timeout) {
        this.clearTimeout(type);
        this.timeouts[type] = window.setTimeout(() => {
            this.clearTimeout(type);
            cb();
        }, timeout);
    }
    init() {
        if (!IS_TOUCH_SUPPORTED) {
            this.element.onmouseout = this.onMouseOut;
            this.element.onmouseover = (e) => {
                if (this.forceClose) {
                    return;
                }
                // console.log('onmouseover element');
                this.clearTimeout('toggle');
            };
        }
    }
    isActive() {
        return this.element.classList.contains('active');
    }
    /**
     * The `active` class comes off when the closing animation starts, but the panel stays on
     * screen until it ends — anything that must not be seen happening has to wait for `closed`.
     */
    isDisplayed() {
        return this.element.style.display !== 'none';
    }
    setIgnoreMouseOut(type, ignore) {
        ignore ? this.ignoreMouseOut.add(type) : this.ignoreMouseOut.delete(type);
    }
}
