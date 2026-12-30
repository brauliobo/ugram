import {VueRegionMode} from '@/vue';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import GroupCallJoinAsPopup from './GroupCallJoinAsPopup.vue';
import '@components/groupCall/groupCall.scss';

export default function showGroupCallJoinAsPopup(options) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const popup = createVuePopup({
      className: 'popup-group-call-join-as',
      closable: true,
      layoutComponent: GroupCallJoinAsPopup,
      layoutProps: {
        options: {
          ...options,
          onSelect: async(peerId, remember) => {
            settled = true;
            resolve({peerId, remember});
            popup.requestClose();
          }
        }
      },
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'group-call-join-as-popup'
    });
    popup.addEventListener('close', () => {
      if(!settled) reject();
    });
    popup.show();
  });
}
