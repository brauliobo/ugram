import copy from '@helpers/object/copy';
import {mergeKeyedSuborder} from '@helpers/array/keyedOrder';
import backend from '@backend';
import {FOLDER_ID_ALL, FOLDER_ID_ARCHIVE, REAL_FOLDERS} from '@backend/constants';
const CATEGORY_SUMMARIES = [
    ['contacts', 'FilterAllContacts'],
    ['non_contacts', 'FilterAllNonContacts'],
    ['groups', 'FilterAllGroups'],
    ['broadcasts', 'FilterAllChannels'],
    ['bots', 'FilterAllBots']
];
export function createEmptyFolder() {
    return backend.model.dialog.createEmptyFolder();
}
function getFolderSummary(filter, counts) {
    if (filter.id === FOLDER_ID_ALL)
        return [];
    const enabled = CATEGORY_SUMMARIES.filter(([flag]) => backend.model.dialog.hasFolderFlag(filter, flag));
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
    const next = backend.model.dialog.withFolderPeers(copy(filter), {
        pinned: [],
        included: [],
        excluded: []
    });
    next.includePeerIds = [];
    next.excludePeerIds = [];
    next.pinnedPeerIds = [];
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
    const countFolderDialogs = async(filter) => {
        const {dialogs} = await backend.dialogs.list({folderId: filter.id, cachedOnly: true});
        let chats = 0;
        let channels = 0;
        let groups = 0;
        await Promise.all(dialogs.map(async({ peerId }) => {
            if (peerId === undefined)
                return;
            const peer = await backend.peers.get(peerId);
            if (backend.model.peer.isAnyGroup(peer))
                groups++;
            else if (backend.model.peer.isBroadcastChannel(peer))
                channels++;
            else
                chats++;
        }));
        return { chats, channels, groups };
    };
    const createFolderItem = async(filter) => {
        const summary = getFolderSummary(filter);
        if (filter.id === FOLDER_ID_ALL)
            return { filter, summary };
        if (summary.length)
            return { filter, summary };
        return { filter, summary: getFolderSummary(filter, await countFolderDialogs(filter)) };
    };
    const createSuggestedItem = async(nextSuggested) => {
        return ({
            suggested: nextSuggested,
            filter: suggestedFilter(nextSuggested),
            summary: getFolderSummary(suggestedFilter(nextSuggested)),
            isAdding: false
        });
    };
    const updateCanCreate = async() => {
        const [limits, filters] = await Promise.all([
            backend.session.getLimits(),
            backend.folders.list()
        ]);
        const limit = limits.folders;
        canCreateFolder = filters.filter((filter) => !REAL_FOLDERS.has(filter.id)).length < limit;
        emit();
        return canCreateFolder;
    };
    return {
        getSnapshot,
        subscribe(listener) {
            listeners.add(listener);
            listener(getSnapshot());
            return () => listeners.delete(listener);
        },
        async load() {
                const filters = await options.payload.filters;
                if (disposed)
                    return;
                folders = (await Promise.all(filters.filter((filter) => filter.id !== FOLDER_ID_ARCHIVE).map(createFolderItem)));
                isReady = true;
                emit();
                await Promise.all([updateCanCreate(), this.refreshSuggested()]);
            },
        async refreshSuggested() {
                const nextSuggested = await backend.folders.getSuggested();
                if (disposed)
                    return;
                suggested = await Promise.all(nextSuggested.map(createSuggestedItem));
                emit();
            },
        async canCreate() {
                return updateCanCreate();
            },
        async addSuggested(filterId) {
                if (isAdding || !(await updateCanCreate()))
                    return false;
                const item = suggested.find(({ filter }) => filter.id === filterId);
                if (!item)
                    return false;
                isAdding = true;
                item.isAdding = true;
                emit();
                try {
                    await backend.folders.create({folder: clearSuggestedPeers(item.filter), prepend: true});
                    suggested = suggested.filter((current) => current !== item);
                    await updateCanCreate();
                    emit();
                    return true;
                }
                finally {
                    isAdding = false;
                    item.isAdding = false;
                    emit();
                }
            },
        async updateFilter(filter) {
                if (filter.id === FOLDER_ID_ARCHIVE)
                    return;
                const next = await createFolderItem(filter);
                if (disposed)
                    return;
                const item = folders.find(({ filter: current }) => current.id === filter.id);
                if (!item) {
                    const list = await backend.folders.list();
                    if (disposed || folders.some(({ filter: current }) => current.id === filter.id))
                        return;
                    folders = folders.concat(next);
                    this.applyOrder(list.map(({ id }) => id));
                    return;
                }
                folders = folders.map((current) => current === item ? {
                    ...current,
                    filter: next.filter,
                    summary: next.summary
                } : current);
                emit();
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
        async commitOrder(filterIds) {
                const currentOrder = folders.map(({filter}) => filter.id);
                const order = mergeKeyedSuborder(currentOrder, filterIds, {excludedIds: [FOLDER_ID_ARCHIVE]});
                this.applyOrder(order);
                await backend.folders.reorder(order);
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
