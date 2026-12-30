import appImManager from '@lib/appImManager';
import rootScope from '@lib/rootScope';
import {createSearchGroup} from '@components/searchGroup';
import Scrollable from '@components/scrollable';
import TransitionSlider from '@components/transition';
import AppSearchSuper from '@components/appSearchSuper';
import {fillTipDates} from '@helpers/date';
import I18n, {i18n} from '@lib/langPack';
import {IS_MOBILE_SAFARI} from '@environment/userAgent';
import appNavigationController from '@components/appNavigationController';
import findUpClassName from '@helpers/dom/findUpClassName';
import findUpTag from '@helpers/dom/findUpTag';
import {attachClickEvent, simulateClickEvent} from '@helpers/dom/clickEvent';
import confirmationPopup from '@components/confirmationPopup';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import ListenerSetter from '@helpers/listenerSetter';
import {DIALOG_LIST_ELEMENT_TAG} from '@lib/appDialogsManager';
import apiManagerProxy from '@lib/apiManagerProxy';
import {FOLDER_ID_ARCHIVE} from '@appManagers/constants';
import {fastRaf} from '@helpers/schedulers';
import AppSelectPeers from '@components/appSelectPeers';
import wrapUrl from '@lib/richTextProcessor/wrapUrl';
import flatten from '@helpers/array/flatten';
import pause from '@helpers/schedulers/pause';
import ChatTypeMenu from '@components/chatTypeMenu';
import EmptySearchPlaceholder from '@components/emptySearchPlaceholder';
import isCommunity from '@appManagers/utils/communities/isCommunity';
import Icon from '@components/icon';
import downloadsRegistry, {DOWNLOAD_STATUS} from '@lib/downloadsRegistry';
import {
  filterDownloads,
  formatDownloadStatusText,
  getNativeDownloadsApi
} from '@components/vueTabs/downloadsModel';
import {attachGlobalSearchFilters} from '@components/search/attachGlobalSearchFilters';

const ARCHIVE_SEARCH_KEY = 'archive';
let pickedTitleUid = 0;

export function filterSearchDownloads(items, options = {}) {
  return filterDownloads(items, options);
}

export function renderSearchDownloadsList({
  container,
  items,
  onOpen,
  onShowInFolder,
  onShowInChat
} = {}) {
  if(!container) {
    return 0;
  }
  if(!Array.isArray(items) || items.length === 0) {
    if(container.childNodes.length) {
      container.replaceChildren();
    }
    return 0;
  }

  const existingRows = new Map();
  for(const child of Array.from(container.children)) {
    const id = child.dataset?.downloadId;
    if(id) {
      existingRows.set(id, child);
    } else {
      child.remove();
    }
  }

  const createActionButton = ({icon, label, testId, handlerKey, row}) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-icon';
    btn.title = label;
    btn.setAttribute('aria-label', label);
    btn.dataset.testid = testId;
    btn.append(Icon(icon));
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      row._downloadHandlers?.[handlerKey]?.(row._downloadItem);
    });
    return btn;
  };

  const syncRowActions = (row, actionsEl, item) => {
    const isCompleted = item.status === DOWNLOAD_STATUS.COMPLETED;
    const hasPeer = item.peerId !== undefined && item.peerId !== null;
    const actionsKey = `${isCompleted ? 1 : 0}:${hasPeer ? 1 : 0}`;
    if(row.dataset.actionsKey === actionsKey) {
      return;
    }
    row.dataset.actionsKey = actionsKey;
    const buttons = [];
    if(isCompleted) {
      buttons.push(createActionButton({
        icon: 'eye',
        label: 'Open',
        testId: 'search-download-open',
        handlerKey: 'onOpen',
        row
      }));
      buttons.push(createActionButton({
        icon: 'folder',
        label: 'Show in folder',
        testId: 'search-download-show-in-folder',
        handlerKey: 'onShowInFolder',
        row
      }));
    }
    if(hasPeer) {
      buttons.push(createActionButton({
        icon: 'message',
        label: 'Show in chat',
        testId: 'search-download-show-in-chat',
        handlerKey: 'onShowInChat',
        row
      }));
    }
    actionsEl.replaceChildren(...buttons);
  };

  const updateRow = (row, item) => {
    row._downloadItem = item;
    row._downloadHandlers = {onOpen, onShowInFolder, onShowInChat};
    const nextTitle = item.displayName || item.fileName || '';
    const nextTitleTooltip = item.filePath || nextTitle;
    if(row._titleEl.textContent !== nextTitle) {
      row._titleEl.textContent = nextTitle;
    }
    if(row._titleEl.title !== nextTitleTooltip) {
      row._titleEl.title = nextTitleTooltip;
    }
    const nextSubtitle = formatDownloadStatusText(item);
    if(row._subtitleEl.textContent !== nextSubtitle) {
      row._subtitleEl.textContent = nextSubtitle;
    }
    syncRowActions(row, row._actionsEl, item);
  };

  const createRow = (item) => {
    const row = document.createElement('div');
    row.className = 'search-super-item search-downloads-item row row-grid row-with-padding hover-effect';
    row.dataset.downloadId = String(item.id);
    row.dataset.testid = `search-download-item-${item.id}`;
    row.tabIndex = 0;
    row.setAttribute('role', 'button');

    const iconWrap = document.createElement('div');
    iconWrap.className = 'row-media search-downloads-item-icon';
    iconWrap.append(Icon('document'));

    const title = document.createElement('div');
    title.className = 'row-title';

    const subtitle = document.createElement('div');
    subtitle.className = 'row-subtitle';

    const actions = document.createElement('div');
    actions.className = 'row-right search-downloads-item-actions';

    row._titleEl = title;
    row._subtitleEl = subtitle;
    row._actionsEl = actions;

    row.addEventListener('click', () => {
      row._downloadHandlers?.onOpen?.(row._downloadItem);
    });
    row.addEventListener('keydown', (e) => {
      if(e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        row._downloadHandlers?.onOpen?.(row._downloadItem);
      }
    });

    row.append(iconWrap, title, subtitle, actions);
    updateRow(row, item);
    return row;
  };

  const nextIds = new Set();
  let prevNode = null;
  for(const item of items) {
    const id = String(item.id);
    nextIds.add(id);
    let row = existingRows.get(id);
    if(!row) {
      row = createRow(item);
    } else {
      updateRow(row, item);
    }
    const expectedNext = prevNode ? prevNode.nextElementSibling : container.firstElementChild;
    if(expectedNext !== row) {
      if(prevNode) {
        prevNode.after(row);
      } else {
        container.prepend(row);
      }
    }
    prevNode = row;
  }

  for(const [id, row] of existingRows) {
    if(!nextIds.has(id)) {
      row.remove();
    }
  }

  return items.length;
}

export async function watchChannelsTabVisibility(sidebar, listenerSetter) {
  let hasChannelsKnown = false;
  let checkTimer;
  let checkVersion = 0;

  const applyVisibility = (hasChannels) => {
    if(!sidebar.searchSuper) {
      return;
    }
    const channelsTab = sidebar.searchSuper.mediaTabs.find((tab) => tab.type === 'channels');
    const {communityId, folderId} = sidebar.searchSuper.searchContext;
    channelsTab?.menuTab?.classList.toggle('hide', !hasChannels || !!communityId || folderId === FOLDER_ID_ARCHIVE);
  };

  const checkChannelsVisiblity = async() => {
    if(!sidebar.searchSuper) {
      return;
    }
    const version = ++checkVersion;
    const dialogs = await sidebar.managers.dialogsStorage.getCachedDialogs();
    if(!sidebar.searchSuper || version !== checkVersion) {
      return;
    }
    let hasChannels = false;
    for(const dialog of dialogs) {
      hasChannels = await sidebar.managers.appPeersManager.isBroadcast(dialog.peerId);
      if(!sidebar.searchSuper || version !== checkVersion) {
        return;
      }
      if(hasChannels) {
        break;
      }
    }
    hasChannelsKnown = hasChannels;
    applyVisibility(hasChannels);
  };

  const scheduleCheck = (force = false) => {
    if(!sidebar.searchSuper) {
      return;
    }
    if(!force && hasChannelsKnown) {
      applyVisibility(true);
      return;
    }
    clearTimeout(checkTimer);
    checkTimer = setTimeout(() => {
      checkTimer = undefined;
      void checkChannelsVisiblity();
    }, 200);
  };

  void checkChannelsVisiblity();
  listenerSetter.add(rootScope)('channel_update', () => {
    scheduleCheck(false);
  });
  listenerSetter.add(rootScope)('peer_deleted', () => {
    scheduleCheck(true);
  });
}

export function initSidebarSearch(sidebar) {
  if(sidebar.searchInitResult) {
    return sidebar.searchInitResult;
  }
  const searchContainer = sidebar.sidebarEl.querySelector('#search-container');
  const scrollable = new Scrollable(searchContainer);
  const close = () => {
    simulateClickEvent(sidebar.backBtn);
  };
  const searchListenerSetter = new ListenerSetter();
  const middleware = sidebar.middlewareHelper.get();

  sidebar.searchGroups = {
    contacts: createSearchGroup({name: 'SearchAllChatsShort', type: 'contacts', onFound: close, middleware}),
    globalContacts: createSearchGroup({name: 'GlobalSearch', type: 'contacts', onFound: close, middleware}),
    messages: createSearchGroup({name: 'SearchMessages', type: 'messages', middleware}),
    people: createSearchGroup({
      name: false,
      type: 'contacts',
      className: 'search-group-people',
      autonomous: false,
      onFound: close,
      noIcons: true,
      middleware,
      scrollableX: true
    }),
    recent: createSearchGroup({name: 'Recent', type: 'contacts', className: 'search-group-recent', onFound: close, middleware})
  };

  sidebar.searchGroups.messages.createPlaceholder = () => {
    const placeholder = new EmptySearchPlaceholder();
    if(chatTypeMenu.props.selected !== 'all' && !chatTypeMenu.props.hidden) {
      placeholder.feedProps({
        onAllChats: () => {
          chatTypeMenu.props.selected = 'all';
          updateSearchQuery({search: sidebar.inputSearch.value, chatType: 'all'});
        }
      });
    }
    return placeholder;
  };

  const chatTypeMenu = new ChatTypeMenu();
  chatTypeMenu.feedProps({
    onChange: (chatType) => void updateSearchQuery({search: sidebar.inputSearch.value, chatType}),
    selected: 'all'
  });
  sidebar.searchGroups.messages.setNameRight({
    children: chatTypeMenu
  });

  const searchSuper = sidebar.searchSuper = new AppSearchSuper({
    mediaTabs: [{
      inputFilter: 'inputMessagesFilterEmpty',
      name: 'FilterChats',
      type: 'chats'
    }, {
      name: 'ChannelsTab',
      type: 'channels'
    }, {
      name: 'MiniApps.AppsSearch',
      type: 'apps'
    }, {
      name: 'PostsSearch.TabName',
      type: 'posts'
    }, {
      inputFilter: 'inputMessagesFilterPhotoVideo',
      name: 'SharedMediaTab2',
      type: 'media'
    }, {
      inputFilter: 'inputMessagesFilterUrl',
      name: 'SharedLinksTab2',
      type: 'links'
    }, {
      inputFilter: 'inputMessagesFilterDocument',
      name: 'SharedFilesTab2',
      type: 'files'
    }, {
      inputFilter: 'inputMessagesFilterMusic',
      name: 'SharedMusicTab2',
      type: 'music'
    }, {
      inputFilter: 'inputMessagesFilterRoundVoice',
      name: 'SharedVoiceTab2',
      type: 'voice'
    }, {
      name: 'Downloads',
      type: 'downloads'
    }],
    scrollable,
    searchGroups: sidebar.searchGroups,
    asChatList: true,
    hideEmptyTabs: false,
    showSender: true,
    managers: sidebar.managers,
    scrollOffset: 16
  });

  let prevTab;
  let renderDownloadsSearchTab = () => {};
  searchSuper.onChangeTab = (tab) => {
    if(prevTab === 'posts') {
      simulateClickEvent(sidebar.inputSearch.clearBtn);
    }
    prevTab = tab.type;
    searchSuper.searchContext.chatType = 'all';
    if(tab.type === 'posts') {
      searchSuper.globalPostsSearch?.setQuery(sidebar.inputSearch.value);
    } else if(tab.type === 'downloads') {
      renderDownloadsSearchTab();
    }
  };

  const origLoadType = searchSuper.loadType.bind(searchSuper);
  searchSuper.loadType = (options) => {
    if(options?.mediaTab?.type === 'downloads') {
      renderDownloadsSearchTab();
      return Promise.resolve();
    }
    return origLoadType(options);
  };

  const origAfterPerforming = searchSuper.afterPerforming.bind(searchSuper);
  searchSuper.afterPerforming = (length, mediaTab) => {
    if(searchSuper.pendingClearTabs?.delete(mediaTab.type) && !length) {
      mediaTab.itemsTab.replaceChildren();
      if(mediaTab.type === 'chats') {
        searchSuper.searchGroups.messages?.clear();
      } else if(mediaTab.type === 'media') {
        searchSuper.searchGroupMedia?.clear();
      }
    }
    return origAfterPerforming(length, mediaTab);
  };

  sidebar.watchChannelsTabVisibility(searchListenerSetter);
  scrollable.append(searchSuper.container);

  let globalFilters;
  const resetSearch = () => {
    searchSuper.setQuery({
      peerId: ''.toPeerId(),
      folderId: 0
    });
    searchSuper.selectTab(0);
    searchSuper.load(true);
    globalFilters?.sync();
  };
  resetSearch();

  const pickedElements = [];
  let selectedPeerId = ''.toPeerId();
  let selectedCommunityId;
  let selectedMinDate = 0;
  let selectedMaxDate = 0;
  let selectedArchive = false;
  let describingIds = [];

  const openDownloadChat = (item) => {
    if(!item || item.peerId === undefined || item.peerId === null) {
      return false;
    }
    close();
    void appImManager.setInnerPeer({peerId: item.peerId, lastMsgId: item.mid});
    return true;
  };

  const openDownloadItem = async(item) => {
    if(!item) {
      return;
    }
    const nativeApi = getNativeDownloadsApi();
    if(item.filePath && typeof nativeApi?.openFile === 'function') {
      try {
        const res = await nativeApi.openFile(item.filePath);
        if(res?.ok !== false) {
          return;
        }
      } catch{}
    }
    openDownloadChat(item);
  };

  const showDownloadItemInFolder = async(item) => {
    if(!item) {
      return;
    }
    const nativeApi = getNativeDownloadsApi();
    if(item.filePath && typeof nativeApi?.showInFolder === 'function') {
      try {
        const res = await nativeApi.showInFolder(item.filePath);
        if(res?.ok !== false) {
          return;
        }
      } catch{}
    }
    openDownloadChat(item);
  };

  renderDownloadsSearchTab = () => {
    const downloadsTab = searchSuper.mediaTabsMap.get('downloads');
    if(!downloadsTab?.itemsTab) {
      return;
    }
    const query = searchSuper.searchContext?.query ?? sidebar.inputSearch.value ?? '';
    const items = filterSearchDownloads(downloadsRegistry.getSnapshot().items, {
      query,
      peerId: selectedPeerId,
      minDate: selectedMinDate,
      maxDate: selectedMaxDate
    });
    renderSearchDownloadsList({
      container: downloadsTab.itemsTab,
      items,
      onOpen: (item) => void openDownloadItem(item),
      onShowInFolder: (item) => void showDownloadItemInFolder(item),
      onShowInChat: openDownloadChat
    });
    searchSuper.loaded.downloads = true;
    searchSuper.afterPerforming(items.length, downloadsTab);
  };

  const unsubscribeDownloads = downloadsRegistry.subscribe(() => {
    if(sidebar.searchSuper === searchSuper && searchSuper.mediaTab?.type === 'downloads') {
      renderDownloadsSearchTab();
    }
  });

  const describePicked = () => {
    const input = sidebar.inputSearch.input;
    const ids = pickedElements.map((element) => {
      const title = element.querySelector('.selector-user-title');
      if(title) title.id ||= `search-chip-title-${++pickedTitleUid}`;
      return title?.id;
    }).filter(Boolean);
    const describedBy = (input.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter((id) => id && !describingIds.includes(id))
      .concat(describingIds = ids);
    if(describedBy.length) {
      input.setAttribute('aria-describedby', describedBy.join(' '));
    } else {
      input.removeAttribute('aria-describedby');
    }
  };

  const updatePicked = () => {
    describePicked();
    sidebar.inputSearch.container.classList.toggle('is-picked-twice', pickedElements.length === 2);
    sidebar.inputSearch.container.classList.toggle('is-picked', !!pickedElements.length);
    pickedElements.forEach((element, idx) => {
      element.classList.remove('is-first', 'is-last');
      element.classList.add(idx === 0 ? 'is-first' : 'is-last');
    });
    if(pickedElements.some((element) => element.dataset.key !== ARCHIVE_SEARCH_KEY)) {
      pause(0).then(() => chatTypeMenu.props.hidden = true);
    } else {
      chatTypeMenu.props.hidden = false;
    }
    if(pickedElements.length) {
      const pickedRect = pickedElements[pickedElements.length - 1].getBoundingClientRect();
      const inputRect = sidebar.inputSearch.input.getBoundingClientRect();
      sidebar.inputSearch.input.style.setProperty(
        '--paddingLeft',
        (I18n.getIsRTL() ? inputRect.right - pickedRect.left : pickedRect.right - inputRect.left) + 'px'
      );
    } else {
      sidebar.inputSearch.input.style.removeProperty('--paddingLeft');
    }
  };

  const pickEntity = (element) => {
    element.setAttribute('role', 'button');
    const removeLabel = document.createElement('span');
    removeLabel.classList.add('sr-only');
    removeLabel.append(i18n('Search.RemoveFilter'), ' ');
    element.querySelector('.selector-user-title')?.before(removeLabel);
    attachClickEvent(element, () => {
      unselectEntity(element);
    });
    sidebar.inputSearch.input.before(element);
    pickedElements.push(element);
  };

  let helperMiddlewareHelper = sidebar.middlewareHelper.get().create();
  let lastSearchContextKey = '';
  const helper = document.createElement('div');
  helper.classList.add('search-helper', 'hide');
  helper.addEventListener('click', (e) => {
    const target = findUpClassName(e.target, 'selector-user');
    if(!target) {
      return;
    }
    target.classList.remove('selector-user-primary');
    const key = target.dataset.key;
    if(key.indexOf('date_') === 0) {
      const [, minDate, maxDate] = key.split('_');
      selectedMinDate = +minDate;
      selectedMaxDate = +maxDate;
    } else {
      selectedPeerId = key.toPeerId();
      selectedCommunityId = undefined;
    }
    pickEntity(target);
    sidebar.inputSearch.onChange(sidebar.inputSearch.value = '');
    updatePicked();
  });
  searchSuper.nav.parentElement.append(helper);

  const getCommunityByPeerId = (peerId) => {
    const chat = peerId.isAnyChat() ? apiManagerProxy.getChat(peerId.toChatId()) : undefined;
    return isCommunity(chat) ? chat : undefined;
  };

  const renderEntity = (key, title, entityMiddleware = helperMiddlewareHelper.get()) => {
    const peerId = key.isPeerId() ? key.toPeerId() : undefined;
    const community = peerId && getCommunityByPeerId(peerId);
    const isArchive = key === ARCHIVE_SEARCH_KEY;
    const rendered = AppSelectPeers.renderEntity({
      key,
      title: title ?? (isArchive ? i18n('ArchiveSearchFilter') : community?.title),
      middleware: entityMiddleware,
      avatarSize: 30,
      fallbackIcon: 'calendarfilter',
      primary: true
    });
    if(community) {
      void rendered.avatar.render({peerId, peer: community});
    } else if(isArchive) {
      rendered.avatar.set({icon: 'archive_filled', color: 'blue'});
    }
    return rendered.element;
  };

  const unselectEntity = (target) => {
    const key = target.dataset.key;
    if(key.indexOf('date_') === 0) {
      selectedMinDate = selectedMaxDate = 0;
    } else if(key === ARCHIVE_SEARCH_KEY) {
      selectedArchive = false;
    } else {
      selectedPeerId = ''.toPeerId();
      selectedCommunityId = undefined;
    }
    const hadFocus = target.contains(document.activeElement);
    target.middlewareHelper.destroy();
    target.remove();
    indexOfAndSplice(pickedElements, target);
    if(hadFocus) {
      sidebar.inputSearch.input.focus({preventScroll: true});
    }
    setTimeout(() => {
      updatePicked();
      sidebar.inputSearch.onChange(sidebar.inputSearch.value);
    }, 0);
  };

  sidebar.inputSearch.onClear = () => {
    pickedElements.forEach((el) => {
      unselectEntity(el);
    });
    helper.replaceChildren();
    onHelperLength();
  };

  const onHelperLength = (hide = !helper.firstElementChild) => {
    helper.classList.toggle('hide', hide);
    searchSuper.nav.classList.toggle('hide', !hide);
  };

  const appendToHelper = (elements) => {
    helper.append(...elements);
    onHelperLength();
  };

  sidebar.inputSearch.onChange = (value) => {
    if(searchSuper.mediaTab.type !== 'chats') {
      chatTypeMenu.props.selected = 'all';
    }
    updateSearchQuery({search: value, chatType: chatTypeMenu.props.selected});
  };

  sidebar.inputSearch.onEnter = (value) => {
    const trimmed = value.trim();
    if(!trimmed) {
      return;
    }
    const wrapped = wrapUrl(trimmed);
    if(!wrapped.onclick) {
      return;
    }
    sidebar.inputSearch.value = '';
    sidebar.inputSearch.onChange?.('');
    simulateClickEvent(sidebar.backBtn);
    appImManager.openUrl(trimmed);
  };

  const updateSearchQuery = ({search: value, chatType}) => {
    const globalOnlyTabs = ['channels', 'apps', 'posts'];
    const hideGlobalOnlyTabs = !!selectedCommunityId || selectedArchive;
    for(const type of globalOnlyTabs) {
      searchSuper.mediaTabsMap.get(type)?.menuTab.classList.toggle('hide', hideGlobalOnlyTabs);
    }
    if(hideGlobalOnlyTabs && globalOnlyTabs.includes(searchSuper.mediaTab.type)) {
      searchSuper.selectTab(searchSuper.mediaTabs.indexOf(searchSuper.mediaTabsMap.get('chats')), false);
    }
    if(searchSuper.mediaTab.type === 'posts') {
      searchSuper.globalPostsSearch?.setQuery(value);
      return;
    }
    const trimmed = value.trim();
    const contextKey = `${selectedPeerId}:${selectedCommunityId || ''}:${selectedArchive ? 1 : 0}:${selectedMinDate}:${selectedMaxDate}:${chatType || ''}`;
    const shouldImmediateCleanup = !trimmed || contextKey !== lastSearchContextKey;
    lastSearchContextKey = contextKey;
    if(shouldImmediateCleanup) {
      searchSuper.pendingClearTabs?.clear();
      searchSuper.cleanupHTML();
    } else {
      searchSuper.pendingClearTabs = new Set(searchSuper.mediaTabs.map((tab) => tab.type));
    }
    searchSuper.setQuery({
      peerId: selectedPeerId,
      communityId: selectedCommunityId,
      folderId: selectedPeerId || selectedCommunityId ? undefined : (selectedArchive ? FOLDER_ID_ARCHIVE : 0),
      query: value,
      chatType,
      minDate: selectedMinDate,
      maxDate: selectedMaxDate
    });
    searchSuper.load(true);
    globalFilters?.sync();
    if(!trimmed) {
      helperMiddlewareHelper.clean();
      helper.replaceChildren();
      onHelperLength(true);
      return;
    }
    const queryMiddleware = searchSuper.middleware.get();
    const nextHelperMiddlewareHelper = sidebar.middlewareHelper.get().create();
    const nextHelperMiddleware = nextHelperMiddlewareHelper.get();
    const promises = [];
    if(!selectedMinDate) {
      const dates = [];
      fillTipDates(value, dates);
      const elements = dates.map((dateData) => renderEntity('date_' + dateData.minDate + '_' + dateData.maxDate, dateData.title, nextHelperMiddleware));
      promises.push(elements);
    }
    if(!selectedPeerId && !selectedCommunityId && !selectedArchive) {
      const promise = Promise.all([
        sidebar.managers.dialogsStorage.getDialogs({query: value}).then(({dialogs}) => dialogs.map((d) => d.peerId)),
        sidebar.managers.appUsersManager.getContactsPeerIds(value, true)
      ]).then((results) => {
        if(!queryMiddleware()) {
          return [];
        }
        const peerIds = new Set(results[0].concat(results[1]).slice(0, 20));
        return [...peerIds].map((peerId) => renderEntity(peerId, undefined, nextHelperMiddleware));
      });
      promises.push(promise);
    }
    Promise.all(promises).then((arrays) => {
      if(!queryMiddleware()) {
        nextHelperMiddlewareHelper.destroy();
        return;
      }
      helperMiddlewareHelper.destroy();
      helperMiddlewareHelper = nextHelperMiddlewareHelper;
      helper.replaceChildren();
      appendToHelper(flatten(arrays).filter(Boolean));
    });
  };

  searchSuper.tabs.inputMessagesFilterEmpty.addEventListener('mousedown', (e) => {
    const target = findUpTag(e.target, DIALOG_LIST_ELEMENT_TAG);
    if(!target) {
      return;
    }
    const searchGroup = findUpClassName(target, 'search-group');
    if(!searchGroup || searchGroup.classList.contains('search-group-recent') || searchGroup.classList.contains('search-group-people')) {
      return;
    }
    const peerId = target.getAttribute('data-peer-id').toPeerId();
    sidebar.managers.appUsersManager.pushRecentSearch(peerId);
  }, {capture: true});

  let first = true;
  let hideNewBtnMenuTimeout;

  globalFilters = attachGlobalSearchFilters({
    sidebar,
    searchSuper,
    searchContainer,
    getState: () => ({
      mediaTabType: searchSuper.mediaTab?.type || 'chats',
      chatType: chatTypeMenu.props.selected,
      selectedArchive,
      minDate: selectedMinDate,
      maxDate: selectedMaxDate
    }),
    onSelectMediaTab: (tabType) => {
      const targetTab = searchSuper.mediaTabsMap.get(tabType);
      if(targetTab) {
        searchSuper.selectTab(searchSuper.mediaTabs.indexOf(targetTab), false);
      }
    },
    onSelectScope: (scopeId) => {
      if(scopeId === 'archive') {
        selectedArchive = true;
        chatTypeMenu.props.selected = 'all';
      } else {
        selectedArchive = false;
        chatTypeMenu.props.selected = scopeId;
      }
      updateSearchQuery({search: sidebar.inputSearch.value, chatType: chatTypeMenu.props.selected});
    },
    onSelectDate: (minDate, maxDate) => {
      selectedMinDate = minDate;
      selectedMaxDate = maxDate;
      updateSearchQuery({search: sidebar.inputSearch.value, chatType: chatTypeMenu.props.selected});
    },
    onReset: () => {
      selectedArchive = false;
      selectedMinDate = 0;
      selectedMaxDate = 0;
      chatTypeMenu.props.selected = 'all';
      const chatsTab = searchSuper.mediaTabsMap.get('chats');
      if(chatsTab && searchSuper.mediaTab?.type !== 'chats') {
        searchSuper.selectTab(searchSuper.mediaTabs.indexOf(chatsTab), false);
      }
      updateSearchQuery({search: sidebar.inputSearch.value, chatType: 'all'});
    },
    onClose: close
  });

  const cleanup = () => {
    globalFilters.destroy();
    pickedElements.forEach((el) => {
      el.middlewareHelper.destroy();
      el.remove();
    });
    pickedElements.length = 0;
    describePicked();
    sidebar.inputSearch.value = '';
    sidebar.inputSearch.container.classList.remove('is-picked', 'is-picked-twice');
    sidebar.inputSearch.input.style.removeProperty('--paddingLeft');
    sidebar.inputSearch.onChange = undefined;
    sidebar.inputSearch.onClear = undefined;
    searchSuper.destroy();
    unsubscribeDownloads();
    helperMiddlewareHelper.destroy();
    searchContainer.replaceChildren();
    searchListenerSetter.removeAll();
    sidebar.searchInitResult = undefined;
    sidebar.searchSuper = undefined;
    sidebar.inputSearch.input.addEventListener('focus', () => sidebar.initSearch(), {once: true});
  };

  const transition = TransitionSlider({
    content: searchContainer.parentElement,
    type: 'zoom-fade',
    transitionTime: 150,
    listenerSetter: searchListenerSetter,
    onTransitionStart: (id) => {
      searchContainer.parentElement.parentElement.classList.toggle('is-search-active', id === 1);
    },
    onTransitionEnd: (id) => {
      if(hideNewBtnMenuTimeout) {
        clearTimeout(hideNewBtnMenuTimeout);
      }
      if(id === 0 && !first) {
        cleanup();
        hideNewBtnMenuTimeout = window.setTimeout(() => {
          hideNewBtnMenuTimeout = 0;
          sidebar.newBtnMenu.classList.remove('is-hidden');
          sidebar.hasUpdate && sidebar.updateBtn.classList.remove('is-hidden');
        }, 150);
      }
      first = false;
    }
  });
  transition(0);

  const onFocus = () => {
    sidebar.newBtnMenu.classList.add('is-hidden');
    sidebar.updateBtn.classList.add('is-hidden');
    const navigationType = 'global-search';
    if(!IS_MOBILE_SAFARI && !appNavigationController.findItemByType(navigationType)) {
      appNavigationController.pushItem({
        onPop: () => {
          if(sidebar.isAnimatingCollapse) {
            return false;
          }
          close();
        },
        type: navigationType
      });
    }
    transition(1);
    if(!sidebar.buttonsContainer.classList.contains('is-visible')) {
      const triggerIsVisible = sidebar.searchTriggerWhenCollapsed.classList.contains('is-visible');
      sidebar.buttonsContainer.classList.toggle('appear-animated', !triggerIsVisible);
    }
    sidebar.buttonsContainer.classList.add('is-visible');
    sidebar.isSearchActive = true;
    sidebar.onSomethingOpenInsideChange();
  };

  searchListenerSetter.add(sidebar.inputSearch.input)('focus', onFocus);
  onFocus();

  attachClickEvent(sidebar.backBtn, () => {
    appNavigationController.removeByType('global-search');
    transition(0);
    sidebar.buttonsContainer.classList.remove('is-visible');
    sidebar.isSearchActive = false;
    sidebar.onSomethingOpenInsideChange();
    chatTypeMenu.props.selected = 'all';
  }, {listenerSetter: searchListenerSetter});

  sidebar.searchGroups.recent.setNameRight({
    onClick: () => {
      confirmationPopup({
        descriptionLangKey: 'Search.Confirm.ClearHistory',
        button: {
          langKey: 'ClearButton',
          isDanger: true
        }
      }).then(() => {
        return sidebar.managers.appUsersManager.clearRecentSearch().then(() => {
          sidebar.searchGroups.recent.clear();
        });
      });
    },
    children: i18n('ClearRecentSearch')
  });

  const focusInput = () => {
    sidebar.inputSearch.input.focus({preventScroll: true});
  };

  const openWithEntity = (key) => {
    onFocus();
    focusInput();
    sidebar.inputSearch.onChange(sidebar.inputSearch.value = '');
    pickEntity(renderEntity(key));
    sidebar.inputSearch.container.classList.add('is-picked');
    fastRaf(() => {
      updatePicked();
    });
  };

  return sidebar.searchInitResult = {
    open: (focus = true) => {
      onFocus();
      if(focus) {
        focusInput();
      }
    },
    openWithPeerId: (peerId) => {
      selectedCommunityId = getCommunityByPeerId(peerId) ? peerId.toChatId() : undefined;
      selectedPeerId = selectedCommunityId ? ''.toPeerId() : peerId;
      openWithEntity(peerId);
    },
    openWithArchive: () => {
      selectedArchive = true;
      openWithEntity(ARCHIVE_SEARCH_KEY);
    },
    close: () => {
      close();
    }
  };
}
