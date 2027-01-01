import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import backend from '@backend';

export function canEditPack(set) {
  const details = backend.model.media.stickerSetDetails(set);
  return details?.creator && !details.masks && !backend.model.media.isStickerSetEmojis(set);
}

export async function showStickerEditor({set, source} = {}) {
  const {default: StickerEditor} = await import('@components/popups/StickerEditor.vue');
  const popup = createVuePopup({
    bodyComponent: StickerEditor,
    bodyProps: {set, source, close: () => popup.hide()},
    closable: true,
    showAvatar: false,
    testId: 'sticker-editor',
    titleLangKey: set ? 'EditStickerPack' : source ? 'StickerAdd' : 'NewStickerPack'
  });
  popup.show();
}
