var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import SwipeHandler from '@components/swipeHandler';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import liteMode from '@helpers/liteMode';
import clamp from '@helpers/number/clamp';
import safeAssign from '@helpers/object/safeAssign';
import pause from '@helpers/schedulers/pause';
import cancelEvent from '@helpers/dom/cancelEvent';
import { attachClickEvent } from '@helpers/dom/clickEvent';
import { getOverlayRoot } from '@helpers/appWindow';
import findUpAsChild from '@helpers/dom/findUpAsChild';
import positionElementByIndex from '@helpers/dom/positionElementByIndex';
import whichChild from '@helpers/dom/whichChild';
import {keyedOrderFromChildren} from '@helpers/array/keyedOrder';
export default class Sortable {
    constructor(options) {
        this.onSwipe = (xDiff, yDiff) => {
            yDiff = clamp(yDiff, this.minY, this.maxY);
            this.element.style.transform = `translateY(${yDiff}px)`;
            const count = Math.round(Math.abs(yDiff) / this.elementRect.height);
            const lastSiblings = this.siblings;
            this.siblings = [];
            const property = yDiff < 0 ? 'previousElementSibling' : 'nextElementSibling';
            let sibling = this.element[property];
            for (let i = 0; i < count; ++i) {
                if (this.getSortableTarget(sibling)) {
                    this.siblings.push(sibling);
                    sibling = sibling[property];
                }
                else {
                    break;
                }
            }
            (lastSiblings || []).forEach((sibling) => {
                if (!this.siblings.includes(sibling)) {
                    sibling.style.transform = '';
                }
            });
            this.siblings.forEach((sibling) => {
                const y = this.elementRect.height * (yDiff < 0 ? 1 : -1);
                sibling.style.transform = `translateY(${y}px)`;
            });
            if (this.scrollableRect) {
                const diff = yDiff;
                const toEnd = diff > 0;
                const elementEndPos = toEnd ? this.elementRect.bottom : this.elementRect.top;
                const clientY = elementEndPos + diff - this.addScrollPos;
                // console.log(clientY, this.scrollableRect.top, elementEndPos, diff, this.addScrollPos, toEnd);
                let change = 2;
                if ((clientY + (toEnd ? 0 : this.elementRect.height)) >= this.scrollableRect.bottom /*  && diff < this.maxY */) {
                }
                else if ((clientY - (toEnd ? this.elementRect.height : 0)) <= this.scrollableRect.top /*  && diff > this.minY */) {
                    change *= -1;
                }
                else {
                    change = undefined;
                }
                if (change !== undefined) {
                    this.scrollable.scrollPosition += change;
                }
            }
        };
        this.verifyTouchTarget = (e) => {
            if (this.list.classList.contains('is-reordering')) {
                return false;
            }
            this.element = this.getSortableTarget(e.target);
            if(this.element && this.handleSelector) {
                const handle = e.target.closest === undefined ? undefined : e.target.closest(this.handleSelector);
                if(!handle || !this.element.contains(handle))
                    this.element = undefined;
            }
            return !!this.element /*  && pause(150).then(() => true) */;
        };
        this.onScroll = () => {
            const scrollPos = this.scrollable.scrollPosition;
            const diff = this.addScrollPos = scrollPos - this.startScrollPos;
            const isVertical = this.scrollable.scrollPositionProperty === 'scrollTop';
            this.swipeHandler.add(isVertical ? 0 : diff, isVertical ? diff : 0);
        };
        this.onStart = () => {
            this.list.classList.add('is-reordering');
            this.element.classList.add('is-dragging', 'no-transition');
            this.swipeHandler.setCursor('grabbing');
            this.elementRect = this.element.getBoundingClientRect();
            this.containerRect = this.list.getBoundingClientRect();
            this.minY = this.containerRect.top - this.elementRect.top;
            this.maxY = this.containerRect.bottom - this.elementRect.bottom;
            this.addScrollPos = 0;
            if (this.scrollable) {
                this.startScrollPos = this.scrollable.scrollPosition;
                this.scrollableRect = this.scrollable.container.getBoundingClientRect();
                this.scrollable.container.addEventListener('scroll', this.onScroll);
            }
        };
        this.onReset = () => __awaiter(this, void 0, void 0, function* () {
            const length = this.siblings.length;
            const move = length && length * (this.siblings[0].previousElementSibling === this.element ? 1 : -1);
            const idx = whichChild(this.element);
            const newIdx = idx + move;
            this.element.classList.remove('no-transition');
            this.element.style.transform = move ? `translateY(${move * this.elementRect.height}px)` : '';
            this.swipeHandler.setCursor('');
            if (this.scrollable) {
                this.scrollable.container.removeEventListener('scroll', this.onScroll);
            }
            if (!IS_TOUCH_SUPPORTED) {
                // Swallow the click that ends the reorder on the active window's body (the PiP doc when popped
                // out), else the post-drag click isn't suppressed there. (The drag itself runs via SwipeHandler.)
                attachClickEvent(getOverlayRoot(), cancelEvent, { capture: true, once: true });
            }
            if (liteMode.isAvailable('animations')) {
                yield pause(250);
            }
            this.list.classList.remove('is-reordering');
            this.element.classList.remove('is-dragging');
            positionElementByIndex(this.element, this.list, newIdx, idx);
            [this.element, ...this.siblings].forEach((element) => {
                element.style.transform = '';
            });
            this.element =
                this.siblings =
                    this.elementRect =
                        this.containerRect =
                            this.minY =
                                this.maxY =
                                    this.startScrollPos =
                                        this.addScrollPos =
                                            undefined;
            // cancelClick = true;
            if (!move) {
                return;
            }
            this.onSort === null || this.onSort === void 0 ? void 0 : this.onSort(idx, newIdx);
            if(this.onOrder)
                this.onOrder(keyedOrderFromChildren(this.list, this.keyAttribute || 'filterId'));
        });
        safeAssign(this, options);
        this.swipeHandler = new SwipeHandler({
            element: this.list,
            onSwipe: this.onSwipe,
            verifyTouchTarget: this.verifyTouchTarget,
            onStart: this.onStart,
            onReset: this.onReset,
            setCursorTo: getOverlayRoot(),
            middleware: this.middleware,
            withDelay: true
        });
    }
    getSortableTarget(target) {
        if (!target) {
            return;
        }
        let child = findUpAsChild(target, this.list);
        if (child && child.classList.contains('cant-sort')) {
            child = undefined;
        }
        return child;
    }
}
