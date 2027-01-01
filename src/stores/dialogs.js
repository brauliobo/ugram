import backend from '@backend';
import {FOLDER_ID_ALL, REAL_FOLDERS} from '@backend/constants';
import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';
import {reconcileValueWithStatus} from '@helpers/object/reconcileValue';
import host from '@/host';

const LIST_KINDS = ['topics', 'saved', 'monoforum'];
const EMPTY_LIST = [];
const read = (value) => typeof value === 'function' ? value() : value;

export function parseDialogListKey(key) {
  const separator = key.indexOf(':');
  return {key: key.slice(separator + 1), kind: key.slice(0, separator)};
}

function createListBuckets() {
  return {monoforum: {}, saved: {}, topics: {}};
}

function applyRecord(bucket, key, value) {
  const current = bucket[key];
  if(value === undefined) {
    if(current === undefined) return false;
    delete bucket[key];
    return true;
  }
  const {changed, value: reconciled} = reconcileValueWithStatus(current, value);
  if(!changed) return false;
  bucket[key] = reconciled;
  return true;
}

function sortByDialogIndexDesc(items, indexKey) {
  return items.sort((left, right) => (backend.model.dialog.getIndex(right, indexKey) || 0) - (backend.model.dialog.getIndex(left, indexKey) || 0));
}

function indexBucketAdd(indexMap, ownerKey, itemKey, item) {
  let bucket = indexMap.get(ownerKey);
  if(!bucket) {
    bucket = new Map();
    indexMap.set(ownerKey, bucket);
  }
  bucket.set(itemKey, item);
}

function indexBucketDelete(indexMap, ownerKey, itemKey) {
  const bucket = indexMap.get(ownerKey);
  if(!bucket) return;
  bucket.delete(itemKey);
  if(!bucket.size) {
    indexMap.delete(ownerKey);
  }
}

export function createDialogsStore(options = {}) {
  const localDialogs = options.dialogs || {};
  const localExtras = options.extras || createListBuckets();
  const getDialogsMap = options.getDialogs || (() => localDialogs);
  const getExtrasMap = options.getExtras || (() => localExtras);
  const foldersLoaded = {};
  const folderDialogsCache = new Map();
  const topicsByPeer = new Map();
  const sortedTopicsCache = new Map();
  const monoforumByParent = new Map();
  const sortedMonoforumCache = new Map();
  let sortedSavedCache;
  let dialogsVersion = 0;
  let folderDialogsCacheVersion = -1;
  const source = createObservableSnapshot({change: undefined, extras: localExtras, foldersLoaded, revision: 0, value: localDialogs});
  const publish = (change) => source.setSnapshot((snapshot) => ({
    change,
    extras: getExtrasMap(),
    foldersLoaded,
    revision: snapshot.revision + 1,
    value: getDialogsMap()
  }));
  const applyDialog = (peerId, dialog) => {
    if(!applyRecord(getDialogsMap(), peerId, dialog)) return false;
    dialogsVersion++;
    return true;
  };
  const updateListIndex = (kind, key, prevOwner, nextItem) => {
    if(kind === 'topics') {
      const nextOwner = nextItem?.peerId;
      if(prevOwner !== undefined && prevOwner !== nextOwner) {
        indexBucketDelete(topicsByPeer, prevOwner, key);
        sortedTopicsCache.delete(prevOwner);
      }
      if(nextItem !== undefined && nextOwner !== undefined) {
        indexBucketAdd(topicsByPeer, nextOwner, key, nextItem);
        sortedTopicsCache.delete(nextOwner);
      } else if(prevOwner !== undefined) {
        indexBucketDelete(topicsByPeer, prevOwner, key);
        sortedTopicsCache.delete(prevOwner);
      }
      return;
    }
    if(kind === 'monoforum') {
      const nextOwner = nextItem?.parentPeerId;
      if(prevOwner !== undefined && prevOwner !== nextOwner) {
        indexBucketDelete(monoforumByParent, prevOwner, key);
        sortedMonoforumCache.delete(prevOwner);
      }
      if(nextItem !== undefined && nextOwner !== undefined) {
        indexBucketAdd(monoforumByParent, nextOwner, key, nextItem);
        sortedMonoforumCache.delete(nextOwner);
      } else if(prevOwner !== undefined) {
        indexBucketDelete(monoforumByParent, prevOwner, key);
        sortedMonoforumCache.delete(prevOwner);
      }
      return;
    }
    if(kind === 'saved') {
      sortedSavedCache = undefined;
    }
  };
  for(const [key, topic] of Object.entries(localExtras.topics || {})) {
    updateListIndex('topics', key, undefined, topic);
  }
  for(const [key, dialog] of Object.entries(localExtras.monoforum || {})) {
    updateListIndex('monoforum', key, undefined, dialog);
  }
  const applyList = (kind, key, dialog) => {
    const bucket = getExtrasMap()[kind];
    if(!bucket) return false;
    const prev = bucket[key];
    const prevOwner = kind === 'topics' ? prev?.peerId : (kind === 'monoforum' ? prev?.parentPeerId : undefined);
    if(!applyRecord(bucket, key, dialog)) return false;
    updateListIndex(kind, key, prevOwner, bucket[key]);
    return true;
  };
  const accessor = (select, options) => createSnapshotAccessor(source, ({value}) => select(value), options);
  const dialogAccessor = (peerId) => accessor(
    (snapshot) => snapshot[read(peerId)],
    {
      shouldNotify: ({change}, previous, next) => {
        if(!change) return !Object.is(previous, next);
        const targetPeerId = read(peerId);
        if(targetPeerId === undefined) return !Object.is(previous, next);
        const targetKey = '' + targetPeerId;
        if(change.peerId !== undefined) return '' + change.peerId === targetKey;
        if(change.peerIdsSet) return change.peerIdsSet.has(targetKey);
        if(change.peerIds) return change.peerIds.includes(targetKey);
        return false;
      }
    }
  );

  return {
    getDialog: (peerId) => getDialogsMap()[read(peerId)],
    getDialogAccessor: (peerId) => dialogAccessor(peerId),
    getDialogs: () => getDialogsMap(),
    getDialogsAccessor: () => accessor((snapshot) => snapshot),
    getFolderDialogs(filterId = FOLDER_ID_ALL, limit, indexKeyOverride) {
      const folderId = filterId ?? FOLDER_ID_ALL;
      const indexKey = indexKeyOverride || backend.model.dialog.getIndexKey(folderId);
      if(folderDialogsCacheVersion !== dialogsVersion) {
        folderDialogsCache.clear();
        folderDialogsCacheVersion = dialogsVersion;
      }
      const cacheKey = `${folderId}:${indexKey}`;
      let items = folderDialogsCache.get(cacheKey);
      if(!items) {
        const dialogs = getDialogsMap();
        const isRealFolder = REAL_FOLDERS.has(folderId);
        items = [];
        for(const peerId in dialogs) {
          const dialog = dialogs[peerId];
          if(isRealFolder ?
            (backend.model.dialog.folderId(dialog) ?? FOLDER_ID_ALL) === folderId :
            backend.model.dialog.getIndex(dialog, indexKey) !== undefined) {
            items.push(dialog);
          }
        }
        sortByDialogIndexDesc(items, indexKey);
        folderDialogsCache.set(cacheKey, items);
      }
      return limit ? items.slice(0, limit) : items;
    },
    getForumTopic: (peerId, id) => getExtrasMap().topics[`${peerId}_${id}`],
    getForumTopics(peerId, limit) {
      let items = sortedTopicsCache.get(peerId);
      if(!items) {
        const bucket = topicsByPeer.get(peerId);
        if(!bucket || !bucket.size) {
          items = EMPTY_LIST;
        } else {
          items = [];
          for(const topic of bucket.values()) {
            if(!backend.model.dialog.isHidden(topic)) {
              items.push(topic);
            }
          }
          sortByDialogIndexDesc(items);
        }
        sortedTopicsCache.set(peerId, items);
      }
      return limit ? items.slice(0, limit) : items;
    },
    getSavedDialogs(limit) {
      if(!sortedSavedCache) {
        sortedSavedCache = sortByDialogIndexDesc(Object.values(getExtrasMap().saved));
      }
      return limit ? sortedSavedCache.slice(0, limit) : sortedSavedCache;
    },
    getMonoforumDialog: (parentPeerId, peerId) => getExtrasMap().monoforum[`${parentPeerId}_${peerId}`],
    getMonoforumDialogs(parentPeerId, limit) {
      let items = sortedMonoforumCache.get(parentPeerId);
      if(!items) {
        const bucket = monoforumByParent.get(parentPeerId);
        items = bucket && bucket.size ? sortByDialogIndexDesc(Array.from(bucket.values())) : EMPTY_LIST;
        sortedMonoforumCache.set(parentPeerId, items);
      }
      return limit ? items.slice(0, limit) : items;
    },
    isFolderLoaded: (filterId = FOLDER_ID_ALL) => !!foldersLoaded[filterId ?? FOLDER_ID_ALL],
    notifyDialogsChange(change) {
      dialogsVersion++;
      publish(change);
    },
    notifyDialogListsChange(change) {
      if(Array.isArray(change?.updates)) {
        for(const update of change.updates) {
          updateListIndex(update.kind, update.key, update.prevOwner, update.nextItem);
        }
        publish({kinds: change.kinds});
        return;
      }
      if(change?.kind) {
        updateListIndex(change.kind, change.key, change.prevOwner, change.nextItem);
        publish({key: change.key, kind: change.kind});
      }
    },
    reconcileDialog(peerId, dialog) {
      if(!applyDialog(peerId, dialog)) return false;
      publish({peerId});
      return true;
    },
    reconcileDialogs(nextDialogs) {
      const peerIds = [];
      for(const [peerId, dialog] of Object.entries(nextDialogs)) {
        if(applyDialog(peerId, dialog)) peerIds.push(peerId);
      }
      if(!peerIds.length) return false;
      publish({peerIds, peerIdsSet: new Set(peerIds)});
      return true;
    },
    reconcileDialogList(kind, key, dialog) {
      if(!applyList(kind, key, dialog)) return false;
      publish({key, kind});
      return true;
    },
    reconcileDialogLists(next) {
      let changed = false;
      for(const kind of LIST_KINDS) {
        const bucket = next?.[kind];
        if(!bucket) continue;
        const current = getExtrasMap()[kind];
        for(const key of new Set([...Object.keys(current), ...Object.keys(bucket)])) {
          if(applyList(kind, key, bucket[key])) changed = true;
        }
      }
      if(!changed) return false;
      publish({kinds: LIST_KINDS.filter((kind) => next?.[kind])});
      return true;
    },
    setFolderLoaded(filterId, loaded = true) {
      const id = filterId ?? FOLDER_ID_ALL;
      if(!!foldersLoaded[id] === !!loaded) return false;
      foldersLoaded[id] = !!loaded;
      publish({filterId: id, loaded: !!loaded});
      return true;
    },
    source
  };
}

export const dialogsStore = createDialogsStore({
  getDialogs: () => backend.dialogs.peekAll(),
  getExtras: () => host.history.peekDialogLists()
});

let dialogsBackendUnsubscribes = null;

export function initDialogsBackendSync() {
  if(dialogsBackendUnsubscribes) {
    return () => disposeDialogsBackendSync();
  }
  dialogsStore.notifyDialogsChange(undefined);
  dialogsBackendUnsubscribes = [
    backend.dialogs.subscribe((change) => {
      dialogsStore.notifyDialogsChange(change);
    }),
    host.history.subscribeDialogLists((change) => {
      dialogsStore.notifyDialogListsChange(change);
    })
  ];
  return () => disposeDialogsBackendSync();
}

export function disposeDialogsBackendSync() {
  if(!dialogsBackendUnsubscribes) {
    return;
  }
  const toRun = dialogsBackendUnsubscribes;
  dialogsBackendUnsubscribes = null;
  for(const unsubscribe of toRun) {
    unsubscribe();
  }
}

export const getDialog = (peerId) => dialogsStore.getDialog(peerId);
export const getDialogAccessor = (peerId) => dialogsStore.getDialogAccessor(peerId);
export const getDialogs = () => dialogsStore.getDialogs();
export const getFolderDialogs = (filterId, limit, indexKey) => dialogsStore.getFolderDialogs(filterId, limit, indexKey);
export const getForumTopic = (peerId, id) => dialogsStore.getForumTopic(peerId, id);
export const getForumTopics = (peerId, limit) => dialogsStore.getForumTopics(peerId, limit);
export const getSavedDialogs = (limit) => dialogsStore.getSavedDialogs(limit);
export const getMonoforumDialog = (parentPeerId, peerId) => dialogsStore.getMonoforumDialog(parentPeerId, peerId);
export const getMonoforumDialogs = (parentPeerId, limit) => dialogsStore.getMonoforumDialogs(parentPeerId, limit);
export const isFolderLoaded = (filterId) => dialogsStore.isFolderLoaded(filterId);
export const reconcileDialog = (peerId, dialog) => dialogsStore.reconcileDialog(peerId, dialog);
export const reconcileDialogs = (dialogs) => dialogsStore.reconcileDialogs(dialogs);
export const reconcileDialogList = (kind, key, dialog) => dialogsStore.reconcileDialogList(kind, key, dialog);
export const reconcileDialogLists = (lists) => dialogsStore.reconcileDialogLists(lists);
export const setFolderLoaded = (filterId, loaded) => dialogsStore.setFolderLoaded(filterId, loaded);
