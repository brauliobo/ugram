import appNavigationController from '@components/appNavigationController';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import { IS_MOBILE_SAFARI } from '@environment/userAgent';
import cancelEvent from '@helpers/dom/cancelEvent';
import { CLICK_EVENT_NAME, hasMouseMovedSinceDown } from '@helpers/dom/clickEvent';
import findUpAsChild from '@helpers/dom/findUpAsChild';
import EventListenerBase from '@helpers/eventListenerBase';
import { getOverlayRoot } from '@helpers/appWindow';
export default class OverlayClickHandler extends EventListenerBase {
    constructor(navigationType, withOverlay) {
        super(false);
        this.navigationType = navigationType;
        this.withOverlay = withOverlay;
        // The realm (document/window) the currently-open menu lives in. Defaults to the main realm and is
        // re-derived from the opened element's `ownerDocument` in `open()` — so a menu opened while the
        // client is popped out attaches its close listeners to the Document PiP window, not the tab.
        this.realmDocument = document;
        this.realmWindow = window;
        this.onClick = (e) => {
            var _a;
            if (hasMouseMovedSinceDown(e)) {
                return;
            }
            if (this.element) {
                const isRoot = this.element === this.element.ownerDocument.body;
                if (!isRoot && findUpAsChild(e.target, this.element)) {
                    return;
                }
            }
            if ((_a = this.listenerOptions) === null || _a === void 0 ? void 0 : _a.capture) {
                cancelEvent(e);
            }
            this.close(e);
        };
        this.listenerOptions = withOverlay ? {} : { capture: true };
    }
    close(e) {
        var _a;
        if (this.element) {
            (_a = this.overlay) === null || _a === void 0 ? void 0 : _a.remove();
            this.element = undefined;
            this.dispatchEvent('toggle', false);
        }
        if (!IS_TOUCH_SUPPORTED) {
            // window.removeEventListener('keydown', onKeyDown, {capture: true});
            this.realmWindow.removeEventListener('contextmenu', this.onClick, this.listenerOptions);
        }
        this.realmDocument.removeEventListener(CLICK_EVENT_NAME, this.onClick, this.listenerOptions);
        if (!IS_MOBILE_SAFARI && this.navigationType) {
            appNavigationController.removeByType(this.navigationType);
        }
    }
    open(element = getOverlayRoot()) {
        this.close();
        const doc = this.realmDocument = element.ownerDocument || document;
        const win = this.realmWindow = doc.defaultView || window;
        if (!IS_MOBILE_SAFARI && this.navigationType) {
            appNavigationController.pushItem({
                type: this.navigationType,
                onPop: (canAnimate) => {
                    this.close();
                }
            });
        }
        this.element = element;
        // Recreate the overlay when the realm changes — a node created in one document can't be reused
        // across windows.
        if ((!this.overlay || this.overlay.ownerDocument !== doc) && this.withOverlay) {
            this.overlay = doc.createElement('div');
            this.overlay.classList.add('btn-menu-overlay');
            // ! because this event must be canceled, and can't cancel on menu click (below)
            this.overlay.addEventListener(CLICK_EVENT_NAME, (e) => {
                cancelEvent(e);
                this.onClick(e);
            });
        }
        const isRoot = this.element === doc.body;
        if (this.overlay) {
            if (isRoot) {
                this.element.append(this.overlay);
            }
            else {
                this.element.parentElement.insertBefore(this.overlay, this.element);
            }
        }
        // document.body.classList.add('disable-hover');
        if (!IS_TOUCH_SUPPORTED) {
            // window.addEventListener('keydown', onKeyDown, {capture: true});
            win.addEventListener('contextmenu', this.onClick, Object.assign(Object.assign({}, this.listenerOptions), { once: true }));
        }
        /* // ! because this event must be canceled, and can't cancel on menu click (below)
        overlay.addEventListener(CLICK_EVENT_NAME, (e) => {
          cancelEvent(e);
          onClick(e);
        }); */
        // ! safari iOS doesn't handle window click event on overlay, idk why
        doc.addEventListener(CLICK_EVENT_NAME, this.onClick, this.listenerOptions);
        this.dispatchEvent('toggle', true);
    }
}
