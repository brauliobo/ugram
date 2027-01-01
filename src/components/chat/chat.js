import EventListenerBase from '@helpers/eventListenerBase';
import {logger, LogTypes} from '@lib/logger';
import appSidebarRight, {RIGHT_COLUMN_ACTIVE_CLASSNAME} from '@components/sidebarRight';
import {applyProfileElements} from '@components/sidebarRight/tabs/sharedMediaTab';
import {splitFullMid} from '@components/chat/bubbles';
import {AppPrivateSearchTab} from '@components/solidJsTabs/tabs';
import mediaSizes from '@helpers/mediaSizes';
import noop from '@helpers/noop';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import {getMiddleware} from '@helpers/middleware';
import {getAppState, setAppState} from '@stores/appStateSource';
import callbackify from '@helpers/callbackify';
import useStars from '@stores/stars';
import namedPromises from '@helpers/namedPromises';
import {isVerificationBot} from '@components/chat/utils';
import {isSensitive} from '@helpers/restrictions';
import {getPeer} from '@stores/peers';
import {applyPeerChangeCallback, bindChatChrome, readChatChromeSnapshot} from '@components/chat/chatChrome';
import {canSendFromPeer, isLikeGroupPeer} from '@stores/peerFlags';
import {appSettings, setAppSettings} from '@stores/appSettings';
import getHistoryStorage from '@stores/historyStorages';
import useAutoDownloadSettings from '@hooks/useAutoDownloadSettings';
import getPeerTranslation from '@hooks/usePeerTranslation';
import {ChatType} from '@components/chat/chatType';
import {animateSingle} from '@helpers/animation';
import {getFullPeerAccessor} from '@stores/fullPeers';
import {CHAT_SEARCH_KEYS, createValueSignal} from '@components/chat/chat/shared';
import {backgroundMethods} from '@components/chat/chat/backgrounds';
import {initMethods} from '@components/chat/chat/init';
import {actionMethods} from '@components/chat/chat/actions';
import backend from '@backend';
import {ChatRight, SpecialPeerKind} from '@backend/model';
import {NULL_PEER_ID} from '@backend/constants';
import uiEvents, {UI_EVENTS} from '@/ui/uiEvents';
import host from '@/host';

export {CHAT_SEARCH_KEYS};

export default class Chat extends EventListenerBase {
  constructor(appImManager, isMainChat, excludeParts = {}) {
    super();
    this.appImManager = appImManager;
    this.isMainChat = isMainChat;
    this.excludeParts = excludeParts;
    /**
     * True while this chat is off-screen on mobile (the chat list or profile tab is shown instead
     * of the chat). A theme/wallpaper that finishes loading in this window must NOT drive the
     * global background — otherwise opening a chat, then backing out before its theme loads, still
     * flips the background once the slow load lands. Reset on peer change, re-asserted when the
     * chat returns on screen (see `setBackgroundHidden`). Driven by the `tab_changing` listener.
     */
    this.backgroundHidden = false;
    this.staticMessages = [];
    this.chatInputSurplusPx = 0;
    this.pinnedFloatingHeightPx = 0;
    this.canManageAutoDelete = async() => {
      if(backend.model.peer.specialKind(this.peerId) !== undefined || this.peerId === backend.session.peekMyId()) {
        return false;
      }
      if(this.peerId.isUser()) {
        return true;
      }
      const {chat, isMonoforum} = await namedPromises({
        chat: backend.chats.getChat(this.peerId.toChatId()),
        isMonoforum: backend.chats.isMonoforum(this.peerId.toChatId())
      });
      return !isMonoforum && backend.model.peer.hasRights(chat, ChatRight.CHANGE_INFO);
    };
    this.log = logger('CHAT', LogTypes.Log | LogTypes.Warn | LogTypes.Debug | LogTypes.Error);
    this.log.warn('constructor');
    this.type = ChatType.Chat;
    this.animationGroup = `chat-${Math.round(Math.random() * 65535)}`;
    this.middlewareHelper = getMiddleware();
    this.destroyMiddlewareHelper = getMiddleware();
    if(!this.excludeParts.elements) {
      this.container = document.createElement('div');
      this.container.classList.add('chat', 'tabs-tab');
    }
    this.peerIdSignal = createValueSignal(this.peerId = NULL_PEER_ID);
    this.chatPaddingTop = createValueSignal(0);
    this.chatPaddingBottom = createValueSignal(0);
    this.recomputePaddings();
    this.sharedMediaTabs = [];
    this.stars = () => {
      this.starsAccessor ||= useStars();
      return this.starsAccessor();
    };
    this.appState = getAppState();
    this.setAppState = setAppState;
    this.appSettings = appSettings;
    this.setAppSettings = setAppSettings;
    this.fullPeer = () => getFullPeerAccessor(this.peerIdSignal[0]()).getSnapshot();
  }

  get gradientRenderer() {
    return this.appImManager.appChatBackground.getActiveGradientRenderer();
  }

  updateChatInputHeight(surplus) {
    if(this.chatInputSurplusPx === surplus) {
      return;
    }
    this.preservePaddingScroll();
    this.chatInputSurplusPx = surplus;
    this.container.style.setProperty('--chat-input-height-surplus', surplus + 'px');
    this.recomputePaddings();
  }

  updatePinnedFloatingHeight(value) {
    if(this.pinnedFloatingHeightPx === value) {
      return;
    }
    const delta = value - this.pinnedFloatingHeightPx;
    this.pinnedFloatingHeightPx = value;
    const scrollable = this.bubbles?.scrollable;
    const wasAtEnd = scrollable?.isScrolledToEnd;
    this.recomputePaddings();
    if(scrollable && wasAtEnd && delta > 0) {
      scrollable.setScrollPositionSilently(scrollable.scrollPosition + delta);
    }
  }

  preservePaddingScroll() {
    if(!this.bubbles || !this.bubbles.scrollable.isScrolledToEnd) {
      return;
    }
    this.preservePaddingScrollAbort?.();
    let finished = false;
    const timeout = setTimeout(() => {
      finished = true;
    }, 250);
    this.preservePaddingScrollAbort = () => {
      finished = true;
      clearTimeout(timeout);
      this.preservePaddingScrollAbort = undefined;
    };
    animateSingle(() => {
      if(finished) {
        return false;
      }
      this.bubbles.scrollable.setScrollPositionSilently(99999);
      return true;
    }, this.bubbles.scrollable.container);
  }

  cancelPreservePaddingScroll() {
    this.preservePaddingScrollAbort?.();
  }

  recomputePaddings() {
    const rem = 16;
    const collapse = this.isPreview || mediaSizes.isMobile;
    const topBase = collapse ? 3.5 : 4.5;
    const bottomBase = collapse ? 3.5 : 4;
    const top = Math.round(topBase * rem + this.pinnedFloatingHeightPx);
    const bottom = Math.round(bottomBase * rem + this.chatInputSurplusPx);
    this.chatPaddingTop[1](top);
    this.chatPaddingBottom[1](bottom);
    if(this.bubbles?.paddingTop) {
      this.bubbles.paddingTop.style.height = top + 'px';
    }
    if(this.bubbles?.paddingBottom) {
      this.bubbles.paddingBottom.style.height = bottom + 'px';
    }
    this.bubbles?.updateStickyIntersectorRootMargin?.();
  }

  setType(type) {
    this.type = type;
  }

  get isForumTopic() {
    return !!(this.isForum && this.threadId);
  }

  get isSensitive() {
    return isSensitive(backend.model.peer.restrictionReasons(this.peer));
  }

  onChangePeer(options, m) {
    const {peerId, threadId} = options;
    if(!this.excludeParts.elements) {
      const searchTab = appSidebarRight.getTab(AppPrivateSearchTab);
      searchTab?.close();
    }
    const peer = getPeer(peerId);
    const isForum = backend.model.peer.isForum(peer);
    const isBotforum = backend.model.peer.isBotForumView(peer);
    if(threadId && !isForum && !isBotforum) {
      options.type = options.peerId === backend.session.peekMyId() ? ChatType.Saved : ChatType.Discussion;
    }
    if(options.query) {
      options.type = ChatType.Search;
    }
    const type = options.type ?? ChatType.Chat;
    this.setType(type);
    this.applyChatPeerSnapshot(peerId);
    clearTimeout(this.deferredChromeTimer);
    this.unbindChatChrome?.();
    this.unbindChatChrome = undefined;
    this.deferredChromeTimer = setTimeout(() => {
      this.deferredChromeTimer = undefined;
      if(this.peerId !== peerId || this.destroyPromise) {
        return;
      }
      if(typeof m === 'function' && !m()) {
        return;
      }
      bindChatChrome(this, peerId, () => {
        if(this.peerId !== peerId) {
          return;
        }
        this.applyChatPeerSnapshot(peerId);
      }, {withScheduled: false, withPeerSettings: false});
    }, 80);
    if(isForum && threadId) {
      void backend.forums.getTopic({peerId, topicId: threadId});
    }
    if(this.selection) {
      this.selection.isScheduled = type === ChatType.Scheduled;
    }
    this.messagesStorageKey = `${this.peerId}_${this.type === ChatType.Scheduled ? 'scheduled' : 'history'}`;
    if(!this.excludeParts.sharedMedia) {
      this.sharedMediaTab = appSidebarRight.createSharedMediaTab();
      this.sharedMediaTabs.push(this.sharedMediaTab);
      const chat = this.peer;
      const linkedMonoforumId = backend.model.peer.isMonoforum(chat) ?
        backend.model.peer.linkedMonoforumPeerId(chat) :
        undefined;
      this.sharedMediaTab.setPeer(this.monoforumThreadId || linkedMonoforumId || peerId, threadId);
    }
    this.input?.clearHelper(); // костыль
    this.selection?.cleanup(); // TODO: REFACTOR !!!!!!
  }

  applyChatPeerSnapshot(peerId = this.peerId) {
    const snapshot = readChatChromeSnapshot(peerId);
    const peer = snapshot.peer || this.peer;
    this.noForwards = snapshot.noForwards;
    this.isLikeGroup = this._isLikeGroup(peerId, snapshot);
    this.isAnyGroup = snapshot.isAnyGroup;
    this.isMegagroup = snapshot.isMegagroup;
    this.isBroadcast = snapshot.isBroadcast;
    this.isChannel = snapshot.isChannel;
    this.isBot = snapshot.isBot;
    this.isForum = backend.model.peer.isForum(peer);
    this.isAllMessagesForum = this.isForum && !this.threadId;
    this.isAnonymousSending = backend.model.peer.hasAdminRight(peer, ChatRight.ANONYMOUS);
    this.isUserBlocked = snapshot.isUserBlocked;
    this.isPremiumRequired = snapshot.isPremiumRequired;
    this.isMonoforum = snapshot.isMonoforum;
    this.isBotforum = backend.model.peer.isBotForumView(peer);
    this.canManageDirectMessages = snapshot.canManageDirectMessages;
    this.canManageBotforumTopics = backend.model.peer.canManageBotforumTopics(peer);
    this.isRestricted = snapshot.isRestricted;
    if(snapshot.starsAmount !== undefined) {
      this.starsAmount = snapshot.starsAmount;
    } else if(this.starsAmountPeerId !== peerId && backend.supports('payments.stars')) {
      this.starsAmountPeerId = peerId;
      const middleware = this.middlewareHelper.get();
      void backend.payments.getPeerStarsAmount({peerId}).then((starsAmount) => {
        if(!middleware()) {
          return;
        }
        this.updateStarsAmount(starsAmount);
      });
    }
  }

  get requestHistoryOptionsPart() {
    const options = {
      peerId: this.peerId,
      threadId: this.threadId,
      monoforumThreadId: this.monoforumThreadId
    };
    CHAT_SEARCH_KEYS.forEach((key) => {
      options[key] = this[key];
    });
    if(this.hashtagType && this.hashtagType !== 'this') {
      options.peerId = NULL_PEER_ID;
      options.threadId = undefined;
      options.monoforumThreadId = undefined;
    }
    return options;
  }

  setPeer(options) {
    const {peerId, threadId, monoforumThreadId, messages, type} = options;
    if(!peerId) {
      this.inited = undefined;
    } else if(!this.inited) {
      if(this.init) {
        this.init();
        this.init = null;
      }
      this.inited = true;
    }
    const samePeer = this.appImManager.isSamePeer(this, options);
    if(!samePeer) {
      this.appImManager.dispatchEvent('peer_changing', this);
      this.peerIdSignal[1](this.peerId = peerId || NULL_PEER_ID);
      this.threadId = threadId;
      this.monoforumThreadId = monoforumThreadId;
      this.peer = getPeer(peerId);
      this.isForum = backend.model.peer.isForum(this.peer);
      this.isTemporaryThread = backend.model.message.isTempId(threadId);
      this.noInput = [ChatType.Static, ChatType.Logs].includes(type);
      this.middlewareHelper.clean();
      this.starsAmountPeerId = undefined;
      this.backgroundHidden = false;
      this.peerTranslation = getPeerTranslation(peerId);
      this.autoDownload = useAutoDownloadSettings(this.peer, this.appSettings);
    } else if(this.setPeerPromise) {
      return;
    }
    this.staticMessages = messages || [];
    if(!peerId) {
      this.peerIdSignal[1](this.peerId = 0);
      let promise;
      if(this === this.appImManager.chat) {
        this.currentTheme = undefined;
        this.currentWallPaper = undefined;
        promise = this.publishBackground('auto');
      }
      callbackify(promise, () => {
        appSidebarRight.toggleSidebar(false);
        this.cleanup(true);
        this.bubbles.setPeer({peerId, samePeer: false, sameSearch: false});
        this.appImManager.dispatchEvent('peer_changed', this);
        if(!this.excludeParts.sharedMedia) {
          appSidebarRight.replaceSharedMediaTab();
          this.destroySharedMediaTab();
          this.sharedMediaTab = undefined;
        }
      });
      return;
    }
    this.peerChanged = samePeer;
    let sameSearch = true;
    if(!samePeer || CHAT_SEARCH_KEYS.some((key) => options.hasOwnProperty(key))) {
      CHAT_SEARCH_KEYS.forEach((key) => {
        this[key] = options[key];
      });
      sameSearch = false;
    }
    const {requestHistoryOptionsPart} = this;
    const forKey = {type: backend.model.message.historyStorageType(requestHistoryOptionsPart), ...requestHistoryOptionsPart};
    this.changeHistoryStorageKey(backend.model.message.historyStorageKey(forKey), backend.model.message.historyStorageKey({...forKey, threadId: undefined}));
    if(options.fromTemporaryThread) {
      return Promise.resolve({
        cached: true,
        promise: this.finishPeerChange({
          peerId,
          middleware: () => {
            return this.peerId === peerId && this.threadId === threadId;
          }
        })
      });
    }
    const bubblesSetPeerPromise = this.bubbles.setPeer({...options, samePeer, sameSearch});
    const setPeerPromise = this.setPeerPromise = bubblesSetPeerPromise.then((result) => {
      return result.promise;
    }).catch(noop).finally(() => {
      if(this.setPeerPromise === setPeerPromise) {
        this.setPeerPromise = null;
      }
    });
    return bubblesSetPeerPromise;
  }

  changeHistoryStorageKey(key, keyNoThreadId) {
    this.disposeHistoryStorage?.();
    this.disposeHistoryStorage = undefined;
    if(!key) {
      return;
    }
    this.historyStorage = getHistoryStorage(key);
    this.historyStorageNoThreadId = getHistoryStorage(keyNoThreadId);
    host.history.toggleKeySubscription(key, true);
    this.disposeHistoryStorage = () => {
      host.history.toggleKeySubscription(key, false);
    };
  }

  destroySharedMediaTab(tab = this.sharedMediaTab) {
    if(!tab) {
      return;
    }
    indexOfAndSplice(this.sharedMediaTabs, tab);
    tab.destroy();
  }

  setMessageId(options = {}) {
    return this.setPeer({
      peerId: this.peerId,
      threadId: this.threadId,
      monoforumThreadId: this.monoforumThreadId,
      ...options
    });
  }

  finishPeerChange(options) {
    if(this.peerChanged) {
      return;
    }
    const peerId = this.peerId;
    this.peerChanged = true;
    this.wasAlreadyUsed = true;
    const {middleware} = options;
    this.cleanup(false);
    const sharedMediaTab = this.sharedMediaTab;
    applyPeerChangeCallback(this.topbar?.finishPeerChange(options));
    this.topicsBar?.setPeer(this.peerId, this.threadId);
    applyPeerChangeCallback(this.bubbles?.finishPeerChange());
    applyPeerChangeCallback(this.input?.finishPeerChange(options));
    void this.handleBackgrounds()?.then((callback) => {
      if(!middleware()) {
        return;
      }
      applyPeerChangeCallback(callback);
    });
    if(sharedMediaTab) {
      appSidebarRight.replaceSharedMediaTab(sharedMediaTab);
      this.sharedMediaTabs.filter((tab) => tab !== sharedMediaTab).forEach((tab) => this.destroySharedMediaTab(tab));
      this.deferredSidebarHydrateCleanup?.();
      let hydrated = false;
      let timer;
      const cleanup = () => {
        clearTimeout(timer);
        timer = undefined;
        uiEvents.removeEventListener(UI_EVENTS.RIGHT_SIDEBAR_TOGGLE, onSidebarToggle);
        if(this.deferredSidebarHydrateCleanup === cleanup) {
          this.deferredSidebarHydrateCleanup = undefined;
        }
      };
      const hydrate = () => {
        if(hydrated) {
          return;
        }
        hydrated = true;
        cleanup();
        if(!middleware() || this.sharedMediaTab !== sharedMediaTab || this.destroyPromise) {
          return;
        }
        void applyProfileElements(sharedMediaTab, () => middleware() && this.sharedMediaTab === sharedMediaTab && !this.destroyPromise);
        sharedMediaTab.loadSidebarMedia(true);
      };
      const onSidebarToggle = (enable) => {
        if(enable) {
          hydrate();
        }
      };
      this.deferredSidebarHydrateCleanup = cleanup;
      const isRightSidebarOpen = typeof document !== 'undefined' && document.body?.classList?.contains(RIGHT_COLUMN_ACTIVE_CLASSNAME);
      if(isRightSidebarOpen) {
        timer = setTimeout(hydrate, 80);
      } else {
        uiEvents.addEventListener(UI_EVENTS.RIGHT_SIDEBAR_TOGGLE, onSidebarToggle);
      }
      middleware?.onClean?.(cleanup);
    }
    if(this.container) {
      this.container.dataset.type = this.type === ChatType.Search ? 'chat' : this.type;
      this.container.classList.toggle('can-click-date', [ChatType.Chat, ChatType.Discussion, ChatType.Saved].includes(this.type));
    }
    this.log.setPrefix('CHAT-' + peerId + '-' + this.type);
    if(this.isMainChat) {
      this.appImManager.dispatchEvent('peer_changed', this);
    }
  }

  getMessage(mid) {
    if(typeof mid === 'string') {
      const {peerId, mid: _mid} = splitFullMid(mid);
      if(this.type === ChatType.Scheduled && peerId === this.peerId) {
        return host.history.peekMessageFromStorage(this.messagesStorageKey, _mid);
      }
      return backend.messages.peek(peerId, _mid);
    }
    return host.history.peekMessageFromStorage(this.messagesStorageKey, mid);
  }

  getMessageByPeer(peerId, mid) {
    if(!this.query) {
      return this.getMessage(mid);
    }
    return backend.messages.peek(peerId, mid);
  }

  async getMidsByMid(peerId, mid) {
    return backend.messages.getMidsByMessage(this.getMessageByPeer(peerId, mid));
  }

  getHistoryStorage(ignoreThreadId) {
    return ignoreThreadId ? this.historyStorageNoThreadId : this.historyStorage;
  }

  hasMessages() {
    const {history} = this.getHistoryStorage(true);
    return !!history.length;
  }

  getDialogOrTopic() {
    return backend.dialogs.get({
      peerId: this.peerId,
      threadId: (this.isForum || this.type === ChatType.Saved) && this.threadId
    });
  }

  getHistoryMaxId() {
    return this.getHistoryStorage().maxId;
  }

  isAggregatedMonoforum() {
    return !!(this.isMonoforum && this.canManageDirectMessages && !this.monoforumThreadId);
  }

  // * used to define need of avatars
  _isLikeGroup(peerId, snapshot) {
    if(peerId === backend.session.peekMyId()) {
      return true;
    }
    if(backend.model.peer.specialKind(peerId) === SpecialPeerKind.REPLIES) {
      return true;
    }
    if(this.type === ChatType.Search && this.hashtagType !== 'this') {
      return true;
    }
    if(this.type === ChatType.Logs) {
      return true;
    }
    const cachedPeer = getPeer(peerId);
    const isBotforum = backend.model.peer.isBotForumView(cachedPeer);
    const isLikeGroup = snapshot ? snapshot.isLikeGroup : isLikeGroupPeer(cachedPeer);
    return !isBotforum && isLikeGroup;
  }

  resetSearch() {
    this.searchSignal?.(undefined);
  }

  initSearch(options = {}) {
    if(!this.peerId) {
      return;
    }
    options.query ||= '';
    this.searchSignal(options);
  }

  canSend(action = ChatRight.SEND_MESSAGES) {
    if(isVerificationBot(this.peerId)) {
      return false;
    }
    if(this.type === ChatType.Saved && this.threadId !== this.peerId) {
      return false;
    }
    const snapshot = readChatChromeSnapshot(this.peerId, {
      isThread: !!this.threadId
    });
    return snapshot.peer ? canSendFromPeer(snapshot.peer, action, {isThread: !!this.threadId, peerId: this.peerId}) : true;
  }

  isStartButtonNeeded() {
    if(!this.isBot || isVerificationBot(this.peerId) || this.isBotforum) {
      return false;
    }
    const snapshot = readChatChromeSnapshot(this.peerId);
    return (!snapshot.dialog && !this.hasMessages()) || this.isUserBlocked;
  }

  isPremiumRequiredToContact(peerId = this.peerId) {
    return readChatChromeSnapshot(peerId).isPremiumRequired;
  }

  getMessageSendingParams() {
    return {
      peerId: this.peerId,
      threadId: this.threadId,
      updateStickersetOrder: this.appSettings.stickers.dynamicPackOrder,
      ...(this.input && {
        ...(this.input.getReplyTo() || false),
        ...(this.input.suggestedPost ? {replyToMsgId: this.input.suggestedPost.changeMid} : {}),
        scheduleDate: this.input.scheduleDate,
        scheduleRepeatPeriod: this.input.scheduleRepeatPeriod,
        silent: this.input.sendSilent,
        sendAsPeerId: this.input.sendAsPeerId,
        effect: this.input.effect(),
        suggestedPost: this.input.suggestedPost,
        ...this.input.getEphemeralSendingParams()
      }),
      replyToMonoforumPeerId: this.input?.suggestedPost?.monoforumThreadId ||
        this.input?.getReplyTo()?.replyToMonoforumPeerId ||
        this.monoforumThreadId,
      savedReaction: this.savedReaction
    };
  }

  isOurMessage(message) {
    if(this.isMegagroup) {
      return backend.model.message.isOut(message);
    }
    if(message.fromId === backend.session.peekMyId() && !backend.model.message.isPost(message)) {
      return true;
    }
    if(backend.model.message.isSavedOutForward(message)) {
      return true;
    }
    return false;
  }

  isOutMessage(message) {
    const isForwarded = backend.model.message.isForwarded(message);
    const isOut = this.isOurMessage(message) && (!isForwarded || this.peerId !== backend.session.peekMyId() || this.threadId);
    return !!isOut;
  }

  isPinnedMessagesNeeded() {
    return this.type === ChatType.Chat || (this.isForum && this.type !== ChatType.Static && this.type !== ChatType.Logs);
  }

  isForwardOfForward(message) {
    let is = backend.model.message.isForwardOfForward(message);
    if(is && this.type === ChatType.Saved) {
      const fwdInfo = backend.model.message.forwardInfo(message);
      if(fwdInfo?.savedSenderPeerId && fwdInfo.savedSenderPeerId === this.threadId) {
        is = false;
      }
    }
    return is;
  }

  getPostAuthor(message) {
    if(this.isLikeGroup) {
      return;
    }
    const fwdPostAuthor = backend.model.message.forwardInfo(message)?.postAuthor;
    const isPost = !!(backend.model.message.isPost(message) || (fwdPostAuthor && !this.isOutMessage(message)));
    if(!isPost) {
      return;
    }
    return backend.model.message.postAuthor(message) || fwdPostAuthor;
  }
}

Object.assign(Chat.prototype, backgroundMethods, initMethods, actionMethods);
