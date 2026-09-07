import customProperties from '@helpers/dom/customProperties';
import noop from '@helpers/noop';
import pause from '@helpers/schedulers/pause';
import { applyColorOnContext } from '@lib/lottie/lottiePlayer';
import rootScope from '@lib/rootScope';
import fromLocalThenFetch from '@helpers/fromLocalThenFetch';
import {customEmojiStore, getCachedCustomEmoji} from '@stores/uiQueries';
import wrapSticker from '@components/wrappers/sticker';
export default async function wrapEmojiPattern({ docId, middleware, useHighlightingColor, colorAsOut, container, color, positions, canvasWidth, canvasHeight, emojiSize, onCacheStatus: onCacheStatus }) {
        let doc;
        if (typeof docId === 'object') {
            doc = docId;
        }
        else {
            const result = fromLocalThenFetch(getCachedCustomEmoji(docId), () => customEmojiStore.request(docId));
            if (!result.cached)
                onCacheStatus === null || onCacheStatus === void 0 ? void 0 : onCacheStatus(false);
            doc = await result.result;
        }
        const d = document.createElement('div');
        return wrapSticker({
            doc,
            div: d,
            middleware,
            width: emojiSize,
            height: emojiSize,
            // onlyThumb: true,
            static: true,
            withThumb: false,
            exportLoad: 2,
            useCache: false
        }).then(({ load, downloaded }) => {
            onCacheStatus === null || onCacheStatus === void 0 ? void 0 : onCacheStatus(downloaded);
            return load();
        }).then((result) => {
            const image = result[0];
            if (!image.naturalWidth) {
                console.warn('should wait for image size', image);
                return pause(100).then(() => image);
            }
            return image;
        }).then((image) => {
            const canvas = document.createElement('canvas');
            canvas.classList.add('emoji-pattern-canvas');
            canvas.style.width = `${canvasWidth}px`;
            canvas.style.height = `${canvasHeight}px`;
            const ctx = canvas.getContext('2d');
            const dpr = canvas.dpr = window.devicePixelRatio;
            canvas.width = canvasWidth * dpr;
            canvas.height = canvasHeight * dpr;
            positions.forEach(([x, y, size, alpha]) => {
                ctx.globalAlpha = alpha;
                ctx.drawImage(image, x * dpr, y * dpr, size * dpr, size * dpr);
            });
            ctx.globalAlpha = 1;
            if (useHighlightingColor) {
                color = '#ffffff';
            }
            else if (colorAsOut) {
                color = customProperties.getProperty('message-out-primary-color');
            }
            applyColorOnContext(ctx, color, 0, 0, canvas.width, canvas.height);
            if (container)
                container.prepend(canvas);
            return canvas;
        }).catch(noop);
    }
