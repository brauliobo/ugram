import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import ChatAppearance from '@components/appearance/ChatAppearance.vue';

export function openAppearance(props, bodyComponent = ChatAppearance, titleLangKey = 'ChangeChatTheme') {
  const popup = createVuePopup({
    bodyComponent,
    bodyProps: {...props, close: () => popup.hide()},
    titleLangKey,
    closable: true,
    testId: 'appearance-popup'
  });
  popup.show();
  return popup;
}
