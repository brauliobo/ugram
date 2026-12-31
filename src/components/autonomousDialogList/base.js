import deferredPromise from '@helpers/cancellablePromise';
import DialogsPlaceholder from '@helpers/dialogsPlaceholder';
import replaceContent from '@helpers/dom/replaceContent';
import ListenerSetter from '@helpers/listenerSetter';
import throttle from '@helpers/schedulers/throttle';
import { SequentialCursorFetcher } from '@helpers/sequentialCursorFetcher';
import windowSize from '@helpers/windowSize';
import appImManager from '@lib/appImManager';
import getDialogIndex from '@appManagers/utils/dialogs/getDialogIndex';
import { isForumTopic } from '@appManagers/utils/dialogs/isDialog';
import { logger } from '@lib/logger';
import rootScope from '@lib/rootScope';
import {DIALOG_LIST_ROW_HEIGHT} from '@components/autonomousDialogList/constants';
import {readLocalDialogsPage} from '@components/autonomousDialogList/localDialogsPage';
import {getColdStartHydrationPromise} from '@appManagers/utils/state/loadState';
import {getFolderDialogs, isFolderLoaded} from '@stores/dialogs';
import {dismissColdStartSnapshot, scheduleColdStartSnapshotSave} from '@/ugram/coldStartSnapshot';
export const DIALOG_LOAD_COUNT = 20;
const INCREMENTAL_DIALOG_CHUNK_SIZE = 6;
const NOT_IMPLEMENTED_ERROR = new Error('not implemented');

function nextAnimationFrame() {
    if(typeof requestAnimationFrame === 'function') {
        return new Promise((resolve) => {
            let done = false;
            const finish = () => {
                if(done) {
                    return;
                }
                done = true;
                clearTimeout(timer);
                resolve();
            };
            const timer = setTimeout(finish, 32);
            requestAnimationFrame(finish);
        });
    }
    return new Promise((resolve) => setTimeout(resolve, 0));
}

function getDialogReconcileSignature(dialog) {
    return `${dialog.top_message || 0}:${dialog.unread_count || 0}:${dialog.unread_mentions_count || 0}:${dialog.unread_reactions_count || 0}:${dialog.read_inbox_max_id || 0}:${dialog.read_outbox_max_id || 0}:${dialog.pFlags?.unread_mark ? 1 : 0}:${dialog.draft?.date || 0}:${dialog.draft?.message || ''}`;
}
/**
 * Shows the peer's ongoing activity in place of the last message. Applied both
 * from the `peer_typings` event and when a dialog element is (re)built, since a
 * row created while the peer is already typing gets no event of its own.
 *
 * Returns whether the row is left showing an activity that can no longer be
 * rendered, i.e. the caller has to put the last message back.
 */
export async function setDialogTyping({ dom, peerId, threadId }) {
    const oldTypingElement = dom.lastMessageSpan.querySelector('.peer-typing-container');
    const newTypingElement = await appImManager.getPeerTyping(peerId, oldTypingElement, threadId);
    if (newTypingElement) {
        if (!oldTypingElement) {
            replaceContent(dom.lastMessageSpan, newTypingElement);
            dom.lastMessageSpan.classList.add('user-typing');
        }
        return false;
    }
    // * the row shows an activity that can no longer be rendered — its last message has to come back
    return !!oldTypingElement;
}
export class AutonomousDialogListBase {
    constructor({ appDialogsManager }) {
        this.cursorFetcher = new SequentialCursorFetcher((cursor) => this.loadDialogs(cursor));
        this.hasReachedTheEnd = false;
        this.needsRefreshOnActivate = false;
        this.skipMigrated = true;
        this.requestItemForIdx = (idx, itemsLength) => {
            this.cursorFetcher.fetchUntil(idx + 1, itemsLength);
        };
        this.onListShrinked = () => {
            var _a;
            const items = this.sortedList.getSortedItems();
            const last = items[items.length - 1];
            this.cursorFetcher.setFetchedItemsCount(items.length);
            this.cursorFetcher.setNeededCount(items.length);
            this.cursorFetcher.setCursor(last === null || last === void 0 ? void 0 : last.index);
            // Make sure the current request is canceled so the cursor is not overriden to a bigger page
            (_a = this.loadDialogsDeferred) === null || _a === void 0 ? void 0 : _a.reject();
        };
        this.log = logger('CL');
        this.managers = rootScope.managers;
        this.listenerSetter = new ListenerSetter();
        this.appDialogsManager = appDialogsManager;
    }
    setIndexKey(indexKey) {
        this.indexKey = indexKey;
        this.sortedList.indexKey = indexKey;
    }
    deleteDialogByKey(key) {
        this.sortedList.delete(key);
    }
    deleteDialog(dialog) {
        return this.deleteDialogByKey(this.getDialogKey(dialog));
    }
    /**
     * @returns Returns `true` if a new dialog was just added
     */
    addOrDeleteDialogIfNeeded(dialog, key) {
        if (!this.canUpdateDialog(dialog)) {
            this.deleteDialog(dialog);
            return false;
        }
        if (!this.sortedList.has(key)) {
            this.sortedList.add(key, undefined, dialog);
            return true;
        }
        return false;
    }
    updateDialog(dialog) {
        const key = this.getDialogKey(dialog);
        if (this.addOrDeleteDialogIfNeeded(dialog, key))
            return;
        const dialogElement = this.getDialogElement(key);
        if (!dialogElement) {
            return;
        }
        this.appDialogsManager.setLastMessageN({
            dialog,
            dialogElement,
            setUnread: true
        });
        this.sortedList.update(key, undefined, dialog);
    }
    canUpdateDialog(dialog) {
        const sortedItems = this.sortedList.getSortedItems();
        const last = sortedItems[sortedItems.length - 1];
        const bottomIndex = last === null || last === void 0 ? void 0 : last.index;
        const dialogIndex = getDialogIndex(dialog, this.indexKey);
        return !last || dialogIndex >= bottomIndex || this.hasReachedTheEnd;
    }
    onChatsScroll() {
        this.requestItemForIdx(0);
    }
    ;
    onScrolledBottom() {
        this.cursorFetcher.tryToFetchMore();
    }
    createPlaceholder() {
        const placeholder = this.placeholder = new DialogsPlaceholder(this.placeholderOptions);
        const getRectFrom = this.getRectFromForPlaceholder();
        placeholder.attach({
            container: this.sortedList.list.parentElement,
            getRectFrom,
            onRemove: () => {
                var _a, _b;
                if (this.placeholder === placeholder) {
                    this.placeholder = undefined;
                    // The dialogs placeholder is a little taller than the container, so we need to update the scrollbar
                    (_b = (_a = this.scrollable) === null || _a === void 0 ? void 0 : _a.onScroll) === null || _b === void 0 ? void 0 : _b.call(_a);
                }
            },
            blockScrollable: this.scrollable
        });
        return placeholder;
    }
    async loadDialogs(offsetIndex) {
        var _a;
        (_a = this.loadDialogsDeferred) === null || _a === void 0 ? void 0 : _a.reject();
        const deferred = this.loadDialogsDeferred = deferredPromise();
        this.loadDialogsInner({ offsetIndex, canFinish: () => !deferred.isRejected })
            .then(deferred.resolve.bind(deferred), deferred.reject.bind(deferred))
            .finally(() => {
            var _a, _b;
            (_a = this.placeholder) === null || _a === void 0 ? void 0 : _a.detach(((_b = this.sortedList) === null || _b === void 0 ? void 0 : _b.itemsLength()) || 0);
        });
        return this.loadDialogsDeferred;
    }
    getDialogKey(dialog) {
        throw NOT_IMPLEMENTED_ERROR;
    }
    getDialogKeyFromElement(element) {
        throw NOT_IMPLEMENTED_ERROR;
    }
    getRectFromForPlaceholder() {
        throw NOT_IMPLEMENTED_ERROR;
    }
    getDialogFromElement(element) {
        throw NOT_IMPLEMENTED_ERROR;
    }
    getFilterId() {
        throw NOT_IMPLEMENTED_ERROR;
    }
    checkForDialogsPlaceholder() {
        if (this.placeholder || this.loadedDialogsAtLeastOnce)
            return;
        this.placeholder = this.createPlaceholder();
    }
    guessLoadCount() {
        // Make sure we have some scroll even when the screen is very huge
        return Math.max(windowSize.height / DIALOG_LIST_ROW_HEIGHT * 1.25 | 0, DIALOG_LOAD_COUNT);
    }
    getImmediateRenderCount() {
        const viewportHeight = windowSize.height || 720;
        return Math.max(8, Math.ceil(viewportHeight / DIALOG_LIST_ROW_HEIGHT) + 2);
    }
    async commitDialogsBatch(dialogs, {canFinish = () => true, commit, totalCount} = {}) {
        if(!dialogs?.length || !canFinish()) {
            return;
        }
        let pendingItems = [];
        let flushScheduled = false;
        const flushPending = () => {
            flushScheduled = false;
            if(!pendingItems.length || !canFinish()) {
                pendingItems = [];
                return;
            }
            const batch = pendingItems;
            pendingItems = [];
            commit(batch, totalCount);
        };
        await Promise.all(dialogs.map(async(dialog) => {
            const key = this.getDialogKey(dialog);
            const item = await this.sortedList.createItemForKey(key, dialog);
            if(!canFinish()) {
                return;
            }
            pendingItems.push(item);
            if(!flushScheduled) {
                flushScheduled = true;
                queueMicrotask(flushPending);
            }
        }));
        flushPending();
    }
    async addDialogsIncrementally(dialogs, {
        canFinish = () => true,
        commit,
        totalCount,
        immediateCount = this.getImmediateRenderCount(),
        chunkSize = INCREMENTAL_DIALOG_CHUNK_SIZE
    } = {}) {
        if(!dialogs?.length || !canFinish()) {
            return;
        }
        const firstSlice = dialogs.slice(0, immediateCount);
        await this.commitDialogsBatch(firstSlice, {canFinish, commit, totalCount});
        if(dialogs.length <= immediateCount || !canFinish()) {
            return;
        }
        for(let offset = immediateCount; offset < dialogs.length; offset += chunkSize) {
            await nextAnimationFrame();
            if(!canFinish()) {
                return;
            }
            const slice = dialogs.slice(offset, offset + chunkSize);
            await this.commitDialogsBatch(slice, {canFinish, commit, totalCount});
        }
    }
    preloadDialogs() {
        const limit = this.guessLoadCount();
        const hydrateNow = () => {
            if(!this.sortedList || this.sortedList.itemsLength() > 0) {
                return false;
            }
            const dialogs = this.getLocalDialogs().slice(0, limit);
            if(!dialogs.length) {
                return false;
            }
            this.loadedDialogsAtLeastOnce = true;
            this.needsRefreshOnActivate = true;
            this.isPreloading = true;
            const generation = (this.preloadGeneration = (this.preloadGeneration || 0) + 1);
            const canFinish = () => generation === this.preloadGeneration && !!this.sortedList;
            if(typeof this.sortedList.createItemForKey === 'function' && typeof this.sortedList.addItems === 'function') {
                void this.addDialogsIncrementally(dialogs, {
                    canFinish,
                    commit: (batch) => {
                        this.sortedList.addItems(batch);
                        this.placeholder?.detach(this.sortedList.itemsLength());
                        dismissColdStartSnapshot();
                        scheduleColdStartSnapshotSave();
                    }
                }).catch(() => {}).finally(() => {
                    if(generation === this.preloadGeneration) {
                        this.isPreloading = false;
                    }
                });
            } else {
                for(const dialog of dialogs) {
                    void this.sortedList.add(this.getDialogKey(dialog), undefined, dialog);
                }
                this.placeholder?.detach(dialogs.length);
                this.isPreloading = false;
                dismissColdStartSnapshot();
                scheduleColdStartSnapshotSave();
            }
            void this.refreshFromStorage().catch(() => {});
            return true;
        };

        if(hydrateNow()) {
            return;
        }
        this.isPreloading = true;
        this.checkForDialogsPlaceholder();
        void getColdStartHydrationPromise().then(() => {
            if(!hydrateNow()) {
                this.isPreloading = false;
            }
        }).catch(() => {
            this.isPreloading = false;
        });
    }
    canAddFetchedDialog(dialog) {
        return !!dialog;
    }
    async reconcileFetchedDialogs(dialogs, count, {pruneStale = false} = {}) {
        if(!this.sortedList || !Array.isArray(dialogs) || !dialogs.length) {
            return;
        }
        const indexUpdates = [];
        const dialogsToAdd = [];
        const freshKeys = pruneStale ? new Set() : null;
        const currentSortedItems = this.sortedList.getSortedItems();
        const existingIndexById = new Map(
            currentSortedItems.map((item) => [item.id, item.index])
        );
        for(let i = 0; i < dialogs.length; ++i) {
            const dialog = dialogs[i];
            if(!dialog) {
                continue;
            }
            const key = this.getDialogKey(dialog);
            freshKeys?.add(key);
            const nextIndex = getDialogIndex(dialog, this.indexKey);
            if(this.sortedList.has(key)) {
                const indexChanged = nextIndex !== undefined && existingIndexById.get(key) !== nextIndex;
                if(indexChanged) {
                    indexUpdates.push([key, nextIndex]);
                }
                const dialogElement = this.getDialogElement(key);
                if(dialogElement) {
                    const nextSig = getDialogReconcileSignature(dialog);
                    if(indexChanged || dialogElement.reconcileSig !== nextSig || !dialogElement.dom?.lastMessageRenderKey) {
                        dialogElement.reconcileSig = nextSig;
                        this.appDialogsManager.setLastMessageN({
                            dialog,
                            dialogElement,
                            setUnread: true
                        });
                    }
                }
            } else if(this.canAddFetchedDialog(dialog)) {
                dialogsToAdd.push(dialog);
            }
        }
        if(pruneStale && freshKeys && typeof this.sortedList.delete === 'function') {
            for(let i = 0; i < currentSortedItems.length; ++i) {
                const id = currentSortedItems[i].id;
                if(typeof id === 'number' && !freshKeys.has(id)) {
                    this.sortedList.delete(id, false);
                }
            }
        }
        if(indexUpdates.length) {
            this.sortedList.updateItems(indexUpdates);
        }
        if(dialogsToAdd.length) {
            if(typeof this.sortedList.createItemForKey === 'function' && typeof this.sortedList.addItems === 'function') {
                await this.addDialogsIncrementally(dialogsToAdd, {
                    canFinish: () => !!this.sortedList,
                    commit: (batch) => this.sortedList.addItems(batch)
                });
            } else {
                await Promise.all(dialogsToAdd.map((dialog) => this.sortedList.add(this.getDialogKey(dialog), undefined, dialog)));
            }
        }
        if(typeof count === 'number' && count >= 0) {
            this.sortedList.virtualList?.setWasAtLeastOnceFetched?.(true);
            this.sortedList.totalCount = count;
            this.sortedList.updateTotalCount();
        }
        const sortedItems = this.sortedList.getSortedItems();
        const last = sortedItems[sortedItems.length - 1];
        this.cursorFetcher?.setFetchedItemsCount(sortedItems.length);
        this.cursorFetcher?.setNeededCount(Math.max(sortedItems.length, this.guessLoadCount()));
        if(last) {
            this.cursorFetcher?.setCursor(last.index);
        }
    }
    async refreshFromStorage() {
        if(this.refreshFromStoragePromise) {
            return await this.refreshFromStoragePromise;
        }
        const run = (async() => {
            this.needsRefreshOnActivate = false;
            if(!this.sortedList) {
                return;
            }
            if(typeof this.validateListForFilter === 'function') {
                await this.validateListForFilter();
            }
            const limit = Math.max(this.guessLoadCount(), this.sortedList.itemsLength());
            const result = await this.managers.dialogsStorage.getDialogs(this.getDialogsOptions(undefined, limit));
            if(!result?.dialogs) {
                return;
            }
            await this.reconcileFetchedDialogs(result.dialogs, result.count, {pruneStale: true});
            this.hasReachedTheEnd = !!result.isEnd;
            if(!this.hasReachedTheEnd && this.sortedList.itemsLength() < this.guessLoadCount()) {
                this.cursorFetcher.tryToFetchMore();
            }
        })();
        this.refreshFromStoragePromise = run;
        try {
            return await run;
        } finally {
            if(this.refreshFromStoragePromise === run) {
                this.refreshFromStoragePromise = undefined;
            }
        }
    }
    getDialogsOptions(offsetIndex, limit) {
        return {
            offsetIndex,
            limit,
            filterId: this.getFilterId(),
            skipMigrated: this.skipMigrated
        };
    }
    getLocalDialogs() {
        return getFolderDialogs(this.getFilterId(), undefined, this.indexKey);
    }
    async dialogsFetcher(offsetIndex, limit) {
        const local = readLocalDialogsPage(this.getLocalDialogs(), {indexKey: this.indexKey, limit, offsetIndex});
        const folderLoaded = isFolderLoaded(this.getFilterId());
        // Only serve a local page directly when the folder is genuinely fully loaded in
        // dialogsStorage. Sparse localCacheDb snapshots can hold old visited chats with
        // missing newer chats in between — returning them as a pagination page skips
        // every newer chat and advances cursorFetcher past the gap.
        if(folderLoaded && local?.dialogs.length) {
            void this.managers.dialogsStorage.getDialogs(this.getDialogsOptions(offsetIndex, limit))
                .then((fresh) => {
                    if(fresh?.dialogs?.length && this.isActive !== false) {
                        this.reconcileFetchedDialogs(fresh.dialogs, fresh.count);
                    }
                })
                .catch(() => {});
            return {
                ...local,
                isEnd: local.isEnd
            };
        }
        // On initial uncached load (offsetIndex === undefined), paint whatever local
        // snapshot rows exist immediately as a temporary preview while awaiting the
        // authoritative contiguous first page from dialogsStorage.
        if(local?.dialogs.length && !offsetIndex && !this.loadedDialogsAtLeastOnce) {
            this.loadedDialogsAtLeastOnce = true;
            for(const dialog of local.dialogs) {
                void this.sortedList.add(this.getDialogKey(dialog), undefined, dialog);
            }
        }
        return this.managers.dialogsStorage.getDialogs(this.getDialogsOptions(offsetIndex, limit));
    }
    async loadDialogsInner({offsetIndex, removePlaceholder = true, canFinish}) {
        this.checkForDialogsPlaceholder();
        /**
         * The first time getDialogs might return `count: null`, which is not good for this
         * infinite loading implementation, that's why we're refetching after 0.5 seconds to
         * make sure we get the latest total count of dialogs to properly render the whole list
         */
        let shouldRefetch = false;
        if(this.appDialogsManager.isFirstDialogsLoad && !offsetIndex) {
            this.appDialogsManager.isFirstDialogsLoad = false;
            shouldRefetch = true;
        }
        const result = await this.dialogsFetcher(offsetIndex, this.guessLoadCount());
        if(shouldRefetch && (result.count == null || !result.dialogs.length)) {
            const id = this.refetchTimeout = self.setTimeout(async() => {
                try {
                    const {totalCount} = await this.loadDialogsInner({
                        canFinish: () => id === this.refetchTimeout
                    });
                    this.cursorFetcher.setFetchedItemsCount(totalCount);
                } catch(_a) { }
            }, 500);
        }
        if(!canFinish()) {
            throw new Error();
        }
        const newOffsetIndex = result.dialogs.reduce((prev, curr) => {
            const index = getDialogIndex(curr, this.indexKey);
            return index < prev ? index : prev;
        }, offsetIndex || Infinity);
        const totalCount = result.count || 0;
        if(!result.dialogs.length) {
            this.loadedDialogsAtLeastOnce = true;
            this.hasReachedTheEnd = !!result.isEnd;
            this.sortedList.addDeferredItems([], totalCount);
            if(removePlaceholder) {
                this.placeholder?.detach(this.sortedList.itemsLength());
            }
            return {
                cursor: newOffsetIndex === Infinity ? undefined : newOffsetIndex,
                count: 0,
                totalCount: this.sortedList.itemsLength()
            };
        }
        let committedAny = false;
        await this.addDialogsIncrementally(result.dialogs, {
            canFinish,
            totalCount,
            commit: (batch) => {
                this.loadedDialogsAtLeastOnce = true;
                this.sortedList.addDeferredItems(batch, totalCount);
                if(!committedAny) {
                    committedAny = true;
                    if(removePlaceholder) {
                        this.placeholder?.detach(this.sortedList.itemsLength());
                    }
                    dismissColdStartSnapshot();
                }
                scheduleColdStartSnapshotSave();
            }
        });
        if(!canFinish()) {
            throw new Error();
        }
        this.loadedDialogsAtLeastOnce = true;
        this.hasReachedTheEnd = !!result.isEnd;
        if(removePlaceholder) {
            this.placeholder?.detach(this.sortedList.itemsLength());
        }
        return {
            cursor: newOffsetIndex === Infinity ? undefined : newOffsetIndex,
            count: result.dialogs.length,
            totalCount: this.sortedList.itemsLength() // Note that at some point we might add duplicates
        };
    }
    async setTyping(dialog) {
        const key = this.getDialogKey(dialog);
        const dom = this.getDialogDom(key);
        if (!dom) {
            return;
        }
        const needsLastMessage = await setDialogTyping({
            dom,
            peerId: dialog.peerId,
            threadId: isForumTopic(dialog) ? dialog.id : undefined
        });
        if (needsLastMessage) {
            this.unsetTyping(dialog);
        }
    }
    unsetTyping(dialog) {
        const key = this.getDialogKey(dialog);
        const dialogElement = this.getDialogElement(key);
        if (!dialogElement) {
            return;
        }
        dialogElement.dom.lastMessageSpan.classList.remove('user-typing');
        this.appDialogsManager.setLastMessageN({
            dialog,
            lastMessage: null,
            dialogElement,
            setUnread: null
        });
    }
    getDialogDom(key) {
        const element = this.getDialogElement(key);
        return element === null || element === void 0 ? void 0 : element.dom;
    }
    getDialogElement(key) {
        const element = this.sortedList.getDialogElement(key);
        return element;
    }
    getListElement(key) {
        var _a;
        return (_a = this.getDialogElement(key)) === null || _a === void 0 ? void 0 : _a.dom.listEl;
    }
    bindScrollable() {
        this.scrollable.onScrolledBottom = throttle(() => {
            this.onScrolledBottom();
        }, 200, false);
    }
    clear() {
        var _a, _b;
        this.sortedList.clear();
        (_a = this.placeholder) === null || _a === void 0 ? void 0 : _a.remove();
        (_b = this.loadDialogsDeferred) === null || _b === void 0 ? void 0 : _b.reject();
        this.loadDialogsDeferred = undefined;
        this.cursorFetcher.reset();
        this.hasReachedTheEnd = false;
        self.clearTimeout(this.refetchTimeout);
        this.refetchTimeout = undefined;
    }
    reset() {
        this.loadDialogsRenderPromise = undefined;
        this.loadDialogsPromise = undefined;
    }
    fullReset() {
        this.reset();
        this.clear();
        this.onChatsScroll();
        return this.loadDialogsDeferred;
    }
    destroy() {
        var _a;
        this.clear();
        this.scrollable.destroy();
        this.listenerSetter.removeAll();
        (_a = this.sortedList) === null || _a === void 0 ? void 0 : _a.destroy();
    }
}
