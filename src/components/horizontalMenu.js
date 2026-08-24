var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import TransitionSlider from '@components/transition';
import { fastRaf } from '@helpers/schedulers';
import fastSmoothScroll, { FocusDirection } from '@helpers/fastSmoothScroll';
import findUpAsChild from '@helpers/dom/findUpAsChild';
import whichChild from '@helpers/dom/whichChild';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import liteMode from '@helpers/liteMode';
export function selectTarget(_a) {
    return __awaiter(this, arguments, void 0, function* ({ target, id, animate = true, tabs, content, onClick, scrollableX, transitionTime = 200, prevId = -1, selectTab, onChange }) {
        if (onClick) {
            const tabContent = content === null || content === void 0 ? void 0 : content.children[id];
            const result1 = onClick(id, tabContent, animate);
            const canChange = result1 instanceof Promise ? yield result1 : result1;
            if (canChange === false) {
                return;
            }
        }
        if (!target) {
            return false;
        }
        if (scrollableX) {
            const containerEl = scrollableX.container;
            // Skip the scroll round-trip when there's no actual scrolling to do:
            //   - row has no horizontal overflow (every tab is already visible)
            //   - selecting the first tab while already at scrollLeft 0 (you can't
            //     scroll past the start to "center" it, so fastSmoothScroll
            //     clamps path to 0 and no-ops anyway)
            // Common at the moment the search panel opens — `selectTab(0)` runs
            // against a row whose scroll position is the default 0.
            const noOverflow = containerEl.scrollWidth <= containerEl.clientWidth;
            const isFirstAndAtStart = id === 0 && containerEl.scrollLeft === 0;
            if (!noOverflow && !isFirstAndAtStart) {
                fastSmoothScroll({
                    container: containerEl,
                    element: target.parentElement.children[id],
                    position: 'center',
                    forceDirection: animate ? undefined : FocusDirection.Static,
                    forceDuration: transitionTime,
                    axis: 'x'
                });
            }
        }
        if (!liteMode.isAvailable('animations')) {
            animate = false;
        }
        if (target.classList.contains('active') || id === prevId) {
            return false;
        }
        const mutateCallback = animate ? fastRaf : (cb) => cb();
        const prev = tabs.querySelector(tabs.firstElementChild.tagName.toLowerCase() + '.active');
        if (prev) {
            mutateCallback(() => {
                prev.classList.remove('active');
                onChange === null || onChange === void 0 ? void 0 : onChange({ element: prev, active: false });
            });
        }
        // a great stripe from Jolly Cobra
        if (prevId !== -1 && animate) {
            const selector = '.menu-horizontal-div-item-background';
            mutateCallback(() => {
                const indicator = target.querySelector(selector);
                const previous = target.parentElement.children[prevId];
                const currentIndicator = previous === null || previous === void 0 ? void 0 : previous.querySelector(selector);
                // the callback runs a frame later, by which point the row may have been rebuilt or the
                // previous item removed — the stripe is decoration, so skip it rather than throw
                if (!indicator || !currentIndicator) {
                    return;
                }
                currentIndicator.classList.remove('animate');
                indicator.classList.remove('animate');
                const shiftLeft = currentIndicator.parentElement.offsetLeft - indicator.parentElement.offsetLeft;
                const clientWidth = indicator.clientWidth;
                const scaleFactor = currentIndicator.clientWidth / clientWidth;
                indicator.style.transform = `translate3d(${shiftLeft}px, 0, 0)`;
                indicator.style.width = `${clientWidth * scaleFactor}px`;
                fastRaf(() => {
                    indicator.classList.add('animate');
                    indicator.style.transform = 'none';
                    indicator.style.width = '';
                });
            });
        }
        mutateCallback(() => {
            target.classList.add('active');
            onChange === null || onChange === void 0 ? void 0 : onChange({ element: target, active: true });
        });
        selectTab === null || selectTab === void 0 ? void 0 : selectTab(id, animate);
    });
}
export function horizontalMenuObjArgs({ tabs, content, onClick, onTransitionEnd, transitionTime, scrollableX, listenerSetter, onChange }) {
    return horizontalMenu(tabs, content, onClick, onTransitionEnd, transitionTime, scrollableX, listenerSetter, onChange);
}
export function horizontalMenu(tabs, content, onClick, onTransitionEnd, transitionTime = 200, scrollableX, listenerSetter, onChange) {
    const _selectTab = TransitionSlider({
        content,
        type: tabs || content.dataset.animation === 'tabs' ? 'tabs' : 'navigation',
        transitionTime,
        onTransitionEnd,
        listenerSetter
    });
    if (!tabs) {
        return _selectTab;
    }
    const _selectTarget = (target, id, animate = true) => {
        return selectTarget({
            target,
            id,
            animate,
            tabs,
            content,
            onClick,
            scrollableX,
            transitionTime,
            prevId: _selectTab.prevId(),
            selectTab: _selectTab,
            onChange
        });
    };
    const proxy = new Proxy(_selectTab, {
        apply: (target, that, args) => {
            const animate = args[1] !== undefined ? args[1] : true;
            let id, el;
            if (args[0] instanceof HTMLElement) {
                id = whichChild(args[0]);
                el = args[0];
            }
            else {
                id = +args[0];
                el = (tabs.querySelector(`[data-tab="${id}"]`) || tabs.children[id]);
            }
            _selectTarget(el, id, animate);
        }
    });
    attachClickEvent(tabs, (e) => {
        let target = e.target;
        target = findUpAsChild(target, tabs);
        if (!target)
            return false;
        let id;
        if (target.dataset.tab) {
            id = +target.dataset.tab;
            if (id === -1) {
                return false;
            }
        }
        else {
            id = whichChild(target);
        }
        _selectTarget(target, id);
    }, { listenerSetter });
    return proxy;
}
