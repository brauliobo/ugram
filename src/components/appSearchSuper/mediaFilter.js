import rootScope from '@lib/rootScope';
import {i18n} from '@lib/langPack';
import wrapSticker from '@components/wrappers/sticker';
import {fastRaf} from '@helpers/schedulers';
import {getMediaTypeForProfileTab} from '@components/sharedMediaProfileTab';
import {isManagersOffline} from '@/ugram/storage/offlineSearch';

export function extractPhotoVideoCounters(counters) {
  return {
    photos: counters.find((counter) => counter.filter._ === 'inputMessagesFilterPhotos')?.count,
    videos: counters.find((counter) => counter.filter._ === 'inputMessagesFilterVideo')?.count
  };
}

export async function refreshMediaCounters(searchSuper) {
  const refreshId = ++searchSuper.mediaCountersRefreshId;
  const version = searchSuper.mediaCountersVersion;
  const middleware = searchSuper.middleware.get();
  try {
    const counters = await searchSuper.getSearchCounters([
      {_: 'inputMessagesFilterPhotos'},
      {_: 'inputMessagesFilterVideo'}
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

export async function setMediaInputFilter(searchSuper, inputFilter) {
  const changeId = ++searchSuper.mediaFilterChangeId;
  const wasChanging = !!searchSuper.mediaFilterCommittedState;
  await searchSuper.loadPromises.media;
  const mediaTab = searchSuper.mediaTabsMap.get('media');
  if(!mediaTab || changeId !== searchSuper.mediaFilterChangeId) {
    return;
  }
  const committedInputFilter = searchSuper.mediaFilterCommittedInputFilter ??
    (searchSuper.mediaFilterCommittedInputFilter = mediaTab.inputFilter);
  if(!wasChanging && committedInputFilter === inputFilter) {
    return;
  }
  const itemsTab = mediaTab.itemsTab;
  searchSuper.mediaFilterCommittedState ??= {
    inputFilter: committedInputFilter,
    loaded: searchSuper.loaded.media,
    nextRate: searchSuper.nextRates.media,
    counter: searchSuper.counters.media,
    scroll: mediaTab.scroll
  };
  if(inputFilter === committedInputFilter || searchSuper.mediaTab !== mediaTab) {
    searchSuper.restoreCommittedMediaFilterState(mediaTab, itemsTab);
    return committedInputFilter;
  }
  const stagingItemsTab = itemsTab.cloneNode(false);
  searchSuper.mediaFilterStagingItemsTab = stagingItemsTab;
  mediaTab.inputFilter = inputFilter;
  searchSuper.tabs[inputFilter] = stagingItemsTab;
  searchSuper.searchContext.inputFilter = {_: inputFilter};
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
    return committedInputFilter;
  }
  await new Promise((resolve) => fastRaf(() => {
    if(changeId !== searchSuper.mediaFilterChangeId) {
      searchSuper.discardMediaFilterStagingItemsTab(stagingItemsTab);
      resolve();
      return;
    }
    searchSuper.removeFromLazyLoadQueue(itemsTab);
    itemsTab.replaceChildren(...Array.from(stagingItemsTab.children));
    searchSuper.tabs[inputFilter] = itemsTab;
    searchSuper.mediaFilterCommittedInputFilter = inputFilter;
    searchSuper.mediaFilterCommittedState = undefined;
    const parent = mediaTab.contentTab.parentElement;
    Array.from(parent.children).slice(1).forEach((element) => element.remove());
    if(!itemsTab.childElementCount) {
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
  const mediaTabs = searchSuper.mediaTabs.filter((mediaTab) => mediaTab.inputFilter && mediaTab.inputFilter !== 'inputMessagesFilterEmpty');
  const filterTypes = new Set(mediaTabs.map((mediaTab) => mediaTab.inputFilter));
  if(searchSuper.mediaTabsMap.has('media')) {
    filterTypes.add('inputMessagesFilterPhotos');
    filterTypes.add('inputMessagesFilterVideo');
  }
  const filters = Array.from(filterTypes, (inputFilter) => ({_: inputFilter}));
  const offline = await isManagersOffline(searchSuper.managers);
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
    searchSuper.getSearchCounters(filters).catch(() => filters.map((filter) => ({_: 'messages.searchCounter', pFlags: {}, filter, count: 0}))),
    searchSuper.canViewSavedDialogs(),
    searchSuper.canViewSaved(),
    searchSuper.canViewMembers(),
    searchSuper.canViewGroups(),
    searchSuper.canViewStories(),
    searchSuper.canViewSimilar(),
    searchSuper.canViewGifts(),
    searchSuper.getProfileTabsData().catch(() => ({})),
    (!offline && peerId === rootScope.myId) ? searchSuper.managers.appGiftsManager.getPinnedGifts(peerId).catch(() => undefined) : undefined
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
  if(searchSuper.mediaTabsMap.has('media')) {
    searchSuper.setMediaCounters(extractPhotoVideoCounters(counters));
  }
  let firstMediaTab;
  let count = 0;
  mediaTabs.forEach((mediaTab) => {
    const counter = counters.find((c) => c.filter._ === mediaTab.inputFilter);
    mediaTab.menuTab.classList.toggle('hide', !counter.count);
    mediaTab.menuTab.classList.remove('active');
    searchSuper.setCounter(mediaTab.type, counter.count);
    if(counter.count) {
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
  menuTabName.classList.add('search-super-pinned-gifts-wrap');
  Promise.all(gifts.slice(0, 3).map(async(gift) => {
    const div = document.createElement('div');
    await wrapSticker({
      div,
      static: true,
      doc: gift.sticker,
      middleware: searchSuper.middleware.get(),
      width: 18,
      height: 18
    }).then(({render}) => render);
    return div;
  })).then((giftElements) => {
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
  if(searchSuper.searchContext.peerId !== rootScope.myId ||
    searchSuper.searchContext.threadId ||
    !searchSuper.mediaTabsMap.has('savedDialogs')) {
    return false;
  }
  try {
    await searchSuper.managers.dialogsStorage.getDialogs({filterId: rootScope.myId});
    return true;
  } catch{
    return false;
  }
}

export function canViewSaved(searchSuper) {
  const {peerId, threadId} = searchSuper.searchContext;
  if(threadId || rootScope.myId === peerId) {
    return false;
  }
  return searchSuper.managers.appMessagesManager.getHistory({
    peerId: rootScope.myId,
    threadId: searchSuper.searchContext.peerId,
    limit: 50
  }).then((historyResult) => !!historyResult.count).catch(() => false);
}

export function canViewMembers(searchSuper) {
  const {peerId} = searchSuper.searchContext;
  if(!peerId.isAnyChat() || !searchSuper.mediaTabsMap.has('members')) {
    return Promise.resolve(false);
  }
  const chatId = peerId.toChatId();
  return Promise.all([
    searchSuper.managers.appChatsManager.isBroadcast(chatId),
    searchSuper.managers.appChatsManager.hasRights(chatId, 'view_participants'),
    searchSuper.managers.appChatsManager.isForum(chatId)
  ]).then(([isBroadcast, hasRights, isForum]) => {
    return !isBroadcast && hasRights && (!searchSuper.searchContext.threadId || !isForum);
  });
}

export async function canViewGroups(searchSuper) {
  const {peerId} = searchSuper.searchContext;
  if(!peerId.isUser() || !searchSuper.mediaTabsMap.has('groups')) {
    return false;
  }
  const userFull = await searchSuper.managers.appProfileManager.getProfile(peerId.toUserId());
  return !!userFull.common_chats_count;
}

export async function canViewStories(searchSuper) {
  const {peerId, threadId} = searchSuper.searchContext;
  if(!searchSuper.mediaTabsMap.has('stories') || threadId || peerId === rootScope.myId) {
    return false;
  }
  if(peerId.isUser()) {
    if(await isManagersOffline(searchSuper.managers)) {
      return false;
    }
    const promise = searchSuper.storiesArchive ?
      searchSuper.managers.appStoriesManager.getStoriesArchive(peerId, 1) :
      searchSuper.managers.appStoriesManager.getPinnedStories(peerId, 1);
    return promise.then(({count}) => !!count).catch(() => false);
  }
  const chatFull = await searchSuper.managers.appProfileManager.getChatFull(peerId.toChatId());
  return !!chatFull.pFlags.stories_pinned_available;
}

export async function canViewSimilar(searchSuper) {
  const {peerId} = searchSuper.searchContext;
  if(peerId.isUser() || await isManagersOffline(searchSuper.managers)) {
    return false;
  }
  try {
    const messagesChats = await searchSuper.managers.appChatsManager.getChannelRecommendations(peerId.toChatId());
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
  const profile = await searchSuper.managers.appProfileManager.getProfileByPeerId(peerId);
  return {
    giftsCount: profile.stargifts_count ?? 0,
    mainTab: searchSuper.useMainProfileTab ? profile.main_tab : undefined
  };
}
