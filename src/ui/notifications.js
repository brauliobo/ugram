import {getPeerDisplayName} from '@helpers/peerDisplayName';
import limitSymbols from '@helpers/string/limitSymbols';
import I18n from '@lib/langPack';
import {NOTIFICATION_BADGE_PATH} from '@config/notifications';
import createNotificationImage from '@helpers/createNotificationImage';
import backend from '@backend';
import {IS_MOBILE} from '@environment/userAgent';
import singleInstance from '@lib/singleInstance';

export default {
  isDeactivated: () => !!singleInstance.deactivatedReason,
  pushLabels() {
    return {
      push_action_mute1d: I18n.format(IS_MOBILE ? 'PushNotification.Action.Mute1d.Mobile' : 'PushNotification.Action.Mute1d', true),
      push_action_settings: I18n.format(IS_MOBILE ? 'PushNotification.Action.Settings.Mobile' : 'PushNotification.Action.Settings', true),
      push_message_nopreview: I18n.format('PushNotification.Message.NoPreview', true),
      push_message_error: I18n.format('PushNotification.Message.Refreshing', true)
    };
  },
  async incomingCall({accountNumber, peerId, peer}) {
    const rawTitle = getPeerDisplayName(peer, {
      fallback: I18n.format('HiddenName', true)
    });
    const title = limitSymbols(rawTitle, 20, 20);
    return new Notification(title, {
      body: I18n.format('Call.StatusCalling', true),
      icon: await createNotificationImage(peerId, title, backend.forAccount(accountNumber)),
      badge: NOTIFICATION_BADGE_PATH
    });
  }
};
