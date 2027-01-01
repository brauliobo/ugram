import flatten from '@helpers/array/flatten';
import appImManager from '@lib/appImManager';
import {toastNew} from '@components/toast';
import showNativeSharingPickerPopup from '@components/popups/nativeSharePicker';
import {copyTextToClipboard} from '@helpers/clipboard';
import {i18n, join} from '@lib/langPack';
import {useFreeze, useIsFrozen} from '@stores/sessionConfig';
import {appSettings} from '@stores/appSettings';
import ChatInput from '@components/chat/input';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import SendMenu from '@components/chat/sendContextMenu';
import showScheduleSendingPopup from '@components/popups/scheduleSendingPopup';
import {getMiddleware} from '@helpers/middleware';
import {
  createForwardFooterController,
  getForwardSelectionPeerIds,
  getForwardUseTopics
} from '@components/popups/forwardShareSelection';
import {
  recordRecentForwardList,
  recordRecentForwardTargets
} from '@components/popups/recentForwardLists';
import backend from '@backend';
import {ChatRight, PeerStatusKind} from '@backend/model';
import {SEND_WHEN_ONLINE_TIMESTAMP} from '@backend/constants';

const MEDIA_TYPE_TO_RIGHT = {
  audio: ChatRight.SEND_AUDIOS,
  gif: ChatRight.SEND_GIFS,
  round: ChatRight.SEND_ROUND_VIDEOS,
  sticker: ChatRight.SEND_STICKERS,
  voice: ChatRight.SEND_VOICES,
  video: ChatRight.SEND_VIDEOS
};

async function resolveChatRightsActions(peerIdMids) {
  const messagesPromises = Object.keys(peerIdMids).map((peerId) => {
    const mids = peerIdMids[peerId];
    return mids.map((mid) => {
      return backend.messages.get({peerId: peerId.toPeerId(), messageId: mid});
    });
  });
  const messages = await Promise.all(flatten(messagesPromises));
  const actions = new Set();

  for(const message of messages) {
    if(!message) continue;
    const media = backend.model.message.media(message);
    let action;
    if(!media) {
      action = message.viaBotId ? ChatRight.SEND_INLINE : ChatRight.SEND_TEXT;
    } else if(backend.model.media.isWebPage(media)) {
      action = ChatRight.EMBED_LINKS;
    } else if(backend.model.media.isPhoto(media)) {
      action = ChatRight.SEND_PHOTOS;
    } else if(backend.model.media.isGame(media)) {
      action = ChatRight.SEND_GAMES;
    } else {
      action = MEDIA_TYPE_TO_RIGHT[media.type] || ChatRight.SEND_DOCUMENTS;
    }
    if(action) actions.add(action);
  }

  return Array.from(actions);
}

export default async function showForwardPopup(peerIdMids, _onSelect, noTopics, onClose) {
  const chatRightsActions = peerIdMids ? await resolveChatRightsActions(peerIdMids) : [];
  if(!chatRightsActions.length) {
    chatRightsActions.push(ChatRight.SEND_TEXT);
  }

  let canCopyLink = false;
  let messageCount = 0;
  let hasCaptions = false;
  if(peerIdMids) {
    for(const fromPeerId in peerIdMids) {
      const mids = peerIdMids[fromPeerId];
      messageCount += mids.length;
      for(const mid of mids) {
        const msg = await backend.messages.get({peerId: fromPeerId.toPeerId(), messageId: mid});
        if(msg?.media && backend.model.message.text(msg)) {
          hasCaptions = true;
        }
      }
    }
    const fromPeerIdStr = Object.keys(peerIdMids)[0];
    const fromPeerId = fromPeerIdStr.toPeerId();
    const mid = peerIdMids[fromPeerIdStr][0];
    const firstMessage = await backend.messages.get({peerId: fromPeerId, messageId: mid});
    canCopyLink = backend.model.message.isPost(firstMessage);
  }
  const defaultForwardMode = appSettings.ugram?.messageTools?.forwardMode || 'default';
  const initialDropCaptions = defaultForwardMode === 'dropCaptions';
  const initialDropAuthor = initialDropCaptions || defaultForwardMode === 'hideSender';

  const {messageLength: MAX_MESSAGE_LENGTH} = await backend.session.getLimits();
  const sendMenuMiddleware = getMiddleware();
  let handle;
  let sendMenu;
  let sendMenuElement;
  let silent = false;
  let scheduleDate;
  let scheduleRepeatPeriod;
  let finalizingThroughButton = false;
  let btnRef;
  let popupContainerEl;

  const handleCopyLink = async() => {
    const fromPeerIdStr = Object.keys(peerIdMids)[0];
    const fromPeerId = fromPeerIdStr.toPeerId();
    const mid = peerIdMids[fromPeerIdStr][0];
    const username = backend.model.peer.activeUsernames(await backend.peers.get(fromPeerId))[0] || '';
    const msgId = backend.model.message.serverId(mid);
    const url = username ?
      `https://t.me/${username}/${msgId}` :
      `https://t.me/c/${fromPeerId.toChatId()}/${msgId}`;
    copyTextToClipboard(url);
    toastNew({langPackKey: 'LinkCopied'});
    handle.hide();
  };

  const processSingle = async({peerId, threadId, monoforumThreadId}, openChat) => {
    if(_onSelect) {
      const res = _onSelect(peerId, threadId);
      if(res instanceof Promise) await res;
    }

    if(openChat) {
      await appImManager.setInnerPeer({peerId, threadId, monoforumThreadId});
      appImManager.chat.input.initMessagesForward(peerIdMids);
      return undefined;
    }

    const result = await ChatInput.sendMessageWithForward({
      inputField: footerController.getInputField(),
      sendingParams: {
        peerId,
        threadId,
        silent: silent || undefined,
        scheduleDate: scheduleDate || undefined,
        scheduleRepeatPeriod: scheduleRepeatPeriod || undefined
      },
      forwarding: peerIdMids,
      forwardParams: footerController.getForwardParams(),
      slowModeParams: {
        peerId,
        element: btnRef
      }
    });
    return !!result;
  };

  const updateSendMenuPeerParams = () => {
    if(!sendMenu) return;
    const peerIds = getForwardSelectionPeerIds(handle?.getSelected() ?? []);
    const allSelf = peerIds.length > 0 && peerIds.every((p) => p === backend.session.peekMyId());
    const peerId = allSelf ?
      backend.session.peekMyId() :
      (peerIds.find((p) => p !== backend.session.peekMyId()) ?? backend.session.peekMyId());
    const map = handle?.selector?.starsAmountByPeer;
    const isPaid = map ? peerIds.some((p) => (map.get(p) || 0) > 0) : false;
    sendMenu.setPeerParams({peerId, isPaid});
  };

  const setupSendMenu = (btn) => {
    if(!btn) return;
    sendMenuElement?.remove();
    sendMenuElement = undefined;
    sendMenuMiddleware.clean();
    if(!popupContainerEl) return;

    sendMenu = new SendMenu({
      onSilentClick: () => {
        silent = true;
        finalizingThroughButton = true;
        handle.finalize();
      },
      onScheduleClick: () => {
        showScheduleSendingPopup({
          onPick: (timestamp, repeatPeriod) => {
            scheduleDate = timestamp;
            scheduleRepeatPeriod = repeatPeriod;
            finalizingThroughButton = true;
            handle.finalize();
          },
          canSendWhenOnline: false
        });
      },
      onSendWhenOnlineClick: () => {
        scheduleDate = SEND_WHEN_ONLINE_TIMESTAMP;
        finalizingThroughButton = true;
        handle.finalize();
      },
      canSendWhenOnline: async() => {
        const peerIds = getForwardSelectionPeerIds(handle?.getSelected() ?? []);
        if(peerIds.length !== 1) return false;
        const peerId = peerIds[0];
        if(peerId === backend.session.peekMyId() || !peerId.isUser()) return false;
        const user = await backend.peers.get(peerId);
        if((backend.model.peer.statusSortKey(user) ?? 0) <= 3 || backend.model.peer.isBot(user)) {
          return false;
        }
        return backend.model.peer.statusKind(user) !== PeerStatusKind.ONLINE;
      },
      middleware: sendMenuMiddleware.get(),
      openSide: 'top-left',
      onContextElement: btn,
      onOpen: () => getForwardSelectionPeerIds(handle?.getSelected() ?? []).length > 0,
      onRef: (element) => {
        sendMenuElement = element;
        popupContainerEl.appendChild(element);
      }
    });
    updateSendMenuPeerParams();
  };

  const resetSendOptions = () => {
    silent = false;
    scheduleDate = undefined;
    scheduleRepeatPeriod = undefined;
  };

  const onSelect = !peerIdMids && _onSelect ?
    (chosen) => {
      if(chosen?.length) {
        recordRecentForwardTargets(chosen);
      }
      return _onSelect(chosen[0].peerId, chosen[0].threadId);
    } :
    async(chosen) => {
      const sentToPeerIds = new Set();
      const succeeded = [];
      const isSavedMessagesNoText = chosen.length === 1 &&
        chosen[0].peerId === backend.session.peekMyId() &&
        !footerController.getSnapshot().hasMessage;
      const openChat = chosen.length === 1 && !finalizingThroughButton && !isSavedMessagesNoText;

      const forwardParams = footerController.getForwardParams();
      if(chosen.length) {
        footerController.persistForwardPrefs(chosen.map(({peerId}) => peerId));
      }
      for(const item of chosen) {
        const success = await processSingle(item, openChat, forwardParams);
        if(success) {
          sentToPeerIds.add(item.peerId);
          succeeded.push(item);
        }
      }

      if(succeeded.length > 0 || (openChat && chosen.length > 0)) {
        recordRecentForwardTargets(succeeded.length ? succeeded : chosen);
      }

      if(chosen.length >= 2 && succeeded.length >= 2) {
        recordRecentForwardList(succeeded);
      }

      if(sentToPeerIds.size === 1 && [...sentToPeerIds.values()][0] === backend.session.peekMyId()) {
        toastNew({
          langPackKey: messageCount > 1 ? 'FwdMessagesToSavedMessages' : 'FwdMessageToSavedMessages'
        });
      } else if(sentToPeerIds.size) {
        const peerTitles = sentToPeerIds.size <= 3 ? await Promise.all(
          Array.from(sentToPeerIds).map((peerId) => wrapPeerTitle({peerId, dialog: true}))
        ) : [];
        const boldPeerTitles = peerTitles.map((element) => {
          const b = document.createElement('b');
          b.append(element);
          return b;
        });
        toastNew({
          langPackKey: messageCount === 1 ? 'FwdMessageTo' : 'FwdMessagesTo',
          langPackArguments: peerTitles.length ?
            [join(boldPeerTitles)] :
            [i18n('FwdMessagesToChats', [sentToPeerIds.size])]
        });
      }

      if(!openChat && succeeded.length !== chosen.length) {
        handle.selector.removeBatch(succeeded.map(({key}) => key));
        throw new Error();
      }
    };

  const footerController = createForwardFooterController({
    canCopyLink,
    copyLink: handleCopyLink,
    getStarsAmountByPeer: () => handle?.selector?.starsAmountByPeer,
    hasCaptions,
    initialDropAuthor,
    initialDropCaptions,
    maxMessageLength: MAX_MESSAGE_LENGTH,
    messageCount,
    showForwardOptions: Boolean(peerIdMids),
    send: () => {
      resetSendOptions();
      finalizingThroughButton = true;
      return handle.finalize();
    },
    setSendButton: (button) => {
      btnRef = button;
      setupSendMenu(button);
    }
  });

  const frozenOptions = useIsFrozen() ? {
    getMoreCustom: async() => {
      const freeze = useFreeze()();
      const peer = await backend.usernames.resolve({
        username: freeze.appealUrl.split('/').pop()
      });
      return {
        result: [peer.id.toPeerId(!backend.model.peer.isUser(peer))],
        isEnd: true
      };
    },
    peerType: ['custom'],
    noSearch: true,
    headerLangPackKey: 'Forward'
  } : undefined;

  handle = showNativeSharingPickerPopup({
    peerType: ['dialogs', 'contacts'],
    containerProps: {ref: (el) => popupContainerEl = el},
    onSelect,
    onChange: () => {
      footerController.setSelectedPeerIds(getForwardSelectionPeerIds(handle.getSelected()));
      updateSendMenuPeerParams();
    },
    onSelectionChange: (selected) => {
      footerController.setSelectedPeerIds(getForwardSelectionPeerIds(selected));
      updateSendMenuPeerParams();
    },
    multiSelect: 'enabled',
    placeholder: 'ShareModal.Search.ForwardPlaceholder',
    chatRightsActions,
    selfPresence: 'ChatYourSelf',
    useTopics: getForwardUseTopics(noTopics),
    showSelectedChips: false,
    titleLangKey: 'ShareTo',
    showTopPeers: false,
    recipientGrid: true,
    ...frozenOptions,
    footer: {
      type: 'forward-message',
      controller: footerController
    },
    onClose: () => {
      sendMenuElement?.remove();
      sendMenuMiddleware.destroy();
      if(handle.selector) {
        handle.selector.onStarsAmountUpdate = undefined;
      }
      onClose?.();
    },
    btnConfirmOnEnter: () => btnRef
  });

  if(handle.selector) {
    handle.selector.onStarsAmountUpdate = footerController.updateStars;
  }
}
