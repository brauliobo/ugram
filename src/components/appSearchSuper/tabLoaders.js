import {DIALOG_LIST_ROW_HEIGHT} from '@components/autonomousDialogList/constants';
import {getOverlayRoot} from '@helpers/appWindow';
import appDialogsManager, {DIALOG_LIST_ELEMENT_TAG} from '@lib/appDialogsManager';
import rootScope from '@lib/rootScope';
import {createSearchGroup} from '@components/searchGroup';
import {i18n, join} from '@lib/langPack';
import findUpClassName from '@helpers/dom/findUpClassName';
import {getMiddleware} from '@helpers/middleware';
import SortedUserList from '@components/sortedUserList';
import findUpTag from '@helpers/dom/findUpTag';
import appSidebarRight from '@components/sidebarRight';
import mediaSizes from '@helpers/mediaSizes';
import appImManager from '@lib/appImManager';
import {formatPhoneNumber} from '@helpers/formatPhoneNumber';
import {attachClickEvent} from '@helpers/dom/clickEvent';
import getChatMembersString from '@components/wrappers/getChatMembersString';
import getUserStatusString from '@components/wrappers/getUserStatusString';
import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import apiManagerProxy from '@lib/apiManagerProxy';
import filterAsync from '@helpers/array/filterAsync';
import {getSponsoredMessageButtons} from '@components/chat/contextMenu';
import getParticipantRank from '@appManagers/utils/chats/getParticipantRank';
import {FOLDER_ID_ARCHIVE} from '@appManagers/constants';
import createParticipantContextMenu from '@helpers/dom/createParticipantContextMenu';
import deferredPromise from '@helpers/cancellablePromise';
import {StoriesProfileList} from '@components/stories/profileList';
import Button from '@components/button';
import anchorCallback from '@helpers/dom/anchorCallback';
import PopupPremium from '@components/popups/premium';
import numberThousandSplitter from '@helpers/number/numberThousandSplitter';
import {ALL_COLLECTIONS_ID} from '@components/stargifts/profileStore';
import SortedDialogList from '@components/sortedDialogList';
import Icon from '@components/icon';
import {showAdReport} from '@components/popups/reportAd';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import {StarGiftsProfileTab} from '@components/stargifts/profileList';
import {getAppState} from '@stores/appStateSource';
import {AutonomousSavedDialogList} from '@components/autonomousDialogList/savedDialogs';
import {wrapGlobalPostsSearch} from '@components/sidebarLeft/globalPostsSearch';
import createTopPeersList from '@components/topPeersList';
import {isManagersOffline} from '@/ugram/storage/offlineSearch';

export function loadChats(searchSuper) {
  const renderedPeerIds = new Set();
  const middleware = searchSuper.middleware.get();
  for(const i in searchSuper.searchGroups) {
    const group = searchSuper.searchGroups[i];
    group.clear();
    searchSuper.tabs.inputMessagesFilterEmpty.append(group.container);
  }
  const query = searchSuper.searchContext.query;
  const isArchive = searchSuper.searchContext.folderId === FOLDER_ID_ARCHIVE;
  if(query && !searchSuper.searchContext.peerId && !searchSuper.searchContext.communityId) {
    const addDialogSubtitle = async(dom, peerId) => {
      const peer = await searchSuper.managers.appPeersManager.getPeer(peerId);
      if(peerId === rootScope.myId) {
        dom.lastMessageSpan.append(i18n('Presence.YourChat'));
        return;
      }
      let username = await searchSuper.managers.appPeersManager.getPeerUsername(peerId);
      if(!username) {
        const user = await searchSuper.managers.appUsersManager.getUser(peerId);
        if(user?.phone) {
          username = '+' + formatPhoneNumber(user.phone).formatted;
        }
      } else {
        username = '@' + username;
      }
      const toJoin = [username];
      if(peer.participants_count || peer.participants) {
        toJoin.push(await getChatMembersString(peerId.toChatId()));
      }
      dom.lastMessageSpan.append(...join(toJoin.filter(Boolean), false));
    };

    const setResults = (results, group) => {
      results.map((peerId) => {
        if(renderedPeerIds.has(peerId)) {
          return;
        }
        renderedPeerIds.add(peerId);
        const {dom} = appDialogsManager.addDialogNew({
          peerId,
          container: group.list,
          avatarSize: 'abitbigger',
          autonomous: group.autonomous,
          wrapOptions: {middleware},
          withStories: true
        });
        return {dom, peerId};
      }).filter(Boolean).forEach(({dom, peerId}) => {
        void addDialogSubtitle(dom, peerId);
      });
      group.toggle();
    };

    const onLoad = (arg) => middleware() ? arg : undefined;
    if(isArchive) {
      return searchSuper.managers.dialogsStorage.searchFolderDialogs(query, FOLDER_ID_ARCHIVE)
        .then(onLoad)
        .then((peerIds) => {
          if(peerIds) {
            setResults(peerIds, searchSuper.searchGroups.contacts);
          }
        });
    }
    const offlinePromise = isManagersOffline(searchSuper.managers);
    return Promise.all([
      searchSuper.managers.appUsersManager.getContactsPeerIds(query, true, undefined, 10)
        .then(onLoad)
        .then((contacts) => {
          if(contacts) {
            setResults(contacts, searchSuper.searchGroups.contacts);
          }
        })
        .catch(() => undefined),
      offlinePromise.then((offline) => offline ? undefined : searchSuper.managers.appChatsManager.getSponsoredPeers(query))
        .then(onLoad)
        .then((peers) => {
          if(!peers?.length) {
            return;
          }
          for(const peer of peers.reverse()) {
            const {dom} = appDialogsManager.addDialogNew({
              peerId: peer.peer,
              container: searchSuper.searchGroups.globalContacts.list,
              append: false,
              avatarSize: 'abitbigger',
              autonomous: searchSuper.searchGroups.globalContacts.autonomous,
              wrapOptions: {middleware}
            });
            dom.containerEl.dataset.sponsored = 'true';
            const chip = ButtonMenuToggle({
              listenerSetter: searchSuper.listenerSetter,
              appendTo: getOverlayRoot(),
              buttons: getSponsoredMessageButtons({
                message: peer,
                handleReportAd: () => {
                  showAdReport(peer);
                }
              }),
              onOpen: (e, element) => {
                const rect = chip.getBoundingClientRect();
                const bodyRect = getOverlayRoot().getBoundingClientRect();
                element.style.right = `${bodyRect.width - (rect.left + rect.width)}px`;
                element.style.top = `${rect.top + rect.height + 8}px`;
              },
              direction: 'bottom-left'
            });
            chip.classList.add('sponsored-peer-chip');
            chip.replaceChildren(i18n('SponsoredMessageAd'), Icon('more'));
            dom.lastTimeSpan.appendChild(chip);
            void addDialogSubtitle(dom, peer.peer);
          }
        })
        .catch(() => undefined),
      offlinePromise.then((offline) => offline ? undefined : searchSuper.managers.appUsersManager.searchContacts(query, 20))
        .then(onLoad)
        .then((contacts) => {
          if(contacts) {
            setResults(contacts.my_results, searchSuper.searchGroups.contacts);
            setResults(contacts.results, searchSuper.searchGroups.globalContacts);
            searchSuper.searchGroups.globalContacts.container.classList.add('is-short');
            if(searchSuper.searchGroups.globalContacts.nameEl.lastElementChild !== searchSuper.searchGroups.globalContacts.nameEl.firstElementChild) {
              searchSuper.searchGroups.globalContacts.nameEl.lastElementChild.remove();
            }
            if(searchSuper.searchGroups.globalContacts.list.childElementCount > 3) {
              searchSuper.searchGroups.globalContacts.needShowMoreButton('is-short');
            }
          }
        })
        .catch(() => undefined),
      searchSuper.managers.dialogsStorage.getDialogs({query, offsetIndex: 0, limit: 20, filterId: 0})
        .then(onLoad)
        .then((value) => {
          if(value) {
            setResults(value.dialogs.map((d) => d.peerId), searchSuper.searchGroups.contacts);
          }
        })
        .catch(() => undefined)
    ]);
  }
  if(!searchSuper.searchContext.peerId && !searchSuper.searchContext.communityId && !searchSuper.searchContext.minDate && !isArchive) {
    const appState = getAppState();
    const renderRecentSearch = (setActive = true) => {
      if(!middleware()) {
        return;
      }
      searchSuper.searchGroups.recent.list.replaceChildren();
      const elements = [];
      for(const peerId of appState.recentSearch || []) {
        const middlewareHelper = middleware.create();
        const {dom} = appDialogsManager.addDialogNew({
          peerId,
          container: false,
          meAsSaved: true,
          avatarSize: 'abitbigger',
          autonomous: true,
          wrapOptions: {middleware: middlewareHelper.get()},
          withStories: true
        });
        elements.push(dom.containerEl);
        void (async() => {
          dom.lastMessageSpan.append(await (peerId.isUser() ?
            Promise.resolve(getUserStatusString(await searchSuper.managers.appUsersManager.getUser(peerId.toUserId()))) :
            getChatMembersString(peerId.toChatId())));
        })();
      }
      searchSuper.searchGroups.recent.list.replaceChildren(...elements);
      if(!elements.length) {
        searchSuper.searchGroups.recent.clear();
      } else if(setActive) {
        searchSuper.searchGroups.recent.setActive();
      }
    };
    return Promise.all([
      createTopPeersList({
        middleware,
        onFound: close,
        group: searchSuper.searchGroups.people,
        modifyPeers: (peers) => {
          peers = peers.slice(0, 15);
          const idx = peers.findIndex((peer) => peer.id === rootScope.myId);
          if(idx !== -1) {
            peers = peers.slice();
            peers.splice(idx, 1);
          }
          return peers;
        }
      }).promise,
      renderRecentSearch()
    ]);
  }
  return Promise.resolve();
}

export async function loadMembers(searchSuper, {mediaTab}) {
  const chatId = mediaTab.type === 'members' ? searchSuper.searchContext.peerId.toChatId() : undefined;
  const userId = mediaTab.type === 'groups' ? searchSuper.searchContext.peerId.toUserId() : undefined;
  const middleware = searchSuper.middleware.get();

  const renderParticipants = async(participants) => {
    if(searchSuper.loadMutex) {
      await searchSuper.loadMutex;
      if(!middleware()) {
        return;
      }
    }
    let membersList = searchSuper.membersList;
    let membersParticipantMap = searchSuper.membersParticipantMap;
    let membersMiddlewareHelper = searchSuper.membersMiddlewareHelper;
    if(!membersList) {
      membersParticipantMap = searchSuper.membersParticipantMap = new Map();
      membersMiddlewareHelper = searchSuper.membersMiddlewareHelper = getMiddleware();
      membersList = searchSuper.membersList = new SortedUserList({
        lazyLoadQueue: searchSuper.lazyLoadQueue,
        rippleEnabled: false,
        managers: searchSuper.managers,
        middleware
      });
      attachClickEvent(membersList.list, (e) => {
        if(findUpClassName(e.target, 'has-stories')) {
          return;
        }
        const li = findUpTag(e.target, DIALOG_LIST_ELEMENT_TAG);
        if(!li) {
          return;
        }
        const peerId = li.dataset.peerId.toPeerId();
        let promise = Promise.resolve();
        if(searchSuper.slider === appSidebarRight && mediaSizes.isMobile) {
          promise = searchSuper.slider.toggleSidebar(false);
        }
        promise.then(() => {
          appImManager.setInnerPeer({peerId});
        });
      });
      mediaTab.itemsTab.append(membersList.list);
      searchSuper.afterPerforming(1, mediaTab);
      if(chatId) {
        const listMiddleware = membersMiddlewareHelper.get();
        createParticipantContextMenu({
          chatId,
          listenTo: membersList.list,
          participants: searchSuper.membersParticipantMap,
          slider: searchSuper.slider,
          middleware: listMiddleware
        });
        const deleteByPeerId = (peerId) => {
          membersList.ranks.delete(peerId);
          membersList.delete(peerId);
          membersParticipantMap.delete(peerId);
          searchSuper.setCounter(mediaTab.type, searchSuper.counters[mediaTab.type] - 1);
        };
        const renderParticipant = (participant) => {
          void renderParticipants([participant]);
          searchSuper.setCounter(mediaTab.type, searchSuper.counters[mediaTab.type] + 1);
        };
        if(apiManagerProxy.getChat(chatId)._ === 'chat') {
          const onChatFullUpdate = async(_chatId) => {
            if(chatId !== _chatId) {
              return;
            }
            const chatFull = await searchSuper.managers.appProfileManager.getChatFull(chatId);
            if(!listMiddleware()) {
              return;
            }
            const participantsList = chatFull?.participants?.participants || [];
            const processedPeerIds = new Set();
            const toRender = [];
            for(const participant of participantsList) {
              const peerId = participant.user_id.toPeerId(false);
              processedPeerIds.add(peerId);
              const existing = membersParticipantMap.get(peerId);
              if(
                !existing ||
                existing._ !== participant._ ||
                existing.date !== participant.date ||
                getParticipantRank(existing) !== getParticipantRank(participant)
              ) {
                toRender.push(participant);
              }
            }
            membersParticipantMap.forEach((participant, peerId) => {
              if(!processedPeerIds.has(peerId)) {
                deleteByPeerId(peerId);
              }
            });
            if(toRender.length) {
              void renderParticipants(toRender);
            }
            searchSuper.setCounter(mediaTab.type, participantsList.length);
          };
          rootScope.addEventListener('chat_full_update', onChatFullUpdate);
          listMiddleware.onClean(() => {
            rootScope.removeEventListener('chat_full_update', onChatFullUpdate);
          });
        } else {
          const onParticipantUpdate = (update) => {
            if(chatId !== update.channel_id) {
              return;
            }
            const peerId = getParticipantPeerId(update.prev_participant || update.new_participant);
            const wasRendered = membersList.has(peerId);
            if(wasRendered || update.new_participant.pFlags?.left) {
              deleteByPeerId(peerId);
            }
            if((!update.prev_participant || wasRendered) && update.new_participant) {
              renderParticipant(update.new_participant);
            }
          };
          rootScope.addEventListener('chat_participant', onParticipantUpdate);
          listMiddleware.onClean(() => {
            rootScope.removeEventListener('chat_participant', onParticipantUpdate);
          });
        }
      }
    }
    const peerIds = participants.map((participant) => {
      const peerId = userId ? participant.id.toPeerId(true) : getParticipantPeerId(participant);
      if(chatId ? peerId.isAnyChat() : peerId.isUser()) {
        return;
      }
      return {
        peerId,
        rank: getParticipantRank(participant),
        participant
      };
    }).filter(Boolean);
    const filtered = await filterAsync(peerIds, async({peerId}) => {
      const peer = await searchSuper.managers.appPeersManager.getPeer(peerId);
      return !(!middleware() || !peer || peer.pFlags.deleted);
    });
    for(const {peerId, rank, participant} of filtered) {
      if(rank) {
        membersList.ranks.set(peerId, rank);
      } else {
        membersList.ranks.delete(peerId);
      }
      membersParticipantMap.set(peerId, participant);
      if(membersList.has(peerId)) {
        membersList.update(peerId);
      } else {
        membersList.add(peerId);
      }
    }
  };

  if(userId) {
    const LOAD_COUNT = !searchSuper.membersList ? 50 : 200;
    return searchSuper.managers.appUsersManager.getCommonChats(userId, LOAD_COUNT, searchSuper.nextRates[mediaTab.type]).then((messagesChats) => {
      if(!middleware()) {
        return;
      }
      const count = messagesChats.count ?? messagesChats.chats.length;
      if(!searchSuper.counters[mediaTab.type]) {
        searchSuper.setCounter(mediaTab.type, count);
      }
      const lastChat = messagesChats.chats[messagesChats.chats.length - 1];
      searchSuper.nextRates[mediaTab.type] = lastChat?.id;
      if(messagesChats.chats.length < LOAD_COUNT) {
        searchSuper.loaded[mediaTab.type] = true;
      }
      return renderParticipants(messagesChats.chats);
    });
  }
  if(await searchSuper.managers.appChatsManager.isChannel(chatId)) {
    const LOAD_COUNT = !searchSuper.membersList ? 50 : 200;
    return searchSuper.managers.appProfileManager.getChannelParticipants({
      id: chatId,
      limit: LOAD_COUNT,
      offset: searchSuper.nextRates[mediaTab.type]
    }).then((participants) => {
      if(!middleware()) {
        return;
      }
      const list = mediaTab.itemsTab.firstElementChild;
      searchSuper.nextRates[mediaTab.type] = (list ? list.childElementCount : 0) + participants.participants.length;
      if(participants.participants.length < LOAD_COUNT) {
        searchSuper.loaded[mediaTab.type] = true;
      }
      searchSuper.setCounter(mediaTab.type, participants.count);
      return renderParticipants(participants.participants);
    });
  }
  return searchSuper.managers.appProfileManager.getChatFull(chatId).then((chatFull) => {
    if(!middleware()) {
      return;
    }
    searchSuper.loaded[mediaTab.type] = true;
    const participants = chatFull.participants;
    if(participants._ === 'chatParticipantsForbidden') {
      return;
    }
    searchSuper.setCounter(mediaTab.type, participants.participants.length);
    return renderParticipants(participants.participants);
  });
}

export function loadStories(searchSuper, {mediaTab}) {
  if(searchSuper.storiesActions) {
    return searchSuper.storiesActions.load();
  }
  const middleware = searchSuper.middleware.get();
  const promise = deferredPromise();
  const {render: storiesList, actions, setAlbum} = StoriesProfileList({
    peerId: searchSuper.searchContext.peerId,
    pinned: !searchSuper.storiesArchive,
    archive: searchSuper.storiesArchive,
    scrollable: searchSuper.scrollable,
    listenerSetter: searchSuper.listenerSetter,
    withSelection: true,
    selectionMount: searchSuper.navScrollableContainer,
    onReady: () => {
      promise.resolve();
      mediaTab.contentTab.append(storiesList);
      searchSuper.afterPerforming(1, mediaTab);
    },
    onLoad: (loaded) => {
      searchSuper.loaded[mediaTab.type] = loaded;
    },
    onCountChange: (length) => {
      searchSuper.setCounter(mediaTab.type, length);
    }
  });
  middleware.onClean(() => {
    searchSuper.storiesActions = undefined;
    searchSuper.storiesSetAlbum = undefined;
    storiesList.destroy?.();
    promise.reject();
  });
  searchSuper.storiesActions = actions;
  searchSuper.storiesSetAlbum = setAlbum;
  searchSuper.storiesActions.load();
  return promise;
}

export async function loadSimilarChannels(searchSuper, {mediaTab}) {
  const middlewareHelper = searchSuper.middleware.get().create();
  const renderChats = async(chats, middleware) => {
    const chatlist = appDialogsManager.createChatList({new: true});
    const promises = chats.map(async(chat) => {
      const loadPromises = [];
      const {dom} = appDialogsManager.addDialogNew({
        peerId: chat.id.toPeerId(true),
        container: chatlist,
        avatarSize: 'abitbigger',
        autonomous: false,
        wrapOptions: {middleware},
        loadPromises
      });
      dom.lastMessageSpan.append(await getChatMembersString(chat.id, searchSuper.managers, chat));
      return Promise.all(loadPromises);
    });
    appDialogsManager.setListClickListener({list: chatlist, autonomous: true});
    await Promise.all(promises);
    return chatlist;
  };
  const createPaywall = (limit) => {
    const wall = document.createElement('div');
    wall.classList.add('similar-channels-paywall');
    const btn = Button('btn-primary btn-color-primary', {icon: 'premium_unlock', text: 'UnlockSimilar'});
    btn.classList.add('similar-channels-paywall-button');
    const onClick = () => PopupPremium.show();
    const anchor = anchorCallback(onClick);
    attachClickEvent(btn, onClick);
    anchor.classList.add('primary');
    const subtitle = i18n('SimilarChannels.Unlock', [anchor, limit]);
    subtitle.classList.add('similar-channels-paywall-subtitle');
    wall.append(btn, subtitle);
    return wall;
  };
  let paywall;
  let wasPremium;
  const onPremium = async(isPremium) => {
    if(wasPremium === isPremium) {
      return;
    }
    middlewareHelper.clean();
    const middleware = middlewareHelper.get();
    const [messagesChats, premiumLimit, isPremiumFeaturesHidden] = await Promise.all([
      searchSuper.managers.appChatsManager.getChannelRecommendations(searchSuper.searchContext.peerId.toChatId()),
      searchSuper.managers.apiManager.getLimit('recommendedChannels', true),
      apiManagerProxy.isPremiumFeaturesHidden()
    ]);
    const chatlist = await renderChats(messagesChats.chats, middleware);
    if(!middleware()) {
      return;
    }
    mediaTab.itemsTab.replaceChildren(chatlist);
    searchSuper.afterPerforming(1, mediaTab);
    searchSuper.loaded[mediaTab.type] = true;
    const count = messagesChats.count ?? messagesChats.chats.length;
    searchSuper.setCounter(mediaTab.type, count);
    if(!isPremium && !isPremiumFeaturesHidden) {
      paywall ||= createPaywall(premiumLimit);
      mediaTab.itemsTab.append(paywall);
    }
  };
  rootScope.addEventListener('premium_toggle', onPremium);
  searchSuper.middleware.get().onClean(() => {
    rootScope.removeEventListener('premium_toggle', onPremium);
  });
  return onPremium(rootScope.premium);
}

export async function loadSavedDialogs(searchSuper, {mediaTab, middleware, side}) {
  if(searchSuper._loadSavedDialogs) {
    return searchSuper._loadSavedDialogs(side);
  }
  const xd = new AutonomousSavedDialogList({appDialogsManager});
  xd.scrollable = searchSuper.scrollable;
  xd.sortedList = new SortedDialogList({
    appDialogsManager,
    managers: searchSuper.managers,
    log: searchSuper.log,
    requestItemForIdx: xd.requestItemForIdx,
    onListShrinked: xd.onListShrinked,
    itemSize: DIALOG_LIST_ROW_HEIGHT,
    scrollable: searchSuper.scrollable,
    indexKey: 'index_0',
    virtualFilterId: rootScope.myId,
    extraPaddingBottom: 0
  });
  const list = xd.sortedList.list;
  appDialogsManager.setListClickListener({
    list,
    withContext: true,
    openInner: searchSuper.openSavedDialogsInner
  });
  const onAnyUpdate = xd.onAnyUpdate = async() => {
    if(!middleware()) {
      return;
    }
    const result = await searchSuper.managers.dialogsStorage.getDialogs({filterId: rootScope.myId});
    searchSuper.setCounter(mediaTab.type, result.count);
  };
  void onAnyUpdate();
  mediaTab.itemsTab.append(list);
  searchSuper.afterPerforming(1, mediaTab);
  searchSuper._loadSavedDialogs = () => Promise.resolve(xd.onChatsScroll());
  middleware.onClean(() => {
    xd.destroy();
    searchSuper._loadSavedDialogs = undefined;
  });
  return xd.onChatsScroll();
}

export async function renderPeerDialogs(searchSuper, peerIds, group, middleware, type) {
  if(!middleware()) {
    return;
  }
  for(const peerId of peerIds) {
    const {dom} = appDialogsManager.addDialogNew({
      peerId,
      container: group.list,
      avatarSize: 'abitbigger',
      wrapOptions: {middleware}
    });
    const peer = await searchSuper.managers.appPeersManager.getPeer(peerId);
    const username = await searchSuper.managers.appPeersManager.getPeerUsername(peerId);
    if('participants_count' in peer) {
      dom.lastMessageSpan.append(await getChatMembersString(peerId.toChatId()));
    } else if('bot_active_users' in peer) {
      dom.lastMessageSpan.append(i18n('BotUsers', [numberThousandSplitter(peer.bot_active_users)]));
    } else if(username) {
      dom.lastMessageSpan.append('@' + username);
    } else if(type === 'bots') {
      dom.lastMessageSpan.append(i18n('UnknownBotUsers'));
    }
  }
}

export async function loadChannels(searchSuper, {mediaTab, middleware}) {
  const offline = await isManagersOffline(searchSuper.managers);
  if(!middleware()) return;
  if(searchSuper.searchContext.query) {
    const group = createSearchGroup({name: 'Channels', type: 'channels', middleware});
    group.setActive();
    group.nameEl.style.display = 'none';
    let peerIds = [];
    if(offline) {
      const localRes = await searchSuper.managers.dialogsStorage.getDialogs({
        query: searchSuper.searchContext.query,
        offsetIndex: 0,
        limit: 200,
        filterId: 0,
        forceLocal: true
      }).catch(() => ({dialogs: []}));
      if(!middleware()) return;
      const localBroadcasts = await filterAsync(localRes.dialogs || [], (dialog) => searchSuper.managers.appPeersManager.isBroadcast(dialog.peerId));
      if(!middleware()) return;
      peerIds = localBroadcasts.map((dialog) => dialog.peerId);
    } else {
      const {results: globalResults} = await searchSuper.managers.appUsersManager.searchContacts(searchSuper.searchContext.query, 200)
        .catch(() => ({results: []}));
      if(!middleware()) return;
      const filteredResults = await filterAsync(globalResults, (user) => searchSuper.managers.appPeersManager.isBroadcast(user));
      if(!middleware()) return;
      peerIds = filteredResults.map((user) => user.toPeerId(true));
    }
    if(searchSuper.pendingClearTabs?.delete(mediaTab.type)) {
      mediaTab.itemsTab.replaceChildren();
    }
    void searchSuper.renderPeerDialogs(peerIds, group, middleware);
    if(peerIds.length) {
      mediaTab.itemsTab.append(group.container);
    }
    searchSuper.afterPerforming(peerIds.length, mediaTab);
    searchSuper.loaded[mediaTab.type] = true;
    return;
  }
  const dialogs = await searchSuper.managers.dialogsStorage.getCachedDialogs();
  if(!middleware()) return;
  const channelDialogs = await filterAsync(dialogs, (dialog) => searchSuper.managers.appPeersManager.isBroadcast(dialog.peerId));
  if(!middleware()) return;
  if(searchSuper.pendingClearTabs?.delete(mediaTab.type)) {
    mediaTab.itemsTab.replaceChildren();
  }
  if(channelDialogs.length) {
    const group = createSearchGroup({name: 'Chat.Search.JoinedChannels', type: 'channels', middleware});
    group.setActive();
    mediaTab.itemsTab.append(group.container);
    if(channelDialogs.length > 5) {
      group.needShowMoreButton();
    }
    void searchSuper.renderPeerDialogs(channelDialogs.map((dialog) => dialog.peerId), group, middleware);
  }
  if(!offline) {
    const recommendations = await searchSuper.managers.appChatsManager.getChannelRecommendations().catch(() => ({chats: []}));
    if(!middleware()) return;
    if(recommendations.chats.length) {
      const group = createSearchGroup({name: 'SimilarChannels', type: 'channels', middleware});
      group.setActive();
      mediaTab.itemsTab.append(group.container);
      void searchSuper.renderPeerDialogs(recommendations.chats.map((chat) => chat.id.toPeerId(true)), group, middleware);
    }
  }
  searchSuper.afterPerforming(1, mediaTab);
  searchSuper.loaded[mediaTab.type] = true;
}

export async function loadApps(searchSuper, {mediaTab, middleware}) {
  if(searchSuper._loadMoreApps) {
    return searchSuper._loadMoreApps();
  }
  const offline = await isManagersOffline(searchSuper.managers);
  if(!middleware()) return;
  const onClick = (el) => {
    void (async() => {
      const peerId = el.dataset.peerId.toPeerId();
      const userFull = await searchSuper.managers.appProfileManager.getProfile(peerId);
      appImManager.openWebApp({
        botId: peerId.toUserId(),
        url: userFull.bot_info.menu_button.url,
        buttonText: userFull.bot_info.menu_button.text,
        fromBotMenu: true,
        peerId
      });
    })();
    return false;
  };
  if(searchSuper.searchContext.query) {
    const group = createSearchGroup({name: 'ChatList.Filter.Bots', type: 'apps', onFound: onClick, middleware});
    group.setActive();
    const {results: globalResults} = offline ?
      {results: []} :
      await searchSuper.managers.appUsersManager.searchContacts(searchSuper.searchContext.query, 200).catch(() => ({results: []}));
    if(!middleware()) return;
    const filteredResults = await filterAsync(globalResults, (user) => searchSuper.managers.appPeersManager.isBot(user));
    if(!middleware()) return;
    if(searchSuper.pendingClearTabs?.delete(mediaTab.type)) {
      mediaTab.itemsTab.replaceChildren();
    }
    void searchSuper.renderPeerDialogs(filteredResults.map((user) => user.toPeerId(false)), group, middleware, 'bots');
    if(filteredResults.length) {
      mediaTab.itemsTab.append(group.container);
    }
    searchSuper.afterPerforming(filteredResults.length, mediaTab);
    searchSuper.loaded[mediaTab.type] = true;
    return;
  }
  const myTopApps = await rootScope.managers.appUsersManager.getTopPeers('bots_app').catch(() => []);
  if(!middleware()) return;
  if(searchSuper.pendingClearTabs?.delete(mediaTab.type)) {
    mediaTab.itemsTab.replaceChildren();
  }
  if(myTopApps.length) {
    const group = createSearchGroup({name: 'MiniApps.Apps', type: 'apps', onFound: onClick, middleware});
    group.setActive();
    mediaTab.itemsTab.append(group.container);
    if(myTopApps.length > 5) {
      group.needShowMoreButton();
    }
    void searchSuper.renderPeerDialogs(myTopApps.map((app) => app.id.toPeerId(false)), group, middleware, 'bots');
  }
  if(offline) {
    searchSuper.loaded[mediaTab.type] = true;
    searchSuper.afterPerforming(1, mediaTab);
    return;
  }
  const group = createSearchGroup({name: 'MiniApps.Popular', type: 'apps', onFound: onClick, middleware});
  group.setActive();
  mediaTab.itemsTab.append(group.container);
  let currentOffset = '';
  let loadPromise;
  const loadMoreApps = async() => {
    if(loadPromise || !middleware() || currentOffset === undefined) {
      return;
    }
    loadPromise = rootScope.managers.appAttachMenuBotsManager.getPopularAppBots(currentOffset, 20);
    const {nextOffset, userIds} = await loadPromise;
    if(!middleware()) {
      loadPromise = undefined;
      return;
    }
    await searchSuper.renderPeerDialogs(userIds.map((id) => id.toPeerId(false)), group, middleware, 'bots');
    if(!middleware()) {
      loadPromise = undefined;
      return;
    }
    currentOffset = nextOffset || undefined;
    loadPromise = undefined;
    if(!currentOffset) {
      searchSuper.loaded[mediaTab.type] = true;
    }
  };
  searchSuper._loadMoreApps = loadMoreApps;
  await loadMoreApps();
  if(!middleware()) return;
  middleware.onClean(() => {
    searchSuper._loadMoreApps = undefined;
  });
  searchSuper.afterPerforming(1, mediaTab);
}

export async function loadPosts(searchSuper, {mediaTab, middleware}) {
  if(!searchSuper.globalPostsSearch) {
    searchSuper.globalPostsSearch = wrapGlobalPostsSearch({
      middleware,
      query: searchSuper.searchContext.query
    });
    mediaTab.itemsTab.append(searchSuper.globalPostsSearch.dom);
  }
  searchSuper.globalPostsSearch.loadMore();
}

export function loadGifts(searchSuper) {
  const mediaTab = searchSuper.mediaTabsMap.get('gifts');
  if(!mediaTab) {
    return Promise.resolve();
  }
  if(!searchSuper.stargiftsStore) {
    const middleware = searchSuper.middleware.get();
    const scrollTarget = searchSuper.scrollable.container;
    const {render: giftsList, store, actions, setCollection, subscribe} = StarGiftsProfileTab({
      peerId: searchSuper.searchContext.peerId,
      scrollParent: scrollTarget,
      onCountChange: (count) => {
        searchSuper.setCounter('gifts', count);
        mediaTab.menuTab.classList.toggle('hide', count === 0);
        let needChangeActive = false;
        if(count === 0) {
          needChangeActive = mediaTab.menuTab.classList.contains('active');
          mediaTab.menuTab.classList.remove('active');
        }
        searchSuper.updateContainerHidden(needChangeActive);
      }
    });
    let lastItems = store.items;
    const unsubscribe = subscribe(() => {
      const items = store.items;
      if(items !== lastItems) {
        lastItems = items;
        if(items.length > 0 && store.chosenCollection === ALL_COLLECTIONS_ID) {
          searchSuper.setPinnedGifts(items.slice());
        }
      }
    });
    middleware.onClean(() => {
      unsubscribe();
      giftsList.destroy?.();
    });
    searchSuper.stargiftsStore = store;
    searchSuper.stargiftsActions = actions;
    searchSuper.stargiftsSetCollection = setCollection;
    mediaTab.itemsTab.append(giftsList);
    if(searchSuper.mediaTab?.type === 'gifts') {
      searchSuper.onChangeTab?.(searchSuper.mediaTab);
    }
    return Promise.resolve();
  }
  if(searchSuper.stargiftsStore.loading || searchSuper.stargiftsStore.loaded) {
    return Promise.resolve();
  }
  return searchSuper.stargiftsActions.loadNext();
}
