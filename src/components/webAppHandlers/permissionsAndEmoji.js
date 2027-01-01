import requireDelivery from '@helpers/requireDelivery';
import PopupPremium from '@components/popups/premium';
import PopupWebAppEmojiStatusAccess from '@components/popups/webAppEmojiStatusAccess';
import {PopupWebAppPhoneAccess, PopupWebAppWriteAccess} from '@components/popups/webAppPermission';
import {toastNew} from '@components/toast';
import tsNow from '@helpers/tsNow';
import {
  debouncePopupMethod,
  dispatchWebViewEvent,
  getBotId,
  getBotPeerId,
  getBotTitleText
} from './helpers';
import backend from '@backend';
import {StickerSetRefKind} from '@backend/model';

function waitPermissionPopup(popup) {
  return new Promise((resolve) => {
    popup.addEventListener('finish', (granted) => {
      resolve(!!granted);
    });
  });
}

export function createPermissionsAndEmojiHandlers(webApp) {
  const requestWriteAccess = debouncePopupMethod(webApp, async() => {
    const botId = getBotId(webApp);
    const botPeerId = getBotPeerId(webApp);
    let status = 'allowed';
    try {
      const canSendMessage = await backend.bots.canSendMessage(botId);
      if(!canSendMessage) {
        const botTitle = await getBotTitleText(webApp);
        const popup = new PopupWebAppWriteAccess({botId: botPeerId, botTitle});
        const granted = await waitPermissionPopup(popup);
        if(!granted) {
          status = 'cancelled';
        } else {
          await backend.bots.allowSendMessage(botId);
        }
      }
    } catch{
      status = 'cancelled';
    }
    dispatchWebViewEvent(webApp, 'write_access_requested', {status});
  }, 'write_access_requested', {status: 'cancelled'});

  const requestPhone = debouncePopupMethod(webApp, async() => {
    const botId = getBotId(webApp);
    const botPeerId = getBotPeerId(webApp);
    let status = 'sent';
    try {
      const botTitle = await getBotTitleText(webApp);
      const popup = new PopupWebAppPhoneAccess({botId: botPeerId, botTitle});
      const granted = await waitPermissionPopup(popup);
      if(!granted) {
        status = 'cancelled';
      } else {
        await backend.bots.unblock(botId);
        await requireDelivery(backend.messages.sendContact({
          peerId: botPeerId,
          contactPeerId: backend.session.peekMyId()
        }));
      }
    } catch{
      status = 'cancelled';
    }
    dispatchWebViewEvent(webApp, 'phone_requested', {status});
  }, 'phone_requested', {status: 'cancelled'});

  const requestEmojiStatusAccess = debouncePopupMethod(webApp, async() => {
    const botId = getBotId(webApp);
    const botPeerId = getBotPeerId(webApp);
    let peer = backend.profile.peekFull(botPeerId);
    if(!peer) {
      peer = await backend.profile.getFull({peerId: botPeerId}).catch(() => undefined);
    }
    if(backend.model.peer.isBotCanManageEmojiStatus(peer)) {
      dispatchWebViewEvent(webApp, 'emoji_status_access_requested', {status: 'allowed'});
      return;
    }

    const defaultEmojis = await backend.stickers.getStickerSet(backend.model.input.stickerSetRef({kind: StickerSetRefKind.EMOJI_DEFAULT_STATUSES}))
      .catch(() => undefined);
    const popup = new PopupWebAppEmojiStatusAccess({
      botId: botPeerId,
      defaultStatusEmojis: defaultEmojis?.documents
    });
    const granted = await waitPermissionPopup(popup);
    if(!granted) {
      dispatchWebViewEvent(webApp, 'emoji_status_access_requested', {status: 'cancelled'});
      return;
    }

    if(!(await backend.session.getPremium())) {
      PopupPremium.show({feature: 'emoji_status'});
      dispatchWebViewEvent(webApp, 'emoji_status_access_requested', {status: 'cancelled'});
      return;
    }

    try {
      await backend.bots.toggleEmojiStatusPermission(botId, true);
      dispatchWebViewEvent(webApp, 'emoji_status_access_requested', {status: 'allowed'});
    } catch{
      toastNew({langPackKey: 'Error.AnError'});
      dispatchWebViewEvent(webApp, 'emoji_status_access_requested', {status: 'cancelled'});
    }
  }, 'emoji_status_access_requested', {status: 'cancelled'});

  const setEmojiStatus = debouncePopupMethod(webApp, async(payload = {}) => {
    const {custom_emoji_id, duration} = payload;
    const botPeerId = getBotPeerId(webApp);

    if(duration !== undefined && (typeof duration !== 'number' || !Number.isFinite(duration) || duration < 0)) {
      dispatchWebViewEvent(webApp, 'emoji_status_failed', {error: 'DURATION_INVALID'});
      return;
    }

    const doc = custom_emoji_id ?
      await backend.stickers.getCustomEmoji(custom_emoji_id).catch(() => undefined) :
      undefined;
    if(!doc) {
      dispatchWebViewEvent(webApp, 'emoji_status_failed', {error: 'SUGGESTED_EMOJI_INVALID'});
      return;
    }

    const period = duration ?? 0;
    const popup = new PopupWebAppEmojiStatusAccess({
      botId: botPeerId,
      sticker: doc,
      period
    });
    const granted = await waitPermissionPopup(popup);
    if(!granted) {
      dispatchWebViewEvent(webApp, 'emoji_status_failed', {error: 'USER_DECLINED'});
      return;
    }

    if(!(await backend.session.getPremium())) {
      PopupPremium.show({feature: 'emoji_status'});
      dispatchWebViewEvent(webApp, 'emoji_status_failed', {error: 'SERVER_ERROR'});
      return;
    }

    try {
      await backend.profile.setEmojiStatus({
        emojiStatus: backend.model.input.emojiStatus({
          documentId: custom_emoji_id,
          until: period ? tsNow(true) + period : undefined
        })
      });
      toastNew({langPackKey: 'SetAsEmojiStatusInfo'});
      dispatchWebViewEvent(webApp, 'emoji_status_set', undefined);
    } catch{
      toastNew({langPackKey: 'Error.AnError'});
      dispatchWebViewEvent(webApp, 'emoji_status_failed', {error: 'SERVER_ERROR'});
    }
  }, 'emoji_status_failed', {error: 'USER_DECLINED'});

  return {
    handlers: {
      web_app_request_write_access: requestWriteAccess,
      web_app_request_phone: requestPhone,
      web_app_request_emoji_status_access: requestEmojiStatusAccess,
      web_app_set_emoji_status: setEmojiStatus
    },
    cleanup: () => {
      requestWriteAccess.cleanup();
      requestPhone.cleanup();
      requestEmojiStatusAccess.cleanup();
      setEmojiStatus.cleanup();
    }
  };
}
