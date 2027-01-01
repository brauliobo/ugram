import PopupElement from '@components/popups';
import DialogsContextMenu from '@components/dialogsContextMenu';
import DotRenderer from '@components/dotRenderer';
import {logger, LogTypes} from '@lib/logger';
import appImManager from '@lib/appImManager';
import {MOUNT_CLASS_TO} from '@config/debug';
import {changeTitleEmojiColor} from '@components/peerTitle';
import I18n, {i18n} from '@lib/langPack';
import lottieLoader from '@lib/lottie/lottieLoader';
import appSidebarLeft from '@components/sidebarLeft';
import ConnectionStatusComponent from '@components/connectionStatus';
import SortedUserList from '@components/sortedUserList';
import IS_TOUCH_SUPPORTED from '@environment/touchSupport';
import handleTabSwipe from '@helpers/dom/handleTabSwipe';
import windowSize from '@helpers/windowSize';
import mediaSizes from '@helpers/mediaSizes';
import appMediaPlaybackController from '@components/appMediaPlaybackController';
import appSidebarRight from '@components/sidebarRight';
import middlewarePromise from '@helpers/middlewarePromise';
import appDownloadManager from '@lib/appDownloadManager';
import groupCallsController from '@lib/calls/groupCallsController';
import callsController from '@lib/calls/callsController';
import noop from '@helpers/noop';
import {getDialog} from '@stores/dialogs';
import filterAsync from '@helpers/array/filterAsync';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import {getMiddleware} from '@helpers/middleware';
import SettingSection from '@components/settingSection';
import eachTimeout from '@helpers/eachTimeout';
import {createObservableSnapshot} from '@helpers/observableSnapshot';
import rtmpCallsController from '@lib/calls/rtmpCallsController';
import IS_LIVE_STREAM_SUPPORTED from '@environment/liveStreamSupport';
import {useAppSettings} from '@stores/appSettings';
import {renderPendingSuggestion} from '@components/sidebarLeft/pendingSuggestion';
import {renderNewAuthorization} from '@components/sidebarLeft/newAuthorization';
import {renderUnreadOnlyBar} from '@components/sidebarLeft/unreadOnlyBar';
import useChatListUnreadOnly from '@stores/chatListUnreadOnly';
import {useAppState} from '@stores/appState';
import {fillForumTabRegister} from '@components/forumTab/fillRegister';
import LazyLoadQueue from '@components/lazyLoadQueue';
import FoldersTabs from '@components/foldersTabs';
import clamp from '@helpers/number/clamp';
import {foldersSource} from '@stores/folders';
import {observeFolderTags} from '@lib/appDialogsManager/folderTags';
import LruCache from '@helpers/lruCache';
import {scheduleIdle, scheduleNextFrame} from '@helpers/schedulers';
import {
  DIALOG_LIST_ELEMENT_TAG,
  MAX_CACHED_FOLDER_VIEWS,
  TEST_TOP_NOTIFICATION,
  findDialogListElement,
  getSortedVisibleChatlistRows,
  normalizeNotifyPeerTypeSettings,
  setAppDialogsManagerInstance
} from '@lib/appDialogsManager/shared';
import {DialogElement} from '@lib/appDialogsManager/dialogElement';
import {foldersAndFiltersMethods} from '@lib/appDialogsManager/foldersAndFilters';
import {forumAndClickMethods} from '@lib/appDialogsManager/forumAndClick';
import {dialogRenderingMethods} from '@lib/appDialogsManager/dialogRendering';
import {consumePendingColdStartPeerId} from '@/ugram/coldStartSnapshot';
import backend, {BACKEND_EVENTS} from '@backend';
import {FolderKind} from '@backend/model';
import {FOLDER_ID_ALL, FOLDER_ID_ARCHIVE, REAL_FOLDERS} from '@backend/constants';
import host, {HOST_EVENTS} from '@/host';

export {DIALOG_LIST_ELEMENT_TAG, MAX_CACHED_FOLDER_VIEWS, findDialogListElement, DialogElement};

export class AppDialogsManager {
  constructor() {
    this.chatsContainer = document.getElementById('chatlist-container');
    this.log = logger('DIALOGS', LogTypes.Log | LogTypes.Error | LogTypes.Warn | LogTypes.Debug);
    this.folders = {
      menu: undefined,
      menuScrollContainer: undefined,
      menuGradient: undefined,
      container: document.getElementById('folders-container')
    };
    this.filtersRendered = {};
    this.lastActiveElements = new Set();
    this.initedListeners = false;
    this.forumTabByPeerIdPromises = new Map();
    this.xds = {};
    this.maxCachedFolderViews = MAX_CACHED_FOLDER_VIEWS;
    this.pinnedTransitionFolderId = undefined;
    this.folderViewCache = new LruCache({
      maxSize: this.maxCachedFolderViews,
      isPinned: (folderId) => folderId === FOLDER_ID_ALL ||
        folderId === FOLDER_ID_ARCHIVE ||
        folderId === this.filterId ||
        folderId === this.pinnedTransitionFolderId,
      onEvict: (folderId) => this.destroyFolderView(folderId, {replaceWithPlaceholder: true})
    });
    this.listRefillAnimations = [];
    this.listRefillGeneration = 0;
    const unreadOnlyBarSnapshot = createObservableSnapshot(false);
    const unreadOnlyBarGetter = () => unreadOnlyBarSnapshot.getSnapshot();
    unreadOnlyBarGetter.subscribe = unreadOnlyBarSnapshot.subscribe;
    this.unreadOnlyBarShown = [unreadOnlyBarGetter, unreadOnlyBarSnapshot.setSnapshot];
    this.onTabChange = () => {
      const {filterId} = this;
      this.xd = this.ensureFolderView(filterId) || this.xds[filterId];
      this.pinnedTransitionFolderId = undefined;
      this.evictFolderViews();
      const isAlreadyLoaded = !!(this.xd.loadedDialogsAtLeastOnce && (this.xd.sortedList.itemsLength() > 0 || this.xd.isPreloading));
      if(!isAlreadyLoaded) {
        this.xd.reset();
      }
      // * held where it was while it left under a bar that came (`setUnreadOnly`)
      this.xd.scrollable.container.style.paddingTop = '';
      this.cancelChatlistUpdatesFetching?.();
      this.cancelChatlistUpdatesFetching = undefined;
      this.fetchChatlistUpdates = undefined;
      const promise = isAlreadyLoaded ?
        (this.xd.needsRefreshOnActivate ? this.xd.refreshFromStorage() : Promise.resolve()) :
        this.xd.onChatsScroll();
      if(!REAL_FOLDERS.has(filterId)) {
        Promise.all([
          backend.folders.get(filterId),
          backend.session.getLimits()
        ]).then(([filter, limits]) => {
          if(TEST_TOP_NOTIFICATION ? false : backend.model.dialog.folderKind(filter) !== FolderKind.CHATLIST || this.filterId !== filterId) {
            return;
          }
          const updatePeriod = limits.chatlistUpdatePeriod * 1000;
          const filterRendered = this.filtersRendered[filterId];
          let updatedTime = filterRendered.topNotification && !TEST_TOP_NOTIFICATION ?
            filter.updatedTime || 0 :
            0;
          let fetching = false;
          this.fetchChatlistUpdates = () => {
            updatedTime = Date.now();
            if(fetching) {
              return;
            }
            fetching = true;
            const promise = TEST_TOP_NOTIFICATION ?
              Promise.resolve(TEST_TOP_NOTIFICATION()) :
              backend.folders.getUpdates(filterId);
            promise.catch(() => undefined).then((chatlistUpdates) => {
              if(this.filterId !== filterId || this.filtersRendered[filterId] !== filterRendered) {
                return;
              }
              const length = chatlistUpdates ? backend.model.dialog.chatlistMissingPeers(chatlistUpdates).length : 0;
              if(length) {
                this.createTopNotification(filterRendered);
                filterRendered.topNotificationData = {
                  kind: 'chatlistUpdates',
                  chatlistUpdates
                };
                const topNotification = filterRendered.topNotification;
                const tt = i18n('ChatsNew', [length]);
                tt.classList.add('primary');
                const t = i18n('ChatList.SharedFolder.Title', [tt]);
                topNotification.title.replaceChildren(t);
                topNotification.subtitle.replaceChildren(i18n('ChatList.SharedFolder.Subtitle'));
              }
              this.toggleTopNotification(filterRendered, !!length);
            }).finally(() => {
              fetching = false;
            });
          };
          this.cancelChatlistUpdatesFetching = eachTimeout(this.fetchChatlistUpdates, () => {
            const elapsedTime = Date.now() - updatedTime;
            return updatePeriod - elapsedTime;
          }, false);
        });
      }
      return promise;
    };
    host.events.on(HOST_EVENTS.OPEN_COMMUNITY_FORUM, ({communityId, childPeerId}) => {
      if(childPeerId && this.forumTab?.peerId === childPeerId) {
        this.toggleForumTab();
        return;
      }
      void this.toggleForumTabByPeerId(communityId.toPeerId(true), true, false);
    });
    this._onListLengthChange = () => {
      this.checkIfPlaceholderNeeded();
      if(!backend.supports('contacts') || this.filterId !== FOLDER_ID_ALL) {
        return;
      }
      const chatList = this.chatList;
      const count = this.xd?.sortedList.itemsLength() || 0;
      const parts = chatList.parentElement.parentElement;
      const bottom = chatList.parentElement.nextElementSibling;
      const hasContacts = !!bottom.childElementCount;
      if(count >= 10 || useChatListUnreadOnly()[0]()) {
        if(hasContacts) {
          this.removeContactsPlaceholder();
        }
        return;
      } else if(hasContacts) {
        return;
      }
      parts.classList.add('with-contacts');
      const section = new SettingSection({
        name: 'Contacts',
        noDelimiter: true,
        fakeGradientDelimiter: true
      });
      section.container.classList.add('sidebar-left-contacts-section', 'hide');
      backend.contacts.listIds({sortBy: 'online'}).then((contacts) => {
        let ready = false;
        const onListLengthChange = () => {
          if(ready) {
            section.container.classList.toggle('hide', !sortedUserList.list.childElementCount);
          }
          this.updateContactsLength(true);
        };
        const sortedUserList = new SortedUserList({
          avatarSize: 'abitbigger',
          createChatListOptions: {
            dialogSize: 48,
            new: true
          },
          autonomous: false,
          onListLengthChange,
          middleware: undefined
        });
        this.loadContacts = () => {
          const pageCount = windowSize.height / 60 | 0;
          const promise = filterAsync(contacts.splice(0, pageCount), this.verifyPeerIdForContacts);
          promise.then((arr) => {
            arr.forEach((peerId) => {
              sortedUserList.add(peerId);
            });
          });
          if(!contacts.length) {
            this.loadContacts = undefined;
          }
        };
        this.loadContacts();
        this.processContact = async(peerId) => {
          if(peerId.isAnyChat()) {
            return;
          }
          const good = await this.verifyPeerIdForContacts(peerId);
          const added = sortedUserList.has(peerId);
          if(!added && good) {
            sortedUserList.add(peerId);
          } else if(added && !good) {
            sortedUserList.delete(peerId);
          }
        };
        const list = sortedUserList.list;
        list.classList.add('chatlist-new');
        this.setListClickListener({list});
        section.content.append(list);
        ready = true;
        onListLengthChange();
      });
      bottom.append(section.container);
    };
    this.verifyPeerIdForContacts = async(peerId) => {
      const [peer, dialog] = await Promise.all([
        backend.peers.get(peerId),
        backend.dialogs.get({peerId})
      ]);
      return backend.model.peer.isContact(peer) && !dialog;
    };
  }

  start() {
    this.contextMenu = new DialogsContextMenu();
    this.stateMiddlewareHelper = getMiddleware();
    this.lazyLoadQueue = new LazyLoadQueue(1, true);
    this.onListLengthChange = () => void this._onListLengthChange();
    const bottomPart = this.bottomPart = document.createElement('div');
    bottomPart.classList.add('connection-status-bottom');
    bottomPart.append(this.folders.container);
    // Single absolute overlay sitting above the chatlist (#folders-container) that hosts every
    // panel currently rendered there: pending suggestion, folder tabs scrollable, gradient.
    this.foldersOverlay = document.createElement('div');
    this.foldersOverlay.classList.add('chatlist-overlay');
    bottomPart.prepend(this.foldersOverlay);
    this.listCover = document.createElement('div');
    this.listCover.classList.add('chatlist-cover');
    // Surface the overlay's live height to the parent so the chatlist below can leave matching
    // top padding — .folders-scrollable reads var(--chatlist-overlay-height) for its padding-top.
    new ResizeObserver((entries) => {
      const height = entries[0].borderBoxSize?.[0]?.blockSize ?? entries[0].contentRect.height;
      bottomPart.style.setProperty('--chatlist-overlay-height', height + 'px');
    }).observe(this.foldersOverlay);
    const storiesListContainer = this.storiesListContainer = document.createElement('div');
    storiesListContainer.classList.add('stories-list');
    fillForumTabRegister();
    this.forumsTabs = new Map();
    this.forumsSlider = document.createElement('div');
    this.forumsSlider.classList.add('topics-slider');
    this.chatsContainer.parentElement.parentElement.append(this.forumsSlider);
    if(IS_TOUCH_SUPPORTED) {
      handleTabSwipe({
        element: this.folders.container,
        onSwipe: (xDiff) => {
          const {selectedFolderIndex, folderItems, onClick} = foldersSource.getSnapshot();
          const newIndex = clamp(xDiff < 0 ? selectedFolderIndex + 1 : selectedFolderIndex - 1, 0, folderItems.length - 1);
          onClick?.(newIndex);
        },
        verifyTouchTarget: () => {
          return !this.forumTab;
        }
      });
    }
    this.allChatsIntlElement = new I18n.IntlElement({
      key: 'FilterAllChatsShort'
    });
    backend.events.on(BACKEND_EVENTS.STATE_CLEARED, () => {
      this.setUnreadOnly(false);
      const clearCurrent = REAL_FOLDERS.has(this.filterId);
      this.xd.loadedDialogsAtLeastOnce = false;
      this.isFirstDialogsLoad = true;
      this.showFiltersPromise = undefined;
      if(clearCurrent) {
        this.xd.clear();
        this.onTabChange();
      }
      this.onStateLoaded(useAppState()[0]);
    });
    let scrollableContext;
    const element = FoldersTabs({
      scrollableProps: {
        class: 'folders-tabs-scrollable hide',
        ref: (ref) => {
          this.folders.menuScrollContainer = ref;
          this.onRef(scrollableContext);
        },
        scrollableProps: {
          contextRef: (ref) => scrollableContext = ref
        }
      },
      menuProps: {
        id: 'folders-tabs',
        ref: (ref) => {
          this.folders.menu = ref;
        }
      },
      gradientProps: {
        className: 'folders-tabs-gradient',
        color: 'surface',
        smaller: true,
        ref: (ref) => {
          this.folders.menuGradient = ref;
          ref.classList.add('hide');
        }
      }
    });
    this.foldersOverlay.append(element);
    // * under the folder tabs, the last thing over the list
    const unreadOnlyBarContainer = this.unreadOnlyBarContainer = document.createElement('div');
    this.foldersOverlay.append(unreadOnlyBarContainer);
    renderUnreadOnlyBar(unreadOnlyBarContainer, {
      shown: this.unreadOnlyBarShown[0],
      onShowAll: () => this.showAllChatsFrom(unreadOnlyBarContainer)
    });
    const [appState] = useAppState();
    const [appSettings, setAppSettings] = useAppSettings();
    // * it should've had a better place :(
    appMediaPlaybackController.setPlaybackParams(appSettings.playbackParams);
    setAppSettings('playbackParams', appMediaPlaybackController.getPlaybackParams());
    appMediaPlaybackController.addEventListener('playbackParams', (params) => {
      setAppSettings('playbackParams', params);
    });
    mediaSizes.addEventListener('resize', () => {
      this.changeFiltersAllChatsKey();
    });
    this.chatsContainer.append(bottomPart);
    setTimeout(() => {
      lottieLoader.loadLottieWorkers();
    }, 200);
    appDownloadManager.construct();
    appDownloadManager.showPollCancelConfirmation = (randomId) => this.showPollCancelConfirmation(randomId);
    appSidebarLeft.construct();
    appSidebarRight.construct();
    if(backend.supports('calls.group')) groupCallsController.construct();
    if(backend.supports('calls')) callsController.construct();
    appImManager.construct();
    if(IS_LIVE_STREAM_SUPPORTED && backend.supports('calls.livestream')) {
      rtmpCallsController.construct();
    }
    new ConnectionStatusComponent().construct(this.chatsContainer, appSidebarLeft.inputSearch);
    // start
    this.xd = this.xds[this.filterId];
    appSidebarLeft.onCollapsedChange();
    this.onStateLoaded(appState);
    const pendingColdPeerId = consumePendingColdStartPeerId();
    if(pendingColdPeerId) {
      void appImManager.setInnerPeer({peerId: pendingColdPeerId});
    }
    this.installChatHistoryPrefetch();
  }

  installChatHistoryPrefetch() {
    if(this.chatHistoryPrefetchInstalled || !this.chatsContainer) {
      return;
    }
    this.chatHistoryPrefetchInstalled = true;
    const prefetchedPeers = new Set();
    const prefetchPeerHistory = (peerId) => {
      if(!peerId || prefetchedPeers.has(peerId) || appImManager.chat?.peerId === peerId) {
        return;
      }
      prefetchedPeers.add(peerId);
      const dialog = getDialog(peerId);
      const readInboxMaxId = dialog && backend.model.dialog.readInboxMaxId(dialog);
      const unreadOffsetId = dialog && backend.model.dialog.unreadCount(dialog) > 1 && readInboxMaxId ?
        readInboxMaxId :
        0;
      void backend.messages.getHistory({
        peerId,
        aroundId: unreadOffsetId || undefined,
        limit: unreadOffsetId ? 24 : 16
      }).catch(noop);
    };

    if(!IS_TOUCH_SUPPORTED) {
      let hoverTimer = 0;
      let hoveredPeerId = 0;
      this.chatsContainer.addEventListener('pointerover', (event) => {
        const row = event.target?.closest?.('.chatlist-chat[data-peer-id]');
        const peerId = row ? Number(row.dataset.peerId) : 0;
        if(!peerId || peerId === hoveredPeerId || prefetchedPeers.has(peerId)) {
          return;
        }
        hoveredPeerId = peerId;
        clearTimeout(hoverTimer);
        hoverTimer = window.setTimeout(() => {
          hoverTimer = 0;
          prefetchPeerHistory(peerId);
        }, 55);
      }, {passive: true});
      this.chatsContainer.addEventListener('pointerleave', () => {
        hoveredPeerId = 0;
        clearTimeout(hoverTimer);
        hoverTimer = 0;
      }, {passive: true});
    }

    // Staggered idle pre-warm of top visible dialogs into worker RAM so first tap on
    // mobile/desktop skips cold IndexedDB/MTProto latency.
    setTimeout(() => {
      scheduleIdle(() => {
        const topPeerIds = getSortedVisibleChatlistRows(this.chatsContainer, {
          selector: '.chatlist-chat[data-peer-id]',
          limit: 10
        })
          .map((el) => Number(el.dataset.peerId))
          .filter((peerId) => Number.isFinite(peerId) && peerId !== 0);
        topPeerIds.forEach((peerId, idx) => {
          setTimeout(() => {
            prefetchPeerHistory(peerId);
          }, idx * 140);
        });
      }, 600);
    }, 800);
  }

  get chatList() {
    return this.xd.sortedList.list;
  }

  initListeners() {
    const pendingForumUnreadIds = new Set();
    let forumUnreadRaf = 0;
    const flushForumUnread = () => {
      forumUnreadRaf = 0;
      const ids = Array.from(pendingForumUnreadIds);
      pendingForumUnreadIds.clear();
      for(const folderId of ids) {
        const dialogElement = this.xd?.getDialogElement(folderId);
        if(!dialogElement) {
          continue;
        }
        const cachedDialog = getDialog(folderId);
        if(cachedDialog) {
          this.setUnreadMessagesN({
            dialog: cachedDialog,
            dialogElement
          });
        } else {
          void backend.dialogs.get({peerId: folderId}).then((dialog) => {
            if(dialog) {
              this.setUnreadMessagesN({dialog, dialogElement});
            }
          });
        }
      }
    };
    backend.events.on(BACKEND_EVENTS.FOLDER_UNREAD, (folder) => {
      if(folder.id < 0) {
        if(!this.xd?.getDialogElement(folder.id)) {
          return;
        }
        pendingForumUnreadIds.add(folder.id);
        if(!forumUnreadRaf) {
          forumUnreadRaf = typeof requestAnimationFrame === 'function' ?
            requestAnimationFrame(flushForumUnread) :
            setTimeout(flushForumUnread, 0);
        }
      }
    });
    let lazyUnlockTimer;
    const unlockLazyLoadQueue = () => {
      clearTimeout(lazyUnlockTimer);
      lazyUnlockTimer = undefined;
      this.lazyLoadQueue?.unlock();
    };
    appImManager.addEventListener('peer_changing', () => {
      if(!this.lazyLoadQueue) {
        return;
      }
      this.lazyLoadQueue.lock();
      clearTimeout(lazyUnlockTimer);
      lazyUnlockTimer = setTimeout(unlockLazyLoadQueue, 1500);
    });
    backend.events.on(BACKEND_EVENTS.CONTACTS_UPDATE, (userId) => {
      this.processContact?.(userId.toPeerId());
    });
    appImManager.addEventListener('peer_changed', ({peerId, threadId, monoforumThreadId, isForum}) => {
      const options = {
        peerId,
        monoforumThreadId,
        threadId: isForum || backend.session.peekMyId() ? threadId : undefined
      };
      const getOptionsForElement = (element) => {
        const elementThreadId = +element?.dataset?.threadId || undefined;
        const elementPeerId = element?.dataset?.peerId?.toPeerId();
        const monoforumParentPeerId = +element?.dataset?.monoforumParentPeerId || undefined;
        return {
          peerId: monoforumParentPeerId || elementPeerId,
          threadId: elementThreadId,
          monoforumThreadId: monoforumParentPeerId ? elementPeerId : undefined
        };
      };
      for(const element of this.lastActiveElements) {
        if(!appImManager.isSamePeer(getOptionsForElement(element), options)) {
          this.setDialogActive(element, false);
        }
      }
      const dialogElements = [
        this.xd?.getDialogElement(peerId),
        this.forumTab?.xd?.getDialogElement(threadId || monoforumThreadId || peerId)
      ].filter(Boolean);
      dialogElements.forEach((dialogElement) => {
        const element = dialogElement?.dom?.listEl;
        if(!element) {
          return;
        }
        const optionsForElement = getOptionsForElement(element);
        if(
          appImManager.isSamePeer(optionsForElement, options) ||
          backend.model.peer.isBotForumView(backend.peers.peek(optionsForElement.peerId)) && optionsForElement.peerId === options.peerId
        ) {
          this.setDialogActive(element, true);
        }
      });
      if(this.lazyLoadQueue) {
        clearTimeout(lazyUnlockTimer);
        lazyUnlockTimer = setTimeout(unlockLazyLoadQueue, 250);
      }
    });
    backend.events.on(BACKEND_EVENTS.FILTER_UPDATE, async(filter) => {
      if(REAL_FOLDERS.has(filter.id)) {
        return;
      }
      if(!this.filtersRendered[filter.id]) {
        this.addFilter(filter);
      } else {
        this.filtersRendered[filter.id].filter = filter;
      }
    });
    backend.events.on(BACKEND_EVENTS.FILTER_DELETE, (filter) => {
      const elements = this.filtersRendered[filter.id];
      if(!elements) {
        return;
      }
      elements.container.remove();
      this.destroyFolderView(filter.id, {replaceWithPlaceholder: false});
      delete this.filtersRendered[filter.id];
      this.onFiltersLengthChange();
    });
    backend.events.on(BACKEND_EVENTS.FILTER_ORDER, async(order) => {
      order = order.slice();
      indexOfAndSplice(order, FOLDER_ID_ARCHIVE);
      const r = await Promise.all(order.map(async(filterId) => {
        const filter = await backend.folders.get(filterId);
        return {indexKey: backend.model.dialog.getIndexKey(filter?.id), filter};
      }));
      order.forEach((filterId, idx) => {
        const {indexKey, filter} = r[idx];
        const renderedFilter = this.filtersRendered[filterId];
        if(!renderedFilter) {
          return;
        }
        renderedFilter.filter = filter;
        this.xds[filterId]?.setIndexKey(indexKey);
      });
      this.syncFolderContainersOrder();
    });
    backend.events.on(BACKEND_EVENTS.NOTIFY_PEER_TYPE_SETTINGS, ({key, settings} = {}) => {
      if(key && settings) {
        this.notifyPeerTypeSettings = {
          ...(this.notifyPeerTypeSettings || {}),
          [key]: settings
        };
      }
    });
  }

  getTextColor(active) {
    return active ? 'white' : 'secondary-text-color';
  }

  getPrimaryColor(active) {
    return active ? 'white' : 'primary-color';
  }

  setDialogActiveStatus(listEl, active) {
    listEl.classList.toggle('active', active);
    const customEmojiRenderers = listEl.querySelectorAll('.custom-emoji-renderer');
    customEmojiRenderers.forEach((customEmojiRenderer) => {
      customEmojiRenderer.setTextColor(this.getTextColor(active));
    });
    const dom = listEl.dialogDom;
    if(dom?.titleWrapOptions) {
      dom.titleWrapOptions.textColor = this.getTextColor(active);
    }
    changeTitleEmojiColor(listEl, this.getPrimaryColor(active));
    // the subtitle's text spoilers are painted on a canvas — CSS can't recolor them
    DotRenderer.setInlineSpoilersTextColor(listEl, this.getTextColor(active));
  }

  setDialogActive(listEl, active) {
    const dom = listEl.dialogDom;
    this.setDialogActiveStatus(listEl, active);
    listEl.classList.toggle(
      'is-forum-open',
      this.forumTab?.peerId === listEl.dataset.peerId.toPeerId() &&
        !listEl.dataset.threadId &&
        !listEl.dataset.isAllChats
    );
    if(active) {
      this.lastActiveElements.add(listEl);
    } else {
      this.lastActiveElements.delete(listEl);
    }
    if(dom?.callIcon) {
      dom.callIcon.setActive(active);
    }
  }

  ensureAllChatsContainerActive() {
    this.filtersRendered[FOLDER_ID_ALL]?.container?.classList.add('active');
    this.xds[FOLDER_ID_ALL]?.scrollable?.container?.classList.add('active');
  }

  async onStateLoaded(state) {
    this.stateMiddlewareHelper.clean();
    const middleware = this.stateMiddlewareHelper.get();
    const supportsFolders = backend.supports('dialogs.folders');
    if(backend.supports('dialogs.folderTags')) observeFolderTags(this, state.folderTagsEnabled, middleware);
    const haveFilters = supportsFolders && state.filtersArr.length > REAL_FOLDERS.size;
    this.disposeStories?.();
    this.disposeStories = this.resizeStoriesList = undefined;
    const {onClick} = foldersSource.getSnapshot();
    const {hydrateFilters} = foldersSource;
    const addFilters = (filters) => {
      for(const filter of filters) {
        this.addFilter(filter);
      }
      return hydrateFilters(filters);
    };

    // Paint cached dialogs on frame 0 BEFORE any worker RPCs (filter counts,
    // stories, suggestions, notify settings) so cold start never stalls on worker boot.
    // Ensure All Chats tab container is visibly active immediately so the virtual list
    // measures real viewport height on frame 0 before async folder tab hydration completes.
    this.ensureAllChatsContainerActive();
    this.isFirstDialogsLoad = true;
    try {
      this.xd.preloadDialogs();
    } catch{}

    let addFiltersPromise;
    if(haveFilters) {
      addFiltersPromise = addFilters(state.filtersArr);
    } else if(supportsFolders) {
      addFiltersPromise = backend.folders.list().then(addFilters);
    }
    this.doNotRenderChatList = undefined;
    this.filterId = -1;
    onClick(0, false);
    if(!this.initedListeners) {
      this.initListeners();
      this.initedListeners = true;
    }

    scheduleNextFrame(() => {
      if(!middleware()) {
        return;
      }
      if(backend.supports('stories')) this.renderStories();
      if(backend.supports('account.promo') && !this.suggestionContainer) {
        this.suggestionContainer = document.createElement('div');
        this.foldersOverlay.prepend(this.suggestionContainer);
        renderPendingSuggestion(this.suggestionContainer);
      }
      if(backend.supports('account.sessions') && !this.authorizationContainer) {
        this.authorizationContainer = document.createElement('div');
        this.foldersOverlay.prepend(this.authorizationContainer);
        renderNewAuthorization(this.authorizationContainer);
      }
    }, 32);

    const wrapPromiseWithMiddleware = middlewarePromise(middleware);
    if(addFiltersPromise) {
      void wrapPromiseWithMiddleware(addFiltersPromise).then(() => {
        if(this.filterId === -1 || this.filterId === FOLDER_ID_ALL) {
          this.ensureAllChatsContainerActive();
        }
      }).catch(noop);
    }
    if(haveFilters && this.showFiltersPromise) {
      void wrapPromiseWithMiddleware(this.showFiltersPromise).catch(noop);
    }
    if(backend.supports('account.notificationsExtra')) {
      backend.account.getDefaultNotifySettings().then((settings) => {
        this.notifyPeerTypeSettings = normalizeNotifyPeerTypeSettings(settings, this.notifyPeerTypeSettings);
      }, noop);
    }
  }
}

Object.assign(
  AppDialogsManager.prototype,
  foldersAndFiltersMethods,
  forumAndClickMethods,
  dialogRenderingMethods
);

const appDialogsManager = new AppDialogsManager();
setAppDialogsManagerInstance(appDialogsManager);
MOUNT_CLASS_TO.appDialogsManager = appDialogsManager;
export default appDialogsManager;
