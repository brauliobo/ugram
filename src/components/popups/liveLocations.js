import {VueRegionMode} from '@/vue';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import LiveLocations from '@components/popups/LiveLocations.vue';
import appImManager from '@lib/appImManager';

export default function showLiveLocations(peerId) {
  const popup = createVuePopup({
    titleLangKey: 'LiveLocations',
    bodyComponent: LiveLocations,
    bodyProps: {
      peerId,
      onSelect(lastMsgId) {
        popup.hide();
        appImManager.setInnerPeer({peerId, lastMsgId});
      }
    },
    closable: true,
    mode: VueRegionMode.PURE_VAPOR,
    showAvatar: false,
    testId: 'live-locations'
  });
  popup.show();
}
