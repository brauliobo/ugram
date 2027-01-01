import {logger} from '@lib/logger';
import {createSearchGroup} from '@components/searchGroup';
import {horizontalMenu} from '@components/horizontalMenu';
import LazyLoadQueue from '@components/lazyLoadQueue';
import {putPreloader} from '@components/putPreloader';
import ripple from '@components/ripple';
import {ScrollableX} from '@components/scrollable';
import useHeavyAnimationCheck from '@hooks/useHeavyAnimationCheck';
import {i18n} from '@lib/langPack';
import findUpClassName from '@helpers/dom/findUpClassName';
import {getMiddleware} from '@helpers/middleware';
import appSidebarRight from '@components/sidebarRight';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import handleTabSwipe from '@helpers/dom/handleTabSwipe';
import windowSize from '@helpers/windowSize';
import {SearchSelection} from '@components/chat/selection';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import AppMediaViewer from '@components/mediaViewer';
import lockTouchScroll from '@helpers/dom/lockTouchScroll';
import copy from '@helpers/object/copy';
import safeAssign from '@helpers/object/safeAssign';
import findAndSplice from '@helpers/array/findAndSplice';
import ListenerSetter from '@helpers/listenerSetter';
import {hasSensitiveSpoiler, onMediaSpoilerClick} from '@components/wrappers/mediaSpoiler';
import findAndSpliceAll from '@helpers/array/findAndSpliceAll';
import cancelClickOrNextIfNotClick from '@helpers/dom/cancelClickOrNextIfNotClick';
import {isSensitive} from '@helpers/restrictions';
import Tabs from '@components/tabs';
import Section from '@components/section';
import {orderMediaTabsByMain} from '@components/sharedMediaProfileTab';
import {supportsSharedMediaScrollDate} from '@components/sharedMediaScrollDate';
import createSharedMediaScrollDateBadge from '@components/sharedMediaScrollDateBadge';
import SearchContextMenu from '@components/appSearchSuper/contextMenu';
import {
  performSearchResult,
  processDocumentFilter,
  processEmptyFilter,
  processPhotoVideoFilter,
  processUrlFilter
} from '@components/appSearchSuper/filters';
import {
  loadApps,
  loadChannels,
  loadChats,
  loadGifts,
  loadMembers,
  loadPosts,
  loadSavedDialogs,
  loadSimilarChannels,
  loadStories,
  renderPeerDialogs
} from '@components/appSearchSuper/tabLoaders';
import {
  attachMediaFilterBar,
  getSearchPage,
  canViewGroups,
  canViewMembers,
  canViewSaved,
  canViewSavedDialogs,
  canViewSimilar,
  canViewStories,
  filterSearchSuperMessagesByType,
  getProfileTabsData,
  loadFirstTime,
  refreshMediaCounters,
  setMediaInputFilter,
  setPinnedGifts,
  updateMediaFilterBarActive,
  updateMediaFilterBarCounts
} from '@components/appSearchSuper/mediaFilter';
import {attachFilesFilterBar, resetFilesTypeFilter} from '@components/appSearchSuper/fileTypeFilter';
import {isAppOffline, subscribeConnectivity} from '@/ugram/storage/localHistorySyncer';
import backend from '@backend';
import {SearchFilterKind} from '@backend/model';
import {FOLDER_ID_ARCHIVE, NULL_PEER_ID} from '@backend/constants';

export default class AppSearchSuper {
  constructor(options) {
    this.tabs = {};
    this.prevTabId = -1;
    this.lazyLoadQueue = new LazyLoadQueue();
    this.middleware = getMiddleware();
    this.historyStorage = {};
    this.usedFromHistory = {};
    this.nextRates = {};
    this.loadPromises = {};
    this.loaded = {};
    this.loadedChats = false;
    this.firstLoad = true;
    this.log = logger('SEARCH-SUPER');
    this.mediaTabsMap = new Map();
    this.asChatList = false;
    this.hideEmptyTabs = true;
    this.showSender = false;
    this.mediaFilterChangeId = 0;
    this.mediaCountersRefreshId = 0;
    this.mediaCountersVersion = 0;
    this.counters = {};
    this.mediaCounters = {};

    this.onTransitionStart = () => {
      this.container.classList.add('sliding');
    };
    this.onTransitionEnd = () => {
      this.container.classList.remove('sliding');
    };

    safeAssign(this, options);
    this.mediaTabsDefaultOrder = [...this.mediaTabs];
    this.slider ??= appSidebarRight;
    this.container = document.createElement('div');
    this.container.classList.add('search-super');
    this.listenerSetter = new ListenerSetter();
    this.searchContextMenu = new SearchContextMenu(this.container, this, this.listenerSetter);
    this.selection = new SearchSelection(this, this.listenerSetter);

    const navScrollableContainer = this.navScrollableContainer = document.createElement('div');
    navScrollableContainer.classList.add('search-super-tabs-scrollable', 'menu-horizontal-scrollable', 'sticky');
    const navScrollable = this.navScrollable = new ScrollableX(navScrollableContainer);
    navScrollable.container.classList.add('search-super-nav-scrollable');
    const nav = this.nav = document.createElement('nav');
    nav.classList.add('search-super-tabs', 'menu-horizontal-div');
    this.tabsMenu = nav;
    navScrollable.container.append(nav);

    for(const mediaTab of this.mediaTabs) {
      const menuTab = document.createElement('div');
      menuTab.classList.add('menu-horizontal-div-item');
      const span = document.createElement('span');
      span.classList.add('menu-horizontal-div-item-span');
      const i = document.createElement('i');
      i.classList.add('menu-horizontal-div-item-background');
      span.append(mediaTab.menuTabName = i18n(mediaTab.name));
      menuTab.append(i, span);
      ripple(menuTab);
      this.tabsMenu.append(menuTab);
      this.mediaTabsMap.set(mediaTab.type, mediaTab);
      mediaTab.menuTab = menuTab;
    }

    this.tabsContainer = document.createElement('div');
    this.tabsContainer.classList.add('search-super-tabs-container', 'tabs-container');
    let unlockScroll;
    if(IS_TOUCH_SUPPORTED) {
      this.swipeHandler = handleTabSwipe({
        element: this.tabsContainer,
        onSwipe: (xDiff, yDiff) => {
          xDiff *= -1;
          yDiff *= -1;
          const prevId = this.selectTab.prevId();
          const children = Array.from(this.tabsMenu.children);
          const prevChild = this.mediaTabs[prevId];
          if(prevChild.type === 'gifts' && this.stargiftsActions?.handleSwipe(xDiff, this.stargiftsSetCollection)) {
            return;
          }
          if(prevChild.type === 'stories' && this.storiesActions?.handleSwipe(xDiff, this.storiesSetAlbum)) {
            return;
          }
          let idx;
          if(xDiff > 0) {
            for(let i = prevId + 1; i < children.length; ++i) {
              if(!children[i].classList.contains('hide')) {
                idx = i;
                break;
              }
            }
          } else {
            for(let i = prevId - 1; i >= 0; --i) {
              if(!children[i].classList.contains('hide')) {
                idx = i;
                break;
              }
            }
          }
          if(idx !== undefined) {
            unlockScroll = lockTouchScroll(this.tabsContainer);
            this.selectTab(idx);
          }
        },
        verifyTouchTarget: (e) => !findUpClassName(e.target, 'scrollable-x')
      });
    }

    const noSectionTypes = new Set([
      'stories',
      'media',
      'gifts',
      'chats',
      'channels',
      'apps',
      'posts'
    ]);
    for(const mediaTab of this.mediaTabs) {
      const container = document.createElement('div');
      container.classList.add('search-super-tab-container', 'search-super-container-' + mediaTab.type, 'tabs-tab');
      const content = document.createElement('div');
      content.classList.add('search-super-content-container', 'search-super-content-' + mediaTab.type);
      container.append(content);
      const useSection = !noSectionTypes.has(mediaTab.type);
      let itemsContainer = content;
      if(useSection) {
        const items = document.createElement('div');
        const section = Section({
          noDelimiter: true,
          class: 'hide',
          children: [items]
        });
        mediaTab.hideOn = section;
        content.append(section);
        itemsContainer = items;
      } else if(mediaTab.type === 'media') {
        const grid = document.createElement('div');
        grid.classList.add('search-super-content-media-grid');
        content.append(grid);
        itemsContainer = grid;
      }
      this.tabsContainer.append(container);
      const {inputFilter} = mediaTab;
      if(inputFilter) {
        this.tabs[inputFilter] = itemsContainer;
      }
      mediaTab.contentTab = content;
      mediaTab.itemsTab = itemsContainer;
      if(mediaTab.type === 'media') {
        attachMediaFilterBar(this, mediaTab);
      } else if(mediaTab.type === 'files') {
        attachFilesFilterBar(this, mediaTab);
      }
    }

    this.offlineBadge = document.createElement('div');
    this.offlineBadge.className = 'ugram-offline-search-badge hide';
    this.offlineBadge.setAttribute('role', 'status');
    this.offlineBadge.dataset.testid = 'search-super-offline-badge';
    const offlineDot = document.createElement('span');
    offlineDot.className = 'ugram-offline-status-dot';
    offlineDot.setAttribute('aria-hidden', 'true');
    this.offlineBadge.append(offlineDot, i18n('Ugram.Offline.SearchingLocalHistory'));

    this.container.append(
      this.menuGradient = Tabs.MenuGradient({
        color: 'background',
        className: 'search-super-tabs-gradient'
      }),
      navScrollableContainer,
      this.offlineBadge,
      this.tabsContainer
    );

    this.unsubscribeConnectivity = subscribeConnectivity(({transitionedOnline}) => {
      this.updateOfflineBadge();
      if(transitionedOnline && this.searchContext?.query?.trim()) {
        this.cleanup();
        this.cleanupHTML();
        void this.load(true);
      }
    });

    this.searchGroupMedia = createSearchGroup({type: 'messages'});
    this.scrollable.onScrolledBottom = () => {
      if(this.mediaTab.contentTab && this.canLoadMediaTab(this.mediaTab)) {
        this.load(true, undefined, 'bottom');
      }
    };

    this.selectTab = horizontalMenu(this.tabsMenu, this.tabsContainer, (id, tabContent, animate) => {
      if(this.prevTabId === id && !this.skipScroll) {
        this.scrollToStart();
        return;
      }
      const newMediaTab = this.mediaTabs[id];
      this.onChangeTab?.(newMediaTab);
      const fromMediaTab = this.mediaTab;
      this.mediaTab = newMediaTab;
      if(!supportsSharedMediaScrollDate(newMediaTab.type)) {
        this.scrollDateBadge?.hide();
      }
      if(this.prevTabId !== -1 && animate) {
        this.onTransitionStart();
      }
      if(this.skipScroll) {
        this.skipScroll = false;
      } else {
        const offsetTop = this.container.offsetTop - (this.scrollOffset || 0);
        let scrollTop = this.scrollable.scrollPosition;
        if(scrollTop < offsetTop) {
          this.scrollToStart();
          scrollTop = offsetTop;
        }
        fromMediaTab.scroll = {scrollTop, scrollHeight: this.scrollable.scrollSize};
        if(newMediaTab.scroll === undefined) {
          const rect = this.container.getBoundingClientRect();
          const rect2 = this.container.parentElement.getBoundingClientRect();
          const diff = rect.y - rect2.y;
          if(scrollTop > diff) {
            newMediaTab.scroll = {scrollTop: diff, scrollHeight: 0};
          }
        }
        if(newMediaTab.scroll) {
          const diff = fromMediaTab.scroll.scrollTop - newMediaTab.scroll.scrollTop;
          if(diff) {
            newMediaTab.contentTab.style.transform = `translateY(${diff}px)`;
          }
        }
      }
      if((this.prevTabId !== -1 || !this.firstLoad) && !newMediaTab.itemsTab.childElementCount) {
        this.load(true);
      }
      this.prevTabId = id;
    }, () => {
      this.scrollable.onScroll();
      if(this.mediaTab.scroll !== undefined) {
        this.mediaTab.contentTab.style.transform = '';
        this.scrollable.scrollPosition = this.mediaTab.scroll.scrollTop;
      }
      if(unlockScroll) {
        unlockScroll();
        unlockScroll = undefined;
      }
      this.onTransitionEnd();
    }, undefined, navScrollable, this.listenerSetter);

    attachClickEvent(this.tabsContainer, (e) => {
      if(this.selection.isSelecting) {
        cancelClickOrNextIfNotClick(e);
        this.selection.toggleByElement(findUpClassName(e.target, 'search-super-item'));
      }
    }, {capture: true, passive: false, listenerSetter: this.listenerSetter});

    const onMediaClick = async(className, targetClassName, inputFilter, e) => {
      const target = findUpClassName(e.target, className);
      if(!target) {
        return;
      }
      const mid = +target.dataset.mid;
      if(!mid) {
        this.log.warn('no messageId by click on target:', target);
        return;
      }
      const mediaSpoiler = target.querySelector('.media-spoiler-container');
      if(mediaSpoiler) {
        onMediaSpoilerClick({event: e, mediaSpoiler});
        return;
      }
      const peerId = target.dataset.peerId.toPeerId();
      const message = await backend.messages.get({peerId, messageId: mid});
      if(!target.isConnected) {
        return;
      }
      const skipSensitive = this.isMessageSensitive(message);
      const targets = Array.from(this.tabs[inputFilter].querySelectorAll('.' + targetClassName)).map((el) => {
        const containerEl = findUpClassName(el, className);
        if(skipSensitive && hasSensitiveSpoiler(containerEl)) {
          return;
        }
        return {
          element: el,
          mid: +containerEl.dataset.mid,
          peerId: containerEl.dataset.peerId.toPeerId()
        };
      }).filter(Boolean);
      const idx = targets.findIndex((item) => item.mid === mid && item.peerId === peerId);
      const mediaTab = this.mediaTabs.find((tab) => tab.inputFilter === inputFilter);
      new AppMediaViewer()
        .setSearchContext(this.copySearchContext(inputFilter, this.nextRates[mediaTab.type], skipSensitive))
        .openMedia({
          message,
          target: targets[idx].element,
          fromRight: 0,
          reverse: false,
          prevTargets: targets.slice(0, idx),
          nextTargets: targets.slice(idx + 1)
        });
    };

    const mediaTab = this.mediaTabsMap.get('media');
    mediaTab?.itemsTab && attachClickEvent(mediaTab.itemsTab, (e) => {
      if(this.mediaFilterStagingItemsTab) {
        return;
      }
      return onMediaClick('grid-item', 'grid-item', mediaTab.inputFilter, e);
    }, {listenerSetter: this.listenerSetter});

    this.tabs[SearchFilterKind.DOCUMENT] && attachClickEvent(
      this.tabs[SearchFilterKind.DOCUMENT],
      onMediaClick.bind(null, 'document-with-thumb', 'media-container', SearchFilterKind.DOCUMENT),
      {listenerSetter: this.listenerSetter}
    );

    this.mediaTab = this.mediaTabs[0];
    useHeavyAnimationCheck(() => {
      this.lazyLoadQueue.lock();
    }, () => {
      this.lazyLoadQueue.unlockAndRefresh();
    }, this.listenerSetter);
  }

  scrollToStart() {
    this.scrollable.scrollIntoViewNew({
      element: this.container,
      position: 'start',
      startCallback: this.scrollStartCallback,
      getElementPosition: this.scrollOffset ? ({elementPosition}) => elementPosition - this.scrollOffset : undefined
    });
  }

  getFirstVisibleMediaTab() {
    return this.mediaTabs.find((mediaTab) => !mediaTab.menuTab.classList.contains('hide'));
  }

  setMainMediaTab(type) {
    this.mainMediaTabType = type;
    const ordered = orderMediaTabsByMain(
      this.mediaTabsDefaultOrder,
      type,
      (mediaTab) => !mediaTab.menuTab.classList.contains('hide')
    );
    if(ordered.every((mediaTab, index) => this.mediaTabs[index] === mediaTab)) {
      return;
    }
    this.mediaTabs.splice(0, this.mediaTabs.length, ...ordered);
    this.nav.append(...ordered.map((mediaTab) => mediaTab.menuTab));
    this.tabsContainer.append(...ordered.map((mediaTab) => mediaTab.contentTab.parentElement));
    if(this.prevTabId !== -1) {
      this.prevTabId = this.mediaTabs.indexOf(this.mediaTab);
    }
  }

  setCounter(type, count) {
    this.counters[type] = count;
    if(type === 'media') {
      const inputFilter = this.mediaTabsMap.get('media')?.inputFilter;
      if(inputFilter === SearchFilterKind.PHOTOS) {
        this.setMediaCounters({photos: count});
      } else if(inputFilter === SearchFilterKind.VIDEO) {
        this.setMediaCounters({videos: count});
      } else if(inputFilter === SearchFilterKind.GIF) {
        this.setMediaCounters({gifs: count});
      }
    }
    this.onLengthChange?.(type, count);
  }

  setMediaCounters(counters) {
    Object.assign(this.mediaCounters, counters);
    ++this.mediaCountersVersion;
    updateMediaFilterBarCounts(this, this.mediaCounters);
    const {photos, videos, gifs} = this.mediaCounters;
    if(photos === undefined || videos === undefined) {
      return;
    }
    this.onMediaCountersChange?.({photos, videos, gifs: gifs ?? 0});
  }

  updateMediaCountersByMessage(message, difference) {
    const key = this.filterMessagesByType([message], SearchFilterKind.PHOTOS).length ?
      'photos' :
      this.filterMessagesByType([message], SearchFilterKind.VIDEO).length ?
        'videos' :
        this.filterMessagesByType([message], SearchFilterKind.GIF).length ? 'gifs' : undefined;
    if(!key || this.mediaCounters[key] === undefined) {
      return;
    }
    this.setMediaCounters({
      [key]: Math.max(0, this.mediaCounters[key] + difference)
    });
  }

  refreshMediaCounters() {
    return refreshMediaCounters(this);
  }

  setMediaInputFilter(inputFilter) {
    return setMediaInputFilter(this, inputFilter);
  }

  restoreCommittedMediaFilterState(mediaTab, itemsTab) {
    const state = this.mediaFilterCommittedState;
    if(!state) {
      return;
    }
    const pendingInputFilter = mediaTab.inputFilter;
    if(pendingInputFilter !== state.inputFilter && this.tabs[pendingInputFilter] !== itemsTab) {
      delete this.tabs[pendingInputFilter];
    }
    mediaTab.sentOnly = state.sentOnly;
    this.historyStorage[state.inputFilter] = state.history;
    this.usedFromHistory[state.inputFilter] = state.used;
    mediaTab.inputFilter = state.inputFilter;
    mediaTab.scroll = state.scroll;
    this.tabs[state.inputFilter] = itemsTab;
    this.searchContext.inputFilter = backend.model.input.searchFilter(state.inputFilter || SearchFilterKind.EMPTY);
    this.loaded.media = state.loaded;
    this.nextRates.media = state.nextRate;
    this.counters.media = state.counter;
    this.mediaFilterCommittedInputFilter = state.inputFilter;
    this.mediaFilterCommittedState = undefined;
  }

  discardMediaFilterStagingItemsTab(itemsTab) {
    this.removeFromLazyLoadQueue(itemsTab);
    if(this.mediaFilterStagingItemsTab === itemsTab) {
      this.mediaFilterStagingItemsTab = undefined;
    }
  }

  removeFromLazyLoadQueue(container) {
    Array.from(container.children).forEach((element) => {
      this.lazyLoadQueue.delete({div: element});
    });
  }

  createNothingFoundElement() {
    const div = document.createElement('div');
    div.append(i18n('Chat.Search.NothingFound'));
    div.classList.add('position-center', 'text-center', 'content-empty', 'no-select');
    return div;
  }

  filterMessagesByType(messages, type) {
    return filterSearchSuperMessagesByType(messages, type);
  }

  processEmptyFilter(args) {
    return processEmptyFilter(this, args);
  }

  processPhotoVideoFilter(args) {
    return processPhotoVideoFilter(this, args);
  }

  processDocumentFilter(args) {
    return processDocumentFilter(this, args);
  }

  processUrlFilter(args) {
    return processUrlFilter(this, args);
  }

  performSearchResult(args) {
    return performSearchResult(this, args);
  }

  afterPerforming(length, mediaTab) {
    const contentTab = mediaTab.contentTab;
    if(!contentTab || (mediaTab.type === 'media' && this.mediaFilterStagingItemsTab)) {
      return;
    }
    if(mediaTab.hideOn) {
      mediaTab.hideOn.classList.remove('hide');
    }
    const parent = contentTab.parentElement;
    Array.from(parent.children).slice(1).forEach((child) => {
      child.remove();
    });
    if(!length && !mediaTab.itemsTab.childElementCount) {
      parent.append(this.createNothingFoundElement());
    }
  }

  loadChats() {
    return loadChats(this);
  }

  loadMembers(args) {
    return loadMembers(this, args);
  }

  loadStories(args) {
    return loadStories(this, args);
  }

  loadSimilarChannels(args) {
    return loadSimilarChannels(this, args);
  }

  loadSavedDialogs(args) {
    return loadSavedDialogs(this, args);
  }

  renderPeerDialogs(peerIds, group, middleware, type) {
    return renderPeerDialogs(this, peerIds, group, middleware, type);
  }

  loadChannels(args) {
    return loadChannels(this, args);
  }

  loadApps(args) {
    return loadApps(this, args);
  }

  loadPosts(args) {
    return loadPosts(this, args);
  }

  loadGifts() {
    return loadGifts(this);
  }

  loadType(options) {
    const {mediaTab, justLoad, loadCount, middleware} = options;
    const {type, inputFilter} = mediaTab;
    let promise = this.loadPromises[type];
    if(promise) {
      return promise;
    }
    if(type === 'members' || type === 'groups') {
      promise = this.loadMembers(options);
    } else if(type === 'stories') {
      promise = this.loadStories(options);
    } else if(type === 'similar') {
      promise = this.loadSimilarChannels(options);
    } else if(type === 'savedDialogs') {
      promise = this.loadSavedDialogs(options);
    } else if(type === 'channels') {
      promise = this.loadChannels(options);
    } else if(type === 'apps') {
      promise = this.loadApps(options);
    } else if(type === 'posts') {
      promise = this.loadPosts(options);
    } else if(type === 'gifts') {
      promise = this.loadGifts();
    }
    if(promise) {
      return this.loadPromises[type] = promise.finally(() => {
        if(!middleware()) {
          return;
        }
        this.loadPromises[type] = null;
        setTimeout(() => {
          this.scrollable.checkForTriggers();
        }, 0);
      });
    }

    const history = this.historyStorage[inputFilter] ?? (this.historyStorage[inputFilter] = []);
    if(inputFilter === SearchFilterKind.EMPTY && !history.length && type !== 'saved') {
      if(!this.loadedChats) {
        this.loadChats();
        this.loadedChats = true;
      }
      if(!this.searchContext.query.trim() &&
        !this.searchContext.peerId &&
        !this.searchContext.communityId &&
        !this.searchContext.minDate &&
        this.searchContext.folderId !== FOLDER_ID_ARCHIVE) {
        this.loaded[type] = true;
        return Promise.resolve();
      }
    }

    promise = this.loadPromises[type] = Promise.resolve().then(async() => {
      if(history.length && this.usedFromHistory[inputFilter] < history.length && !justLoad) {
        const messages = [];
        let used = Math.max(0, this.usedFromHistory[inputFilter]);
        let slicedLength = 0;
        do {
          const ids = history.slice(used, used + loadCount);
          used += ids.length;
          slicedLength += ids.length;
          const notFilteredMessages = ids.map((m) => backend.messages.peek(m.peerId, m.mid)).filter(Boolean);
          messages.push(...this.filterMessagesByType(notFilteredMessages, inputFilter));
        } while(slicedLength < loadCount && used < history.length);
        this.usedFromHistory[inputFilter] = used;
        return this.performSearchResult({messages, mediaTab}).finally(() => {
          setTimeout(() => {
            this.scrollable.checkForTriggers();
          }, 0);
        });
      }

      const lastItem = history[history.length - 1];
      const offsetId = lastItem?.mid || 0;
      const offsetPeerId = lastItem?.peerId || NULL_PEER_ID;
      const reqOptions = Object.assign(
        Object.assign(
          Object.assign({}, this.searchContext),
          {
            inputFilter: backend.model.input.searchFilter(inputFilter || SearchFilterKind.EMPTY),
            offsetId,
            offsetPeerId,
            limit: loadCount,
            nextRate: this.nextRates[type] ?? (this.nextRates[type] = 0)
          }
        ),
        type === 'saved' ? {inputFilter: undefined, peerId: backend.session.peekMyId(), threadId: this.searchContext.peerId} : {}
      );
      const value = await getSearchPage(mediaTab, reqOptions);
      let messages = value.messages;
      if(!messages && value.history) {
        messages = value.history.map((mid) => backend.messages.peek(reqOptions.peerId, mid));
      }
      messages = messages.filter(Boolean);
      history.push(...messages.map((m) => ({mid: backend.model.message.id(m), peerId: m.peerId})));
      if(!this.counters[type]) {
        this.setCounter(type, value.count);
      }
      if(!middleware()) {
        return;
      }
      if(value.history.length < loadCount ||
        (this.searchContext.folderId !== undefined && !value.nextRate) ||
        value.isEnd.top) {
        this.loaded[type] = true;
      }
      this.nextRates[type] = value.nextRate;
      if(justLoad) {
        return;
      }
      this.usedFromHistory[inputFilter] = history.length;
      if(!this.loaded[type]) {
        promise.then(() => {
          setTimeout(() => {
            if(!middleware()) {
              return;
            }
            if(this.mediaTab === mediaTab) {
              const preloadPromise = this.load(true, true);
              preloadPromise?.then(() => {
                if(!middleware()) {
                  return;
                }
                setTimeout(() => {
                  this.scrollable.checkForTriggers();
                }, 0);
              });
            }
          }, 0);
        });
      }
      return this.performSearchResult({
        messages: this.filterMessagesByType(messages, inputFilter),
        mediaTab,
        canAnimateIn: !offsetId
      });
    }).catch((err) => {
      this.log.error('load error:', err);
    }).finally(() => {
      this.loadPromises[type] = null;
    });
    return promise;
  }

  canLoadMediaTab(mediaTab) {
    if(mediaTab.type === 'gifts') {
      return !this.stargiftsStore || (!this.stargiftsStore.loading && !this.stargiftsStore.loaded);
    }
    const inputFilter = mediaTab.inputFilter;
    return !this.loaded[mediaTab.type] || (this.historyStorage[inputFilter] && this.usedFromHistory[inputFilter] < this.historyStorage[inputFilter].length);
  }

  isMessageSensitive(message) {
    return isSensitive(backend.model.peer.restrictionReasons(backend.peers.peek(message.peerId))) ||
      (backend.model.message.isRegular(message) && isSensitive(backend.model.message.restrictionReasons(message)));
  }

  getSearchCounters(filters, canCache = true) {
    const {peerId, threadId} = this.searchContext;
    return backend.messages.getSearchCounters({peerId, filters, canCache, threadId});
  }

  loadFirstTime() {
    return loadFirstTime(this);
  }

  toggleContainerHidden(hidden) {
    this.container.classList.toggle('hide', hidden);
  }

  updateContainerHidden(changeActive = false) {
    this.setMainMediaTab(this.mainMediaTabType);
    const visibleTabs = this.mediaTabs.filter((tab) => !tab.menuTab.classList.contains('hide'));
    this.toggleContainerHidden(visibleTabs.length === 0);
    const isSingle = visibleTabs.length <= 1;
    this.navScrollableContainer.classList.toggle('is-single', isSingle);
    this.menuGradient.classList.toggle('hide', isSingle);
    if(changeActive && visibleTabs.length) {
      this.selectTab(this.mediaTabs.indexOf(visibleTabs[0]), false);
    }
  }

  async load(single = false, justLoad = false, side = 'bottom') {
    const peerId = this.searchContext.peerId;
    this.log('load', single, peerId, this.loadPromises);
    const middleware = this.middleware.get();
    if(this.firstLoad) {
      await (this.loadFirstTimePromise ?? (this.loadFirstTimePromise = this.loadFirstTime()));
      if(!middleware()) {
        return;
      }
      this.loadFirstTimePromise = undefined;
      this.firstLoad = false;
    }
    let toLoad = single ? [this.mediaTab] : this.mediaTabs.filter((t) => t !== this.mediaTab);
    toLoad = toLoad.filter((mediaTab) => this.canLoadMediaTab(mediaTab));
    if(peerId.isUser()) {
      findAndSplice(toLoad, (mediaTab) => mediaTab.type === 'members');
    } else {
      findAndSpliceAll(toLoad, (mediaTab) => mediaTab.type === 'groups');
    }
    if(!toLoad.length) {
      return;
    }
    const loadCount = justLoad ? 50 : Math.round((windowSize.height / 130 | 0) * 3 * 1.25);
    const promises = toLoad.map((mediaTab) => this.loadType({mediaTab, justLoad, loadCount, middleware, side}));
    return Promise.all(promises).catch((err) => {
      this.log.error('Load error all promises:', err);
    });
  }

  setPinnedGifts(gifts) {
    setPinnedGifts(this, gifts);
  }

  canViewSavedDialogs() {
    return canViewSavedDialogs(this);
  }

  canViewSaved() {
    return canViewSaved(this);
  }

  canViewMembers() {
    return canViewMembers(this);
  }

  canViewGroups() {
    return canViewGroups(this);
  }

  canViewStories() {
    return canViewStories(this);
  }

  canViewSimilar() {
    return canViewSimilar(this);
  }

  canViewGifts() {
    return !this.searchContext.threadId && this.mediaTabsMap.has('gifts');
  }

  getProfileTabsData() {
    return getProfileTabsData(this);
  }

  cleanup() {
    ++this.mediaFilterChangeId;
    ++this.mediaCountersRefreshId;
    ++this.mediaCountersVersion;
    this.mediaCounters = {};
    updateMediaFilterBarCounts(this, {});
    this.onMediaCountersChange?.();
    this.mediaFilterCommittedState = undefined;
    this.mediaFilterStagingItemsTab = undefined;
    const mediaTab = this.mediaTabsMap.get('media');
    if(mediaTab?.itemsTab) {
      if(mediaTab.inputFilter && mediaTab.inputFilter !== SearchFilterKind.PHOTO_VIDEO) {
        delete this.tabs[mediaTab.inputFilter];
      }
      mediaTab.sentOnly = false;
      mediaTab.inputFilter = SearchFilterKind.PHOTO_VIDEO;
      this.mediaFilterCommittedInputFilter = mediaTab.inputFilter;
      this.tabs[mediaTab.inputFilter] = mediaTab.itemsTab;
      updateMediaFilterBarActive(this, mediaTab.inputFilter);
    }
    resetFilesTypeFilter(this);
    this.loadPromises = {};
    this.loaded = {};
    this.loadedChats = false;
    this.nextRates = {};
    this.firstLoad = true;
    this.prevTabId = -1;
    this.counters = {};
    this.setMainMediaTab();
    this.lazyLoadQueue.clear();
    this.mediaTabs.forEach((tab) => {
      if(tab.inputFilter) {
        this.usedFromHistory[tab.inputFilter] = -1;
      }
    });
    if(this.selection?.isSelecting) {
      this.selection.cancelSelection();
    }
    this.middleware.clean();
    this.loadFirstTimePromise = undefined;
    this.cleanScrollPositions();
    this.membersList = undefined;
    this.membersParticipantMap = undefined;
    this.membersMiddlewareHelper?.destroy();
    this.membersMiddlewareHelper = undefined;
    this.globalPostsSearch = undefined;
  }

  cleanScrollPositions() {
    this.mediaTabs.forEach((mediaTab) => {
      mediaTab.scroll = undefined;
    });
  }

  updateScrollDateBadge(canShow) {
    const mediaTab = this.mediaTab;
    if(!canShow || !supportsSharedMediaScrollDate(mediaTab?.type)) {
      this.scrollDateBadge?.hide();
      return;
    }
    this.scrollDateBadge ??= createSharedMediaScrollDateBadge({
      mount: (element) => this.tabsContainer.before(element),
      getAnchorTop: () => this.navScrollableContainer.getBoundingClientRect().bottom,
      getItems: () => {
        const currentTab = this.mediaTab;
        return currentTab.type === 'stories' ?
          currentTab.contentTab.querySelectorAll('.stories-album-content .search-super-item[data-timestamp]') :
          currentTab.itemsTab.children;
      }
    });
    this.scrollDateBadge.update(true);
  }

  cleanupHTML() {
    this.scrollDateBadge?.reset();
    this.mediaTabs.forEach((tab) => {
      tab.itemsTab.replaceChildren();
      if(tab.hideOn) {
        tab.hideOn.classList.add('hide');
      }
      if(this.hideEmptyTabs) {
        this.container.classList.add('hide');
      }
      if(tab.type === 'chats') {
        return;
      }
      if(tab.inputFilter && !this.historyStorage[tab.inputFilter]) {
        const parent = tab.contentTab.parentElement;
        if(!parent.querySelector('.preloader')) {
          putPreloader(parent, true);
        }
        parent.querySelector('.content-empty')?.remove();
      }
    });
    this.searchGroupMedia.clear();
    this.scrollable.scrollPosition = 0;
  }

  copySearchContext(newInputFilter, nextRate, skipSensitive) {
    const context = copy(this.searchContext);
    context.inputFilter = backend.model.input.searchFilter(newInputFilter || SearchFilterKind.EMPTY);
    context.nextRate = nextRate;
    context.skipSensitive = skipSensitive;
    return context;
  }

  updateOfflineBadge() {
    if(!this.offlineBadge) {
      return;
    }
    const show = isAppOffline() && Boolean(this.searchContext?.query?.trim());
    this.offlineBadge.classList.toggle('hide', !show);
  }

  setQuery({peerId, query, threadId, historyStorage, folderId, minDate, maxDate, chatType, communityId}) {
    this.searchContext = {
      peerId,
      query: query || '',
      inputFilter: backend.model.input.searchFilter(this.mediaTab.inputFilter || SearchFilterKind.EMPTY),
      threadId,
      folderId,
      minDate,
      maxDate,
      chatType,
      communityId
    };
    this.historyStorage = historyStorage ?? {};
    this.cleanup();
    this.updateOfflineBadge();
  }

  destroy() {
    this.unsubscribeConnectivity?.();
    this.unsubscribeConnectivity = undefined;
    this.cleanup();
    this.listenerSetter.removeAll();
    this.scrollable.destroy();
    this.swipeHandler?.removeListeners();
    this.selection?.cleanup();
    this.scrollStartCallback =
      this.onChangeTab =
        this.selectTab =
          this.searchContextMenu =
            this.swipeHandler =
              this.selection =
                undefined;
  }
}
