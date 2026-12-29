import windowSize from '@helpers/windowSize';
import filterUnique from '@helpers/array/filterUnique';
import filterAsync from '@helpers/array/filterAsync';
import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import canSendToUser from '@appManagers/utils/users/canSendToUser';
import hasRights from '@appManagers/utils/chats/hasRights';
import getDialogIndex from '@appManagers/utils/dialogs/getDialogIndex';
import apiManagerProxy from '@lib/apiManagerProxy';
import {REAL_FOLDERS} from '@lib/appManagers/constants';
import {isManagersOffline} from '@/ugram/storage/offlineSearch';

export async function filterPeerByRights(selector, peerId) {
  const peer = apiManagerProxy.getPeer(peerId);
  if(peerId.isUser()) {
    return selector.chatRightsActions[0] !== 'send_plain' || canSendToUser(peer);
  }
  if(selector.chatRightsActions.every((action) => hasRights(peer, action))) {
    return true;
  }
}

export function canLoadContacts(selector) {
  return !(selector.loadedWhat.contacts || !REAL_FOLDERS.has(selector.folderId));
}

export async function getMoreDialogs(selector) {
  if(selector.loadedWhat.dialogs && selector.loadedWhat.archived) {
    return;
  }
  const pageCount = windowSize.height / 56 * 1.25 | 0;
  const {middleware} = selector.getTempId('dialogs');
  const promise = selector.managers.dialogsStorage.getDialogs({
    query: selector.query,
    offsetIndex: selector.offsetIndex,
    limit: pageCount,
    filterId: selector.folderId,
    skipMigrated: true
  });
  promise.catch(() => {
    if(!middleware()) {
      return;
    }
    selector.loadedWhat[selector.loadedWhat.dialogs ? 'archived' : 'dialogs'] = true;
  });
  const value = await promise;
  if(!middleware()) {
    return;
  }
  let dialogs = value.dialogs;
  if(dialogs.length) {
    const newOffsetIndex = getDialogIndex(dialogs[dialogs.length - 1]) || 0;
    dialogs = dialogs.slice();
    if(selector.chatRightsActions) {
      dialogs = await filterAsync(dialogs, (d) => selector.filterByRights(d.peerId));
      if(!middleware()) {
        return;
      }
    }
    await selector.renderSaved();
    if(!middleware()) {
      return;
    }
    selector.offsetIndex = newOffsetIndex;
  }
  await selector.renderResultsFunc(dialogs.map((dialog) => dialog.peerId));
  if(value.isEnd) {
    if(!selector.loadedWhat.dialogs) {
      await selector.renderSaved();
      if(!middleware()) {
        return;
      }
      selector.loadedWhat.dialogs = true;
      if(selector.selectedFolderId !== undefined) {
        selector.loadedWhat.archived = true;
      } else {
        selector.offsetIndex = 0;
        selector.folderId = 1;
        return selector.getMoreDialogs();
      }
    } else {
      selector.loadedWhat.archived = true;
    }
    if(selector.canLoadContacts()) {
      return selector.getMoreContacts();
    }
  } else if(selector.renderedPeerIds.size < pageCount) {
    return selector.getMoreDialogs();
  }
}

export async function getMoreContacts(selector) {
  if(!selector.canLoadContacts()) {
    return;
  }
  const isGlobalSearch = selector.peerType.includes('contacts');
  if(!selector.cachedContacts) {
    const {middleware} = selector.getTempId('contacts');
    const offline = await isManagersOffline(selector.managers);
    const promise = Promise.all([
      isGlobalSearch ? selector.managers.appUsersManager.getContactsPeerIds(selector.query) : [],
      (selector.query && !offline) ?
        selector.managers.appUsersManager.searchContacts(selector.query).catch(() => undefined) :
        undefined
    ]);
    promise.catch(() => {
      if(!middleware()) {
        return;
      }
      selector.loadedWhat.contacts = true;
    });
    const [cachedContacts, searchResult] = await promise;
    if(!middleware()) {
      return;
    }
    if(searchResult) {
      let resultPeerIds = isGlobalSearch ?
        searchResult.my_results.concat(searchResult.results) :
        searchResult.my_results;
      if(selector.chatRightsActions) {
        resultPeerIds = await filterAsync(resultPeerIds, (peerId) => selector.filterByRights(peerId));
        if(!middleware()) {
          return;
        }
      }
      if(!selector.peerType.includes('dialogs')) {
        resultPeerIds = resultPeerIds.filter((peerId) => peerId.isUser());
      }
      selector.cachedContacts = filterUnique(cachedContacts.concat(resultPeerIds));
    } else {
      selector.cachedContacts = cachedContacts.slice();
    }
  }
  const pageCount = windowSize.height / 56 * 1.25 | 0;
  const arr = selector.cachedContacts.splice(0, pageCount);
  await selector.renderResultsFunc(arr);
  if(!selector.cachedContacts.length) {
    selector.loadedWhat.contacts = true;
  }
}

export async function getMoreChannelParticipants(selector) {
  if(selector.loadedWhat.channelParticipants) {
    return;
  }
  const pageCount = 50;
  let filter;
  if(selector.channelParticipantsFilter) {
    filter = typeof selector.channelParticipantsFilter === 'function' ?
      selector.channelParticipantsFilter(selector.query) :
      selector.channelParticipantsFilter;
  } else {
    filter = {
      _: 'channelParticipantsSearch',
      q: selector.query
    };
  }
  const {middleware} = selector.getTempId('channelParticipants');
  const promise = selector.managers.appProfileManager.getParticipants({
    id: selector.peerId.toChatId(),
    filter,
    limit: pageCount,
    offset: selector.list.childElementCount
  });
  promise.catch(() => {
    if(!middleware()) {
      return;
    }
    selector.loadedWhat.channelParticipants = true;
  });
  const chatParticipants = await promise;
  if(!middleware()) {
    return;
  }
  const {participants} = chatParticipants;
  const peerIds = participants.map((participant) => {
    const peerId = getParticipantPeerId(participant);
    selector.participants.set(peerId, participant);
    return peerId;
  });
  await selector.renderResultsFunc(peerIds);
  const count = chatParticipants.count ?? participants.length;
  if(selector.list.childElementCount >= count || participants.length < pageCount) {
    selector.loadedWhat.channelParticipants = true;
  }
}

export async function getMoreCustomPeers(selector) {
  if(selector.loadedWhat.custom) {
    return;
  }
  const {middleware} = selector.getTempId('custom');
  const promise = selector.getMoreCustom(selector.query, middleware);
  promise.catch(() => {
    if(!middleware()) {
      return;
    }
    selector.loadedWhat.custom = true;
  });
  const res = await promise;
  if(!middleware()) {
    return;
  }
  const {result, isEnd} = res;
  await selector.renderResultsFunc(result);
  if(isEnd) {
    selector.loadedWhat.custom = true;
  }
}
