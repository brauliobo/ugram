import appDialogsManager from '@lib/appDialogsManager';
import appImManager from '@lib/appImManager';
import apiManagerProxy from '@lib/apiManagerProxy';
import {i18n} from '@lib/langPack';
import rootScope from '@lib/rootScope';
import { AutonomousForumTopicList } from '@components/autonomousDialogList/forumTopics';
import ButtonMenuToggle from '@components/buttonMenuToggle';
import { ChatType } from '@components/chat/chatType';
import PopupElement from '@components/popups';
import PopupDeleteDialog from '@components/popups/deleteDialog';
import appSidebarLeft from '@components/sidebarLeft';
import { AppEditTopicTab } from '@components/solidJsTabs/tabs';
import AppSharedMediaTab from '@components/sidebarRight/tabs/sharedMediaTab';
import SortedDialogList from '@components/sortedDialogList';
import wrapPeerTitle from '@components/wrappers/peerTitle';
import { ForumTab } from '@components/forumTab/forumTab';
import {getForumTopicOrderFromRows, mergeForumTopicOrder, moveForumTopicByOffset, moveForumTopicToEdge} from '@components/forumTab/forumTopicReorder';
import InputSearch from '@components/inputSearch';
import Sortable from '@helpers/dom/sortable';
import {toastNew} from '@components/toast';
export class GroupForumTab extends ForumTab {
    constructor() {
        super(...arguments);
        this.topicOrder = [];
        this.topicCommittedOrder = [];
        this.topicPendingOrder = undefined;
        this.topicReorderRequest = undefined;
        this.topicCanReorder = false;
        this.topicRowsObserver = undefined;
        this.topicSyncScheduled = false;
        this.topicApplyingOrder = false;
        this.topicApplyResetTimeout = undefined;
        this.onTopicReorderHandleClick = (event) => {
            event.preventDefault();
            event.stopPropagation();
        };
        this.onTopicReorderKeydown = (event) => {
            const handle = event.currentTarget;
            const topicId = Number(handle === null || handle === void 0 ? void 0 : handle.dataset.topicId);
            if(!Number.isFinite(topicId))
                return;
            const order = this.topicOrder.length ? this.topicOrder : getForumTopicOrderFromRows(this.getTopicRows(), this.topicOrder);
            let nextOrder;
            if(event.key === 'ArrowUp')
                nextOrder = moveForumTopicByOffset(order, topicId, -1);
            else if(event.key === 'ArrowDown')
                nextOrder = moveForumTopicByOffset(order, topicId, 1);
            else if(event.key === 'Home')
                nextOrder = moveForumTopicToEdge(order, topicId, 'start');
            else if(event.key === 'End')
                nextOrder = moveForumTopicToEdge(order, topicId, 'end');
            else
                return;
            event.preventDefault();
            event.stopPropagation();
            const promise = this.requestTopicOrderReorder(nextOrder);
            if(promise)
                void promise.then(() => handle.focus()).catch(() => undefined);
        };
        this.viewAsMessages = async() => {
            const chat = appImManager.chat;
            const peerId = this.peerId;
            this._close();
            await this.managers.appChatsManager.toggleViewForumAsMessages(peerId.toChatId(), true);
            appImManager[(chat === null || chat === void 0 ? void 0 : chat.peerId) === peerId ? 'setPeer' : 'setInnerPeer'](this.getOptionsForMessages());
        };
    }
    syncInit() {
        super.syncInit();
        this.container.classList.add('topic-dialogs-override');
        this.xd = new AutonomousForumTopicList({ peerId: this.peerId, appDialogsManager });
        this.xd.scrollable = this.scrollable;
        this.xd.sortedList = new SortedDialogList({
            itemSize: 64,
            noAvatar: true,
            appDialogsManager,
            scrollable: this.scrollable,
            managers: this.managers,
            log: this.log,
            requestItemForIdx: this.xd.requestItemForIdx,
            onListShrinked: this.xd.onListShrinked,
            indexKey: 'index_0',
            virtualFilterId: this.peerId
        });
        const list = this.xd.sortedList.list;
        appDialogsManager.setListClickListener({ list, onFound: null, withContext: true });
        this.scrollable.append(list);
        this.xd.bindScrollable();
        this.topicSortable = new Sortable({
            list,
            middleware: this.middlewareHelper.get(),
            scrollable: this.scrollable,
            handleSelector: '.forum-topic-reorder-handle',
            keyAttribute: 'threadId',
            onOrder: (order) => {
                const pinned = new Set(this.topicOrder);
                const visibleOrder = order.filter((id) => pinned.has(id));
                const promise = this.requestTopicOrderReorder(visibleOrder);
                if(promise)
                    void promise.catch(() => undefined);
            }
        });
        if(typeof MutationObserver !== 'undefined') {
            this.topicRowsObserver = new MutationObserver((mutations) => {
                if(this.topicApplyingOrder)
                    return;
                const hasNewRows = mutations.some((mutation) => mutation.target === list &&
                    Array.from(mutation.addedNodes).some((node) => node.nodeType === 1 && node.dataset.threadId));
                if(hasNewRows)
                    this.queueTopicRowSync();
            });
            this.topicRowsObserver.observe(list, {childList: true});
        }
        this.middlewareHelper.get().onDestroy(() => {
            this.topicRowsObserver === null || this.topicRowsObserver === void 0 ? void 0 : this.topicRowsObserver.disconnect();
            this.topicRowsObserver = undefined;
            if(this.topicApplyResetTimeout !== undefined)
                clearTimeout(this.topicApplyResetTimeout);
            this.topicApplyResetTimeout = undefined;
        });
        this.searchButton.remove();
        this.topicSearch = new InputSearch({
            placeholder: 'Search',
            onChange: (query) => this.xd.setQuery(query),
            debounceTime: 200,
            noBorder: true,
            noFocusEffect: true,
            noPlaceholderAnimation: true
        });
        this.topicSearch.container.classList.add('forum-topic-search');
        this.header.after(this.topicSearch.container);
        this.middlewareHelper.get().onDestroy(() => this.topicSearch.remove());
        const btnMenu = ButtonMenuToggle({
            listenerSetter: this.listenerSetter,
            direction: 'bottom-left',
            buttons: [{
                    icon: 'add',
                    text: 'ForumTopic.Context.New',
                    onClick: () => {
                        appSidebarLeft.createTab(AppEditTopicTab).open({ peerId: this.peerId });
                    },
                    separatorDown: true,
                    verify: () => this.managers.appChatsManager.hasRights(this.peerId.toChatId(), 'manage_topics')
                }, {
                    icon: 'info',
                    text: 'ForumTopic.Context.Info',
                    onClick: () => {
                        AppSharedMediaTab.open(appSidebarLeft, this.peerId);
                    }
                }, {
                    icon: 'message',
                    text: 'ForumTopic.Context.ShowAsMessages',
                    onClick: this.viewAsMessages,
                    verify: () => {
                        const chat = appImManager.chat;
                        return !chat || !appImManager.isSamePeer(chat, this.getOptionsForMessages());
                    }
                }, {
                    icon: 'adduser',
                    text: 'ForumTopic.Context.AddMember',
                    onClick: () => { },
                    verify: () => false && this.managers.appChatsManager.hasRights(this.peerId.toChatId(), 'invite_users')
                }, {
                    icon: 'logout',
                    danger: true,
                    text: 'LeaveMegaMenu',
                    onClick: () => {
                        PopupElement.createPopup(PopupDeleteDialog, this.peerId, undefined, (promise) => {
                            this._close();
                        });
                    },
                    separator: true,
                    verify: async() => { return !!(await this.managers.appMessagesManager.getDialogOnly(this.peerId)); }
                }]
        });
        this.listenerSetter.add(rootScope)('history_reload', (peerId) => {
            if (this.peerId !== peerId) {
                return;
            }
            this.xd.fullReset();
            this.queueTopicRowSync();
            void this.refreshTopicOrder();
        });
        this.listenerSetter.add(rootScope)('dialogs_multiupdate', (dialogs) => {
            const update = dialogs === null || dialogs === void 0 ? void 0 : dialogs.get(this.peerId);
            if(!(update === null || update === void 0 ? void 0 : update.topics))
                return;
            this.queueTopicRowSync();
            void this.refreshTopicOrder();
        });
        this.listenerSetter.add(rootScope)('language_change', () => {
            this.queueTopicRowSync();
        });
        this.listenerSetter.add(rootScope)('chat_update', (chatId) => {
            if (this.peerId !== chatId.toPeerId(true)) {
                return;
            }
            const chat = apiManagerProxy.getChat(chatId);
            if (!chat.pFlags.forum) {
                appDialogsManager.toggleForumTab(undefined, this);
            }
            else {
                this.queueTopicRowSync();
                void this.refreshTopicOrder();
            }
        });
        this.header.append(btnMenu);
    }
    getTopicList() {
        return this.xd === null || this.xd === void 0 ? void 0 : this.xd.sortedList.list;
    }
    getTopicRows() {
        const list = this.getTopicList();
        return list ? Array.from(list.children) : [];
    }
    async getPinnedTopicOrder() {
        try {
            const order = await this.managers.dialogsStorage.getPinnedOrders(this.peerId);
            return mergeForumTopicOrder([], order);
        }
        catch(error) {
            return [];
        }
    }
    async canReorderTopics() {
        try {
            return !!(await this.managers.appChatsManager.hasRights(this.peerId.toChatId(), 'manage_topics'));
        }
        catch(error) {
            return false;
        }
    }
    async loadTopicReorderState() {
        const middleware = this.middlewareHelper.get();
        const [order, canReorder] = await Promise.all([
            this.getPinnedTopicOrder(),
            this.canReorderTopics()
        ]);
        if(!middleware())
            return;
        this.topicOrder = order;
        this.topicCommittedOrder = order.slice();
        this.topicCanReorder = canReorder;
        this.syncTopicRows();
    }
    async refreshTopicOrder() {
        if(this.topicReorderRequest || this.topicPendingOrder)
            return;
        const middleware = this.middlewareHelper.get();
        const order = await this.getPinnedTopicOrder();
        if(!middleware() || this.topicReorderRequest || this.topicPendingOrder)
            return;
        this.topicOrder = order;
        this.topicCommittedOrder = order.slice();
        this.syncTopicRows();
    }
    queueTopicRowSync() {
        if(this.topicSyncScheduled)
            return;
        this.topicSyncScheduled = true;
        queueMicrotask(() => {
            this.topicSyncScheduled = false;
            if(this.topicRowsObserver || this.getTopicList())
                this.syncTopicRows();
        });
    }
    syncTopicRows() {
        const rows = this.getTopicRows();
        const pinned = new Set(this.topicOrder);
        rows.forEach((row) => {
            const topicId = Number(row.dataset.threadId);
            if(!Number.isFinite(topicId))
                return;
            this.setTopicRowReorderState(row, topicId, pinned.has(topicId));
        });
        this.applyTopicOrder(this.topicOrder);
    }
    setTopicRowReorderState(row, topicId, pinned) {
        const reorderable = this.topicCanReorder && pinned;
        row.dataset.topicPinned = pinned ? 'true' : 'false';
        row.classList.toggle('forum-topic-pinned', pinned);
        row.classList.toggle('cant-sort', !reorderable);
        let handle = row.querySelector('.forum-topic-reorder-handle');
        if(!reorderable) {
            if(handle) {
                handle.removeEventListener('click', this.onTopicReorderHandleClick);
                handle.removeEventListener('keydown', this.onTopicReorderKeydown);
                handle.remove();
            }
            return;
        }
        if(!handle) {
            handle = document.createElement('button');
            handle.type = 'button';
            handle.className = 'forum-topic-reorder-handle';
            handle.dataset.dialogListAction = 'true';
            handle.dataset.topicId = '' + topicId;
            handle.setAttribute('aria-keyshortcuts', 'ArrowUp ArrowDown Home End');
            handle.addEventListener('click', this.onTopicReorderHandleClick);
            handle.addEventListener('keydown', this.onTopicReorderKeydown);
            const grip = document.createElement('span');
            grip.className = 'forum-topic-reorder-handle__grip';
            grip.setAttribute('aria-hidden', 'true');
            handle.append(grip);
            row.append(handle);
        }
        handle.dataset.topicId = '' + topicId;
        handle.setAttribute('aria-label', i18n('ForumTopic.Reorder').textContent);
    }
    applyTopicOrder(order) {
        const list = this.getTopicList();
        if(!list)
            return;
        const pinnedRows = this.getTopicRows().filter((row) => row.dataset.topicPinned === 'true');
        if(pinnedRows.length < 2)
            return;
        const rowsById = new Map(pinnedRows.map((row) => [Number(row.dataset.threadId), row]));
        const orderedRows = [];
        for(const topicId of order) {
            const row = rowsById.get(Number(topicId));
            if(row)
                orderedRows.push(row);
        }
        for(const row of pinnedRows) {
            if(!orderedRows.includes(row))
                orderedRows.push(row);
        }
        const positions = pinnedRows
            .map((row) => Number.parseFloat(row.style.top))
            .filter((top) => Number.isFinite(top))
            .sort((a, b) => a - b);
        if(positions.length === orderedRows.length)
            orderedRows.forEach((row, index) => row.style.top = `${positions[index]}px`);
        if(orderedRows.every((row, index) => row === pinnedRows[index]))
            return;
        const pinnedSet = new Set(pinnedRows);
        const anchor = this.getTopicRows().find((row) => !pinnedSet.has(row));
        if(this.topicApplyResetTimeout !== undefined)
            clearTimeout(this.topicApplyResetTimeout);
        this.topicApplyingOrder = true;
        if(anchor)
            orderedRows.forEach((row) => list.insertBefore(row, anchor));
        else
            orderedRows.forEach((row) => list.append(row));
        this.topicApplyResetTimeout = setTimeout(() => {
            this.topicApplyingOrder = false;
            this.topicApplyResetTimeout = undefined;
        }, 0);
    }
    requestTopicOrderReorder(visibleOrder) {
        const nextOrder = mergeForumTopicOrder(this.topicOrder, visibleOrder);
        if(nextOrder.length === this.topicOrder.length && nextOrder.every((id, index) => id === this.topicOrder[index]))
            return;
        this.topicOrder = nextOrder;
        this.applyTopicOrder(nextOrder);
        this.topicPendingOrder = nextOrder.slice();
        return this.flushTopicOrder();
    }
    flushTopicOrder() {
        if(this.topicReorderRequest || !this.topicPendingOrder)
            return this.topicReorderRequest;
        const order = this.topicPendingOrder;
        this.topicPendingOrder = undefined;
        const rollbackOrder = this.topicCommittedOrder.slice();
        const request = (async() => {
            try {
                await this.managers.appMessagesManager.reorderPinnedForumTopics(this.peerId, order, true);
                this.topicCommittedOrder = order.slice();
            }
            catch(error) {
                this.topicPendingOrder = undefined;
                this.topicOrder = rollbackOrder;
                this.applyTopicOrder(rollbackOrder);
                toastNew({langPackKey: 'Error.AnError'});
                throw error;
            }
            finally {
                this.topicReorderRequest = undefined;
                if(this.topicPendingOrder)
                    void this.flushTopicOrder().catch(() => undefined);
            }
        })();
        this.topicReorderRequest = request;
        return request;
    }
    async asyncInit() {
        const _super = Object.create(null, {
            asyncInit: { get: () => super.asyncInit }
        });
        await _super.asyncInit.call(this);
        const middleware = this.middlewareHelper.get();
        const peerId = this.peerId;
        this.managers.apiUpdatesManager.subscribeToChannelUpdates(this.peerId.toChatId());
        middleware.onDestroy(() => {
            this.managers.apiUpdatesManager.unsubscribeFromChannelUpdates(this.peerId.toChatId());
        });
        void this.loadTopicReorderState().catch((error) => console.error('load topic reorder state error', error));
        const peerTitlePromise = wrapPeerTitle({
            peerId,
            dialog: true,
            wrapOptions: { middleware }
        });
        const setStatusPromise = appImManager.setPeerStatus({
            peerId,
            element: this.subtitle,
            needClear: true,
            useWhitespace: false,
            middleware,
            noTyping: true
        });
        return Promise.all([
            peerTitlePromise,
            setStatusPromise
        ]).then(([peerTitle, setStatus
        // _
        ]) => {
            if (!middleware()) {
                return;
            }
            this.title.append(peerTitle);
            setStatus === null || setStatus === void 0 ? void 0 : setStatus();
        });
    }
    getOptionsForMessages() {
        return {
            peerId: this.peerId,
            type: ChatType.Chat
        };
    }
}
