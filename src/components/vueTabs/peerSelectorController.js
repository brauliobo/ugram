import filterUnique from '@helpers/array/filterUnique';
import backend from '@backend';
import {ParticipantsFilterKind} from '@backend/model';

const PAGE_SIZE = 50;
const SEARCH_DEBOUNCE = 200;

export const PEER_SOURCE = Object.freeze({
  MEMBERS: 'members',
  CONTACT_MEMBERS: 'contact_members',
  CONTACTS: 'contacts',
  DIALOGS: 'dialogs',
  CUSTOM: 'custom'
});

function normalizeCustomResult(result) {
  if(Array.isArray(result)) return {isEnd: true, result};
  return {isEnd: !!result.isEnd, result: result.result || []};
}

export function createPeerSelectorController(options) {
  const listeners = new Set();
  const rows = [];
  const rowKeys = new Set();
  const selected = new Set(options.initialSelected || []);
  const peerTypes = options.peerTypes?.length ? options.peerTypes : [PEER_SOURCE.CONTACTS];
  const createPaginationState = () => ({
    contacts: [],
    contactsOffset: 0,
    dialogsOffset: 0,
    dialogsFolder: options.folderId || 0,
    participantOffset: 0,
    contactsParticipantsOffset: 0,
    sourceIndex: 0
  });
  let state = createPaginationState();
  let query = '';
  let loading = false;
  let error;
  let disposed = false;
  let revision = 0;
  let searchTimer;

  const getSnapshot = () => ({
    error,
    isEnd: state.sourceIndex >= peerTypes.length,
    loading,
    query,
    rows: rows.slice(),
    selected: [...selected]
  });
  const emit = () => {
    const snapshot = getSnapshot();
    listeners.forEach((listener) => listener(snapshot));
  };
  const isCurrent = (requestRevision) => !disposed && requestRevision === revision;

  async function canSendAllActions(peerId, actions, requestRevision) {
    for(const action of actions) {
      if(!isCurrent(requestRevision)) return false;
      const allowed = await backend.messages.canSend({peerId, action});
      if(!allowed) return false;
    }
    return true;
  }

  async function matchesPeerType(method, peerId) {
    if(method === 'isUser') {
      return Boolean(peerId?.isUser?.());
    }
    const peer = await backend.peers.get(peerId);
    switch(method) {
      case 'isAnyGroup':
        return backend.model.peer.isAnyGroup(peer);
      case 'isBroadcast':
        return backend.model.peer.isBroadcastChannel(peer);
      case 'isChannel':
        return backend.model.peer.isChannel(peer);
      case 'isBot':
        return backend.model.peer.isBot(peer);
      case 'isRegularUser':
        return backend.model.peer.isRegularUser(peer);
      case 'isMegagroup':
        return backend.model.peer.isMegagroup(peer);
      case 'isForum':
        return backend.model.peer.isForum(peer);
      case 'isContact':
        return backend.model.peer.isContact(peer);
      default:
        throw new Error(`Unsupported peer type filter: ${method}`);
    }
  }

  async function filterPeerIds(peerIds, requestRevision) {
    const filtered = [];
    for(const peerId of filterUnique(peerIds)) {
      if(!isCurrent(requestRevision)) return [];
      if(options.exceptSelf && peerId === options.selfPeerId) continue;
      if(options.filterPeerTypeBy?.length) {
        let matches = false;
        for(const method of options.filterPeerTypeBy) {
          if(await matchesPeerType(method, peerId)) {
            matches = true;
            break;
          }
        }
        if(!matches) continue;
      }
      if(options.chatRightsActions?.length) {
        const allowed = await canSendAllActions(peerId, options.chatRightsActions, requestRevision);
        if(!allowed) continue;
      }
      filtered.push(peerId);
    }
    return filtered;
  }

  async function loadContacts(requestRevision, targetState = state) {
    if(!targetState.contacts.length && !targetState.contactsOffset) {
      const [local, remote] = await Promise.all([
        backend.contacts.listIds({query}),
        query ? backend.contacts.search(query) : undefined
      ]);
      if(!isCurrent(requestRevision)) return;
      const includeGlobalResults = !options.contactsDialogFallback && !options.chatRightsActions?.length;
      const {myResults, results} = remote ? backend.model.peer.contactSearchResults(remote) : {myResults: [], results: []};
      targetState.contacts = filterUnique([
        ...local,
        ...myResults,
        ...(includeGlobalResults ? results : [])
      ]);
    }
    const peerIds = targetState.contacts.slice(targetState.contactsOffset, targetState.contactsOffset + PAGE_SIZE);
    targetState.contactsOffset += peerIds.length;
    return {
      isEnd: targetState.contactsOffset >= targetState.contacts.length,
      rows: (await filterPeerIds(peerIds, requestRevision)).map((peerId) => ({peerId}))
    };
  }

  async function loadDialogs(requestRevision, targetState = state) {
    const includeArchived = options.includeArchived !== false && !options.folderId;
    const currentFolder = targetState.dialogsFolder;
    const result = await backend.dialogs.getDialogs({
      filterId: currentFolder,
      limit: PAGE_SIZE,
      offsetIndex: targetState.dialogsOffset,
      query,
      skipMigrated: true
    });
    if(!isCurrent(requestRevision)) return;
    const dialogs = result.dialogs || [];
    targetState.dialogsOffset = dialogs.length ? (backend.model.dialog.getIndex(dialogs[dialogs.length - 1]) || targetState.dialogsOffset + dialogs.length) : targetState.dialogsOffset;
    const peerIds = await filterPeerIds(dialogs.map((dialog) => dialog.peerId), requestRevision);
    const folderExhausted = !!result.isEnd || !dialogs.length;
    const willAdvanceToArchive = folderExhausted && currentFolder === 0 && includeArchived;
    if(willAdvanceToArchive) {
      targetState.dialogsFolder = 1;
      targetState.dialogsOffset = 0;
    }
    return {
      isEnd: folderExhausted && !willAdvanceToArchive,
      rows: peerIds.map((peerId) => ({peerId}))
    };
  }

  async function loadParticipantsContacts(requestRevision, targetState = state) {
    if(!options.channelPeerId) return {isEnd: true, rows: []};
    try {
      const result = await backend.profile.getParticipants({
        filter: backend.model.input.participantsFilter(ParticipantsFilterKind.CONTACTS, query),
        id: options.channelPeerId.toChatId(),
        limit: PAGE_SIZE,
        offset: targetState.contactsParticipantsOffset
      });
      if(!isCurrent(requestRevision)) return;
      const raw = result?.participants || [];
      const participants = raw.filter((participant) => options.participantFilterResult?.(participant) ?? true);
      targetState.contactsParticipantsOffset += raw.length;
      return {
        isEnd: targetState.contactsParticipantsOffset >= (result?.count ?? targetState.contactsParticipantsOffset) || raw.length < PAGE_SIZE,
        rows: participants.map((participant) => ({
          participant,
          peerId: backend.model.participant.peerId(participant),
          section: 'contacts'
        }))
      };
    } catch{
      return {isEnd: true, rows: []};
    }
  }

  async function loadParticipants(requestRevision, targetState = state) {
    const defaultFilter = query ?
      backend.model.input.participantsFilter(ParticipantsFilterKind.SEARCH, query) :
      backend.model.input.participantsFilter(ParticipantsFilterKind.RECENT);
    const result = await backend.profile.getParticipants({
      filter: options.participantFilter?.(query) || defaultFilter,
      id: options.channelPeerId.toChatId(),
      limit: PAGE_SIZE,
      offset: targetState.participantOffset
    });
    if(!isCurrent(requestRevision)) return;
    const raw = result.participants || [];
    const participants = raw.filter((participant) => options.participantFilterResult?.(participant) ?? true);
    targetState.participantOffset += raw.length;
    const hasContactsSection = peerTypes.includes(PEER_SOURCE.CONTACT_MEMBERS);
    return {
      isEnd: targetState.participantOffset >= (result.count ?? targetState.participantOffset) || raw.length < PAGE_SIZE,
      rows: participants.map((participant) => ({
        participant,
        peerId: backend.model.participant.peerId(participant),
        ...(hasContactsSection ? {section: 'members'} : {})
      }))
    };
  }

  async function loadCustom(requestRevision) {
    const result = normalizeCustomResult(await options.customLoader(query, () => isCurrent(requestRevision)));
    if(!isCurrent(requestRevision)) return;
    const peerIds = await filterPeerIds(result.result, requestRevision);
    return {isEnd: result.isEnd, rows: peerIds.map((peerId) => ({peerId}))};
  }

  async function loadSource(type, requestRevision, targetState = state) {
    if(type === PEER_SOURCE.CONTACTS) return loadContacts(requestRevision, targetState);
    if(type === PEER_SOURCE.DIALOGS) return loadDialogs(requestRevision, targetState);
    if(type === PEER_SOURCE.CONTACT_MEMBERS) return loadParticipantsContacts(requestRevision, targetState);
    if(type === PEER_SOURCE.MEMBERS) return loadParticipants(requestRevision, targetState);
    if(type === PEER_SOURCE.CUSTOM) return loadCustom(requestRevision);
    throw new Error(`Unsupported peer selector source: ${type}`);
  }

  async function fetchPage(targetState, targetRows, targetRowKeys, requestRevision) {
    let addedCount = 0;
    let emptyGuard = 0;
    while(isCurrent(requestRevision) && targetState.sourceIndex < peerTypes.length) {
      const currentSource = peerTypes[targetState.sourceIndex];
      const page = await loadSource(currentSource, requestRevision, targetState);
      if(!isCurrent(requestRevision) || !page) return false;
      for(const row of page.rows) {
        if(targetRowKeys.has(row.peerId)) continue;
        targetRowKeys.add(row.peerId);
        targetRows.push(row);
        addedCount++;
      }
      if(!page.isEnd) {
        if(query && addedCount < PAGE_SIZE) {
          continue;
        }
        if(addedCount === 0 && ++emptyGuard < 10) {
          continue;
        }
        break;
      }
      targetState.sourceIndex++;
      if(query && addedCount < PAGE_SIZE) {
        continue;
      }
      if(currentSource === PEER_SOURCE.CONTACT_MEMBERS && addedCount < PAGE_SIZE) {
        continue;
      }
      if(page.rows.length) break;
    }
    return isCurrent(requestRevision);
  }

  async function loadMore() {
    if(disposed || loading || state.sourceIndex >= peerTypes.length) return;
    const requestRevision = revision;
    loading = true;
    error = undefined;
    emit();
    try {
      await fetchPage(state, rows, rowKeys, requestRevision);
    } catch(nextError) {
      if(isCurrent(requestRevision)) error = nextError;
    } finally {
      if(isCurrent(requestRevision)) {
        loading = false;
        emit();
      }
    }
  }

  async function refreshInBackground() {
    revision++;
    const requestRevision = revision;
    const stagedState = createPaginationState();
    const stagedRows = [];
    const stagedRowKeys = new Set();
    try {
      const ok = await fetchPage(stagedState, stagedRows, stagedRowKeys, requestRevision);
      if(!ok) return;
      state = stagedState;
      rows.splice(0, rows.length, ...stagedRows);
      rowKeys.clear();
      stagedRowKeys.forEach((key) => rowKeys.add(key));
      error = undefined;
      loading = false;
      emit();
    } catch{
      // Keep existing rows intact when a silent background refresh fails
    }
  }

  function reset(nextQuery = query) {
    revision++;
    query = nextQuery.trim();
    state = createPaginationState();
    rows.length = 0;
    rowKeys.clear();
    loading = false;
    error = undefined;
    emit();
  }

  function toggle(key) {
    if(selected.has(key)) {
      selected.delete(key);
      emit();
      return true;
    }
    const peerSelectionCount = [...selected].filter((value) => typeof value !== 'string').length;
    if(typeof key !== 'string' && options.limit && peerSelectionCount >= options.limit) {
      options.onLimitReached?.();
      return false;
    }
    selected.add(key);
    emit();
    return true;
  }

  return {
    destroy() {
      if(disposed) return;
      disposed = true;
      revision++;
      clearTimeout(searchTimer);
      listeners.clear();
    },
    getSnapshot,
    loadMore,
    refresh({preserveRows = false} = {}) {
      clearTimeout(searchTimer);
      if(preserveRows && rows.length) {
        return refreshInBackground();
      }
      reset();
      return loadMore();
    },
    removeRow(peerId) {
      const index = rows.findIndex((row) => row.peerId === peerId);
      if(index === -1) return false;
      rows.splice(index, 1);
      rowKeys.delete(peerId);
      selected.delete(peerId);
      emit();
      return true;
    },
    setQuery(nextQuery) {
      clearTimeout(searchTimer);
      revision++;
      query = nextQuery.trim();
      error = undefined;
      searchTimer = setTimeout(() => {
        void refreshInBackground();
      }, options.debounce ?? SEARCH_DEBOUNCE);
    },
    setSelected(values) {
      selected.clear();
      values.forEach((value) => selected.add(value));
      emit();
    },
    subscribe(listener) {
      listeners.add(listener);
      listener(getSnapshot());
      return () => listeners.delete(listener);
    },
    toggle
  };
}
