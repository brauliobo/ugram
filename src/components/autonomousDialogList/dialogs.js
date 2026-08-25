var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
import { createEffect, createRoot } from 'solid-js';
import { FOLDER_ID_ALL, FOLDER_ID_ARCHIVE, REAL_FOLDERS } from '@appManagers/constants';
import getLinkedCommunityId from '@appManagers/utils/communities/getLinkedCommunityId';
import isCollapsedCommunity from '@appManagers/utils/communities/isCollapsedCommunity';
import getDialogIndex from '@appManagers/utils/dialogs/getDialogIndex';
import getDialogIndexKey from '@appManagers/utils/dialogs/getDialogIndexKey';
import { isDialog, isForumTopic } from '@appManagers/utils/dialogs/isDialog';
import ArchiveDialog, { createArchiveDialogState } from '@components/archiveDialog';
import { AutonomousDialogListBase } from '@components/autonomousDialogList/base';
import { BADGE_TRANSITION_TIME } from '@components/autonomousDialogList/constants';
import groupCallActiveIcon from '@components/groupCallActiveIcon';
import Scrollable from '@components/scrollable';
import SetTransition from '@components/singleTransition';
import SortedDialogList, { CustomPinnedDialog, CustomSortedDialog } from '@components/sortedDialogList';
import { createCommunityDialogListElement } from '@components/communities/communityDialog';
import IS_GROUP_CALL_SUPPORTED from '@environment/groupCallSupport';
import namedPromises from '@helpers/namedPromises';
import noop from '@helpers/noop';
import apiManagerProxy from '@lib/apiManagerProxy';
import rootScope from '@lib/rootScope';
import SolidJSHotReloadGuardProvider from '@lib/solidjs/hotReloadGuardProvider';
import { runWithHotReloadGuard } from '@lib/solidjs/runWithHotReloadGuard';
import { useCommunityDialogs } from '@stores/communities';
import { usePeers } from '@helpers/solid/peers';
// A hidden peer that only moves between folders shifts a real folder's count:
// it leaves the count of the folder it came from and joins the one it went to.
// Peers that appear or disappear from the projection are already accounted for
// by the total-count offset, so they contribute nothing here.
export function getCommunityProjectionFolderCountDelta(previousPeerFolderIds, nextPeerFolderIds, folderId) {
    let delta = 0;
    for (const [peerId, previousFolderId] of previousPeerFolderIds) {
        const nextFolderId = nextPeerFolderIds.get(peerId);
        if (nextFolderId === undefined ||
            nextFolderId === previousFolderId) {
            continue;
        }
        if (previousFolderId === folderId) {
            --delta;
        }
        if (nextFolderId === folderId) {
            ++delta;
        }
    }
    return delta;
}
export class AutonomousDialogList extends AutonomousDialogListBase {
    constructor(_a) {
        var { filterId } = _a, args = __rest(_a, ["filterId"]);
        super(args);
        this.communityProjectionRows = new Map();
        this.communityProjectionSnapshot = [];
        this.communityProjectionPromise = Promise.resolve();
        this.communityProjectionGeneration = 0;
        this.projectedPeerIds = new Set();
        this.projectedPeerFolderIds = new Map();
        this.filterPinnedPeerIds = new Set();
        this.communityProjectionDestroyed = false;
        this.filterId = filterId;
        if (filterId === FOLDER_ID_ALL) {
            this.customPinnedDialog = new CustomPinnedDialog({
                render: () => {
                    const element = new ArchiveDialog;
                    element.HotReloadGuard = SolidJSHotReloadGuardProvider;
                    element.feedProps({
                        state: this.archiveDialogState.state
                    });
                    return element;
                }
            });
            this.archiveDialogState = runWithHotReloadGuard(() => createArchiveDialogState({
                onHasArchiveDialogChanged: (hasDialogs) => {
                    this.onHasArchiveDialogChanged(hasDialogs);
                }
            }));
        }
        this.needPlaceholderAtFirstTime = true;
        this.listenerSetter.add(rootScope)('peer_typings', (_a) => __awaiter(this, [_a], void 0, function* ({ peerId, typings }) {
            const [dialog, isForum] = yield Promise.all([
                this.managers.appMessagesManager.getDialogOnly(peerId),
                this.managers.appPeersManager.isForum(peerId)
            ]);
            if (!dialog || isForum)
                return;
            if (typings.length) {
                this.setTyping(dialog);
            }
            else {
                this.unsetTyping(dialog);
            }
        }));
        this.listenerSetter.add(rootScope)('user_update', (userId) => __awaiter(this, void 0, void 0, function* () {
            if (!this.isActive) {
                return;
            }
            const peerId = userId.toPeerId();
            const dom = this.getDialogDom(peerId);
            if (!dom) {
                return;
            }
            const status = yield this.managers.appUsersManager.getUserStatus(userId);
            const online = (status === null || status === void 0 ? void 0 : status._) === 'userStatusOnline';
            this.setOnlineStatus(dom.avatarEl.node, online);
        }));
        this.listenerSetter.add(rootScope)('chat_update', (chatId) => __awaiter(this, void 0, void 0, function* () {
            const peerId = chatId.toPeerId(true);
            this.processDialogForCallStatus(peerId);
        }));
        this.listenerSetter.add(rootScope)('dialog_flush', ({ dialog }) => {
            if (!this.isActive || !dialog) {
                return;
            }
            this.updateDialog(dialog);
        });
        this.listenerSetter.add(rootScope)('dialogs_multiupdate', (dialogs) => __awaiter(this, void 0, void 0, function* () {
            var _a, _b, _c, _d;
            if (!this.isActive) {
                return;
            }
            for (const [peerId, { dialog, topics }] of dialogs) {
                if (isDialog(dialog)) {
                    this.updateDialog(dialog);
                    (_b = (_a = this.appDialogsManager).processContact) === null || _b === void 0 ? void 0 : _b.call(_a, peerId.toPeerId());
                    continue;
                }
                if (topics === null || topics === void 0 ? void 0 : topics.size) {
                    const parentDialog = yield this.managers.dialogsStorage.getDialogOnly(peerId);
                    if (parentDialog) {
                        this.updateDialog(parentDialog);
                        (_d = (_c = this.appDialogsManager).processContact) === null || _d === void 0 ? void 0 : _d.call(_c, peerId.toPeerId());
                    }
                }
            }
        }));
        this.listenerSetter.add(rootScope)('dialog_drop', (dialog) => {
            var _a, _b;
            if (!this.isActive || !isDialog(dialog)) {
                return;
            }
            const key = this.getDialogKey(dialog);
            if (REAL_FOLDERS.has(this.filterId) &&
                this.projectedPeerIds.has(dialog.peerId) &&
                !this.sortedList.has(key)) {
                this.sortedList.adjustTotalCount(-1);
            }
            else {
                this.deleteDialogByKey(key);
            }
            (_b = (_a = this.appDialogsManager).processContact) === null || _b === void 0 ? void 0 : _b.call(_a, dialog.peerId);
        });
        this.listenerSetter.add(rootScope)('dialog_unread', ({ dialog }) => {
            if (!this.isActive || !isDialog(dialog)) {
                return;
            }
            this.updateDialog(dialog);
        });
        this.listenerSetter.add(rootScope)('dialog_notify_settings', (dialog) => {
            if (!this.isActive || !isDialog(dialog)) {
                return;
            }
            this.updateDialog(dialog);
        });
        this.listenerSetter.add(rootScope)('dialog_draft', ({ dialog, drop, peerId }) => {
            var _a, _b;
            if (!this.isActive || isForumTopic(dialog)) {
                return;
            }
            if (drop) {
                this.deleteDialog(dialog);
            }
            else {
                this.updateDialog(dialog);
            }
            (_b = (_a = this.appDialogsManager).processContact) === null || _b === void 0 ? void 0 : _b.call(_a, peerId);
        });
        this.listenerSetter.add(rootScope)('filter_update', (filter) => __awaiter(this, void 0, void 0, function* () {
            var _a, _b;
            if (filter.id === this.filterId && !REAL_FOLDERS.has(filter.id)) {
                this.filterPinnedPeerIds = new Set(filter.pinnedPeerIds);
                yield this.scheduleCommunityProjection();
            }
            if (this.isActive && filter.id === this.filterId && !REAL_FOLDERS.has(filter.id)) {
                const dialogs = yield this.managers.dialogsStorage.getCachedDialogs(true);
                yield this.validateListForFilter();
                for (let i = 0, length = dialogs.length; i < length; ++i) {
                    const dialog = dialogs[i];
                    this.updateDialog(dialog);
                }
                if (this.appDialogsManager.filterId === this.filterId) {
                    (_b = (_a = this.appDialogsManager).fetchChatlistUpdates) === null || _b === void 0 ? void 0 : _b.call(_a);
                }
            }
        }));
        this.listenerSetter.add(rootScope)('auto_delete_period_update', ({ peerId, period }) => {
            var _a, _b, _c;
            (_c = (_b = (_a = this.getDialogElement(peerId)) === null || _a === void 0 ? void 0 : _a.dom) === null || _b === void 0 ? void 0 : _b.avatarEl) === null || _c === void 0 ? void 0 : _c.setAutoDeletePeriod(period);
        });
    }
    get isActive() {
        return this.appDialogsManager.xd === this;
    }
    getRectFromForPlaceholder() {
        return this.filterId === FOLDER_ID_ARCHIVE ? this.appDialogsManager.chatsContainer : this.appDialogsManager.folders.container;
    }
    getFilterId() {
        return this.filterId;
    }
    setOnlineStatus(element, online) {
        const className = 'is-online';
        const hasClassName = element.classList.contains(className);
        !hasClassName && online && element.classList.add(className);
        SetTransition({
            element: element,
            className: 'is-visible',
            forwards: online,
            duration: 250,
            onTransitionEnd: online ? undefined : () => {
                element.classList.remove(className);
            },
            useRafs: online && !hasClassName ? 2 : 0
        });
    }
    generateScrollable(filter) {
        const filterId = filter.id;
        const pinnedPeerIds = filter.pinnedPeerIds;
        this.filterPinnedPeerIds = new Set(pinnedPeerIds || []);
        const scrollable = new Scrollable(null, 'CL', 500);
        scrollable.container.dataset.filterId = '' + filterId;
        const indexKey = getDialogIndexKey(filter.localId);
        const sortedDialogList = new SortedDialogList({
            appDialogsManager: this.appDialogsManager,
            managers: rootScope.managers,
            log: this.log,
            scrollable: scrollable,
            indexKey,
            requestItemForIdx: this.requestItemForIdx,
            onListShrinked: this.onListShrinked,
            itemSize: 72,
            onListLengthChange: () => {
                var _a, _b;
                scrollable.onSizeChange();
                (_b = (_a = this.appDialogsManager).onListLengthChange) === null || _b === void 0 ? void 0 : _b.call(_a);
            }
        });
        this.scrollable = scrollable;
        this.sortedList = sortedDialogList;
        this.setIndexKey(indexKey);
        this.bindScrollable();
        this.setupCommunityProjection();
        // list.classList.add('hide');
        // scrollable.container.style.backgroundColor = '#' + (Math.random() * (16 ** 6 - 1) | 0).toString(16);
        return { scrollable, list: sortedDialogList.list };
    }
    testDialogForFilter(dialog) {
        const collapsedCommunityId = this.getCollapsedCommunityId(dialog.peerId);
        if (collapsedCommunityId &&
            (REAL_FOLDERS.has(this.filterId) ||
                !this.filterPinnedPeerIds.has(dialog.peerId))) {
            return false;
        }
        if (!REAL_FOLDERS.has(this.filterId) ? getDialogIndex(dialog, this.indexKey) === undefined : this.filterId !== dialog.folder_id) {
            return false;
        }
        return true;
    }
    loadDialogsInner(_a) {
        const _super = Object.create(null, {
            loadDialogsInner: { get: () => super.loadDialogsInner }
        });
        return __awaiter(this, arguments, void 0, function* ({ offsetIndex, canFinish }) {
            var _b;
            const isFirstLoad = !offsetIndex;
            const unblock = isFirstLoad ? this.sortedList.blockAnimation() : noop;
            try {
                const { result } = yield namedPromises({
                    result: _super.loadDialogsInner.call(this, {
                        offsetIndex,
                        removePlaceholder: false,
                        canFinish
                    }),
                    _ignore: this.ensureArchiveDialogHydrated()
                });
                yield this.scheduleCommunityProjection();
                (_b = this.placeholder) === null || _b === void 0 ? void 0 : _b.detach(this.sortedList.itemsLength());
                return Object.assign(Object.assign({}, result), { totalCount: this.sortedList.itemsLength() });
            }
            finally {
                unblock();
            }
        });
    }
    ensureArchiveDialogHydrated() {
        return __awaiter(this, void 0, void 0, function* () {
            if (!this.archiveDialogState)
                return;
            const promise = this.archiveDialogState.state.ensureHydrated();
            if (!promise) {
                yield this.onHasArchiveDialogChanged(this.archiveDialogState.hasArchiveDialog());
                return;
            }
            const ackedResult = yield promise;
            if (!ackedResult.cached)
                return;
            return ackedResult.result;
        });
    }
    setupCommunityProjection() {
        if (this.communityProjectionDispose) {
            return;
        }
        this.communityProjectionDispose = createRoot((dispose) => {
            const peers = usePeers();
            const communityDialogs = useCommunityDialogs();
            createEffect(() => {
                const projection = [];
                for (const id of Object.keys(communityDialogs)) {
                    const communityId = id.toChatId();
                    // read unconditionally: this runs in an effect, and short-circuiting past the
                    // peer would drop its subscription
                    const community = peers[communityId.toPeerId(true)];
                    const dialog = communityDialogs[communityId];
                    if (!dialog || !isCollapsedCommunity(community)) {
                        continue;
                    }
                    projection.push({
                        communityId,
                        dialogs: dialog.dialogs
                            .filter((dialog) => {
                            return dialog.migratedTo === undefined;
                        })
                            .map((dialog) => ({
                            peerId: dialog.peerId,
                            folderId: dialog.folder_id,
                            filterIndex: getDialogIndex(dialog, this.indexKey)
                        })),
                        pinned: !!dialog.pFlags.pinned,
                        pinnedOrderIndex: dialog.pinnedOrderIndex,
                        pinnedOrderLength: dialog.pinnedOrderLength,
                        sortDate: dialog.sortDate
                    });
                }
                this.communityProjectionSnapshot = projection;
                void this.scheduleCommunityProjection().catch(noop);
            });
            return dispose;
        });
    }
    getCollapsedCommunityId(peerId) {
        const communityId = getLinkedCommunityId(apiManagerProxy.getPeer(peerId));
        if (!communityId) {
            return;
        }
        const communityDialog = apiManagerProxy.getCommunityDialog(communityId);
        return communityDialog &&
            isCollapsedCommunity(apiManagerProxy.getChat(communityId)) ?
            communityId :
            undefined;
    }
    scheduleCommunityProjection() {
        if (this.communityProjectionDestroyed ||
            !this.sortedList) {
            return Promise.resolve();
        }
        const generation = this.communityProjectionGeneration;
        const canFinish = () => {
            return !this.communityProjectionDestroyed &&
                generation === this.communityProjectionGeneration;
        };
        this.communityProjectionPromise = this.communityProjectionPromise
            .catch(noop)
            .then(() => __awaiter(this, void 0, void 0, function* () {
            if (!canFinish()) {
                return;
            }
            const unblock = this.sortedList.blockAnimation();
            try {
                yield this.applyCommunityProjection(this.communityProjectionSnapshot, canFinish);
            }
            finally {
                unblock();
            }
        }));
        return this.communityProjectionPromise;
    }
    applyCommunityProjection(projection, canFinish) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!canFinish()) {
                return;
            }
            const hasCommunityRows = this.filterId === FOLDER_ID_ALL;
            if (hasCommunityRows) {
                const projectedCommunityIds = new Set(projection.map(({ communityId }) => communityId));
                for (const [communityId, row] of this.communityProjectionRows) {
                    if (projectedCommunityIds.has(communityId)) {
                        continue;
                    }
                    this.sortedList.delete(row, false);
                    row.destroy();
                    this.communityProjectionRows.delete(communityId);
                }
            }
            const hiddenPeerIds = new Set();
            const peerFolderIds = new Map();
            for (const item of projection) {
                if (hasCommunityRows) {
                    let row = this.communityProjectionRows.get(item.communityId);
                    if (!row) {
                        row = this.createCommunityProjectionRow(item.communityId);
                        this.communityProjectionRows.set(item.communityId, row);
                    }
                    if (this.sortedList.has(row)) {
                        yield this.sortedList.update(row, canFinish);
                    }
                    else {
                        yield this.sortedList.add(row, canFinish);
                    }
                    if (!canFinish()) {
                        return;
                    }
                }
                for (const { peerId, folderId, filterIndex } of item.dialogs) {
                    peerFolderIds.set(peerId, folderId);
                    const hiddenInFilter = REAL_FOLDERS.has(this.filterId) ?
                        folderId === this.filterId :
                        filterIndex !== undefined &&
                            !this.filterPinnedPeerIds.has(peerId);
                    if (!hiddenInFilter) {
                        continue;
                    }
                    hiddenPeerIds.add(peerId);
                    if (this.sortedList.has(peerId)) {
                        this.sortedList.delete(peerId, false);
                    }
                }
            }
            for (const peerId of this.projectedPeerIds) {
                if (hiddenPeerIds.has(peerId)) {
                    continue;
                }
                const dialog = yield this.managers.appMessagesManager
                    .getDialogOnly(peerId);
                if (!canFinish()) {
                    return;
                }
                if (dialog &&
                    this.testDialogForFilter(dialog) &&
                    this.canUpdateDialog(dialog) &&
                    !this.sortedList.has(peerId)) {
                    yield this.sortedList.add(peerId, canFinish);
                    if (!canFinish()) {
                        return;
                    }
                }
            }
            const folderCountDelta = REAL_FOLDERS.has(this.filterId) ?
                getCommunityProjectionFolderCountDelta(this.projectedPeerFolderIds, peerFolderIds, this.filterId) :
                0;
            this.projectedPeerIds = hiddenPeerIds;
            this.projectedPeerFolderIds = peerFolderIds;
            // Community rows join the list, their hidden ordinary peers leave it.
            const communityRowsCount = hasCommunityRows ? projection.length : 0;
            this.sortedList.setTotalCountOffset(communityRowsCount - hiddenPeerIds.size, folderCountDelta);
        });
    }
    createCommunityProjectionRow(communityId) {
        let dialogElement;
        return new CustomSortedDialog({
            render: () => {
                var _a;
                dialogElement || (dialogElement = createCommunityDialogListElement(this.appDialogsManager, communityId));
                const element = dialogElement.dom.listEl;
                if (((_a = this.appDialogsManager.forumTab) === null || _a === void 0 ? void 0 : _a.peerId) ===
                    communityId.toPeerId(true)) {
                    element.classList.add('is-forum-open');
                }
                return element;
            },
            destroy: () => dialogElement === null || dialogElement === void 0 ? void 0 : dialogElement.destroy(),
            getIndex: () => {
                const dialog = apiManagerProxy.getCommunityDialog(communityId);
                if (!dialog) {
                    return 0;
                }
                if (!dialog.pFlags.pinned) {
                    return dialog.sortDate * 0x10000;
                }
                const reversePinnedIndex = dialog.pinnedOrderIndex === -1 ?
                    dialog.pinnedOrderLength :
                    dialog.pinnedOrderLength - 1 - dialog.pinnedOrderIndex;
                const pinnedDate = 0x7fff0000 + (reversePinnedIndex & 0xFFFF);
                return pinnedDate * 0x10000;
            }
        });
    }
    getListElement(peerId) {
        var _a;
        const dialogElement = this.getDialogElement(peerId);
        if (dialogElement) {
            return dialogElement.dom.listEl;
        }
        return (_a = this.communityProjectionRows
            .get(peerId.toChatId())) === null || _a === void 0 ? void 0 : _a.getElement();
    }
    /**
     * Удалит неподходящие чаты из списка, но не добавит их(!)
     */
    validateListForFilter() {
        return __awaiter(this, void 0, void 0, function* () {
            this.sortedList.getAllDialogElementsMap().forEach((_, key) => __awaiter(this, void 0, void 0, function* () {
                const dialog = yield rootScope.managers.appMessagesManager.getDialogOnly(key);
                if (!this.testDialogForFilter(dialog)) {
                    if (REAL_FOLDERS.has(this.filterId) &&
                        this.getCollapsedCommunityId(dialog.peerId)) {
                        this.sortedList.delete(dialog.peerId, false);
                    }
                    else {
                        this.deleteDialog(dialog);
                    }
                }
            }));
        });
    }
    updateDialog(dialog) {
        const collapsedCommunityId = this.getCollapsedCommunityId(dialog.peerId);
        if (collapsedCommunityId &&
            (REAL_FOLDERS.has(this.filterId) ||
                !this.filterPinnedPeerIds.has(dialog.peerId))) {
            if (REAL_FOLDERS.has(this.filterId) &&
                this.sortedList.has(dialog.peerId)) {
                this.sortedList.delete(dialog.peerId, false);
            }
            else if (this.getDialogElement(dialog.peerId)) {
                this.deleteDialog(dialog);
            }
            return;
        }
        if (!this.testDialogForFilter(dialog)) {
            if (this.getDialogElement(dialog.peerId)) {
                this.deleteDialog(dialog);
            }
            return;
        }
        return super.updateDialog(dialog);
    }
    setCallStatus(dom, visible) {
        let { callIcon, listEl } = dom;
        if (!callIcon && visible) {
            const { canvas, startAnimation } = dom.callIcon = callIcon = groupCallActiveIcon(listEl.classList.contains('active'));
            canvas.classList.add('dialog-group-call-icon');
            listEl.append(canvas);
            listEl.classList.add('has-group-call-icon');
            startAnimation();
        }
        if (!callIcon) {
            return;
        }
        SetTransition({
            element: dom.callIcon.canvas,
            className: 'is-visible',
            forwards: visible,
            duration: BADGE_TRANSITION_TIME,
            onTransitionEnd: visible ? undefined : () => {
                dom.callIcon.canvas.remove();
                dom.callIcon = undefined;
                listEl.classList.remove('has-group-call-icon');
            },
            useRafs: visible ? 2 : 0
        });
    }
    processDialogForCallStatus(peerId, dom) {
        if (!IS_GROUP_CALL_SUPPORTED) {
            return;
        }
        if (!dom)
            dom = this.getDialogDom(peerId);
        if (!dom)
            return;
        const chat = apiManagerProxy.getChat(peerId.toChatId());
        this.setCallStatus(dom, !!(chat.pFlags.call_active && chat.pFlags.call_not_empty));
    }
    onScrolledBottom() {
        var _a, _b;
        super.onScrolledBottom();
        if (this.hasReachedTheEnd) {
            (_b = (_a = this.appDialogsManager).loadContacts) === null || _b === void 0 ? void 0 : _b.call(_a);
        }
    }
    toggleAvatarUnreadBadges(value, useRafs) {
        if (!value) {
            this.sortedList.getAllDialogElementsMap().forEach((dialogElement) => {
                const { dom } = dialogElement;
                if (!dom.unreadAvatarBadge) {
                    return;
                }
                dialogElement.toggleBadgeByKey('unreadAvatarBadge', false, false, false);
            });
            return;
        }
        const reuseClassNames = ['unread', 'mention'];
        this.sortedList.getAllDialogElementsMap().forEach((dialogElement) => {
            var _a;
            const { dom } = dialogElement;
            const unreadContent = (_a = dom.unreadBadge) === null || _a === void 0 ? void 0 : _a.textContent;
            if (!unreadContent ||
                dom.unreadBadge.classList.contains('backwards') ||
                dom.unreadBadge.classList.contains('dialog-pinned-icon')) {
                return;
            }
            const isUnreadAvatarBadgeMounted = !!dom.unreadAvatarBadge;
            dialogElement.createUnreadAvatarBadge();
            dialogElement.toggleBadgeByKey('unreadAvatarBadge', true, isUnreadAvatarBadgeMounted);
            dom.unreadAvatarBadge.textContent = unreadContent;
            const unreadAvatarBadgeClassList = dom.unreadAvatarBadge.classList;
            const unreadBadgeClassList = dom.unreadBadge.classList;
            reuseClassNames.forEach((className) => {
                unreadAvatarBadgeClassList.toggle(className, unreadBadgeClassList.contains(className));
            });
        });
    }
    getDialogKey(dialog) {
        return dialog.peerId;
    }
    getDialogKeyFromElement(element) {
        return +element.dataset.peerId;
    }
    getDialogFromElement(element) {
        return rootScope.managers.appMessagesManager.getDialogOnly(element.dataset.peerId.toPeerId());
    }
    canUpdateDialog(dialog) {
        if (dialog.migratedTo !== undefined || !this.testDialogForFilter(dialog))
            return false;
        return super.canUpdateDialog(dialog);
    }
    onHasArchiveDialogChanged(hasArchiveDialog) {
        return __awaiter(this, void 0, void 0, function* () {
            if (!this.customPinnedDialog || !this.archiveDialogState)
                return;
            if (hasArchiveDialog) {
                yield this.sortedList.ensurePinned(this.customPinnedDialog);
            }
            else {
                this.sortedList.removePinned(this.customPinnedDialog);
            }
        });
    }
    clear() {
        ++this.communityProjectionGeneration;
        this.communityProjectionPromise = Promise.resolve();
        for (const row of this.communityProjectionRows.values()) {
            row.destroy();
        }
        this.communityProjectionRows.clear();
        this.projectedPeerIds.clear();
        this.projectedPeerFolderIds.clear();
        super.clear();
    }
    destroy() {
        var _a, _b;
        this.communityProjectionDestroyed = true;
        (_a = this.communityProjectionDispose) === null || _a === void 0 ? void 0 : _a.call(this);
        this.communityProjectionDispose = undefined;
        super.destroy();
        (_b = this.archiveDialogState) === null || _b === void 0 ? void 0 : _b.dispose();
    }
}
