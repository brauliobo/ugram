var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import filterUnique from '@helpers/array/filterUnique';
import lastItem from '@helpers/array/lastItem';
import tsNow from '@helpers/tsNow';
import { SUGGESTED_POST_MIN_THRESHOLD_SECONDS } from '@appManagers/appMessagesManager';
import { AppManager } from '@appManagers/manager';
import getServerMessageId from '@appManagers/utils/messageId/getServerMessageId';
import isMentionUnread from '@appManagers/utils/messages/isMentionUnread';
import getPeerId from '@appManagers/utils/peers/getPeerId';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
class BatchQueue {
    constructor(actionOnBatch) {
        this.actionOnBatch = actionOnBatch;
        this.map = new Map;
        this.isProcessing = false;
    }
    addToQueue(parentPeerId, ids) {
        const items = this.map.get(parentPeerId) || [];
        if (!this.map.has(parentPeerId))
            this.map.set(parentPeerId, items);
        items.push(...ids);
        if (this.isProcessing)
            return;
        this.isProcessing = true;
        queueMicrotask(() => {
            this.processQueue();
        });
    }
    processQueue() {
        return __awaiter(this, void 0, void 0, function* () {
            let entries;
            while ((entries = Array.from(this.map.entries())).length) {
                this.map.clear();
                yield Promise.all(entries.map(([parentPeerId, ids]) => this.actionOnBatch({ parentPeerId, ids: filterUnique(ids) })));
            }
            this.isProcessing = false;
        });
    }
}
const DEBUG = false;
class MonoforumDialogsStorage extends AppManager {
    constructor() {
        super(...arguments);
        this.collectionsByPeerId = {};
        this.fetchByIdBatchQueue = new BatchQueue((args) => this.fetchAndSaveDialogsById(args));
        this.queuedDraftDialogs = {};
        this.clear = () => {
            this.collectionsByPeerId = {};
        };
        this.sortDialogsComparator = (a, b) => (this.getDialogIndex(b) - this.getDialogIndex(a)) || 0;
        this.sortStableDialogsComparator = (a, b) => (this.getStableDialogIndex(b) - this.getStableDialogIndex(a)) || 0;
        this.isResortingQueued = false;
        this.onUpdateMonoForumNoPaidException = (update) => {
            var _a;
            const parentPeerId = update.channel_id.toPeerId(true);
            const peerId = getPeerId(update.saved_peer_id);
            const dialog = this.getDialogByParent(parentPeerId, peerId);
            if (!dialog)
                return;
            if (!dialog.pFlags)
                dialog.pFlags = {};
            if ((_a = update.pFlags) === null || _a === void 0 ? void 0 : _a.exception) {
                dialog.pFlags.nopaid_messages_exception = true;
            }
            else {
                delete dialog.pFlags.nopaid_messages_exception;
            }
            this.rootScope.dispatchEvent('monoforum_dialogs_update', { dialogs: [dialog] });
        };
    }
    after() {
        this.apiUpdatesManager.addMultipleEventsListeners({
            updateMonoForumNoPaidException: this.onUpdateMonoForumNoPaidException
        });
    }
    getDialogs(_a) {
        return __awaiter(this, arguments, void 0, function* ({ parentPeerId, limit, offsetIndex }) {
            const collection = this.getDialogCollection(parentPeerId);
            const checkIsCollectionIncomplete = () => !collection.count || collection.items.length < collection.count;
            let cachedOffsetPosition = this.getPositionForOffsetIndex(collection.items, offsetIndex);
            // This is just a guard in case something wrong happens while fetching the dialogs
            // If we notice no dialogs were added, the loop will break
            let previousStableLength = -1;
            // Fetch while we have enough dialogs, note that we might get the same dialogs the second time if there were drafts for them
            while (cachedOffsetPosition + limit > collection.stable.length && // check if we have enough stable dialogs already
                checkIsCollectionIncomplete() && // stop when the collection is full
                previousStableLength !== collection.stable.length // guard in case the request doesn't add new dialogs
            ) {
                previousStableLength = collection.stable.length;
                const toFetchOffsetDialog = lastItem(collection.stable);
                yield this.fetchAndSaveDialogs({ parentPeerId, limit, offsetDialog: toFetchOffsetDialog });
            }
            let promise;
            promise = this.appDraftsManager.addMissedDialogsOrVoid();
            if (promise)
                yield promise;
            promise = this.fetchQueuedDraftDialogs(parentPeerId);
            if (promise)
                yield promise;
            // Just in case there are duplicates or some reordering stuff
            cachedOffsetPosition = this.getPositionForOffsetIndex(collection.items, offsetIndex);
            const resultingDialogs = collection.items.slice(cachedOffsetPosition, cachedOffsetPosition + limit);
            const isEnd = cachedOffsetPosition + limit >= collection.items.length && collection.items.length === collection.count;
            if (DEBUG)
                MTProtoMessagePort.getInstance().invoke('log', { m: '[my-debug] getDialogs', parentPeerId, limit, offsetIndex, resultingDialogs, isEnd, count: collection.count });
            return {
                dialogs: resultingDialogs,
                count: collection.count,
                isEnd
            };
        });
    }
    getDialogByParent(parentPeerId, peerId) {
        const collection = this.getDialogCollection(parentPeerId);
        return collection.map.get(peerId);
    }
    enqueDraftDialog(parentPeerId, peerId) {
        var _a;
        var _b;
        ((_a = (_b = this.queuedDraftDialogs)[parentPeerId]) !== null && _a !== void 0 ? _a : (_b[parentPeerId] = [])).push(peerId);
    }
    checkPreloadedDraft(parentPeerId, draft) {
        var _a, _b;
        if (((_a = draft === null || draft === void 0 ? void 0 : draft.reply_to) === null || _a === void 0 ? void 0 : _a._) !== 'inputReplyToMessage' && ((_b = draft === null || draft === void 0 ? void 0 : draft.reply_to) === null || _b === void 0 ? void 0 : _b._) !== 'inputReplyToMonoForum')
            return;
        const peerId = getPeerId(draft.reply_to.monoforum_peer_id);
        if (!peerId)
            return;
        if (DEBUG)
            MTProtoMessagePort.getInstance().invoke('log', { m: '[my-debug] enqueing draft', parentPeerId, peerId, draft });
        this.enqueDraftDialog(parentPeerId, peerId);
    }
    fetchQueuedDraftDialogs(parentPeerId) {
        let toFetch = this.queuedDraftDialogs[parentPeerId];
        delete this.queuedDraftDialogs[parentPeerId];
        if (!(toFetch === null || toFetch === void 0 ? void 0 : toFetch.length))
            return;
        const collection = this.getDialogCollection(parentPeerId);
        toFetch = toFetch.filter(peerId => !collection.map.has(peerId));
        if (!toFetch.length)
            return;
        if (DEBUG)
            MTProtoMessagePort.getInstance().invoke('log', { m: '[my-debug] fetching enqued draft dialogs', parentPeerId, toFetch });
        return this.fetchAndSaveDialogsById({ parentPeerId, ids: filterUnique(toFetch) });
    }
    fetchAndSaveDialogs(_a) {
        return __awaiter(this, arguments, void 0, function* ({ parentPeerId, limit, offsetDialog }) {
            var _b;
            const parentPeer = this.appPeersManager.getInputPeerById(parentPeerId);
            const offsetPeer = this.appPeersManager.getInputPeerById(offsetDialog === null || offsetDialog === void 0 ? void 0 : offsetDialog.peerId);
            const offsetDate = offsetDialog ? (_b = this.appMessagesManager.getMessageByPeer(parentPeerId, offsetDialog.top_message)) === null || _b === void 0 ? void 0 : _b.date : 0;
            const offsetId = getServerMessageId(offsetDialog === null || offsetDialog === void 0 ? void 0 : offsetDialog.top_message);
            const p = {
                hash: '0',
                limit,
                offset_date: offsetDate,
                offset_id: offsetId,
                offset_peer: offsetPeer,
                parent_peer: parentPeer
            };
            const result = yield this.apiManager.invokeApiSingleProcess({
                method: 'messages.getSavedDialogs',
                params: p
            });
            if (DEBUG)
                MTProtoMessagePort.getInstance().invoke('log', { m: '[my-debug] fetching dialogs', parentPeerId, p, result });
            const processedResult = this.processGetDialogsResult({ parentPeerId, result });
            const { dialogs } = processedResult;
            const newStableIds = new Set(dialogs.map(dialog => dialog.peerId));
            const collection = this.getDialogCollection(parentPeerId);
            collection.stable = collection.stable.filter(dialog => !newStableIds.has(dialog.peerId));
            collection.stable.push(...dialogs);
            collection.stable.sort(this.sortStableDialogsComparator); // Theoretically this is useless, but let it be
            return processedResult;
        });
    }
    fetchAndSaveDialogsById(_a) {
        return __awaiter(this, arguments, void 0, function* ({ parentPeerId, ids }) {
            var _b;
            const collection = this.getDialogCollection(parentPeerId);
            const isCollectionEmpty = !collection.count;
            const parentPeer = this.appPeersManager.getInputPeerById(parentPeerId);
            const [result] = yield Promise.all([
                this.apiManager.invokeApiSingleProcess({
                    method: 'messages.getSavedDialogsByID',
                    params: {
                        ids: ids.map(id => this.appPeersManager.getInputPeerById(id)),
                        parent_peer: parentPeer
                    }
                }),
                isCollectionEmpty && this.fetchAndSaveDialogs({ parentPeerId, limit: 1 }) // make sure we have the correct count as the by id request doesn't return it
            ]);
            if (DEBUG)
                MTProtoMessagePort.getInstance().invoke('log', { m: '[my-debug] by id', parentPeerId, ids, result });
            const { dialogs } = this.processGetDialogsResult({ parentPeerId, result });
            const lastStableDialogIndex = ((_b = lastItem(collection.stable)) === null || _b === void 0 ? void 0 : _b.stableIndex) || Infinity;
            const fetchedDialogsSet = new Set(dialogs.map(dialog => dialog.peerId));
            collection.stable = collection.stable.filter(dialog => !fetchedDialogsSet.has(dialog.peerId));
            collection.stable.push(...dialogs.filter(dialog => dialog.stableIndex >= lastStableDialogIndex));
            collection.stable.sort(this.sortStableDialogsComparator);
            this.rootScope.dispatchEvent('monoforum_dialogs_update', { dialogs });
            const deletedDialogs = ids.filter(id => !fetchedDialogsSet.has(id));
            if (!deletedDialogs.length)
                return;
            this.dropDeletedDialogs(parentPeerId, deletedDialogs);
        });
    }
    ;
    processGetDialogsResult({ parentPeerId, result }) {
        if (result._ === 'messages.savedDialogsNotModified')
            return;
        let count = 0;
        if (result._ === 'messages.savedDialogsSlice')
            count = result.count;
        else
            count = result.dialogs.length;
        this.appMessagesManager.saveApiResult(result);
        const monoforumDialogs = result.dialogs.filter(dialog => dialog._ === 'monoForumDialog');
        this.saveDialogs({ parentPeerId, dialogs: monoforumDialogs, count });
        return {
            count,
            dialogs: monoforumDialogs
        };
    }
    saveDialogs({ dialogs, parentPeerId, count }) {
        dialogs.forEach(dialog => this.setAdditionalProps(parentPeerId, dialog));
        const collection = this.getDialogCollection(parentPeerId);
        const dialogsSet = new Set(dialogs.map(dialog => dialog.peerId));
        collection.items = collection.items.filter(dialog => !dialogsSet.has(dialog.peerId));
        collection.items.push(...dialogs);
        collection.items.sort(this.sortDialogsComparator);
        dialogs.forEach(dialog => collection.map.set(dialog.peerId, dialog));
        collection.count = Math.max(count || 0, collection.count, collection.items.length);
    }
    setAdditionalProps(parentPeerId, dialog) {
        dialog.peerId = getPeerId(dialog.peer);
        dialog.parentPeerId = parentPeerId;
        dialog.top_message = this.appMessagesIdsManager.generateMessageId(dialog.top_message, this.appPeersManager.isChannel(parentPeerId) ? parentPeerId.toChatId() : undefined);
        this.updateDialogIndex(dialog, false);
    }
    updateDialogIndex(dialog, resort = true) {
        var _a, _b;
        const message = this.appMessagesManager.getMessageByPeer(dialog.parentPeerId, dialog.top_message);
        let sortDate;
        if (((_a = dialog.draft) === null || _a === void 0 ? void 0 : _a._) !== 'draftMessageEmpty' && ((_b = dialog.draft) === null || _b === void 0 ? void 0 : _b.date)) {
            sortDate = dialog.draft.date;
        }
        else {
            sortDate = message === null || message === void 0 ? void 0 : message.date;
        }
        dialog.index_0 = sortDate;
        dialog.stableIndex = message === null || message === void 0 ? void 0 : message.date;
        if (!resort || this.isResortingQueued)
            return;
        this.isResortingQueued = true;
        queueMicrotask(() => {
            this.isResortingQueued = false;
            this.resortDialogs(dialog.parentPeerId);
        });
    }
    /**
     * Resorting the dialogs when only a few items changed their index will be almost instant even for tens of thousands of dialogs.
     */
    resortDialogs(parentPeerId) {
        const collection = this.getDialogCollection(parentPeerId);
        collection.items.sort(this.sortDialogsComparator);
        collection.stable.sort(this.sortStableDialogsComparator);
    }
    getDialogIndex(dialog) {
        return dialog.index_0;
    }
    getStableDialogIndex(dialog) {
        return dialog.stableIndex;
    }
    getDialogCollection(parentPeerId) {
        var _a;
        var _b;
        return (_a = (_b = this.collectionsByPeerId)[parentPeerId]) !== null && _a !== void 0 ? _a : (_b[parentPeerId] = {
            items: [],
            stable: [],
            map: new Map,
            count: 0
        });
    }
    getPositionForOffsetIndex(dialogs, offsetIndex) {
        let position = 0;
        while (position < dialogs.length &&
            this.getDialogIndex(dialogs[position]) >= offsetIndex)
            position++;
        return position;
    }
    dropDeletedDialogs(parentPeerId, ids) {
        const deletedSet = new Set(ids);
        const collection = this.getDialogCollection(parentPeerId);
        const wasCollectionComplete = collection.items.length === collection.count;
        collection.items = collection.items.filter(dialog => !deletedSet.has(dialog.peerId));
        collection.stable = collection.stable.filter(dialog => !deletedSet.has(dialog.peerId));
        ids.forEach(id => collection.map.delete(id));
        if (wasCollectionComplete)
            collection.count = collection.items.length;
        this.rootScope.dispatchEvent('monoforum_dialogs_drop', { parentPeerId, ids });
    }
    checkLastMessageForExistingDialog(message) {
        const parentPeerId = message.peerId;
        const peerId = getPeerId(message.saved_peer_id);
        if (!peerId || !parentPeerId)
            return;
        const collection = this.collectionsByPeerId[parentPeerId];
        if (!collection)
            return;
        const dialog = collection.map.get(peerId);
        if (!dialog) {
            this.updateDialogsByPeerId({ parentPeerId, ids: [peerId] });
            return;
        }
        const inboxUnread = !message.pFlags.out && message.pFlags.unread;
        if (inboxUnread && message.mid > dialog.top_message) {
            increment(dialog, 'unread_count');
            if (isMentionUnread(message))
                increment(dialog, 'unread_reactions_count');
        }
        if (dialog.top_message > message.mid)
            return;
        dialog.top_message = message.mid;
        this.updateDialogIndex(dialog);
        this.rootScope.dispatchEvent('monoforum_dialogs_update', { dialogs: [dialog] });
    }
    updateDialogsByPeerId({ parentPeerId, ids }) {
        this.fetchByIdBatchQueue.addToQueue(parentPeerId, ids);
    }
    updateDialogIfExists(parentPeerId, peerId) {
        const dialog = this.getDialogByParent(parentPeerId, peerId);
        if (!dialog)
            return;
        this.updateDialogsByPeerId({ parentPeerId, ids: [peerId] });
    }
    updateDialogUnreadMark(_a) {
        return __awaiter(this, arguments, void 0, function* ({ parentPeerId, peerId, unread }) {
            const dialog = this.getDialogByParent(parentPeerId, peerId);
            if (!dialog)
                return;
            if (!unread) {
                delete dialog.pFlags.unread_mark;
            }
            else {
                dialog.pFlags.unread_mark = true;
            }
            this.rootScope.dispatchEvent('monoforum_dialogs_update', { dialogs: [dialog] });
        });
    }
    toggleSuggestedPostApproval(_a) {
        return __awaiter(this, arguments, void 0, function* ({ parentPeerId, messageId, reject, rejectComment, scheduleTimestamp }) {
            const updates = yield this.apiManager.invokeApi('messages.toggleSuggestedPostApproval', {
                peer: this.appPeersManager.getInputPeerById(parentPeerId),
                msg_id: getServerMessageId(messageId),
                reject,
                reject_comment: rejectComment,
                schedule_date: scheduleTimestamp && scheduleTimestamp >= tsNow(true) + SUGGESTED_POST_MIN_THRESHOLD_SECONDS ?
                    scheduleTimestamp :
                    undefined
            });
            this.apiUpdatesManager.processUpdateMessage(updates);
        });
    }
}
export function increment(obj, key, by = 1) {
    if (!obj)
        return;
    obj[key] = Math.max((obj[key] + by) || 0, 0);
}
export default MonoforumDialogsStorage;
