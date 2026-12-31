import animationIntersector from '@components/animationIntersector';
import mediaSizes from '@helpers/mediaSizes';
import {ChatType} from '@components/chat/chatType';
import PopupNewMedia, {getCurrentNewMediaPopup} from '@components/popups/newMedia';
import appNavigationController, {USE_NAVIGATION_API} from '@components/appNavigationController';
import I18n from '@lib/langPack';
import cancelEvent from '@helpers/dom/cancelEvent';
import clearMediaElementSource from '@helpers/dom/clearMediaElementSource';
import PopupElement from '@components/popups';
import {toastNew} from '@components/toast';
import debounce from '@helpers/schedulers/debounce';
import MEDIA_MIME_TYPES_SUPPORTED from '@environment/mediaMimeTypesSupport';
import {isConvertibleMov} from '@helpers/movToVideo';
import {IS_FIREFOX} from '@environment/userAgent';
import wrapUrl from '@lib/richTextProcessor/wrapUrl';
import {pinObjectURL} from '@helpers/objectUrl';
import getFilesFromEvent from '@helpers/files/getFilesFromEvent';
import getFileMimeType from '@helpers/files/getFileMimeType';
import apiManagerProxy from '@lib/apiManagerProxy';
import findUpClassName from '@helpers/dom/findUpClassName';
import {makeMediaSize} from '@helpers/mediaSize';
import {parseAppRoute} from '@helpers/appRouter';
import parseUriParams from '@helpers/string/parseUriParams';
import liteMode from '@helpers/liteMode';
import lottieLoader from '@lib/lottie/lottieLoader';
import wrapStickerAnimation from '@components/wrappers/stickerAnimation';
import onMediaLoad from '@helpers/onMediaLoad';
import throttle from '@helpers/schedulers/throttle';
import appDownloadManager from '@lib/appDownloadManager';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import safePlay from '@helpers/dom/safePlay';
import safeWindowOpen from '@helpers/dom/safeWindowOpen';
import {useAppSettings} from '@stores/appSettings';
import {canUploadAsWhenEditing} from '@components/chat/utils';
import {isDataTransferFiles} from '@lib/appImManager/shared';

export function createConstructorHandlers(manager) {
  const onHashChange = (saveState) => {
    try {
      manager.onHashChangeUnsafe(saveState);
    } catch(err) {
      manager.log.error('hash change error', err);
    }
  };

  const onHashChangeUnsafe = (saveState) => {
    const hash = location.hash;
    if(!saveState) {
      if(!USE_NAVIGATION_API) {
        appNavigationController.replaceState();
      }
    }
    const splitted = hash.split('?');
    const params = parseUriParams(hash, splitted);
    manager.log('hashchange', hash, location.pathname, splitted[0], params);
    if(params.tgaddr) {
      appNavigationController.replaceState();
      manager.openUrl(params.tgaddr);
      return;
    }

    const appRoute = parseAppRoute(location.pathname, {hash});
    if(appRoute.resource === 'settings') {
      void import('@components/sidebarLeft').then(({default: sidebarLeft}) => {
        sidebarLeft.openSettingsTab();
      });
      return;
    }
    if(appRoute.resource === 'archived') {
      void import('@components/sidebarLeft').then(({default: sidebarLeft}) => {
        sidebarLeft.openArchiveTab();
      });
      return;
    }
    if(appRoute.resource === 'contacts') {
      void import('@components/sidebarLeft').then(({default: sidebarLeft}) => {
        sidebarLeft.openContactsTab();
      });
      return;
    }
    if(appRoute.resource === 'search') {
      void import('@components/sidebarLeft').then(({default: sidebarLeft}) => {
        sidebarLeft.openGlobalSearch();
      });
      return;
    }
    if(appRoute.resource === 'calls') {
      void Promise.all([
        import('@components/sidebarLeft'),
        import('@components/solidJsTabs/tabs')
      ]).then(([{default: sidebarLeft}, {AppCallsTab}]) => {
        if(AppCallsTab) {
          sidebarLeft.openDesktopNavigationTab(AppCallsTab);
        }
      });
      return;
    }
    if(appRoute.resource === 'folders') {
      void Promise.all([
        import('@components/sidebarLeft'),
        import('@components/solidJsTabs/tabs')
      ]).then(([{default: sidebarLeft}, {AppChatFoldersTab}]) => {
        if(AppChatFoldersTab) {
          sidebarLeft.createTab(AppChatFoldersTab).open();
        }
      });
      return;
    }
    if(appRoute.resource === 'profiles' && appRoute.id) {
      const targetPeerId = appRoute.id.toPeerId();
      if(appRoute.action === 'edit') {
        if(targetPeerId.isAnyChat()) {
          void import('@components/profile/editPeerModalMount').then(({openEditPeerModal}) => {
            openEditPeerModal({chatId: targetPeerId.toChatId()});
          });
        } else {
          void import('@components/profile/editContactModalMount').then(({openEditContactModal}) => {
            openEditContactModal({peerId: targetPeerId});
          });
        }
      } else {
        void import('@components/profile/peerProfileModalMount').then(({openPeerProfileModal}) => {
          openPeerProfileModal({peerId: targetPeerId});
        });
      }
      return;
    }
    if(appRoute.resource === 'chats' && appRoute.id) {
      const target = appRoute.id;
      if(target[0] === '@') {
        manager.openUsername({
          userName: target,
          lastMsgId: appRoute.messageId,
          threadId: appRoute.threadId
        });
        return;
      }
      const peerId = appRoute.legacyPost ? target.toPeerId(true) : target.toPeerId();
      if(!params.call && !appRoute.messageId && !appRoute.threadId && manager.chat?.peerId === peerId && !manager.chat.threadId && !manager.chat.monoforumThreadId && manager.chat.type === ChatType.Chat) {
        return;
      }
      const cachedCommunity = !peerId.isUser() ?
        apiManagerProxy.getChat(peerId.toChatId()) :
        undefined;
      const peerPromise = cachedCommunity ?
        Promise.resolve(cachedCommunity) :
        Promise.all([
          manager.managers.appPeersManager.getPeer(peerId),
          !peerId.isUser() ?
            manager.managers.appChatsManager.getChat(peerId.toChatId()) :
            undefined
        ]).then(([peer, community]) => community || peer);
      peerPromise.then((peer) => {
        manager.op({
          peer,
          lastMsgId: appRoute.messageId,
          threadId: appRoute.threadId,
          call: params.call
        });
      });
      return;
    }
    if(!hash) {
      return;
    }
    switch(splitted[0]) {
      default: {
        params.p = splitted[0].slice(1);
      }
      // falls through
      case '#/im': {
        if(!Object.keys(params).length) {
          break;
        }
        const p = params.p;
        const postId = params.post !== undefined ? +params.post : undefined;
        const messageId = postId || (params.message !== undefined ? +params.message : undefined);
        const threadId = params.thread !== undefined ? +params.thread : undefined;
        switch(p[0]) {
          case '@': {
            manager.openUsername({
              userName: p,
              lastMsgId: messageId,
              threadId
            });
            break;
          }
          default: { // peerId
            const peerId = postId ? p.toPeerId(true) : p.toPeerId();
            if(params.story !== undefined) {
              // * story_id opens that exact story instead of the peer's whole ring
              manager.openStoriesForPeer(peerId, params.story_id !== undefined ? +params.story_id : undefined);
              break;
            }
            if(params.community !== undefined && !peerId.isUser()) {
              manager.managers.appCommunitiesManager
                .getJoinedCommunities()
                .then((communities) => {
                  const community = communities.find(({id}) => id.toPeerId(true) === peerId);
                  manager.op({
                    peer: community,
                    lastMsgId: messageId,
                    threadId,
                    call: params.call
                  });
                })
                .catch((error) => {
                  manager.log.error('open community route error', error);
                });
              break;
            }
            if(!params.call && !messageId && !threadId && manager.chat?.peerId === peerId && !manager.chat.threadId && !manager.chat.monoforumThreadId && manager.chat.type === ChatType.Chat) {
              break;
            }
            const cachedCommunity = !peerId.isUser() ?
              apiManagerProxy.getChat(peerId.toChatId()) :
              undefined;
            const peerPromise = cachedCommunity ?
              Promise.resolve(cachedCommunity) :
              Promise.all([
                manager.managers.appPeersManager.getPeer(peerId),
                !peerId.isUser() ?
                  manager.managers.appChatsManager.getChat(peerId.toChatId()) :
                  undefined
              ]).then(([peer, community]) => community || peer);
            peerPromise.then((peer) => {
              manager.op({
                peer,
                lastMsgId: messageId,
                threadId,
                call: params.call
              });
            });
            break;
          }
        }
      }
    }
  };

  const onSponsoredBoxClick = (message) => {
    const sponsoredMessage = message.sponsoredMessage;
    if(!sponsoredMessage) {
      return;
    }
    manager.onSponsoredMessageClick(sponsoredMessage);
  };

  const onSponsoredMessageClick = (message) => {
    manager.managers.appMessagesManager.clickSponsoredMessage(message.random_id);
    const wrapped = wrapUrl(message.url);
    if(wrapped.onclick) {
      manager.chat.appImManager.openUrl(message.url);
    } else {
      safeWindowOpen(wrapped.url);
    }
  };

  let lastMessagesTextSize;

  const setSettings = () => {
    const [appSettings, setAppSettings] = useAppSettings();
    let {messagesTextSize} = appSettings;
    if((messagesTextSize === 16 || messagesTextSize === 13) && !appSettings.ugram?.ux?.messagesTextSizeCalibratedV2) {
      messagesTextSize = 15;
      void setAppSettings('ugram', 'ux', 'messagesTextSizeCalibratedV2', true);
      void setAppSettings('messagesTextSize', 15);
    }
    const firstTime = !manager.customEmojiSize;
    const textSizeChanged = lastMessagesTextSize !== undefined && lastMessagesTextSize !== messagesTextSize;
    if(firstTime || textSizeChanged) {
      lastMessagesTextSize = messagesTextSize;
      manager.customEmojiSize = makeMediaSize(messagesTextSize + 4, messagesTextSize + 4);
      document.documentElement.style.setProperty('--messages-text-size', `${messagesTextSize / 16}rem`);
      mediaSizes.setMessageTextSize(messagesTextSize);
    }
    if(!firstTime && textSizeChanged) {
      const ellipsisElements = document.querySelectorAll('middle-ellipsis-element');
      ellipsisElements.forEach((element) => {
        element.disconnectedCallback();
        element.dataset.fontSize = '' + messagesTextSize;
        if(element.title) {
          element.textContent = element.title;
        }
        element.connectedCallback();
      });
      const renderers = document.querySelectorAll('.chat custom-emoji-renderer-element');
      renderers.forEach((renderer) => {
        renderer.forceRenderAfterSize = true;
      });
    }
    document.body.classList.toggle('animation-level-0', !liteMode.isAvailable('animations'));
    document.body.classList.toggle('animation-level-1', false);
    document.body.classList.toggle('animation-level-2', liteMode.isAvailable('animations'));
    // Firefox keeps no-backdrop unconditionally — it renders backdrop-filter poorly.
    document.documentElement.classList.toggle('no-backdrop', !liteMode.isAvailable('blur') || IS_FIREFOX);
    manager.chatsSelectTabDebounced = debounce(() => {
      const topbar = manager.chat.topbar;
      topbar.pinnedMessage?.setCorrectIndex(0);
      manager.managers.apiFileManager.setQueueId(manager.chat.bubbles.lazyLoadQueue.queueId);
    }, liteMode.isAvailable('animations') ? 250 : 0, false, true);
    const c = ['stickers_chat', 'stickers_panel'];
    const changedLoop = animationIntersector.setLoop(appSettings.stickers.loop);
    const changedAutoplay = !!c.filter((key) => animationIntersector.setAutoplay(liteMode.isAvailable(key), key)).length;
    if(changedLoop || changedAutoplay) {
      animationIntersector.checkAnimations2(false);
    }
    I18n.setTimeFormat(appSettings.timeFormat);
    manager.toggleChatGradientAnimation(manager.chat);
  };

  const onDocumentPaste = async(e, attachType, files) => {
    const newMediaPopup = getCurrentNewMediaPopup();
    const ephemeralSnapshot = manager.chat?.input?.getEphemeralSendingSnapshot();
    if('dataTransfer' in e && e.dataTransfer) { // cross-realm-safe `instanceof DragEvent` (Document PiP window)
      if(isDataTransferFiles(e.dataTransfer)) {
        cancelEvent(e);
      }
    }
    files ?? (files = await getFilesFromEvent(e));
    if(!(await manager.canDrag(!!ephemeralSnapshot)) && !newMediaPopup) {
      return;
    }
    if(!files.length) {
      return;
    }
    const chatInput = manager.chat.input;
    if((ephemeralSnapshot || chatInput.isEphemeralComposerMode()) && files.length > 1) {
      files = files.slice(0, 1);
      toastNew({langPackKey: 'Ephemeral.SingleAttachment'});
    }
    if(newMediaPopup) {
      newMediaPopup.addFiles(files);
      return;
    }
    if(!chatInput.canPaste()) {
      return;
    }
    if(chatInput.editMessage) {
      const file = files[0];
      const canUploadAsMedia = (MEDIA_MIME_TYPES_SUPPORTED.has(getFileMimeType(file)) || isConvertibleMov(file)) && canUploadAsWhenEditing({message: chatInput.editMessage, asWhat: 'media'});
      const canUploadAsDocument = canUploadAsWhenEditing({message: chatInput.editMessage, asWhat: 'document'});
      chatInput.willAttachType = (canUploadAsMedia ? 'media' : canUploadAsDocument ? 'document' : undefined);
      if(chatInput.willAttachType) {
        PopupElement.createPopup(PopupNewMedia, manager.chat, [file], chatInput.willAttachType, undefined, undefined, ephemeralSnapshot);
      }
      return;
    }
    chatInput.willAttachType = attachType || ((MEDIA_MIME_TYPES_SUPPORTED.has(getFileMimeType(files[0])) || isConvertibleMov(files[0])) ? 'media' : 'document');
    PopupElement.createPopup(PopupNewMedia, manager.chat, files, chatInput.willAttachType, undefined, undefined, ephemeralSnapshot);
  };

  const onEmojiStickerClick = async({event, container, managers, peerId, middleware}) => {
    cancelEvent(event);
    const bubble = findUpClassName(container, 'bubble');
    const emoji = container.dataset.stickerEmoji;
    const animation = !container.classList.contains('custom-emoji') ? lottieLoader.getAnimation(container) : undefined;
    if(animation?.paused) {
      const doc = await managers.appStickersManager.getAnimatedEmojiSoundDocument(emoji);
      if(doc) {
        if(!middleware()) {
          return false;
        }
        const audio = document.createElement('audio');
        audio.style.display = 'none';
        container.parentElement.append(audio);
        let cleaned = false;
        let unpin;
        const cleanup = () => {
          if(cleaned) {
            return;
          }
          cleaned = true;
          clearMediaElementSource(audio);
          audio.remove();
          unpin?.();
        };
        middleware.onClean(cleanup);
        audio.addEventListener('ended', cleanup, {once: true});
        try {
          const url = await appDownloadManager.downloadMediaURL({media: doc});
          if(!middleware()) {
            cleanup();
            return false;
          }
          unpin = pinObjectURL(url);
          audio.src = url;
          safePlay(audio);
          await onMediaLoad(audio, undefined, true);
        } catch{
          cleanup();
        }
      }
      animation.autoplay = true;
      animation.restart();
    }
    if(!peerId.isUser() || !liteMode.isAvailable('effects_emoji')) {
      return false;
    }
    const activeAnimations = container.activeAnimations ?? (container.activeAnimations = new Set());
    if(activeAnimations.size >= 3) {
      return true;
    }
    const doc = await managers.appStickersManager.getAnimatedEmojiSticker(emoji, true);
    if(!doc) {
      return false;
    }
    const data = container.emojiData ?? (container.emojiData = {
      a: [],
      v: 1
    });
    const sendInteractionThrottled = container.sendInteractionThrottled ?? (container.sendInteractionThrottled = throttle(() => {
      const length = data.a.length;
      if(!length) {
        return;
      }
      const firstTime = data.a[0].t;
      data.a.forEach((a) => {
        a.t = (a.t - firstTime) / 1000;
      });
      const {peerId, threadId} = manager.chat;
      const bubble = findUpClassName(container, 'bubble');
      managers.appMessagesManager.setTyping(peerId, {
        _: 'sendMessageEmojiInteraction',
        msg_id: getServerMessageId(+bubble.dataset.mid),
        emoticon: emoji,
        interaction: {
          _: 'dataJSON',
          data: JSON.stringify(data)
        }
      }, true, threadId);
      data.a.length = 0;
    }, 1000, false));
    const o = {};
    activeAnimations.add(o);
    const isOut = bubble ? bubble.classList.contains('is-out') : undefined;
    const {animationDiv} = wrapStickerAnimation({
      doc,
      middleware,
      side: isOut ? 'right' : 'left',
      size: 360,
      target: container,
      play: true,
      withRandomOffset: true,
      onUnmount: () => {
        activeAnimations.delete(o);
      },
      scrollable: manager.chat.bubbles.scrollable
    });
    if(isOut !== undefined && !isOut) {
      animationDiv.classList.add('reflect-x');
    }
    // using a trick here: simulated event from interlocutor's interaction won't fire ours
    if(event.isTrusted) {
      data.a.push({
        i: 1,
        t: Date.now()
      });
      sendInteractionThrottled();
    }
    return true;
  };

  return {
    onHashChange,
    onHashChangeUnsafe,
    onSponsoredBoxClick,
    onSponsoredMessageClick,
    setSettings,
    onDocumentPaste,
    onEmojiStickerClick
  };
}
