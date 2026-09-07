import getDialogIndex from '@appManagers/utils/dialogs/getDialogIndex';
import {FOLDER_ID_ALL} from '@appManagers/constants';
import {createObservableSnapshot, createSnapshotAccessor} from '@helpers/observableSnapshot';
import reconcileValue from '@helpers/object/reconcileValue';
import deepEqual from '@helpers/object/deepEqual';

const read = (value) => typeof value === 'function' ? value() : value;

export function createDialogsStore() {
  const dialogs = {};
  const foldersLoaded = {};
  const source = createObservableSnapshot({change: undefined, foldersLoaded, revision: 0, value: dialogs});
  const publish = (change) => source.setSnapshot((snapshot) => ({
    change,
    foldersLoaded,
    revision: snapshot.revision + 1,
    value: dialogs
  }));
  const applyDialog = (peerId, dialog) => {
    const current = dialogs[peerId];
    if(dialog === undefined) {
      if(current === undefined) return false;
      delete dialogs[peerId];
      return true;
    }
    if(deepEqual(current, dialog)) return false;
    dialogs[peerId] = reconcileValue(current, dialog);
    return true;
  };
  const accessor = (select) => createSnapshotAccessor(source, ({value}) => select(value));

  return {
    getDialog: (peerId) => dialogs[read(peerId)],
    getDialogAccessor: (peerId) => accessor((snapshot) => snapshot[read(peerId)]),
    getDialogs: () => dialogs,
    getDialogsAccessor: () => accessor((snapshot) => snapshot),
    getFolderDialogs(filterId = FOLDER_ID_ALL, limit) {
      const folderId = filterId ?? FOLDER_ID_ALL;
      const list = Object.values(dialogs)
        .filter((dialog) => (dialog.folder_id ?? FOLDER_ID_ALL) === folderId)
        .sort((left, right) => (getDialogIndex(right) || 0) - (getDialogIndex(left) || 0));
      return limit ? list.slice(0, limit) : list;
    },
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
export const getFolderDialogs = (filterId, limit) => dialogsStore.getFolderDialogs(filterId, limit);
export const isFolderLoaded = (filterId) => dialogsStore.isFolderLoaded(filterId);
export const reconcileDialog = (peerId, dialog) => dialogsStore.reconcileDialog(peerId, dialog);
export const reconcileDialogs = (dialogs) => dialogsStore.reconcileDialogs(dialogs);
export const setFolderLoaded = (filterId, loaded) => dialogsStore.setFolderLoaded(filterId, loaded);
