import {VueRegionMode} from '@/vue';
import {showPickUser2Popup} from './pickUser';
import appImManager from '@lib/appImManager';
import generateQId from '@appManagers/utils/inlineBots/generateQId';
import rootScope from '@lib/rootScope';
import {createVuePopup} from './vuePopupLifecycle';
import WebAppPreparedMessagePopup from './WebAppPreparedMessagePopup.vue';

export default class PopupWebAppPreparedMessage {
  constructor(options = {}) {
    this.options = options;
    this.finished = false;
    this.popup = createVuePopup({
      className: 'popup-web-app-prepared-message',
      closable: true,
      layoutComponent: WebAppPreparedMessagePopup,
      layoutProps: {
        ...options,
        onShare: () => this.share(),
        onCancel: () => this.cancel()
      },
      managers: rootScope.managers,
      mode: VueRegionMode.PURE_VAPOR,
      overlayClosable: true,
      showAvatar: false,
      testId: 'web-app-prepared-message-popup'
    });
    this.popup.addEventListener('close', () => {
      if(!this.finished) this.cancel();
    });
  }

  async share() {
    const {message, botId} = this.options;
    const availableTypes = new Set(message.peer_types.map((item) => item._));
    const chosenPeerId = await showPickUser2Popup({
      peerType: ['dialogs', 'contacts'],
      filterPeerTypeBy: (peer) => {
        if(peer._ === 'user') {
          if(peer.id === botId && availableTypes.has('inlineQueryPeerTypeSameBotPM')) return true;
          if(peer.pFlags?.bot && availableTypes.has('inlineQueryPeerTypeBotPM')) return true;
          return availableTypes.has('inlineQueryPeerTypePM');
        }
        if(peer._ === 'chat') return availableTypes.has('inlineQueryPeerTypeChat');
        if(peer._ === 'channel') {
          if(peer.pFlags?.broadcast) return availableTypes.has('inlineQueryPeerTypeBroadcast');
          if(peer.pFlags?.megagroup) return availableTypes.has('inlineQueryPeerTypeChat');
        }
        return false;
      },
      chatRightsActions: ['send_inline']
    }).catch(() => undefined);
    if(!chosenPeerId) return;
    await appImManager.setInnerPeer({peerId: chosenPeerId});
    const queryAndResultIds = generateQId(message.query_id, message.result.id);
    const sent = await this.popup.managers.appInlineBotsManager.sendInlineResult(
      chosenPeerId,
      botId,
      queryAndResultIds,
      {inlineResult: message.result, ...appImManager.chat.getMessageSendingParams(), clearDraft: true}
    );
    if(!sent) return;
    this.finished = true;
    this.popup.dispatchEvent('finish');
    this.popup.hide();
  }

  cancel() {
    if(this.finished) return;
    this.finished = true;
    this.popup.dispatchEvent('finish', 'USER_DECLINED');
    this.popup.hide();
  }

  show() {
    this.popup.show();
    return this;
  }

  addEventListener(...args) {
    return this.popup.addEventListener(...args);
  }

  hide() {
    this.popup.hide();
  }

  forceHide() {
    this.popup.forceHide();
  }
}
