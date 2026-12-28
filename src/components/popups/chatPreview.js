import ChatPreviewPopup from '@components/popups/ChatPreviewPopup.vue';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import {VueRegionMode} from '@/vue';
import {NULL_PEER_ID} from '@appManagers/constants';
import mediaSizes from '@helpers/mediaSizes';
import {chatPreviewAnchorFromDialogRow} from '@components/popups/chatPreviewModel';

export {chatPreviewAnchorFromDialogRow};

export const CHAT_PREVIEW_POPUP_KIND = Symbol('chat-preview-popup');

let activePopup;

export default function showChatPreviewPopup(options) {
  if(!options.peerId || options.peerId === NULL_PEER_ID) return;

  activePopup?.hide();
  const popup = createVuePopup({
    animateApp: mediaSizes.isMobile,
    className: `popup-chat-preview${mediaSizes.isMobile ? '' : ' no-overlay'}`,
    layoutComponent: ChatPreviewPopup,
    layoutProps: {options},
    managers: options.managers,
    mode: VueRegionMode.PURE_VAPOR,
    overlayClosable: true,
    testId: options.testId || 'chat-preview-popup',
    titleLangKey: 'ChatList.Context.Preview'
  });
  activePopup = popup;
  popup.addEventListener('closeAfterTimeout', () => {
    if(activePopup === popup) activePopup = undefined;
  });
  popup.show();
}
