import {VueRegionMode} from '@/vue';
import animationIntersector from '@components/animationIntersector';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import StickersPopup from '@components/popups/StickersPopup.vue';
import appImManager from '@lib/appImManager';
import rootScope from '@lib/rootScope';

const ANIMATION_GROUP = 'STICKERS-POPUP';
export const STICKERS_POPUP_KIND = Symbol('stickers-popup');

const activeStickersPopups = new Set();

export function hideStickersPopups() {
  for(const popup of [...activeStickersPopups]) {
    popup.hide();
  }
}

export default function showStickersPopup(stickerSetInput, isEmojisInitial, chatInput = appImManager.chat?.input) {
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
    managers: rootScope.managers,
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
