import {VueRegionMode} from '@/vue';
import animationIntersector from '@components/animationIntersector';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import appImManager from '@lib/appImManager';

const ANIMATION_GROUP = 'STICKERS-POPUP';
export const STICKERS_POPUP_KIND = Symbol('stickers-popup');

const activeStickersPopups = new Set();

export function hideStickersPopups() {
  for(const popup of [...activeStickersPopups]) {
    popup.hide();
  }
}

export default async function showStickersPopup(stickerSetInput, isEmojisInitial, chatInput = appImManager.chat?.input) {
  const {default: StickersPopup} = await import('@components/popups/StickersPopup.vue');
  const deferredCloseCallbacks = [];
  let popup;
  popup = createVuePopup({
    animateApp: false,
    className: 'popup-stickers old',
    closable: true,
    layoutComponent: StickersPopup,
    layoutProps: {
      animationGroup: ANIMATION_GROUP,
      chatInput,
      deferredCloseCallbacks,
      isEmojisInitial,
      stickerSetInput
    },
    mode: VueRegionMode.PURE_VAPOR,
    overlayClosable: true,
    showAvatar: false,
    testId: 'stickers-popup'
  });

  activeStickersPopups.add(popup);
  popup.addEventListener('closeAfterTimeout', () => {
    activeStickersPopups.delete(popup);
    animationIntersector.checkAnimations2(false);
    deferredCloseCallbacks.splice(0).forEach((cb) => cb());
  });

  animationIntersector.checkAnimations2(true, ANIMATION_GROUP);
  popup.show();
  return popup;
}
