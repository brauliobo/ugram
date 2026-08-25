import rootScope from '@lib/rootScope';
import wrapSticker from '@components/wrappers/sticker';
export default async function wrapStickerEmoji(options) {
        const { emoji, div, managers = rootScope.managers } = options;
        const doc = await managers.appStickersManager.getAnimatedEmojiSticker(emoji);
        if (!doc) {
            div.classList.add('media-sticker-wrapper');
            throw new Error('no sticker');
        }
        return wrapSticker(Object.assign({ doc, play: true, loop: false }, options));
    }
