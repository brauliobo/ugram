var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { createEffect, createMemo, createRoot, createSignal, untrack } from 'solid-js';
import { createStore, reconcile } from 'solid-js/store';
import rootScope from '@lib/rootScope';
import { FOLDER_ID_ALL, FOLDER_ID_ARCHIVE, REAL_FOLDERS } from '@appManagers/constants';
import {normalizeKeyedOrder} from '@helpers/array/keyedOrder';
import {toastNew} from '@components/toast';
function getNotificationCountForFilter(filterId, managers) {
    return __awaiter(this, void 0, void 0, function* () {
        const { unreadUnmutedCount, unreadCount, unreadMentionsCount } = yield managers.dialogsStorage.getFolderUnreadCount(filterId);
        return {
            count: filterId === FOLDER_ID_ALL ? unreadUnmutedCount : unreadCount,
            muted: !unreadUnmutedCount && !!unreadCount && !unreadMentionsCount
        };
    });
}
function getFolderItemsInOrder(folderItems, managers) {
    return __awaiter(this, void 0, void 0, function* () {
        const filters = new Map();
        const filtersPromises = folderItems
            .filter((item) => item.id)
            .map((item) => managers.filtersStorage.getFilter(item.id));
        const filtersArr = (yield Promise.all(filtersPromises)).filter(Boolean);
        for (const filter of filtersArr) {
            filters.set(filter.id, filter);
        }
        return folderItems.sort((a, b) => {
            var _a, _b;
            if (!a.id || !b.id)
                return 0;
            return ((_a = filters.get(a.id)) === null || _a === void 0 ? void 0 : _a.localId) - ((_b = filters.get(b.id)) === null || _b === void 0 ? void 0 : _b.localId);
        });
    });
}
const useFoldersStore = createRoot(() => {
    const [selectedFolderId, _setSelectedFolderId] = createSignal(FOLDER_ID_ALL);
    const [folderItems, setFolderItems] = createStore([]);
    const selectedFolderIndex = createMemo(() => folderItems.findIndex(({ id }) => id === selectedFolderId()));
    let setSelectedFolderId;
    const [onClick, setOnClick] = createSignal();
    createEffect(() => {
        setSelectedFolderId = onClick();
    });
    function updateFolderItem(folderId, payload) {
        const idx = folderItems.findIndex((item) => item.id === folderId);
        if (idx === -1) {
            return;
        }
        const folderItem = folderItems[idx];
        setFolderItems(idx, reconcile(Object.assign(Object.assign({}, folderItem), payload)));
    }
    function updateFolderNotifications(folderId) {
        return __awaiter(this, void 0, void 0, function* () {
            updateFolderItem(folderId, {
                notifications: yield getNotificationCountForFilter(folderId, rootScope.managers)
            });
        });
    }
    function updateAllFolderNotifications() {
        for (const folderItem of folderItems) {
            if (!folderItem.id)
                continue;
            updateFolderNotifications(folderItem.id);
        }
    }
    function makeFolderItemPayload(filter) {
        return __awaiter(this, void 0, void 0, function* () {
            var _a;
            const [notifications, folder] = yield Promise.all([
                getNotificationCountForFilter(filter.id, rootScope.managers),
                rootScope.managers.dialogsStorage.getFolder(filter.id)
            ]);
            return {
                id: filter.id,
                notifications: notifications,
                chatsCount: ((_a = folder === null || folder === void 0 ? void 0 : folder.dialogs) === null || _a === void 0 ? void 0 : _a.length) || 0,
                filter
            };
        });
    }
    function updateOrAddFolder(filter) {
        return __awaiter(this, void 0, void 0, function* () {
            const items = [...folderItems];
            const existingItem = items.find((item) => item.id === filter.id);
            if (existingItem) {
                updateFolderItem(filter.id, yield makeFolderItemPayload(filter));
                return;
            }
            const [payload, orderedFolderItems] = yield Promise.all([
                makeFolderItemPayload(filter),
                getFolderItemsInOrder(items, rootScope.managers)
            ]);
            items.push(payload);
            setFolderItems(orderedFolderItems);
        });
    }
    function deleteFolder(filterId) {
        const items = [...folderItems];
        const existingItemIndex = items.findIndex((item) => item.id === filterId);
        if (existingItemIndex === -1)
            return;
        items.splice(existingItemIndex, 1);
        const length = items.length;
        setFolderItems(items);
        const selectedId = untrack(selectedFolderId);
        if (length >= selectedId || selectedId === filterId) {
            setSelectedFolderId(0);
        }
    }
    function updateItemsOrder(order) {
        const currentOrder = folderItems.map(({ id }) => id);
        order = normalizeKeyedOrder(currentOrder, order, {
            excludedIds: [FOLDER_ID_ARCHIVE],
            lockedIds: rootScope.getPremium() ? [] : [FOLDER_ID_ALL]
        });
        const items = [...folderItems];
        const orderById = new Map(order.map((id, index) => [id, index]));
        items.sort((a, b) => {
            return orderById.get(a.id) - orderById.get(b.id);
        });
        setFolderItems(items);
    }
    let orderRequestRevision = 0;
    function requestFolderOrder(order) {
        return __awaiter(this, void 0, void 0, function* () {
            const revision = ++orderRequestRevision;
            const previousOrder = folderItems.map(({ id }) => id);
            updateItemsOrder(order);
            const requestedOrder = folderItems.map(({ id }) => id);
            try {
                yield rootScope.managers.filtersStorage.updateDialogFiltersOrder(requestedOrder);
                return true;
            }
            catch(error) {
                if(revision === orderRequestRevision) {
                    updateItemsOrder(previousOrder);
                    toastNew({langPackKey: 'Error.AnError'});
                }
                return false;
            }
        });
    }
    let lastHydrationId = 0;
    let listenersInited = false;
    function hydrateFilters(filters) {
        return __awaiter(this, void 0, void 0, function* () {
            const hydrationId = ++lastHydrationId;
            const folderFilters = filters.filter((filter) => filter.id !== FOLDER_ID_ARCHIVE);
            const items = yield Promise.all(folderFilters.map(makeFolderItemPayload));
            const orderedItems = yield getFolderItemsInOrder(items, rootScope.managers);
            if (hydrationId !== lastHydrationId) {
                return;
            }
            setFolderItems(orderedItems);
            if (!listenersInited) {
                listenersInited = true;
                initListeners();
            }
        });
    }
    function initListeners() {
        rootScope.addEventListener('dialog_flush', ({ dialog }) => {
            if (!dialog)
                return;
            updateAllFolderNotifications();
        });
        rootScope.addEventListener('folder_unread', (filter) => {
            if (filter.id < 0)
                return;
            updateFolderNotifications(filter.id);
        });
        const onFilterUpsert = (filter) => {
            if (REAL_FOLDERS.has(filter.id))
                return;
            return updateOrAddFolder(filter);
        };
        rootScope.addEventListener('filter_update', onFilterUpsert);
        rootScope.addEventListener('filter_new', onFilterUpsert);
        rootScope.addEventListener('filter_delete', (filter) => {
            deleteFolder(filter.id);
        });
        rootScope.addEventListener('filter_order', (order) => {
            updateItemsOrder(order);
        });
        rootScope.addEventListener('filter_joined', (filter) => {
            setSelectedFolderId(filter.id);
        });
        rootScope.addEventListener('premium_toggle', (isPremium) => __awaiter(this, void 0, void 0, function* () {
            if (isPremium) {
                return;
            }
            const isFolderAvailable = yield rootScope.managers.filtersStorage.isFilterIdAvailable(selectedFolderId());
            if (!isFolderAvailable) {
                setSelectedFolderId(FOLDER_ID_ALL);
            }
        }));
    }
    return {
        selectedFolderId,
        setSelectedFolderId: _setSelectedFolderId,
        selectedFolderIndex,
        folderItems,
        hydrateFilters,
        applyFolderOrder: updateItemsOrder,
        requestFolderOrder,
        onClick,
        setOnClick
    };
});
export default function useFolders() {
    return useFoldersStore;
}
