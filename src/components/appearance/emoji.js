import backend from '@backend';
import {openCustomEmojiPicker} from '@components/sidebarLeft/emojiStatusPicker';
import {toastNew} from '@components/toast';
import canvasToBlob from '@helpers/canvas/canvasToBlob';
import createStickerFrameByFrameRenderer from '@components/mediaEditor/finalRender/createStickerFrameByFrameRenderer';

export function pickAppearanceEmoji(anchor, catalog, select) {
  openCustomEmojiPicker(anchor, {
    mainSets: catalog,
    canUsePremiumEmojiAlways: true,
    onClick: (emoji) => select(emoji.docId).catch(() => toastNew({langPackKey: 'ChatAppearanceError'}))
  });
}

export function pickEmojiPhoto(anchor, group, options) {
  const catalog = () => group ? backend.account.getGroupPhotoEmojis() : backend.account.getProfilePhotoEmojis();
  pickAppearanceEmoji(anchor, catalog, async(docId) => {
    const doc = await backend.stickers.getCustomEmoji(docId);
    const renderer = createStickerFrameByFrameRenderer(doc.sticker);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 640;
    const context = canvas.getContext('2d');
    const gradient = context.createLinearGradient(0, 0, 640, 640);
    gradient.addColorStop(0, '#64ccff');
    gradient.addColorStop(1, '#7462df');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 640, 640);
    try {
      await renderer.init(doc, 384);
      await renderer.renderFrame(0);
      context.drawImage(renderer.getRenderedFrame(), 128, 128, 384, 384);
    } finally {
      renderer.destroy();
    }
    const blob = await canvasToBlob(canvas, 'image/png');
    const {openAvatarEditorWithFile} = await import('@components/avatarEdit');
    await openAvatarEditorWithFile(blob, options);
  });
}
