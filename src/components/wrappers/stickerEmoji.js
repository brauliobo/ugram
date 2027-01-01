import wrapSticker from '@components/wrappers/sticker';
import backend from '@backend';

export default async function wrapStickerEmoji(options) {
  const {emoji, div} = options;
  const doc = await backend.stickers.getAnimatedEmojiSticker(emoji);
  if(!doc) {
    div.classList.add('media-sticker-wrapper');
    div.textContent = emoji;
    return;
  }
  return wrapSticker({doc, play: true, loop: false, ...options});
}
