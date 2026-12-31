import lottieLoader from '@lib/lottie/lottieLoader';
import rootScope from '@lib/rootScope';
import wrapSticker from '@components/wrappers/sticker';
import backend from '@backend';
export default async function wrapLocalSticker({ container, emoji, width, height, assetName, middleware, managers, loop = false, autoplay = true }) {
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
            const doc = await backend.stickers.getAnimatedEmojiSticker(emoji);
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
    }
