import {VueRegionMode} from '@/vue';
import ReassignBoostPopup from '@components/popups/ReassignBoostPopup.vue';
import {createVuePopup} from '@components/popups/vuePopupLifecycle';
import rootScope from '@lib/rootScope';
import '@components/popups/boost.scss';
import '@components/popups/boostsViaGifts.scss';
import '@components/popups/chatlistInvite.scss';
import '@components/popups/forward.scss';

export default class PopupReassignBoost {
  constructor(peerId, myBoosts, appConfig) {
    this.peerId = peerId;
    this.myBoosts = myBoosts;
    this.appConfig = appConfig;
    this.popup = createVuePopup({
      className: 'popup-forward popup-chatlist-invite popup-boost',
      closable: true,
      layoutComponent: ReassignBoostPopup,
      layoutProps: {
        peerId,
        myBoosts,
        appConfig
      },
      managers: rootScope.managers,
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'reassign-boost-popup'
    });
    this.popup.show();
  }

  hide() {
    this.popup.hide();
  }

  hideWithCallback(callback) {
    this.popup.hideWithCallback(callback);
  }

  forceHide() {
    this.popup.forceHide();
  }

  destroy() {
    this.popup.destroy();
  }

  addEventListener(...args) {
    return this.popup.addEventListener(...args);
  }

  dispatchEvent(...args) {
    return this.popup.dispatchEvent(...args);
  }
}
