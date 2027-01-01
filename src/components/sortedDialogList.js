import namedPromises from '@helpers/namedPromises';
import pickKeys from '@helpers/object/pickKeys';
import safeAssign from '@helpers/object/safeAssign';
import {createDeferredSortedVirtualList} from '@components/deferredSortedVirtualList';
import {attachCommunityChildBadge} from '@components/communities/communityDialog';
import {getDialog} from '@stores/dialogs';
import backend from '@backend';
import {REAL_FOLDERS} from '@backend/constants';
import {bindPinReorder} from '@components/autonomousDialogList/pinReorder';
export default class SortedDialogList {
    constructor(options) {
        this.totalCount = 0;
        this.totalCountOffset = 0;
        /**
         * The custom emoji from the last message gets destroyed completely when removing the dialog
         * element from the DOM, with no easy way of re-initializing them, so we need to forcefully
         * re-initialize the last message
         */
        this.unmountedDialogElements = new WeakMap;
        this.reinitTimeouts = new Set;
        safeAssign(this, pickKeys(options, [
            'appDialogsManager',
            'log',
            'indexKey',
            'filterId',
            'virtualFilterId',
            'monoforumParentPeerId',
            'onListLengthChange'
        ]));
        this.virtualList = createDeferredSortedVirtualList({
            scrollable: options.scrollable.container,
            getItemElement: (item, key) => {
                if(item.type === 'custom-pinned-dialog') {
                    return item.value.render();
                }
                if(item.type === 'custom-sorted-dialog') {
                    return item.value.render();
                }
                const dialogElement = item.value;
                if(this.unmountedDialogElements.get(dialogElement)) {
                    const {options} = this.getDialogOptions(key);
                    /**
                     * Re-initing the dialog is pretty expensive on performance,
                     * so we wait a little bit before it, in case the user scrolls
                     * like crazy up and down
                     */
                    const timeout = self.setTimeout(() => {
                        this.reinitTimeouts.delete(timeout);
                        this.appDialogsManager.initDialog(dialogElement, options)
                            .then(() => {
                            this.unmountedDialogElements.delete(dialogElement);
                        }, () => { });
                    }, 200);
                    this.reinitTimeouts.add(timeout);
                }
                return dialogElement.dom.listEl;
            },
            // * A dropped DialogElement owns a middlewareHelper (getDialogOptions passes controlled: true),
            // * and everything wrapped under it - the emoji status renderer, its lottie/video players, the
            // * subtitle's custom emoji - is released only by that helper's destroy. The list used to drop
            // * elements without it (removeItem, checkShrink's trimmed tail, clear, dispose), so every
            // * trimmed row leaked its renderer, and the compositor worker kept its OffscreenCanvas forever.
            // * Only 'dialog' items are ours to destroy: the custom ones are the caller's own objects,
            // * handed in as the key, and may be re-added later.
            onItemDiscard: (item) => {
                if(item.type === 'dialog') {
                    this.unmountedDialogElements.delete(item.value);
                    item.value.destroy();
                }
            },
            onItemUnmount: (item) => {
                if(item.type === 'dialog') {
                    const hasCustomEmoji = !!item.value.dom?.lastMessageSpan?.querySelector('.custom-emoji-renderer');
                    if(hasCustomEmoji) {
                        this.unmountedDialogElements.set(item.value, true);
                        // the nodes survive the unmount but their custom emoji do not, so the
                        // re-init below must rebuild the subtitle rather than recognize it as
                        // already rendered
                        delete item.value.dom.lastMessageRenderKey;
                    }
                }
            },
            onListShrinked: options.onListShrinked,
            requestItemForIdx: options.requestItemForIdx,
            getItemHeight: (item) => item?.type === 'custom-pinned-dialog' ? item.value.getHeight?.() : undefined,
            sortWith: (a, b) => b - a,
            itemSize: options.itemSize,
            noAvatar: options.noAvatar,
            onListLengthChange: options.onListLengthChange,
            extraPaddingBottom: options.extraPaddingBottom
        });
        this.list = this.virtualList.list;
        this.list.classList.add('chatlist', 'virtual-chatlist');
        const saved = this.virtualFilterId === backend.session.peekMyId();
        if(backend.supports('dialogs.reorder') && (saved || REAL_FOLDERS.has(this.filterId))) {
            bindPinReorder(this.list, saved ? this.virtualFilterId : this.filterId, saved);
        }
    }
    async getIndexForKey(key, dialog) {
            var _a;
            if(key instanceof CustomPinnedDialog)
                return 0;
            if(key instanceof CustomSortedDialog) {
                return key.getIndex({
                    indexKey: this.indexKey
                });
            }
            if(key === this.monoforumParentPeerId)
                return 0;
            if(key === this.virtualFilterId && key !== backend.session.peekMyId())
                return 0;
            if(this.monoforumParentPeerId) {
                const monoforumDialog = dialog || await backend.monoforums.getDialogByParent(this.monoforumParentPeerId, key);
                return backend.model.dialog.getIndex(monoforumDialog);
            }
            if(dialog) {
                const directIndex = backend.model.dialog.getIndex(dialog, this.indexKey);
                if(directIndex !== undefined) {
                    return directIndex;
                }
            }
            if(!this.virtualFilterId) {
                const cachedDialog = getDialog(key);
                if(cachedDialog) return backend.model.dialog.getIndex(cachedDialog, this.indexKey);
            }
            const dialogEntry = await backend.dialogs.get({
                peerId: (_a = this.virtualFilterId) !== null && _a !== void 0 ? _a : key,
                threadId: this.virtualFilterId ? key : undefined
            });
            return backend.model.dialog.getIndex(dialogEntry, this.indexKey);
    }
    async createItemForKey(key, dialog) {
            const {index, value} = await namedPromises({
                index: this.getIndexForKey(key, dialog),
                value: this.createElementForKey(key)
            });
            return {id: key, index, value};
    }
    getDialogOptions(key) {
        var _a;
        const loadPromises = [];
        const options = {
            peerId: (_a = this.virtualFilterId) !== null && _a !== void 0 ? _a : key,
            loadPromises,
            isBatch: true,
            threadId: (this.virtualFilterId && key !== this.virtualFilterId) || backend.session.peekMyId() === this.virtualFilterId ? key : undefined,
            isMainList: this.indexKey === 'index_0',
            filterId: this.filterId,
            controlled: true,
            monoforumParentPeerId: key !== this.monoforumParentPeerId ? this.monoforumParentPeerId : undefined,
            asAllChats: this.getAsAllChats(key),
            meAsSaved: !this.monoforumParentPeerId,
            wrapOptions: undefined
        };
        return {options, loadPromises};
    }
    getAsAllChats(key) {
        if(key instanceof CustomPinnedDialog ||
            key instanceof CustomSortedDialog)
            return;
        if(this.virtualFilterId === backend.session.peekMyId())
            return;
        return key === this.monoforumParentPeerId ? 'monoforum' : key === this.virtualFilterId ? 'topics' : undefined;
    }
    async createElementForKey(key) {
            if(key instanceof CustomPinnedDialog)
                return {
                    type: 'custom-pinned-dialog',
                    value: key
                };
            if(key instanceof CustomSortedDialog)
                return {
                    type: 'custom-sorted-dialog',
                    value: key
                };
            const {options, loadPromises} = this.getDialogOptions(key);
            const autoDeletePeriod = await this.getDialogAutoDeletePeriod(key);
            options.autoDeletePeriod = autoDeletePeriod;
            const dialogElement = this.appDialogsManager.addListDialog(options);
            if(!this.virtualFilterId &&
                !this.monoforumParentPeerId) {
                attachCommunityChildBadge(dialogElement, key);
            }
            await Promise.all(loadPromises);
            return {
                type: 'dialog',
                value: dialogElement
            };
    }
    async getDialogAutoDeletePeriod(key) {
            if(key instanceof CustomPinnedDialog ||
                key instanceof CustomSortedDialog ||
                this.virtualFilterId ||
                this.monoforumParentPeerId)
                return;
            const dialog = getDialog(key);
            if(!dialog)
                return;
            return backend.model.dialog.autoDeletePeriod(dialog) || undefined;
    }
    addDeferredItems(items, totalCount) {
        this.totalCount = totalCount;
        this.virtualList.setWasAtLeastOnceFetched(true);
        this.virtualList.addItems(items);
        this.updateTotalCount();
    }
    addItems(items) {
        if(!items?.length) {
            return;
        }
        this.virtualList.addItems(items);
    }
    async add(key, canFinish = () => true, dialog) {
            const item = await this.createItemForKey(key, dialog);
            if(!canFinish()) {
                return;
            }
            this.virtualList.addItems([item]);
            // this.virtualList.setTotalCount(prev => prev + 1);
    }
    async addPinned(key) {
            const item = await this.createItemForKey(key);
            this.virtualList.addPinnedItems([item]);
    }
    async ensurePinned(key) {
            const item = await this.createItemForKey(key);
            this.virtualList.ensurePinnedItems([item]);
    }
    removePinned(key) {
        this.virtualList.removePinnedItem(key);
    }
    blockAnimation() {
        return this.virtualList.blockAnimation();
    }
    delete(key, adjustTotalCount = true) {
        // * Pinned entries live in their own collection, but every read API merges both - has(),
        // * getDialogElement() and getAllDialogElementsMap() all see them - so callers routinely
        // * discover a pinned key and delete it through here (validateListForFilter walks the merged
        // * map; updateDialog gates on has()). Removing only from the unpinned side left the row on
        // * screen, took the total count down for a row that never went away, and never reached
        // * onItemDiscard, so the DialogElement kept its middlewareHelper - and everything under it -
        // * until the tab was closed. Both sides, so delete means delete.
        const removedPinned = this.virtualList.removePinnedItem(key);
        const removedItem = this.virtualList.removeItem(key);
        if((removedPinned || removedItem) && adjustTotalCount) {
            this.adjustTotalCount(-1);
        }
    }
    adjustTotalCount(delta) {
        this.totalCount = Math.max(0, this.totalCount + delta);
        this.updateTotalCount();
    }
    setTotalCountOffset(offset, totalCountDelta = 0) {
        this.totalCount = Math.max(0, this.totalCount + totalCountDelta);
        this.totalCountOffset = offset;
        this.updateTotalCount();
    }
    updateTotalCount() {
        this.virtualList.setTotalCount(Math.max(0, this.totalCount + this.totalCountOffset));
    }
    has(key) {
        return this.virtualList.has(key);
    }
    getDialogElement(key) {
        const item = this.virtualList.get(key);
        if((item === null || item === void 0 ? void 0 : item.type) === 'dialog')
            return item.value;
    }
    getAllDialogElementsMap() {
        const map = this.virtualList.getAll();
        const filteredEntries = Array.from(map.entries())
            .map(([key, value]) => (value === null || value === void 0 ? void 0 : value.type) === 'dialog' ? [key, value.value] : null)
            .filter(Boolean);
        return new Map(filteredEntries);
    }
    getSortedItems() {
        return this.virtualList.sortedItems();
    }
    async update(key, canFinish = () => true, dialog) {
            const index = await this.getIndexForKey(key, dialog);
            if(!canFinish()) {
                return;
            }
            this.virtualList.updateItem(key, index);
    }
    updateItems(entries) {
        if(!entries?.length) {
            return;
        }
        if(typeof this.virtualList.updateItems === 'function') {
            this.virtualList.updateItems(entries);
            return;
        }
        for(let i = 0; i < entries.length; ++i) {
            this.virtualList.updateItem(entries[i][0], entries[i][1]);
        }
    }
    itemsLength() {
        return this.virtualList.itemsLength();
    }
    clear() {
        var _a;
        this.totalCount = 0;
        this.totalCountOffset = 0;
        (_a = this.virtualList) === null || _a === void 0 ? void 0 : _a.clear();
    }
    destroy() {
        var _a;
        this.reinitTimeouts.forEach((timeout) => self.clearTimeout(timeout));
        this.reinitTimeouts.clear();
        (_a = this.virtualList) === null || _a === void 0 ? void 0 : _a.dispose();
    }
}
;
export class CustomPinnedDialog {
    constructor({render, getHeight}) {
        this.render = render;
        this.getHeight = getHeight;
    }
}
;
// Unlike CustomPinnedDialog, this row takes part in the regular sorting, so it
// has to keep the same element across virtual-list remounts.
export class CustomSortedDialog {
    constructor({render, destroy, getIndex}) {
        this.render = () => {
            return this.element || (this.element = this.renderCallback());
        };
        this.renderCallback = render;
        this.destroyCallback = destroy;
        this.getIndex = getIndex;
    }
    getElement() {
        return this.element;
    }
    destroy() {
        var _a;
        (_a = this.destroyCallback) === null || _a === void 0 ? void 0 : _a.call(this);
        this.destroyCallback = undefined;
        this.element = undefined;
    }
}
