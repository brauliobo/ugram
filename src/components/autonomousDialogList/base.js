var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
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
export const DIALOG_LOAD_COUNT = 20;
const NOT_IMPLEMENTED_ERROR = new Error('not implemented');
/**
 * Shows the peer's ongoing activity in place of the last message. Applied both
 * from the `peer_typings` event and when a dialog element is (re)built, since a
 * row created while the peer is already typing gets no event of its own.
 *
 * Returns whether the row is left showing an activity that can no longer be
 * rendered, i.e. the caller has to put the last message back.
 */
export function setDialogTyping(_a) {
    return __awaiter(this, arguments, void 0, function* ({ dom, peerId, threadId }) {
        const oldTypingElement = dom.lastMessageSpan.querySelector('.peer-typing-container');
        const newTypingElement = yield appImManager.getPeerTyping(peerId, oldTypingElement, threadId);
        if (newTypingElement) {
            if (!oldTypingElement) {
                replaceContent(dom.lastMessageSpan, newTypingElement);
                dom.lastMessageSpan.classList.add('user-typing');
            }
            return false;
        }
        // * the row shows an activity that can no longer be rendered — its last message has to come back
        return !!oldTypingElement;
    });
}
export class AutonomousDialogListBase {
    constructor({ appDialogsManager }) {
        this.cursorFetcher = new SequentialCursorFetcher((cursor) => this.loadDialogs(cursor));
        this.hasReachedTheEnd = false;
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
            this.sortedList.add(key);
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
        this.sortedList.update(key);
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
    loadDialogs(offsetIndex) {
        return __awaiter(this, void 0, void 0, function* () {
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
        });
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
        return Math.max(windowSize.height / 64 * 1.25 | 0, DIALOG_LOAD_COUNT);
    }
    preloadDialogs() {
        return __awaiter(this, void 0, void 0, function* () {
            const filterId = this.getFilterId();
            yield this.managers.acknowledged.dialogsStorage.getDialogs({
                offsetIndex: 0,
                limit: this.guessLoadCount(),
                filterId,
                skipMigrated: this.skipMigrated
            });
            this.checkForDialogsPlaceholder();
        });
    }
    dialogsFetcher(offsetIndex, limit) {
        return __awaiter(this, void 0, void 0, function* () {
            const ackedResult = yield this.managers.acknowledged.dialogsStorage.getDialogs({
                offsetIndex,
                limit,
                filterId: this.getFilterId(),
                skipMigrated: this.skipMigrated
            });
            const result = yield ackedResult.result;
            return result;
        });
    }
    loadDialogsInner(_a) {
        return __awaiter(this, arguments, void 0, function* ({ offsetIndex, removePlaceholder = true, canFinish }) {
            var _b;
            this.checkForDialogsPlaceholder();
            /**
             * The first time getDialogs might return `count: null`, which is not good for this
             * infinite loading implementation, that's why we're refetching after 0.5 seconds to
             * make sure we get the latest total count of dialogs to properly render the whole list
             */
            let shouldRefetch = false;
            if (this.appDialogsManager.isFirstDialogsLoad && !offsetIndex) {
                this.appDialogsManager.isFirstDialogsLoad = false;
                shouldRefetch = true;
            }
            const result = yield this.dialogsFetcher(offsetIndex, this.guessLoadCount());
            if (shouldRefetch) {
                const id = this.refetchTimeout = self.setTimeout(() => __awaiter(this, void 0, void 0, function* () {
                    try {
                        const { totalCount } = yield this.loadDialogsInner({
                            canFinish: () => id === this.refetchTimeout
                        });
                        this.cursorFetcher.setFetchedItemsCount(totalCount);
                    }
                    catch (_a) { }
                }), 500);
            }
            const newOffsetIndex = result.dialogs.reduce((prev, curr) => {
                const index = getDialogIndex(curr, this.indexKey);
                return index < prev ? index : prev;
            }, offsetIndex || Infinity);
            const items = yield Promise.all(result.dialogs.map((dialog) => __awaiter(this, void 0, void 0, function* () {
                const key = this.getDialogKey(dialog);
                return this.sortedList.createItemForKey(key);
            })));
            if (!canFinish())
                throw new Error();
            this.loadedDialogsAtLeastOnce = true;
            this.hasReachedTheEnd = !!result.isEnd;
            this.sortedList.addDeferredItems(items, result.count || 0);
            if (removePlaceholder)
                (_b = this.placeholder) === null || _b === void 0 ? void 0 : _b.detach(this.sortedList.itemsLength());
            return {
                cursor: newOffsetIndex === Infinity ? undefined : newOffsetIndex,
                count: result.dialogs.length,
                totalCount: this.sortedList.itemsLength() // Note that at some point we might add duplicates
            };
        });
    }
    setTyping(dialog) {
        return __awaiter(this, void 0, void 0, function* () {
            const key = this.getDialogKey(dialog);
            const dom = this.getDialogDom(key);
            if (!dom) {
                return;
            }
            const needsLastMessage = yield setDialogTyping({
                dom,
                peerId: dialog.peerId,
                threadId: isForumTopic(dialog) ? dialog.id : undefined
            });
            if (needsLastMessage) {
                this.unsetTyping(dialog);
            }
        });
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
        return this.onChatsScroll();
    }
    destroy() {
        var _a;
        this.clear();
        this.scrollable.destroy();
        this.listenerSetter.removeAll();
        (_a = this.sortedList) === null || _a === void 0 ? void 0 : _a.destroy();
    }
}
