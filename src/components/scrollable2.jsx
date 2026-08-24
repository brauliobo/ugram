import { children, createContext, createEffect, createMemo, createSignal, on, onCleanup, untrack } from 'solid-js';
import { IS_OVERLAY_SCROLL_SUPPORTED } from '@environment/overlayScrollSupport';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import { IS_MOBILE_SAFARI, IS_SAFARI } from '@environment/userAgent';
import cancelEvent from '@helpers/dom/cancelEvent';
import classNames from '@helpers/string/classNames';
import useHeavyAnimationCheck from '@hooks/useHeavyAnimationCheck';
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
export const ScrollableContext = createContext();
export default function Scrollable(props) {
    var _a;
    const axis = (_a = props.axis) !== null && _a !== void 0 ? _a : 'y';
    const scrollPositionProperty = axis === 'x' ? 'scrollLeft' : 'scrollTop';
    const scrollSizeProperty = axis === 'x' ? 'scrollWidth' : 'scrollHeight';
    const clientSizeProperty = axis === 'x' ? 'clientWidth' : 'clientHeight';
    const offsetSizeProperty = axis === 'x' ? 'offsetWidth' : 'offsetHeight';
    const clientAxis = axis === 'x' ? 'clientX' : 'clientY';
    const [ignoreScrollEvent, setIgnoreScrollEvent] = createSignal(false);
    const scrollPosition = () => ref[scrollPositionProperty];
    const setScrollPosition = (value) => ref[scrollPositionProperty] = value;
    const scrollSize = () => ref[scrollSizeProperty];
    const clientSize = () => ref[clientSizeProperty];
    const offsetSize = () => ref[offsetSizeProperty];
    const getDistanceToEnd = () => scrollSize() - Math.round(scrollPosition() + offsetSize());
    const onScrollOffset = createMemo(() => { var _a; return (_a = props.onScrollOffset) !== null && _a !== void 0 ? _a : 300; });
    let lastScrollDirection = 0;
    let lastScrollPosition = 0;
    let startMousePosition;
    let startScrollPosition;
    let isHeavyAnimationInProgress = false;
    let needCheckAfterAnimation = false;
    const [isScrolledToStart, setIsScrolledToStart] = createSignal(true);
    const [isScrolledToEnd, setIsScrolledToEnd] = createSignal(true);
    let onScrollMeasure = 0;
    const removeHeavyAnimationListener = useHeavyAnimationCheck(() => {
        isHeavyAnimationInProgress = true;
        if (onScrollMeasure) {
            cancelMeasure();
            needCheckAfterAnimation = true;
        }
    }, () => {
        isHeavyAnimationInProgress = false;
        if (needCheckAfterAnimation) {
            onScroll();
            needCheckAfterAnimation = false;
        }
    });
    onCleanup(removeHeavyAnimationListener);
    const onScroll = () => {
        // if(this.debug) {
        // this.log('onScroll call', this.onScrollMeasure);
        // }
        // return;
        if (isHeavyAnimationInProgress) {
            cancelMeasure();
            needCheckAfterAnimation = true;
            return;
        }
        // if(this.onScrollMeasure || ((this.scrollLocked || (!this.onScrolledTop && !this.onScrolledBottom)) && !this.splitUp && !this.onAdditionalScroll)) return;
        if ((!props.onScrolledTop && !props.onScrolledBottom) /*  && !this.splitUp */ && !onScrollCallbacks().length && IS_OVERLAY_SCROLL_SUPPORTED())
            return;
        if (onScrollMeasure)
            return;
        onScrollMeasure = throttleMeasurement(() => {
            onScrollMeasure = 0;
            const _scrollPosition = scrollPosition();
            lastScrollDirection = lastScrollPosition === _scrollPosition ? 0 : (lastScrollPosition < _scrollPosition ? 1 : -1); // * 1 - bottom, -1 - top
            lastScrollPosition = _scrollPosition;
            updateThumb(_scrollPosition);
            // lastScrollDirection check is useless here, every callback should decide on its own
            if (true /*  && lastScrollDirection !== 0 */) {
                onScrollCallbacks().forEach((callback) => callback());
            }
            checkForTriggers();
        });
    };
    const cancelMeasure = () => {
        if (onScrollMeasure) {
            cancelMeasurement(onScrollMeasure);
            onScrollMeasure = 0;
        }
    };
    const checkForTriggers = () => {
        if (!props.onScrolledTop && !props.onScrolledBottom)
            return;
        // if(this.isHeavyAnimationInProgress) {
        //   this.onScroll();
        //   return;
        // }
        const _scrollSize = scrollSize();
        if (!_scrollSize) { // незачем вызывать триггеры если блок пустой или не виден
            return;
        }
        const _scrollPosition = scrollPosition();
        const _clientSize = offsetSize();
        const _onScrollOffset = onScrollOffset();
        const maxScrollPosition = _scrollSize - _clientSize;
        // this.log('checkForTriggers:', scrollTop, maxScrollTop);
        if (props.onScrolledTop && _scrollPosition <= _onScrollOffset && lastScrollDirection <= 0 /* && direction === -1 */) {
            props.onScrolledTop();
        }
        if (props.onScrolledBottom && (maxScrollPosition - _scrollPosition) <= _onScrollOffset && lastScrollDirection >= 0 /* && direction === 1 */) {
            props.onScrolledBottom();
        }
    };
    const checkEnds = () => {
        setIsScrolledToStart(!scrollPosition());
        setIsScrolledToEnd(getDistanceToEnd() <= 1);
    };
    const updateThumb = (_scrollPosition = scrollPosition()) => {
        if (IS_OVERLAY_SCROLL_SUPPORTED() || !thumbRef) {
            return;
        }
        const _scrollSize = scrollSize();
        const _clientSize = clientSize();
        const divider = _scrollSize / _clientSize / 0.75;
        const thumbSize = Math.max(20, _clientSize / divider);
        const value = _scrollPosition / (_scrollSize - _clientSize) * _clientSize;
        // const b = (scrollPosition + clientSize) / scrollSize;
        const b = _scrollPosition / (_scrollSize - _clientSize);
        const maxValue = _clientSize - thumbSize;
        if (_clientSize < _scrollSize) {
            thumbRef.style.height = thumbSize + 'px';
            // this.thumb.style.top = `${Math.min(maxValue, value - thumbSize * b)}px`;
            thumbRef.style.transform = `translateY(${Math.min(maxValue, value - thumbSize * b)}px)`;
        }
        else {
            thumbRef.style.height = '0px';
        }
    };
    const setScrollPositionSilently = (value) => {
        lastScrollPosition = value;
        ignoreNextScrollEvent();
        setScrollPosition(value);
    };
    const ignoreNextScrollEvent = () => {
        setIgnoreScrollEvent(true);
        ref.addEventListener('scroll', (e) => {
            cancelEvent(e);
            setIgnoreScrollEvent(false);
            // this.addScrollListener();
        }, { capture: true, passive: false, once: true });
    };
    const onScrollCallbacks = createMemo(() => [props.onScroll, props.withBorders && checkEnds].filter(Boolean));
    const onThumbMouseMove = (e) => {
        cancelEvent(e);
        const contentHeight = scrollSize();
        const viewportHeight = clientSize();
        const scrollbarSize = thumbRef.offsetHeight;
        const maxScrollTop = contentHeight - viewportHeight;
        const maxScrollbarOffset = viewportHeight - scrollbarSize;
        const deltaY = e[clientAxis] - startMousePosition;
        const scrollAmount = (deltaY / maxScrollbarOffset) * maxScrollTop;
        const newScrollTop = startScrollPosition + scrollAmount;
        ref[scrollPositionProperty] = newScrollTop;
    };
    const onThumbMouseDown = (e) => {
        cancelEvent(e);
        startMousePosition = e[clientAxis];
        startScrollPosition = scrollPosition();
        e.target.classList.add('is-focused');
        // Track the drag on the thumb's own window (the Document PiP window while popped out), not main.
        const w = thumbRef.ownerDocument.defaultView || window;
        w.addEventListener('mousemove', onThumbMouseMove);
        w.addEventListener('mouseup', onThumbMouseUp, { once: true });
    };
    const onThumbMouseUp = (e) => {
        (thumbRef.ownerDocument.defaultView || window).removeEventListener('mousemove', onThumbMouseMove);
        thumbRef.classList.remove('is-focused');
    };
    const onWheel = (e) => {
        e.stopPropagation();
        const container = ref;
        if (!e.deltaX && container.scrollWidth > container.clientWidth) {
            container.scrollLeft += e.deltaY / 4;
            cancelEvent(e);
        }
    };
    const onSizeChange = () => {
        if (!IS_OVERLAY_SCROLL_SUPPORTED() && thumbRef) {
            onScroll();
        }
    };
    const value = {
        get scrollPosition() {
            return scrollPosition();
        },
        get scrollSize() {
            return scrollSize();
        },
        get clientSize() {
            return clientSize();
        },
        get offsetSize() {
            return offsetSize();
        },
        getDistanceToEnd,
        get container() {
            return ref;
        },
        onSizeChange,
        setScrollPositionSilently,
        checkForTriggers
    };
    if (props.contextRef) {
        untrack(() => props.contextRef)(value);
    }
    const resolvedChildren = children(() => {
        return (<ScrollableContext.Provider value={value}>
        {props.children}
      </ScrollableContext.Provider>);
    });
    createEffect(on(resolvedChildren, onSizeChange));
    let ref, thumbRef;
    return (<div ref={(_ref) => {
            var _a;
            ref = _ref;
            (_a = props.ref) === null || _a === void 0 ? void 0 : _a.call(props, _ref);
        }} class={classNames('scrollable', `scrollable-${axis}`, props.class, props.relative && 'relative', IS_SAFARI && !IS_MOBILE_SAFARI && 'no-scrollbar', ...(props.withBorders === 'manual' ? [
            isScrolledToStart() && 'scrolled-start-manual',
            isScrolledToEnd() && 'scrolled-end-manual',
            isScrolledToStart() && !isScrolledToEnd() && 'scrolled-only-start-manual',
            isScrolledToEnd() && !isScrolledToStart() && 'scrolled-only-end-manual',
            !isScrolledToStart() && !isScrolledToEnd() && 'scrolled-none-manual'
        ] : props.withBorders ? [
            isScrolledToStart() && 'scrolled-start',
            isScrolledToEnd() && 'scrolled-end',
            axis === 'y' && 'scrollable-y-bordered',
            (props.withBorders === 'top' || props.withBorders === 'both') && 'scrollable-y-bordered-top',
            (props.withBorders === 'bottom' || props.withBorders === 'both') && 'scrollable-y-bordered-bottom'
        ] : []))} onScroll={!ignoreScrollEvent() && onScroll} classList={props.classList} style={props.style} onWheel={(axis === 'x' && !IS_TOUCH_SUPPORTED && onWheel) || undefined}>
      {!IS_OVERLAY_SCROLL_SUPPORTED() && axis === 'y' && (<div class="scrollable-thumb-container">
          <div class="scrollable-thumb" classList={{
                'scrollable-thumb--hidden': props.hideThumb
            }} ref={(el) => {
                var _a;
                thumbRef = el;
                (_a = props.thumbRef) === null || _a === void 0 ? void 0 : _a.call(props, el);
            }} onMouseDown={onThumbMouseDown}></div>
        </div>)}
      {resolvedChildren()}
    </div>);
}
