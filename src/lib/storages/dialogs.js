/*
 * Originally from:
 * https://github.com/zhukov/webogram
 * Copyright (C) 2014 Igor Zhukov <igor.beatle@gmail.com>
 * https://github.com/zhukov/webogram/blob/master/LICENSE
 */
import tsNow from '@helpers/tsNow';
import noop from '@helpers/noop';
import SearchIndex from '@lib/searchIndex';
import {SliceEnd} from '@helpers/slicedArray';
import {CAN_HIDE_TOPIC, FOLDER_ID_ALL, FOLDER_ID_ARCHIVE, REAL_FOLDERS, TEST_NO_SAVED} from '@appManagers/constants';
import ctx from '@environment/ctx';
import AppStorage from '@lib/storage';
import forEachReverse from '@helpers/array/forEachReverse';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import insertInDescendSortedArray from '@helpers/array/insertInDescendSortedArray';
import safeReplaceObject from '@helpers/object/safeReplaceObject';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import {AppManager} from '@appManagers/manager';
import getDialogIndexKey from '@appManagers/utils/dialogs/getDialogIndexKey';
import isObject from '@helpers/object/isObject';
import getDialogIndex from '@appManagers/utils/dialogs/getDialogIndex';
import getPeerIdsFromMessage from '@appManagers/utils/messages/getPeerIdsFromMessage';
import defineNotNumerableProperties from '@helpers/object/defineNotNumerableProperties';
import setDialogIndex from '@appManagers/utils/dialogs/setDialogIndex';
import deferredPromise from '@helpers/cancellablePromise';
import pause from '@helpers/schedulers/pause';
import assumeType from '@helpers/assumeType';
import makeError from '@helpers/makeError';
import callbackify from '@helpers/callbackify';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import {isDialog, isSavedDialog, isForumTopic} from '@appManagers/utils/dialogs/isDialog';
import getDialogKey from '@appManagers/utils/dialogs/getDialogKey';
import getDialogThreadId from '@appManagers/utils/dialogs/getDialogThreadId';
import {
    HIDDEN_GENERAL_TOPIC_PINNED_DATE,
    extractPinnedOrderFromDialogs,
    getPinnedDateByPosition,
    normalizePinnedOrder
} from '@appManagers/utils/dialogs/getDialogPinnedIndex';
import {isTempId} from '@appManagers/utils/messages/isTempId';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import {
    clearAccountLocalCache,
    deleteDialogSnapshot,
    persistDialogSnapshot,
    persistMessagesSnapshot
} from '@/ugram/storage/localCacheHydrator';
export var FilterType;
(function(FilterType) {
    FilterType[FilterType['Folder'] = 0] = 'Folder';
    FilterType[FilterType['Forum'] = 1] = 'Forum';
    FilterType[FilterType['Saved'] = 2] = 'Saved';
})(FilterType || (FilterType = {}));
export const GLOBAL_FOLDER_ID = undefined;
// let spentTime = 0;
export default class DialogsStorage extends AppManager {
    constructor() {
        super();
        this.clear = (init = false) => {
            this.pendingMirroredDialogs?.clear();
            this.pendingMirroredDialogLists?.clear();
            this.syncPinnedDialogsPromises?.clear();
            if(!init) {
                this.storage.clear();
                const accountNumber = typeof this.getAccountNumber === 'function' ? this.getAccountNumber() : undefined;
                if(accountNumber) {
                    void clearAccountLocalCache(accountNumber).catch(noop);
                }
                this.allDialogsLoaded = {};
                this.saveAllDialogsLoaded();
                // * clear not numerable properties
                this.pinnedOrders = Object.assign({}, this.pinnedOrders);
                for(const folderId of REAL_FOLDERS) {
                    this.resetPinnedOrder(folderId);
                }
                this.savePinnedOrders();
            }
            else {
                this.allDialogsLoaded = {};
                this.pinnedOrders = {};
                for(const folderId of REAL_FOLDERS) {
                    this.pinnedOrders[folderId] = [];
                }
            }
            this.forumTopics = new Map();
            this.savedDialogsPromises = new Map();
            this.folders = {};
            this.dialogsOffsetDate = {};
            this.dialogsNum = 0;
            this.dialogsIndex = this.createSearchIndex();
            this.cachedResults = {
                query: '',
                count: 0,
                dialogs: [],
                folderId: 0
            };
            this.savedDialogs = {};
        };
        // only 0 and 1 folders
        this.onUpdateFolderPeers = (update) => {
            // this.log('updateFolderPeers', update);
            const peers = update.folder_peers;
            peers.forEach((folderPeer) => {
                var _a, _b;
                const {folder_id, peer} = folderPeer;
                const peerId = this.appPeersManager.getPeerId(peer);
                const dialog = this.dropDialogFromFolders(peerId, undefined, true)[0];
                if(dialog) {
                    if((_a = dialog.pFlags) === null || _a === void 0 ? void 0 : _a.pinned) {
                        // * the pin belongs to the folder the dialog is LEAVING, not to the one it moves to
                        this.handleDialogUnpinning(dialog, (_b = dialog.folder_id) !== null && _b !== void 0 ? _b : FOLDER_ID_ALL);
                    }
                    dialog.folder_id = folder_id;
                    this.generateIndexForDialog(dialog);
                    this.pushDialog({dialog}); // need for simultaneously updatePinnedDialogs
                }
                this.appMessagesManager.scheduleHandleNewDialogs(peerId, dialog);
            });
        };
        this.onUpdateDialogPinned = (update) => {
            var _a, _b;
            if(update._ === 'updateDialogPinned' && update.peer._ === 'dialogPeerCommunity') {
                this.appCommunitiesManager.handleCommunityDialogPinned(update.peer.community_id, !!update.pFlags.pinned, ((_a = update.folder_id) !== null && _a !== void 0 ? _a : FOLDER_ID_ALL));
                return;
            }
            if(update.peer._ !== 'dialogPeer') {
                return;
            }
            const peerId = this.appPeersManager.getPeerId(update.peer.peer);
            let dialog, folderId;
            if(update._ === 'updateDialogPinned') {
                folderId = (_b = update.folder_id) !== null && _b !== void 0 ? _b : FOLDER_ID_ALL;
                // this.log('updateDialogPinned', update);
                dialog = this.getDialogOnly(peerId);
            }
            else {
                folderId = this.appPeersManager.peerId;
                dialog = this.getAnyDialog(this.appPeersManager.peerId, peerId);
            }
            this.handleDialogTogglePinned(dialog, update.pFlags.pinned, folderId, peerId);
        };
        this.onUpdatePinnedForumTopic = (update) => {
            const peerId = this.appPeersManager.getPeerId(update.peer);
            const channelId = peerId.isAnyChat() ? peerId.toChatId() : undefined;
            const topicId = this.appMessagesIdsManager.generateMessageId(update.topic_id, channelId);
            const topic = this.getForumTopic(peerId, topicId);
            if(!topic) {
                return;
            }
            this.handleDialogTogglePinned(topic, update.pFlags.pinned, this.getFilterIdForForum(topic));
        };
        this.onUpdatePinnedDialogs = (update) => {
            var _a;
            const isSaved = update._ === 'updatePinnedSavedDialogs';
            let folderId;
            if(isSaved) {
                folderId = this.appPeersManager.peerId;
            }
            else {
                folderId = (_a = update.folder_id) !== null && _a !== void 0 ? _a : FOLDER_ID_ALL;
            }
            if(update.order) {
                const order = normalizePinnedOrder(update.order.flatMap((peer) => {
                    if(peer._ === 'dialogPeer') {
                        return [this.appPeersManager.getPeerId(peer.peer)];
                    }
                    else if(peer._ === 'dialogPeerCommunity') {
                        return [peer.community_id.toPeerId(true)];
                    }
                    return [];
                }));
                this.handleDialogsPinned(folderId, order);
                this.appCommunitiesManager?.handlePinnedDialogsOrder?.(folderId);
            }
            else {
                void this.syncPinnedDialogs(folderId, {isSaved});
            }
        };
        this.onUpdatePinnedForumTopics = async(update) => {
            const peerId = this.appPeersManager.getPeerId(update.peer);
            const channelId = peerId.isAnyChat() ? peerId.toChatId() : undefined;
            const forumTopics = this.forumTopics.get(peerId);
            if(!forumTopics) {
                return;
            }
            const filterId = peerId;
            if(update.order) {
                const order = update.order.map((topicId) => this.appMessagesIdsManager.generateMessageId(topicId, channelId));
                this.handleDialogsPinned(filterId, order);
            }
            else {
                const limit = await this.apiManager.getLimit('topicPin', true);
                const promise = this.apiManager.invokeApi('messages.getForumTopics', {
                    peer: this.appPeersManager.getInputPeerById(peerId),
                    limit,
                    offset_date: 0,
                    offset_id: 0,
                    offset_topic: 0
                });
                const result = await this.processTopics(peerId, promise);
                const topics = result.topics;
                const pinned = topics.filter((topic) => topic.pFlags.pinned);
                this.handleDialogsPinned(filterId, pinned.map((topic) => topic.id));
            }
};
        this.onUpdateChannelViewForumAsMessages = (update) => {
            const peerId = update.channel_id.toPeerId(true);
            const dialog = this.getDialogOnly(peerId);
            if(!dialog) {
                return;
            }
            if(update.enabled)
                dialog.pFlags.view_forum_as_messages = true;
            else
                delete dialog.pFlags.view_forum_as_messages;
            this.setDialogToState(dialog);
        };
        this.name = 'DIALOGS';
    }
    after() {
        this.clear(true);
        const onFilterUpdate = (filter) => {
            const dialogs = this.getCachedDialogs(false);
            let mirroredAny = false;
            for(let i = 0; i < dialogs.length; ++i) {
                const dialog = dialogs[i];
                if(this.processDialogForFilter(dialog, filter)) {
                    this.mirrorDialog(dialog);
                    this.persistDialogToLocalCache(dialog);
                    mirroredAny = true;
                }
            }
            if(mirroredAny) {
                this.flushMirroredDialogs();
            }
        };
        this.rootScope.addEventListener('filter_order', () => {
            const dialogs = this.getCachedDialogs(false);
            for(const filterId in this.folders) {
                if(!this.isVirtualFilter(+filterId)) {
                    delete this.folders[filterId];
                }
            }
            for(let i = 0; i < dialogs.length; ++i) {
                const dialog = dialogs[i];
                this.processDialogForFilters(dialog);
                this.mirrorDialog(dialog);
                this.persistDialogToLocalCache(dialog);
            }
            if(dialogs.length) {
                this.flushMirroredDialogs();
            }
        });
        this.rootScope.addEventListener('filter_update', onFilterUpdate);
        this.rootScope.addEventListener('filter_new', onFilterUpdate);
        this.rootScope.addEventListener('filter_delete', (filter) => {
            const dialogs = this.getCachedDialogs(false);
            const indexKey = this.getDialogIndexKeyByFilterId(filter.id);
            let mirroredAny = false;
            for(let i = 0; i < dialogs.length; ++i) {
                const dialog = dialogs[i];
                if(indexKey in dialog) {
                    delete dialog[indexKey];
                    this.mirrorDialog(dialog);
                    this.persistDialogToLocalCache(dialog);
                    mirroredAny = true;
                }
            }
            delete this.folders[filter.id];
            if(mirroredAny) {
                this.flushMirroredDialogs();
            }
        });
        this.rootScope.addEventListener('dialog_notify_settings', (dialog) => {
            this.processChangedUnreadOrUnmuted(dialog.peerId);
        });
        this.rootScope.addEventListener('chat_update', (chatId) => {
            const peerId = chatId.toPeerId(true);
            const dialog = this.getDialogOnly(peerId);
            if(dialog && !this.canSaveDialog(peerId, dialog)) {
                this.dropDialogOnDeletion(peerId);
            }
        });
        this.rootScope.addEventListener('chat_toggle_forum', ({chatId, enabled}) => {
            const peerId = chatId.toPeerId(true);
            if(!enabled) {
                this.flushForumTopicsCache(peerId);
            }
            this.processChangedUnreadOrUnmuted(peerId);
        });
        this.rootScope.addEventListener('premium_toggle', () => {
            [FOLDER_ID_ALL, FOLDER_ID_ARCHIVE].forEach((folderId) => {
                this.apiUpdatesManager.processLocalUpdate({_: 'updatePinnedDialogs', folder_id: folderId});
            });
        });
        this.rootScope.addEventListener('state_synchronized', () => {
            void this.syncPinnedDialogs(FOLDER_ID_ALL).catch(noop);
            if(
                this.getFolderDialogs(FOLDER_ID_ARCHIVE, false).length ||
                this.getPinnedOrders(FOLDER_ID_ARCHIVE).length
            ) {
                void this.syncPinnedDialogs(FOLDER_ID_ARCHIVE).catch(noop);
            }
        });
        this.apiUpdatesManager.addMultipleEventsListeners({
            updateFolderPeers: this.onUpdateFolderPeers,
            updateDialogPinned: this.onUpdateDialogPinned,
            updateSavedDialogPinned: this.onUpdateDialogPinned,
            updatePinnedForumTopic: this.onUpdatePinnedForumTopic,
            updatePinnedDialogs: this.onUpdatePinnedDialogs,
            updatePinnedSavedDialogs: this.onUpdatePinnedDialogs,
            updatePinnedForumTopics: this.onUpdatePinnedForumTopics,
            updateChannelViewForumAsMessages: this.onUpdateChannelViewForumAsMessages
        });
        return Promise.all([
            this.appStateManager.getState(),
            this.appStoragesManager.loadStorage('dialogs')
        ]).then(([state, {results: dialogs, storage}]) => {
            var _a;
            this.storage = storage;
            this.dialogs = this.storage.getCache();
            // * repair orders persisted before saveDialog started cleaning the folder a pinned dialog
            // * left: a dialog can only be pinned in the folder it lives in, and a foreign entry stays
            // * forever, silently eating the pin limit
            const cachedFolderIds = new Map();
            for(const dialog of dialogs) {
                if(dialog) {
                    cachedFolderIds.set(dialog.peerId, (_a = dialog.folder_id) !== null && _a !== void 0 ? _a : FOLDER_ID_ALL);
                }
            }
            let hasForeignPinned = false;
            for(const folderId of REAL_FOLDERS) {
                const order = state.pinnedOrders[folderId];
                if(!order) {
                    continue;
                }
                const filtered = normalizePinnedOrder(order.filter((peerId) => {
                    const cachedFolderId = cachedFolderIds.get(peerId);
                    return cachedFolderId === undefined || cachedFolderId === folderId;
                }));
                hasForeignPinned || (hasForeignPinned = filtered.length !== order.length);
                const _order = this.getPinnedOrders(folderId);
                _order.splice(0, _order.length, ...filtered);
            }
            if(hasForeignPinned) {
                this.savePinnedOrders();
            }
            if(dialogs.length) {
                AppStorage.freezeSaving(this.setDialogsFromState.bind(this, dialogs), ['chats', 'dialogs', 'messages', 'users']);
            }
            this.allDialogsLoaded = state.allDialogsLoaded || {};
            if(dialogs.length) {
                this.appDraftsManager.addMissedDialogs();
            }
            this.mirrorAllDialogs();
        });
    }
    flushMirroredDialogs() {
        this.pendingMirroredDialogsScheduled = false;
        const pending = this.pendingMirroredDialogs;
        if(!pending || !pending.size) {
            return;
        }
        const messagePort = MTProtoMessagePort.getInstance();
        if(!messagePort) {
            pending.clear();
            return;
        }
        const accountNumber = this.getAccountNumber();
        if(pending.size === 1) {
            const [[key, value]] = pending.entries();
            pending.clear();
            messagePort.invokeVoid('mirror', {
                accountNumber,
                key,
                name: 'dialogs',
                value
            });
            return;
        }
        const batch = {};
        for(const [key, value] of pending.entries()) {
            batch[key] = value;
        }
        pending.clear();
        messagePort.invokeVoid('mirror', {
            accountNumber,
            name: 'dialogs',
            batch: true,
            value: batch
        });
    }
    scheduleFlushMirroredDialogs() {
        if(this.pendingMirroredDialogsScheduled) {
            return;
        }
        this.pendingMirroredDialogsScheduled = true;
        queueMicrotask(() => this.flushMirroredDialogs());
    }
    flushMirroredDialogLists() {
        this.pendingMirroredDialogListsScheduled = false;
        const pending = this.pendingMirroredDialogLists;
        if(!pending || !pending.size) {
            return;
        }
        const messagePort = MTProtoMessagePort.getInstance();
        if(!messagePort) {
            pending.clear();
            return;
        }
        const accountNumber = this.getAccountNumber();
        if(pending.size === 1) {
            const [[fullKey, value]] = pending.entries();
            pending.clear();
            messagePort.invokeVoid('mirror', {
                accountNumber,
                key: fullKey,
                name: 'dialogLists',
                value
            });
            return;
        }
        const batch = {};
        for(const [fullKey, value] of pending.entries()) {
            batch[fullKey] = value;
        }
        pending.clear();
        messagePort.invokeVoid('mirror', {
            accountNumber,
            name: 'dialogLists',
            batch: true,
            value: batch
        });
    }
    scheduleFlushMirroredDialogLists() {
        if(this.pendingMirroredDialogListsScheduled) {
            return;
        }
        this.pendingMirroredDialogListsScheduled = true;
        queueMicrotask(() => this.flushMirroredDialogLists());
    }
    mirrorDialog(dialog) {
        if(!isDialog(dialog)) {
            return;
        }
        if(!this.pendingMirroredDialogs) {
            this.pendingMirroredDialogs = new Map();
        }
        this.pendingMirroredDialogs.set('' + dialog.peerId, dialog);
        this.scheduleFlushMirroredDialogs();
    }
    mirrorDialogList(kind, key, value) {
        if(!this.pendingMirroredDialogLists) {
            this.pendingMirroredDialogLists = new Map();
        }
        this.pendingMirroredDialogLists.set(`${kind}:${key}`, value);
        this.scheduleFlushMirroredDialogLists();
    }
    mirrorAllDialogs(port) {
        if(!port) {
            this.pendingMirroredDialogs?.clear();
            this.pendingMirroredDialogLists?.clear();
        }
        const messagePort = MTProtoMessagePort.getInstance();
        if(!messagePort) {
            return;
        }
        messagePort.invokeVoid('mirror', {
            accountNumber: this.getAccountNumber(),
            name: 'dialogs',
            value: this.dialogs
        }, port);
        const topics = {};
        for(const [peerId, cache] of this.forumTopics) {
            for(const [id, topic] of cache.topics) {
                topics[`${peerId}_${id}`] = topic;
            }
        }
        messagePort.invokeVoid('mirror', {
            accountNumber: this.getAccountNumber(),
            name: 'dialogLists',
            value: {saved: this.savedDialogs, topics}
        }, port);
    }
    mirrorDroppedDialog(peerId) {
        if(!this.pendingMirroredDialogs) {
            this.pendingMirroredDialogs = new Map();
        }
        this.pendingMirroredDialogs.set('' + peerId, undefined);
        this.scheduleFlushMirroredDialogs();
    }
    indexMyDialog() {
        const peerId = this.appUsersManager.getSelf().id.toPeerId(false);
        const dialog = this.getDialogOnly(peerId);
        if(dialog) {
            const peerText = this.appPeersManager.getPeerSearchText(peerId);
            this.dialogsIndex.indexObject(peerId, peerText);
        }
    }
    setDialogsFromState(dialogs) {
        for(let i = 0, length = dialogs.length; i < length; ++i) {
            const dialog = dialogs[i];
            if(!dialog) {
                continue;
            }
            // if(dialog.peerId !== SERVICE_PEER_ID) {
            dialog.top_message = getServerMessageId(dialog.top_message); // * fix outgoing message to avoid copying dialog
            // }
            if(dialog.topMessage) {
                this.appMessagesManager.saveMessages([dialog.topMessage]);
            }
            for(const key in dialog) {
                if(key.startsWith('index_')) {
                    delete dialog[key];
                }
            }
            // delete dialog.indexes;
            this.saveDialog({
                dialog,
                ignoreOffsetDate: true
            });
            // ! WARNING, убрать это когда нужно будет делать чтобы pending сообщения сохранялись
            const message = this.appMessagesManager.getMessageByPeer(dialog.peerId, dialog.top_message);
            if(!message) {
                this.appMessagesManager.reloadConversation(dialog.peerId);
            }
        }
    }
    isDialogsLoaded(folderId) {
        return !!this.allDialogsLoaded[folderId];
    }
    setDialogsLoaded(folderId, loaded) {
        const isVirtualFilter = this.isVirtualFilter(folderId);
        if(folderId === GLOBAL_FOLDER_ID && loaded) {
            this.allDialogsLoaded[FOLDER_ID_ALL] = loaded;
            this.allDialogsLoaded[FOLDER_ID_ARCHIVE] = loaded;
        }
        else {
            if(isVirtualFilter) {
                defineNotNumerableProperties(this.allDialogsLoaded, [folderId]);
            }
            this.allDialogsLoaded[folderId] = loaded;
        }
        if(isVirtualFilter) {
            return;
        }
        if(Array.from(REAL_FOLDERS).every((folderId) => this.allDialogsLoaded[folderId])) {
            this.allDialogsLoaded[GLOBAL_FOLDER_ID] = true;
        }
        this.saveAllDialogsLoaded();
    }
    saveAllDialogsLoaded() {
        this.appStateManager.pushToState('allDialogsLoaded', this.allDialogsLoaded);
    }
    createSearchIndex() {
        return new SearchIndex({
            clearBadChars: true,
            ignoreCase: true,
            latinize: true,
            includeTag: true
        });
    }
    handleDialogUnpinning(dialog, folderId) {
        delete dialog.pFlags.pinned;
        indexOfAndSplice(this.getPinnedOrders(folderId), getDialogKey(dialog));
        this.savePinnedOrders();
    }
    savePinnedOrders() {
        this.appStateManager.pushToState('pinnedOrders', this.pinnedOrders);
    }
    resetPinnedOrder(folderId) {
        this.getPinnedOrders(folderId).length = 0;
    }
    getPinnedOrders(folderId) {
        let orders = this.pinnedOrders[folderId];
        if(!orders && this.isVirtualFilter(folderId)) {
            defineNotNumerableProperties(this.pinnedOrders, [folderId]);
            orders = this.pinnedOrders[folderId] = [];
        }
        return orders;
    }
    /**
     * How many pins the user can actually see in the folder, which is what the pin limit is
     * about. A member chat of a folded Community is hidden from the real folders (see
     * AutonomousDialogList.testDialogForFilter), so its pin holds a slot that can neither be
     * seen nor unpinned there. tdesktop drops such a history from the folder's local pinned
     * list when the Community folds (Entry::removeFromChatList), so its limit ignores them
     * too — the server still has the last word on the actual request.
     */
    getVisiblePinnedCount(folderId) {
        const orders = this.getPinnedOrders(folderId);
        if(!REAL_FOLDERS.has(folderId)) {
            return orders.length;
        }
        const hiddenPeerIds = new Set(this.appCommunitiesManager.getCollapsedCommunityPeerIds(folderId));
        let count = 0;
        for(const peerId of orders) {
            if(!hiddenPeerIds.has(peerId)) {
                ++count;
            }
        }
        return count;
    }
    isDialogPinned(peerId, folderId) {
        const filter = this.filtersStorage.getFilter(folderId);
        let isPinned;
        if(filter) {
            isPinned = filter.pinnedPeerIds.indexOf(peerId) !== -1;
        }
        else {
            isPinned = !!this.getDialogOnly(peerId)?.pFlags?.pinned;
        }
        return isPinned;
    }
    getOffsetDate(folderId) {
        const offsetDate = this.dialogsOffsetDate[folderId] || 0;
        if(folderId === GLOBAL_FOLDER_ID && !offsetDate) { // make request not from beginning if we have loaded some dialogs
            return Math.min(...Array.from(REAL_FOLDERS).sort((a, b) => a - b));
        }
        return offsetDate;
    }
    generateFolder(id) {
        const folder = {
            dialogs: [],
            id,
            count: null,
            unreadMessagesCount: 0,
            unreadPeerIds: new Set(),
            unreadUnmutedPeerIds: new Set(),
            unreadMentionsPeerIds: new Set()
        };
        defineNotNumerableProperties(folder, ['dispatchUnreadTimeout', 'unreadVersion', 'cachedUnreadVersion', 'cachedUnreadCount']);
        folder.unreadVersion = 0;
        return folder;
    }
    getFolder(id) {
        var _a;
        var _b;
        return (_a = (_b = this.folders)[id]) !== null && _a !== void 0 ? _a : (_b[id] = this.generateFolder(id));
    }
    isVirtualFilter(filterId) {
        return this.getFilterType(filterId) !== FilterType.Folder;
    }
    getFilterType(filterId) {
        if(filterId && filterId < 0 || this.appPeersManager.isBotforum(filterId))
            return FilterType.Forum;
        else if(filterId === this.appPeersManager.peerId)
            return FilterType.Saved;
        else
            return FilterType.Folder;
    }
    isFilterIdForForum(filterId) {
        return filterId && filterId < 0;
    }
    getFilterIdForForum(forumTopic) {
        return forumTopic.peerId;
    }
    getFolderDialogs(id, skipMigrated = true) {
        if(id === GLOBAL_FOLDER_ID) { // * it won't be sorted
            return this.getCachedDialogs(skipMigrated);
        }
        const folder = this.getFolder(id);
        const filterType = this.getFilterType(id);
        if(filterType === FilterType.Forum) {
            return skipMigrated ? folder.dialogs.filter((forumTopic) => !forumTopic.pFlags.hidden) : folder.dialogs;
        }
        else if(filterType === FilterType.Saved) {
            return folder.dialogs;
        }
        return skipMigrated ? folder.dialogs.filter((dialog) => dialog.migratedTo === undefined) : folder.dialogs;
    }
    getNextDialog(currentPeerId, next, filterId, shownPeerIds) {
        let folder = this.getFolderDialogs(filterId, true);
        if(shownPeerIds) {
            const shown = new Set(shownPeerIds);
            folder = folder.filter(({peerId}) => peerId === currentPeerId || shown.has(peerId));
        }
        let dialog;
        if(!currentPeerId) {
            if(next) {
                dialog = folder[0];
            }
        }
        else {
            const idx = folder.findIndex((dialog) => dialog.peerId === currentPeerId);
            if(idx !== -1) {
                const nextIndex = next ? idx + 1 : idx - 1;
                dialog = folder[nextIndex];
            }
        }
        return dialog;
    }
    getDialogIndexKeyByFilterId(filterId) {
        if(this.isVirtualFilter(filterId))
            return getDialogIndexKey();
        if(REAL_FOLDERS.has(filterId))
            return getDialogIndexKey(filterId);
        const filter = this.filtersStorage.getFilter(filterId);
        return getDialogIndexKey(filter.localId);
    }
    isDialogUnmuted(dialog) {
        return !this.appNotificationsManager.isPeerLocalMuted({
            peerId: dialog.peerId,
            respectType: true,
            threadId: isForumTopic(dialog) ? dialog.id : undefined
        });
    }
    getFolderUnreadCount(filterId, excludeCollapsedCommunityPeers = false) {
        const folder = this.getFolder(filterId);
        if(excludeCollapsedCommunityPeers) {
            const excludedPeerIds = new Set(this.appCommunitiesManager.getCollapsedCommunityPeerIds(filterId));
            const getSize = (peerIds) => {
                let count = 0;
                for(const peerId of peerIds) {
                    if(!excludedPeerIds.has(peerId)) {
                        ++count;
                    }
                }
                return count;
            };
            return {
                unreadUnmutedCount: getSize(folder.unreadUnmutedPeerIds),
                unreadCount: getSize(folder.unreadPeerIds),
                unreadMentionsCount: getSize(folder.unreadMentionsPeerIds)
            };
        }
        const version = folder.unreadVersion || 0;
        if(folder.cachedUnreadCount && folder.cachedUnreadVersion === version) {
            return folder.cachedUnreadCount;
        }
        const counts = {
            unreadUnmutedCount: folder.unreadUnmutedPeerIds.size,
            unreadCount: folder.unreadPeerIds.size,
            unreadMentionsCount: folder.unreadMentionsPeerIds.size
        };
        folder.cachedUnreadVersion = version;
        folder.cachedUnreadCount = counts;
        return counts;
    }
    getFoldersUnreadCounts(requests) {
        if(!Array.isArray(requests) || !requests.length) {
            return [];
        }
        return requests.map((req) => {
            if(Array.isArray(req)) {
                return this.getFolderUnreadCount(req[0], !!req[1]);
            }
            return this.getFolderUnreadCount(req.filterId, !!req.excludeCollapsedCommunityPeers);
        });
    }
    getCachedDialogs(skipMigrated) {
        const arrays = Array.from(REAL_FOLDERS).map((folderId) => this.getFolderDialogs(folderId, skipMigrated));
        return [].concat(...arrays);
    }
    setDialogIndexInFilter(dialog, indexKey, filter) {
        // if(this.isTopic(dialog)) {
        //   return dialog['index_0'];
        // }
        var _a, _b;
        let index;
        const isVirtual = this.isVirtualFilter(this.getDialogFilterId(dialog));
        const isRealFolder = isVirtual || REAL_FOLDERS.has(filter.id);
        /* if(isRealFolder) {
          // index = getDialogIndex(dialog, indexKey);
          index = this.generateIndexForDialog(dialog, true);
        } else  */ if(this.filtersStorage.testDialogForFilter(dialog, filter)) {
            const pinnedIds = isVirtual ?
                this.getPinnedOrdersByDialog(dialog) :
                filter.pinnedPeerIds;
            const pinnedKey = getDialogKey(dialog);
            const pinnedIndex = pinnedIds.indexOf(pinnedKey);
            if(pinnedIndex !== -1) {
                index = this.generateDialogIndex(getPinnedDateByPosition(pinnedIndex), true);
            }
            else if(((_a = dialog.pFlags) === null || _a === void 0 ? void 0 : _a.pinned) || isRealFolder) {
                index = this.generateIndexForDialog(dialog, true, undefined, !isRealFolder);
            }
            else {
                index = (_b = getDialogIndex(dialog)) !== null && _b !== void 0 ? _b : this.generateIndexForDialog(dialog, true);
            }
        }
        // if(!dialog.hasOwnProperty(indexKey)) {
        //   defineNotNumerableProperties(dialog, [indexKey]);
        // }
        return setDialogIndex(dialog, indexKey, index);
    }
    getDialog(peerId, folderId, topicOrSavedId, skipMigrated = true) {
        const folders = [];
        if(topicOrSavedId) {
            folderId = peerId;
            // skipMigrated = false;
        }
        if(folderId === undefined) {
            folders.push(...Array.from(REAL_FOLDERS).map((folderId) => this.getFolder(folderId).dialogs));
        }
        else {
            folders.push(this.getFolderDialogs(folderId, false));
        }
        let verify;
        if(topicOrSavedId) {
            if(this.isFilterIdForForum(folderId) || this.appPeersManager.isBotforum(peerId)) {
                verify = (dialog) => dialog.id === topicOrSavedId;
            }
            else {
                verify = (dialog) => dialog.savedPeerId === topicOrSavedId;
            }
        }
        else {
            verify = (dialog) => dialog.peerId === peerId;
        }
        for(const folder of folders) {
            let i = 0, skipped = 0;
            for(const length = folder.length; i < length; ++i) {
                const dialog = folder[i];
                if(verify(dialog)) {
                    return [dialog, i - skipped];
                }
                else if(skipMigrated && (dialog.pFlags.hidden || dialog.migratedTo !== undefined)) {
                    ++skipped;
                }
            }
        }
        return [];
    }
    getDialogOnly(peerId) {
        return this.dialogs[peerId];
    }
    getAnyDialog(peerId, topicOrSavedId) {
        if(topicOrSavedId) {
            return peerId.isUser() && !this.appPeersManager.isBotforum(peerId) ? this.savedDialogs[topicOrSavedId] : this.getForumTopic(peerId, topicOrSavedId);
        }
        return this.dialogs[peerId];
    }
    getDialogIndex(peerId, indexKey, topicOrSavedId) {
        const dialog = isObject(peerId) ? peerId : this.getAnyDialog(peerId, topicOrSavedId);
        return getDialogIndex(dialog, indexKey);
    }
    /*
    var date = Date.now() / 1000 | 0;
    var m = date * 0x10000;

    var k = (date + 1) * 0x10000;
    k - m;
    65536
    */
    generateDialogIndex(date, isPinned) {
        date !== null && date !== void 0 ? date : (date = tsNow(true) + this.timeManager.getServerTimeOffset());
        return (date * 0x10000) + (isPinned ? 0 : (++this.dialogsNum & 0xFFFF));
    }
    // public makeFilterForTopics(id: number): MyDialogFilter {
    //   return {
    //     _: 'dialogFilter',
    //     id,
    //   };
    // }
    getDialogFilterId(dialog) {
        let filterId;
        if(isForumTopic(dialog)) {
            filterId = this.getFilterIdForForum(dialog);
        }
        else if(isSavedDialog(dialog)) {
            filterId = dialog.peerId;
        }
        else {
            filterId = dialog.folder_id;
        }
        return filterId;
    }
    getPinnedOrdersByDialog(dialog) {
        return this.getPinnedOrders(this.getDialogFilterId(dialog));
    }
    processDialogForFilters(dialog, noIndex) {
        // let perf = performance.now();
        if((dialog === null || dialog === void 0 ? void 0 : dialog._) === 'forumTopic' && isTempId(dialog.id))
            return;
        if(!isDialog(dialog)) {
            this.processDialogForFilter(dialog, undefined, noIndex);
            return;
        }
        const filters = this.filtersStorage.getFilters();
        for(const id in filters) {
            const filter = filters[id];
            this.processDialogForFilter(dialog, filter, noIndex);
        }
        // spentTime += (performance.now() - perf);
        // console.log('generate index time:', spentTime);
    }
    processDialogForFilter(dialog, filter, noIndex) {
        var _a;
        const folderId = (_a = filter === null || filter === void 0 ? void 0 : filter.id) !== null && _a !== void 0 ? _a : this.getDialogFilterId(dialog);
        const indexKey = this.getDialogIndexKeyByFilterId(folderId);
        const folder = this.getFolder(folderId);
        const dialogs = folder.dialogs;
        const m = {
            dialog: (dialog1) => dialog1.peerId === dialog.peerId,
            forumTopic: (dialog1) => dialog1.id === dialog.id,
            savedDialog: (dialog1) => dialog1.savedPeerId === dialog.savedPeerId
        };
        const cmp = m[dialog._];
        const wasIndex = dialogs.findIndex(cmp);
        const wasDialog = dialogs[wasIndex];
        const wasDialogIndex = this.getDialogIndex(wasDialog, indexKey);
        // if(noIndex && !this.isVirtualFilter(folderId) && folderId > FOLDER_ID_ARCHIVE) {
        //   noIndex = undefined;
        // }
        const newDialogIndex = noIndex ? undefined : this.setDialogIndexInFilter(dialog, indexKey, filter);
        if(wasDialogIndex === newDialogIndex) {
            return false;
        }
        if(!!wasDialogIndex !== !!newDialogIndex) {
            this.prepareFolderUnreadCountModifyingByDialog(folderId, dialog, !!newDialogIndex);
        }
        if(wasIndex !== -1) {
            dialogs.splice(wasIndex, 1);
            if(folder.count !== null) {
                --folder.count;
            }
        }
        if(newDialogIndex) {
            insertInDescendSortedArray(dialogs, dialog, (dialog) => this.getDialogIndex(dialog, indexKey), -1);
            if(wasIndex === -1 && folder.count !== null) {
                ++folder.count;
            }
        }
        return true;
    }
    prepareDialogUnreadCountModifying(dialog, toggle) {
        if(isSavedDialog(dialog)) {
            return () => { };
        }
        const isTopic = isForumTopic(dialog);
        const callbacks = [];
        const folderId = isTopic ? this.getFilterIdForForum(dialog) : dialog.folder_id;
        callbacks.push(this.prepareFolderUnreadCountModifyingByDialog(folderId, dialog, toggle));
        if(!isTopic) {
            const filters = this.filtersStorage.getFilters();
            for(const id in filters) {
                const filter = filters[id];
                if(this.filtersStorage.testDialogForFilter(dialog, filter)) {
                    callbacks.push(this.prepareFolderUnreadCountModifyingByDialog(filter.id, dialog, toggle));
                }
            }
        }
        return () => !toggle && callbacks.forEach((callback) => callback());
    }
    prepareFolderUnreadCountModifyingByDialog(folderId, dialog, toggle) {
        if(isSavedDialog(dialog)) {
            if(toggle !== undefined) {
                return;
            }
            return () => { };
        }
        const wasUnreadCount = this.appMessagesManager.getDialogUnreadCount(dialog);
        const wasUnmuted = this.isDialogUnmuted(dialog);
        const wasUnreadMentionsCount = wasUnreadCount ? dialog.unread_mentions_count : 0;
        if(toggle !== undefined) {
            const addMessagesCount = toggle ? wasUnreadCount : -wasUnreadCount;
            // this.modifyFolderUnreadCount(folderId, addMessagesCount, !!wasUnreadCount, wasUnreadCount && wasUnmuted, dialog);
            this.modifyFolderUnreadCount(folderId, addMessagesCount, !!(toggle && wasUnreadCount), !!(toggle && wasUnreadCount && wasUnmuted), !!(toggle && wasUnreadMentionsCount), dialog, !toggle);
            return;
        }
        return () => {
            const newUnreadCount = this.appMessagesManager.getDialogUnreadCount(dialog);
            const newUnmuted = this.isDialogUnmuted(dialog);
            const newUnreadMentionsCount = newUnreadCount ? dialog.unread_mentions_count : 0;
            const addMessagesCount = newUnreadCount - wasUnreadCount;
            this.modifyFolderUnreadCount(folderId, addMessagesCount, !!newUnreadCount, !!(newUnreadCount && newUnmuted), !!newUnreadMentionsCount, dialog);
        };
    }
    modifyFolderUnreadCount(folderId, addMessagesCount, toggleDialog, toggleUnmuted, toggleMentions, dialog, removing) {
        var _a;
        const {peerId} = dialog;
        const isForum = this.appPeersManager.isForum(peerId);
        const isTopic = isForumTopic(dialog);
        // * a forum's unread state lives in its topics, not in its dialog
        const isForumAggregate = isForum && !isTopic && !dialog.pFlags.view_forum_as_messages;
        if(isForumAggregate && removing) {
            // * the forum is leaving this folder (deleted, left, archived) — its topics are still cached
            // * and still unread, so recomputing the aggregate here would re-add the very peer that's
            // * being removed. No messages were ever counted for a forum either, hence the zero.
            addMessagesCount = 0;
            toggleDialog = toggleUnmuted = toggleMentions = false;
        }
        else if(isForumAggregate) {
            const forumUnreadCount = this.getForumUnreadCount(peerId);
            if(forumUnreadCount instanceof Promise) {
                forumUnreadCount.then(({count, hasUnmuted}) => {
                    dialog = this.getDialogOnly(peerId);
                    const folder = this.getFolder(folderId);
                    if(!dialog ||
                        !this.appPeersManager.isForum(peerId) ||
                        !folder ||
                        !folder.dialogs.some((dialog) => dialog.peerId === peerId)) {
                        return;
                    }
                    this.modifyFolderUnreadCount(folderId, 0, false, false, false, dialog);
                });
                return;
            }
            else {
                addMessagesCount = 0;
                toggleDialog = forumUnreadCount.count > 0;
                toggleUnmuted = forumUnreadCount.hasUnmuted;
            }
        }
        const folder = this.getFolder(folderId);
        if(addMessagesCount) {
            folder.unreadMessagesCount = Math.max(0, folder.unreadMessagesCount + addMessagesCount);
        }
        const key = getDialogKey(dialog);
        let unreadChanged = false;
        if(toggleDialog) {
            if(!folder.unreadPeerIds.has(key)) {
                folder.unreadPeerIds.add(key);
                unreadChanged = true;
            }
        }
        else if(folder.unreadPeerIds.delete(key)) {
            unreadChanged = true;
        }
        if(toggleUnmuted) {
            if(!folder.unreadUnmutedPeerIds.has(key)) {
                folder.unreadUnmutedPeerIds.add(key);
                unreadChanged = true;
            }
        }
        else if(folder.unreadUnmutedPeerIds.delete(key)) {
            unreadChanged = true;
        }
        if(toggleMentions) {
            if(!folder.unreadMentionsPeerIds.has(key)) {
                folder.unreadMentionsPeerIds.add(key);
                unreadChanged = true;
            }
        }
        else if(folder.unreadMentionsPeerIds.delete(key)) {
            unreadChanged = true;
        }
        if(unreadChanged) {
            folder.unreadVersion = (folder.unreadVersion || 0) + 1;
        }
        (_a = folder.dispatchUnreadTimeout) !== null && _a !== void 0 ? _a : (folder.dispatchUnreadTimeout = ctx.setTimeout(() => {
            folder.dispatchUnreadTimeout = undefined;
            const _folder = Object.assign({}, folder);
            delete _folder.dialogs;
            this.rootScope.dispatchEvent('folder_unread', _folder);
            if(isTopic) { // * refresh forum dialog unread count
                this.processChangedUnreadOrUnmuted(peerId);
            }
        }, 0));
    }
    processChangedUnreadOrUnmuted(peerId) {
        const dialog = this.getDialogOnly(peerId);
        if(!dialog) {
            return;
        }
        this.processDialogForFilters(dialog);
        this.prepareDialogUnreadCountModifying(dialog)(); // * because counter won't be changed if only changed muted status
        this.flushMirroredDialogs();
        this.rootScope.dispatchEvent('dialog_unread', {
            peerId,
            dialog
        });
    }
    generateIndexForDialog(dialog, justReturn, message, noPinnedOrderUpdate) {
        if(!justReturn /*  && !isTopic */) {
            return;
        }
        const isTopic = isForumTopic(dialog);
        const _isDialog = isDialog(dialog);
        let topDate = 0, isPinned;
        if(isTopic && dialog.pFlags.hidden && CAN_HIDE_TOPIC) { // general topic must be first
            topDate = HIDDEN_GENERAL_TOPIC_PINNED_DATE;
            isPinned = true;
        }
        else if(dialog.pFlags.pinned && !noPinnedOrderUpdate) {
            topDate = this.generateDialogPinnedDate(dialog);
            isPinned = true;
        }
        else {
            topDate = this.getDialogActivityDate(dialog, message);
        }
        topDate || (topDate = tsNow(true));
        const index = this.generateDialogIndex(topDate, isPinned);
        if(justReturn) {
            return index;
        }
        const indexKey = getDialogIndexKey(dialog.folder_id);
        setDialogIndex(dialog, indexKey, index);
    }
    getDialogActivityDate(dialog, message) {
        var _a;
        const {peerId} = dialog;
        message || (message = this.appMessagesManager.getMessageByPeer(peerId, dialog.top_message));
        let date = (message === null || message === void 0 ? void 0 : message.date) || 0;
        if(isDialog(dialog)) {
            const channelId = this.appPeersManager.isChannel(peerId) && peerId.toChatId();
            if(channelId) {
                const channel = this.appChatsManager.getChat(channelId);
                if(channel.date && channel.date > date) {
                    date = channel.date;
                }
            }
        }
        if((isForumTopic(dialog) || isDialog(dialog)) &&
            ((_a = dialog.draft) === null || _a === void 0 ? void 0 : _a._) === 'draftMessage' &&
            dialog.draft.date > date) {
            date = dialog.draft.date;
        }
        return date;
    }
    getDialogUnreadState(dialog, isMuted) {
        const count = this.appMessagesManager.getDialogUnreadCount(dialog);
        if(!count) {
            return {
                count: 0,
                messages: 0,
                markOnly: false,
                unmuted: false
            };
        }
        const forumUnread = this.getForumUnreadCount(dialog.peerId, true);
        if(forumUnread && !(forumUnread instanceof Promise)) {
            const markOnly = !forumUnread.count && !!dialog.pFlags.unread_mark;
            return {
                count,
                messages: forumUnread.count,
                markOnly,
                unmuted: forumUnread.count ?
                    forumUnread.hasUnmuted :
                    markOnly && !isMuted
            };
        }
        return {
            count,
            messages: dialog.unread_count || 0,
            markOnly: !dialog.unread_count && !!dialog.pFlags.unread_mark,
            unmuted: !isMuted
        };
    }
    generateDialogPinnedDateByIndex(pinnedIndex) {
        return getPinnedDateByPosition(pinnedIndex);
    }
    generateDialogPinnedDate(dialog) {
        const order = this.getPinnedOrdersByDialog(dialog);
        const dialogKey = getDialogKey(dialog);
        let pinnedIndex = order.indexOf(dialogKey);
        if(pinnedIndex === -1) {
            order.unshift(dialogKey);
            pinnedIndex = 0;
            if(isDialog(dialog)) {
                this.savePinnedOrders();
            }
        }
        return getPinnedDateByPosition(pinnedIndex);
    }
    /* public generateDialog(peerId: PeerId) {
      const dialog: Dialog = {
        _: 'dialog',
        pFlags: {},
        peer: this.appPeersManager.getOutputPeer(peerId),
        top_message: 0,
        read_inbox_max_id: 0,
        read_outbox_max_id: 0,
        unread_count: 0,
        unread_mentions_count: 0,
        notify_settings: {
          _: 'peerNotifySettings',
        },
      };

      return dialog;
    } */
    getDialogMessageForState(dialog) {
        const {peerId} = dialog;
        const threadId = isSavedDialog(dialog) ? dialog.savedPeerId : undefined;
        const historyStorage = this.appMessagesManager.getHistoryStorage(peerId, threadId);
        const messagesStorage = this.appMessagesManager.getHistoryMessagesStorage(peerId);
        const history = historyStorage.history.slice;
        let incomingMessage;
        for(let i = 0, length = history.length; i < length; ++i) {
            const mid = history[i];
            const message = this.appMessagesManager.getMessageFromStorage(messagesStorage, mid);
            if(message && !message.pFlags.is_outgoing /*  || peerId === SERVICE_PEER_ID */) {
                incomingMessage = message;
                break;
            }
        }
        return incomingMessage;
    }
    persistDialogToLocalCache(dialog, incomingMessage) {
        if(!isDialog(dialog)) {
            return;
        }
        const accountNumber = typeof this.getAccountNumber === 'function' ? this.getAccountNumber() : undefined;
        if(!accountNumber) {
            return;
        }
        const {peerId} = dialog;
        const peer = typeof this.appPeersManager?.getPeer === 'function' ? this.appPeersManager.getPeer(peerId) : undefined;
        persistDialogSnapshot({
            accountNumber,
            dialogs: [dialog],
            peers: peer ? {[peerId]: peer} : undefined
        });
        if(incomingMessage) {
            persistMessagesSnapshot({
                accountNumber,
                peerId,
                messages: [incomingMessage]
            });
        }
    }
    setDialogToState(dialog) {
        if(!isDialog(dialog)) {
            return;
        }
        const {peerId, pts} = dialog;
        const incomingMessage = this.getDialogMessageForState(dialog);
        if(incomingMessage) {
            const peerIds = getPeerIdsFromMessage(incomingMessage);
            this.peersStorage.requestPeersForKey(peerIds, `topMessage_${peerId}`);
        }
        dialog.topMessage = incomingMessage;
        if(peerId.isAnyChat() && pts) {
            const newPts = this.apiUpdatesManager.getChannelState(peerId.toChatId(), pts).pts;
            dialog.pts = newPts;
        }
        this.storage.set({
            [peerId]: dialog
        });
        this.mirrorDialog(dialog);
        this.persistDialogToLocalCache(dialog, incomingMessage);
        this.peersStorage.requestPeer(peerId, 'dialog');
    }
    pushDialog({dialog, offsetDate, ignoreOffsetDate, saveGlobalOffset}) {
        const _isDialog = isDialog(dialog);
        const {peerId} = dialog;
        const key = getDialogKey(dialog);
        if(_isDialog) {
            this.dialogs[key] = dialog;
        }
        else if(isForumTopic(dialog)) {
            const forumTopics = this.getForumTopicsCache(peerId);
            forumTopics.topics.set(key, dialog);
            this.mirrorDialogList('topics', `${peerId}_${key}`, dialog);
        }
        else if(isSavedDialog(dialog)) {
            this.savedDialogs[key] = dialog;
            this.mirrorDialogList('saved', '' + key, dialog);
        }
        offsetDate !== null && offsetDate !== void 0 ? offsetDate : (offsetDate = this.getDialogOffsetDate(dialog));
        // if(!isTopic) {
        this.processDialogForFilters(dialog);
        // }
        // ! a topic's offset date would come from the FORUM's history (topics have no history of their
        // ! own here), which has nothing to do with the topic list's own ordering — forum topics are
        // ! paginated by the last topic's offsets instead, so no global offset date is kept for them
        if(offsetDate && !dialog.pFlags.pinned && !isForumTopic(dialog)) {
            if(_isDialog && saveGlobalOffset) {
                const savedGlobalOffsetDate = this.dialogsOffsetDate[GLOBAL_FOLDER_ID];
                if(!savedGlobalOffsetDate || offsetDate < savedGlobalOffsetDate) {
                    this.setDialogOffsetDate(GLOBAL_FOLDER_ID, offsetDate);
                }
            }
            const folderId = this.getDialogFilterId(dialog);
            const savedOffsetDate = this.dialogsOffsetDate[folderId];
            if(!savedOffsetDate || offsetDate < savedOffsetDate) {
                // if(pos !== -1) {
                if(!ignoreOffsetDate && !this.isDialogsLoaded(folderId)) {
                    this.dropDialog(peerId, getDialogThreadId(dialog), true);
                    return;
                }
                this.setDialogOffsetDate(folderId, offsetDate);
            }
        }
        this.setDialogToState(dialog);
        // if(pos === -1) {
        // this.prepareFolderUnreadCountModifyingByDialog(folder_id, dialog, true);
        // }
        // const indexKey = getDialogIndexKey(folder_id);
        // /* const newPos =  */insertInDescendSortedArray(dialogs, dialog, (dialog) => getDialogIndex(dialog, indexKey), -1);
        /* if(pos !== -1 && pos !== newPos) {
          rootScope.dispatchEvent('dialog_order', {dialog, pos: newPos});
        } */
    }
    dropDialogFromFolders(peerId, topicOrSavedId, keepLocal) {
        const foundDialog = this.getDialog(peerId, undefined, topicOrSavedId, false);
        const [dialog, index] = foundDialog;
        if(dialog) {
            const filterId = this.getDialogFilterId(dialog);
            // const folder = this.getFolder(filterId);
            // folder.dialogs.splice(index, 1);
            const wasPinned = indexOfAndSplice(this.getPinnedOrders(filterId), getDialogKey(dialog)) !== undefined;
            this.processDialogForFilters(dialog, true);
            if(!keepLocal) {
                if(isForumTopic(dialog)) {
                    const cache = this.getForumTopicsCache(peerId);
                    cache.index.indexObject(topicOrSavedId, '');
                }
                else if(isSavedDialog(dialog)) {
                }
                else {
                    this.dialogsIndex.indexObject(peerId, '');
                }
            }
            if(wasPinned) {
                this.savePinnedOrders();
            }
        }
        return foundDialog;
    }
    dropDialog(peerId, topicOrSavedId, keepLocal) {
        const dialog = this.getAnyDialog(peerId, topicOrSavedId);
        const foundDialog = this.dropDialogFromFolders(peerId, topicOrSavedId, keepLocal);
        if(dialog) {
            if(!keepLocal) {
                if(isForumTopic(dialog)) {
                    this.getForumTopicsCache(peerId).topics.delete(topicOrSavedId);
                    this.mirrorDialogList('topics', `${peerId}_${topicOrSavedId}`, undefined);
                }
                else if(isSavedDialog(dialog)) {
                    delete this.savedDialogs[topicOrSavedId];
                    this.mirrorDialogList('saved', '' + topicOrSavedId, undefined);
                }
                else {
                    delete this.dialogs[peerId];
                    this.mirrorDroppedDialog(peerId);
                }
            }
            this.clearDialogFromState(dialog, keepLocal);
        }
        return foundDialog;
    }
    clearDialogFromState(dialog, keepLocal) {
        if(!isDialog(dialog)) {
            return;
        }
        const {peerId} = dialog;
        this.peersStorage.requestPeersForKey([], `topMessage_${peerId}`);
        this.peersStorage.releasePeer(peerId, 'dialog');
        this.storage.delete(peerId, keepLocal);
        if(!keepLocal) {
            const accountNumber = typeof this.getAccountNumber === 'function' ? this.getAccountNumber() : undefined;
            if(accountNumber) {
                deleteDialogSnapshot({accountNumber, peerId});
            }
        }
    }
    dropDialogWithEvent(peerId, topicOrSavedId) {
        const dropped = this.dropDialog(peerId, topicOrSavedId);
        if(dropped.length) {
            this.rootScope.dispatchEvent('dialog_drop', dropped[0]);
        }
        return dropped;
    }
    /**
     * leaving chat, leaving channel, deleting private dialog
     */
    dropDialogOnDeletion(peerId, topicOrSavedId) {
        this.dropDialogWithEvent(peerId, topicOrSavedId);
        // * drop 'you joined this channel' service message
        if(this.appPeersManager.isBroadcast(peerId)) {
            const historyStorage = this.appMessagesManager.getHistoryStorage(peerId);
            const mid = historyStorage === null || historyStorage === void 0 ? void 0 : historyStorage.channelJoinedMid;
            if(mid) {
                historyStorage.channelJoinedMid = undefined;
                this.apiUpdatesManager.processLocalUpdate({
                    _: 'updateDeleteChannelMessages',
                    channel_id: peerId.toChatId(),
                    messages: [mid],
                    pts: undefined,
                    pts_count: undefined
                });
            }
        }
        this.rootScope.dispatchEvent('peer_deleted', peerId);
    }
    applyDialogs(result, peerId) {
        // * В эту функцию попадут только те диалоги, в которых есть read_inbox_max_id и read_outbox_max_id, в отличие от тех, что будут в getTopMessages
        const isForum = result._ === 'messages.forumTopics';
        const isSaved = result._ === 'messages.savedDialogs';
        const isDialog = !isForum && !isSaved;
        const items = isForum ? result.topics : result.dialogs;
        if(isForum) {
            this.processTopics(peerId, result);
        }
        else if(isDialog) {
            this.filterDialogsForStorage(result.dialogs);
        }
        this.appMessagesManager.saveApiResult(result);
        // this.appMessagesManager.log('applyConversation', dialogsResult);
        const updatedDialogs = new Map();
        const getUpdateCache = (peerId) => {
            let cache = updatedDialogs.get(peerId);
            if(!cache) {
                updatedDialogs.set(peerId, cache = {});
            }
            return cache;
        };
        items.forEach((dialog) => {
            var _a, _b, _c;
            assumeType(dialog);
            const peerId = this.getDialogPeerId(dialog);
            let topMid = dialog.top_message;
            const {pendingTopMsgs} = this.appMessagesManager;
            let pendingTopMsgKey, dialogKey;
            if(isDialog) {
                pendingTopMsgKey = peerId;
            }
            else if(isForum) {
                dialogKey = this.appMessagesIdsManager.generateMessageId(dialog.id, this.getDialogPeerId(dialog).toChatId());
                pendingTopMsgKey = `${peerId}_${dialogKey}`;
            }
            else {
                dialogKey = getPeerId(dialog.peer);
                pendingTopMsgKey = `${peerId}_${dialogKey}`;
            }
            const topPendingMid = pendingTopMsgs[pendingTopMsgKey];
            if(topPendingMid) {
                const topPendingMessage = this.appMessagesManager.getMessageByPeer(peerId, topPendingMid);
                const topMessage = this.appMessagesManager.getMessageByPeer(peerId, topMid);
                if(!topMid || (topPendingMessage && (!topMessage || (topPendingMessage === null || topPendingMessage === void 0 ? void 0 : topPendingMessage.date) > (topMessage === null || topMessage === void 0 ? void 0 : topMessage.date)))) {
                    dialog.top_message = topMid = topPendingMid;
                    this.appMessagesManager.getHistoryStorage(peerId, dialogKey)._maxId = topPendingMid;
                }
            }
            if(topMid || ((_a = dialog.draft) === null || _a === void 0 ? void 0 : _a._) === 'draftMessage') {
                if(this.saveDialog({dialog})) {
                    const cache = getUpdateCache(peerId);
                    if(isForum) {
                        ((_b = cache.topics) !== null && _b !== void 0 ? _b : (cache.topics = new Map())).set(dialog.id, dialog);
                    }
                    else if(isSaved) {
                        ((_c = cache.saved) !== null && _c !== void 0 ? _c : (cache.saved = new Map())).set(dialog.savedPeerId, dialog);
                    }
                    else {
                        cache.dialog = dialog;
                    }
                }
            }
            else {
                this.dropDialogWithEvent(peerId, dialogKey);
            }
            const key = this.appMessagesManager.getUpdateAfterReloadKey(peerId, dialogKey);
            const updates = this.appMessagesManager.newUpdatesAfterReloadToHandle[key];
            if(updates !== undefined) {
                const slicedUpdates = [...updates]; // ! have to clone set, otherwise will have infinite loop if element is inserted again
                for(const update of slicedUpdates) {
                    updates.delete(update);
                    this.apiUpdatesManager.saveUpdate(update);
                }
                if(!updates.size) {
                    delete this.appMessagesManager.newUpdatesAfterReloadToHandle[key];
                }
            }
        });
        if(updatedDialogs.size) {
            this.flushMirroredDialogs();
            this.rootScope.dispatchEvent('dialogs_multiupdate', updatedDialogs);
        }
    }
    filterDialogsForStorage(dialogs, onPinnedOrder, folderId = FOLDER_ID_ALL) {
        if(onPinnedOrder) {
            onPinnedOrder(extractPinnedOrderFromDialogs(dialogs, {
                folderId,
                getPeerId: (peer) => this.appPeersManager.getPeerId(peer)
            }));
        }
        // Save pseudo-dialog settings before processing any linked dialog. The server does not
        // guarantee their relative order, while callers iterate the remaining dialogs in reverse.
        forEachReverse(dialogs, (dialog, idx, arr) => {
            if(dialog._ === 'dialogCommunity') {
                this.saveDialog({dialog});
                arr.splice(idx, 1);
            }
            else if(dialog._ === 'dialogFolder') {
                // ! fix 'dialogFolder', maybe there is better way to do it, this only can happen by 'messages.getPinnedDialogs' by folder_id: 0
                arr.splice(idx, 1);
            }
        });
        return dialogs;
    }
    applyLocalForumTopics(peerId, topics) {
        // NB: `peerId` MUST be passed through — `processTopics` reads `peerId.isAnyChat()` and re-encodes
        // every topic id against the forum's channel; without it the whole apply throws (swallowed by the
        // update dispatcher) and the topic is silently lost. Also: NO `pts` field — a `pts` present here
        // makes `processTopics` call `addChannelState(pts)`, which throws on `pts: 0`.
        this.dialogsStorage.applyDialogs({
            _: 'messages.forumTopics',
            topics: topics,
            count: 0,
            chats: [],
            messages: [],
            pFlags: {},
            users: []
        }, peerId);
    }
    // ! do not use draft here, empty dialogs with drafts are excluded from .getDialogs response
    getDialogOffsetDate(dialog) {
        const message = this.getDialogMessageForState(dialog);
        return (message === null || message === void 0 ? void 0 : message.date) || 0;
    }
    setDialogOffsetDate(folderId, offsetDate) {
        this.log('setting offset date', folderId, offsetDate);
        return this.dialogsOffsetDate[folderId] = offsetDate;
    }
    canSaveDialog(peerId, dialog) {
        if(peerId.isAnyChat()) {
            const chat = this.appChatsManager.getChat(peerId.toChatId());
            // ! chatForbidden stays for chat where you're kicked
            if(chat._ === 'channelForbidden' ||
                // (chat as Chat.chat).pFlags.deactivated || // ! deactivated means migrated, must save them
                // || chat._ === 'chatForbidden'
                chat.pFlags.left
            // || (chat as any).pFlags.kicked
            ) {
                return false;
            }
        }
        else if(this.appUsersManager.isDeleted(peerId.toUserId()) && !getServerMessageId(dialog.top_message)) {
            return false;
        }
        return true;
    }
    getDialogPeerId(dialog) {
        const {peerId} = dialog;
        if(peerId) {
            return peerId;
        }
        if(isSavedDialog(dialog)) {
            return this.appPeersManager.peerId;
        }
        return this.appPeersManager.getPeerId(dialog.peer);
    }
    /**
     * Won't save migrated from peer, forbidden peers, left and kicked
     */
    saveDialog({dialog, ignoreOffsetDate, saveGlobalOffset}) {
        var _a, _b, _c, _d;
        if(dialog._ === 'dialogCommunity') {
            this.appNotificationsManager.savePeerSettings({
                communityId: dialog.community_id,
                settings: dialog.notify_settings
            });
            (_a = this.appCommunitiesManager) === null || _a === void 0 ? void 0 : _a.saveCommunityDialog(dialog);
            return false;
        }
        const isTopic = isForumTopic(dialog);
        const isSaved = isSavedDialog(dialog);
        const _isDialog = isDialog(dialog);
        const peerId = this.getDialogPeerId(dialog);
        const channelId = this.appPeersManager.isChannel(peerId) ? peerId.toChatId() : undefined;
        const savedPeerId = isSaved ? getPeerId(dialog.peer) : undefined;
        const topicId = isTopic ?
            dialog.id = this.appMessagesIdsManager.generateMessageId(dialog.id, channelId) :
            (isSaved ? savedPeerId : undefined);
        // * the server stamps 'folder_id' on every dialog that lives outside the main folder, in
        // * folder-scoped answers too, so its absence always means the main folder
        const folderId = _isDialog ? ((_b = dialog.folder_id) !== null && _b !== void 0 ? _b : FOLDER_ID_ALL) : undefined;
        if(!peerId) {
            this.log.error('saveConversation no peerId???', dialog, folderId);
            return false;
        }
        if(_isDialog && !channelId && peerId.isAnyChat()) {
            const chat = this.appChatsManager.getChat(peerId.toChatId());
            if(chat && chat.migrated_to && chat.pFlags.deactivated) {
                const migratedToPeer = this.appPeersManager.getPeerId(chat.migrated_to);
                this.appMessagesManager.migratedFromTo[peerId] = migratedToPeer;
                this.appMessagesManager.migratedToFrom[migratedToPeer] = peerId;
                dialog.migratedTo = migratedToPeer;
                // return;
            }
        }
        if(_isDialog && !this.canSaveDialog(peerId, dialog)) {
            return false;
        }
        if(isTopic) {
            const cache = this.getForumTopicsCache(peerId);
            cache.index.indexObject(topicId, dialog.title);
        }
        else if(_isDialog && !dialog.migratedTo) {
            const peerText = this.appPeersManager.getPeerSearchText(peerId);
            this.dialogsIndex.indexObject(peerId, peerText);
        }
        const wasDialogBefore = this.getAnyDialog(peerId, topicId);
        let mid, message;
        if(dialog.top_message || true) {
            mid = this.appMessagesIdsManager.generateMessageId(dialog.top_message, channelId); // dialog.top_message;
            // preserve outgoing message
            const wasTopMessage = (wasDialogBefore === null || wasDialogBefore === void 0 ? void 0 : wasDialogBefore.top_message) && this.appMessagesManager.getMessageByPeer(peerId, wasDialogBefore.top_message);
            if(((_c = wasTopMessage === null || wasTopMessage === void 0 ? void 0 : wasTopMessage.pFlags) === null || _c === void 0 ? void 0 : _c.is_outgoing) && wasDialogBefore.top_message >= mid) {
                mid = wasDialogBefore.top_message;
            }
            message = this.appMessagesManager.getMessageByPeer(peerId, mid);
        } /*  else {
          mid = this.appMessagesManager.generateTempMessageId(peerId);
          message = {
            _: 'message',
            id: mid,
            mid,
            from_id: this.appPeersManager.getOutputPeer(this.appUsersManager.getSelf().id.toPeerId(false)),
            peer_id: this.appPeersManager.getOutputPeer(peerId),
            pFlags: {out: true},
            date: 0,
            message: ''
          };
          this.appMessagesManager.saveMessages([message], {isOutgoing: true});
        } */
        // if(!message?.pFlags) {
        //   this.appMessagesManager.log.error('saveConversation no message:', dialog, message);
        // }
        dialog.top_message = mid;
        // dialog.unread_count = wasDialogBefore && dialog.read_inbox_max_id === getServerMessageId(wasDialogBefore.read_inbox_max_id) ? wasDialogBefore.unread_count : dialog.unread_count;
        if(!isSaved) {
            dialog.read_inbox_max_id = this.appMessagesIdsManager.generateMessageId(wasDialogBefore && !dialog.read_inbox_max_id ? wasDialogBefore.read_inbox_max_id : dialog.read_inbox_max_id, channelId);
            dialog.read_outbox_max_id = this.appMessagesIdsManager.generateMessageId(wasDialogBefore && !dialog.read_outbox_max_id ? wasDialogBefore.read_outbox_max_id : dialog.read_outbox_max_id, channelId);
            // Stale-snapshot guard: if local read state has advanced past what the
            // server snapshot reports (e.g. user just read messages locally and a
            // delayed reloadConversation result lands afterwards), preserve the
            // local read cursor and unread counts. Otherwise the counter visibly
            // jumps back up before the next read brings it down again — looks
            // like the unread count "duplicated".
            if(wasDialogBefore) {
                const wasReadInbox = wasDialogBefore.read_inbox_max_id;
                const wasReadOutbox = wasDialogBefore.read_outbox_max_id;
                const wasUnread = wasDialogBefore.unread_count;
                const wasUnreadMentions = wasDialogBefore.unread_mentions_count;
                const wasUnreadReactions = wasDialogBefore.unread_reactions_count;
                const wasUnreadPollVotes = wasDialogBefore.unread_poll_votes_count;
                if(wasReadInbox > dialog.read_inbox_max_id) {
                    dialog.read_inbox_max_id = wasReadInbox;
                    if(typeof wasUnread === 'number') {
                        dialog.unread_count = Math.min(dialog.unread_count, wasUnread);
                    }
                    if(typeof wasUnreadMentions === 'number') {
                        dialog.unread_mentions_count = Math.min(dialog.unread_mentions_count, wasUnreadMentions);
                    }
                    if(typeof wasUnreadReactions === 'number') {
                        dialog.unread_reactions_count = Math.min(dialog.unread_reactions_count, wasUnreadReactions);
                    }
                    if(typeof wasUnreadPollVotes === 'number') {
                        dialog.unread_poll_votes_count = Math.min(dialog.unread_poll_votes_count, wasUnreadPollVotes);
                    }
                }
                if(wasReadOutbox > dialog.read_outbox_max_id) {
                    dialog.read_outbox_max_id = wasReadOutbox;
                }
            }
        }
        if(_isDialog && dialog.folder_id === undefined) {
            if(dialog._ === 'dialog') {
                dialog.folder_id = folderId;
            } /*  else if(dialog._ === 'dialogFolder') {
              dialog.folder_id = dialog.folder.id;
            } */
        }
        // * a dialog can only be pinned in the folder it lives in. When the move is learned from a
        // * dialogs answer instead of 'updateFolderPeers' (offline while it happened, another device),
        // * nothing drops the peer from the old folder's order — and the order is persisted, so the
        // * dead entry silently eats a slot of that folder's pin limit forever
        if(_isDialog && wasDialogBefore) {
            const wasFolderId = (_d = wasDialogBefore.folder_id) !== null && _d !== void 0 ? _d : FOLDER_ID_ALL;
            if(wasFolderId !== folderId && indexOfAndSplice(this.getPinnedOrders(wasFolderId), peerId) !== undefined) {
                this.savePinnedOrders();
            }
        }
        if(!isSaved) {
            dialog.draft = this.appDraftsManager.saveDraft({
                peerId,
                threadId: topicId,
                draft: dialog.draft
            });
        }
        else {
            dialog.savedPeerId = savedPeerId;
        }
        dialog.peerId = peerId;
        // dialog.indexes ??= {} as any;
        // * Because we saved message without dialog present
        if(!isSaved && message && message.pFlags.is_outgoing) {
            const isOut = message.pFlags.out;
            const maxId = dialog[isOut ? 'read_outbox_max_id' : 'read_inbox_max_id'];
            if(mid > maxId) {
                message.pFlags.unread = true;
                if(!dialog.unread_count && !isOut) {
                    ++dialog.unread_count;
                }
            }
            else {
                delete message.pFlags.unread;
            }
        }
        const historyStorage = this.appMessagesManager.getHistoryStorage(peerId, topicId);
        const slice = historyStorage.history.slice;
        if(!mid) {
        }
        else if(!slice.length || !slice.isEnd(SliceEnd.Bottom)) { // * second condition will probably never happen, however, if it does, then it will fix slice with top_message
            historyStorage.history.unshift(mid);
            historyStorage.count || (historyStorage.count = historyStorage.history.length);
            if(this.appMessagesManager.mergeReplyKeyboard(historyStorage, message)) {
                this.rootScope.dispatchEvent('history_reply_markup', {peerId});
            }
            if(historyStorage.originalInsertSlice) {
                this.appMessagesManager.insertChannelJoinedService(peerId, historyStorage, historyStorage.history.slice);
            }
        }
        else if(_isDialog && !wasDialogBefore) {
            this.appMessagesManager.insertChannelJoinedService(peerId, historyStorage);
        }
        // * if set channel joined message
        if(_isDialog && dialog.top_message < historyStorage.history.first[0]) {
            mid = dialog.top_message = historyStorage.history.first[0];
            dialog.topMessage = this.appMessagesManager.getMessageByPeer(peerId, dialog.top_message);
        }
        historyStorage._maxId = mid;
        if(!isSaved) {
            historyStorage.readMaxId = dialog.read_inbox_max_id;
            historyStorage.readOutboxMaxId = dialog.read_outbox_max_id;
            this.appNotificationsManager.savePeerSettings({
                peerId,
                threadId: isTopic ? dialog.id : undefined,
                settings: dialog.notify_settings
            });
        }
        if(_isDialog && channelId && dialog.pts) {
            this.apiUpdatesManager.addChannelState(channelId, dialog.pts);
        }
        this.generateIndexForDialog(dialog);
        if(wasDialogBefore) {
            // fix unread count
            const releaseUnreadCount = this.dialogsStorage.prepareDialogUnreadCountModifying(wasDialogBefore);
            safeReplaceObject(wasDialogBefore, dialog);
            releaseUnreadCount();
        }
        this.pushDialog({
            dialog,
            ignoreOffsetDate,
            saveGlobalOffset
        });
        if(isTopic) {
            this.processTopicUpdate(dialog, wasDialogBefore);
        }
        return true;
    }
    processTopicUpdate(topic, oldTopic) {
        if(!oldTopic) {
            return;
        }
        const {peerId, id: threadId} = topic;
        const isIconChanged = topic.icon_emoji_id !== oldTopic.icon_emoji_id;
        const isTitleChanged = topic.title !== oldTopic.title;
        const isChanged = isIconChanged || isTitleChanged;
        if(isIconChanged) {
            this.rootScope.dispatchEvent('avatar_update', {peerId, threadId});
        }
        if(isChanged) {
            this.rootScope.dispatchEvent('peer_title_edit', {peerId, threadId});
        }
    }
    prepareFolderForFilter(filterId) {
        if(this.isVirtualFilter(filterId) || REAL_FOLDERS.has(filterId)) {
            return;
        }
        const promises = [];
        const fillContactsResult = this.appUsersManager.fillContacts();
        if(!fillContactsResult.cached) {
            promises.push(fillContactsResult.promise);
        }
        const reloadMissingDialogsPromise = this.filtersStorage.reloadMissingPeerIds(filterId);
        if(reloadMissingDialogsPromise) {
            promises.push(reloadMissingDialogsPromise);
        }
        return promises.length ? Promise.all(promises) : undefined;
    }
    getOffsetByIndex(dialogs, offsetIndex, indexKey) {
        let offset = 0;
        if(offsetIndex > 0) {
            for(const length = dialogs.length; offset < length; ++offset) {
                if(offsetIndex > this.getDialogIndex(dialogs[offset], indexKey)) {
                    break;
                }
            }
        }
        return offset;
    }
    getDialogs(options) {
        const {query = '', offsetIndex, limit = 20, filterId = FOLDER_ID_ALL, filterType = this.getFilterType(filterId), skipMigrated = filterType === FilterType.Forum, forceLocal, recursion} = options;
        const isForum = this.isFilterIdForForum(filterId);
        const isBotforum = this.appPeersManager.isBotforum(filterId);
        const isVirtualFilter = this.isVirtualFilter(filterId);
        const preparePromise = this.prepareFolderForFilter(filterId);
        if(preparePromise) {
            return preparePromise.then(() => {
                return this.getDialogs(options);
            });
        }
        // let's load only first pages by certain folderId. next pages will load without folder filtering
        const realFolderId /* : REAL_FOLDER_ID */ = (!REAL_FOLDERS.has(filterId) || this.getOffsetDate(filterId)) && !isVirtualFilter ?
            GLOBAL_FOLDER_ID :
            filterId /*  as REAL_FOLDER_ID */;
        let curDialogStorage = this.getFolderDialogs(filterId, skipMigrated);
        const indexKey = this.getDialogIndexKeyByFilterId(filterId);
        const isSearchSupported = filterType !== FilterType.Saved;
        const isServerSearchSupported = filterType === FilterType.Forum;
        if(TEST_NO_SAVED && filterType === FilterType.Saved) {
            throw makeError('SAVED_DIALOGS_UNSUPPORTED');
        }
        if(query && isSearchSupported) {
            if(!limit || this.cachedResults.query !== query || this.cachedResults.folderId !== filterId || recursion) {
                this.cachedResults.query = query;
                this.cachedResults.folderId = filterId;
                const index = (isForum || isBotforum) ? this.getForumTopicsCache(filterId).index : this.dialogsIndex;
                const results = index.search(query);
                const dialogs = [];
                if(isForum || isBotforum)
                    for(const topicId of results) {
                        const topic = this.getForumTopic(filterId, topicId);
                        if(topic) {
                            dialogs.push(topic);
                        }
                    }
                else
                    for(const peerId of results) {
                        const dialog = this.dialogs[peerId];
                        if(dialog && dialog.folder_id === filterId) {
                            dialogs.push(dialog);
                        }
                    }
                dialogs.sort((d1, d2) => this.getDialogIndex(d2, indexKey) - this.getDialogIndex(d1, indexKey));
                this.cachedResults.dialogs = dialogs;
                this.cachedResults.count = dialogs.length;
            }
            curDialogStorage = this.cachedResults.dialogs;
        }
        else {
            this.cachedResults.query = '';
        }
        let offset = this.getOffsetByIndex(curDialogStorage, offsetIndex, indexKey);
        const loadedAll = this.isDialogsLoaded(realFolderId);
        const isEnoughDialogs = curDialogStorage.length >= (offset + limit);
        if((isServerSearchSupported ? false : query) || loadedAll || isEnoughDialogs || forceLocal) {
            const dialogs = curDialogStorage.slice(offset, offset + limit);
            return {
                dialogs,
                count: loadedAll ? curDialogStorage.length : this.getFolder(filterId).count,
                isTopEnd: curDialogStorage.length && ((dialogs[0] && dialogs[0] === curDialogStorage[0]) || this.getDialogIndex(curDialogStorage[0], indexKey) < offsetIndex),
                isEnd: ((isServerSearchSupported ? false : query) || loadedAll) && (offset + limit) >= curDialogStorage.length
            };
        }
        return this.appMessagesManager.getTopMessages({
            limit,
            folderId: realFolderId,
            query,
            offsetTopic: isForum || isBotforum ? curDialogStorage[curDialogStorage.length - 1] : undefined,
            excludeCommunityDialogs: filterType === FilterType.Folder && filterId === FOLDER_ID_ALL
        }).then((result) => {
            var _a;
            if(query) {
                return this.getDialogs(Object.assign(Object.assign({}, options), {forceLocal: true, recursion: true}));
            }
            const folder = this.getFolder(filterId);
            folder.count = result.count;
            if(skipMigrated) {
                curDialogStorage = this.getFolderDialogs(filterId, skipMigrated);
            }
            offset = this.getOffsetByIndex(curDialogStorage, offsetIndex, indexKey);
            // this.log.warn(offset, offset + limit, curDialogStorage.dialogs.length, this.dialogs.length);
            const dialogs = curDialogStorage.slice(offset, offset + limit);
            return {
                dialogs,
                count: result.isEnd ? curDialogStorage.length : (_a = result.count) !== null && _a !== void 0 ? _a : curDialogStorage.length,
                isTopEnd: curDialogStorage.length && ((dialogs[0] && dialogs[0] === curDialogStorage[0]) || this.getDialogIndex(curDialogStorage[0], indexKey) < offsetIndex),
                // isEnd: this.isDialogsLoaded(realFolderId) && (offset + limit) >= curDialogStorage.length
                isEnd: result.isEnd && curDialogStorage[curDialogStorage.length - 1] === dialogs[dialogs.length - 1]
            };
        });
    }
    async searchFolderDialogs(query, folderId, limit = 20) {
        const loadedAll = this.isDialogsLoaded(folderId);
        const [{dialogs}, serverPeerIds] = await Promise.all([
            this.getDialogs({query, filterId: folderId, limit}),
            loadedAll ? [] : this.appUsersManager.searchContacts(query, limit).then(
                ({my_results}) => my_results,
                () => []
            )
        ]);
        const peerIds = new Set(dialogs.map((dialog) => dialog.peerId));
        // * a dialog older than the loaded part of its folder is not kept, so its folder is read off the answer
        const serverDialogs = await Promise.all(serverPeerIds.map((peerId) => {
            return this.getDialogOnly(peerId) ?? this.appMessagesManager.reloadConversation(peerId).catch(noop);
        }));
        for(const dialog of serverDialogs) {
            if(dialog && (dialog.folder_id ?? FOLDER_ID_ALL) === folderId) {
                peerIds.add(dialog.peerId);
            }
        }
        return [...peerIds].slice(0, limit);
    }
    async getUnreadDialogs({
        filterId,
        offsetIndex,
        limit = 20,
        skipMigrated = true,
        keepPeerIds
    }) {
        await Promise.all([
            this.prepareFolderForFilter(filterId),
            this.appMessagesManager.fillConversations()
        ]);
        const {unreadPeerIds} = this.getFolder(filterId);
        const kept = new Set(keepPeerIds);
        const unreadDialogs = this.getFolderDialogs(filterId, skipMigrated).filter((dialog) => {
            const key = getDialogKey(dialog);
            return unreadPeerIds.has(key) || kept.has(key);
        });
        const offset = this.getOffsetByIndex(unreadDialogs, offsetIndex, this.getDialogIndexKeyByFilterId(filterId));
        return {
            dialogs: unreadDialogs.slice(offset, offset + limit),
            count: unreadDialogs.length,
            isEnd: offset + limit >= unreadDialogs.length,
            unreadPeerIds: [...unreadPeerIds]
        };
    }
    async markFolderAsRead(folderId, excludeCollapsedCommunityPeers = false) {
        const folder = this.getFolder(folderId);
        const excludedPeerIds = excludeCollapsedCommunityPeers ?
            new Set(this.appCommunitiesManager.getCollapsedCommunityPeerIds(folderId)) :
            undefined;
        const peerIds = [...folder.unreadPeerIds].filter((peerId) => {
            return !(excludedPeerIds === null || excludedPeerIds === void 0 ? void 0 : excludedPeerIds.has(peerId));
        });
        for(const peerId of peerIds) {
            await this.appMessagesManager.markDialogUnread({peerId, read: true});
        }
    }
    // * FORUMS SECTION
    flushForumTopicsCache(peerId) {
        const cache = this.forumTopics.get(peerId);
        if(!cache) {
            return;
        }
        const folder = this.folders[peerId];
        if(folder) {
            if(folder.dispatchUnreadTimeout) {
                clearTimeout(folder.dispatchUnreadTimeout);
            }
            delete this.allDialogsLoaded[peerId];
            delete this.pinnedOrders[peerId];
            delete this.dialogsOffsetDate[peerId];
            delete this.folders[peerId];
        }
        cache.topics.clear();
        cache.temporaryTopics.clear();
        // for permanent delete
        // this.forumTopics.delete(peerId);
    }
    getForumTopicsCache(peerId) {
        let forumTopics = this.forumTopics.get(peerId);
        if(!forumTopics) {
            forumTopics = {
                topics: new Map(),
                temporaryTopics: new Map(),
                deletedTopics: new Set(),
                getTopicPromises: new Map(),
                index: this.createSearchIndex()
            };
            this.forumTopics.set(peerId, forumTopics);
        }
        return forumTopics;
    }
    getForumTopicById(peerId, topicId) {
        var _a;
        if(!this.appPeersManager.isForum(peerId) && !this.appPeersManager.isBotforum(peerId)) {
            return Promise.reject(makeError('CHANNEL_FORUM_MISSING'));
        }
        const cache = this.getForumTopicsCache(peerId);
        let promise;
        if(topicId) {
            promise = cache.getTopicPromises.get(topicId);
            if(promise) {
                return promise;
            }
            if(cache.deletedTopics.has(topicId)) {
                return Promise.resolve(undefined);
            }
            cache.getTopicPromises.set(topicId, promise = deferredPromise());
        }
        (_a = cache.getTopicsPromise) !== null && _a !== void 0 ? _a : (cache.getTopicsPromise = pause(0).then(() => {
            const promises = {};
            const ids = [];
            for(const [topicId, promise] of cache.getTopicPromises) {
                promises[topicId] = promise;
                ids.push(getServerMessageId(topicId));
            }
            cache.getTopicPromises.clear();
            // Resolve any topic promises the response didn't fulfil with `undefined`, and decide which to
            // remember as deleted. `deletedTopics` is a permanent in-memory blacklist (the by-id fetch
            // short-circuits on it), so we must only add a topic that's GENUINELY gone — otherwise a
            // transient miss hides a live topic until a full app reload (reopening the forum or even
            // receiving new messages in that topic never brings it back). A topic counts as gone only when
            // the request succeeded AND the server explicitly returned it as `forumTopicDeleted`. A request
            // error, or a topic merely ABSENT from the response (e.g. a brand-new topic not yet queryable
            // by id right after creation — a replication-lag race), must stay refetchable.
            const resolveLeft = (isDeleted) => {
                for(const topicId in promises) {
                    promises[topicId].resolve(undefined);
                    if(isDeleted(+topicId)) {
                        cache.deletedTopics.add(+topicId);
                    }
                }
            };
            if(this.getForumTopicsCache(peerId) !== cache) {
                resolveLeft(() => false);
                return;
            }
            const topicsFolder = this.getFolder(peerId);
            return Promise.all([
                this.apiManager.invokeApi('messages.getForumTopicsByID', {
                    peer: this.appPeersManager.getInputPeerById(peerId),
                    topics: ids
                }),
                topicsFolder.count === null && this.apiManager.invokeApi('messages.getForumTopics', {
                    peer: this.appPeersManager.getInputPeerById(peerId),
                    offset_date: 0,
                    offset_id: 0,
                    limit: 1,
                    offset_topic: 0
                })
            ]).then(([messagesForumTopics, allMessagesForumTopicsResult]) => {
                if(this.getForumTopicsCache(peerId) !== cache) {
                    resolveLeft(() => false);
                    return;
                }
                // capture the topics the server EXPLICITLY reported as deleted before applyDialogs filters
                // `forumTopicDeleted` out (ids here are raw server ids)
                const deletedServerIds = new Set((messagesForumTopics.topics || [])
                    .filter((topic) => topic._ === 'forumTopicDeleted')
                    .map((topic) => topic.id));
                this.applyDialogs(messagesForumTopics, peerId);
                if(typeof (allMessagesForumTopicsResult === null || allMessagesForumTopicsResult === void 0 ? void 0 : allMessagesForumTopicsResult.count) === 'number') {
                    topicsFolder.count = allMessagesForumTopicsResult.count;
                }
                messagesForumTopics.topics.forEach((forumTopic) => {
                    var _a;
                    if(isForumTopic(forumTopic)) {
                        (_a = promises[forumTopic.id]) === null || _a === void 0 ? void 0 : _a.resolve(forumTopic);
                        delete promises[forumTopic.id];
                    }
                });
                resolveLeft((encodedTopicId) => deletedServerIds.has(getServerMessageId(encodedTopicId)));
            }, (error) => {
                this.log.error('getForumTopicsByID failed, not marking topics deleted', peerId, ids, error);
                resolveLeft(() => false);
            }).then(() => {
                cache.getTopicsPromise = undefined;
                if(cache.getTopicPromises.size) {
                    this.getForumTopicById(peerId);
                }
            });
        }));
        return promise || cache.getTopicsPromise;
    }
    setTemporaryForumTopic(topic) {
        const cache = this.getForumTopicsCache(topic.peerId);
        cache.temporaryTopics.set(topic.id, topic);
        return () => {
            cache.temporaryTopics.delete(topic.id);
        };
    }
    getForumTopic(peerId, topicId) {
        var _a, _b;
        const forumTopics = this.forumTopics.get(peerId);
        return ((_a = forumTopics === null || forumTopics === void 0 ? void 0 : forumTopics.topics) === null || _a === void 0 ? void 0 : _a.get(topicId)) || ((_b = forumTopics === null || forumTopics === void 0 ? void 0 : forumTopics.temporaryTopics) === null || _b === void 0 ? void 0 : _b.get(topicId));
    }
    getForumTopicOrReload(peerId, topicId) {
        var _a;
        const forumTopic = this.getForumTopic(peerId, topicId);
        if(forumTopic) {
            return forumTopic;
        }
        const cache = this.getForumTopicsCache(peerId);
        return ((_a = cache === null || cache === void 0 ? void 0 : cache.deletedTopics) === null || _a === void 0 ? void 0 : _a.has(topicId)) ? undefined : this.getForumTopicById(peerId, topicId);
    }
    processTopics(peerId, result) {
        return callbackify(result, (result) => {
            if('pts' in result && peerId.isAnyChat()) {
                this.apiUpdatesManager.addChannelState(peerId.toChatId(), result.pts);
            }
            const peer = this.appPeersManager.getOutputPeer(peerId);
            result.topics = result.topics.map((topic) => {
                if(!isForumTopic(topic)) {
                    return;
                }
                topic.peer = peer;
                topic.id = this.appMessagesIdsManager.generateMessageId(topic.id, peer.channel_id);
                return topic;
            }).filter(Boolean);
            return result;
        });
    }
    processTopicsPromise(peerId, promise) {
        return promise.then((result) => {
            this.processTopics(peerId, result);
            return result;
        });
    }
    getForumUnreadCount(peerId, ignoreIfAsMessages) {
        if(!this.appPeersManager.isForum(peerId)) {
            return;
        }
        if(ignoreIfAsMessages) {
            const dialog = this.getDialogOnly(peerId);
            if(dialog && dialog.pFlags.view_forum_as_messages) {
                return;
            }
        }
        const folder = this.getFolder(peerId);
        const f = folder.dialogs.length >= 20 || this.isDialogsLoaded(peerId) ?
            folder.dialogs.slice(0, 20) :
            callbackify(this.getDialogs({filterId: peerId, limit: 20}), (result) => {
                return result.dialogs;
            });
        return callbackify(f, (dialogs) => {
            assumeType(dialogs);
            return {
                count: dialogs.reduce((acc, v) => acc + +!!v.unread_count, 0),
                hasUnmuted: dialogs.some((dialog) => dialog.unread_count && this.isDialogUnmuted(dialog))
            };
        });
    }
    canManageTopic(forumTopic) {
        // Callers may pass a topic that isn't in storage yet (e.g. a just-created topic being opened
        // before its forumTopic is fetched) — don't crash on the missing object.
        if(!forumTopic) {
            return false;
        }
        if(forumTopic.pFlags.my) {
            return true;
        }
        const peerId = forumTopic.peerId;
        // Note: currently, it doesn't matter if the user can't create the topics inside the botforum. We allow the user to manage the topics anyway.
        if(this.appPeersManager.isBotforum(peerId))
            return true;
        if(!peerId.isAnyChat())
            return false;
        const chatId = peerId.toChatId();
        return (this.appChatsManager.getChat(chatId).admin_rights ? this.appChatsManager.hasRights(forumTopic.peerId.toChatId(), 'manage_topics') : false);
    }
    // * FORUMS SECTION END
    // * SAVED SECTION
    getSavedDialogById(peerId) {
        let promise = this.savedDialogsPromises.get(peerId);
        if(promise) {
            return promise;
        }
        const myId = this.appPeersManager.peerId;
        promise = this.apiManager.invokeApi('messages.getSavedHistory', {
            peer: this.appPeersManager.getInputPeerById(peerId),
            add_offset: 0,
            hash: 0,
            limit: 1,
            max_id: 0,
            min_id: 0,
            offset_date: 0,
            offset_id: 0
        }).then((messagesMessages) => {
            assumeType(messagesMessages);
            if(this.savedDialogsPromises.get(peerId) === promise) {
                this.savedDialogsPromises.delete(peerId);
            }
            this.appMessagesManager.saveApiResult(messagesMessages);
            const messages = messagesMessages.messages;
            const message = messages[0];
            if(!message) {
                this.log('reloaded saved dialog is empty', peerId);
                this.dropDialogOnDeletion(myId, peerId);
                return;
            }
            const pinnedOrder = this.getPinnedOrders(myId);
            const dialog = {
                _: 'savedDialog',
                peer: this.appPeersManager.getOutputPeer(peerId),
                pFlags: {
                    pinned: pinnedOrder.includes(peerId) || undefined
                },
                top_message: message.id || 0
            };
            this.log('saving reloaded saved dialog', peerId);
            this.applyDialogs({
                _: 'messages.savedDialogs',
                dialogs: [dialog]
            });
            return dialog.peerId ? dialog : undefined;
        });
    }
    // * SAVED SECTION END
    syncPinnedDialogs(folderId = FOLDER_ID_ALL, {isSaved = false} = {}) {
        const key = isSaved ? 'saved' : folderId;
        this.syncPinnedDialogsPromises ??= new Map();
        const existing = this.syncPinnedDialogsPromises.get(key);
        if(existing) {
            return existing;
        }
        const promise = (isSaved ?
            this.apiManager.invokeApi('messages.getPinnedSavedDialogs') :
            this.apiManager.invokeApi('messages.getPinnedDialogs', {
                folder_id: folderId
            }));
        const communityPinStateTokens = isSaved || !this.appCommunitiesManager?.captureCommunityPinState ?
            undefined :
            this.appCommunitiesManager.captureCommunityPinState();
        const task = promise.then((_result) => {
            let result = _result;
            // A Community whose local pin state changed while this request was in
            // flight outranks the server's view of it: drop it from the response,
            // then put it back into the order at its current local position.
            const changedCommunityIds = communityPinStateTokens ?
                this.appCommunitiesManager.getChangedCommunityIds(communityPinStateTokens, folderId) :
                new Set();
            if(changedCommunityIds.size) {
                const peerResult = result;
                result = Object.assign(Object.assign({}, peerResult), {dialogs: peerResult.dialogs.filter((dialog) => {
                    return dialog._ !== 'dialogCommunity' ||
                        !changedCommunityIds.has(dialog.community_id.toChatId());
                }), chats: peerResult.chats.filter((chat) => {
                    return (chat._ !== 'community' &&
                        chat._ !== 'communityForbidden') || !changedCommunityIds.has(chat.id.toChatId());
                })});
            }
            let order = extractPinnedOrderFromDialogs(result.dialogs, {
                folderId: isSaved ? undefined : folderId,
                isSaved,
                getPeerId: (peer) => this.appPeersManager.getPeerId(peer)
            });
            if(changedCommunityIds.size) {
                order = this.appCommunitiesManager.restoreCommunityPinPositions(order, changedCommunityIds);
            }
            this.applyDialogs(result);
            this.handleDialogsPinned(folderId, order);
            this.appCommunitiesManager?.handlePinnedDialogsOrder?.(folderId);
            return order;
        }).finally(() => {
            if(this.syncPinnedDialogsPromises?.get(key) === task) {
                this.syncPinnedDialogsPromises.delete(key);
            }
        });
        this.syncPinnedDialogsPromises.set(key, task);
        return task;
    }
    reconcilePinnedOrderDialogs(folderId, {skipMissingReload = false} = {}) {
        const isForum = this.isFilterIdForForum(folderId);
        const isSaved = folderId === this.appPeersManager?.peerId;
        const isVirtualFolder = isForum || isSaved;
        const order = this.getPinnedOrders(folderId);
        const pinnedSet = new Set(order);
        const reindexDialog = (dialog) => {
            this.pushDialog({dialog, ignoreOffsetDate: true});
            this.appMessagesManager.scheduleHandleNewDialogs(dialog.peerId, dialog);
        };
        for(let i = 0; i < order.length; ++i) {
            const id = order[i];
            if(!isVirtualFolder && this.appCommunitiesManager?.isCommunity?.(id)) {
                continue;
            }
            const peerId = isVirtualFolder ? folderId : id;
            const topicOrSavedId = isVirtualFolder ? id : undefined;
            const dialog = this.getAnyDialog(peerId, topicOrSavedId);
            if(!dialog) {
                if(!skipMissingReload) {
                    this.appMessagesManager.scheduleHandleNewDialogs(peerId, dialog);
                }
                continue;
            }
            dialog.pFlags.pinned = true;
            if(isDialog(dialog) && REAL_FOLDERS.has(folderId)) {
                dialog.folder_id = folderId;
            }
            reindexDialog(dialog);
        }
        const candidates = new Set(this.getFolderDialogs(folderId, false));
        if(!isVirtualFolder && REAL_FOLDERS.has(folderId) && this.dialogs) {
            for(const key in this.dialogs) {
                const dialog = this.dialogs[key];
                if(dialog?.pFlags?.pinned && (dialog.folder_id ?? FOLDER_ID_ALL) === folderId) {
                    candidates.add(dialog);
                }
            }
        }
        for(const dialog of candidates) {
            if(!dialog?.pFlags?.pinned) {
                continue;
            }
            if(!pinnedSet.has(getDialogKey(dialog))) {
                delete dialog.pFlags.pinned;
                reindexDialog(dialog);
            }
        }
        this.flushMirroredDialogs();
    }
    handleDialogTogglePinned(dialog, pinned, folderId, peerId) {
        const targetPeerId = dialog ? dialog.peerId : peerId;
        const dialogKey = dialog ? getDialogKey(dialog) : peerId;
        if(dialog) {
            if(!pinned) {
                this.handleDialogUnpinning(dialog, folderId);
                this.pushDialog({dialog, ignoreOffsetDate: true});
                this.appMessagesManager.scheduleHandleNewDialogs(dialog.peerId, dialog);
            }
            else {
                const order = this.getPinnedOrders(folderId);
                indexOfAndSplice(order, dialogKey);
                order.unshift(dialogKey);
                dialog.pFlags.pinned = true;
                if(isDialog(dialog)) {
                    this.savePinnedOrders();
                }
            }
            this.reconcilePinnedOrderDialogs(folderId, {skipMissingReload: true});
            return;
        }
        if(dialogKey !== undefined) {
            const order = this.getPinnedOrders(folderId);
            if(!pinned) {
                indexOfAndSplice(order, dialogKey);
            }
            else {
                indexOfAndSplice(order, dialogKey);
                order.unshift(dialogKey);
            }
            if(REAL_FOLDERS.has(folderId)) {
                this.savePinnedOrders();
            }
            this.reconcilePinnedOrderDialogs(folderId, {skipMissingReload: true});
        }
        if(targetPeerId !== undefined) {
            this.appMessagesManager.scheduleHandleNewDialogs(targetPeerId, dialog);
        }
    }
    handleDialogsPinned(folderId, order, options = {}) {
        const sanitized = folderId === FOLDER_ID_ALL && this.appCommunitiesManager?.sanitizePinnedDialogsOrder ?
            this.appCommunitiesManager.sanitizePinnedDialogsOrder(order) :
            order.slice();
        const normalized = normalizePinnedOrder(sanitized);
        this.resetPinnedOrder(folderId);
        this.getPinnedOrders(folderId).push(...normalized);
        this.savePinnedOrders();
        this.reconcilePinnedOrderDialogs(folderId, options);
    }
}
