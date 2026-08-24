var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import copy from '@helpers/object/copy';
import { FOLDER_ID_ALL, FOLDER_ID_ARCHIVE, REAL_FOLDERS } from '@appManagers/constants';
import {mergeKeyedSuborder} from '@helpers/array/keyedOrder';
const CATEGORY_SUMMARIES = [
    ['contacts', 'FilterAllContacts'],
    ['non_contacts', 'FilterAllNonContacts'],
    ['groups', 'FilterAllGroups'],
    ['broadcasts', 'FilterAllChannels'],
    ['bots', 'FilterAllBots']
];
function getFilterFlags(filter) {
    return filter.pFlags || {};
}
export function createEmptyFolder() {
    return {
        _: 'dialogFilter',
        id: 0,
        title: { _: 'textWithEntities', text: '', entities: [] },
        pFlags: {},
        pinned_peers: [],
        include_peers: [],
        exclude_peers: [],
        pinnedPeerIds: [],
        includePeerIds: [],
        excludePeerIds: []
    };
}
export function getFolderSummary(filter, counts) {
    if (filter.id === FOLDER_ID_ALL)
        return [];
    const flags = getFilterFlags(filter);
    const enabled = CATEGORY_SUMMARIES.filter(([flag]) => !!flags[flag]);
    if (enabled.length === 1) {
        return [{ key: enabled[0][1] }];
    }
    if (!counts)
        return [];
    const summary = [];
    if (counts.chats)
        summary.push({ key: 'Chats', args: [counts.chats] });
    if (counts.channels)
        summary.push({ key: 'Channels', args: [counts.channels] });
    if (counts.groups)
        summary.push({ key: 'Groups', args: [counts.groups] });
    return summary;
}
function suggestedFilter(suggested) {
    return suggested.filter;
}
function clearSuggestedPeers(filter) {
    const next = copy(filter);
    const dialogFilter = next;
    dialogFilter.includePeerIds = [];
    dialogFilter.excludePeerIds = [];
    dialogFilter.pinnedPeerIds = [];
    dialogFilter.include_peers = [];
    dialogFilter.exclude_peers = [];
    dialogFilter.pinned_peers = [];
    return next;
}
export function createChatFoldersController(options) {
    var _a;
    const listeners = new Set();
    let disposed = false;
    let isReady = false;
    let isAdding = false;
    let tabsInSidebar = (_a = options.tabsInSidebar) !== null && _a !== void 0 ? _a : false;
    let canCreateFolder = true;
    let folders = [];
    let suggested = [];
    const getSnapshot = () => ({
        folders: folders.slice(),
        suggested: suggested.slice(),
        isReady,
        isAdding,
        tabsInSidebar,
        canCreateFolder
    });
    const emit = () => {
        if (disposed)
            return;
        const snapshot = getSnapshot();
        listeners.forEach((listener) => listener(snapshot));
    };
    const countFolderDialogs = (filter) => __awaiter(this, void 0, void 0, function* () {
        const dialogs = yield options.managers.dialogsStorage.getFolderDialogs(filter.id);
        let chats = 0;
        let channels = 0;
        let groups = 0;
        yield Promise.all(dialogs.map((_a) => __awaiter(this, [_a], void 0, function* ({ peerId }) {
            if (peerId === undefined)
                return;
            if (yield options.managers.appPeersManager.isAnyGroup(peerId))
                groups++;
            else if (yield options.managers.appPeersManager.isBroadcast(peerId))
                channels++;
            else
                chats++;
        })));
        return { chats, channels, groups };
    });
    const createFolderItem = (filter) => __awaiter(this, void 0, void 0, function* () {
        const summary = getFolderSummary(filter);
        if (filter.id === FOLDER_ID_ALL)
            return { filter, summary };
        if (summary.length)
            return { filter, summary };
        return { filter, summary: getFolderSummary(filter, yield countFolderDialogs(filter)) };
    });
    const createSuggestedItem = (nextSuggested) => __awaiter(this, void 0, void 0, function* () {
        return ({
            suggested: nextSuggested,
            filter: suggestedFilter(nextSuggested),
            summary: getFolderSummary(suggestedFilter(nextSuggested)),
            isAdding: false
        });
    });
    const updateCanCreate = () => __awaiter(this, void 0, void 0, function* () {
        const [limit, filters] = yield Promise.all([
            options.managers.apiManager.getLimit('folders'),
            options.managers.filtersStorage.getDialogFilters()
        ]);
        canCreateFolder = filters.filter((filter) => !REAL_FOLDERS.has(filter.id)).length < limit;
        emit();
        return canCreateFolder;
    });
    return {
        getSnapshot,
        subscribe(listener) {
            listeners.add(listener);
            listener(getSnapshot());
            return () => listeners.delete(listener);
        },
        load() {
            return __awaiter(this, void 0, void 0, function* () {
                const filters = yield options.payload.filters;
                if (disposed)
                    return;
                folders = (yield Promise.all(filters.filter((filter) => filter.id !== FOLDER_ID_ARCHIVE).map(createFolderItem)));
                isReady = true;
                emit();
                yield Promise.all([updateCanCreate(), this.refreshSuggested()]);
            });
        },
        refreshSuggested() {
            return __awaiter(this, void 0, void 0, function* () {
                const nextSuggested = yield options.managers.filtersStorage.getSuggestedDialogsFilters();
                if (disposed)
                    return;
                suggested = yield Promise.all(nextSuggested.map(createSuggestedItem));
                emit();
            });
        },
        canCreate() {
            return __awaiter(this, void 0, void 0, function* () {
                return updateCanCreate();
            });
        },
        addSuggested(filterId) {
            return __awaiter(this, void 0, void 0, function* () {
                if (isAdding || !(yield updateCanCreate()))
                    return false;
                const item = suggested.find(({ filter }) => filter.id === filterId);
                if (!item)
                    return false;
                isAdding = true;
                item.isAdding = true;
                emit();
                try {
                    yield options.managers.filtersStorage.createDialogFilter(clearSuggestedPeers(item.filter), true);
                    suggested = suggested.filter((current) => current !== item);
                    yield updateCanCreate();
                    emit();
                    return true;
                }
                finally {
                    isAdding = false;
                    item.isAdding = false;
                    emit();
                }
            });
        },
        updateFilter(filter) {
            return __awaiter(this, void 0, void 0, function* () {
                const item = folders.find(({ filter: current }) => current.id === filter.id);
                if (!item)
                    return;
                const next = yield createFolderItem(filter);
                item.filter = next.filter;
                item.summary = next.summary;
                emit();
            });
        },
        deleteFilter(filterId) {
            folders = folders.filter(({ filter }) => filter.id !== filterId);
            emit();
        },
        applyOrder(filterIds) {
            const currentOrder = folders.map(({filter}) => filter.id);
            const order = mergeKeyedSuborder(currentOrder, filterIds, {excludedIds: [FOLDER_ID_ARCHIVE]});
            const byId = new Map(folders.map((item) => [item.filter.id, item]));
            folders = order.map((filterId) => byId.get(filterId)).filter((item) => !!item);
            emit();
        },
        commitOrder(filterIds) {
            return __awaiter(this, void 0, void 0, function* () {
                const currentOrder = folders.map(({filter}) => filter.id);
                const order = mergeKeyedSuborder(currentOrder, filterIds, {excludedIds: [FOLDER_ID_ARCHIVE]});
                this.applyOrder(order);
                yield options.managers.filtersStorage.updateDialogFiltersOrder(order);
            });
        },
        setTabsInSidebar(value) {
            tabsInSidebar = value;
            emit();
        },
        dispose() {
            disposed = true;
            listeners.clear();
        }
    };
}
