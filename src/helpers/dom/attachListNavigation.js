var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import fastSmoothScroll from '@helpers/fastSmoothScroll';
import cancelEvent from '@helpers/dom/cancelEvent';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import findUpAsChild from '@helpers/dom/findUpAsChild';
import findUpClassName from '@helpers/dom/findUpClassName';
const HANDLE_EVENT = 'keydown';
const ACTIVE_CLASS_NAME = 'active';
const AXIS_Y_KEYS = ['ArrowUp', 'ArrowDown'];
const AXIS_X_KEYS = ['ArrowLeft', 'ArrowRight'];
const PROPERTY_NEXT = 'nextElementSibling';
const PROPERTY_PREV = 'previousElementSibling';
const PROPERTY_FIRST = 'firstElementChild';
const PROPERTY_LAST = 'lastElementChild';
export default function attachListNavigation({ list, type, onSelect, once, waitForKey, activeClassName = ACTIVE_CLASS_NAME, cancelMouseDown, target }) {
    let waitForKeySet = (waitForKey === null || waitForKey === void 0 ? void 0 : waitForKey.length) ? new Set(waitForKey) : undefined;
    const keyNames = new Set(type === 'xy' ? AXIS_Y_KEYS.concat(AXIS_X_KEYS) : (type === 'x' ? AXIS_X_KEYS : AXIS_Y_KEYS));
    const getCurrentTarget = () => {
        return target || list.querySelector('.' + activeClassName) || list[PROPERTY_FIRST];
    };
    const setCurrentTarget = (_target, scrollTo) => {
        if (target === _target) {
            return;
        }
        let hadTarget = false;
        if (target) {
            hadTarget = true;
            target.classList.remove(activeClassName);
        }
        target = _target;
        if (!target)
            return;
        target.classList.add(activeClassName);
        if (hadTarget && scrollable && scrollTo) {
            fastSmoothScroll({
                container: scrollable,
                element: target,
                position: 'center',
                forceDuration: 100,
                axis: type === 'x' ? 'x' : 'y'
            });
        }
    };
    const getNextTargetX = (currentTarget, isNext) => {
        let nextTarget;
        if (isNext)
            nextTarget = currentTarget[PROPERTY_NEXT] || list[PROPERTY_FIRST];
        else
            nextTarget = currentTarget[PROPERTY_PREV] || list[PROPERTY_LAST];
        return nextTarget;
    };
    const getNextTargetY = (currentTarget, isNext) => {
        const property = isNext ? PROPERTY_NEXT : PROPERTY_PREV;
        const endProperty = isNext ? PROPERTY_FIRST : PROPERTY_LAST;
        const currentRect = currentTarget.getBoundingClientRect();
        let nextTarget = currentTarget[property] || list[endProperty];
        while (nextTarget !== currentTarget) {
            const targetRect = nextTarget.getBoundingClientRect();
            if (targetRect.x === currentRect.x && targetRect.y !== currentRect.y) {
                break;
            }
            nextTarget = nextTarget[property] || list[endProperty];
        }
        return nextTarget;
    };
    let handleArrowKey;
    if (type === 'xy') { // flex-direction: row; flex-wrap: wrap;
        handleArrowKey = (currentTarget, key) => {
            if (key === 'ArrowUp' || key === 'ArrowDown')
                return getNextTargetY(currentTarget, key === 'ArrowDown');
            else
                return getNextTargetX(currentTarget, key === 'ArrowRight');
        };
    }
    else { // flex-direction: row | column;
        handleArrowKey = (currentTarget, key) => getNextTargetX(currentTarget, key === 'ArrowRight' || key === 'ArrowDown');
    }
    let onKeyDown = (e) => {
        const key = e.key;
        if (!keyNames.has(key)) {
            if (key === 'Enter' || (type !== 'xy' && key === 'Tab')) {
                cancelEvent(e);
                fireSelect(getCurrentTarget());
            }
            return;
        }
        cancelEvent(e);
        if (list.childElementCount > 1) {
            let currentTarget = getCurrentTarget();
            currentTarget = handleArrowKey(currentTarget, key);
            setCurrentTarget(currentTarget, true);
        }
    };
    const scrollable = findUpClassName(list, 'scrollable');
    list.classList.add('navigable-list');
    const onMouseMove = (e) => {
        const target = findUpAsChild(e.target, list);
        if (!target) {
            return;
        }
        setCurrentTarget(target, false);
    };
    const onClick = (e) => {
        cancelEvent(e); // cancel keyboard closening
        const target = findUpAsChild(e.target, list);
        if (!target) {
            return;
        }
        setCurrentTarget(target, false);
        fireSelect(getCurrentTarget());
    };
    const fireSelect = (target) => __awaiter(this, void 0, void 0, function* () {
        const canContinue = yield onSelect(target);
        if (canContinue !== undefined ? !canContinue : once) {
            detach();
        }
    });
    let attached = false, detachClickEvent;
    const attach = () => {
        if (attached)
            return;
        attached = true;
        // const input = document.activeElement as HTMLElement;
        // input.addEventListener(HANDLE_EVENT, onKeyDown, {capture: true, passive: false});
        document.addEventListener(HANDLE_EVENT, onKeyDown, { capture: true, passive: false });
        list.addEventListener('mousemove', onMouseMove, { passive: true });
        if (cancelMouseDown)
            list.addEventListener('mousedown', cancelEvent);
        detachClickEvent = attachClickEvent(list, onClick, { ignoreMove: cancelMouseDown });
    };
    const detach = () => {
        if (!attached)
            return;
        attached = false;
        // input.removeEventListener(HANDLE_EVENT, onKeyDown, {capture: true});
        document.removeEventListener(HANDLE_EVENT, onKeyDown, { capture: true });
        list.removeEventListener('mousemove', onMouseMove);
        if (cancelMouseDown)
            list.removeEventListener('mousedown', cancelEvent);
        detachClickEvent();
        detachClickEvent = undefined;
    };
    const resetTarget = () => {
        if (waitForKeySet)
            return;
        setCurrentTarget(list[PROPERTY_FIRST], false);
    };
    if (waitForKeySet) {
        const _onKeyDown = onKeyDown;
        onKeyDown = (e) => {
            if (waitForKeySet.has(e.key)) {
                cancelEvent(e);
                document.removeEventListener(HANDLE_EVENT, onKeyDown, { capture: true });
                onKeyDown = _onKeyDown;
                document.addEventListener(HANDLE_EVENT, onKeyDown, { capture: true, passive: false });
                waitForKeySet = undefined;
                resetTarget();
            }
        };
    }
    else if (!target) {
        resetTarget();
    }
    attach();
    return {
        attach,
        detach,
        resetTarget
    };
}
