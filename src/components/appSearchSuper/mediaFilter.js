import appImManager from '@lib/appImManager';
import showDatePickerPopup from '@components/popups/datePicker';
import {toastNew} from '@components/toast';
import {i18n} from '@lib/langPack';
import wrapSticker from '@components/wrappers/sticker';
import {fastRaf} from '@helpers/schedulers';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import {getMediaTypeForProfileTab} from '@components/sharedMediaProfileTab';
import {createFilterPillElement} from '@components/appSearchSuper/fileTypeFilter';
import isBackendOffline from '@helpers/isBackendOffline';
import backend from '@backend';
import {ChatRight, MediaKind, SearchFilterKind} from '@backend/model';

export const MEDIA_FILTER_PILLS = [
  {id: SearchFilterKind.PHOTO_VIDEO, label: 'All', langKey: 'Chart.Tooltip.All'},
  {id: SearchFilterKind.PHOTOS, label: 'Photos', langKey: 'AutoDownloadPhotos', counterKey: 'photos'},
  {id: SearchFilterKind.VIDEO, label: 'Videos', langKey: 'AutoDownloadVideos', counterKey: 'videos'},
  {id: SearchFilterKind.GIF, label: 'GIFs', counterKey: 'gifs'}
];

export function filterSearchSuperMessagesByType(messages, type) {
  if(type === SearchFilterKind.GIF) {
    return messages.filter((message) => {
      if(
        !message ||
        !backend.model.message.isRegular(message) ||
        backend.model.media.kind(message.media) !== MediaKind.DOCUMENT ||
        backend.model.media.selfDestructSeconds(message.media)
      ) {
        return false;
      }
      const doc = message.media.document;
      return doc?.type === 'gif' || backend.model.media.isAnimated(doc);
    });
  }
  return backend.model.message.filterMessages(messages, type);
}

export function updateMediaFilterBarActive(searchSuper, inputFilter) {
  const bar = searchSuper.mediaFilterBar;
  if(!bar) return;
  const activeId = inputFilter || SearchFilterKind.PHOTO_VIDEO;
  for(const pill of Array.from(bar.children)) {
    if(pill.dataset.filterId === 'date') continue;
    const isActive = pill.dataset.filterId === activeId;
    pill.classList.toggle('is-active', isActive);
    pill.setAttribute('aria-pressed', isActive ? 'true' : 'false');
  }
}

export function updateMediaFilterBarCounts(searchSuper, counters = {}) {
  const bar = searchSuper.mediaFilterBar;
  if(!bar) return;
  for(const pill of Array.from(bar.children)) {
    const counterKey = pill.dataset.counterKey;
    if(!counterKey) continue;
    const countEl = pill.querySelector('.search-super-filter-pill-count');
    if(!countEl) continue;
    const value = counters[counterKey];
    if(typeof value === 'number' && value > 0) {
      countEl.textContent = String(value);
      countEl.classList.remove('hide');
    } else {
      countEl.textContent = '';
      countEl.classList.add('hide');
    }
  }
}

const SENT = 'sent';

export function getSearchPage(mediaTab, {inputFilter: filter, offsetId: beforeId, ...query}) {
  return mediaTab.sentOnly ?
    backend.messages.searchSentMedia({query: query.query, filter}) :
    backend.messages.getHistory({...query, filter, beforeId});
}

async function jumpToMediaDate(searchSuper, mediaTab, button) {
  const {peerId} = searchSuper.searchContext;
  const filter = backend.model.input.searchFilter(mediaTab.inputFilter);
  const middleware = searchSuper.middleware.get();
  button.disabled = true;
  try {
    const positions = await backend.messages.getMediaPositions({peerId, filter});
    if(!middleware()) return;
    if(!positions.length) return toastNew({langPackKey: 'NoResults'});
    const maxDate = new Date(positions[0].date * 1000);
    showDatePickerPopup({
      peerId,
      filter,
      initDate: maxDate,
      maxDate,
      minDate: new Date(positions.at(-1).date * 1000),
      onPick: (seconds) => {
        const end = new Date(seconds * 1000);
        end.setHours(23, 59, 59, 999);
        const position = positions.find(({date}) => date * 1000 <= end);
        const item = mediaTab.itemsTab.children[position.offset];
        if(item && +item.dataset.mid === position.messageId) item.scrollIntoView({block: 'center'});
        else appImManager.setInnerPeer({peerId, lastMsgId: position.messageId});
      }
    });
  } catch{
    toastNew({langPackKey: 'Error.AnError'});
  } finally {
    button.disabled = false;
  }
}

export function attachMediaFilterBar(searchSuper, mediaTab) {
  if(!mediaTab?.contentTab) return;
  const bar = document.createElement('div');
  bar.className = 'search-super-filter-bar search-super-media-filter-bar';
  bar.setAttribute('role', 'group');
  bar.dataset.testid = 'search-super-media-filter-bar';
  const pills = [...MEDIA_FILTER_PILLS];
  if(backend.supports('messages.search')) {
    if(searchSuper.asChatList) pills.push({id: SENT, langKey: 'Search.SentMedia'});
    else {
      const jump = createFilterPillElement({id: 'date', langKey: 'JumpToDate'});
      jump.removeAttribute('aria-pressed');
      attachClickEvent(jump, () => jumpToMediaDate(searchSuper, mediaTab, jump), {listenerSetter: searchSuper.listenerSetter});
      bar.append(jump);
    }
  }
  for(const item of pills) {
    const pill = createFilterPillElement({
      id: item.id,
      label: item.label,
      langKey: item.langKey,
      active: item.id === (mediaTab.inputFilter || SearchFilterKind.PHOTO_VIDEO)
    });
    if(item.counterKey) {
      pill.dataset.counterKey = item.counterKey;
      const countSpan = document.createElement('span');
      countSpan.className = 'search-super-filter-pill-count hide';
      pill.append(countSpan);
    }
    attachClickEvent(pill, () => {
      updateMediaFilterBarActive(searchSuper, item.id);
      searchSuper.onMediaFilterChange?.(item.id);
      void searchSuper.setMediaInputFilter(item.id).then((restoredInputFilter) => {
        if(restoredInputFilter) {
          updateMediaFilterBarActive(searchSuper, restoredInputFilter);
          searchSuper.onMediaFilterChange?.(restoredInputFilter);
        }
      });
    }, {listenerSetter: searchSuper.listenerSetter});
    bar.append(pill);
  }
  mediaTab.contentTab.prepend(bar);
  searchSuper.mediaFilterBar = bar;
}

export function extractPhotoVideoCounters(counters) {
  return {
    photos: counters.find((counter) => backend.model.message.searchFilterKind(counter.filter) === SearchFilterKind.PHOTOS)?.count,
    videos: counters.find((counter) => backend.model.message.searchFilterKind(counter.filter) === SearchFilterKind.VIDEO)?.count,
    gifs: counters.find((counter) => backend.model.message.searchFilterKind(counter.filter) === SearchFilterKind.GIF)?.count
  };
}

export async function refreshMediaCounters(searchSuper) {
  const refreshId = ++searchSuper.mediaCountersRefreshId;
  const version = searchSuper.mediaCountersVersion;
  const middleware = searchSuper.middleware.get();
  try {
    const counters = await searchSuper.getSearchCounters([
      backend.model.input.searchFilter(SearchFilterKind.PHOTOS),
      backend.model.input.searchFilter(SearchFilterKind.VIDEO),
      backend.model.input.searchFilter(SearchFilterKind.GIF)
    ], false);
    if(refreshId !== searchSuper.mediaCountersRefreshId ||
      version !== searchSuper.mediaCountersVersion ||
      !middleware()) {
      return;
    }
    searchSuper.setMediaCounters(extractPhotoVideoCounters(counters));
  } catch(err) {
    searchSuper.log.error('refresh media counters error:', err);
  }
}

export async function setMediaInputFilter(searchSuper, selection) {
  const inputFilter = selection === SENT ? SearchFilterKind.PHOTO_VIDEO : selection;
  const changeId = ++searchSuper.mediaFilterChangeId;
  const wasChanging = !!searchSuper.mediaFilterCommittedState;
  if(searchSuper.loadFirstTimePromise) {
    await searchSuper.loadFirstTimePromise;
  }
  await searchSuper.loadPromises.media;
  const mediaTab = searchSuper.mediaTabsMap.get('media');
  if(!mediaTab || changeId !== searchSuper.mediaFilterChangeId) {
    return;
  }
  updateMediaFilterBarActive(searchSuper, selection);
  const committedInputFilter = searchSuper.mediaFilterCommittedInputFilter ??
    (searchSuper.mediaFilterCommittedInputFilter = mediaTab.inputFilter);
  const committed = searchSuper.mediaFilterCommittedState?.selection ?? (mediaTab.sentOnly ? SENT : committedInputFilter);
  if(!wasChanging && committed === selection) {
    return;
  }
  const itemsTab = mediaTab.itemsTab;
  searchSuper.mediaFilterCommittedState ??= {
    selection: committed,
    sentOnly: committed === SENT,
    history: searchSuper.historyStorage[committedInputFilter],
    used: searchSuper.usedFromHistory[committedInputFilter],
    inputFilter: committedInputFilter,
    loaded: searchSuper.loaded.media,
    nextRate: searchSuper.nextRates.media,
    counter: searchSuper.counters.media,
    scroll: mediaTab.scroll
  };
  if(selection === committed || searchSuper.mediaTab !== mediaTab) {
    searchSuper.restoreCommittedMediaFilterState(mediaTab, itemsTab);
    updateMediaFilterBarActive(searchSuper, committed);
    return committed;
  }
  const stagingItemsTab = itemsTab.cloneNode(false);
  searchSuper.mediaFilterStagingItemsTab = stagingItemsTab;
  mediaTab.sentOnly = selection === SENT;
  mediaTab.inputFilter = inputFilter;
  searchSuper.tabs[inputFilter] = stagingItemsTab;
  searchSuper.searchContext.inputFilter = backend.model.input.searchFilter(inputFilter || SearchFilterKind.EMPTY);
  searchSuper.historyStorage[inputFilter] = [];
  searchSuper.usedFromHistory[inputFilter] = -1;
  searchSuper.loaded.media = false;
  searchSuper.nextRates.media = 0;
  delete searchSuper.counters.media;
  mediaTab.scroll = undefined;
  let loadResult;
  try {
    loadResult = await searchSuper.load(true);
  } catch(err) {
    searchSuper.log.error('media filter load error:', err);
  }
  if(changeId !== searchSuper.mediaFilterChangeId) {
    searchSuper.discardMediaFilterStagingItemsTab(stagingItemsTab);
    return;
  }
  if(!Array.isArray(loadResult) || typeof loadResult[0] !== 'number') {
    searchSuper.discardMediaFilterStagingItemsTab(stagingItemsTab);
    searchSuper.restoreCommittedMediaFilterState(mediaTab, itemsTab);
    updateMediaFilterBarActive(searchSuper, committed);
    return committed;
  }
  await new Promise((resolve) => fastRaf(() => {
    if(changeId !== searchSuper.mediaFilterChangeId) {
      searchSuper.discardMediaFilterStagingItemsTab(stagingItemsTab);
      resolve();
      return;
    }
    searchSuper.removeFromLazyLoadQueue(itemsTab);
    const list = searchSuper.mediaFilterStagingList;
    searchSuper.mediaFilterStagingList = undefined;
    searchSuper.searchGroupMedia.clear();
    if(list?.childElementCount) {
      searchSuper.searchGroupMedia.list.append(list);
      searchSuper.searchGroupMedia.setActive();
    }
    itemsTab.replaceChildren(...Array.from(stagingItemsTab.children));
    searchSuper.tabs[inputFilter] = itemsTab;
    searchSuper.mediaFilterCommittedInputFilter = inputFilter;
    searchSuper.mediaFilterCommittedState = undefined;
    const parent = mediaTab.contentTab.parentElement;
    Array.from(parent.children).slice(1).forEach((element) => element.remove());
    if(!itemsTab.childElementCount && !searchSuper.searchGroupMedia.list.childElementCount) {
      parent.append(searchSuper.createNothingFoundElement());
    }
    if(searchSuper.mediaTab === mediaTab) {
      searchSuper.scrollToStart();
    }
    searchSuper.lazyLoadQueue.refresh();
    searchSuper.mediaFilterStagingItemsTab = undefined;
    resolve();
  }));
}

export async function loadFirstTime(searchSuper) {
  const middleware = searchSuper.middleware.get();
  const {peerId} = searchSuper.searchContext;
  if(!searchSuper.hideEmptyTabs) {
    return;
  }
  const mediaTabs = searchSuper.mediaTabs.filter((mediaTab) => mediaTab.inputFilter && mediaTab.inputFilter !== SearchFilterKind.EMPTY);
  const filterTypes = new Set(mediaTabs.map((mediaTab) => mediaTab.inputFilter));
  if(searchSuper.mediaTabsMap.has('media')) {
    filterTypes.add(SearchFilterKind.PHOTOS);
    filterTypes.add(SearchFilterKind.VIDEO);
    filterTypes.add(SearchFilterKind.GIF);
  }
  const filters = Array.from(filterTypes, (inputFilter) => backend.model.input.searchFilter(inputFilter));
  const offline = await isBackendOffline();
  const [
    counters,
    canViewSavedDialogs,
    canViewSaved,
    canViewMembers,
    canViewGroups,
    canViewStories,
    canViewSimilar,
    canViewGifts,
    profileTabsData,
    maybePinnedGifts
  ] = await Promise.all([
    searchSuper.getSearchCounters(filters).catch(() => filters.map((filter) => backend.model.input.searchCounter(filter, 0))),
    searchSuper.canViewSavedDialogs(),
    searchSuper.canViewSaved(),
    searchSuper.canViewMembers(),
    searchSuper.canViewGroups(),
    searchSuper.canViewStories(),
    searchSuper.canViewSimilar(),
    searchSuper.canViewGifts(),
    searchSuper.getProfileTabsData().catch(() => ({})),
    (!offline && peerId === backend.session.peekMyId()) ? backend.payments.getPinnedGifts(peerId).catch(() => undefined) : undefined
  ]);
  if(!middleware()) {
    return;
  }
  if(searchSuper.loadMutex) {
    await searchSuper.loadMutex;
    if(!middleware()) {
      return;
    }
  }
  const mediaSubCounters = extractPhotoVideoCounters(counters);
  if(searchSuper.mediaTabsMap.has('media')) {
    searchSuper.setMediaCounters(mediaSubCounters);
  }
  let firstMediaTab;
  let count = 0;
  const messageModel = backend.model.message;
  mediaTabs.forEach((mediaTab) => {
    const counter = counters.find((c) => messageModel.searchFilterKind(c.filter) === mediaTab.inputFilter);
    const effectiveCount = mediaTab.type === 'media' ? ((counter?.count || 0) || (mediaSubCounters.gifs || 0)) : (counter?.count || 0);
    mediaTab.menuTab.classList.toggle('hide', !effectiveCount);
    mediaTab.menuTab.classList.remove('active');
    searchSuper.setCounter(mediaTab.type, counter?.count || 0);
    if(effectiveCount) {
      firstMediaTab ??= mediaTab;
      ++count;
    }
  });

  const savedDialogsTab = searchSuper.mediaTabsMap.get('savedDialogs');
  const savedTab = searchSuper.mediaTabsMap.get('saved');
  const membersTab = searchSuper.mediaTabsMap.get('members');
  const storiesTab = searchSuper.mediaTabsMap.get('stories');
  const groupsTab = searchSuper.mediaTabsMap.get('groups');
  const similarTab = searchSuper.mediaTabsMap.get('similar');
  const giftsTab = searchSuper.mediaTabsMap.get('gifts');
  const giftsCount = profileTabsData.giftsCount ?? 0;
  const showGiftsTab = canViewGifts && giftsCount !== 0;

  [
    [savedDialogsTab, canViewSavedDialogs],
    [savedTab, canViewSaved],
    [storiesTab, canViewStories],
    [membersTab, canViewMembers],
    [groupsTab, canViewGroups],
    [similarTab, canViewSimilar],
    [giftsTab, showGiftsTab]
  ].forEach(([tab, value]) => {
    if(!tab) {
      return;
    }
    tab.menuTab.classList.toggle('hide', !value);
    if(value) {
      ++count;
    }
  });

  searchSuper.setCounter('gifts', giftsCount);
  if(canViewStories) {
    firstMediaTab = storiesTab;
    const newTitle = i18n(peerId.isUser() ? 'Stories' : 'ProfileStories');
    storiesTab.menuTabName.replaceWith(storiesTab.menuTabName = newTitle);
  }
  if(canViewMembers) {
    firstMediaTab = membersTab;
  }
  if(canViewSavedDialogs) {
    firstMediaTab = savedDialogsTab;
  }
  if(showGiftsTab && !firstMediaTab) {
    firstMediaTab = giftsTab;
  }
  if(canViewGroups && !firstMediaTab) {
    firstMediaTab = groupsTab;
  }
  if(canViewSimilar && !firstMediaTab) {
    firstMediaTab = similarTab;
  }
  if(canViewSaved && !firstMediaTab) {
    firstMediaTab = savedTab;
  }
  if(maybePinnedGifts) {
    searchSuper.setPinnedGifts(maybePinnedGifts);
  }
  const mainMediaTabType = getMediaTypeForProfileTab(profileTabsData.mainTab);
  searchSuper.setMainMediaTab(mainMediaTabType);
  const mainMediaTab = searchSuper.mediaTabs.find((mediaTab) => mediaTab.type === mainMediaTabType);
  if(mainMediaTab && !mainMediaTab.menuTab.classList.contains('hide')) {
    firstMediaTab = mainMediaTab;
  }
  searchSuper.toggleContainerHidden(!firstMediaTab);
  if(firstMediaTab) {
    searchSuper.skipScroll = true;
    searchSuper.selectTab(searchSuper.mediaTabs.indexOf(firstMediaTab), false);
    const isSingle = count <= 1;
    searchSuper.navScrollableContainer.classList.toggle('is-single', isSingle);
    searchSuper.menuGradient.classList.toggle('hide', isSingle);
  }
}

export function setPinnedGifts(searchSuper, gifts) {
  const giftsTab = searchSuper.mediaTabsMap.get('gifts');
  const menuTabName = giftsTab?.menuTabName;
  if(!menuTabName) {
    return;
  }
  const middleware = searchSuper.middleware.get();
  menuTabName.classList.add('search-super-pinned-gifts-wrap');
  Promise.all(gifts.slice(0, 3).map(async(gift) => {
    const div = document.createElement('div');
    await wrapSticker({
      div,
      static: true,
      doc: gift.sticker,
      middleware,
      width: 18,
      height: 18
    }).then(({render}) => render);
    return div;
  })).then((giftElements) => {
    if(!middleware()) {
      return;
    }
    let wrap = menuTabName.querySelector('.search-super-pinned-gifts');
    if(giftElements.length === 0) {
      wrap?.remove();
      return;
    }
    if(!wrap) {
      wrap = document.createElement('div');
      wrap.className = 'search-super-pinned-gifts';
      menuTabName.append(wrap);
    }
    wrap.replaceChildren(...giftElements);
  });
}

export async function canViewSavedDialogs(searchSuper) {
  if(searchSuper.searchContext.peerId !== backend.session.peekMyId() ||
    searchSuper.searchContext.threadId ||
    !searchSuper.mediaTabsMap.has('savedDialogs')) {
    return false;
  }
  try {
    await backend.dialogs.list({folderId: backend.session.peekMyId()});
    return true;
  } catch{
    return false;
  }
}

export function canViewSaved(searchSuper) {
  const {peerId, threadId} = searchSuper.searchContext;
  if(threadId || backend.session.peekMyId() === peerId) {
    return false;
  }
  return backend.messages.getHistory({
    peerId: backend.session.peekMyId(),
    threadId: searchSuper.searchContext.peerId,
    limit: 50
  }).then((historyResult) => !!historyResult.count).catch(() => false);
}

export function canViewMembers(searchSuper) {
  const {peerId} = searchSuper.searchContext;
  if(!backend.supports('chats.groups') || !peerId.isAnyChat() || !searchSuper.mediaTabsMap.has('members')) {
    return Promise.resolve(false);
  }
  return backend.peers.get(peerId).then((chat) =>
    !backend.model.peer.isBroadcastChannel(chat) &&
    backend.model.peer.hasRights(chat, ChatRight.VIEW_PARTICIPANTS) &&
    (!searchSuper.searchContext.threadId || !backend.model.peer.isForum(chat))
  );
}

export async function canViewGroups(searchSuper) {
  const {peerId} = searchSuper.searchContext;
  if(!peerId.isUser() || !searchSuper.mediaTabsMap.has('groups')) {
    return false;
  }
  const userFull = await backend.profile.getFull({peerId});
  return !!backend.model.peer.commonChatsCount(userFull);
}

export async function canViewStories(searchSuper) {
  const {peerId, threadId} = searchSuper.searchContext;
  if(!searchSuper.mediaTabsMap.has('stories') || threadId || peerId === backend.session.peekMyId()) {
    return false;
  }
  if(peerId.isUser()) {
    if(await isBackendOffline()) {
      return false;
    }
    const promise = searchSuper.storiesArchive ?
      backend.stories.getStoriesArchive({peerId, limit: 1}) :
      backend.stories.getPinnedStories({peerId, limit: 1});
    return promise.then(({count}) => !!count).catch(() => false);
  }
  const chatFull = await backend.profile.getFull({peerId});
  return backend.model.peer.hasStoriesPinnedAvailable(chatFull);
}

export async function canViewSimilar(searchSuper) {
  const {peerId} = searchSuper.searchContext;
  if(peerId.isUser() || await isBackendOffline()) {
    return false;
  }
  try {
    const messagesChats = await backend.channels.getRecommendations(peerId);
    return !!messagesChats.chats.length;
  } catch{
    return false;
  }
}

export async function getProfileTabsData(searchSuper) {
  const {peerId, threadId} = searchSuper.searchContext;
  if(threadId) {
    return {};
  }
  const profile = await backend.profile.getFull({peerId});
  return {
    giftsCount: backend.model.peer.giftsCount(profile) ?? 0,
    mainTab: searchSuper.useMainProfileTab ? backend.model.peer.mainProfileTab(profile) : undefined
  };
}
