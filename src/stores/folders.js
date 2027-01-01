import {FOLDER_ID_ALL, FOLDER_ID_ARCHIVE, REAL_FOLDERS} from '@backend/constants';
import {toastNew} from '@components/toast';
import {normalizeKeyedOrder} from '@helpers/array/keyedOrder';
import {createObservableSnapshot} from '@helpers/observableSnapshot';
import deepEqual from '@helpers/object/deepEqual';
import backend, {BACKEND_EVENTS} from '@backend';

async function getNotificationCountForFilter(filterId) {
  const {unreadUnmutedCount, unreadCount, unreadMentionsCount} = await backend.folders.getUnreadCount(filterId);
  return {
    count: filterId === FOLDER_ID_ALL ? unreadUnmutedCount : unreadCount,
    muted: !unreadUnmutedCount && !!unreadCount && !unreadMentionsCount
  };
}

async function getFolderItemsInOrder(folderItems) {
  const filters = new Map();
  const filtersPromises = folderItems
  .filter((item) => item.id)
  .map((item) => backend.folders.get(item.id));
  const filtersArr = (await Promise.all(filtersPromises)).filter(Boolean);
  for(const filter of filtersArr) {
    filters.set(filter.id, filter);
  }

  return folderItems.slice().sort((a, b) => {
    if(!a.id || !b.id) {
      return 0;
    }

    return filters.get(a.id)?.localId - filters.get(b.id)?.localId;
  });
}

function haveSameNotifications(a, b) {
  return a.count === b.count && a.muted === b.muted;
}

function haveSameArrayItems(a, b) {
  if(a === b) {
    return true;
  }
  if(a.length !== b.length) {
    return false;
  }
  for(let i = 0; i < a.length; i++) {
    if(a[i] !== b[i]) {
      return false;
    }
  }
  return true;
}

function reuseUnchangedFolderItem(previous, next) {
  if(!previous) {
    return next;
  }

  const filter = deepEqual(previous.filter, next.filter) ? previous.filter : next.filter;
  if(filter === previous.filter &&
    previous.chatsCount === next.chatsCount &&
    haveSameNotifications(previous.notifications, next.notifications)) {
    return previous;
  }

  return filter === next.filter ? next : {...next, filter};
}

export function createFoldersSource(scope, showToast = toastNew) {
  const getIsPremium = () => (scope ? scope.getPremium() : backend.supports('session.premium') && backend.session.peekPremium());
  const subscribeEvent = (backendEvent, legacyEvent, listener) => {
    if(scope) {
      scope.addEventListener(legacyEvent, listener);
      return;
    }
    backend.events.on(backendEvent, listener);
  };
  const observable = createObservableSnapshot({
    folderItems: [],
    isPremium: scope ? scope.getPremium() : false,
    onClick: undefined,
    selectedFolderId: FOLDER_ID_ALL,
    selectedFolderIndex: -1
  });
  let lastHydrationId = 0;
  let listenersInited = false;
  let orderRequestRevision = 0;
  let pendingAllNotificationsTimer;
  const pendingFolderUnreadIds = new Set();
  let pendingFolderUnreadTimer;

  const setSnapshot = (next) => observable.setSnapshot((current) => {
    const updated = typeof next === 'function' ? next(current) : next;
    if(updated === current) {
      return current;
    }
    const selectedFolderIndex = updated.folderItems.findIndex(({id}) => id === updated.selectedFolderId);
    if(updated.selectedFolderIndex === selectedFolderIndex) {
      return updated;
    }

    return {...updated, selectedFolderIndex};
  });
  const setFolderItems = (folderItems) => setSnapshot((snapshot) => (
    haveSameArrayItems(snapshot.folderItems, folderItems) ? snapshot : {...snapshot, folderItems}
  ));
  const setSelectedFolderId = (next) => setSnapshot((snapshot) => {
    const selectedFolderId = typeof next === 'function' ? next(snapshot.selectedFolderId) : next;
    return selectedFolderId === snapshot.selectedFolderId ? snapshot : {...snapshot, selectedFolderId};
  });
  const setOnClick = (next) => setSnapshot((snapshot) => {
    const onClick = typeof next === 'function' ? next(snapshot.onClick) : next;
    return onClick === snapshot.onClick ? snapshot : {...snapshot, onClick};
  });

  function updateFolderItem(folderId, payload) {
    const snapshot = observable.getSnapshot();
    const index = snapshot.folderItems.findIndex((item) => item.id === folderId);
    if(index === -1) {
      return;
    }

    const currentItem = snapshot.folderItems[index];
    const nextItem = reuseUnchangedFolderItem(currentItem, payload);
    if(nextItem === currentItem) {
      return;
    }

    const folderItems = snapshot.folderItems.slice();
    folderItems[index] = nextItem;
    setFolderItems(folderItems);
  }

  async function updateFolderNotifications(folderId) {
    const snapshot = observable.getSnapshot();
    const item = snapshot.folderItems.find(({id}) => id === folderId);
    if(!item) {
      return;
    }

    updateFolderItem(folderId, {
      ...item,
      notifications: await getNotificationCountForFilter(folderId)
    });
  }

  function scheduleFolderNotifications(folderId) {
    if(pendingFolderUnreadTimer === undefined) {
      void updateFolderNotifications(folderId);
      pendingFolderUnreadTimer = setTimeout(() => {
        pendingFolderUnreadTimer = undefined;
        const ids = Array.from(pendingFolderUnreadIds);
        pendingFolderUnreadIds.clear();
        for(const id of ids) {
          void updateFolderNotifications(id);
        }
      }, 120);
      return;
    }
    pendingFolderUnreadIds.add(folderId);
  }

  function updateAllFolderNotifications() {
    if(pendingAllNotificationsTimer !== undefined) {
      return;
    }
    pendingAllNotificationsTimer = setTimeout(() => {
      pendingAllNotificationsTimer = undefined;
      pendingFolderUnreadIds.clear();
      for(const folderItem of observable.getSnapshot().folderItems) {
        if(folderItem.id) {
          void updateFolderNotifications(folderItem.id);
        }
      }
    }, 150);
  }

  async function makeFolderItemPayload(filter) {
    const [notifications, folder] = await Promise.all([
      getNotificationCountForFilter(filter.id),
      backend.folders.getState(filter.id)
    ]);
    return {
      id: filter.id,
      notifications,
      chatsCount: folder?.dialogs?.length || 0,
      filter
    };
  }

  async function updateOrAddFolder(filter) {
    const payload = await makeFolderItemPayload(filter);
    const snapshot = observable.getSnapshot();
    const existingItem = snapshot.folderItems.find((item) => item.id === filter.id);
    if(existingItem) {
      updateFolderItem(filter.id, payload);
      return;
    }

    setFolderItems(await getFolderItemsInOrder(snapshot.folderItems.concat(payload)));
  }

  function deleteFolder(filterId) {
    const snapshot = observable.getSnapshot();
    const folderItems = snapshot.folderItems.filter((item) => item.id !== filterId);
    if(folderItems.length === snapshot.folderItems.length) {
      return;
    }

    setSnapshot({
      ...snapshot,
      folderItems,
      selectedFolderId: snapshot.selectedFolderId === filterId ? FOLDER_ID_ALL : snapshot.selectedFolderId
    });
  }

  function updateItemsOrder(order) {
    const snapshot = observable.getSnapshot();
    const currentOrder = snapshot.folderItems.map(({id}) => id);
    const normalizedOrder = normalizeKeyedOrder(currentOrder, order, {
      excludedIds: [FOLDER_ID_ARCHIVE],
      lockedIds: getIsPremium() ? [] : [FOLDER_ID_ALL]
    });
    if(haveSameArrayItems(currentOrder, normalizedOrder)) {
      return;
    }
    const itemsById = new Map(snapshot.folderItems.map((item) => [item.id, item]));
    setFolderItems(normalizedOrder.map((id) => itemsById.get(id)));
  }

  async function requestFolderOrder(order) {
    const revision = ++orderRequestRevision;
    const previousOrder = observable.getSnapshot().folderItems.map(({id}) => id);
    updateItemsOrder(order);
    const requestedOrder = observable.getSnapshot().folderItems.map(({id}) => id);
    try {
      await backend.folders.reorder(requestedOrder);
      return true;
    } catch(error) {
      if(revision === orderRequestRevision) {
        updateItemsOrder(previousOrder);
        showToast({langPackKey: 'Error.AnError'});
      }
      return false;
    }
  }

  function initListeners() {
    subscribeEvent(BACKEND_EVENTS.DIALOG_FLUSH, 'dialog_flush', ({dialog}) => {
      if(dialog) {
        updateAllFolderNotifications();
      }
    });
    subscribeEvent(BACKEND_EVENTS.FOLDER_UNREAD, 'folder_unread', (filter) => {
      if(filter.id >= 0) {
        scheduleFolderNotifications(filter.id);
      }
    });
    const onFilterUpsert = (filter) => {
      if(!REAL_FOLDERS.has(filter.id)) {
        return updateOrAddFolder(filter);
      }
    };
    subscribeEvent(BACKEND_EVENTS.FILTER_UPDATE, 'filter_update', onFilterUpsert);
    subscribeEvent(BACKEND_EVENTS.FILTER_NEW, 'filter_new', onFilterUpsert);
    subscribeEvent(BACKEND_EVENTS.FILTER_DELETE, 'filter_delete', (filter) => deleteFolder(filter.id));
    subscribeEvent(BACKEND_EVENTS.FILTER_ORDER, 'filter_order', (order) => {
      orderRequestRevision++;
      updateItemsOrder(order);
    });
    subscribeEvent(BACKEND_EVENTS.FILTER_JOINED, 'filter_joined', (filter) => setSelectedFolderId(filter.id));
    subscribeEvent(BACKEND_EVENTS.PREMIUM_TOGGLE, 'premium_toggle', async(isPremium) => {
      setSnapshot((snapshot) => (snapshot.isPremium === isPremium ? snapshot : {...snapshot, isPremium}));
      if(isPremium) {
        return;
      }

      const selectedFolderId = observable.getSnapshot().selectedFolderId;
      const isFolderAvailable = await backend.folders.isIdAvailable(selectedFolderId);
      if(!isFolderAvailable && observable.getSnapshot().selectedFolderId === selectedFolderId) {
        setSelectedFolderId(FOLDER_ID_ALL);
      }
    });
  }

  async function hydrateFilters(filters) {
    const hydrationId = ++lastHydrationId;
    const folderFilters = filters.filter((filter) => filter.id !== FOLDER_ID_ARCHIVE);
    const items = await Promise.all(folderFilters.map(makeFolderItemPayload));
    const orderedItems = await getFolderItemsInOrder(items);
    if(hydrationId !== lastHydrationId) {
      return;
    }

    const currentItems = new Map(observable.getSnapshot().folderItems.map((item) => [item.id, item]));
    setFolderItems(orderedItems.map((item) => reuseUnchangedFolderItem(currentItems.get(item.id), item)));
    if(!listenersInited) {
      listenersInited = true;
      const isPremium = getIsPremium();
      setSnapshot((snapshot) => (snapshot.isPremium === isPremium ? snapshot : {...snapshot, isPremium}));
      initListeners();
    }
  }

  return {
    applyFolderOrder: updateItemsOrder,
    getSnapshot: observable.getSnapshot,
    hydrateFilters,
    requestFolderOrder,
    setOnClick,
    setSelectedFolderId,
    subscribe: observable.subscribe
  };
}

const foldersSource = createFoldersSource();
export {foldersSource};
