var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import customProperties from '@helpers/dom/customProperties';
import noop from '@helpers/noop';
import pause from '@helpers/schedulers/pause';
import { applyColorOnContext } from '@lib/lottie/lottiePlayer';
import rootScope from '@lib/rootScope';
import wrapSticker from '@components/wrappers/sticker';
export default function wrapEmojiPattern(_a) {
    return __awaiter(this, arguments, void 0, function* ({ docId, middleware, useHighlightingColor, colorAsOut, container, color, positions, canvasWidth, canvasHeight, emojiSize, onCacheStatus: onCacheStatus }) {
        let doc;
        if (typeof docId === 'object') {
            doc = docId;
        }
        else {
            const result = yield rootScope.managers.acknowledged.appEmojiManager.getCustomEmojiDocument(docId);
            if (!result.cached)
                onCacheStatus === null || onCacheStatus === void 0 ? void 0 : onCacheStatus(false);
            doc = yield result.result;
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
    });
}
