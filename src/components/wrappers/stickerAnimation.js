import IS_VIBRATE_SUPPORTED from '@environment/vibrateSupport';
import assumeType from '@helpers/assumeType';
import isInDOM from '@helpers/dom/isInDOM';
import makeError from '@helpers/makeError';
import { getMiddleware } from '@helpers/middleware';
import throttleWithRaf from '@helpers/schedulers/throttleWithRaf';
import windowSize from '@helpers/windowSize';
import wrapSticker from '@components/wrappers/sticker';
export const emojiAnimationContainer = document.createElement('div');
emojiAnimationContainer.classList.add('emoji-animation-container');
const NO_UNMOUNT = false;
export default function wrapStickerAnimation({ size, stickerSize, doc, middleware, target, side, skipRatio, play, managers, fullThumb, withRandomOffset, relativeEffect, loopEffect, onUnmount, scrollable, textColor, animation: preparedAnimation, noOffscreen, addOffsetX: _addOffsetX = 0, addOffsetY: _addOffsetY = 0 }) {
    var _a;
    const animationDiv = document.createElement('div');
    animationDiv.classList.add('emoji-animation');
    // const size = 280;
    animationDiv.style.width = size + 'px';
    animationDiv.style.height = size + 'px';
    let animation;
    const unmountAnimation = () => {
        if (NO_UNMOUNT) {
            return;
        }
        middlewareHelper.destroy();
        const a = animation;
        animation = undefined;
        a === null || a === void 0 ? void 0 : a.remove();
        animationDiv.remove();
        onScroll && scrollable.container.removeEventListener('scroll', onScroll);
        if (a) {
            onUnmount === null || onUnmount === void 0 ? void 0 : onUnmount();
        }
    };
    const middlewareHelper = (_a = middleware === null || middleware === void 0 ? void 0 : middleware.create()) !== null && _a !== void 0 ? _a : getMiddleware();
    middleware = middlewareHelper.get();
    const renderPromise = preparedAnimation ? Promise.resolve(preparedAnimation).then((_animation) => {
        animationDiv.append(..._animation.canvas);
        if (play) {
            _animation.play();
        }
        return _animation;
    }) : wrapSticker({
        div: animationDiv,
        doc,
        middleware,
        withThumb: false,
        needFadeIn: false,
        loop: !!loopEffect,
        width: stickerSize || size,
        height: stickerSize || size,
        play,
        group: 'none',
        skipRatio,
        managers,
        fullThumb,
        isEffect: true,
        textColor,
        noOffscreen
    }).then(({ render }) => render);
    const stickerPromise = renderPromise.then((_animation) => {
        assumeType(_animation);
        if (!middleware()) {
            _animation.remove();
            throw makeError('MIDDLEWARE');
        }
        animation = _animation;
        animation.addEventListener('enterFrame', (frameNo) => {
            if ((!loopEffect && frameNo === animation.maxFrame) || !isInDOM(target)) {
                unmountAnimation();
            }
        });
        animation.addEventListener('destroy', unmountAnimation);
        if (IS_VIBRATE_SUPPORTED) {
            animation.onFirstFrame(() => {
                navigator.vibrate(100);
            });
        }
        animation.onFirstFrame(() => {
            setPosition();
        });
        return animation;
    });
    const generateRandomSigned = (max) => {
        const r = Math.random() * max * 2;
        return r > max ? -r % max : r;
    };
    const randomOffsetX = withRandomOffset ? generateRandomSigned(16) : 0;
    const randomOffsetY = withRandomOffset ? generateRandomSigned(4) : 0;
    const setPosition = () => {
        if (!isInDOM(target)) {
            unmountAnimation();
            return;
        }
        const rect = target.getBoundingClientRect();
        const factor = rect.width / 200;
        const stableOffsetX = side === 'center' ? 0 : 16 * (side === 'right' ? 1 : -1) * factor;
        // const stableOffsetY = side === 'center' ? 0 : -50 * factor;
        const stableOffsetY = side === 'center' ? 0 : 0 * factor;
        const rectX = side === 'right' ? rect.right : rect.left;
        const rectY = rect.top;
        const addOffsetX = (side === 'center' ? (rect.width - size) / 2 : (side === 'right' ? -size : 0)) + stableOffsetX + randomOffsetX + _addOffsetX * (side === 'right' ? 1 : -1);
        const addOffsetY = (side === 'center' || true ? (rect.height - size) / 2 : 0) + stableOffsetY + randomOffsetY + _addOffsetY;
        const x = rectX + addOffsetX;
        const y = rectY + addOffsetY;
        if (y <= -size || y >= windowSize.height) {
            unmountAnimation();
            return;
        }
        if (relativeEffect) {
            if (side !== 'center')
                animationDiv.style[side] = Math.abs(stableOffsetX) * -1 + 'px';
            else
                animationDiv.style.left = addOffsetX + 'px';
            animationDiv.style.top = addOffsetY + 'px';
        }
        else {
            animationDiv.style.top = y + 'px';
            animationDiv.style.left = x + 'px';
        }
    };
    let onScroll;
    if (scrollable) {
        onScroll = throttleWithRaf(setPosition);
        scrollable.container.addEventListener('scroll', onScroll);
    }
    // setPosition();
    if (relativeEffect) {
        animationDiv.classList.add('is-relative');
        target.parentElement.append(animationDiv);
    }
    else {
        emojiAnimationContainer.append(animationDiv);
    }
    return { animationDiv, stickerPromise };
}
