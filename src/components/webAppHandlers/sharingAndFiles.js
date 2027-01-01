import PopupElement from '@components/popups';
import PopupPeer from '@components/popups/peer';
import {showPickUser3Popup} from '@components/popups/pickUser';
import PopupWebAppPreparedMessage from '@components/popups/webAppPreparedMessage';
import {openStoryAuthoring} from '@components/stories/storyAuthoring';
import {toastNew} from '@components/toast';
import safeWindowOpen from '@helpers/dom/safeWindowOpen';
import appDownloadManager from '@lib/appDownloadManager';
import {appImManager} from '@lib/appImManagerInstance';
import {
  debouncePopupMethod,
  dispatchWebViewEvent,
  getBotId,
  getBotPeerId,
  getBotTitleNode
} from './helpers';
import '@components/popups/confirmation.scss';
import backend from '@backend';
import shareRequestedPeers from '@components/popups/shareRequestedPeers';
import {ChatRight, KeyboardButtonKind, WebFileKind} from '@backend/model';

function isValidHttpUrl(url) {
  if(typeof url !== 'string' || !url.trim()) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch{
    return false;
  }
}

export function createSharingAndFilesHandlers(webApp) {
  let fileDownloadPending = false;

  const requestChat = async({req_id} = {}) => {
    if(!req_id || !backend.supports('bots.miniApps')) return;
    const fail = (error) => dispatchWebViewEvent(webApp, 'requested_chat_failed', {req_id, error});
    try {
      const button = await backend.bots.getChatRequest(getBotId(webApp), req_id);
      if(webApp.destroyed) return;
      if(backend.model.keyboard.buttonKind(button) !== KeyboardButtonKind.REQUEST_PEER) return fail('UNKNOWN_BUTTON');
      const sent = await shareRequestedPeers(button, getBotPeerId(webApp), {webappReqId: req_id});
      if(sent !== true) return fail(sent);
      dispatchWebViewEvent(webApp, 'requested_chat_sent', {req_id});
    } catch(error) {
      fail(error?.type || 'USER_DECLINED');
    }
  };

  const sendPreparedMessage = debouncePopupMethod(webApp, async(payload = {}) => {
    const {id} = payload;
    const botId = getBotId(webApp);
    let message;
    try {
      message = await backend.bots.getPreparedMessage(botId, id);
    } catch(err) {
      dispatchWebViewEvent(webApp, 'prepared_message_failed', {
        error: err?.type || err?.code || 'MESSAGE_EXPIRED'
      });
      return;
    }

    const popup = new PopupWebAppPreparedMessage({message, botId}).show();
    return new Promise((resolve) => {
      popup.addEventListener('finish', (error) => {
        if(error) {
          dispatchWebViewEvent(webApp, 'prepared_message_failed', {error});
        } else {
          dispatchWebViewEvent(webApp, 'prepared_message_sent', undefined);
          webApp.forceHide?.();
        }
        resolve();
      });
    });
  }, 'prepared_message_failed', {error: 'USER_DECLINED'});

  const handleFileDownload = async(payload = {}) => {
    if(fileDownloadPending) return;
    const {url, fileName} = backend.model.keyboard.webViewDownload(payload);
    if(!isValidHttpUrl(url) || typeof fileName !== 'string' || !fileName.trim()) {
      dispatchWebViewEvent(webApp, 'file_download_requested', {status: 'cancelled'});
      return;
    }

    fileDownloadPending = true;
    const botId = getBotId(webApp);
    try {
      const allowed = await backend.bots.checkBotDownloadFileParams({
        botId,
        fileName,
        url
      });
      if(!allowed) {
        fileDownloadPending = false;
        dispatchWebViewEvent(webApp, 'file_download_requested', {status: 'cancelled'});
        return;
      }
    } catch{
      fileDownloadPending = false;
      dispatchWebViewEvent(webApp, 'file_download_requested', {status: 'cancelled'});
      return;
    }

    const botTitleNode = await getBotTitleNode(webApp);
    const popup = PopupElement.createPopup(PopupPeer, 'popup-confirmation', {
      titleLangKey: 'BotDownloadPromptTitle',
      descriptionLangKey: 'BotDownloadPromptText',
      descriptionLangArgs: [botTitleNode, fileName],
      buttons: [
        {
          langKey: 'BotDownloadAccept',
          callback: () => {
            fileDownloadPending = false;
            dispatchWebViewEvent(webApp, 'file_download_requested', {status: 'allowed'});
            appDownloadManager.downloadToDisc({
              media: backend.model.input.webFileLocation({
                kind: WebFileKind.URL,
                url: 'web-app-ext:' + url,
                accessHash: ''
              }),
              fileName
            }).catch(() => {
              PopupElement.createPopup(PopupPeer, 'popup-confirmation', {
                titleLangKey: 'BotDownloadPromptTitle',
                descriptionLangKey: 'BotDownloadPromptManual',
                buttons: [
                  {langKey: 'Confirm', callback: () => safeWindowOpen(url)},
                  {langKey: 'Cancel', isCancel: true}
                ]
              }).show();
            });
          }
        },
        {
          langKey: 'Cancel',
          isCancel: true
        }
      ]
    });

    popup.addEventListener('close', () => {
      if(fileDownloadPending) {
        fileDownloadPending = false;
        dispatchWebViewEvent(webApp, 'file_download_requested', {status: 'cancelled'});
      }
    });
    popup.show();
  };

  const readTextFromClipboard = async(payload = {}) => {
    const {req_id} = payload;
    const result = {req_id};
    const isAttachMenuBot = !!(
      webApp.webViewOptions?.fromAttachMenu ||
      (webApp.attachMenuBot && !backend.model.peer.isAttachMenuBotInactive(webApp.attachMenuBot))
    );

    if(isAttachMenuBot && navigator.clipboard?.readText) {
      try {
        let permissionState;
        if(navigator.permissions?.query) {
          try {
            const permission = await navigator.permissions.query({name: 'clipboard-read'});
            permissionState = permission?.state;
          } catch{
            permissionState = undefined;
          }
        }
        if(permissionState !== 'denied') {
          result.data = await navigator.clipboard.readText();
        }
      } catch{
        // Leave result.data undefined when clipboard access fails or is denied.
      }
    }

    dispatchWebViewEvent(webApp, 'clipboard_text_received', result);
  };

  const switchInlineQuery = async(payload = {}) => {
    const {query = '', chat_types} = payload;
    const botId = getBotId(webApp);
    const user = await backend.peers.get(botId.toPeerId(false));
    if(backend.model.peer.inlinePlaceholder(user) === undefined) {
      return;
    }

    webApp.forceHide?.();
    const chat = appImManager.chat;
    let peerId = chat?.peerId;
    let threadId = chat?.threadId;

    if(Array.isArray(chat_types) && chat_types.length) {
      let chosenPeerId;
      try {
        chosenPeerId = await showPickUser3Popup(chat_types, [ChatRight.SEND_INLINE]);
      } catch{
        return;
      }
      if(!chosenPeerId) return;
      if(peerId !== chosenPeerId) {
        peerId = chosenPeerId;
        threadId = undefined;
        await appImManager.setInnerPeer({peerId});
      }
    }

    if(peerId !== undefined) {
      backend.bots.switchInlineQuery({peerId, threadId, botId, query});
    }
  };

  const shareToStory = async(payload = {}) => {
    const {media_url, text} = payload;
    if(!isValidHttpUrl(media_url) || !backend.supports('stories')) {
      toastNew({langPackKey: 'BotStorySharingNotSupported'});
      return;
    }

    try {
      await openStoryAuthoring({
        peerId: backend.session.peekMyId(),
        caption: typeof text === 'string' ? text : undefined
      });
    } catch{
      toastNew({langPackKey: 'BotStorySharingNotSupported'});
    }
  };

  return {
    handlers: {
      web_app_request_chat: requestChat,
      web_app_send_prepared_message: sendPreparedMessage,
      web_app_download_file: handleFileDownload,
      web_app_request_file_download: handleFileDownload,
      web_app_read_text_from_clipboard: readTextFromClipboard,
      web_app_switch_inline_query: switchInlineQuery,
      web_app_share_to_story: shareToStory
    },
    cleanup: () => {
      fileDownloadPending = false;
      sendPreparedMessage.cleanup();
    }
  };
}
