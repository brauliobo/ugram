// * zoom part from WebZ
// * https://github.com/Ajaxy/telegram-tt/blob/069f4f5b2f2c7c22529ccced876842e7f9cb81f4/src/util/captureEvents.ts
var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import cancelEvent from '@helpers/dom/cancelEvent';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import safeAssign from '@helpers/object/safeAssign';
import contextMenuController from '@helpers/contextMenuController';
import ListenerSetter from '@helpers/listenerSetter';
import { attachContextMenuListener } from '@helpers/dom/attachContextMenuListener';
import pause from '@helpers/schedulers/pause';
import deferredPromise from '@helpers/cancellablePromise';
import clamp from '@helpers/number/clamp';
import debounce from '@helpers/schedulers/debounce';
import { logger } from '@lib/logger';
import isSwipingBackSafari from '@helpers/dom/isSwipingBackSafari';
import windowSize from '@helpers/windowSize';
export const getEvent = (e) => {
    return 'touches' in e ? e.touches[0] : e;
};
function getDistance(a, b) {
    if (!b)
        return 0;
    return Math.hypot((b.pageX - a.pageX), (b.pageY - a.pageY));
}
function getTouchCenter(a, b) {
    return {
        x: (a.pageX + b.pageX) / 2,
        y: (a.pageY + b.pageY) / 2
    };
}
// The swipe move/end track on the swiped element's OWN document (`this.element.ownerDocument`) rather
// than a fixed main-`document` ref: while the client is popped into a Document PiP window the element
// (stories viewer, media-viewer pan, reorder, …) lives there, so a main-document listener never sees
// the gesture and the swipe sticks. Equals `document` when not popped out, so behaviour is unchanged.
let RESET_GLOBAL = false;
contextMenuController.addEventListener('toggle', (visible) => {
    RESET_GLOBAL = visible;
});
const TOUCH_MOVE_OPTIONS = { passive: false };
const MOUSE_MOVE_OPTIONS = false;
const WHEEL_OPTIONS = { capture: true, passive: false };
export default class SwipeHandler {
    constructor(options) {
        var _a, _b, _c, _d, _f;
        this.reset = (e) => {
            var _a, _b, _c;
            this.log('reset');
            /* if(e) {
              cancelEvent(e);
            } */
            if (IS_TOUCH_SUPPORTED) {
                this.listenerSetter.removeManual(this.element.ownerDocument, 'touchmove', this.handleMove, TOUCH_MOVE_OPTIONS);
            }
            else {
                this.listenerSetter.removeManual(this.element.ownerDocument, 'mousemove', this.handleMove, MOUSE_MOVE_OPTIONS);
                this.setCursorTo.style.cursor = '';
            }
            if (this.endListener) {
                this.listenerSetter.remove(this.endListener);
                this.endListener = undefined;
            }
            if (this.hadMove) {
                (_a = this.onReset) === null || _a === void 0 ? void 0 : _a.call(this, e);
            }
            (_b = this.releaseWheelDrag) === null || _b === void 0 ? void 0 : _b.clearTimeout();
            (_c = this.releaseWheelZoom) === null || _c === void 0 ? void 0 : _c.clearTimeout();
            this.resetValues();
        };
        this.handleStart = (_e) => __awaiter(this, void 0, void 0, function* () {
            var _a, _b;
            this.log('start');
            if (this.isMouseDown) {
                const touches = _e.touches;
                if ((touches === null || touches === void 0 ? void 0 : touches.length) === 2) {
                    this.initialDistance = getDistance(touches[0], touches[1]);
                    this.initialTouchCenter = getTouchCenter(touches[0], touches[1]);
                }
                return;
            }
            const e = getEvent(_e);
            if (![0, 1].includes(Math.max(0, (_a = e.button) !== null && _a !== void 0 ? _a : 0))) {
                return;
            }
            if (e.button === 1) {
                cancelEvent(_e);
            }
            if (isSwipingBackSafari(_e)) {
                return;
            }
            const tempId = ++this.tempId;
            // Bind the gesture-end listener to the element's CURRENT document now — while the element is live
            // in the DOM — rather than at construction. A JSX element cloned from a <template> is initially
            // owned by the inert template-contents document (about:blank); binding `mouseup`/`touchend` to
            // that document at construction means the real release event (which fires on the main — or
            // Document-PiP — document the element actually lives in) is never seen, so the gesture would pause
            // on press but never resume on release. Resolving `ownerDocument` here keeps PiP support intact.
            // Done before the (possibly async) verify so a release during verification still cancels cleanly.
            if (this.endListener) {
                this.listenerSetter.remove(this.endListener);
            }
            // @ts-ignore
            this.endListener = this.listenerSetter.add(this.element.ownerDocument)(IS_TOUCH_SUPPORTED ? 'touchend' : 'mouseup', this.reset);
            const verifyResult = (_b = this.verifyTouchTarget) === null || _b === void 0 ? void 0 : _b.call(this, _e);
            if (verifyResult !== undefined) {
                let result;
                if (verifyResult instanceof Promise) {
                    // const tempId = this.tempId;
                    result = yield verifyResult;
                    if (this.tempId !== tempId) {
                        return;
                    }
                }
                else {
                    result = verifyResult;
                }
                if (!result) {
                    return this.reset();
                }
            }
            this.isMouseDown = true;
            if (this.withDelay && !IS_TOUCH_SUPPORTED) {
                const options = Object.assign(Object.assign({}, MOUSE_MOVE_OPTIONS), { once: true });
                const deferred = deferredPromise();
                const cb = () => deferred.resolve();
                const listener = this.listenerSetter.add(this.element.ownerDocument)('mousemove', cb, options);
                yield Promise.race([
                    pause(300),
                    deferred
                ]);
                deferred.resolve();
                this.listenerSetter.remove(listener);
                if (this.tempId !== tempId) {
                    return;
                }
            }
            this.xDown = e.clientX;
            this.yDown = e.clientY;
            this.eventUp = e;
            if (IS_TOUCH_SUPPORTED) {
                // @ts-ignore
                this.listenerSetter.add(this.element.ownerDocument)('touchmove', this.handleMove, TOUCH_MOVE_OPTIONS);
            }
            else {
                // @ts-ignore
                this.listenerSetter.add(this.element.ownerDocument)('mousemove', this.handleMove, MOUSE_MOVE_OPTIONS);
            }
            if (this.onStart) {
                this.onStart();
                // have to initiate move instantly
                this.hadMove = true;
                this.handleMove(e);
            }
        });
        this.handleMove = (_e) => {
            var _a, _b;
            if (this.xDown === undefined || this.yDown === undefined || RESET_GLOBAL) {
                this.reset();
                return;
            }
            if (this.cancelEvent) {
                cancelEvent(_e);
            }
            if (((_a = this.releaseWheelDrag) === null || _a === void 0 ? void 0 : _a.isDebounced()) || ((_b = this.releaseWheelZoom) === null || _b === void 0 ? void 0 : _b.isDebounced())) {
                return;
            }
            this.log('move');
            const e = this.eventUp = getEvent(_e);
            const xUp = e.clientX;
            const yUp = e.clientY;
            const xDiff = xUp - this.xDown + this.xAdded;
            const yDiff = yUp - this.yDown + this.yAdded;
            if (!this.hadMove) {
                if (!xDiff && !yDiff) {
                    return;
                }
                this.setHadMove(_e);
            }
            const touches = _e.touches;
            if (this.onZoom && this.initialDistance > 0 && touches.length === 2) {
                const endDistance = getDistance(touches[0], touches[1]);
                const touchCenter = getTouchCenter(touches[0], touches[1]);
                const dragOffsetX = touchCenter.x - this.initialTouchCenter.x;
                const dragOffsetY = touchCenter.y - this.initialTouchCenter.y;
                const zoomFactor = endDistance / this.initialDistance;
                const details = {
                    zoomFactor,
                    initialCenterX: this.initialTouchCenter.x,
                    initialCenterY: this.initialTouchCenter.y,
                    dragOffsetX,
                    dragOffsetY,
                    currentCenterX: touchCenter.x,
                    currentCenterY: touchCenter.y
                };
                this.onZoom(details);
            }
            this.dispatchOnSwipe(xDiff, yDiff, _e);
        };
        this.handleWheel = (e) => {
            var _a;
            if (!this.hadMove && this.verifyTouchTarget) {
                const result = this.verifyTouchTarget(e);
                if (result !== undefined && !result) {
                    this.reset(e);
                    return;
                }
            }
            cancelEvent(e);
            this.log('wheel');
            if (this.onDoubleClick && Object.is(e.deltaX, -0) && Object.is(e.deltaY, -0) && e.ctrlKey) {
                this.onWheelCapture(e);
                this.onDoubleClick({ centerX: e.pageX, centerY: e.pageY });
                this.reset();
                return;
            }
            const metaKeyPressed = e.metaKey || e.ctrlKey || e.shiftKey;
            if (metaKeyPressed) {
                // * fix zooming while dragging is in inertia
                if ((_a = this.releaseWheelDrag) === null || _a === void 0 ? void 0 : _a.isDebounced()) {
                    this.reset();
                }
                this.onWheelZoom(e);
            }
            else {
                this.handleWheelDrag(e);
            }
        };
        this.handleWheelDrag = (e) => {
            this.log('wheel drag');
            this.onWheelCapture(e);
            // Ignore wheel inertia if drag is canceled in this direction
            if (!this.isDragCanceled.x || Math.sign(this.initialDragOffset.x) === Math.sign(e.deltaX)) {
                this.initialDragOffset.x -= e.deltaX;
            }
            if (!this.isDragCanceled.y || Math.sign(this.initialDragOffset.y) === Math.sign(e.deltaY)) {
                this.initialDragOffset.y -= e.deltaY;
            }
            const { x, y } = this.initialDragOffset;
            this.releaseWheelDrag(e);
            this.dispatchOnSwipe(x, y, e, (dx, dy) => {
                this.isDragCanceled = { x: dx, y: dy };
            });
        };
        this.onWheelCapture = (e) => {
            if (this.hadMove)
                return;
            this.log('wheel capture');
            this.handleStart(e);
            this.setHadMove(e);
            this.initialTouchCenter = { x: e.x, y: e.y };
        };
        this.onWheelZoom = (e) => {
            if (!this.onZoom)
                return;
            this.log('wheel zoom');
            this.onWheelCapture(e);
            const dragOffsetX = e.x - this.initialTouchCenter.x;
            const dragOffsetY = e.y - this.initialTouchCenter.y;
            const delta = clamp(e.deltaY, -25, 25);
            this.wheelZoom -= delta * 0.01;
            const details = {
                zoomAdd: this.wheelZoom - 1,
                initialCenterX: this.initialTouchCenter.x,
                initialCenterY: this.initialTouchCenter.y,
                dragOffsetX,
                dragOffsetY,
                currentCenterX: e.x,
                currentCenterY: e.y
            };
            this.onZoom(details);
            this.releaseWheelZoom(e);
        };
        safeAssign(this, options);
        this.log = logger('SWIPE-HANDLER');
        (_a = this.cursor) !== null && _a !== void 0 ? _a : (this.cursor = 'grabbing');
        (_b = this.cancelEvent) !== null && _b !== void 0 ? _b : (this.cancelEvent = true);
        // this.listenerOptions ??= false as any;
        (_c = this.listenerOptions) !== null && _c !== void 0 ? _c : (this.listenerOptions = TOUCH_MOVE_OPTIONS);
        (_d = this.setCursorTo) !== null && _d !== void 0 ? _d : (this.setCursorTo = this.element);
        this.listenerSetter = new ListenerSetter();
        this.setListeners();
        this.resetValues();
        this.tempId = 0;
        (_f = options.middleware) === null || _f === void 0 ? void 0 : _f.onDestroy(() => {
            this.reset();
            this.removeListeners();
        });
        this.releaseWheelDrag = debounce(this.reset, 150, false);
        this.releaseWheelZoom = debounce(this.reset, 150, false);
    }
    setListeners() {
        if (!IS_TOUCH_SUPPORTED) {
            // @ts-ignore
            this.listenerSetter.add(this.element)('mousedown', this.handleStart, this.listenerOptions);
            // The gesture-end listener (`mouseup`/`touchend`) is bound lazily in `handleStart` — see the
            // note there — not here, so its target document is resolved while the element is live.
            if (this.onZoom || this.onDoubleClick) {
                this.listenerSetter.add(this.element)('wheel', this.handleWheel, WHEEL_OPTIONS);
            }
        }
        else {
            if (this.withDelay) {
                attachContextMenuListener({
                    element: this.element,
                    callback: (e) => {
                        cancelEvent(e);
                        // @ts-ignore
                        this.handleStart(e);
                    },
                    listenerSetter: this.listenerSetter,
                    listenerOptions: this.listenerOptions
                });
            }
            else {
                // @ts-ignore
                this.listenerSetter.add(this.element)('touchstart', this.handleStart, this.listenerOptions);
            }
            if (this.onDoubleClick) {
                this.listenerSetter.add(this.element)('dblclick', (e) => {
                    this.onDoubleClick({ centerX: e.pageX, centerY: e.pageY });
                });
            }
            // `touchend` is bound lazily in `handleStart` (see the note there), not here.
        }
    }
    removeListeners() {
        this.log('remove listeners');
        this.reset();
        this.listenerSetter.removeAll();
    }
    setCursor(cursor = '') {
        this.cursor = cursor;
        if (!IS_TOUCH_SUPPORTED && this.hadMove) {
            this.setCursorTo.style.setProperty('cursor', this.cursor, 'important');
        }
    }
    add(x, y) {
        this.xAdded = x;
        this.yAdded = y;
        this.handleMove({
            clientX: this.eventUp.clientX,
            clientY: this.eventUp.clientY,
            target: this.eventUp.target
        });
    }
    resetValues() {
        ++this.tempId;
        this.hadMove = false;
        this.xAdded = this.yAdded = 0;
        this.xDown =
            this.yDown =
                this.eventUp =
                    this.isMouseDown =
                        undefined;
        if (this.onZoom) {
            this.initialDistance = 0;
            this.initialTouchCenter = {
                x: windowSize.width / 2,
                y: windowSize.height / 2
            };
            this.initialDragOffset = { x: 0, y: 0 };
            this.isDragCanceled = { x: false, y: false };
            this.wheelZoom = 1;
        }
    }
    setHadMove(_e) {
        var _a;
        if (!this.hadMove) {
            this.log('had move');
            this.hadMove = true;
            this.setCursorTo.style.setProperty('cursor', this.cursor, 'important');
            (_a = this.onFirstSwipe) === null || _a === void 0 ? void 0 : _a.call(this, _e);
        }
    }
    dispatchOnSwipe(...args) {
        const onSwipeResult = this.onSwipe(...args);
        if (onSwipeResult !== undefined && onSwipeResult) {
            this.reset();
        }
    }
}
