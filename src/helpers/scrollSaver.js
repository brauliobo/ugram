import { MOUNT_CLASS_TO } from '@config/debug';
import { IS_SAFARI } from '@environment/userAgent';
import getVisibleRect from '@helpers/dom/getVisibleRect';
import { fastRaf } from '@helpers/schedulers';
// let USE_REFLOW = false;
// if(IS_SAFARI) {
//   try {
//     // throw '';
//     const match = navigator.userAgent.match(/Version\/(.+?) /);
//     USE_REFLOW = +match[1] < 15.4;
//   } catch(err) {
//     USE_REFLOW = true;
//   }
// }
export default class ScrollSaver {
    /**
     *
     * @param scrollable to reset scroll position and direction
     * @param reverse true means top
     */
    constructor(scrollable, query, reverse) {
        this.scrollable = scrollable;
        this.query = query;
        this.reverse = reverse;
    }
    get container() {
        return this.scrollable.container;
    }
    getSaved() {
        return {
            scrollHeight: this.scrollHeight,
            scrollTop: this.scrollTop,
            clientHeight: this.clientHeight
        };
    }
    findElements() {
        if(!this.query)
            return [];
        const {container} = this;
        const containerRect = container.getBoundingClientRect();
        this.containerRect = containerRect;
        const bubbles = container.querySelectorAll(this.query);
        const length = bubbles.length;
        const elements = [];
        let startIndex = 0;
        let firstRect;
        if(length > 16) {
            let low = 0;
            let high = length;
            while(low < high) {
                const mid = (low + high) >> 1;
                const rect = bubbles[mid].getBoundingClientRect();
                if(rect.bottom <= containerRect.top) {
                    low = mid + 1;
                }
                else {
                    firstRect = rect;
                    high = mid;
                }
            }
            startIndex = low;
        }
        for(let i = startIndex; i < length; ++i) {
            const bubble = bubbles[i];
            const elementRect = i === startIndex && firstRect ? firstRect : bubble.getBoundingClientRect();
            const visibleRect = getVisibleRect(bubble, container, undefined, elementRect, containerRect);
            if(visibleRect) {
                elements.push({element: bubble, rect: elementRect});
                // break; // find first
            }
            else if(elements.length || elementRect.top >= containerRect.bottom) { // find last
                break;
            }
        }
        if(!elements.length) {
            const bubble = bubbles[0];
            if(bubble) {
                elements.push({element: bubble, rect: bubble.getBoundingClientRect()});
            }
        }
        return elements;
    }
    replaceSaved(from, to) {
        if (!this.elements) {
            return;
        }
        const idx = this.elements.findIndex(({ element }) => from === element);
        if (idx !== -1) {
            this.elements[idx].element = to;
        }
    }
    findAndSetElements() {
        this.elements = this.findElements();
    }
    save() {
        this.findAndSetElements();
        // console.warn('scroll save', this.elements);
        this._save();
    }
    _save() {
        const { scrollTop, scrollHeight, clientHeight } = this.container;
        // previousScrollHeight = scrollHeight;
        // previousScrollHeight = scrollHeight + padding;
        this.scrollHeight = scrollHeight;
        this.scrollTop = scrollTop;
        this.clientHeight = clientHeight;
        this.scrollHeightMinusTop = this.reverse ? scrollHeight - scrollTop : scrollTop;
        this.scrolledToEnd = scrollHeight - Math.ceil(scrollTop + clientHeight) <= 1;
        // this.chatInner.style.paddingTop = padding + 'px';
        /* if(reverse) {
          previousScrollHeightMinusTop = this.scrollable.scrollHeight - scrollTop;
        } else {
          previousScrollHeightMinusTop = scrollTop;
        } */
    }
    onRestore(useReflow) {
        // if(USE_REFLOW && useReflow/*  && !isAppleMobile */) { // * fix blinking and jumping
        //   reflowScrollableElement(this.container);
        // }
        this.scrollable.onSizeChange();
    }
    setScrollTop(newScrollTop, useReflow) {
        // touchSupport for safari iOS
        // isTouchSupported && isApple && (container.container.style.overflow = 'hidden');
        this.scrollable.setScrollPositionSilently(this.scrollTop = newScrollTop);
        // container.scrollTop = scrollHeight;
        // isTouchSupported && isApple && (container.container.style.overflow = '');
        if (IS_SAFARI) {
            fastRaf(() => {
                if (this.scrollTop === newScrollTop) {
                    this.scrollable.setScrollPositionSilently(this.scrollTop = newScrollTop);
                }
            });
        }
        this.onRestore(useReflow);
    }
    getAnchor() {
        return this.elements[this.reverse ? 0 : this.elements.length - 1];
    }
    restore(useReflow) {
        var _a;
        if (!this.elements.length && this.query) { // maybe all messages have been deleted or adding first message
            const scrollHeight = this.scrollable.scrollSize;
            this.scrollHeight = scrollHeight;
            // this._restore(useReflow);
            this.setScrollTop(this.reverse ? scrollHeight : 0, useReflow); // fix scrolling to first new message
            return;
        }
        const scrollTop = this.scrollable.scrollPosition;
        let anchor;
        // for(let i = this.elements.length - 1; i >= 0; --i) {
        //   const _anchor = this.elements[i];
        //   if(_anchor.element.parentElement) {
        //     anchor = _anchor;
        //     break;
        //   }
        // }
        anchor = this.getAnchor();
        if (!((_a = anchor === null || anchor === void 0 ? void 0 : anchor.element) === null || _a === void 0 ? void 0 : _a.parentElement)) { // try to find new anchor
            this.findAndSetElements();
            anchor = this.getAnchor();
            if (!anchor) { // fallback to old method if smth is really strange
                this.scrollHeight = this.scrollable.scrollSize;
                this._restore(useReflow);
                return;
            }
        }
        const { element, rect } = anchor;
        const newRect = element.getBoundingClientRect();
        const containerRect = this.containerRect || this.container.getBoundingClientRect();
        const isOverflowingTop = rect.top < containerRect.top;
        const isOverflowingBottom = rect.bottom > containerRect.bottom;
        let positionKey = this.reverse ? 'top' : 'bottom';
        if ( // * stick to one of the visible edges
        this.reverse ?
            isOverflowingTop && !isOverflowingBottom :
            isOverflowingBottom && !isOverflowingTop) {
            positionKey = this.reverse ? 'bottom' : 'top';
        }
        const newPosition = newRect[positionKey];
        let position = rect[positionKey];
        const modifiedHeight = rect.height - newRect.height;
        if (isOverflowingTop && isOverflowingBottom && modifiedHeight > 0) { // * large quote collapsing
            position = containerRect[positionKey];
            // position = newRect[positionKey] - containerRect[positionKey];
            // position = (position + rect.height / 2) - (containerRect.height / 2);
        }
        if (newPosition === position &&
            // newRect.bottom === rect.bottom &&
            !this.scrolledToEnd
        /*  && modifiedHeight >= 0 */
        ) {
            // console.log('no need to scroll', rect, newRect);
            return; // no need to scroll
        }
        const posDiff = newPosition - position;
        const diff = posDiff /*  + (modifiedHeight > 0 ? modifiedHeight : -modifiedHeight) */ /*  * (this.reverse ? -1 : 1) */;
        // console.log(rect, posDiff, diff, newRect);
        if (!Math.abs(diff)) {
            return;
        }
        this.setScrollTop(scrollTop + diff, useReflow);
        // if(diff) debugger;
        // console.warn('scroll restore', rect, diff, newRect);
    }
    _restore(useReflow) {
        const { scrollHeightMinusTop: previousScrollHeightMinusTop, scrollable } = this;
        // if(previousScrollHeightMinusTop === undefined) {
        //   throw new Error('scroll was not saved');
        // }
        // const scrollHeight = container.scrollHeight;
        const scrollHeight = this.scrollHeight;
        // if(scrollHeight === this.scrollHeight) {
        //   return;
        // }
        // this.scrollHeight = scrollHeight;
        /* const scrollHeight = container.scrollHeight;
        const addedHeight = scrollHeight - previousScrollHeight;
    
        this.chatInner.style.paddingTop = (10000 - addedHeight) + 'px'; */
        /* const scrollHeight = scrollHeight;
        const addedHeight = scrollHeight - previousScrollHeight;
    
        this.chatInner.style.paddingTop = (padding - addedHeight) + 'px';
    
        //const newScrollTop = reverse ? scrollHeight - previousScrollHeightMinusTop : previousScrollHeightMinusTop;
        const newScrollTop = reverse ? scrollHeight - addedHeight - previousScrollHeightMinusTop : previousScrollHeightMinusTop;
        this.log('performHistoryResult: will set scrollTop',
        previousScrollHeightMinusTop, scrollHeight,
        newScrollTop, container.container.clientHeight); */
        // const newScrollTop = reverse ? scrollHeight - previousScrollHeightMinusTop : previousScrollHeightMinusTop;
        const newScrollTop = this.reverse ? scrollHeight - previousScrollHeightMinusTop : previousScrollHeightMinusTop;
        /* if(DEBUG) {
          this.log('performHistoryResult: will set up scrollTop:', newScrollTop, this.isHeavyAnimationInProgress);
        } */
        this.setScrollTop(newScrollTop, useReflow);
        /* if(DEBUG) {
          this.log('performHistoryResult: have set up scrollTop:', newScrollTop, container.scrollTop, container.scrollHeight, this.isHeavyAnimationInProgress);
        } */
    }
}
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.ScrollSaver = ScrollSaver);
