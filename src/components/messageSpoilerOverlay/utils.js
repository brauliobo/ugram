var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { animate } from '@helpers/animation';
import deferredPromise from '@helpers/cancellablePromise';
import { unwrapEasing } from '@helpers/easings';
import themeController from '@helpers/themeController';
import { logger } from '@lib/logger';
export const UnwrapEasing = unwrapEasing;
const MAX_SPACE_BETWEEN_SPOILER_LINES = 2;
const RESIZE_PAINT_CHECK_ATTEMPTS = 100;
const RESIZE_PAINT_SKIP_FRAMES = 5;
const GENEROUS_COMPARISON_ERROR = 0.1;
export function getInnerCustomRect(parentRect, rect) {
    return {
        left: Math.floor(rect.left - parentRect.left),
        top: Math.floor(rect.top - parentRect.top),
        width: Math.ceil(rect.width + 0.99),
        height: Math.ceil(rect.height + 0.99)
    };
}
export function getActualRectForCustomRect(parentRect, rect) {
    return {
        left: parentRect.left + rect.left,
        top: parentRect.top + rect.top,
        width: rect.width,
        height: rect.height
    };
}
export function computeMaxDistToMargin(e, parentRect, rects) {
    const actualRects = rects.map((rect) => getActualRectForCustomRect(parentRect, rect));
    return Math.max(...actualRects.map((rect) => Math.max(Math.hypot(e.clientX - rect.left, e.clientY - rect.top), Math.hypot(e.clientX - rect.left, e.clientY - (rect.top + rect.height)), Math.hypot(e.clientX - (rect.left + rect.width), e.clientY - rect.top), Math.hypot(e.clientX - (rect.left + rect.width), e.clientY - (rect.top + rect.height)))));
    ;
}
export function getTimeForDist(dist) {
    return Math.max(600, Math.sqrt((dist / 160)) * 350);
}
export function toDOMRectArray(list) {
    const result = [];
    for (let i = 0; i < list.length; i++) {
        result.push(list.item(i));
    }
    return result;
}
export function isMouseCloseToAnySpoilerElement(e, parentElement, spanRects) {
    const overlayRect = parentElement.getBoundingClientRect();
    for (const rect of spanRects) {
        const actualRect = getActualRectForCustomRect(overlayRect, rect);
        if (actualRect.left <= e.clientX &&
            e.clientX <= actualRect.left + actualRect.width &&
            actualRect.top <= e.clientY &&
            e.clientY <= actualRect.top + actualRect.height)
            return true;
    }
    return false;
}
export function getParticleColor() {
    return themeController.isNight() ? 'white' : '#101010';
}
const resizeLog = logger('resize-paint');
// The element is not immediately the size we need after the resize callback was triggered, so we need to wait until the changes are applied in the DOM
export function waitResizeToBePainted(resizeEntry) {
    return __awaiter(this, void 0, void 0, function* () {
        const deferred = deferredPromise();
        let attempts = 0;
        let skip = -1;
        const entryRect = resizeEntry.contentRect;
        animate(() => {
            skip = (skip + 1) % RESIZE_PAINT_SKIP_FRAMES;
            if (skip)
                return true;
            const targetRect = resizeEntry.target.getBoundingClientRect();
            if (Math.abs(targetRect.width - entryRect.width) < GENEROUS_COMPARISON_ERROR &&
                Math.abs(targetRect.height - entryRect.height) < GENEROUS_COMPARISON_ERROR) {
                deferred.resolve();
                resizeLog('Resize was painted after attempts :>> ', attempts);
                return;
            }
            return attempts++ < RESIZE_PAINT_CHECK_ATTEMPTS || deferred.reject();
        });
        return deferred;
    });
}
function parseRgba(rgba) {
    var _a;
    const match = rgba.match(/rgba?\((\d+), (\d+), (\d+),?\s?(\d?.?\d+)?\)/);
    if (!match)
        return {
            r: 0, g: 0, b: 0, a: 0
        };
    return {
        r: parseInt(match[1], 10),
        g: parseInt(match[2], 10),
        b: parseInt(match[3], 10),
        a: parseFloat((_a = match[4]) !== null && _a !== void 0 ? _a : '1')
    };
}
function blendColors(base, overlay) {
    const blendedAlpha = overlay.a + base.a * (1 - overlay.a);
    const r = Math.round((overlay.a * overlay.r + base.a * base.r * (1 - overlay.a)) / blendedAlpha);
    const g = Math.round((overlay.a * overlay.g + base.a * base.g * (1 - overlay.a)) / blendedAlpha);
    const b = Math.round((overlay.a * overlay.b + base.a * base.b * (1 - overlay.a)) / blendedAlpha);
    return {
        r,
        g,
        b,
        a: blendedAlpha
    };
}
export function computeFinalBackgroundColor(element) {
    let color = { r: 0, g: 0, b: 0, a: 0 };
    let maxDepth = 10;
    while (element && color.a < 1 && maxDepth--) {
        const bgColor = window.getComputedStyle(element).backgroundColor;
        if (bgColor !== 'rgba(0, 0, 0, 0)' && bgColor !== 'transparent') {
            const rgba = parseRgba(bgColor);
            color = blendColors(rgba, color);
        }
        element = element.parentElement;
    }
    return color.a === 1 ? `rgb(${color.r}, ${color.g}, ${color.b})` : undefined;
}
export function getCustomDOMRectsForSpoilerSpan(el, parentRect) {
    const color = computeFinalBackgroundColor(el);
    const originalRects = toDOMRectArray(el.getClientRects());
    const normalizedRects = originalRects
        .map((spoilerRect) => getInnerCustomRect(parentRect, spoilerRect))
        .map((rect) => (Object.assign(Object.assign({}, rect), { color })));
    let blockquote;
    if (blockquote = el.closest('blockquote')) {
        const bqRect = blockquote.getBoundingClientRect();
        return normalizedRects
            // Blockquote collapsed case
            .filter((rect) => rect.top + parentRect.top + rect.height < bqRect.bottom);
    }
    return normalizedRects;
}
export function adjustSpaceBetweenCloseRects(rects) {
    rects = [...rects].sort((a, b) => a.top - b.top);
    for (let idx = 0; idx < rects.length - 1; idx++) {
        const rect = rects[idx];
        let nextIdx = idx;
        while (++nextIdx < rects.length) {
            const nextRect = rects[nextIdx];
            const dist = nextRect.top - (rect.top + rect.height);
            if (dist <= MAX_SPACE_BETWEEN_SPOILER_LINES) {
                if (dist < 0)
                    continue;
                const flooredHalfDist = Math.floor(dist / 2); //  try to make whole pixels
                const restHalfDist = dist - flooredHalfDist;
                rects[nextIdx] = Object.assign(Object.assign({}, nextRect), { top: nextRect.top - flooredHalfDist, height: nextRect.height + flooredHalfDist });
                rects[idx] = Object.assign(Object.assign({}, rect), { height: rect.height + restHalfDist });
            }
            else
                break;
        }
    }
    return rects;
}
