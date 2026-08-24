var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import ButtonMenu from '@components/buttonMenu';
import filterAsync from '@helpers/array/filterAsync';
import callbackify from '@helpers/callbackify';
import contextMenuController from '@helpers/contextMenuController';
import ListenerSetter from '@helpers/listenerSetter';
import { getMiddleware } from '@helpers/middleware';
import positionMenu from '@helpers/positionMenu';
import { attachContextMenuListener } from '@helpers/dom/attachContextMenuListener';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import { logger } from '@lib/logger';
import { getOverlayRoot } from '@helpers/appWindow';
const log = logger('createContextMenu');
export default function createContextMenu({ buttons, findElement, listenTo, appendTo, filterButtons, onOpen, onClose, onCloseAfter, onElementReady, onOpenBefore, onOpenAfter, listenerSetter: attachListenerSetter, middleware, listenForClick }) {
    attachListenerSetter !== null && attachListenerSetter !== void 0 ? attachListenerSetter : (attachListenerSetter = new ListenerSetter());
    const listenerSetter = new ListenerSetter();
    const middlewareHelper = middleware ? middleware.create() : getMiddleware();
    let element;
    const open = (e) => {
        const target = findElement ? findElement(e) : listenTo;
        if (!target) {
            return;
        }
        let _element = element;
        // Duck-type instead of `instanceof MouseEvent`: the event from a Document PiP window is a
        // pip-realm MouseEvent, which is NOT `instanceof` the main realm's MouseEvent (cross-realm
        // instanceof is always false) — so the native context menu wasn't being suppressed in the pip.
        if ('preventDefault' in e)
            e.preventDefault();
        if (_element && _element.classList.contains('active')) {
            return false;
        }
        if ('cancelBubble' in e)
            e.cancelBubble = true;
        const r = () => __awaiter(this, void 0, void 0, function* () {
            try {
                yield (onOpen === null || onOpen === void 0 ? void 0 : onOpen(e, target));
            }
            catch (e) {
                if (e instanceof Error) {
                    log.error('Error opening context menu:', e);
                }
                else {
                    log('Opening context menu was blocked, reason:', e);
                }
                onClose === null || onClose === void 0 ? void 0 : onClose();
                return;
            }
            const initResult = yield init();
            if (!initResult) {
                onClose === null || onClose === void 0 ? void 0 : onClose();
                return;
            }
            target.classList.add('menu-open');
            _element = initResult.element;
            const { cleanup, destroy } = initResult;
            positionMenu(e, _element);
            contextMenuController.openBtnMenu(_element, () => {
                target.classList.remove('menu-open');
                onClose === null || onClose === void 0 ? void 0 : onClose();
                cleanup();
                setTimeout(() => {
                    onCloseAfter === null || onCloseAfter === void 0 ? void 0 : onCloseAfter();
                    destroy();
                }, 300);
            }, target);
            onOpenAfter === null || onOpenAfter === void 0 ? void 0 : onOpenAfter(_element, target);
        });
        r();
    };
    attachContextMenuListener({
        element: listenTo,
        callback: open,
        listenerSetter: attachListenerSetter
    });
    const cleanup = () => {
        listenerSetter.removeAll();
        middlewareHelper.clean();
    };
    const destroy = () => {
        cleanup();
        attachListenerSetter.removeAll();
    };
    const init = () => __awaiter(this, void 0, void 0, function* () {
        cleanup();
        buttons.forEach((button) => button.element = undefined);
        const f = filterButtons || ((buttons) => filterAsync(buttons, (button) => {
            return (button === null || button === void 0 ? void 0 : button.verify) ? callbackify(button.verify(), (result) => result !== null && result !== void 0 ? result : false) : true;
        }));
        const filteredButtons = yield f(buttons);
        if (!filteredButtons.length) {
            return;
        }
        const _element = element = yield ButtonMenu({
            buttons: filteredButtons,
            listenerSetter
        });
        _element.classList.add('contextmenu');
        yield (onOpenBefore === null || onOpenBefore === void 0 ? void 0 : onOpenBefore());
        onElementReady === null || onElementReady === void 0 ? void 0 : onElementReady(_element);
        // Resolve lazily at open time so a context menu opened while the client is popped out lands in
        // the Document PiP window's body (the active overlay realm), not the background tab.
        (appendTo !== null && appendTo !== void 0 ? appendTo : getOverlayRoot()).append(_element);
        return {
            element: _element,
            cleanup,
            destroy: () => {
                _element.remove();
            }
        };
    });
    if (middleware) {
        middleware.onDestroy(() => {
            destroy();
        });
    }
    if (listenForClick) {
        attachClickEvent(listenTo, open, { listenerSetter: attachListenerSetter });
    }
    return { element, destroy, open };
}
