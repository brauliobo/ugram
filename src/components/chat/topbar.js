import {RIGHT_COLUMN_ACTIVE_CLASSNAME} from '@components/sidebarRight';
import mediaSizes, {ScreenSize} from '@helpers/mediaSizes';
import ButtonIcon from '@components/buttonIcon';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import createChatPinnedMessage from '@components/chat/pinnedMessage';
import ListenerSetter from '@helpers/listenerSetter';
import {LEFT_COLUMN_ACTIVE_CLASSNAME} from '@components/sidebarLeft';
import I18n, {i18n} from '@lib/langPack';
import blurActiveElement from '@helpers/dom/blurActiveElement';
import cancelEvent from '@helpers/dom/cancelEvent';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import replaceContent from '@helpers/dom/replaceContent';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import {makeMediaSize} from '@helpers/mediaSize';
import formatNumber from '@helpers/number/formatNumber';
import {bindChatChrome, createCoalescedCallback, readChatChromeSnapshot} from '@components/chat/chatChrome';
import {getMonoforumDialogs} from '@stores/dialogs';
import callbackify from '@helpers/callbackify';
import IS_LIVE_STREAM_SUPPORTED from '@environment/liveStreamSupport';
import {avatarNew, findUpAvatar} from '@components/avatarNew';
import {getMiddleware} from '@helpers/middleware';
import setBadgeContent from '@helpers/setBadgeContent';
import createBadge from '@helpers/createBadge';
import {ChatType} from '@components/chat/chatType';
import showRtmpStartStreamPopup from '@components/rtmp/adminPopup';
import groupCallsController from '@lib/calls/groupCallsController';
import {createTopbarPlates} from '@components/chat/topbarPlates';
import {createAutoDeleteIcon} from '@components/autoDeleteIcon';
import {mountChatTopbarShell} from '@components/chat/topbarVue';
import {
  createAsyncVerificationGuard,
  createTopbarShellModel,
  getTopbarIdentity,
  subscribeHistoryCounter
} from '@components/chat/topbarShellModel';
import {createChatTopbarNavigation} from '@components/vueTabs/chatTopbarNavigation';
import {getHistoryStorageAccessor} from '@stores/historyStorages';
import {appSettingsContract} from '@components/chat/topbar/shared';
import {initTopbarBoundHandlers, topbarActionMethods} from '@components/chat/topbar/actions';
import {buildTopbarMenuButtons} from '@components/chat/topbar/menuButtons';
import {topbarPinnedAndFloatingMethods} from '@components/chat/topbar/pinnedAndFloating';
import {openPeerProfileModal} from '@components/profile/peerProfileModalMount';
import backend, {BACKEND_EVENTS} from '@backend';
import {getPeerDeleteButtonText} from '@helpers/peerDialogType';
import {SearchFilterKind} from '@backend/model';
import {FOLDER_ID_ALL} from '@backend/constants';
import uiEvents, {UI_EVENTS} from '@/ui/uiEvents';

export default class ChatTopbar {
  constructor(chat, appSidebarRight) {
    this.chat = chat;
    this.appSidebarRight = appSidebarRight;
    this.canClickOnDirectMessagesBtn = true;
    this.pendingPinnedSetup = null;
    this.onResize = () => {
      this.setFloating();
    };
    this.onChangeScreen = () => {
      this.onResize();
    };
    this.setFloating = this.setFloating.bind(this);
    initTopbarBoundHandlers(this);
    this.listenerSetter = new ListenerSetter();
    this.menuButtons = [];
    this.buttonsToVerify = [];
    this.chatTopbarNavigation = createChatTopbarNavigation({
      chat: this.chat,
      sidebar: this.appSidebarRight,
      settings: appSettingsContract
    });
    this.buttonVerificationGuard = createAsyncVerificationGuard(() => getTopbarIdentity(this.chat));
    this.peerChangeGeneration = 0;
  }

  construct() {
    const shellModel = createTopbarShellModel({
      activateBack: this.onBtnBackClick.bind(this),
      activateProfile: this.onProfileClick.bind(this)
    });
    this.shell = mountChatTopbarShell({
      isPreview: !!this.chat.isPreview,
      model: shellModel
    });
    ({
      container: this.container,
      btnBack: this.btnBack,
      chatInfo: this.chatInfo,
      chatInfoContainer: this.chatInfoContainer,
      chatUtils: this.chatUtils,
      floatingPlatesWrapper: this.floatingPlatesWrapper,
      person: this.person,
      subtitle: this.subtitle,
      title: this.title
    } = this.shell);
    if(!this.chat.isPreview) {
      this.btnBackBadge = createBadge('span', 20, 'primary');
      this.btnBackBadge.classList.add('back-unread-badge');
      this.btnBack.append(this.btnBackBadge);
    }
    this.plates = createTopbarPlates(this, this.chat);
    if(this.menuButtons.length) {
      this.btnMore = ButtonMenuToggle({
        listenerSetter: this.listenerSetter,
        direction: 'bottom-left',
        buttons: this.menuButtons,
        positionPadding: {top: 7},
        onOpenBefore: async() => {
          const hasAutoDeleteButton = await this.chat.canManageAutoDelete();
          if(!hasAutoDeleteButton) {
            return;
          }
          const period = await this.chat.getAutoDeletePeriod();
          this.autoDeleteBtnMenuOptions.iconElement = createAutoDeleteIcon(period || 0);
        },
        onOpen: async() => {
          const deleteButton = this.menuButtons[this.menuButtons.length - 1];
          if(deleteButton?.element) {
            const deleteButtonText = await getPeerDeleteButtonText(this.chat.monoforumThreadId || this.peerId);
            deleteButton.element.lastChild.replaceWith(i18n(deleteButtonText));
          }
          this.autoDeleteBtnMenuOptions.onOpen?.();
          this.historyBtnMenuOptions?.onOpen?.();
        },
        onClose: () => {
          this.autoDeleteBtnMenuOptions.onClose?.();
          this.historyBtnMenuOptions?.onClose?.();
        }
      });
    }
    this.chatUtils.append(...[
      this.btnCall,
      this.btnGroupCall,
      this.btnGroupCallMenu,
      this.btnSearch,
      this.btnLogFilters,
      this.btnRightSidebar,
      this.btnMore
    ].filter(Boolean));
    this.syncRightSidebarToggleState();
    this.pushButtonToVerify(this.btnCall, this.verifyCallButton.bind(this, 'voice'));
    this.pushButtonToVerify(this.btnGroupCall, this.verifyVideoChatButton.bind(this, 'nonadmin'));
    this.pushButtonToVerify(this.btnGroupCallMenu, this.verifyRtmpButton.bind(this));
    if(this.pinnedMessage) {
      this.appendPinnedMessage(this.pinnedMessage);
    }
    this.plates.mount(this.floatingPlatesWrapper);
    this.listenerSetter.add(window)('resize', this.onResize);
    this.listenerSetter.add(mediaSizes)('changeScreen', this.onChangeScreen);
    this.listenerSetter.own(uiEvents.on(UI_EVENTS.RIGHT_SIDEBAR_TOGGLE, (enable) => {
      this.syncRightSidebarToggleState(enable);
    }));
  }

  isRightSidebarOpen() {
    if(typeof this.appSidebarRight?.isShown === 'boolean') {
      return this.appSidebarRight.isShown;
    }
    return document.body.classList.contains(RIGHT_COLUMN_ACTIVE_CLASSNAME);
  }

  syncRightSidebarToggleState(enable = this.isRightSidebarOpen()) {
    if(!this.btnRightSidebar) {
      return;
    }
    const isActive = !!enable;
    this.btnRightSidebar.classList.toggle('is-active', isActive);
    this.btnRightSidebar.setAttribute('aria-pressed', isActive ? 'true' : 'false');
  }

  onToggleRightSidebarClick() {
    const nextOpen = !this.isRightSidebarOpen();
    if(nextOpen && this.chat.sharedMediaTab && this.appSidebarRight && this.appSidebarRight.sharedMediaTab !== this.chat.sharedMediaTab) {
      this.appSidebarRight.replaceSharedMediaTab?.(this.chat.sharedMediaTab);
    }
    this.appSidebarRight?.toggleSidebar?.(nextOpen);
    this.syncRightSidebarToggleState(nextOpen);
  }

  onBtnBackClick(e) {
    if(e) {
      cancelEvent(e);
    }
    if(this.chat.isPreview) {
      this.chat.onPreviewClose?.();
      return;
    }
    if(this.chat.type === ChatType.Search) {
      this.chat.resetSearch();
      return;
    }
    this.chat.pop();
  }

  onProfileClick(e) {
    const avatar = e?.target ? findUpAvatar(e.target) : undefined;
    blurActiveElement();
    if(mediaSizes.activeScreen === ScreenSize.medium && document.body.classList.contains(LEFT_COLUMN_ACTIVE_CLASSNAME)) {
      this.onBtnBackClick();
      return;
    }
    if(avatar && avatar.classList.contains('has-stories')) {
      return;
    }
    if(this.isRightSidebarOpen()) {
      const sharedMediaTab = this.chat.sharedMediaTab || this.appSidebarRight?.sharedMediaTab;
      if(sharedMediaTab) {
        if(this.appSidebarRight?.sharedMediaTab && this.appSidebarRight.sharedMediaTab !== sharedMediaTab) {
          this.appSidebarRight.replaceSharedMediaTab?.(sharedMediaTab);
        }
        const history = this.appSidebarRight?.historyTabIds;
        if(Array.isArray(history) && history.length > 1 && history.includes(sharedMediaTab)) {
          void this.appSidebarRight.closeTabsUntilTab?.(sharedMediaTab);
        } else if(!Array.isArray(history) || history[history.length - 1] !== sharedMediaTab) {
          void sharedMediaTab.open?.();
        }
        sharedMediaTab.scrollable?.scrollIntoViewNew?.({
          element: sharedMediaTab.scrollable.container?.querySelector?.('.profile-content'),
          position: 'start'
        });
      } else {
        this.appSidebarRight?.toggleSidebar?.(true);
      }
      return;
    }
    const isSaved = this.chat.type === ChatType.Saved;
    const usePeerId = this.chat.monoforumThreadId || (isSaved ? (this.chat.threadId || this.peerId) : this.peerId);
    const useThreadId = (isSaved || this.chat.monoforumThreadId) ? undefined : this.chat.threadId;
    if(!usePeerId) {
      return;
    }
    const sourceAvatarEl = this.avatar?.node || this.person?.querySelector?.('.person-avatar') || avatar;
    openPeerProfileModal({
      peerId: usePeerId,
      threadId: useThreadId,
      sidebar: this.appSidebarRight,
      sourceAvatarEl
    });
  }

  pushButtonToVerify(element, verify) {
    if(!element) {
      return;
    }
    element.classList.add('hide');
    this.buttonsToVerify.push({element, verify});
  }

  constructUtils() {
    this.menuButtons = buildTopbarMenuButtons(this);
    this.btnSearch = ButtonIcon('search');
    this.attachClickEvent(this.btnSearch, () => {
      this.chat.initSearch();
    }, true);
    this.btnLogFilters = ButtonIcon('filter');
    this.attachClickEvent(this.btnLogFilters, () => {
      this.onFilterActionsClick();
    });
    this.btnRightSidebar = ButtonIcon('rightpanel chat-topbar-right-sidebar-toggle');
    this.btnRightSidebar.dataset.testid = 'chat-topbar-sidebar-toggle';
    this.btnRightSidebar.setAttribute('aria-label', 'Toggle info sidebar');
    this.syncRightSidebarToggleState();
    this.attachClickEvent(this.btnRightSidebar, () => {
      this.onToggleRightSidebarClick();
    });
  }

  addContact() {
    this.chatTopbarNavigation.openEditContact();
  }

  attachClickEvent(el, cb, noBlur) {
    attachClickEvent(el, (e) => {
      cancelEvent(e);
      !noBlur && blurActiveElement();
      cb(e);
    }, {listenerSetter: this.listenerSetter});
  }

  onCallClick(type) {
    this.chat.appImManager.callUser(this.peerId.toUserId(), type);
  }

  get peerId() {
    return this.chat.peerId;
  }

  constructPeerHelpers() {
    this.subtitle = document.createElement('div');
    this.subtitle.classList.add('info');
    if(backend.supports('messages.pin')) this.pinnedMessage = createChatPinnedMessage(this, this.chat);
    this.btnCall = ButtonIcon('phone');
    this.btnGroupCall = ButtonIcon('videochat');
    this.btnGroupCallMenu = ButtonMenuToggle({
      listenerSetter: this.listenerSetter,
      direction: 'bottom-left',
      buttons: [{
        icon: 'videochat',
        text: 'Rtmp.Topbar.StartVideoChat',
        onClick: this.onJoinGroupCallClick
      }, {
        icon: 'link',
        text: 'Rtmp.Topbar.StreamWith',
        onClick: () => {
          showRtmpStartStreamPopup({peerId: this.peerId});
        },
        verify: () => IS_LIVE_STREAM_SUPPORTED
      }],
      icon: 'videochat'
    });
    this.btnGroupCallMenu.setAttribute('aria-label', I18n.format('Rtmp.Topbar.StartVideoChat', true));
    this.attachClickEvent(this.btnCall, this.onCallClick.bind(this, 'voice'));
    this.attachClickEvent(this.btnGroupCall, this.onJoinGroupCallClick);
    this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.FOLDER_UNREAD, (folder) => {
      if(!this.btnBackBadge || folder.id !== FOLDER_ID_ALL) {
        return;
      }
      const size = folder.unreadUnmutedPeerIds.size;
      setBadgeContent(this.btnBackBadge, size ? '' + formatNumber(size, 1) : '');
    }));
    this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.CHAT_UPDATE, (chatId) => {
      if(this.peerId === chatId.toPeerId(true)) {
        const chat = this.chat.peer;
        if(!backend.model.peer.isBroadcast(chat)) {
          return;
        }
        this.verifyButtons();
      }
    }));
    this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.PEER_FULL_UPDATE, (peerId) => {
      if(this.peerId === peerId) {
        this.verifyButtons();
      }
    }));
    this.listenerSetter.add(groupCallsController)('instance', () => {
      if(this.chat.isAnyGroup || this.chat.isBroadcast) {
        this.verifyButtons();
      }
    });
    this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.CHAT_REQUESTS, ({chatId, recentRequesters, requestsPending}) => {
      if(this.peerId !== chatId.toPeerId(true)) {
        return;
      }
      const middleware = this.chat.bubbles.getMiddleware();
      this.plates.requests.set(this.peerId, recentRequesters.map((userId) => userId.toPeerId(false)), requestsPending).then((callback) => {
        if(!middleware()) {
          return;
        }
        callback();
      });
    }));
    this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.PEER_SETTINGS, async({peerId, settings}) => {
      if(this.peerId !== peerId) {
        return;
      }
      const callback = this.plates.actions.set(peerId, settings);
      callback();
    }));
    this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.CHAT_AUTOMATION_UPDATE, (connectedBot) => {
      this.plates.automation.handleConnectedBotUpdate(backend.model.peer.connectedBot(connectedBot)?.peerId?.toUserId());
    }));
    this.listenerSetter.own(uiEvents.on(UI_EVENTS.RIGHT_SIDEBAR_TOGGLE, () => {
      this.setFloating(); // * to calculate sponsored height
    }));
    this.onChatSetPeer = (mid, isTopMessage) => {
      const middleware = this.chat.bubbles.getMiddleware();
      if(!middleware() || !this.pinnedMessage) {
        return;
      }
      this.pinnedMessage.setUserHidden(!!this.chat.appState.hiddenPinnedMessages[this.chat.peerId]);
      if(isTopMessage) {
        this.pinnedMessage.unsetScrollDownListener();
        this.pinnedMessage.testMid(mid, 0);
      } else if(!this.pinnedMessage.isLocked()) {
        this.pinnedMessage.handleFollowingPinnedMessage();
        this.pinnedMessage.testMid(mid);
      }
    };
    this.chat.addEventListener('setPeer', this.onChatSetPeer);
    this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.PEER_PINNED_MESSAGES, ({peerId, mids}) => {
      if(this.chat.type !== ChatType.Pinned || peerId !== this.peerId) {
        return;
      }
      if(mids) {
        this.setTitle();
      }
    }));
    this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.MONOFORUM_DIALOGS_UPDATE, async({dialogs}) => {
      if(!this.chat.isMonoforum || !this.chat.monoforumThreadId) {
        return;
      }
      const found = dialogs.find((dialog) => dialog.parentPeerId === this.chat.peerId && dialog.peerId === this.chat.monoforumThreadId);
      if(!found) {
        return;
      }
      const callback = await (await this.plates.removeFee.setPeerId(this.chat.peerId)).result;
      callback();
    }));
    this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.AUTO_DELETE_PERIOD_UPDATE, ({peerId, period}) => {
      if(peerId !== this.peerId || this.chat.type !== ChatType.Chat) {
        return;
      }
      this.avatar.setAutoDeletePeriod(period);
    }));
    return this;
  }

  destroy() {
    this.peerChangeGeneration++;
    clearTimeout(this.deferredMetadataTimer);
    this.deferredMetadataTimer = undefined;
    this.unbindChatChrome?.();
    this.unbindChatChrome = undefined;
    this.buttonVerificationGuard.invalidate();
    if(this.onChatSetPeer) {
      this.chat.removeEventListener('setPeer', this.onChatSetPeer);
      this.onChatSetPeer = undefined;
    }
    this.listenerSetter.removeAll();
    this.status?.destroy();
    this.titleMiddlewareHelper?.destroy();
    this.avatarMiddlewareHelper?.destroy();
    this.pinnedMessage?.destroy();
    this.plates?.destroy();
    this.shell?.destroy();
    delete this.pinnedMessage;
    delete this.plates;
    delete this.shell;
  }

  cleanup() {
    if(!this.chat.peerId) {
      this.container.classList.add('hide');
    }
  }

  finishPeerChange(options) {
    const {peerId, threadId, monoforumThreadId} = this.chat;
    const identity = getTopbarIdentity(this.chat);
    const generation = ++this.peerChangeGeneration;
    this.buttonVerificationGuard.invalidate();
    const {middleware} = options;
    let newAvatar, newAvatarMiddlewareHelper;
    const isSaved = this.chat.type === ChatType.Saved;
    const isStackedChat = (this.chat.appImManager?.chats?.indexOf?.(this.chat) ?? -1) > 0;
    const needArrowBack = isStackedChat ||
      this.chat.type === ChatType.Search ||
      this.chat.type === ChatType.Discussion ||
      this.chat.type === ChatType.Pinned ||
      this.chat.type === ChatType.Scheduled;
    if([ChatType.Chat, ChatType.Static, ChatType.Logs].includes(this.chat.type) || isSaved) {
      const usePeerId = monoforumThreadId || (isSaved ? threadId : peerId);
      const useThreadId = isSaved ? undefined : threadId;
      const avatar = this.avatar;
      if(!avatar ||
        avatar.node.dataset.peerId.toPeerId() !== usePeerId ||
        avatar.node.dataset.threadId !== (useThreadId ? '' + useThreadId : undefined) ||
        peerId === backend.session.peekMyId()) {
        newAvatar = avatarNew({
          middleware: (newAvatarMiddlewareHelper = getMiddleware()).get(),
          isDialog: true,
          size: 40,
          peerId: usePeerId,
          threadId: useThreadId,
          wrapOptions: {customEmojiSize: makeMediaSize(30, 30)},
          withStories: true,
          withVideoAvatar: true,
          meAsNotes: isSaved
        });
        newAvatar.node.classList.add('person-avatar');
      } else {
        newAvatar = this.avatar;
      }
    }
    this.status?.destroy();
    const status = this.status = this.createStatus();
    const extras = {
      setActionsCallback: undefined,
      setChatRemoveFeeCallback: undefined,
      setRequestsCallback: undefined,
      setStatusCallback: undefined,
      setTitleCallback: undefined
    };
    let didInitialApply = false;
    let appliedTitleCb;
    let appliedFallbackTitle;
    let appliedStatusCb;
    let appliedRequestsCb;
    let appliedActionsCb;
    let appliedRemoveFeeCb;
    let lastVerifyPeer;
    let lastVerifyFullPeer;
    let chromeChanged = false;
    const apply = () => {
      if(generation !== this.peerChangeGeneration || identity !== getTopbarIdentity(this.chat)) {
        return;
      }
      const isInitialApply = !didInitialApply;
      const snapshot = readChatChromeSnapshot(peerId);
      const canHaveSomeButtons = !(this.chat.type === ChatType.Pinned || this.chat.type === ChatType.Scheduled || this.chat.type === ChatType.Static || this.chat.type === ChatType.Logs);
      const canHaveSearch = canHaveSomeButtons || this.chat.type === ChatType.Logs;
      if(this.btnSearch) {
        this.btnSearch.classList.toggle('hide', !canHaveSearch);
      }
      if(this.btnLogFilters) {
        this.btnLogFilters.classList.toggle('hide', this.chat.type !== ChatType.Logs);
      }
      if(this.btnRightSidebar) {
        this.btnRightSidebar.classList.toggle('hide', !canHaveSomeButtons);
        this.syncRightSidebarToggleState();
      }
      if(this.avatar !== newAvatar) {
        if(newAvatar) {
          this.person.prepend(newAvatar.node);
        }
        if(this.avatar) {
          this.avatarMiddlewareHelper.destroy();
          this.avatar.node.remove();
        }
        this.avatar = newAvatar;
        this.avatarMiddlewareHelper = newAvatarMiddlewareHelper;
        this.container.classList.toggle('has-avatar', !!newAvatar);
      }
      this.avatar?.setAutoDeletePeriod(this.chat.type === ChatType.Chat ? snapshot.autoDeletePeriod : undefined);
      if(isInitialApply || chromeChanged || snapshot.peer !== lastVerifyPeer || snapshot.fullPeer !== lastVerifyFullPeer) {
        lastVerifyPeer = snapshot.peer;
        lastVerifyFullPeer = snapshot.fullPeer;
        this.verifyButtons();
      }
      if(!isInitialApply && chromeChanged) {
        chromeChanged = false;
        status?.prepare(false)?.then((callback) => middleware() && callback?.());
      }
      const canHaveMore = canHaveSomeButtons || this.chat.type === ChatType.Logs;
      if(this.btnMore) {
        this.btnMore.classList.toggle('hide', !canHaveMore);
      }
      if(isInitialApply || this.pendingPinnedSetup) {
        this.revealPreparedPinnedMessage();
      }
      if(!extras.setTitleCallback) {
        const peer = snapshot.peer;
        const fallbackTitle = (backend.model.peer.isUser(peer) ?
          backend.model.peer.firstName(peer) :
          backend.model.peer.title(peer)) || '';
        if(isInitialApply || fallbackTitle !== appliedFallbackTitle) {
          appliedFallbackTitle = fallbackTitle;
          replaceContent(this.title, fallbackTitle);
        }
      } else if(extras.setTitleCallback !== appliedTitleCb) {
        appliedTitleCb = extras.setTitleCallback;
        extras.setTitleCallback();
      }
      if(extras.setStatusCallback !== appliedStatusCb) {
        appliedStatusCb = extras.setStatusCallback;
        extras.setStatusCallback?.();
      }
      this.subtitle.classList.toggle('hide', !extras.setStatusCallback);
      this.container.classList.remove('hide');
      if(isInitialApply) {
        this.plates.live?.setPeerId(peerId);
        this.plates.groupCall?.setPeerId(peerId);
        this.plates.translation?.setPeerId(peerId);
        this.plates.sponsored?.setPeerId(peerId);
      }
      if(extras.setRequestsCallback !== appliedRequestsCb) {
        appliedRequestsCb = extras.setRequestsCallback;
        extras.setRequestsCallback?.();
      }
      if(extras.setActionsCallback !== appliedActionsCb) {
        appliedActionsCb = extras.setActionsCallback;
        extras.setActionsCallback?.();
      }
      if(extras.setChatRemoveFeeCallback !== appliedRemoveFeeCb) {
        appliedRemoveFeeCb = extras.setChatRemoveFeeCallback;
        extras.setChatRemoveFeeCallback?.();
      }
      this.container.classList.toggle('show-back-button', needArrowBack);
      didInitialApply = true;
    };
    const scheduleApply = createCoalescedCallback(() => {
      if(generation !== this.peerChangeGeneration || !middleware()) {
        return;
      }
      apply();
    });
    clearTimeout(this.deferredMetadataTimer);
    this.deferredMetadataTimer = undefined;
    this.unbindChatChrome?.();
    this.unbindChatChrome = undefined;
    this.plates.requests?.unset(peerId);
    this.plates.actions?.unset(peerId);
    this.plates.removeFee?.hide();
    void this.setTitleManual().then((callback) => {
      if(generation !== this.peerChangeGeneration || !middleware()) {
        return;
      }
      extras.setTitleCallback = callback;
      scheduleApply();
    });
    void status?.prepare(true).then((callback) => {
      if(generation !== this.peerChangeGeneration || !middleware()) {
        return;
      }
      extras.setStatusCallback = callback;
      scheduleApply();
    });
    const applyPlate = (acked, onPending, onReady) => {
      if(!acked.cached) {
        onPending();
      }
      callbackify(acked.result, (callback) => {
        if(generation !== this.peerChangeGeneration || !middleware()) {
          return;
        }
        onReady(callback);
        if(didInitialApply) {
          scheduleApply();
        }
      });
    };
    this.deferredMetadataTimer = setTimeout(() => {
      this.deferredMetadataTimer = undefined;
      if(generation !== this.peerChangeGeneration || !middleware()) {
        return;
      }
      bindChatChrome(this, peerId, () => {
        if(generation !== this.peerChangeGeneration || !middleware()) {
          return;
        }
        chromeChanged = true;
        scheduleApply();
      }, {withScheduled: false});
      if(this.plates.requests) applyPlate(this.plates.requests.setPeerId(peerId), () => this.plates.requests?.unset(peerId), (callback) => extras.setRequestsCallback = callback);
      if(this.plates.actions) applyPlate(this.plates.actions.setPeerId(peerId), () => this.plates.actions?.unset(peerId), (callback) => extras.setActionsCallback = callback);
      if(this.plates.removeFee) applyPlate(this.plates.removeFee.setPeerId(peerId), () => this.plates.removeFee?.hide(), (callback) => extras.setChatRemoveFeeCallback = callback);
    }, 80);
    if(backend.supports('messages.pin')) void this.setupPinnedMessageForPeer();
    if(!middleware() && newAvatarMiddlewareHelper) {
      newAvatarMiddlewareHelper.destroy();
    }
    return apply;
  }

  async setTitleManual(count) {
    const {peerId, threadId, monoforumThreadId} = this.chat;
    let titleEl;
    const prevTitleMiddlewareHelper = this.titleMiddlewareHelper;
    const middlewareHelper = getMiddleware();
    const middleware = middlewareHelper.get();
    const titleRequestId = (this.titleRequestId = (this.titleRequestId || 0) + 1);
    const isStale = () => titleRequestId !== this.titleRequestId || !middleware();
    if(this.chat.type === ChatType.Pinned) {
      titleEl = count === undefined ? i18n('Loading') : i18n('PinnedMessagesCount', [count]);
      if(count === undefined) {
        backend.messages.getSearchCounters({peerId, filters: [backend.model.input.searchFilter(SearchFilterKind.PINNED)], canCache: false}).then((result) => {
          if(isStale()) {
            return;
          }
          const pinnedCount = result[0].count;
          this.setTitle(pinnedCount);
          if(!pinnedCount) {
            this.chat.appImManager.setPeer();
            const originalChat = this.chat.appImManager.chat;
            if(originalChat.topbar.pinnedMessage) {
              originalChat.topbar.pinnedMessage.setHidden(true);
            }
          }
        });
      }
    } else if(this.chat.type === ChatType.Scheduled) {
      titleEl = i18n(peerId === backend.session.peekMyId() ? 'Reminders' : 'ScheduledMessages');
    } else if(this.chat.type === ChatType.Discussion) {
      const el = this.messagesCounter({
        middleware,
        key: 'Chat.Title.Comments',
        minusFirst: this.chat.isForum
      });
      if(count === undefined) {
        const historyStorage = this.chat.getHistoryStorage();
        if(isStale()) {
          middlewareHelper.destroy();
          return;
        }
        el.compareAndUpdate(typeof historyStorage.count !== 'number' ?
          {key: 'Loading', args: undefined} :
          {args: [historyStorage.count - (this.chat.isForum ? 1 : 0)]});
      }
      titleEl = el.element;
    } else if(this.chat.type === ChatType.Chat || this.chat.type === ChatType.Saved || this.chat.type === ChatType.Static || this.chat.type === ChatType.Logs) {
      const usePeerId = monoforumThreadId || (this.chat.type === ChatType.Saved ? threadId : peerId);
      [titleEl] = await Promise.all([
        wrapPeerTitle({
          peerId: usePeerId,
          dialog: true,
          withIcons: !threadId,
          threadId,
          wrapOptions: {middleware},
          meAsNotes: this.chat.type === ChatType.Saved
        })
      ]);
      if(isStale()) {
        middlewareHelper.destroy();
        return;
      }
    }
    return () => {
      if(isStale()) {
        middlewareHelper.destroy();
        return;
      }
      replaceContent(this.title, titleEl);
      if(prevTitleMiddlewareHelper && prevTitleMiddlewareHelper !== middlewareHelper) {
        prevTitleMiddlewareHelper.destroy();
      }
      this.titleMiddlewareHelper = middlewareHelper;
    };
  }

  setTitle(count) {
    this.setTitleManual(count).then((setTitleCallback) => setTitleCallback?.());
  }

  messagesCounter({middleware, key, minusFirst, displayLoading}) {
    const el = new I18n.IntlElement(displayLoading ? {
      key: 'Loading'
    } : {
      key,
      args: [1]
    });
    const historyOptions = this.chat.requestHistoryOptionsPart;
    const storageKey = backend.model.message.historyStorageKey({
      type: backend.model.message.historyStorageType(historyOptions),
      ...historyOptions
    });
    subscribeHistoryCounter({
      accessor: getHistoryStorageAccessor(storageKey),
      displayLoading,
      middleware,
      minusFirst,
      onCount: (count) => el.compareAndUpdate({key, args: [count]})
    });
    return el;
  }

  createStatus() {
    if(!this.subtitle || (this.chat.type !== ChatType.Chat && this.chat.type !== ChatType.Saved)) {
      return;
    }
    const middlewareHelper = getMiddleware();
    const middleware = middlewareHelper.get();
    const listenerSetter = new ListenerSetter();
    let prepare;
    if(this.chat.type === ChatType.Saved || this.peerId === backend.session.peekMyId()) {
      const el = this.messagesCounter({
        middleware,
        key: 'messages',
        displayLoading: this.peerId === backend.session.peekMyId()
      });
      prepare = async() => {
        const historyStorage = this.chat.getHistoryStorage();
        el.compareAndUpdate({args: [historyStorage.count]});
        return () => replaceContent(this.subtitle, el.element);
      };
    } else if(this.chat.threadId) {
      prepare = async() => {
        const title = await wrapPeerTitle({peerId: this.peerId, dialog: true});
        const span = i18n('TopicProfileStatus', [title]);
        return () => replaceContent(this.subtitle, span);
      };
    } else if(this.chat.isMonoforum && this.chat.canManageDirectMessages && !this.chat.monoforumThreadId) {
      const localInitial = getMonoforumDialogs(this.peerId);
      const threadsEl = new I18n.IntlElement({
        key: 'ChannelDirectMessages.ThreadsCount',
        args: [localInitial.length || '~']
      });
      const refreshThreadsCount = () => {
        const local = getMonoforumDialogs(this.peerId);
        if(local.length) {
          threadsEl.compareAndUpdate({key: 'ChannelDirectMessages.ThreadsCount', args: [local.length]});
        }
        void backend.monoforums.getDialogs({parentPeerId: this.peerId, limit: 1}).then(({count}) => {
          if(!middleware()) {
            return;
          }
          threadsEl.compareAndUpdate({
            key: 'ChannelDirectMessages.ThreadsCount',
            args: [count]
          });
        });
      };
      listenerSetter.own(backend.events.on(BACKEND_EVENTS.MONOFORUM_DIALOGS_UPDATE, ({dialogs}) => {
        if(!dialogs.find((dialog) => dialog.parentPeerId === this.chat.peerId)) {
          return;
        }
        refreshThreadsCount();
      }));
      listenerSetter.own(backend.events.on(BACKEND_EVENTS.MONOFORUM_DIALOGS_DROP, () => {
        refreshThreadsCount();
      }));
      prepare = async() => {
        refreshThreadsCount();
        return () => replaceContent(this.subtitle, threadsEl.element);
      };
    } else if(this.chat.isMonoforum) {
      const initialCount = this.chat.getHistoryStorage()?.count;
      const messagesEl = new I18n.IntlElement({
        key: 'ChannelDirectMessages.MessagesCount',
        args: [initialCount || '~']
      });
      let monoforumCountTimer;
      const refreshMessagesCount = () => {
        const count = this.chat.getHistoryStorage()?.count;
        if(typeof count === 'number') {
          messagesEl.compareAndUpdate({
            key: 'ChannelDirectMessages.MessagesCount',
            args: [count]
          });
        }
        clearTimeout(monoforumCountTimer);
        monoforumCountTimer = setTimeout(() => {
          if(!middleware()) {
            return;
          }
          const {inputFilter, ...query} = this.chat.requestHistoryOptionsPart;
          void backend.messages.getHistory({
            ...query,
            filter: inputFilter,
            fetchIfWasNotFetched: true,
            limit: 1
          }).then((result) => {
            if(!middleware()) {
              return;
            }
            messagesEl.compareAndUpdate({
              key: 'ChannelDirectMessages.MessagesCount',
              args: [result.count]
            });
          });
        }, 80);
      };
      middleware.onDestroy(() => clearTimeout(monoforumCountTimer));
      listenerSetter.own(backend.events.on(BACKEND_EVENTS.HISTORY_MULTIAPPEND, (message) => {
        if(message.peerId !== this.chat.peerId) {
          return;
        }
        if(this.chat.monoforumThreadId && backend.model.message.savedPeerId(message) !== this.chat.monoforumThreadId) {
          return;
        }
        refreshMessagesCount();
      }));
      listenerSetter.own(backend.events.on(BACKEND_EVENTS.HISTORY_DELETE, ({peerId}) => {
        if(peerId !== this.chat.peerId) {
          return;
        }
        refreshMessagesCount();
      }));
      prepare = async() => {
        refreshMessagesCount();
        return () => replaceContent(this.subtitle, messagesEl.element);
      };
    } else {
      const peerId = this.peerId;
      listenerSetter.own(backend.events.on(BACKEND_EVENTS.PEER_TYPINGS, ({peerId: _peerId}) => {
        if(peerId === _peerId) {
          setAuto();
        }
      }));
      listenerSetter.own(backend.events.on(BACKEND_EVENTS.USER_UPDATE, (userId) => {
        if(peerId === userId.toPeerId()) {
          setAuto();
        }
      }));
      const interval = window.setInterval(() => setAuto(), 60e3);
      middleware.onDestroy(() => {
        clearInterval(interval);
      });
      prepare = (needClear) => {
        return this.chat.appImManager.setPeerStatus({
          peerId,
          element: this.subtitle,
          needClear,
          useWhitespace: false,
          middleware
        });
      };
    }
    middleware.onDestroy(() => {
      listenerSetter.removeAll();
    });
    const setAuto = () => {
      prepare(false).then((callback) => middleware() && callback?.());
    };
    return {
      prepare,
      destroy: () => middlewareHelper.destroy()
    };
  }
}

Object.assign(ChatTopbar.prototype, topbarActionMethods, topbarPinnedAndFloatingMethods);
