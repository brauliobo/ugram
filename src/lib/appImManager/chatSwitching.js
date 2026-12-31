import appSidebarLeft, {LEFT_COLUMN_ACTIVE_CLASSNAME} from '@components/sidebarLeft';
import appSidebarRight, {RIGHT_COLUMN_ACTIVE_CLASSNAME} from '@components/sidebarRight';
import mediaSizes, {ScreenSize} from '@helpers/mediaSizes';
import rootScope from '@lib/rootScope';
import {getPeer} from '@stores/peers';
import Chat from '@components/chat/chat';
import {ChatType} from '@components/chat/chatType';
import {doubleRaf, fastRaf, scheduleIdle} from '@helpers/schedulers';
import {dispatchHeavyAnimationEvent} from '@hooks/useHeavyAnimationCheck';
import appNavigationController from '@components/appNavigationController';
import {AppPrivateSearchTab} from '@components/solidJsTabs/tabs';
import blurActiveElement from '@helpers/dom/blurActiveElement';
import disableTransition from '@helpers/dom/disableTransition';
import whichChild from '@helpers/dom/whichChild';
import {toastNew} from '@components/toast';
import pause from '@helpers/schedulers/pause';
import {NULL_PEER_ID} from '@appManagers/constants';
import appDialogsManager from '@lib/appDialogsManager';
import apiManagerProxy from '@lib/apiManagerProxy';
import animationIntersector from '@components/animationIntersector';
import {setChatMediaSuspended} from '@helpers/idleSuspension';
import liteMode from '@helpers/liteMode';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import {setAppState} from '@stores/appState';
import {buildChatRouteFromPeer} from '@helpers/appRouter';
import {splitFullMid} from '@components/chat/bubbles';
import getPeerActiveUsernames from '@appManagers/utils/peers/getPeerActiveUsernames';
import noop from '@helpers/noop';
import {
  APP_TABS,
  MAX_CACHED_CHATS,
  POSITION_TRACKED_CHAT_TYPES,
  getCachedChatPeer,
  isInaccessibleChatError
} from '@lib/appImManager/shared';

export const chatSwitchingMethods = {
  saveChatPosition(chat) {
    if(!POSITION_TRACKED_CHAT_TYPES.has(chat.type) || !chat.peerId) {
      return;
    }
    const chatBubbles = chat.bubbles;
    const key = chat.peerId + (chat.threadId ? '_' + chat.threadId : '');
    const chatPositions = this.chatPositions;
    const pinnedMessages = chat.topbar?.pinnedMessage?.pinnedMessages;
    const shouldSavePosition = !(chatBubbles.scrollable.getDistanceToEnd() <= 16 && chatBubbles.scrollable.loadedAll.bottom) &&
      chatBubbles.getRenderedLength() &&
      !chat.savedReaction &&
      chatBubbles.getViewportSlice().invisibleBottom.length; // * don't save if we're close to the end (or sponsored is below)
    if(shouldSavePosition) {
      chatBubbles.sliceViewport(true);
      const position = {
        mids: chatBubbles.getRenderedHistory('desc', true, false).map((fullMid) => splitFullMid(fullMid).mid),
        top: chatBubbles.scrollable.scrollPosition,
        pinnedMessages
      };
      chatPositions[key] = position;
      this.log('saved chat position:', position);
    } else if(pinnedMessages) {
      // Position itself isn't worth restoring, but the pinned hint is —
      // keep it so the next prepareInitial paints the plate with the real count/index.
      chatPositions[key] = {pinnedMessages};
      this.log('saved pinned-only hint:', pinnedMessages);
    } else {
      delete chatPositions[key];
      this.log('deleted chat position');
    }
    this.chatPositions = chatPositions;
  },

  getChatSavedPosition(chat) {
    if(!POSITION_TRACKED_CHAT_TYPES.has(chat.type) || !chat.peerId) {
      return;
    }
    const threadId = chat.threadId || chat.monoforumThreadId;
    const key = chat.peerId + (threadId ? '_' + threadId : '');
    return this.chatPositions[key];
  },

  chatsSelectTab(chat, animate, isWarmSwap = false) {
    const tab = chat.container;
    if(this.prevTab === tab) {
      return;
    }
    if(animate === false || isWarmSwap) { // * will be used for Safari iOS history swipe
      disableTransition([tab, this.prevTab].filter(Boolean));
    }
    if(this.prevTab) {
      this.prevTab.classList.remove('active');
      if(!isWarmSwap) {
        this.chatsSelectTabDebounced();
        if(liteMode.isAvailable('animations') && animate !== false) {
          dispatchHeavyAnimationEvent(pause(250 + 150), 250 + 150);
        }
        const prevIdx = whichChild(this.prevTab);
        const idx = whichChild(tab);
        if(idx > prevIdx) {
          const found = appNavigationController.findItem((item) => item.context === chat);
          appNavigationController.spliceItems(found ? found.index : appNavigationController.getNextIndex(), 0, {
            type: 'chat',
            onPop: (canAnimate) => {
              this.setPeer({}, canAnimate);
              blurActiveElement();
            }
          });
        }
      }
    }
    tab.classList.remove('is-warm-parked');
    tab.classList.add('active');
    this.prevTab = tab;
  },

  overrideHash(peerId) {
    const username = peerId ? getPeerActiveUsernames(getPeer(peerId))[0] : undefined;
    const route = buildChatRouteFromPeer({
      peerId,
      username,
      threadId: peerId ? this.chat?.threadId : undefined
    });
    appNavigationController.setBaseChatRoute(route);
    appNavigationController.syncRoute(route);
  },

  closeFloatingLeftSidebar(animate, forceFloating = false) {
    if((!forceFloating && !mediaSizes.isFloatingLeftSidebar) || !this.chat?.peerId) {
      return false;
    }
    if(!document.body.classList.contains(LEFT_COLUMN_ACTIVE_CLASSNAME) && this.tabId !== APP_TABS.CHATLIST) {
      return false;
    }
    this.selectTab(APP_TABS.CHAT, animate);
    return true;
  },

  handleScreenChange(_from, to) {
    if(
      document.body.classList.contains(LEFT_COLUMN_ACTIVE_CLASSNAME) &&
      document.body.classList.contains(RIGHT_COLUMN_ACTIVE_CLASSNAME)
    ) {
      appSidebarRight.toggleSidebar(false);
    }
    if(
      (to === ScreenSize.medium || mediaSizes.isFloatingLeftSidebar) &&
      !document.documentElement.classList.contains('is-ugram-settings-open')
    ) {
      this.closeFloatingLeftSidebar(false, to === ScreenSize.medium);
    }
    this.appendEmojiAnimationContainer(to);
  },

  selectTab(id, animate) {
    if(animate === false) { // * will be used for Safari iOS history swipe
      disableTransition([appSidebarLeft.sidebarEl, this.columnEl, appSidebarRight.sidebarEl]);
    }
    document.body.classList.toggle(LEFT_COLUMN_ACTIVE_CLASSNAME, id === APP_TABS.CHATLIST);
    const prevTabId = this.tabId;
    if(prevTabId !== undefined) {
      this.overrideHash(id > APP_TABS.CHATLIST ? this.chat?.peerId : undefined);
      this.dispatchEvent('tab_changing', id);
    }
    this.log('selectTab', id, prevTabId);
    let animationPromise = liteMode.isAvailable('animations') ? doubleRaf() : Promise.resolve();
    if(
      prevTabId !== undefined &&
      prevTabId !== id &&
      liteMode.isAvailable('animations') &&
      animate !== false &&
      mediaSizes.activeScreen !== ScreenSize.large
    ) {
      const transitionTime = (mediaSizes.isMobile ? 250 : 200) + 100; // * cause transition time could be > 250ms
      animationPromise = pause(transitionTime);
      dispatchHeavyAnimationEvent(animationPromise, transitionTime);
    }
    this.tabId = id;
    blurActiveElement();
    if(mediaSizes.isMobile && prevTabId === APP_TABS.PROFILE && id < APP_TABS.PROFILE) {
      appSidebarRight.hide();
    }
    if(prevTabId !== undefined && id > prevTabId) {
      if(id < APP_TABS.PROFILE || !appNavigationController.findItemByType('im')) {
        appNavigationController.pushItem({
          type: 'im',
          onPop: (canAnimate) => {
            this.setPeer({}, canAnimate);
          }
        });
      }
    }
    const onImTabChange = window.onImTabChange;
    onImTabChange?.(id);
    return animationPromise;
  },

  updateStatus() {
    if(this.offline && this._lastSentOffline === true) {
      return Promise.resolve();
    }
    this._lastSentOffline = Boolean(this.offline);
    return this.managers.appUsersManager.updateMyOnlineStatus(this.offline);
  },

  goOffline() {
    this.offline = true;
    this.updateStatus();
  },

  ensureChatInited(chat) {
    if(!chat || chat.inited) {
      return;
    }
    if(chat.init) {
      chat.init();
      chat.init = null;
    }
    chat.inited = true;
  },

  destroyStandbyChat() {
    if(this.standbyChat) {
      this.destroyWarmChatInstance(this.standbyChat);
      this.standbyChat = undefined;
    }
  },

  scheduleStandbyChatPrewarm() {
    if(this.standbyChatTimer || !this.chatsContainer) {
      return;
    }
    this.standbyChatTimer = scheduleIdle(() => {
      this.standbyChatTimer = undefined;
      if(!this.chatsContainer) {
        return;
      }
      // First pre-init the primary empty chat if the user hasn't opened any chat yet.
      const primary = this.chats[0];
      if(primary && !primary.inited && !primary.peerId) {
        this.ensureChatInited(primary);
        this.scheduleStandbyChatPrewarm();
        return;
      }
      // Then keep one blank, pre-initialized standby Chat ready for the next cold top-level switch.
      if(!this.standbyChat) {
        const standby = new Chat(this, this.managers, true);
        standby.container.classList.add('is-warm-parked');
        this.chatsContainer.append(standby.container);
        try {
          this.ensureChatInited(standby);
          this.standbyChat = standby;
        } catch(_err) {
          standby.container.remove();
        }
      }
    }, 250);
  },

  takeStandbyChat() {
    const standby = this.standbyChat;
    if(standby && standby.container?.isConnected) {
      this.standbyChat = undefined;
      this.scheduleStandbyChatPrewarm();
      return standby;
    }
    const fresh = new Chat(this, this.managers, true);
    this.chatsContainer.append(fresh.container);
    this.scheduleStandbyChatPrewarm();
    return fresh;
  },

  destroyWarmChatInstance(chat) {
    if(!chat) {
      return;
    }
    chat.beforeDestroy?.();
    chat.container?.remove();
    chat.destroy?.();
  },

  getWarmChatKey(options) {
    if(!options?.peerId) {
      return undefined;
    }
    if(options.type && options.type !== ChatType.Chat) {
      return undefined;
    }
    if(
      options.query ||
      options.savedReaction ||
      options.fromTemporaryThread ||
      options.isPublicHashtag ||
      options.fromPeerId ||
      options.inputFilter ||
      options.hashtagType
    ) {
      return undefined;
    }
    return `${options.peerId}_${options.threadId || 0}_${options.monoforumThreadId || 0}`;
  },

  canParkWarmChat(chat) {
    return !!(
      chat &&
      chat.inited &&
      chat.peerId &&
      chat.type === ChatType.Chat &&
      !chat.query &&
      !chat.savedReaction &&
      !chat.isPreview &&
      !chat.setPeerPromise &&
      !chat.destroyPromise
    );
  },

  trimWarmChats(maxChats = MAX_CACHED_CHATS) {
    if(!this.warmChats) {
      return;
    }
    const maxWarm = Math.max(0, maxChats - this.chats.length);
    this.warmChats.setMaxSize(maxWarm);
  },

  parkWarmChat(chat) {
    if(!this.warmChats || !this.canParkWarmChat(chat)) {
      this.destroyWarmChatInstance(chat);
      return false;
    }
    const key = this.getWarmChatKey(chat);
    if(!key) {
      this.destroyWarmChatInstance(chat);
      return false;
    }
    const scroller = chat.bubbles?.scrollable;
    if(scroller) {
      chat._warmScrollTop = scroller.scrollPosition;
    }
    chat.container?.classList.remove('active');
    chat.container?.classList.add('is-warm-parked');
    setChatMediaSuspended(chat, true, animationIntersector);
    const existing = this.warmChats.peek(key);
    if(existing && existing !== chat) {
      this.warmChats.delete(key);
      this.destroyWarmChatInstance(existing);
    }
    this.warmChats.set(key, chat);
    this.trimWarmChats();
    return true;
  },

  flushPendingWarmParkChat(nextActiveChat) {
    const pending = this.pendingWarmParkChat;
    if(!pending) {
      return;
    }
    this.pendingWarmParkChat = undefined;
    if(pending === nextActiveChat) {
      return;
    }
    this.parkWarmChat(pending);
  },

  evictWarmChat(chatOrKey) {
    if(!chatOrKey) {
      return false;
    }
    const pending = this.pendingWarmParkChat;
    if(pending) {
      const matchesPending = typeof chatOrKey === 'string' ?
        this.getWarmChatKey(pending) === chatOrKey :
        pending === chatOrKey;
      if(matchesPending) {
        this.pendingWarmParkChat = undefined;
        this.destroyWarmChatInstance(pending);
        return true;
      }
    }
    if(!this.warmChats) {
      return false;
    }
    if(typeof chatOrKey === 'string') {
      const warmChat = this.warmChats.peek(chatOrKey);
      if(!warmChat) {
        return false;
      }
      this.warmChats.delete(chatOrKey);
      this.destroyWarmChatInstance(warmChat);
      return true;
    }
    for(const [key, value] of this.warmChats.entries()) {
      if(value === chatOrKey) {
        this.warmChats.delete(key);
        this.destroyWarmChatInstance(value);
        return true;
      }
    }
    return false;
  },

  activateWarmChat(warmChat, prevChat, animate) {
    const key = this.getWarmChatKey(warmChat);
    if(key) {
      this.warmChats.delete(key);
    }
    this.chats[0] = warmChat;
    this.flushPendingWarmParkChat(warmChat);
    if(prevChat && prevChat !== warmChat) {
      this.parkWarmChat(prevChat);
    }
    this.dispatchEvent('peer_changing', warmChat);
    this.dispatchEvent('chat_changing', {from: prevChat, to: warmChat});
    warmChat.container?.classList.remove('is-warm-parked');
    this.chatsSelectTab(warmChat, false, true);
    if(warmChat._warmScrollTop !== undefined) {
      const savedScrollTop = warmChat._warmScrollTop;
      warmChat._warmScrollTop = undefined;
      const scroller = warmChat.bubbles?.scrollable;
      if(scroller) {
        if(typeof scroller.setScrollPositionSilently === 'function') {
          scroller.setScrollPositionSilently(savedScrollTop);
        } else if(scroller.container) {
          scroller.container.scrollTop = savedScrollTop;
        }
      }
    }
    setChatMediaSuspended(warmChat, false, animationIntersector);
    warmChat.bubbles?.refreshReactionsNow?.();
    if(warmChat.peerId) {
      void warmChat.publishBackground('auto');
    }
    const searchTab = appSidebarRight.getTab(AppPrivateSearchTab);
    searchTab?.close();
    if(warmChat.sharedMediaTab) {
      appSidebarRight.replaceSharedMediaTab(warmChat.sharedMediaTab);
    }
    if(warmChat.bubbles?.lazyLoadQueue) {
      this.managers.apiFileManager.setQueueId(warmChat.bubbles.lazyLoadQueue.queueId);
    }
    this.dispatchEvent('peer_changed', warmChat);
    if(this.tabId !== APP_TABS.CHAT || (mediaSizes.isFloatingLeftSidebar && document.body.classList.contains(LEFT_COLUMN_ACTIVE_CLASSNAME))) {
      this.selectTab(APP_TABS.CHAT, animate);
    }
    fastRaf(() => {
      if(this.chat !== warmChat) {
        return;
      }
      warmChat.topbar?.pinnedMessage?.setCorrectIndex(0);
      warmChat.bubbles?.scrollable?.onScroll?.();
    });
  },

  createNewChat() {
    const chat = this.chats.length > 0 ? this.takeStandbyChat() : new Chat(this, this.managers, true);
    if(!chat.container.parentElement) {
      this.chatsContainer.append(chat.container);
    }
    this.chats.push(chat);
    this.evictExcessChats();
    return chat;
  },

  evictExcessChats(maxChats = MAX_CACHED_CHATS) {
    while(this.chats.length > maxChats) {
      const oldest = this.chats.shift();
      if(!oldest) {
        break;
      }
      appNavigationController.removeByType('chat', true);
      oldest.beforeDestroy();
      oldest.container.remove();
      oldest.destroy();
    }
    this.trimWarmChats(maxChats);
  },

  spliceChats(fromIndex, justReturn = true, animate, spliced) {
    if(fromIndex >= this.chats.length) {
      return;
    }
    // When `spliced` is passed in, the caller already trimmed the stack (so `this.chat` is
    // already the destination); the chat we're actually leaving is the top of `spliced`.
    const chatFrom = spliced?.length ? spliced[spliced.length - 1] : this.chat;
    if(this.chats.length > 1 && justReturn) {
      this.dispatchEvent('peer_changing', this.chat);
    }
    if(!spliced) {
      spliced = this.chats.splice(fromIndex, this.chats.length - fromIndex);
    }
    const chatTo = this.chat;
    this.dispatchEvent('chat_changing', {from: chatFrom, to: chatTo});
    // * -1 because one item is being sliced when closing the chat by calling .removeByType
    for(let i = 0; i < spliced.length - 1; ++i) {
      appNavigationController.removeByType('chat', true);
    }
    // * fix middle chat z-index on animation
    if(spliced.length > 1) {
      spliced.slice(0, -1).forEach((chat) => {
        chat.container.remove();
      });
    }
    this.chatsSelectTab(chatTo, animate);
    if(justReturn && chatTo !== chatFrom && chatTo.peerId) {
      chatTo.publishBackground(animate === false ? 'auto' : 'crossfade-backwards');
    }
    if(justReturn) {
      this.dispatchEvent('peer_changed', chatTo);
      const searchTab = appSidebarRight.getTab(AppPrivateSearchTab);
      searchTab?.close();
      appSidebarRight.replaceSharedMediaTab(chatTo.sharedMediaTab);
    }
    spliced.forEach((chat) => {
      chat.beforeDestroy();
    });
    setTimeout(() => {
      spliced.forEach((chat) => {
        chat.destroy();
      });
    }, 250 + 100);
  },

  async resolvePeerMigratedTo(peerId) {
    if(!peerId || peerId === NULL_PEER_ID) {
      return peerId;
    }
    // User peers never migrate — avoid an async worker RPC on every private chat click.
    if(typeof peerId.isUser === 'function' ? peerId.isUser() : peerId > 0) {
      return peerId;
    }
    // Fast synchronous lookup from main-thread peer mirror / store.
    const cachedChat = getCachedChatPeer(peerId) || getPeer(peerId);
    if(cachedChat) {
      if(cachedChat.migrated_to && cachedChat.pFlags?.deactivated) {
        return getPeerId(cachedChat.migrated_to) || peerId;
      }
      return peerId;
    }
    // Uncached group/channel: query worker with a short timeout so a slow/congested
    // worker never hangs chat opening.
    const getMigrated = this.managers?.appPeersManager?.getPeerMigratedTo;
    if(typeof getMigrated !== 'function') {
      return peerId;
    }
    try {
      const migrated = await Promise.race([
        Promise.resolve(getMigrated.call(this.managers.appPeersManager, peerId)).catch(() => undefined),
        pause(150).then(() => undefined)
      ]);
      return migrated || peerId;
    } catch{
      return peerId;
    }
  },

  async setPeer(options = {}, animate) {
    options.peerId ??= NULL_PEER_ID;
    options.peerId = await this.resolvePeerMigratedTo(options.peerId);
    const {peerId} = options;
    // * replenish `min` peer
    if(peerId && options.stack) {
      const peer = apiManagerProxy.getPeer(peerId);
      const isMin = peer && peer.pFlags.min;
      if(isMin && peerId.isUser()) {
        await this.managers.appUsersManager.getApiUsers([{
          _: 'inputUserFromMessage',
          msg_id: getServerMessageId(options.stack.mid),
          peer: await this.managers.appPeersManager.getInputPeerById(options.stack.peerId),
          user_id: peerId.toUserId()
        }]);
      } else if(isMin) {
        await this.managers.appChatsManager.resolveChannel({
          _: 'inputChannelFromMessage',
          msg_id: getServerMessageId(options.stack.mid),
          peer: await this.managers.appPeersManager.getInputPeerById(options.stack.peerId),
          channel_id: peerId.toChatId()
        });
      }
    }
    let chat = this.chat;
    const chatIndex = this.chats.indexOf(chat);
    const isPlainTopLevelSwitch = !!(
      peerId &&
      chatIndex === 0 &&
      !options.lastMsgId &&
      !options.startParam &&
      !options.text &&
      !options.mediaTimestamp &&
      !options.stack
    );
    if(isPlainTopLevelSwitch && this.pendingWarmParkChat && this.isSamePeer(this.pendingWarmParkChat, options)) {
      const restoredChat = this.pendingWarmParkChat;
      this.pendingWarmParkChat = undefined;
      const abortedChat = chat;
      this.chats[0] = restoredChat;
      if(abortedChat && abortedChat !== restoredChat) {
        this.destroyWarmChatInstance(abortedChat);
      }
      this.dispatchEvent('chat_changing', {from: abortedChat, to: restoredChat});
      this.chatsSelectTab(restoredChat, false, true);
      setChatMediaSuspended(restoredChat, false, animationIntersector);
      if(restoredChat.peerId) {
        void restoredChat.publishBackground('auto');
      }
      this.dispatchEvent('peer_changed', restoredChat);
      if(this.tabId !== APP_TABS.CHAT || (mediaSizes.isFloatingLeftSidebar && document.body.classList.contains(LEFT_COLUMN_ACTIVE_CLASSNAME))) {
        this.selectTab(APP_TABS.CHAT, animate);
      }
      return;
    }
    const isSamePeer = this.isSamePeer(chat, options);
    if(!peerId) {
      this.flushPendingWarmParkChat();
      if(options.isDeleting) {
        const deletingKey = this.getWarmChatKey(chat);
        if(deletingKey) {
          this.evictWarmChat(deletingKey);
        }
        await this.selectTab(APP_TABS.CHATLIST, animate);
        await chat.setPeer(options);
        return;
      }
      if(chatIndex > 0) {
        this.spliceChats(chatIndex, undefined, animate);
        return;
      } else if(mediaSizes.isFloatingLeftSidebar) {
        const isShown = document.body.classList.contains(LEFT_COLUMN_ACTIVE_CLASSNAME);
        this.selectTab(isShown ? APP_TABS.CHAT : APP_TABS.CHATLIST, animate);
        return;
      }
    } else if(chatIndex > 0 && chat.peerId && !isSamePeer) {
      const spliced = this.chats.splice(1, this.chats.length - 1);
      if(this.chat.peerId === peerId) {
        this.spliceChats(0, true, true, spliced);
        this.closeFloatingLeftSidebar(animate);
        return;
      } else {
        const ret = this.setPeer(options);
        this.spliceChats(0, false, false, spliced);
        return ret;
      }
    }
    // * don't reset peer if returning
    if(isSamePeer && mediaSizes.activeScreen <= ScreenSize.medium && (document.body.classList.contains(LEFT_COLUMN_ACTIVE_CLASSNAME) || this.tabId === APP_TABS.CHATLIST)) {
      this.selectTab(APP_TABS.CHAT, animate);
      return false;
    }
    let isWarmTopLevelSwap = !!(chatIndex === 0 && this.pendingWarmParkChat);
    if(isPlainTopLevelSwitch && !isSamePeer) {
      const warmKey = this.getWarmChatKey(options);
      const warmHit = warmKey && this.warmChats?.get(warmKey);
      if(warmHit) {
        this.activateWarmChat(warmHit, chat, animate);
        return;
      }
      if(warmKey && this.warmChats && this.chatsContainer && this.canParkWarmChat(chat)) {
        const prevChat = chat;
        const nextChat = this.takeStandbyChat();
        this.chats[0] = nextChat;
        // Keep `prevChat` visibly active until `nextChat` activates so cold opens never flash a
        // blank `#column-center` between hiding `prevChat` and revealing `nextChat`.
        this.pendingWarmParkChat = prevChat;
        this.dispatchEvent('chat_changing', {from: prevChat, to: nextChat});
        chat = nextChat;
        isWarmTopLevelSwap = true;
      }
    }
    if(peerId || mediaSizes.activeScreen !== ScreenSize.mobile) {
      let activated = false;
      let setPeerFailed = false;
      let fallbackActivateTimer;
      const activateChatTab = () => {
        if(activated || setPeerFailed) {
          return;
        }
        activated = true;
        if(fallbackActivateTimer !== undefined) {
          clearTimeout(fallbackActivateTimer);
          fallbackActivateTimer = undefined;
        }
        if(this.chat !== chat) {
          return;
        }
        this.chat.revealPreparedBackground?.();
        if(isWarmTopLevelSwap || this.pendingWarmParkChat) {
          this.chatsSelectTab(this.chat, false, true);
          this.flushPendingWarmParkChat(this.chat);
          this.selectTab(APP_TABS.CHAT, animate);
          return;
        }
        this.chatsSelectTab(this.chat, undefined);
        this.selectTab(APP_TABS.CHAT, animate);
      };
      const handleSetPeerError = (err) => {
        if(!err || err.message === 'peer changed' || err.type === 'PEER_CHANGED') {
          return;
        }
        this.log?.error?.('chat.setPeer error', err);
        if(!isInaccessibleChatError(err)) {
          return;
        }
        const isDiscussion = options.type === ChatType.Discussion || chat.type === ChatType.Discussion;
        const idx = this.chats.indexOf(chat);
        const isStackedInnerChat = idx > 0 && idx === this.chats.length - 1;
        if(!isStackedInnerChat && !isDiscussion) {
          return;
        }
        const wasActivated = activated;
        setPeerFailed = true;
        activated = true;
        if(fallbackActivateTimer !== undefined) {
          clearTimeout(fallbackActivateTimer);
          fallbackActivateTimer = undefined;
        }
        toastNew({langPackKey: this.getInaccessibleChatLangKey(peerId, isDiscussion)});
        if(idx > 0) {
          if(wasActivated) {
            appNavigationController.removeByType('chat', true);
          }
          this.spliceChats(idx, true, animate);
        } else if(this.chat === chat) {
          void this.setPeer({}, animate);
        }
      };
      if(peerId) {
        // Never let a slow worker/history/background promise make a chat click appear dead.
        fallbackActivateTimer = setTimeout(activateChatTab, 120);
      }
      let result;
      try {
        result = await chat.setPeer(options);
      } catch(err) {
        setPeerFailed = true;
        handleSetPeerError(err);
      }
      if(setPeerFailed) {
        return;
      }
      // * wait for cached render or cold top-level render (bounded by fallbackActivateTimer),
      // * and always watch result.promise for rejections (e.g. CHANNEL_PRIVATE)
      let waitPromise = Promise.resolve();
      if(result?.promise) {
        const trackedPromise = Promise.resolve(result.promise).catch((err) => {
          handleSetPeerError(err);
        });
        if(result.cached || isWarmTopLevelSwap) {
          waitPromise = trackedPromise;
        }
      }
      if(peerId) {
        const bgReady = this.appChatBackground?.getReadyPromise ?
          Promise.race([
            Promise.resolve(this.appChatBackground.getReadyPromise()).catch(noop),
            pause(60)
          ]) :
          Promise.resolve();
        Promise.all([
          waitPromise,
          bgReady
        ]).then(activateChatTab);
      }
    }
    if(!peerId) {
      this.selectTab(APP_TABS.CHATLIST, animate);
      return false;
    }
  },

  async setInnerPeer(options) {
    let {peerId} = options;
    if(peerId === NULL_PEER_ID || !peerId) {
      return;
    }
    peerId = options.peerId = await this.resolvePeerMigratedTo(peerId);
    if(!options.type) {
      if(options.threadId) {
        if(options.peerId === rootScope.myId) {
          options.type = ChatType.Saved;
        } else if(!apiManagerProxy.isForum(options.peerId) && !apiManagerProxy.isBotforum(options.peerId)) {
          options.type = ChatType.Discussion;
        }
      }
      options.type ??= ChatType.Chat;
    }
    if(options.type === ChatType.Discussion && this.isPeerForbidden(peerId)) {
      toastNew({langPackKey: this.getInaccessibleChatLangKey(peerId, true)});
      return;
    }
    // * reuse current chat
    const existingIndex = this.chats.findIndex((chat) => this.isSamePeer(chat, options) || (mediaSizes.activeScreen === ScreenSize.mobile && this.tabId === 0));
    if(existingIndex !== -1) {
      this.spliceChats(existingIndex + 1);
      return this.setPeer(options);
    }
    const oldChat = this.chat;
    this.flushPendingWarmParkChat(oldChat);
    let chat = oldChat;
    if(oldChat.inited && oldChat.peerId) { // * reuse an empty pre-inited chat
      chat = this.createNewChat();
    }
    if(chat !== oldChat && oldChat.peerId) {
      chat.preferredBackgroundTransition = 'crossfade-forwards';
    }
    this.dispatchEvent('chat_changing', {from: oldChat, to: chat});
    return this.setPeer(options);
  },

  openScheduled(peerId) {
    this.setInnerPeer({
      peerId,
      type: ChatType.Scheduled
    });
  },

  async toggleViewAsMessages(peerId, enabled) {
    if(peerId === rootScope.myId) {
      setAppState('settings', 'savedAsForum', !enabled);
    } else {
      await this.managers.appChatsManager.toggleViewForumAsMessages(peerId.toChatId(), enabled);
    }
    this.selectTab(APP_TABS.CHATLIST);
    appDialogsManager.toggleForumTabByPeerId(peerId, !enabled, false);
  },

  isSamePeer(options1, options2) {
    return options1.peerId === options2.peerId &&
      options1.threadId === options2.threadId &&
      options1.monoforumThreadId === options2.monoforumThreadId &&
      (options1.type !== ChatType.Static && options2.type !== ChatType.Static) &&
      (options1.type !== ChatType.Logs && options2.type !== ChatType.Logs) &&
      (typeof options1.type !== typeof options2.type || options1.type === options2.type);
  }
};
