import getParticipantPeerId from '@appManagers/utils/chats/getParticipantPeerId';
import getDialogIndex from '@appManagers/utils/dialogs/getDialogIndex';
import filterUnique from '@helpers/array/filterUnique';

const PAGE_SIZE = 50;
const SEARCH_DEBOUNCE = 200;

function normalizeCustomResult(result) {
  if(Array.isArray(result)) return {isEnd: true, result};
  return {isEnd: !!result.isEnd, result: result.result || []};
}

export function createPeerSelectorController(options) {
  const listeners = new Set();
  const rows = [];
  const rowKeys = new Set();
  const selected = new Set(options.initialSelected || []);
  const peerTypes = options.peerTypes?.length ? options.peerTypes : ['contacts'];
  let contacts = [];
  let contactsOffset = 0;
  let dialogsOffset = 0;
  let dialogsFolder = options.folderId || 0;
  let participantOffset = 0;
  let contactsParticipantsOffset = 0;
  let sourceIndex = 0;
  let query = '';
  let loading = false;
  let error;
  let disposed = false;
  let revision = 0;
  let searchTimer;

  const getSnapshot = () => ({
    error,
    isEnd: sourceIndex >= peerTypes.length,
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

  async function filterPeerIds(peerIds, requestRevision) {
    const filtered = [];
    for(const peerId of filterUnique(peerIds)) {
      if(!isCurrent(requestRevision)) return [];
      if(options.exceptSelf && peerId === options.selfPeerId) continue;
      if(options.filterPeerTypeBy?.length) {
        let matches = false;
        for(const method of options.filterPeerTypeBy) {
          if(await options.managers.appPeersManager[method](peerId)) {
            matches = true;
            break;
          }
        }
        if(!matches) continue;
      }
      filtered.push(peerId);
    }
    return filtered;
  }

  async function loadContacts(requestRevision) {
    if(!contacts.length && !contactsOffset) {
      const [local, remote] = await Promise.all([
        options.managers.appUsersManager.getContactsPeerIds(query),
        query ? options.managers.appUsersManager.searchContacts(query) : undefined
      ]);
      if(!isCurrent(requestRevision)) return;
      contacts = filterUnique([
        ...local,
        ...(remote?.my_results || []),
        ...(options.contactsDialogFallback ? [] : (remote?.results || []))
      ]);
    }
    const peerIds = contacts.slice(contactsOffset, contactsOffset + PAGE_SIZE);
    contactsOffset += peerIds.length;
    return {
      isEnd: contactsOffset >= contacts.length,
      rows: (await filterPeerIds(peerIds, requestRevision)).map((peerId) => ({peerId}))
    };
  }

  async function loadDialogs(requestRevision) {
    const result = await options.managers.dialogsStorage.getDialogs({
      filterId: dialogsFolder,
      limit: PAGE_SIZE,
      offsetIndex: dialogsOffset,
      query,
      skipMigrated: true
    });
    if(!isCurrent(requestRevision)) return;
    const dialogs = result.dialogs || [];
    dialogsOffset = dialogs.length ? (getDialogIndex(dialogs[dialogs.length - 1]) || dialogsOffset + dialogs.length) : dialogsOffset;
    const peerIds = await filterPeerIds(dialogs.map((dialog) => dialog.peerId), requestRevision);
    const page = {
      isEnd: (!!result.isEnd || !dialogs.length) && dialogsFolder === 1,
      rows: peerIds.map((peerId) => ({peerId}))
    };
    if((result.isEnd || !dialogs.length) && dialogsFolder === 0 && options.includeArchived !== false) {
      dialogsFolder = 1;
      dialogsOffset = 0;
    }
    return page;
  }

  async function loadParticipantsContacts(requestRevision) {
    if(!options.channelPeerId) return {isEnd: true, rows: []};
    try {
      const result = await options.managers.appProfileManager.getParticipants({
        filter: {_: 'channelParticipantsContacts', q: query},
        id: options.channelPeerId.toChatId(),
        limit: PAGE_SIZE,
        offset: contactsParticipantsOffset
      });
      if(!isCurrent(requestRevision)) return;
      const raw = result?.participants || [];
      const participants = raw.filter((participant) => options.participantFilterResult?.(participant) ?? true);
      contactsParticipantsOffset += raw.length;
      return {
        isEnd: contactsParticipantsOffset >= (result?.count ?? contactsParticipantsOffset) || raw.length < PAGE_SIZE,
        rows: participants.map((participant) => ({
          participant,
          peerId: getParticipantPeerId(participant),
          section: 'contacts'
        }))
      };
    } catch{
      return {isEnd: true, rows: []};
    }
  }

  async function loadParticipants(requestRevision) {
    const defaultFilter = query ?
      {_: 'channelParticipantsSearch', q: query} :
      {_: 'channelParticipantsRecent'};
    const result = await options.managers.appProfileManager.getParticipants({
      filter: options.participantFilter?.(query) || defaultFilter,
      id: options.channelPeerId.toChatId(),
      limit: PAGE_SIZE,
      offset: participantOffset
    });
    if(!isCurrent(requestRevision)) return;
    const raw = result.participants || [];
    const participants = raw.filter((participant) => options.participantFilterResult?.(participant) ?? true);
    participantOffset += raw.length;
    const hasContactsSection = peerTypes.includes('channelParticipantsContacts');
    return {
      isEnd: participantOffset >= (result.count ?? participantOffset) || raw.length < PAGE_SIZE,
      rows: participants.map((participant) => ({
        participant,
        peerId: getParticipantPeerId(participant),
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

  async function loadSource(type, requestRevision) {
    if(type === 'contacts') return loadContacts(requestRevision);
    if(type === 'dialogs') return loadDialogs(requestRevision);
    if(type === 'channelParticipantsContacts') return loadParticipantsContacts(requestRevision);
    if(type === 'channelParticipants') return loadParticipants(requestRevision);
    if(type === 'custom') return loadCustom(requestRevision);
    throw new Error(`Unsupported peer selector source: ${type}`);
  }

  async function loadMore() {
    if(disposed || loading || sourceIndex >= peerTypes.length) return;
    const requestRevision = revision;
    loading = true;
    error = undefined;
    emit();
    try {
      let addedCount = 0;
      while(isCurrent(requestRevision) && sourceIndex < peerTypes.length) {
        const currentSource = peerTypes[sourceIndex];
        const page = await loadSource(currentSource, requestRevision);
        if(!isCurrent(requestRevision) || !page) return;
        for(const row of page.rows) {
          if(rowKeys.has(row.peerId)) continue;
          rowKeys.add(row.peerId);
          rows.push(row);
          addedCount++;
        }
        if(!page.isEnd) break;
        sourceIndex++;
        if(currentSource === 'channelParticipantsContacts' && addedCount < PAGE_SIZE) {
          continue;
        }
        if(page.rows.length) break;
      }
    } catch(nextError) {
      if(isCurrent(requestRevision)) error = nextError;
    } finally {
      if(isCurrent(requestRevision)) {
        loading = false;
        emit();
      }
    }
  }

  function reset(nextQuery = query) {
    revision++;
    query = nextQuery.trim();
    contacts = [];
    contactsOffset = 0;
    dialogsOffset = 0;
    dialogsFolder = options.folderId || 0;
    participantOffset = 0;
    contactsParticipantsOffset = 0;
    sourceIndex = 0;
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
    refresh() {
      clearTimeout(searchTimer);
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
      reset(nextQuery);
      searchTimer = setTimeout(loadMore, options.debounce ?? SEARCH_DEBOUNCE);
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
