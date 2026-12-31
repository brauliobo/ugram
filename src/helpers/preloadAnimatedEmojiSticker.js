import appDownloadManager from '@lib/appDownloadManager';
import lottieLoader from '@lib/lottie/lottieLoader';
import rootScope from '@lib/rootScope';
import { getEmojiToneIndex } from '@vendor/emoji';
import mediaSizes from '@helpers/mediaSizes';
import { getMiddleware } from '@helpers/middleware';
import { saveLottiePreviewFromPlayer } from '@helpers/saveLottiePreview';
import backend from '@backend';
export default function preloadAnimatedEmojiSticker(emoji, width, height) {
    return backend.stickers.preloadAnimatedEmojiSticker(emoji).then(({ doc }) => {
        if (!doc) {
            return;
        }
        return appDownloadManager.downloadMedia({ media: doc })
            .then(async (blob) => {
            const mediaSize = mediaSizes.active.emojiSticker;
            const toneIndex = getEmojiToneIndex(emoji);
            const middlewareHelper = getMiddleware();
            const animation = await lottieLoader.loadAnimationWorker({
                container: undefined,
                animationData: blob,
                width: width !== null && width !== void 0 ? width : mediaSize.width,
                height: height !== null && height !== void 0 ? height : mediaSize.height,
                name: 'doc' + doc.id,
                autoplay: false,
                loop: false,
                toneIndex,
                group: 'none',
                middleware: middlewareHelper.get()
            });
            animation.addEventListener('firstFrame', () => {
                saveLottiePreviewFromPlayer(doc, animation, toneIndex).finally(() => {
                    middlewareHelper.destroy();
                });
            }, { once: true });
        });
    });
}
