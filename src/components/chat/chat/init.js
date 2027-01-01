import {APP_TABS} from '@lib/appImManager';
import appSidebarRight from '@components/sidebarRight';
import ChatBubbles from '@components/chat/bubbles';
import ChatContextMenu from '@components/chat/contextMenu';
import ChatInput from '@components/chat/input';
import ChatSelection from '@components/chat/selection';
import ChatTopbar from '@components/chat/topbar';
import ChatTopicsBar from '@components/chat/topicsBar';
import mediaSizes, {ScreenSize} from '@helpers/mediaSizes';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import animationIntersector from '@components/animationIntersector';
import deferredPromise from '@helpers/cancellablePromise';
import TopbarSearch from '@components/chat/topbarSearch';
import AppChatSearchTab from '@components/sidebarLeft/tabs/chatSearchTab';
import {getAppSidebarLeft} from '@components/sidebarLeft/getAppSidebarLeft';
import liteMode from '@helpers/liteMode';
import namedPromises from '@helpers/namedPromises';
import PriceChangedInterceptor from '@components/chat/priceChangedInterceptor';
import debounce from '@helpers/schedulers/debounce';
import {ChatType} from '@components/chat/chatType';
import backend, {BACKEND_EVENTS} from '@backend';

function evictIfInactiveWarmChat(chat) {
  if(chat !== chat.appImManager.chat) {
    chat.appImManager.evictWarmChat?.(chat);
    return true;
  }
  return false;
}

export const initMethods = {
  init() {
    this.topbar = new ChatTopbar(this, appSidebarRight);
    this.topicsBar = !this.isPreview ? new ChatTopicsBar(this) : undefined;
    this.bubbles = new ChatBubbles(this);
    this.input = new ChatInput(this, this.appImManager, 'chat-input-main');
    this.contextMenu = new ChatContextMenu(this);
    this.selection = new ChatSelection(this, this.bubbles, this.input);
    this.priceChangedInterceptor = new PriceChangedInterceptor({
      chat: this,
      listenerSetter: this.bubbles.listenerSetter
    });
    this.topbar.constructUtils();
    this.topbar.constructPeerHelpers();
    this.topbar.construct();
    this.input.construct();
    this.bubbles.constructPeerHelpers();
    this.input.constructPeerHelpers();
    this.priceChangedInterceptor.init();
    if(!IS_TOUCH_SUPPORTED) {
      this.bubbles.setReactionsHoverListeners();
    }
    this.bubbles.attachContainerListeners();
    this.bubblesViewport = document.createElement('div');
    this.bubblesViewport.classList.add('bubbles-viewport', 'disable-hover');
    if(this.topicsBar) {
      this.container.append(this.topbar.container, this.topicsBar.container, this.bubbles.container, this.bubblesViewport, this.input.chatInput);
    } else {
      this.container.append(this.topbar.container, this.bubbles.container, this.bubblesViewport, this.input.chatInput);
    }
    this.bubbles.listenerSetter.own(backend.events.on(BACKEND_EVENTS.DIALOG_MIGRATE, ({migrateFrom, migrateTo}) => {
      if(this.peerId === migrateFrom) {
        if(evictIfInactiveWarmChat(this)) {
          return;
        }
        this.setPeer({peerId: migrateTo});
      }
    }));
    // Spacer heights depend on the screen (desktop reserves a wider floating-plate buffer
    // than handheld), so recompute them when crossing the mobile boundary. See recomputePaddings().
    this.bubbles.listenerSetter.add(mediaSizes)('changeScreen', () => {
      this.recomputePaddings();
    });
    if(!this.isPreview) {
      // Preview popup owns its own lifecycle — these callbacks talk to the main appImManager
      // and would close the *real* chat behind the popup if the previewed dialog got dropped.
      this.bubbles.listenerSetter.own(backend.events.on(BACKEND_EVENTS.DIALOG_DROP, (dialog) => {
        if(dialog.peerId === this.peerId && (backend.model.dialog.isDialog(dialog) || this.threadId === backend.model.dialog.key(dialog))) {
          if(evictIfInactiveWarmChat(this)) {
            return;
          }
          this.appImManager.setPeer({isDeleting: true});
        }
      }));
      this.bubbles.listenerSetter.own(backend.events.on(BACKEND_EVENTS.MONOFORUM_DIALOGS_DROP, ({ids, parentPeerId}) => {
        if(parentPeerId === this.peerId && ids.includes(this.monoforumThreadId)) {
          if(evictIfInactiveWarmChat(this)) {
            return;
          }
          this.appImManager.setPeer({isDeleting: true});
        }
      }));
    }
    this.bubbles.listenerSetter.own(backend.events.on(BACKEND_EVENTS.CHAT_UPDATE, async(chatId) => {
      const {peerId} = this;
      if(peerId.isAnyChat() && peerId.toChatId() === chatId) {
        const middleware = this.middlewareHelper.get();
        const {starsAmount, isAnonymousSending, peer} = await namedPromises({
          starsAmount: backend.chats.getStarsAmount(chatId),
          isAnonymousSending: backend.messages.isAnonymousSending(peerId),
          peer: backend.peers.get(peerId)
        });
        if(!middleware()) {
          return;
        }
        this.canManageDirectMessages = backend.model.peer.canManageDirectMessages(peer, backend.peers.peek);
        this.isAnonymousSending = isAnonymousSending;
        this.updateStarsAmount(starsAmount);
      }
    }));
    this.bubbles.listenerSetter.own(backend.events.on(BACKEND_EVENTS.BOTFORUM_PENDING_TOPIC_CREATED, ({peerId, tempId, newId}) => {
      if(peerId !== this.peerId || (this.threadId && this.threadId !== tempId)) {
        return;
      }
      !newId && this.input.clearInput();
      this.setPeer({
        peerId,
        threadId: newId || tempId,
        fromTemporaryThread: !!newId
      });
    }));
    let freezeTimer;
    const freezeObservers = (freeze) => {
      clearTimeout(freezeTimer);
      freezeTimer = undefined;
      const cb = () => {
        if(this.destroyPromise || !this.bubbles) {
          return;
        }
        this.bubbles.observer?.toggleObservingNew(freeze);
        animationIntersector.toggleIntersectionGroup(this.animationGroup, freeze);
        if(freeze) {
          animationIntersector.checkAnimations(freeze, this.animationGroup);
        }
      };
      if(!freeze) {
        if(this.appImManager.chats.length <= 1) {
          cb();
        } else {
          freezeTimer = setTimeout(() => {
            freezeTimer = undefined;
            cb();
          }, 400);
        }
      } else {
        cb();
      }
    };
    this.destroyMiddlewareHelper.get().onClean(() => clearTimeout(freezeTimer));
    this.bubbles.listenerSetter.add(this.appImManager)('chat_changing', ({to}) => {
      freezeObservers(to !== this);
    });
    this.bubbles.listenerSetter.add(this.appImManager)('tab_changing', (tabId) => {
      const offScreenOnMobile = tabId !== APP_TABS.CHAT && mediaSizes.activeScreen === ScreenSize.mobile;
      freezeObservers(this.appImManager.chat !== this || offScreenOnMobile);
      this.setBackgroundHidden(offScreenOnMobile);
    });
    const setInChatQueryDebounced = debounce((query) => {
      this.bubbles.setInChatQuery(query);
    }, 300, false, true);
    const hasInChatQuery = () => this.type === ChatType.Logs;
    let searchState;
    let searchElement;
    let searchSidebarTab;
    const closingSearchElements = new Set();
    const destroySearchElement = (element) => {
      if(!element) {
        return;
      }
      closingSearchElements.delete(element);
      if(typeof element.destroy === 'function') {
        element.destroy();
      } else {
        element.remove();
      }
    };
    const closeSidebarSearchTab = () => {
      if(!searchSidebarTab) {
        return;
      }
      const tab = searchSidebarTab;
      searchSidebarTab = undefined;
      tab.closedProgrammatically = true;
      tab.close();
    };
    let renderSearch = () => {};
    this.searchSignal = (...args) => {
      if(!args.length) {
        return searchState;
      }
      searchState = args[0];
      renderSearch(searchState);
      return searchState;
    };
    const animateElements = async(topbarSearch, visible) => {
      const animate = liteMode.isAvailable('animations');
      const keyframes = visible ? [{opacity: 0}, {opacity: 1}] : [{opacity: 1}, {opacity: 0}];
      const options = {fill: 'forwards', duration: animate ? 200 : 0, easing: 'ease-in-out'};
      const elements = this.topbar.container.querySelectorAll('.content, .chat-utils');
      const animations = [topbarSearch, ...elements].map((element) => element.animate(keyframes, options).finished);
      return Promise.all(animations);
    };
    renderSearch = (state) => {
      if(!state) {
        closeSidebarSearchTab();
        if(!searchElement) {
          return;
        }
        const oldElement = searchElement;
        searchElement = undefined;
        closingSearchElements.add(oldElement);
        animateElements(oldElement, false).finally(() => destroySearchElement(oldElement));
        return;
      }
      const useSidebarSearch = window.innerWidth > 600 && !hasInChatQuery();
      const searchOptions = {
        chat: this,
        chatType: this.type,
        peerId: this.peerId,
        threadId: this.threadId,
        canFilterSender: this.type !== ChatType.Logs && this.isAnyGroup,
        query: () => state.query,
        filterPeerId: () => state.filterPeerId,
        reaction: () => state.reaction,
        noList: hasInChatQuery(),
        onValueChange: hasInChatQuery() ? setInChatQueryDebounced : undefined,
        onClose: () => {
          searchSidebarTab = undefined;
          this.searchSignal(undefined);
          this.bubbles.setInChatQuery('');
        },
        onDatePick: this.type === ChatType.Logs ? undefined : (timestamp) => this.bubbles.onDatePick(timestamp),
        onActive: (active, showingReactions, isSmallScreen) => {
          const className = 'is-search-active';
          const isActive = !!(active && (showingReactions || isSmallScreen));
          const wasActive = this.container.classList.contains(className);
          if(wasActive === isActive) {
            return;
          }
          const scrollSaver = this.bubbles.createScrollSaver();
          scrollSaver.save();
          this.container.classList.toggle(className, !isSmallScreen && isActive);
          this.topbar.setFloating();
          this.topbar.container.classList.toggle('hide-pinned', isSmallScreen);
          scrollSaver.restore();
        },
        onSearchTypeChange: () => {
          this.ignoreSearchCleaning = true;
        }
      };
      if(useSidebarSearch) {
        destroySearchElement(searchElement);
        searchElement = undefined;
        if(searchSidebarTab) {
          searchSidebarTab.applyOptions(searchOptions);
          return;
        }
        void getAppSidebarLeft().then((sidebarLeft) => {
          if(searchState !== state || !sidebarLeft) {
            return;
          }
          if(searchSidebarTab) {
            searchSidebarTab.applyOptions(searchOptions);
            return;
          }
          searchSidebarTab = sidebarLeft.createTab(AppChatSearchTab);
          void searchSidebarTab.open(searchOptions);
        });
        return;
      }
      closeSidebarSearchTab();
      destroySearchElement(searchElement);
      searchElement = TopbarSearch(searchOptions);
      this.topbar.container.append(searchElement);
      void animateElements(searchElement, true);
    };
    this.middlewareHelper.get().onClean(() => {
      closeSidebarSearchTab();
      destroySearchElement(searchElement);
      searchElement = undefined;
      searchState = undefined;
      Array.from(closingSearchElements).forEach(destroySearchElement);
    });
  },

  beforeDestroy() {
    this.destroyPromise = deferredPromise();
    this.bubbles.cleanup();
    this.searchSignal?.(undefined);
  },

  destroy() {
    clearTimeout(this.deferredChromeTimer);
    this.deferredChromeTimer = undefined;
    this.deferredSidebarHydrateCleanup?.();
    this.deferredSidebarHydrateCleanup = undefined;
    this.unbindChatChrome?.();
    this.unbindChatChrome = undefined;
    this.destroyPromise?.resolve();
    this.destroySharedMediaTab();
    this.topbar?.destroy();
    this.topicsBar?.destroy();
    this.bubbles?.destroy();
    this.input?.destroy();
    this.contextMenu?.destroy();
    this.selection?.attachListeners(undefined, undefined);
    animationIntersector.destroyGroup(this.animationGroup);
    this.middlewareHelper?.destroy();
    this.destroyMiddlewareHelper.destroy();
    this.topbar =
      this.topicsBar =
        this.bubbles =
        this.input =
          this.contextMenu =
            this.selection =
              undefined;
    this.container?.remove();
    this.changeHistoryStorageKey(undefined, undefined);
  },

  cleanup(helperToo = true) {
    this.input?.cleanup(helperToo);
    this.topbar?.cleanup();
    this.selection?.cleanup();
    this.priceChangedInterceptor?.cleanup();
    if(this.ignoreSearchCleaning) {
      this.ignoreSearchCleaning = undefined;
    } else {
      this.searchSignal?.(undefined);
    }
  }
};
