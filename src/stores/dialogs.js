import getDialogIndex from '@appManagers/utils/dialogs/getDialogIndex';
import getDialogIndexKey from '@appManagers/utils/dialogs/getDialogIndexKey';
import {FOLDER_ID_ALL, REAL_FOLDERS} from '@appManagers/constants';
import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';
import reconcileValue from '@helpers/object/reconcileValue';
import deepEqual from '@helpers/object/deepEqual';

const LIST_KINDS = ['topics', 'saved', 'monoforum'];
const read = (value) => typeof value === 'function' ? value() : value;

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
  if(deepEqual(current, value)) return false;
  bucket[key] = reconcileValue(current, value);
  return true;
}

export function parseDialogListKey(key) {
  const separator = key.indexOf(':');
  return {key: key.slice(separator + 1), kind: key.slice(0, separator)};
}

export function createDialogsStore() {
  const dialogs = {};
  const extras = createListBuckets();
  const foldersLoaded = {};
  const source = createObservableSnapshot({change: undefined, extras, foldersLoaded, revision: 0, value: dialogs});
  const publish = (change) => source.setSnapshot((snapshot) => ({
    change,
    extras,
    foldersLoaded,
    revision: snapshot.revision + 1,
    value: dialogs
  }));
  const applyDialog = (peerId, dialog) => applyRecord(dialogs, peerId, dialog);
  const applyList = (kind, key, dialog) => {
    const bucket = extras[kind];
    return bucket ? applyRecord(bucket, key, dialog) : false;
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
        if(change.peerIds) return change.peerIds.includes(targetKey);
        return false;
      }
    }
  );
  const list = (kind, filter, limit) => {
    const items = Object.values(extras[kind] || {}).filter(filter || (() => true))
      .sort((left, right) => (getDialogIndex(right) || 0) - (getDialogIndex(left) || 0));
    return limit ? items.slice(0, limit) : items;
  };

  return {
    getDialog: (peerId) => dialogs[read(peerId)],
    getDialogAccessor: (peerId) => dialogAccessor(peerId),
    getDialogs: () => dialogs,
    getDialogsAccessor: () => accessor((snapshot) => snapshot),
    getFolderDialogs(filterId = FOLDER_ID_ALL, limit, indexKeyOverride) {
      const folderId = filterId ?? FOLDER_ID_ALL;
      const indexKey = indexKeyOverride || getDialogIndexKey(folderId);
      const items = Object.values(dialogs)
        .filter((dialog) => REAL_FOLDERS.has(folderId) ?
          (dialog.folder_id ?? FOLDER_ID_ALL) === folderId :
          getDialogIndex(dialog, indexKey) !== undefined)
        .sort((left, right) => (getDialogIndex(right, indexKey) || 0) - (getDialogIndex(left, indexKey) || 0));
      return limit ? items.slice(0, limit) : items;
    },
    getForumTopic: (peerId, id) => extras.topics[`${peerId}_${id}`],
    getForumTopics: (peerId, limit) => list('topics', (topic) => topic.peerId === peerId && !topic.pFlags?.hidden, limit),
    getSavedDialogs: (limit) => list('saved', undefined, limit),
    getMonoforumDialog: (parentPeerId, peerId) => extras.monoforum[`${parentPeerId}_${peerId}`],
    getMonoforumDialogs: (parentPeerId, limit) => list('monoforum', (dialog) => dialog.parentPeerId === parentPeerId, limit),
    isFolderLoaded: (filterId = FOLDER_ID_ALL) => !!foldersLoaded[filterId ?? FOLDER_ID_ALL],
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
      publish({peerIds});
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
        const current = extras[kind];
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

export const dialogsStore = createDialogsStore();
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
