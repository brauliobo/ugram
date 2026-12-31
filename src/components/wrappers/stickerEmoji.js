import rootScope from '@lib/rootScope';
import wrapSticker from '@components/wrappers/sticker';
import backend from '@backend';
export default async function wrapStickerEmoji(options) {
        const { emoji, div, managers } = options;
        const doc = await backend.stickers.getAnimatedEmojiSticker(emoji);
        if (!doc) {
            div.classList.add('media-sticker-wrapper');
            throw new Error('no sticker');
        }
        return wrapSticker(Object.assign({ doc, play: true, loop: false }, options));
    }
