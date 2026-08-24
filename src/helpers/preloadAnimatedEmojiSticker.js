var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import appDownloadManager from '@lib/appDownloadManager';
import lottieLoader from '@lib/lottie/lottieLoader';
import rootScope from '@lib/rootScope';
import { getEmojiToneIndex } from '@vendor/emoji';
import mediaSizes from '@helpers/mediaSizes';
import { getMiddleware } from '@helpers/middleware';
import { saveLottiePreviewFromPlayer } from '@helpers/saveLottiePreview';
export default function preloadAnimatedEmojiSticker(emoji, width, height) {
    return rootScope.managers.appStickersManager.preloadAnimatedEmojiSticker(emoji).then(({ doc }) => {
        if (!doc) {
            return;
        }
        return appDownloadManager.downloadMedia({ media: doc })
            .then((blob) => __awaiter(this, void 0, void 0, function* () {
            const mediaSize = mediaSizes.active.emojiSticker;
            const toneIndex = getEmojiToneIndex(emoji);
            const middlewareHelper = getMiddleware();
            const animation = yield lottieLoader.loadAnimationWorker({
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
        }));
    });
}
