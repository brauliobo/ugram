import {VueRegionMode} from '@/vue';
import {showPickUser2Popup} from './pickUser';
import appImManager from '@lib/appImManager';
import rootScope from '@lib/rootScope';
import {createVuePopup} from './vuePopupLifecycle';
import WebAppPreparedMessagePopup from './WebAppPreparedMessagePopup.vue';
import backend from '@backend';
import {ChatRight} from '@backend/model';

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
    const details = backend.model.keyboard.preparedMessageDetails(message);
    const chosenPeerId = await showPickUser2Popup({
      peerType: ['dialogs', 'contacts'],
      filterPeerTypeBy: (peer) => backend.model.keyboard.matchesInlinePeerTypes(peer, details.peerTypes, botId),
      chatRightsActions: [ChatRight.SEND_INLINE],
      titleLangKey: 'ShareWith'
    }).catch(() => undefined);
    if(!chosenPeerId) return;
    await appImManager.setInnerPeer({peerId: chosenPeerId});
    const queryAndResultIds = backend.model.keyboard.inlineQueryId(details.queryId, message.result.id);
    const sent = await backend.bots.sendInlineResult({
      peerId: chosenPeerId,
      botId,
      queryAndResultIds,
      options: {inlineResult: message.result, ...appImManager.chat.getMessageSendingParams(), clearDraft: true}
    });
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
