import {MUTE_UNTIL} from '@appManagers/constants';
import {createVuePopup, withCancelButton} from '@components/popups/vuePopupLifecycle';
import tsNow from '@helpers/tsNow';
import './peer.scss';
import '@components/popups/mute.scss';

const ONE_HOUR = 3600;

export const MUTE_OPTIONS = [
  {value: ONE_HOUR, langPackKey: 'ChatList.Mute.1Hour'},
  {value: ONE_HOUR * 4, langPackKey: 'ChatList.Mute.4Hours'},
  {value: ONE_HOUR * 8, langPackKey: 'ChatList.Mute.8Hours'},
  {value: ONE_HOUR * 24, langPackKey: 'ChatList.Mute.1Day'},
  {value: ONE_HOUR * 24 * 3, langPackKey: 'ChatList.Mute.3Days'},
  {value: -1, langPackKey: 'ChatList.Mute.Forever'}
];

export default class PopupMute {
  constructor(peerId, threadId, communityId, options = {}) {
    this.popup = createVuePopup({
      animateApp: options.animateApp,
      buttons: withCancelButton([{
        langKey: 'ChatList.Context.Mute',
        testId: 'mute-confirm',
        callback: (_, __, selectedRadio) => {
          const muteUntil = selectedRadio === -1 ? MUTE_UNTIL : tsNow(true) + selectedRadio;
          if(communityId) {
            return this.popup.managers.appCommunitiesManager.muteCommunity(communityId, muteUntil);
          }
          return this.popup.managers.appMessagesManager.mutePeer({peerId, muteUntil, threadId});
        }
      }]),
      className: 'popup-peer popup-mute',
      communityId,
      communityPeerId: communityId?.toPeerId(true),
      communityTitle: options.communityTitle || '',
      managers: options.managers,
      navigation: options.navigation,
      peerId: communityId ? undefined : peerId,
      radioOptions: MUTE_OPTIONS,
      selectedRadio: -1,
      showAvatar: options.showAvatar,
      testId: options.testId || 'mute-popup',
      threadId,
      titleLangKey: 'Notifications'
    });
    this.popup.show();
    this.managers = this.popup.managers;
  }

  addEventListener(...args) {
    return this.popup.addEventListener(...args);
  }

  show(...args) {
    return this.popup.show(...args);
  }

  hide() {
    this.popup.hide();
  }

  destroy() {
    this.popup.destroy();
  }

  get destroyed() {
    return this.popup.destroyed;
  }
}
