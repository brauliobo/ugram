import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import {VueRegionMode} from '@/vue';
import mediaSizes from '@helpers/mediaSizes';
import {chatPreviewAnchorFromDialogRow} from '@components/popups/chatPreviewModel';
import {NULL_PEER_ID} from '@backend/constants';

export {chatPreviewAnchorFromDialogRow};

export const CHAT_PREVIEW_POPUP_KIND = Symbol('chat-preview-popup');

let activePopup;

export default async function showChatPreviewPopup(options) {
  if(!options.peerId || options.peerId === NULL_PEER_ID) return;

  const {default: ChatPreviewPopup} = await import('@components/popups/ChatPreviewPopup.vue');
  activePopup?.hide();
  const popup = createVuePopup({
    animateApp: mediaSizes.isMobile,
    className: `popup-chat-preview${mediaSizes.isMobile ? '' : ' no-overlay'}`,
    layoutComponent: ChatPreviewPopup,
    layoutProps: {options},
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
