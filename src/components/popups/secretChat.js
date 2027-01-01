import {VueRegionMode} from '@/vue';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import SecretChatPopup from '@components/popups/SecretChatPopup.vue';

export function openSecretChat(userId, name) {
  createVuePopup({
    className: 'popup-secret-chat',
    closable: true,
    layoutComponent: SecretChatPopup,
    layoutProps: {userId, name},
    mode: VueRegionMode.PURE_VAPOR,
    showAvatar: false,
    testId: 'secret-chat'
  }).show();
}
