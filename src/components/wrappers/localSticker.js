var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import lottieLoader from '@lib/lottie/lottieLoader';
import rootScope from '@lib/rootScope';
import wrapSticker from '@components/wrappers/sticker';
export default function wrapLocalSticker(_a) {
    return __awaiter(this, arguments, void 0, function* ({ container, emoji, width, height, assetName, middleware, managers = rootScope.managers, loop = false, autoplay = true }) {
        container || (container = document.createElement('div'));
        container.classList.add('media-sticker-wrapper');
        let playerPromise;
        if (assetName) {
            playerPromise = lottieLoader.loadAnimationAsAsset({
                container,
                loop,
                autoplay,
                width,
                height,
                noCache: true,
                middleware
            }, assetName).then((animation) => {
                return lottieLoader.waitForFirstFrame(animation);
            });
        }
        else if (emoji) {
            const doc = yield managers.appStickersManager.getAnimatedEmojiSticker(emoji);
            if (doc)
                playerPromise = wrapSticker({
                    doc,
                    div: container,
                    loop,
                    play: autoplay,
                    width,
                    height,
                    emoji,
                    managers,
                    middleware
                }).then((result) => {
                    return result.render;
                });
        }
        return { container, promise: playerPromise };
    });
}
