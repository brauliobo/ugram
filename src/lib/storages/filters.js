import forEachReverse from '@helpers/array/forEachReverse';
import copy from '@helpers/object/copy';
import { AppManager } from '@appManagers/manager';
import findAndSplice from '@helpers/array/findAndSplice';
import assumeType from '@helpers/assumeType';
import { FOLDER_ID_ALL, FOLDER_ID_ARCHIVE, REAL_FOLDERS, START_LOCAL_ID } from '@appManagers/constants';
import makeError from '@helpers/makeError';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import { isDialog } from '@appManagers/utils/dialogs/isDialog';
import {DialogFilterOrderWriter, getCanonicalDialogFilterOrder, getServerDialogFilterOrder, mergeServerDialogFilterOrder} from '@lib/storages/dialogFilterOrder';
const convertment = [
    ['pinned_peers', 'pinnedPeerIds'],
    ['exclude_peers', 'excludePeerIds'],
    ['include_peers', 'includePeerIds']
];
const PREPENDED_FILTERS = REAL_FOLDERS.size;
const LOCAL_FILTER = {
    _: 'dialogFilter',
    pFlags: {},
    id: 0,
    title: { _: 'textWithEntities', text: '', entities: [] },
    excludePeerIds: [],
    includePeerIds: [],
    pinnedPeerIds: []
};
export default class FiltersStorage extends AppManager {
    constructor() {
        super(...arguments);
        // private getLocalFilter(id: number) {
        //   return this.filters[id] ??= this.generateLocalFilter(id);
        // }
        this.clear = (init) => {
            if (!init) {
                // safeReplaceObject(this.filters, {});
                this.reloadedPeerIds.clear();
                this.clearFilters();
            }
            else {
                this.filters = {};
                this.filtersArr = [];
                this.peerRefs = new Map();
                this.reloadedPeerIds = new Set();
                this.localFilters = {};
                for (const filterId of REAL_FOLDERS) {
                    this.localFilters[filterId] = this.generateLocalFilter(filterId);
                }
            }
            this.localId = START_LOCAL_ID;
        };
        this.onUpdateDialogFilter = (update) => {
            if (update.filter) {
                this.saveDialogFilter(this.fromServerFilter(update.filter));
            }
            else if (this.filters[update.id]) { // Папка удалена
                // this.getDialogFilters(true);
                this.rootScope.dispatchEvent('filter_delete', this.filters[update.id]);
                delete this.filters[update.id];
                findAndSplice(this.filtersArr, (filter) => filter.id === update.id);
            }
            this.pushToState();
        };
        this.onUpdateDialogFilters = (update) => {
            // console.warn('updateDialogFilters', update);
            const oldFilters = copy(this.filters);
            this.getDialogFilters(true).then((filters) => {
                for (const _filterId in oldFilters) {
                    const filterId = +_filterId;
                    if (!filters.find((filter) => filter.id === filterId)) { // * deleted
                        this.onUpdateDialogFilter({ _: 'updateDialogFilter', id: filterId });
                    }
                }
                this.onUpdateDialogFilterOrder({ _: 'updateDialogFilterOrder', order: filters.map((filter) => filter.id) });
            });
        };
        this.onUpdateDialogFilterOrder = (update) => {
            if(this.pendingDialogFilterOrder) {
                this.applyDialogFilterOrder(this.pendingDialogFilterOrder);
                return;
            }
            const order = mergeServerDialogFilterOrder(
                this.getCurrentDialogFilterOrder(),
                update.order,
                (id) => this.appUgramManager.isLocalDialogFilterId(id),
                this.rootScope.getPremium()
            );
            this.applyDialogFilterOrder(order);
        };
        this.applyDialogFilterOrder = (order) => {
            this.localId = START_LOCAL_ID;
            order.forEach((filterId) => {
                const filter = this.filters[filterId];
                if(!filter)
                    return;
                delete filter.localId;
                this.setLocalId(filter, false);
            });
            this.filtersArr.sort((a, b) => a.localId - b.localId);
            this.rootScope.dispatchEvent('filter_order', order);
            this.pushToState();
        };
    }
    after() {
        this.clear(true);
        this.dialogFilterOrderWriter = new DialogFilterOrderWriter((order) => this.persistDialogFilterOrder(order));
        this.apiUpdatesManager.addMultipleEventsListeners({
            updateDialogFilter: this.onUpdateDialogFilter,
            updateDialogFilters: this.onUpdateDialogFilters,
            updateDialogFilterOrder: this.onUpdateDialogFilterOrder
        });
        // delete peers when dialog is being dropped
        /* rootScope.addEventListener('peer_deleted', (peerId) => {
          for(const filterId in this.filters) {
            const filter = this.filters[filterId];
            let modified = false;
            [filter.pinned_peers, filter.include_peers, filter.exclude_peers].forEach((arr) => {
              forEachReverse(arr, (inputPeer, idx) => {
                if(getPeerId(inputPeer) === peerId) {
                  arr.splice(idx, 1);
                  modified = true;
                }
              });
            });
    
            if(modified) {
              this.saveDialogFilter(filter, true);
            }
          }
        }); */
        this.rootScope.addEventListener('premium_toggle', () => {
            this.onUpdateDialogFilters({ _: 'updateDialogFilters' });
        });
        this.rootScope.addEventListener('managers_ready', () => {
            this.appUgramManager.getLocalDialogFilters().then((localFilters) => {
                localFilters.forEach((filter) => this.saveDialogFilter(filter, false, true));
            }).catch(() => { });
        });
        return this.appStateManager.getState().then((state) => {
            this.tagsEnabled = state.folderTagsEnabled;
            const filtersArr = this.prependFilters(state.filtersArr);
            filtersArr.map((filter) => {
                this.saveDialogFilter(this.fromServerFilter(filter), false, true);
            });
        });
    }
    /**
     * ! use it only with saving
     */
    prependFilters(filters) {
        filters = filters.slice();
        const allChatsFilter = this.localFilters[FOLDER_ID_ALL];
        const archiveFilter = this.localFilters[FOLDER_ID_ARCHIVE];
        const allChatsFilterIndex = filters.findIndex((filter) => filter._ === 'dialogFilterDefault' || filter.id === FOLDER_ID_ALL);
        if (allChatsFilterIndex !== -1)
            filters[allChatsFilterIndex] = allChatsFilter;
        else
            filters.unshift(allChatsFilter);
        findAndSplice(filters, (filter) => filter.id === FOLDER_ID_ARCHIVE);
        filters.splice(/* 1 */ filters[0] === allChatsFilter ? 1 : 0, 0, archiveFilter);
        this.localId = START_LOCAL_ID;
        filters.forEach((filter) => {
            delete filter.localId;
        });
        return filters;
    }
    generateLocalFilter(id) {
        const filter = Object.assign(Object.assign({}, copy(LOCAL_FILTER)), { id });
        if (id === FOLDER_ID_ALL) {
            filter.pFlags.exclude_archived = true;
        }
        else if (id === FOLDER_ID_ARCHIVE) {
            filter.pFlags.exclude_unarchived = true;
        }
        if (REAL_FOLDERS.has(id)) {
            filter.pinnedPeerIds = this.dialogsStorage.getPinnedOrders(id);
        }
        return filter;
    }
    pushToState() {
        const stateFilters = this.filtersArr.map((filter) => {
            if (REAL_FOLDERS.has(filter.id)) {
                return filter;
            }
            const serialized = copy(filter);
            convertment.forEach(([from, to]) => {
                serialized[from] = serialized[to].map((peerId) => this.resolveInputPeerById(peerId));
            });
            return serialized;
        });
        this.appStateManager.pushToState('filtersArr', stateFilters);
    }
    testDialogForFilter(dialog, filter) {
        var _a, _b;
        if (!filter || !isDialog(dialog)) {
            return true;
        }
        const { peerId } = dialog;
        if (REAL_FOLDERS.has(filter.id)) {
            return dialog.folder_id === filter.id && this.dialogsStorage.canSaveDialog(peerId, dialog);
        }
        // * check whether dialog exists
        if (!this.appMessagesManager.getDialogOnly(peerId)) {
            return false;
        }
        // exclude_peers
        if ((_a = filter.excludePeerIds) === null || _a === void 0 ? void 0 : _a.includes(peerId)) {
            return false;
        }
        // include_peers
        if ((_b = filter.includePeerIds) === null || _b === void 0 ? void 0 : _b.includes(peerId)) {
            return true;
        }
        const pFlags = filter.pFlags;
        if (!pFlags) {
            return true;
        }
        // exclude_archived
        if (pFlags.exclude_archived && dialog.folder_id === FOLDER_ID_ARCHIVE) {
            return false;
        }
        // exclude_read
        if (pFlags.exclude_read && !this.appMessagesManager.isDialogUnread(dialog)) {
            return false;
        }
        // exclude_muted
        if (pFlags.exclude_muted && this.appNotificationsManager.isPeerLocalMuted({ peerId }) && !(dialog.unread_mentions_count && dialog.unread_count)) {
            return false;
        }
        if (this.appPeersManager.isAnyChat(peerId)) {
            // broadcasts
            if (pFlags.broadcasts && this.appPeersManager.isBroadcast(peerId)) {
                return true;
            }
            // groups
            if (pFlags.groups && this.appPeersManager.isAnyGroup(peerId)) {
                return true;
            }
        }
        else {
            const userId = peerId.toUserId();
            // bots
            if (this.appUsersManager.isBot(userId)) {
                return !!pFlags.bots;
            }
            // non_contacts
            if (pFlags.non_contacts && !this.appUsersManager.isContact(userId)) {
                return true;
            }
            // contacts
            if (pFlags.contacts && this.appUsersManager.isContact(userId)) {
                return true;
            }
        }
        return false;
    }
    testDialogForFilterId(dialog, filterId) {
        return this.testDialogForFilter(dialog, this.filters[filterId]);
    }
    getFilter(filterId) {
        return this.filters[filterId];
    }
    getFilters() {
        return this.filters;
    }
    clearFilters() {
        const filters = this.getFilters();
        for (const filterId in filters) { // delete filters
            if (REAL_FOLDERS.has(+filterId)) {
                continue;
            }
            this.onUpdateDialogFilter({
                _: 'updateDialogFilter',
                id: +filterId
            });
        }
    }
    async setDialogPinned(peerId, filterId, pinned) {
        const filter = this.filters[filterId];
        const index = filter.pinnedPeerIds.indexOf(peerId);
        const wasPinned = index !== -1;
        if(wasPinned === pinned) return;
        if(wasPinned) {
            filter.pinnedPeerIds.splice(index, 1);
        } else {
            if (filter.pinnedPeerIds.length >= (await this.apiManager.getLimit('folderPin'))) {
                return Promise.reject(makeError('PINNED_DIALOGS_TOO_MUCH'));
            }
            filter.pinnedPeerIds.unshift(peerId);
        }
        return this.updateDialogFilter(filter);
    }
    createDialogFilter(filter, prepend) {
        if (this.appUgramManager.isLocalFiltersEnabled()) {
            return this.appUgramManager.createLocalDialogFilter(filter, prepend).then((next) => {
                this.saveDialogFilter(next, true);
                return next;
            });
        }
        const maxId = Math.max(1, ...Object.keys(this.filters).map((i) => +i));
        filter = copy(filter);
        filter.id = maxId + 1;
        return this.updateDialogFilter(filter, undefined, prepend);
    }
    updateDialogFilter(filter, remove = false, prepend = false) {
        const apiFilter = remove ? undefined : this.getOutputDialogFilter(filter);
        if (this.appUgramManager.isLocalDialogFilterId(filter.id)) {
            return this.appUgramManager.updateLocalDialogFilter(apiFilter || filter, remove).then((next) => {
                if (remove) {
                    this.onUpdateDialogFilter({
                        _: 'updateDialogFilter',
                        id: next.id
                    });
                }
                else {
                    this.saveDialogFilter(this.fromServerFilter(next));
                    this.pushToState();
                }
                return next;
            });
        }
        return this.apiManager.invokeApi('messages.updateDialogFilter', {
            id: filter.id,
            filter: apiFilter
        }).then(() => {
            if (remove) {
                this.onUpdateDialogFilter({
                    _: 'updateDialogFilter',
                    id: filter.id
                });
            }
            else {
                this.saveDialogFilter(copy(filter));
                this.pushToState();
            }
            if (prepend) {
                const f = Object.values(this.filters);
                const order = f.sort((a, b) => a.localId - b.localId).map((filter) => filter.id);
                indexOfAndSplice(order, filter.id);
                indexOfAndSplice(order, FOLDER_ID_ARCHIVE);
                order.splice(order[0] === FOLDER_ID_ALL ? 1 : 0, 0, filter.id);
                this.onUpdateDialogFilterOrder({
                    _: 'updateDialogFilterOrder',
                    order
                });
            }
            return (remove ? undefined : this.filters[filter.id]) || filter;
        });
    }
    updateDialogFiltersOrder(order) {
        const previousOrder = this.getCurrentDialogFilterOrder();
        const canonicalOrder = this.getCanonicalDialogFilterOrder(order);
        this.pendingDialogFilterOrder = canonicalOrder;
        this.applyDialogFilterOrder(canonicalOrder);
        if(!this.dialogFilterOrderWriter)
            this.dialogFilterOrderWriter = new DialogFilterOrderWriter((nextOrder) => this.persistDialogFilterOrder(nextOrder));
        const request = this.dialogFilterOrderWriter.enqueue(canonicalOrder, previousOrder, (rollbackOrder) => {
            this.applyDialogFilterOrder(rollbackOrder);
            void this.appUgramManager.updateLocalDialogFiltersOrder(rollbackOrder).catch(() => undefined);
        });
        return request.finally(() => {
            if(this.pendingDialogFilterOrder === canonicalOrder)
                this.pendingDialogFilterOrder = undefined;
        });
    }
    getCurrentDialogFilterOrder() {
        return this.filtersArr
            .slice()
            .sort((a, b) => a.localId - b.localId)
            .map((filter) => filter.id);
    }
    getCanonicalDialogFilterOrder(order) {
        return getCanonicalDialogFilterOrder(this.getCurrentDialogFilterOrder(), order, this.rootScope.getPremium());
    }
    persistDialogFilterOrder(order) {
        const serverOrder = getServerDialogFilterOrder(order, (id) => this.appUgramManager.isLocalDialogFilterId(id));
        return this.appUgramManager.updateLocalDialogFiltersOrder(order).then(() => {
            if(serverOrder.length)
                return this.apiManager.invokeApi('messages.updateDialogFiltersOrder', {order: serverOrder});
        }).then(() => undefined);
    }
    resolveInputPeerById(peerId) {
        const peer = this.appPeersManager.getPeer(peerId);
        if (peer && !peer.pFlags?.min) {
            return this.appPeersManager.getInputPeerById(peerId);
        }
        return this.peerRefs.get(peerId) || this.appPeersManager.getInputPeerById(peerId);
    }
    fromServerFilter(filter) {
        if (filter._ === 'dialogFilterDefault' || REAL_FOLDERS.has(filter.id)) {
            return filter;
        }
        convertment.forEach(([from, to]) => {
            const peers = filter[from] || [];
            filter[to] = peers.map((peer) => {
                const peerId = this.appPeersManager.getPeerId(peer);
                if (peerId) {
                    this.peerRefs.set(peerId, peer);
                }
                return peerId;
            });
            delete filter[from];
        });
        return filter;
    }
    getOutputDialogFilter(filter) {
        const c = copy(filter);
        c.pinnedPeerIds = c.pinnedPeerIds.slice();
        c.includePeerIds = c.includePeerIds.slice();
        c.excludePeerIds = c.excludePeerIds.slice();
        this.filterIncludedPinnedPeers(c);
        convertment.forEach(([from, to]) => {
            c[from] = c[to].map((peerId) => this.resolveInputPeerById(peerId));
        });
        return c;
    }
    filterIncludedPinnedPeers(filter) {
        forEachReverse(filter.includePeerIds, (peerId, idx) => {
            if (filter.pinnedPeerIds.includes(peerId)) {
                filter.includePeerIds.splice(idx, 1);
            }
        });
    }
    // private spliceMissingPeerIds(filterId: number, type: ArgumentTypes<FiltersStorage['reloadMissingPeerIds']>[1], missingPeerIds: PeerId[]) {
    //   const filter = this.getFilter(filterId);
    //   const peers = filter && filter[type];
    //   if(!peers?.length) {
    //     return;
    //   }
    //   let spliced = false;
    //   missingPeerIds.forEach((peerId) => {
    //     const inputPeer = findAndSplice(peers, (inputPeer) => getPeerId(inputPeer) === peerId);
    //     if(inputPeer) {
    //       spliced = true;
    //     }
    //   });
    //   if(spliced) {
    //     this.onUpdateDialogFilter({
    //       _: 'updateDialogFilter',
    //       id: filterId,
    //       filter
    //     });
    //   }
    // }
    reloadMissingPeerIds(filterId, type = 'pinnedPeerIds') {
        const filter = this.getFilter(filterId);
        const peerIds = filter === null || filter === void 0 ? void 0 : filter[type];
        if (!(peerIds === null || peerIds === void 0 ? void 0 : peerIds.length)) {
            return;
        }
        const reloadPeerIds = peerIds.filter((peerId) => {
            const isAlreadyReloaded = this.reloadedPeerIds.has(peerId);
            const dialog = this.appMessagesManager.getDialogOnly(peerId);
            return !isAlreadyReloaded && !dialog;
        });
        if (!reloadPeerIds.length) {
            return;
        }
        const reloadPromises = reloadPeerIds.map((peerId) => {
            const inputPeer = this.resolveInputPeerById(peerId);
            return this.appMessagesManager.reloadConversation(inputPeer)
                .then((dialog) => {
                this.reloadedPeerIds.add(peerId);
                return dialog ? undefined : peerId;
            });
        });
        const reloadPromise = Promise.all(reloadPromises).then((missingPeerIds) => {
            missingPeerIds = missingPeerIds.filter(Boolean);
            if (!missingPeerIds.length) {
                return;
            }
        });
        return reloadPromise;
    }
    getTagsEnabled() {
        return this.tagsEnabled;
    }
    setTagsEnabled(enabled) {
        if(enabled === this.tagsEnabled) return;
        this.tagsEnabled = enabled;
        this.appStateManager.pushToState('folderTagsEnabled', enabled);
        this.rootScope.dispatchEvent('dialog_filter_tags', enabled);
    }
    async getDialogFilters(overwrite = false) {
        const keys = Object.keys(this.filters);
        if (keys.length > PREPENDED_FILTERS && !overwrite) {
            return keys.map((filterId) => this.filters[filterId]).sort((a, b) => a.localId - b.localId);
        }
        const messagesDialogFilters = await this.apiManager.invokeApiSingle('messages.getDialogFilters');
        this.setTagsEnabled(!!messagesDialogFilters.pFlags.tags_enabled);
        const prepended = this.prependFilters(messagesDialogFilters.filters);
        return prepended.map((filter) => this.saveDialogFilter(this.fromServerFilter(filter), overwrite)).filter(Boolean);
    }
    getSuggestedDialogsFilters() {
        return this.apiManager.invokeApi('messages.getSuggestedDialogFilters');
    }
    saveDialogFilter(filter, update = true, silent) {
        // defineNotNumerableProperties(filter, ['includePeerIds', 'excludePeerIds', 'pinnedPeerIds']);
        if (filter._ === 'dialogFilterDefault') {
            filter = this.localFilters[FOLDER_ID_ALL];
        }
        assumeType(filter);
        if (!REAL_FOLDERS.has(filter.id)) {
            this.filterIncludedPinnedPeers(filter);
            filter.includePeerIds = filter.pinnedPeerIds.concat(filter.includePeerIds);
        }
        const oldFilter = this.filters[filter.id];
        if (oldFilter) {
            if(filter.color === undefined) delete oldFilter.color;
            filter = Object.assign(oldFilter, filter);
        }
        else {
            this.filters[filter.id] = filter;
        }
        this.setLocalId(filter);
        if (!silent) {
            if (update) {
                this.rootScope.dispatchEvent('filter_update', filter);
            }
            else if (!oldFilter) {
                this.rootScope.dispatchEvent('filter_new', filter);
            }
        }
        return filter;
    }
    setLocalId(filter, shouldPushState = true) {
        const existingIndex = this.filtersArr.findIndex((_filter) => _filter.id === filter.id);
        if(existingIndex === -1)
            this.filtersArr.push(filter);
        else
            this.filtersArr[existingIndex] = filter;
        if (filter.localId !== undefined) {
            if (filter.localId >= this.localId) {
                this.localId = filter.localId + 1;
            }
        }
        else {
            filter.localId = this.localId++;
        }
        if(shouldPushState) {
            this.filtersArr.sort((a, b) => a.localId - b.localId);
            this.pushToState();
        }
    }
    async isFilterIdAvailable(filterId) {
        if (REAL_FOLDERS.has(filterId)) {
            return true;
        }
        await this.getDialogFilters();
        if (!this.filtersArr.some((filter) => filter.id === filterId)) {
            return;
        }
        const limit = await this.apiManager.getLimit('folders');
        const isFolderAvailable = this.filtersArr
            .filter((filter) => !REAL_FOLDERS.has(filter.id))
            .slice(0, limit)
            .some((filter) => filter.id === filterId);
        return isFolderAvailable;
    }
    getChatlistInput(id) {
        return {
            _: 'inputChatlistDialogFilter',
            filter_id: id
        };
    }
    /**
     * @param filter should be client-generated
     */
    exportChatlistInvite(filter) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'chatlists.exportChatlistInvite',
            params: {
                chatlist: this.getChatlistInput(filter.id),
                title: filter.title.text,
                peers: filter.includePeerIds.map((peerId) => this.resolveInputPeerById(peerId))
            },
            processResult: (exportedChatlistInvite) => {
                this.saveDialogFilter(this.fromServerFilter(exportedChatlistInvite.filter));
                return exportedChatlistInvite;
            }
        });
    }
    deleteExportedInvite(id, slug) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'chatlists.deleteExportedInvite',
            params: {
                chatlist: this.getChatlistInput(id),
                slug
            }
        });
    }
    editExportedInvite(id, slug, peerIds, title) {
        return this.apiManager.invokeApi('chatlists.editExportedInvite', {
            chatlist: this.getChatlistInput(id),
            slug,
            title,
            peers: peerIds.map((peerId) => this.appPeersManager.getInputPeerById(peerId))
        });
    }
    getExportedInvites(id) {
        const filter = this.getFilter(id);
        if ((filter === null || filter === void 0 ? void 0 : filter._) === 'dialogFilter') {
            return Promise.reject(makeError('FILTER_NOT_SUPPORTED'));
        }
        return this.apiManager.invokeApiSingleProcess({
            method: 'chatlists.getExportedInvites',
            params: {
                chatlist: this.getChatlistInput(id)
            },
            processResult: (exportedInvites) => {
                this.appUsersManager.saveApiUsers(exportedInvites.users);
                this.appChatsManager.saveApiChats(exportedInvites.chats);
                return exportedInvites.invites;
            }
        });
    }
    checkChatlistInvite(slug) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'chatlists.checkChatlistInvite',
            params: { slug },
            processResult: (chatlistInvite) => {
                this.appUsersManager.saveApiUsers(chatlistInvite.users);
                this.appChatsManager.saveApiChats(chatlistInvite.chats);
                return chatlistInvite;
            }
        });
    }
    joinChatlistInvite(slug, peerIds) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'chatlists.joinChatlistInvite',
            params: {
                slug,
                peers: peerIds.map((peerId) => this.appPeersManager.getInputPeerById(peerId))
            },
            processResult: (updates) => {
                this.apiUpdatesManager.processUpdateMessage(updates);
                const update = updates.updates.find((update) => update._ === 'updateDialogFilter');
                const filterId = update.id;
                this.rootScope.dispatchEvent('filter_joined', this.getFilter(filterId));
                return filterId;
            }
        });
    }
    getChatlistUpdates(id) {
        const filter = this.getFilter(id);
        if ((filter === null || filter === void 0 ? void 0 : filter._) !== 'dialogFilterChatlist') {
            return Promise.reject(makeError('FILTER_NOT_SUPPORTED'));
        }
        const time = Date.now();
        return this.apiManager.invokeApiSingleProcess({
            method: 'chatlists.getChatlistUpdates',
            params: {
                chatlist: this.getChatlistInput(id)
            },
            processResult: (chatlistUpdates) => {
                this.appUsersManager.saveApiUsers(chatlistUpdates.users);
                this.appChatsManager.saveApiChats(chatlistUpdates.chats);
                const filter = this.getFilter(id);
                if ((filter === null || filter === void 0 ? void 0 : filter._) === 'dialogFilterChatlist') {
                    filter.updatedTime = time;
                    this.pushToState();
                }
                return chatlistUpdates;
            }
        });
    }
    joinChatlistUpdates(id, peerIds) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'chatlists.joinChatlistUpdates',
            params: {
                chatlist: this.getChatlistInput(id),
                peers: peerIds.map((peerId) => this.appPeersManager.getInputPeerById(peerId))
            },
            processResult: (updates) => {
                this.apiUpdatesManager.processUpdateMessage(updates);
            }
        });
    }
    hideChatlistUpdates(id) {
        return this.apiManager.invokeApiSingle('chatlists.hideChatlistUpdates', {
            chatlist: this.getChatlistInput(id)
        });
    }
    getLeaveChatlistSuggestions(id) {
        return this.apiManager.invokeApiSingle('chatlists.getLeaveChatlistSuggestions', {
            chatlist: this.getChatlistInput(id)
        });
    }
    leaveChatlist(id, peerIds) {
        return this.apiManager.invokeApiSingleProcess({
            method: 'chatlists.leaveChatlist',
            params: {
                chatlist: this.getChatlistInput(id),
                peers: peerIds.map((peerId) => this.appPeersManager.getInputPeerById(peerId))
            },
            processResult: (updates) => {
                this.apiUpdatesManager.processUpdateMessage(updates);
            }
        });
    }
}
