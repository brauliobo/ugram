import {animate} from '@helpers/animation';
import deferredPromise from '@helpers/cancellablePromise';
import {unwrapEasing} from '@helpers/easings';
import themeController from '@helpers/themeController';
import {logger} from '@lib/logger';
import {drawImageFromSource} from '@components/messageSpoilerOverlay/drawImageFromSource';
export const UnwrapEasing = unwrapEasing;
export const UNWRAPPED_TIMEOUT_MS = 10e3;
export const OVERLAY_HEIGHT_STEP = 256;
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
}
// * the worker's dust (`dust`) gathers into the letters on the way, which takes longer than the classic reveal of the
// * legacy path
const DUST_SLOWDOWN = 1.7;

export function getTimeForDist(dist, dust) {
  return Math.max(600, Math.sqrt((dist / 160)) * 350) * (dust ? DUST_SLOWDOWN : 1);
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
export async function waitResizeToBePainted(resizeEntry) {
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

export function getOverlaySize(rect, dpr) {
  return {
    width: Math.round(rect.width * dpr),
    height: Math.round(Math.ceil(rect.height / OVERLAY_HEIGHT_STEP) * OVERLAY_HEIGHT_STEP * dpr)
  };
}

export function getSpoilerSpanRects(messageElement, parentElement) {
  const parentRect = parentElement.getBoundingClientRect();
  const spoilers = Array.from(messageElement.querySelectorAll('.spoiler-text'));
  return adjustSpaceBetweenCloseRects(
    spoilers.flatMap((spoiler) => getCustomDOMRectsForSpoilerSpan(spoiler, parentRect))
  );
}

export function getOverlayBackgroundColor(messageElement) {
  const targetElement = messageElement.parentElement;
  return targetElement ? window.getComputedStyle(targetElement).backgroundColor : 'transparent';
}

export function buildSpoilerGlyphsKey(messageElement, spanRects, width, height) {
  const text = Array.from(messageElement.querySelectorAll('.spoiler-text'), (span) => span.textContent).join('\n');
  const rectsKey = spanRects
    .map((spanRect) => Math.round(spanRect.left) + ',' + Math.round(spanRect.top) + ',' + Math.round(spanRect.width))
    .join(';');
  return width + 'x' + height + ':' + text + ':' + rectsKey;
}

export function drawSpoilerRects({
  ctx,
  offScreenCtx,
  offScreenCanvas,
  spanRects,
  backgroundColor,
  particleColor,
  sourceCanvas,
  clickCoordinates,
  unwrapProgress,
  dpr
}) {
  if(!spanRects) return;
  const timesDpr = (...values) => values.map((value) => value * dpr);

  for(const rect of spanRects) {
    const x = rect.left;
    const y = Math.max(0, rect.top);
    const dw = rect.width;
    const dh = rect.height;

    ctx.fillStyle = rect.color || backgroundColor;
    ctx.fillRect(...timesDpr(x, y, dw, dh));

    if(!sourceCanvas) continue;

    offScreenCtx.clearRect(...timesDpr(x, y, dw, dh));
    if(!clickCoordinates) {
      drawImageFromSource(offScreenCtx, sourceCanvas, ...timesDpr(x, y, dw, dh, x, y, dw, dh));
    } else {
      const scaledProgress = unwrapProgress ** 2 * 0.4;
      drawImageFromSource(
        offScreenCtx,
        sourceCanvas,
        ...timesDpr(
          x + (clickCoordinates[0] - x) * scaledProgress,
          y + (clickCoordinates[1] - y) * scaledProgress,
          dw * (1 - scaledProgress),
          dh * (1 - scaledProgress),
          x,
          y,
          dw,
          dh
        )
      );
    }

    offScreenCtx.globalCompositeOperation = 'source-atop';
    offScreenCtx.fillStyle = particleColor;
    offScreenCtx.fillRect(...timesDpr(x, y, dw, dh));
    offScreenCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(offScreenCanvas, ...timesDpr(x, y, dw, dh, x, y, dw, dh));
  }
}

export function drawSpoilerClippingCircle({ctx, clickCoordinates, maxDist, unwrapProgress, dpr}) {
  if(!clickCoordinates || !maxDist) return;
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = 'white';
  ctx.shadowBlur = maxDist / 3.5 * dpr * unwrapProgress;
  ctx.shadowColor = 'white';
  ctx.beginPath();
  ctx.arc(clickCoordinates[0] * dpr, clickCoordinates[1] * dpr, maxDist * unwrapProgress * dpr, 0, 2 * Math.PI);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';
  ctx.restore();
}
