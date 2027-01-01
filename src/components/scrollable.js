import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import { logger, LogTypes } from '@lib/logger';
import fastSmoothScroll from '@helpers/fastSmoothScroll';
import useHeavyAnimationCheck from '@hooks/useHeavyAnimationCheck';
import cancelEvent from '@helpers/dom/cancelEvent';
import { IS_OVERLAY_SCROLL_SUPPORTED } from '@environment/overlayScrollSupport';
import { IS_MOBILE_SAFARI, IS_SAFARI } from '@environment/userAgent';
/*
var el = $0;
var height = 0;
var checkUp = false;

do {
  height += el.scrollHeight;
} while(el = (checkUp ? el.previousElementSibling : el.nextElementSibling));
console.log(height);
*/
/*
Array.from($0.querySelectorAll('.bubble-content')).forEach((_el) => {
  //_el.style.display = '';
  //return;

  let el = _el.parentElement;
  let height = el.scrollHeight;
  let width = el.scrollWidth;
  el.style.width = width + 'px';
  el.style.height = height + 'px';
  _el.style.display = 'none';
});
*/
/* const scrollables: Map<HTMLElement, Scrollable> = new Map();
const scrollsIntersector = new IntersectionObserver((entries) => {
  for(let entry of entries) {
    const scrollable = scrollables.get(entry.target as HTMLElement);

    if(entry.isIntersecting) {
      scrollable.isVisible = true;
    } else {
      scrollable.isVisible = false;

      if(!isInDOM(entry.target)) {
        scrollsIntersector.unobserve(scrollable.container);
        scrollables.delete(scrollable.container);
      }
    }
  }
}); */
const SCROLL_THROTTLE = /* IS_ANDROID ? 200 :  */ 24;
function throttleMeasurement(callback) {
    if (!IS_OVERLAY_SCROLL_SUPPORTED()) {
        return requestAnimationFrame(callback);
    }
    return window.setTimeout(callback, SCROLL_THROTTLE);
}
function cancelMeasurement(id) {
    if (!IS_OVERLAY_SCROLL_SUPPORTED()) {
        cancelAnimationFrame(id);
    }
    else {
        window.clearTimeout(id);
    }
}
export class ScrollableBase {
    constructor(el, logPrefix = '', container = document.createElement('div')) {
        this.el = el;
        this.container = container;
        this.onScrollMeasure = 0;
        this.lastScrollPosition = 0;
        this.lastScrollDirection = 0;
        this.isHeavyAnimationInProgress = false;
        this.needCheckAfterAnimation = false;
        this.ignoringNextScroll = false;
        this.onScrollEvent = () => {
            if(this.ignoringNextScroll) {
                this.ignoringNextScroll = false;
                return;
            }
            this.onScroll();
        };
        this.onScroll = () => {
            // if(this.debug) {
            // this.log('onScroll call', this.onScrollMeasure);
            // }
            // return;
            if(this.isHeavyAnimationInProgress) {
                this.cancelMeasure();
                this.needCheckAfterAnimation = true;
                return;
            }
            // if(this.onScrollMeasure || ((this.scrollLocked || (!this.onScrolledTop && !this.onScrolledBottom)) && !this.splitUp && !this.onAdditionalScroll)) return;
            if((!this.onScrolledTop && !this.onScrolledBottom) && !this.splitUp && !this.onAdditionalScroll)
                return;
            if(this.onScrollMeasure)
                return;
            this.onScrollMeasure = throttleMeasurement(() => {
                this.onScrollMeasure = 0;
                const scrollPosition = this.scrollPosition;
                const scrollSize = this.scrollSize;
                const clientSize = this.clientSize;
                this.lastScrollDirection = this.lastScrollPosition === scrollPosition ? 0 : (this.lastScrollPosition < scrollPosition ? 1 : -1); // * 1 - bottom, -1 - top
                this.lastScrollPosition = scrollPosition;
                // lastScrollDirection check is useless here, every callback should decide on its own
                if(this.onAdditionalScroll /*  && this.lastScrollDirection !== 0 */) {
                    this.onAdditionalScroll();
                }
                if(this.checkForTriggers) {
                    this.checkForTriggers(scrollSize, scrollPosition, clientSize);
                }
                this.updateThumb(scrollPosition, scrollSize, clientSize);
            });
        };
        this.onMouseMove = (e) => {
            cancelEvent(e);
            const contentHeight = this.scrollSize;
            const viewportHeight = this.clientSize;
            const scrollbarSize = this.thumb.offsetHeight;
            const maxScrollTop = contentHeight - viewportHeight;
            const maxScrollbarOffset = viewportHeight - scrollbarSize;
            const deltaY = e[this.clientAxis] - this.startMousePosition;
            const scrollAmount = (deltaY / maxScrollbarOffset) * maxScrollTop;
            const newScrollTop = this.startScrollPosition + scrollAmount;
            this.scrollPosition = newScrollTop;
        };
        this.onMouseDown = (e) => {
            cancelEvent(e);
            this.startMousePosition = e[this.clientAxis];
            this.startScrollPosition = this.scrollPosition;
            this.thumb.classList.add('is-focused');
            // Track the drag on the thumb's own window (the Document PiP window while popped out), not the
            // main `window` — else dragging the scrollbar in the PiP never gets a mousemove/up and sticks.
            const w = this.thumb.ownerDocument.defaultView || window;
            w.addEventListener('mousemove', this.onMouseMove);
            w.addEventListener('mouseup', this.onMouseUp, { once: true });
        };
        this.onMouseUp = (e) => {
            (this.thumb.ownerDocument.defaultView || window).removeEventListener('mousemove', this.onMouseMove);
            this.thumb.classList.remove('is-focused');
        };
        this.container.classList.add('scrollable');
        this.log = logger('SCROLL' + (logPrefix ? '-' + logPrefix : ''), LogTypes.Error);
        if (el) {
            Array.from(el.children).forEach((c) => this.container.append(c));
            el.append(this.container);
        }
        // this.onScroll();
    }
    addScrollListener() {
        if(this.addedScrollListener) {
            return;
        }
        this.addedScrollListener = true;
        this.container.addEventListener('scroll', this.onScrollEvent, {passive: true, capture: true});
    }
    removeScrollListener() {
        if(!this.addedScrollListener) {
            return;
        }
        this.addedScrollListener = false;
        this.ignoringNextScroll = false;
        this.container.removeEventListener('scroll', this.onScrollEvent, {capture: true});
    }
    setListeners() {
        if (this.removeHeavyAnimationListener) {
            return;
        }
        window.addEventListener('resize', this.onScroll, { passive: true });
        this.addScrollListener();
        this.removeHeavyAnimationListener = useHeavyAnimationCheck(() => {
            this.isHeavyAnimationInProgress = true;
            if (this.onScrollMeasure) {
                this.cancelMeasure();
                this.needCheckAfterAnimation = true;
            }
        }, () => {
            this.isHeavyAnimationInProgress = false;
            if (this.needCheckAfterAnimation) {
                this.onScroll();
                this.needCheckAfterAnimation = false;
            }
        });
    }
    removeListeners() {
        if (!this.removeHeavyAnimationListener) {
            return;
        }
        window.removeEventListener('resize', this.onScroll);
        if (this.thumb) {
            this.thumb.removeEventListener('mousedown', this.onMouseMove);
            window.removeEventListener('mousemove', this.onMouseMove);
            window.removeEventListener('mouseup', this.onMouseUp);
        }
        this.removeScrollListener();
        this.removeHeavyAnimationListener();
        this.removeHeavyAnimationListener = undefined;
    }
    destroy() {
        this.removeListeners();
        this.onAdditionalScroll = undefined;
        this.onScrolledTop = undefined;
        this.onScrolledBottom = undefined;
    }
    prepend(...elements) {
        const prependTo = this.splitUp || this.padding || this.container;
        this.thumb && /* prependTo === this.container &&  */ elements.unshift(this.thumbContainer);
        prependTo.prepend(...elements);
        this.onSizeChange();
    }
    append(...elements) {
        (this.splitUp || this.padding || this.container).append(...elements);
        this.onSizeChange();
    }
    scrollIntoViewNew(options) {
        // return Promise.resolve();
        // this.removeListeners();
        return fastSmoothScroll(Object.assign(Object.assign({}, options), { container: this.container })); /* .finally(() => {
          this.setListeners();
        }); */
    }
    updateThumb(
        scrollPosition = this.scrollPosition,
        scrollSize = this.container[this.scrollSizeProperty],
        clientSize = this.container[this.clientSizeProperty]
    ) {
        if(IS_OVERLAY_SCROLL_SUPPORTED() || !this.thumb) {
            return;
        }
        const divider = scrollSize / clientSize / 0.75;
        const thumbSize = Math.max(20, clientSize / divider);
        const value = scrollPosition / (scrollSize - clientSize) * clientSize;
        // const b = (scrollPosition + clientSize) / scrollSize;
        const b = scrollPosition / (scrollSize - clientSize);
        const maxValue = clientSize - thumbSize;
        if(clientSize < scrollSize) {
            const nextHeight = thumbSize + 'px';
            if(this._lastThumbHeight !== nextHeight) {
                this._lastThumbHeight = nextHeight;
                this.thumb.style.height = nextHeight;
            }
            // this.thumb.style.top = `${Math.min(maxValue, value - thumbSize * b)}px`;
            this.thumb.style.transform = `translateY(${Math.min(maxValue, value - thumbSize * b)}px)`;
        }
        else if(this._lastThumbHeight !== '0px') {
            this._lastThumbHeight = '0px';
            this.thumb.style.height = '0px';
        }
    }
    cancelMeasure() {
        if (this.onScrollMeasure) {
            cancelMeasurement(this.onScrollMeasure);
            this.onScrollMeasure = 0;
        }
    }
    onSizeChange() {
        if (!IS_OVERLAY_SCROLL_SUPPORTED() && this.thumb) {
            this.onScroll();
        }
    }
    getDistanceToEnd() {
        return this.scrollSize - Math.round(this.scrollPosition + this.offsetSize);
    }
    get isScrolledToEnd() {
        return this.getDistanceToEnd() <= 1;
    }
    get scrollPosition() {
        return this.container[this.scrollPositionProperty];
    }
    set scrollPosition(value) {
        this.container[this.scrollPositionProperty] = value;
    }
    get scrollSize() {
        return this.container[this.scrollSizeProperty];
    }
    get clientSize() {
        return this.container[this.clientSizeProperty];
    }
    get offsetSize() {
        return this.container[this.offsetSizeProperty];
    }
    get firstElementChild() {
        return this.thumb ? this.thumbContainer.nextElementSibling : this.container.firstElementChild;
    }
    setScrollPositionSilently(value) {
        this.lastScrollPosition = value;
        const prev = this.scrollPosition;
        this.ignoreNextScrollEvent();
        this.scrollPosition = value;
        if(this.scrollPosition === prev) {
            this.ignoringNextScroll = false;
        }
    }
    ignoreNextScrollEvent() {
        if(this.removeHeavyAnimationListener) {
            this.ignoringNextScroll = true;
        }
    }
    replaceChildren(...args) {
        this.thumb && args.unshift(this.thumbContainer);
        this.container.replaceChildren(...args);
    }
}
export default class Scrollable extends ScrollableBase {
    constructor(el, logPrefix = '', onScrollOffset = 300, withPaddingContainer, container) {
        super(el, logPrefix, container);
        this.onScrollOffset = onScrollOffset;
        this.loadedAll = { top: true, bottom: false };
        this.checkForTriggers = (
            scrollSize = this.scrollSize,
            scrollPosition = this.scrollPosition,
            clientSize = this.clientSize
        ) => {
            if((!this.onScrolledTop && !this.onScrolledBottom))
                return;
            if(this.isHeavyAnimationInProgress) {
                this.onScroll();
                return;
            }
            if(!scrollSize) { // незачем вызывать триггеры если блок пустой или не виден
                return;
            }
            const maxScrollPosition = scrollSize - clientSize;
            // this.log('checkForTriggers:', scrollTop, maxScrollTop);
            if(this.onScrolledTop && scrollPosition <= this.onScrollOffset && this.lastScrollDirection <= 0 /* && direction === -1 */) {
                this.onScrolledTop();
            }
            if(this.onScrolledBottom && (maxScrollPosition - scrollPosition) <= this.onScrollOffset && this.lastScrollDirection >= 0 /* && direction === 1 */) {
                this.onScrolledBottom();
            }
        };
        // withPaddingContainer = true;
        // if(withPaddingContainer) {
        //   this.padding = document.createElement('div');
        //   this.padding.classList.add('scrollable-padding');
        //   this.padding.append(...Array.from(this.container.children));
        //   this.container.append(this.padding);
        // }
        this.scrollPositionProperty = 'scrollTop';
        this.scrollSizeProperty = 'scrollHeight';
        this.clientSizeProperty = 'clientHeight';
        this.offsetSizeProperty = 'offsetHeight';
        this.clientAxis = 'clientY';
        if (!IS_OVERLAY_SCROLL_SUPPORTED()) {
            this.thumbContainer = document.createElement('div');
            this.thumbContainer.classList.add('scrollable-thumb-container');
            this.thumb = document.createElement('div');
            this.thumb.classList.add('scrollable-thumb');
            this.thumbContainer.append(this.thumb);
            this.container.prepend(this.thumbContainer);
            this.thumb.addEventListener('mousedown', this.onMouseDown);
        }
        this.container.classList.add('scrollable-y');
        if (IS_SAFARI && !IS_MOBILE_SAFARI) {
            this.container.classList.add('no-scrollbar');
        }
        this.setListeners();
    }
    attachBorderListeners(setClassOn = this.container) {
        const cb = this.onAdditionalScroll;
        this.onAdditionalScroll = () => {
            cb === null || cb === void 0 ? void 0 : cb();
            setClassOn.classList.toggle('scrolled-start', !this.scrollPosition);
            setClassOn.classList.toggle('scrolled-end', this.isScrolledToEnd);
        };
        setClassOn.classList.add('scrolled-start', 'scrolled-end', 'scrollable-y-bordered');
    }
    setVirtualContainer(el) {
        this.splitUp = el;
        this.log('setVirtualContainer:', el, this);
    }
}
export class ScrollableX extends ScrollableBase {
    constructor(el, logPrefix = '', onScrollOffset = 300, splitCount = 15, container = document.createElement('div')) {
        super(el, logPrefix, container);
        this.onScrollOffset = onScrollOffset;
        this.splitCount = splitCount;
        this.container = container;
        this.container.classList.add('scrollable-x');
        if (!IS_TOUCH_SUPPORTED) {
            const scrollHorizontally = (e) => {
                e.stopPropagation();
                if (!e.deltaX && this.container.scrollWidth > this.container.clientWidth) {
                    this.container.scrollLeft += e.deltaY / 4;
                    cancelEvent(e);
                }
            };
            this.container.addEventListener('wheel', scrollHorizontally, { passive: false });
        }
        this.scrollPositionProperty = 'scrollLeft';
        this.scrollSizeProperty = 'scrollWidth';
        this.clientSizeProperty = 'clientWidth';
        this.offsetSizeProperty = 'offsetWidth';
    }
}
