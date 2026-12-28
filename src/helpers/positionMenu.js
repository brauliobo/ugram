import mediaSizes from '@helpers/mediaSizes';
import I18n from '@lib/langPack';
import clamp from './number/clamp';
import { getAppWindow } from '@helpers/appWindow';
const PADDING_TOP = 8;
const PADDING_BOTTOM = PADDING_TOP;
const PADDING_LEFT = 8;
const PADDING_RIGHT = PADDING_LEFT;
export const DEFAULT_MENU_WINDOW_MARGIN = 16;
const OPPOSITE_SIDE = {
    top: 'bottom',
    bottom: 'top',
    left: 'right',
    right: 'left'
};
function getMenuViewport(menu) {
    const win = menu?.ownerDocument?.defaultView || getAppWindow();
    return {
        width: win?.innerWidth || 0,
        height: win?.innerHeight || 0
    };
}
function canFitSide(triggerBcr, menu, side, mainOffset) {
    const margin = DEFAULT_MENU_WINDOW_MARGIN;
    const viewport = getMenuViewport(menu);
    switch(side) {
        case 'right':
            return triggerBcr.right + mainOffset + menu.clientWidth + margin <= viewport.width;
        case 'left':
            return triggerBcr.left - mainOffset - menu.clientWidth - margin >= 0;
        case 'bottom':
            return triggerBcr.bottom + mainOffset + menu.clientHeight + margin <= viewport.height;
        case 'top':
            return triggerBcr.top - mainOffset - menu.clientHeight - margin >= 0;
    }
}
/**
 * Positions a floating menu next to a trigger element.
 * - `side` is the side of the trigger the menu opens on.
 * - `alignment` aligns the menu along the perpendicular axis.
 * - `offset` is `[x, y]`. The component along the main axis acts as a gap from the trigger,
 *   the perpendicular component nudges along the alignment axis.
 *
 * Sets `left`, `top`, and `transformOrigin` on `menu`. Returns the actually used direction
 * (the side may flip to the opposite if the menu doesn't fit).
 */
export function positionFloatingMenu(triggerBcr, menu, direction, offset = [0, 0]) {
    const [requestedSide, alignment] = direction.split('-');
    const isHorizontalSide = requestedSide === 'left' || requestedSide === 'right';
    const mainOffset = isHorizontalSide ? offset[0] : offset[1];
    const crossOffset = isHorizontalSide ? offset[1] : offset[0];
    // Flip side if it doesn't fit and the opposite does (mirrors the original right/left logic).
    const opposite = OPPOSITE_SIDE[requestedSide];
    const side = canFitSide(triggerBcr, menu, requestedSide, mainOffset) ||
        !canFitSide(triggerBcr, menu, opposite, mainOffset) ?
        requestedSide :
        opposite;
    const margin = DEFAULT_MENU_WINDOW_MARGIN;
    const viewport = getMenuViewport(menu);
    const menuW = menu.clientWidth;
    const menuH = menu.clientHeight;
    const maxLeft = Math.max(margin, viewport.width - menuW - margin);
    const maxTop = Math.max(margin, viewport.height - menuH - margin);
    // Main-axis position.
    let left;
    let top;
    if(side === 'right' || side === 'left') {
        if(side === 'right') {
            left = triggerBcr.right + mainOffset;
        }
        else {
            left = triggerBcr.left - mainOffset - menuW;
        }
        left = clamp(left, margin, maxLeft);
        // Cross axis: vertical.
        if(alignment === 'start') {
            top = triggerBcr.top + crossOffset;
        }
        else if(alignment === 'center') {
            top = triggerBcr.top + triggerBcr.height / 2 - menuH / 2 + crossOffset;
        }
        else {
            top = triggerBcr.bottom - menuH - crossOffset;
        }
        top = clamp(top, margin, maxTop);
    }
    else {
        if(side === 'bottom') {
            top = triggerBcr.bottom + mainOffset;
        }
        else {
            top = triggerBcr.top - mainOffset - menuH;
        }
        top = clamp(top, margin, maxTop);
        // Cross axis: horizontal.
        if(alignment === 'start') {
            left = triggerBcr.left + crossOffset;
        }
        else if(alignment === 'center') {
            left = triggerBcr.left + triggerBcr.width / 2 - menuW / 2 + crossOffset;
        }
        else {
            left = triggerBcr.right - menuW - crossOffset;
        }
        left = clamp(left, margin, maxLeft);
    }
    // Transform origin: corner/edge closest to the trigger.
    let originX;
    let originY;
    const alignmentToPercent = alignment === 'start' ? '0' : alignment === 'center' ? '50%' : '100%';
    if(side === 'right' || side === 'left') {
        originX = side === 'right' ? '0' : '100%';
        originY = alignmentToPercent;
    }
    else {
        originY = side === 'bottom' ? '0' : '100%';
        originX = alignmentToPercent;
    }
    menu.style.right = 'auto';
    menu.style.bottom = 'auto';
    menu.style.left = left + 'px';
    menu.style.top = top + 'px';
    menu.style.transformOrigin = `${originX} ${originY}`;
    return `${side}-${alignment}`;
}
export function getMenuTopPositionForStartDirection(triggerBcr, menu, offset) {
    let top = triggerBcr.top + offset[1];
    const bottom = top + menu.clientHeight;
    if (bottom + DEFAULT_MENU_WINDOW_MARGIN > getAppWindow().innerHeight)
        top -= bottom - getAppWindow().innerHeight + DEFAULT_MENU_WINDOW_MARGIN;
    top = Math.max(top, DEFAULT_MENU_WINDOW_MARGIN);
    return top;
}
export function canMenuFitDirection(triggerBcr, menu, direction, offset) {
    if (direction === 'right') {
        const left = triggerBcr.right + offset[0];
        return left + menu.clientWidth + DEFAULT_MENU_WINDOW_MARGIN <= getAppWindow().innerWidth;
    }
    const right = triggerBcr.left - offset[0];
    return right - menu.clientWidth - DEFAULT_MENU_WINDOW_MARGIN >= 0;
}
export function getMenuLeftPositionForDirection(triggerBcr, menu, direction, offset) {
    if (direction === 'right') {
        let left = triggerBcr.right + offset[0];
        const right = left + menu.clientWidth;
        if (right + DEFAULT_MENU_WINDOW_MARGIN > getAppWindow().innerWidth)
            left -= right - getAppWindow().innerWidth + DEFAULT_MENU_WINDOW_MARGIN;
        return left;
    }
    const right = triggerBcr.left - offset[0];
    let left = right - menu.clientWidth;
    if (left - DEFAULT_MENU_WINDOW_MARGIN < 0)
        left = DEFAULT_MENU_WINDOW_MARGIN;
    return left;
}
export default function positionMenu(e, elem, side, additionalPadding) {
    if (e.touches) {
        e = e.touches[0];
    }
    const { pageX, pageY } = e;
    // let {clientX, clientY} = e;
    // * side mean the OPEN side
    const getScrollWidthFromElement = Array.from(elem.children).find((element) => element.classList.contains('btn-menu-items') || (element.classList.contains('btn-menu-item') && !element.classList.contains('hide'))) || elem;
    let { scrollWidth: menuWidth } = getScrollWidthFromElement;
    const { scrollHeight: menuHeight } = elem;
    // let {innerWidth: windowWidth, innerHeight: windowHeight} = window;
    const rect = getAppWindow().document.body.getBoundingClientRect();
    const windowWidth = rect.width;
    const windowHeight = rect.height;
    menuWidth += getScrollWidthFromElement.offsetLeft * 2;
    let paddingTop = PADDING_TOP, paddingRight = PADDING_RIGHT, paddingBottom = PADDING_BOTTOM, paddingLeft = PADDING_LEFT;
    if (additionalPadding) {
        if (additionalPadding.top)
            paddingTop += additionalPadding.top;
        if (additionalPadding.right)
            paddingRight += additionalPadding.right;
        if (additionalPadding.bottom)
            paddingBottom += additionalPadding.bottom;
        if (additionalPadding.left)
            paddingLeft += additionalPadding.left;
    }
    if (I18n.getIsRTL())
        side = mediaSizes.isMobile ? 'left' : 'right';
    else
        side = mediaSizes.isMobile ? 'right' : 'left';
    let verticalSide = 'top';
    const maxTop = windowHeight - menuHeight - paddingBottom;
    const maxLeft = windowWidth - menuWidth - paddingRight;
    const minTop = paddingTop;
    const minLeft = paddingLeft;
    const getSides = () => {
        return {
            x: {
                left: pageX,
                right: Math.min(maxLeft, pageX - menuWidth)
            },
            intermediateX: side === 'right' ? minLeft : maxLeft,
            // intermediateX: clientX < windowWidth / 2 ? PADDING_LEFT : windowWidth - menuWidth - PADDING_LEFT,
            y: {
                top: pageY,
                bottom: pageY - menuHeight
            },
            // intermediateY: verticalSide === 'top' ? paddingTop : windowHeight - menuHeight - paddingTop,
            // intermediateY: pageY < (windowHeight / 2) ? paddingTop : windowHeight - menuHeight - paddingBottom,
            intermediateY: maxTop
        };
    };
    const sides = getSides();
    const possibleSides = {
        x: {
            left: (sides.x.left + menuWidth + paddingRight) <= windowWidth,
            right: sides.x.right >= paddingLeft
        },
        y: {
            top: (sides.y.top + menuHeight + paddingBottom) <= windowHeight,
            bottom: (sides.y.bottom - paddingBottom) >= paddingBottom
        }
    };
    /* if(side === undefined) {
      if((clientX + menuWidth + PADDING_LEFT) > windowWidth) {
        side = 'right';
      }
    } */
    {
        /* const x = sides.x;
    
        const s = Object.keys(x) as (keyof typeof possibleSides.x)[];
        if(side) {
          s.findAndSplice((s) => s === side);
          s.unshift(side);
        }
    
        const possibleSide = s.find((s) => possibleSides.x[s]); */
        // let left: number;
        /* if(possibleSide) {
          left = x[possibleSide];
          side = possibleSide;
        } else {
          left = sides.intermediateX;
          side = undefined;
        } */
        const left = possibleSides.x[side] ? sides.x[side] : (side = 'center', sides.intermediateX);
        elem.style.left = left + 'px';
    }
    /* if((clientY + menuHeight + PADDING_TOP) > windowHeight) {
      elem.style.top = clamp(clientY - menuHeight, PADDING_TOP, windowHeight - menuHeight - PADDING_TOP) + 'px';
      // elem.style.top = (innerHeight - scrollHeight - PADDING_TOP) + 'px';
      verticalSide = 'bottom';
    } else {
      elem.style.top = Math.max(PADDING_TOP, clientY) + 'px';
      verticalSide = 'top';
    } */
    {
        const top = possibleSides.y[verticalSide] ? sides.y[verticalSide] : (verticalSide = 'center', sides.intermediateY);
        elem.style.top = top + 'px';
    }
    elem.className = elem.className.replace(/(top|center|bottom)-(left|center|right)/g, '');
    elem.classList.add(
    // (verticalSide === 'center' ? verticalSide : (verticalSide === 'bottom' ? 'top' : 'bottom')) +
    (verticalSide === 'center' ? verticalSide : 'bottom') +
        '-' +
        (side === 'center' ? side : ((I18n.getIsRTL() ? side === 'right' : side === 'left') ? 'right' : 'left')));
    return {
        width: menuWidth,
        height: menuHeight
    };
}
export function positionMenuTrigger(trigger, menu, direction, additionalPadding) {
    var _a, _b, _c, _d, _e, _f, _g, _h;
    const triggerRect = trigger.getBoundingClientRect();
    const viewport = getMenuViewport(menu);
    const [directionX, directionY] = direction.split('-');
    if(directionX === 'bottom') {
        const top = triggerRect.top + triggerRect.height + ((_a = additionalPadding === null || additionalPadding === void 0 ? void 0 : additionalPadding.top) !== null && _a !== void 0 ? _a : 0);
        menu.style.top = `${Math.max(top, (_b = additionalPadding === null || additionalPadding === void 0 ? void 0 : additionalPadding.top) !== null && _b !== void 0 ? _b : 0)}px`;
    }
    else {
        const bottom = viewport.height - triggerRect.top + ((_c = additionalPadding === null || additionalPadding === void 0 ? void 0 : additionalPadding.bottom) !== null && _c !== void 0 ? _c : 0);
        menu.style.bottom = `${Math.max(bottom, (_d = additionalPadding === null || additionalPadding === void 0 ? void 0 : additionalPadding.bottom) !== null && _d !== void 0 ? _d : 0)}px`;
    }
    if(directionY === 'right' || directionY === 'center') {
        const left = triggerRect.left + ((_e = additionalPadding === null || additionalPadding === void 0 ? void 0 : additionalPadding.left) !== null && _e !== void 0 ? _e : 0);
        menu.style.left = `${Math.max(left, (_f = additionalPadding === null || additionalPadding === void 0 ? void 0 : additionalPadding.left) !== null && _f !== void 0 ? _f : 0)}px`;
    }
    else {
        const right = viewport.width - triggerRect.left - triggerRect.width - ((_g = additionalPadding === null || additionalPadding === void 0 ? void 0 : additionalPadding.right) !== null && _g !== void 0 ? _g : 0);
        menu.style.right = `${Math.max(right, (_h = additionalPadding === null || additionalPadding === void 0 ? void 0 : additionalPadding.right) !== null && _h !== void 0 ? _h : 0)}px`;
    }
    if (directionY === 'center') {
        menu.style.setProperty('--parent-half-width', (trigger.clientWidth / 2) + 'px');
    }
}
