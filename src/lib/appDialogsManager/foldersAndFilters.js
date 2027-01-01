import PopupElement from '@components/popups';
import {horizontalMenuObjArgs} from '@components/horizontalMenu';
import {IS_MOBILE_SAFARI} from '@environment/userAgent';
import rootScope from '@lib/rootScope';
import Button from '@components/button';
import SetTransition from '@components/singleTransition';
import I18n, {i18n, _i18n} from '@lib/langPack';
import {AppEditFolderTab, AppChatFoldersTab} from '@components/solidJsTabs/tabs';
import appSidebarLeft from '@components/sidebarLeft';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import positionElementByIndex from '@helpers/dom/positionElementByIndex';
import {renderImageFromUrlPromise} from '@helpers/dom/renderImageFromUrl';
import {doubleRaf, fastRaf, fastRafPromise} from '@helpers/schedulers';
import liteMode from '@helpers/liteMode';
import Modes from '@config/modes';
import appNavigationController from '@components/appNavigationController';
import wrapStickerEmoji from '@components/wrappers/stickerEmoji';
import pause from '@helpers/schedulers/pause';
import Row from '@components/row';
import PopupSharedFolderInvite from '@components/popups/sharedFolderInvite';
import showLimitPopup from '@components/popups/limit';
import StoriesList from '@components/stories/list';
import createFolderContextMenu from '@helpers/dom/createFolderContextMenu';
import useChatListUnreadOnly from '@stores/chatListUnreadOnly';
import {useHasFolders} from '@stores/foldersSidebar';
import {AutonomousDialogList} from '@components/autonomousDialogList/dialogs';
import {fastSmoothScrollToStart} from '@helpers/fastSmoothScroll';
import {foldersSource} from '@stores/folders';
import {getFolderTitleTextColor} from '@lib/appDialogsManager/shared';
import backend from '@backend';
import {FOLDER_ID_ALL, FOLDER_ID_ARCHIVE, REAL_FOLDERS} from '@backend/constants';

export const foldersAndFiltersMethods = {
  onRef(scrollableContext) {
    this.setFilterId(FOLDER_ID_ALL);
    this.addFilter({
      id: FOLDER_ID_ALL,
      title: backend.model.entity.createTextWithEntities('', []),
      localId: FOLDER_ID_ALL
    });
    const {setSelectedFolderId, setOnClick} = foldersSource;
    const selectFolderByIndex = async(index) => {
      const {folderItems} = foldersSource.getSnapshot();
      const id = folderItems[index]?.filter.id ?? FOLDER_ID_ALL;
      const wasFilterId = this.filterId;
      if(!(await this.canOpenFolder(id))) {
        return false;
      }
      if(!IS_MOBILE_SAFARI) {
        if(index) {
          if(!this.filtersNavigationItem) {
            this.filtersNavigationItem = {
              type: 'filters',
              onPop: () => {
                foldersSource.getSnapshot().onClick?.(0);
                this.filtersNavigationItem = undefined;
              }
            };
            appNavigationController.spliceItems(1, 0, this.filtersNavigationItem);
          }
        } else if(this.filtersNavigationItem) {
          appNavigationController.removeItem(this.filtersNavigationItem);
          this.filtersNavigationItem = undefined;
        }
      }
      if(wasFilterId === id) {
        this.ensureFolderView(id);
        fastSmoothScrollToStart(this.xds[id].scrollable.container, 'y');
        return;
      }
      setSelectedFolderId(id);
      this.pinnedTransitionFolderId = wasFilterId;
      this.ensureFolderView(id);
      this.syncFolderContainersOrder();
      const targetXd = this.xds[id];
      if(id !== FOLDER_ID_ALL && !(targetXd?.loadedDialogsAtLeastOnce && targetXd.sortedList.itemsLength() > 0)) {
        targetXd.clear();
      }
      const promise = this.setFilterIdAndChangeTab(id);
      if(wasFilterId !== -1) {
        return promise;
      }
    };
    this.foldersOverlay.append(this.folders.menuScrollContainer);
    const selectTab = horizontalMenuObjArgs({
      tabs: this.folders.menu,
      content: this.folders.container,
      onClick: selectFolderByIndex,
      onTransitionEnd: () => {
        this.pinnedTransitionFolderId = undefined;
        this.evictFolderViews();
      },
      scrollableX: scrollableContext,
      onChange: ({element, active}) => {
        const renderer = element?.querySelector('custom-emoji-renderer-element');
        renderer?.setTextColor(getFolderTitleTextColor(active));
      }
    });
    setOnClick(() => selectTab);
    createFolderContextMenu({
      appSidebarLeft,
      appDialogsManager: this,
      AppChatFoldersTab,
      AppEditFolderTab,
      className: 'menu-horizontal-div-item',
      listenTo: this.folders.menu
    });
  },

  /**
   * Shows only unread chats, or every chat again - of the open folder, or of `filterId`, which is
   * then opened. A chat read while only unread ones are shown stays until the list is built again
   */
  async setUnreadOnly(value, filterId = this.filterId) {
    const [unreadOnly, setUnreadOnly] = useChatListUnreadOnly();
    if(unreadOnly() === value && filterId === this.filterId) {
      return;
    }
    if(filterId !== this.filterId && !(await this.canOpenFolder(filterId))) {
      return;
    }
    const opensFolder = filterId !== this.filterId;
    if(unreadOnly() === value && !opensFolder) {
      return;
    }
    const generation = ++this.listRefillGeneration;
    setUnreadOnly(value);
    this.selection?.cancelSelection();
    // * a list that is not on screen is built again when it is opened. The archive is never filtered
    for(const id in this.xds) {
      if(+id !== FOLDER_ID_ARCHIVE && this.xds[id] !== this.xd) {
        this.xds[id].clear();
      }
    }
    if(!opensFolder && this.filterId !== FOLDER_ID_ARCHIVE) {
      void this.refillListFaded(this.xd, value, generation);
      return;
    }
    if(opensFolder) {
      const leaving = this.xd.scrollable.container;
      leaving.style.paddingTop = getComputedStyle(leaving).paddingTop;
      const {folderItems, onClick} = foldersSource.getSnapshot();
      onClick?.(folderItems.findIndex((item) => item.filter.id === filterId));
    }
    const [isBarShown, setBarShown] = this.unreadOnlyBarShown;
    const barComes = value && !isBarShown() && liteMode.isAvailable('animations');
    setBarShown(value);
    this.endListRefill();
    if(barComes) {
      this.fadeForRefill([[this.unreadOnlyBarContainer, 1]], 200);
    }
  },

  async canOpenFolder(filterId) {
    const available = this.filterId === -1 ||
      REAL_FOLDERS.has(filterId) ||
      ((await backend.folders.isIdAvailable(filterId)) ?? true);
    if(!available) {
      showLimitPopup('folders');
      return false;
    }
    return appSidebarLeft.closeEverythingInsideNaturally();
  },

  async refillListFaded(xd, unreadOnly, generation) {
    const [isBarShown, setBarShown] = this.unreadOnlyBarShown;
    const bar = this.unreadOnlyBarContainer;
    const cover = this.listCover;
    if(!liteMode.isAvailable('animations')) {
      this.endListRefill();
      setBarShown(unreadOnly);
      await this.rebuildList(xd, generation);
      return;
    }
    if(!cover.isConnected) {
      this.bottomPart.append(cover);
    }
    const fadingOut = this.fadeForRefill(isBarShown() ? [[cover, 1], [bar, unreadOnly ? 1 : 0]] : [[cover, 1]], 150);
    try {
      await Promise.all(fadingOut.map((animation) => animation.finished));
    } catch{
      return;
    }
    if(unreadOnly && !isBarShown()) {
      this.fadeForRefill([[cover, 1], [bar, 0]], 0);
    }
    setBarShown(unreadOnly);
    if(this.xd !== xd) {
      this.endListRefill();
      return;
    }
    await this.rebuildList(xd, generation);
    if(generation !== this.listRefillGeneration) {
      return;
    }
    await doubleRaf();
    if(generation !== this.listRefillGeneration) {
      return;
    }
    const fadingIn = this.fadeForRefill(unreadOnly ? [[cover, 0], [bar, 1]] : [[cover, 0]], 200);
    try {
      await Promise.all(fadingIn.map((animation) => animation.finished));
    } catch{
      return;
    }
    if(generation === this.listRefillGeneration) {
      this.endListRefill();
    }
  },

  async rebuildList(xd, generation) {
    let isLoaded = false;
    const loading = xd.fullReset()?.then(() => isLoaded = true, () => isLoaded = true);
    const isSlow = await Promise.race([
      loading?.then(() => false),
      pause(200).then(() => true)
    ]);
    if(isSlow && !isLoaded && generation === this.listRefillGeneration) {
      xd.loadedDialogsAtLeastOnce = false;
      xd.checkForDialogsPlaceholder();
    }
  },

  endListRefill() {
    this.listCover.remove();
    this.fadeForRefill([], 0);
  },

  fadeForRefill(targets, duration) {
    const fading = new Set(this.listRefillAnimations.map((animation) => animation.effect.target));
    const from = targets.map(([element, to]) => fading.has(element) ? +getComputedStyle(element).opacity : 1 - to);
    this.listRefillAnimations.forEach((animation) => animation.cancel());
    return this.listRefillAnimations = targets.map(([element, to], idx) => element.animate(
      [{opacity: from[idx]}, {opacity: to}],
      {duration, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: to ? 'none' : 'forwards'}
    ));
  },

  showAllChatsFrom(control) {
    const hadFocus = Modes.a11y && control.contains(document.activeElement);
    this.setUnreadOnly(false);
    if(!hadFocus) {
      return;
    }
    const folders = document.querySelectorAll('#folders-tabs .menu-horizontal-div-item.active, .folders-sidebar__folder-item--selected');
    (Array.from(folders).find((element) => element.offsetParent) || this.xd.scrollable.container).focus();
  },

  _renderStories() {
    this.chatsContainer.parentElement.parentElement.firstElementChild.after(this.storiesListContainer);
    return StoriesList({
      foldInto: document.querySelector('.item-main .input-search input'),
      setScrolledOn: this.chatsContainer,
      getScrollable: () => this.xd.scrollable.container,
      listenWheelOn: this.bottomPart,
      offsetX: -1,
      resizeCallback: (callback) => {
        this.resizeStoriesList = callback;
      },
      onExpand: () => {
        const container = this.xd.scrollable.container;
        container.classList.add('scrolled-start');
        fastSmoothScrollToStart(container, 'y');
      }
    });
  },

  renderStories() {
    const storiesList = this._renderStories();
    this.storiesListContainer.replaceChildren(storiesList);
    this.disposeStories = () => {
      storiesList.destroy?.();
    };
  },

  setFilterId(filterId) {
    this.filterId = filterId;
  },

  async setFilterIdAndChangeTab(filterId) {
    this.setFilterId(filterId);
    return this.onTabChange();
  },

  l(filter) {
    const xd = this.xds[filter.id] = new AutonomousDialogList({filterId: filter.id, appDialogsManager: this});
    const {scrollable, list} = xd.generateScrollable(filter);
    this.setListClickListener({list, onFound: null, withContext: true, withArchiveContext: filter.id === FOLDER_ID_ALL});
    return {ul: list, xd, scrollable};
  },

  createTopNotification(filterRendered) {
    if(filterRendered.topNotification) {
      return;
    }
    const topNotificationContainer = filterRendered.topNotificationContainer = document.createElement('div');
    topNotificationContainer.classList.add('chatlist-top-notification-container');
    const topNotification = filterRendered.topNotification = new Row({
      title: true,
      subtitle: true,
      clickable: async() => {
        const data = filterRendered.topNotificationData;
        if(data?.kind === 'chatlistUpdates') {
          PopupElement.createPopup(PopupSharedFolderInvite, {
            chatlistInvite: backend.model.dialog.createChatlistInviteAlready(data.chatlistUpdates, filterRendered.id),
            updating: true
          });
        }
      },
      contextMenu: {
        buttons: [{
          icon: 'hide',
          text: 'HideAboveTheList',
          onClick: () => {
            backend.folders.dismissUpdates(filterRendered.id).then(() => {
              if(this.filterId === filterRendered.id) {
                this.fetchChatlistUpdates?.();
              }
            });
          },
          verify: () => filterRendered.topNotificationData?.kind === 'chatlistUpdates'
        }]
      },
      icon: 'next'
    });
    topNotification.container.classList.add('chatlist-top-notification');
    topNotificationContainer.append(topNotification.container);
  },

  toggleTopNotification(filterRendered, forwards) {
    if(!forwards && !filterRendered.topNotification) {
      return;
    }
    let isMounted = true;
    if(forwards) {
      isMounted = !!filterRendered.topNotificationContainer.parentElement;
      if(!isMounted) {
        filterRendered.scrollable.prepend(filterRendered.topNotificationContainer);
      }
    }
    SetTransition({
      element: filterRendered.topNotificationContainer,
      className: 'is-visible',
      duration: 250,
      forwards,
      useRafs: isMounted ? 0 : 2,
      onTransitionEnd: forwards ? undefined : () => {
        filterRendered.topNotificationContainer.remove();
        filterRendered.topNotification =
          filterRendered.topNotificationContainer =
            filterRendered.topNotificationData = undefined;
      }
    });
  },

  createFolderPlaceholder(id) {
    const placeholder = document.createElement('div');
    placeholder.classList.add('tabs-tab', 'chatlist-parts', 'folders-scrollable');
    placeholder.dataset.folderPlaceholder = '' + id;
    return placeholder;
  },

  ensureFolderView(filterId) {
    if(filterId === FOLDER_ID_ARCHIVE) {
      return this.xds[filterId];
    }
    if(this.xds[filterId]) {
      this.folderViewCache.touch(filterId);
      return this.xds[filterId];
    }
    const renderedFilter = this.filtersRendered[filterId];
    if(!renderedFilter) {
      return undefined;
    }
    const filter = renderedFilter.filter || {id: filterId};
    const {ul, xd, scrollable} = this.l(filter);
    scrollable.container.classList.add('tabs-tab', 'chatlist-parts', 'folders-scrollable');
    scrollable.attachBorderListeners();
    if(renderedFilter.container?.classList.contains('active')) {
      scrollable.container.classList.add('active');
    }
    const top = document.createElement('div');
    top.classList.add('chatlist-top');
    const bottom = document.createElement('div');
    bottom.classList.add('chatlist-bottom');
    top.append(ul);
    scrollable.append(top, bottom);
    const div = scrollable.container;
    if(renderedFilter.container?.parentElement) {
      renderedFilter.container.replaceWith(div);
    } else if(this.folders.container) {
      positionElementByIndex(div, this.folders.container, filter.localId);
    }
    renderedFilter.container = div;
    renderedFilter.scrollable = scrollable;
    this.folderViewCache.set(filterId, xd);
    return xd;
  },

  destroyFolderView(filterId, {replaceWithPlaceholder = true} = {}) {
    this.folderViewCache.delete(filterId);
    const xd = this.xds[filterId];
    if(xd) {
      xd.destroy();
      delete this.xds[filterId];
    }
    const renderedFilter = this.filtersRendered[filterId];
    if(!renderedFilter) {
      return;
    }
    renderedFilter.topNotificationContainer?.remove();
    renderedFilter.topNotification =
      renderedFilter.topNotificationContainer =
        renderedFilter.topNotificationData = undefined;
    if(replaceWithPlaceholder) {
      const placeholder = this.createFolderPlaceholder(filterId);
      if(renderedFilter.container?.classList.contains('active')) {
        placeholder.classList.add('active');
      }
      if(renderedFilter.container?.parentElement) {
        renderedFilter.container.replaceWith(placeholder);
      }
      renderedFilter.container = placeholder;
      renderedFilter.scrollable = undefined;
    }
  },

  syncFolderContainersOrder() {
    const container = this.folders.container;
    if(!container) {
      return;
    }
    const ordered = Object.values(this.filtersRendered).sort((a, b) => {
      if(a.id === FOLDER_ID_ALL) return -1;
      if(b.id === FOLDER_ID_ALL) return 1;
      return (a.filter?.localId ?? 0) - (b.filter?.localId ?? 0);
    });
    ordered.forEach((renderedFilter, idx) => {
      if(renderedFilter.container) {
        positionElementByIndex(renderedFilter.container, container, idx);
      }
    });
  },

  evictFolderViews() {
    return this.folderViewCache.evict();
  },

  addFilter(filter) {
    const {id} = filter;
    if(id === FOLDER_ID_ARCHIVE) {
      return;
    }
    const renderedFilter = this.filtersRendered[id];
    if(renderedFilter) {
      renderedFilter.filter = filter;
      this.syncFolderContainersOrder();
      return;
    }
    const placeholder = this.createFolderPlaceholder(id);
    this.filtersRendered[id] = {
      id,
      filter,
      container: placeholder,
      scrollable: undefined
    };
    this.syncFolderContainersOrder();
    if(id === FOLDER_ID_ALL) {
      this.ensureFolderView(id);
    }
    this.onFiltersLengthChange();
  },

  changeFiltersAllChatsKey() {
    const scrollable = this.folders.menuScrollContainer.firstElementChild;
    const key = scrollable.scrollWidth > scrollable.clientWidth ? 'FilterAllChatsShort' : 'FilterAllChats';
    this.allChatsIntlElement.compareAndUpdate({key});
  },

  onFiltersLengthChange() {
    let promise = this.showFiltersPromise;
    return promise ?? (promise = this.showFiltersPromise = pause(0).then(() => {
      if(this.showFiltersPromise !== promise) {
        return;
      }
      const length = Object.keys(this.filtersRendered).length;
      const show = length > 1;
      const wasShowing = !this.folders.menuScrollContainer.classList.contains('hide');
      if(show !== wasShowing) {
        this.folders.menuScrollContainer.classList.toggle('hide', !show);
        this.folders.menuGradient.classList.toggle('hide', !show);
        this.chatsContainer.classList.toggle('has-filters', show);
      }
      const [, setHasFolders] = useHasFolders();
      setHasFolders(show);
      this.showFiltersPromise = undefined;
      if(!this.changeFiltersAllChatsKeyScheduled) {
        this.changeFiltersAllChatsKeyScheduled = true;
        fastRaf(() => {
          this.changeFiltersAllChatsKeyScheduled = false;
          if(this.folders?.menuScrollContainer?.firstElementChild && this.allChatsIntlElement) {
            this.changeFiltersAllChatsKey();
          }
        });
      }
    }));
  },

  generateEmptyPlaceholder(options) {
    const BASE_CLASS = 'empty-placeholder';
    const container = document.createElement('div');
    container.classList.add(BASE_CLASS, BASE_CLASS + '-' + options.classNameType);
    const header = document.createElement('div');
    header.classList.add(BASE_CLASS + '-header');
    _i18n(header, options.title);
    const subtitle = document.createElement('div');
    subtitle.classList.add(BASE_CLASS + '-subtitle');
    if(options.subtitle) {
      _i18n(subtitle, options.subtitle, options.subtitleArgs);
    }
    container.append(header, subtitle);
    return {container, header, subtitle};
  },

  checkIfPlaceholderNeeded() {
    if(this.filterId === FOLDER_ID_ARCHIVE) {
      return;
    }
    const chatList = this.chatList;
    const part = chatList.parentElement;
    let placeholderContainer = Array.from(part.children).find((el) => el.matches('.empty-placeholder'));
    const needPlaceholder = !this.xd.sortedList.itemsLength();
    const type = useChatListUnreadOnly()[0]() ?
      'unread' :
      this.filterId ? 'folder' : 'dialogs';
    // * the list may have switched between every chat and unread ones under its placeholder
    if(placeholderContainer && (!needPlaceholder || part.dataset.placeholderType !== type)) {
      part.classList.remove('with-placeholder');
      placeholderContainer.remove();
      placeholderContainer = undefined;
    }
    if(!needPlaceholder || placeholderContainer) {
      return;
    }
    let placeholder;
    if(type === 'dialogs') {
      placeholder = this.generateEmptyPlaceholder({
        title: 'ChatList.Main.EmptyPlaceholder.Title',
        classNameType: type
      });
      placeholderContainer = placeholder.container;
      const img = document.createElement('img');
      img.classList.add('empty-placeholder-dialogs-icon');
      this.emptyDialogsPlaceholderSubtitle = new I18n.IntlElement({
        element: placeholder.subtitle
      });
      Promise.all([
        this.updateContactsLength(false),
        renderImageFromUrlPromise(img, 'assets/img/EmptyChats.svg'),
        fastRafPromise()
      ]).then(([usersLength]) => {
        placeholderContainer.classList.add('visible');
        part.classList.toggle('has-contacts', !!usersLength);
      });
      placeholderContainer.prepend(img);
    } else {
      const isUnread = type === 'unread';
      placeholder = this.generateEmptyPlaceholder({
        title: isUnread ? 'ChatList.UnreadOnly.Empty' : 'FilterNoChatsToDisplay',
        subtitle: isUnread ? 'ChatList.UnreadOnly.EmptyInfo' : 'FilterNoChatsToDisplayInfo',
        classNameType: 'folder'
      });
      placeholderContainer = placeholder.container;
      const div = document.createElement('div');
      const emoji = '📂';
      const size = 128;
      wrapStickerEmoji({
        div,
        emoji: emoji,
        width: size,
        height: size
      }).catch((err) => {
        if(err?.message === 'no sticker') {
          div.textContent = emoji;
          return;
        }
        throw err;
      });
      placeholderContainer.prepend(div);
      const button = Button('btn-primary btn-color-primary btn-control', isUnread ? {
        text: 'ChatList.ShowAllChats'
      } : {
        text: 'FilterHeaderEdit',
        icon: 'settings'
      });
      attachClickEvent(button, isUnread ? () => this.showAllChatsFrom(button) : async() => {
        const filter = await backend.dialogs.getFilter(this.filterId);
        appSidebarLeft.createTab(AppEditFolderTab).open(Object.assign({}, AppEditFolderTab.getInitArgs(), {initFilter: filter}));
      });
      placeholderContainer.append(button);
    }
    part.append(placeholderContainer);
    part.classList.add('with-placeholder');
    part.dataset.placeholderType = type;
  },

  updateContactsLength(updatePartClassName) {
    return this.updateContactsLengthPromise ?? (this.updateContactsLengthPromise = backend.contacts.listIds().then((peerIds) => {
      const subtitle = this.emptyDialogsPlaceholderSubtitle;
      if(subtitle) {
        let key, args;
        if(peerIds.length) {
          key = 'ChatList.Main.EmptyPlaceholder.Subtitle';
          args = [i18n('Contacts.Count', [peerIds.length])];
        } else {
          key = 'ChatList.Main.EmptyPlaceholder.SubtitleNoContacts';
          args = [];
        }
        subtitle.compareAndUpdate({
          key,
          args
        });
      }
      if(updatePartClassName) {
        const chatList = this.chatList;
        const part = chatList.parentElement;
        part.classList.toggle('has-contacts', !!peerIds.length);
      }
      this.updateContactsLengthPromise = undefined;
      return peerIds.length;
    }));
  },

  removeContactsPlaceholder() {
    const chatList = this.chatList;
    const parts = chatList.parentElement.parentElement;
    const bottom = chatList.parentElement.nextElementSibling;
    parts.classList.remove('with-contacts');
    bottom.replaceChildren();
    this.loadContacts = undefined;
    this.processContact = undefined;
  }
};
