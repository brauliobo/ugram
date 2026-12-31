import appDialogsManager from '@lib/appDialogsManager';
import {FOLDER_ID_ARCHIVE} from '@appManagers/constants';
import backend from '@backend';

function createDialogList(filterId) {
  if(!appDialogsManager.xds[filterId]) {
    const {ul, scrollable} = appDialogsManager.l({
      title: undefined,
      id: filterId,
      localId: filterId
    });
    scrollable.append(ul);
  }

  const list = appDialogsManager.xds[filterId];
  const listeners = new Set();
  const notify = () => {
    const count = list.sortedList.list.querySelectorAll('.chatlist-chat').length;
    listeners.forEach((listener) => listener(count));
  };
  const observer = new MutationObserver(notify);
  observer.observe(list.sortedList.list, {childList: true, subtree: true});

  return {
    scrollable: list.scrollable,
    clear: () => list.clear(),
    subscribe(listener) {
      listeners.add(listener);
      notify();
      return () => listeners.delete(listener);
    },
    destroy() {
      observer.disconnect();
      listeners.clear();
      list.destroy();
      delete appDialogsManager.xds[filterId];
    }
  };
}

export function createArchivedAdapter(options = {}) {
  return {
    getCurrentFilterId: () => appDialogsManager.filterId,
    createDialogList,
    setActiveFilter: (filterId) => appDialogsManager.setFilterIdAndChangeTab(filterId),
    markAllAsRead: () => backend.dialogs.markFolderAsRead(FOLDER_ID_ARCHIVE, true),
    openSettings: () => options.openSettings?.()
  };
}

export const ARCHIVED_FILTER_ID = FOLDER_ID_ARCHIVE;
