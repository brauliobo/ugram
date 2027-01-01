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
import {getPinnedIndexByPosition} from '@appManagers/utils/dialogs/getDialogPinnedIndex';
import ArchiveDialog, { createArchiveDialogState } from '@components/archiveDialog';
import { AutonomousDialogListBase } from '@components/autonomousDialogList/base';
import { BADGE_TRANSITION_TIME, DIALOG_LIST_ROW_HEIGHT } from '@components/autonomousDialogList/constants';
import groupCallActiveIcon from '@components/groupCallActiveIcon';
import Scrollable from '@components/scrollable';
import SetTransition from '@components/singleTransition';
import SortedDialogList, { CustomPinnedDialog, CustomSortedDialog } from '@components/sortedDialogList';
import { createCommunityDialogListElement } from '@components/communities/communityDialog';
import IS_GROUP_CALL_SUPPORTED from '@environment/groupCallSupport';
import noop from '@helpers/noop';
import {communitiesStore} from '@stores/communities';
import {getPeers, peersSource} from '@stores/peers';
import {getChatListUnreadOnly} from '@stores/chatListUnreadOnly';
import backend, {BACKEND_EVENTS} from '@backend';
import {PeerStatusKind} from '@backend/model';
import {FOLDER_ID_ALL, FOLDER_ID_ARCHIVE, REAL_FOLDERS} from '@backend/constants';

function isCollapsedCommunityPeer(peer) {
  return !backend.model.peer.isForbidden(peer) &&
    backend.model.peer.isCommunity(peer) &&
    !backend.model.peer.isLeft(peer) &&
    backend.model.peer.isCollapsedInDialogs(peer);
}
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
        // * while the list shows only unread chats: the folder's chats that have been unread since it was
        // * built, from its counter (`folder_unread`). One read meanwhile stays until the list is built
        // * again - kept here, not by the rows the list holds, which it drops far out of sight
        this.keptPeerIds = undefined;
        this.keptBuild = 0;
        this.filterId = filterId;
        if (filterId === FOLDER_ID_ALL) {
            const COLLAPSED_ARCHIVE_HEIGHT = 32;
            this.customPinnedDialog = new CustomPinnedDialog({
                render: () => {
                    const element = new ArchiveDialog;
                    element.feedProps({
                        state: this.archiveDialogState.state
                    });
                    return element;
                },
                getHeight: () => this.archiveDialogState?.state.getSnapshot().collapsed ? COLLAPSED_ARCHIVE_HEIGHT : undefined
            });
            this.archiveDialogState = createArchiveDialogState({
                onHasArchiveDialogChanged: (hasDialogs) => {
                    this.onHasArchiveDialogChanged(hasDialogs);
                }
            });
        }
        this.needPlaceholderAtFirstTime = true;
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.PEER_TYPINGS, async({peerId, typings}) => {
            if(!this.isActive || !this.sortedList.has(peerId)) {
                return;
            }
            const [dialog, peer] = await Promise.all([
                backend.messages.getDialogOnly(peerId),
                backend.peers.get(peerId)
            ]);
            if (!dialog || backend.model.peer.isForum(peer))
                return;
            if (typings.length) {
                this.setTyping(dialog);
            }
            else {
                this.unsetTyping(dialog);
            }
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.USER_UPDATE, (userId) => {
            if(!this.isActive) {
                return;
            }
            const peerId = userId.toPeerId();
            const dialogElement = this.getDialogElement(peerId);
            if(!dialogElement) {
                return;
            }
            const user = backend.peers.peek(peerId);
            // * the row offers its bot's main mini app only while the bot has one (setUnreadMessages)
            if(
                dialogElement.hasBotMainApp !== undefined &&
                dialogElement.hasBotMainApp !== backend.model.peer.isBotHasMainApp(user)
            ) {
                backend.messages.getDialogOnly(peerId).then((dialog) => {
                    if(dialog) this.appDialogsManager.setUnreadMessagesN({dialog, dialogElement});
                });
            }
            const online = !!(
                user &&
                backend.model.peer.isRegularUser(user) &&
                !backend.model.peer.isSelf(user) &&
                backend.model.peer.statusKind(user) === PeerStatusKind.ONLINE
            );
            this.setOnlineStatus(dialogElement.dom.avatarEl.node, online);
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.CHAT_UPDATE, async(chatId) => {
            if(!this.isActive) {
                return;
            }
            const peerId = chatId.toPeerId(true);
            this.processDialogForCallStatus(peerId);
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.DIALOG_FLUSH, ({ dialog }) => {
            if (!dialog) {
                return;
            }
            if (!this.isActive) {
                this.needsRefreshOnActivate = true;
                return;
            }
            this.updateDialog(dialog);
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.DIALOGS_MULTIUPDATE, async(dialogs) => {
            if(!this.isActive) {
                if(dialogs?.size) {
                    this.needsRefreshOnActivate = true;
                }
                return;
            }
            const resolvedDialogs = [];
            const contactPeerIds = [];
            const topicParentPromises = [];
            for(const [peerId, {dialog, topics}] of dialogs) {
                if(backend.model.dialog.isDialog(dialog)) {
                    resolvedDialogs.push(dialog);
                    contactPeerIds.push(peerId.toPeerId());
                    continue;
                }
                if(topics?.size) {
                    topicParentPromises.push(
                        backend.dialogs.getDialogOnly(peerId).then((parentDialog) => {
                            if(parentDialog) {
                                resolvedDialogs.push(parentDialog);
                                contactPeerIds.push(peerId.toPeerId());
                            }
                        })
                    );
                }
            }
            if(topicParentPromises.length) {
                await Promise.all(topicParentPromises);
            }
            if(!this.isActive) {
                this.needsRefreshOnActivate = true;
                return;
            }
            await this.applyDialogsMultiUpdate(resolvedDialogs);
            const processContact = this.appDialogsManager.processContact;
            if(processContact) {
                for(let i = 0; i < contactPeerIds.length; ++i) {
                    processContact.call(this.appDialogsManager, contactPeerIds[i]);
                }
            }
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.DIALOG_DROP, (dialog) => {
            var _a, _b;
            if (!backend.model.dialog.isDialog(dialog)) {
                return;
            }
            if (!this.isActive) {
                this.needsRefreshOnActivate = true;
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
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.DIALOG_UNREAD, ({ dialog }) => {
            const isTopic = backend.model.dialog.isForumTopic(dialog);
            if (!backend.model.dialog.isDialog(dialog) && !isTopic) {
                return;
            }
            if (!this.isActive) {
                this.needsRefreshOnActivate = true;
                return;
            }
            if (isTopic) {
                const dialogElement = this.getDialogElement(dialog.peerId);
                if (dialogElement) {
                    void backend.dialogs.getDialogOnly(dialog.peerId).then((parentDialog) => {
                        if (parentDialog) {
                            this.appDialogsManager.setLastMessageN({ dialog: parentDialog, dialogElement, setUnread: true });
                        }
                    });
                }
                return;
            }
            this.updateDialog(dialog);
        }));
        // * a chat that turns unread joins a list of unread ones, and one that is read stays in it until
        // * the list is built again - the chat just opened does not slip away from under the pointer.
        // * The counter is updated after the dialog is, so the chat is added from here
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.FOLDER_UNREAD, (folder) => {
            const kept = this.keptPeerIds;
            if(folder.id !== this.filterId || !kept) {
                return;
            }
            const added = [...folder.unreadPeerIds].filter((peerId) => !kept.has(peerId));
            added.forEach((peerId) => kept.add(peerId));
            if(!this.isActive || !added.length) {
                return;
            }
            if(this.communityProjectionSnapshot.length) {
                void this.scheduleCommunityProjection().catch(noop);
            }
            for(const peerId of added) {
                backend.messages.getDialogOnly(peerId).then((dialog) => {
                    if(dialog && this.keptPeerIds === kept) {
                        this.updateDialog(dialog);
                    }
                });
            }
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.DIALOG_NOTIFY_SETTINGS, (dialog) => {
            if (!this.isActive || !backend.model.dialog.isDialog(dialog)) {
                return;
            }
            this.updateDialog(dialog);
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.DIALOG_DRAFT, ({ dialog, drop, peerId }) => {
            var _a, _b;
            if (backend.model.dialog.isForumTopic(dialog)) {
                return;
            }
            if (!this.isActive) {
                this.needsRefreshOnActivate = true;
                return;
            }
            if (drop) {
                this.deleteDialog(dialog);
            }
            else {
                this.updateDialog(dialog);
            }
            (_b = (_a = this.appDialogsManager).processContact) === null || _b === void 0 ? void 0 : _b.call(_a, peerId);
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.FILTER_UPDATE, async(filter) => {
            var _a, _b;
            if (filter.id === this.filterId && !REAL_FOLDERS.has(filter.id)) {
                this.filterPinnedPeerIds = new Set(filter.pinnedPeerIds);
                await this.scheduleCommunityProjection();
                if (!this.isActive) {
                    this.needsRefreshOnActivate = true;
                }
            }
            if (this.isActive && filter.id === this.filterId && !REAL_FOLDERS.has(filter.id)) {
                const dialogs = await backend.dialogs.getCachedDialogs(true);
                await this.validateListForFilter();
                await this.applyDialogsMultiUpdate(dialogs);
                if (this.appDialogsManager.filterId === this.filterId) {
                    (_b = (_a = this.appDialogsManager).fetchChatlistUpdates) === null || _b === void 0 ? void 0 : _b.call(_a);
                }
            }
        }));
        this.listenerSetter.own(backend.events.on(BACKEND_EVENTS.AUTO_DELETE_PERIOD_UPDATE, ({ peerId, period }) => {
            var _a, _b, _c;
            if(!this.isActive) {
                return;
            }
            (_c = (_b = (_a = this.getDialogElement(peerId)) === null || _a === void 0 ? void 0 : _a.dom) === null || _b === void 0 ? void 0 : _b.avatarEl) === null || _c === void 0 ? void 0 : _c.setAutoDeletePeriod(period);
        }));
    }
    get isActive() {
        return this.appDialogsManager.xd === this;
    }
    // * read untracked: the list changes by being built again (`appDialogsManager.setUnreadOnly`),
    // * not by an effect that happened to read it - the archive row's would put it back at once
    get isUnreadOnly() {
        return this.filterId !== FOLDER_ID_ARCHIVE && getChatListUnreadOnly();
    }
    // * the chats the list lets in while it shows only some of the folder's, for stepping between them
    getShownPeerIds() {
        return this.isUnreadOnly ? [...(this.keptPeerIds ?? [])] : undefined;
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
        const indexKey = backend.model.dialog.getIndexKey(filter.localId);
        const sortedDialogList = new SortedDialogList({
            appDialogsManager: this.appDialogsManager,
            log: this.log,
            scrollable: scrollable,
            indexKey,
            filterId,
            requestItemForIdx: this.requestItemForIdx,
            onListShrinked: this.onListShrinked,
            itemSize: DIALOG_LIST_ROW_HEIGHT,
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
        if (!REAL_FOLDERS.has(this.filterId) ? backend.model.dialog.getIndex(dialog, this.indexKey) === undefined : this.filterId !== backend.model.dialog.folderId(dialog)) {
            return false;
        }
        return !this.isUnreadOnly || !!this.keptPeerIds?.has(dialog.peerId);
    }
    async dialogsFetcher(offsetIndex, limit) {
        if(!this.isUnreadOnly) {
            return super.dialogsFetcher(offsetIndex, limit);
        }
        const build = this.keptBuild;
        const result = await backend.dialogs.getUnreadDialogs({
            filterId: this.filterId,
            offsetIndex,
            limit,
            skipMigrated: this.skipMigrated,
            keepPeerIds: this.keptPeerIds && [...this.keptPeerIds]
        });
        if(build === this.keptBuild) {
            const kept = this.keptPeerIds ??= new Set();
            result.unreadPeerIds.forEach((peerId) => kept.add(peerId));
        }
        return result;
    }
    async loadDialogsInner({offsetIndex, canFinish}) {
        const isFirstLoad = !offsetIndex;
        const unblock = isFirstLoad ? this.sortedList.blockAnimation() : noop;
        try {
            void Promise.resolve(this.ensureArchiveDialogHydrated()).catch(noop);
            const result = await super.loadDialogsInner({
                offsetIndex,
                removePlaceholder: true,
                canFinish
            });
            void Promise.resolve(this.scheduleCommunityProjection()).catch(noop);
            this.placeholder?.detach(this.sortedList.itemsLength());
            return Object.assign(Object.assign({}, result), {totalCount: this.sortedList.itemsLength()});
        } finally {
            unblock();
        }
    }
    async ensureArchiveDialogHydrated() {
        if(!this.archiveDialogState)
            return;
        const promise = this.archiveDialogState.state.ensureHydrated();
        if(!promise) {
            await this.onHasArchiveDialogChanged(this.archiveDialogState.hasArchiveDialog());
            return;
        }
        const ackedResult = await promise;
        await this.onHasArchiveDialogChanged(this.archiveDialogState.hasArchiveDialog());
        if(!ackedResult?.cached)
            return;
        return ackedResult.result;
    }
    setupCommunityProjection() {
        if(this.communityProjectionDispose) {
            return;
        }
        const isCommunityPeer = (peer) => backend.model.peer.isCommunity(peer);
        const areProjectionsEqual = (prev, next) => {
            if(prev.length !== next.length) return false;
            for(let i = 0; i < prev.length; ++i) {
                const a = prev[i];
                const b = next[i];
                if(
                    a.communityId !== b.communityId ||
                    a.pinned !== b.pinned ||
                    a.pinnedOrderIndex !== b.pinnedOrderIndex ||
                    a.pinnedOrderLength !== b.pinnedOrderLength ||
                    a.sortDate !== b.sortDate ||
                    a.dialogs.length !== b.dialogs.length
                ) {
                    return false;
                }
                for(let j = 0; j < a.dialogs.length; ++j) {
                    const ad = a.dialogs[j];
                    const bd = b.dialogs[j];
                    if(
                        ad.peerId !== bd.peerId ||
                        ad.folderId !== bd.folderId ||
                        ad.filterIndex !== bd.filterIndex
                    ) {
                        return false;
                    }
                }
            }
            return true;
        };
        const isPeerChangeRelevant = (peerSnapshot) => {
            const change = peerSnapshot?.change;
            if(!change) return true;
            const changedKeys = change.peerId !== undefined ?
                [String(change.peerId)] :
                (Array.isArray(change.peerIds) ? change.peerIds.map(String) : undefined);
            if(!changedKeys) return true;
            const peers = getPeers();
            const communityDialogs = communitiesStore.getCommunityDialogs();
            const trackedCommunityPeerIds = new Set();
            const trackedDialogPeerIds = new Set();
            for(const id of Object.keys(communityDialogs)) {
                const communityId = id.toChatId();
                trackedCommunityPeerIds.add(String(communityId.toPeerId(true)));
                const dialog = communityDialogs[communityId];
                if(dialog?.dialogs) {
                    for(const child of dialog.dialogs) {
                        trackedDialogPeerIds.add(String(child.peerId));
                    }
                }
            }
            for(const item of this.communityProjectionSnapshot) {
                trackedCommunityPeerIds.add(String(item.communityId.toPeerId(true)));
            }
            return changedKeys.some((key) => {
                const peer = peers[key];
                if(isCommunityPeer(peer) || backend.model.peer.linkedCommunityId(peer) !== undefined) {
                    return true;
                }
                if(trackedCommunityPeerIds.has(key) || trackedDialogPeerIds.has(key)) {
                    return true;
                }
                const numericKey = Number(key);
                return this.projectedPeerIds.has(numericKey) || this.projectedPeerFolderIds.has(numericKey);
            });
        };
        const rebuild = () => {
            const communityDialogs = communitiesStore.getCommunityDialogs();
            const communityIds = Object.keys(communityDialogs);
            if(
                !communityIds.length &&
                !this.communityProjectionSnapshot.length &&
                !this.projectedPeerIds.size &&
                !this.communityProjectionRows.size
            ) {
                return;
            }
            const peers = getPeers();
            const projection = [];
            for(const id of communityIds) {
                const communityId = id.toChatId();
                const community = peers[communityId.toPeerId(true)];
                const dialog = communityDialogs[communityId];
                if(!dialog || !isCollapsedCommunityPeer(community)) continue;
                projection.push({
                    communityId,
                    dialogs: dialog.dialogs
                        .filter((dialog) => dialog.migratedTo === undefined)
                        .map((dialog) => ({
                            peerId: dialog.peerId,
                            folderId: backend.model.dialog.folderId(dialog),
                            filterIndex: backend.model.dialog.getIndex(dialog, this.indexKey)
                        })),
                    pinned: backend.model.dialog.isPinned(dialog),
                    pinnedOrderIndex: dialog.pinnedOrderIndex,
                    pinnedOrderLength: dialog.pinnedOrderLength,
                    sortDate: dialog.sortDate
                });
            }
            if(
                !projection.length &&
                !this.communityProjectionSnapshot.length &&
                !this.projectedPeerIds.size &&
                !this.communityProjectionRows.size
            ) {
                return;
            }
            if(areProjectionsEqual(this.communityProjectionSnapshot, projection)) {
                return;
            }
            this.communityProjectionSnapshot = projection;
            void this.scheduleCommunityProjection().catch(noop);
        };
        const unsubscribePeers = peersSource.subscribe((peerSnapshot) => {
            if(!isPeerChangeRelevant(peerSnapshot)) return;
            rebuild();
        });
        const unsubscribeCommunities = communitiesStore.subscribe(rebuild);
        rebuild();
        this.communityProjectionDispose = () => {
            unsubscribePeers();
            unsubscribeCommunities();
        };
    }
    getCollapsedCommunityId(peerId) {
        const communityId = backend.model.peer.linkedCommunityId(backend.peers.peek(peerId));
        if (!communityId) {
            return;
        }
        const communityDialog = backend.communities.peekCommunityDialog(communityId);
        return communityDialog &&
            isCollapsedCommunityPeer(backend.chats.peekChat(communityId)) ?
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
            .then(async() => {
            if (!canFinish()) {
                return;
            }
            const unblock = this.sortedList.blockAnimation();
            try {
                await this.applyCommunityProjection(this.communityProjectionSnapshot, canFinish);
            }
            finally {
                unblock();
            }
        });
        return this.communityProjectionPromise;
    }
    async applyCommunityProjection(projection, canFinish) {
        if (!canFinish()) {
            return;
        }
        const isUnreadOnly = this.isUnreadOnly;
        const hasCommunityRows = this.filterId === FOLDER_ID_ALL;
        const isInFolder = ({folderId, filterIndex}) => {
            return REAL_FOLDERS.has(this.filterId) ? folderId === this.filterId : filterIndex !== undefined;
        };
        // * among unread chats only, a community is shown while one of its chats in the folder has been
        // * unread since the list was built, like a chat
        const rowCommunityIds = new Set(
            projection.filter((item) => {
                return !isUnreadOnly || item.dialogs.some((dialog) => isInFolder(dialog) && this.keptPeerIds?.has(dialog.peerId));
            }).map(({communityId}) => communityId)
        );
        if(hasCommunityRows) {
            for(const [communityId, row] of this.communityProjectionRows) {
                if(rowCommunityIds.has(communityId)) {
                    continue;
                }
                this.sortedList.delete(row, false);
                row.destroy();
                this.communityProjectionRows.delete(communityId);
            }
        }
        const hiddenPeerIds = new Set();
        const peerFolderIds = new Map();
        for(const item of projection) {
            if(hasCommunityRows && rowCommunityIds.has(item.communityId)) {
                let row = this.communityProjectionRows.get(item.communityId);
                if(!row) {
                    row = this.createCommunityProjectionRow(item.communityId);
                    this.communityProjectionRows.set(item.communityId, row);
                }
                if(this.sortedList.has(row)) {
                    await this.sortedList.update(row, canFinish);
                }
                else {
                    await this.sortedList.add(row, canFinish);
                }
                if(!canFinish()) {
                    return;
                }
            }
            for(const dialog of item.dialogs) {
                const {peerId, folderId} = dialog;
                peerFolderIds.set(peerId, folderId);
                const hiddenInFilter = isInFolder(dialog) &&
                    (REAL_FOLDERS.has(this.filterId) || !this.filterPinnedPeerIds.has(peerId));
                if(!hiddenInFilter) {
                    continue;
                }
                hiddenPeerIds.add(peerId);
                if(this.sortedList.has(peerId)) {
                    this.sortedList.delete(peerId, false);
                }
            }
        }
        for(const peerId of this.projectedPeerIds) {
            if(hiddenPeerIds.has(peerId)) {
                continue;
            }
            const dialog = await backend.messages.getDialogOnly(peerId);
            if(!canFinish()) {
                return;
            }
            if(dialog &&
                this.testDialogForFilter(dialog) &&
                this.canUpdateDialog(dialog) &&
                !this.sortedList.has(peerId)) {
                await this.sortedList.add(peerId, canFinish);
                if(!canFinish()) {
                    return;
                }
            }
        }
        // * among unread chats only, the count is of the chats kept (`keptPeerIds`): a chat that was
        // * never unread moving between folders shifts nothing in it
        const folderCountDelta = REAL_FOLDERS.has(this.filterId) && !isUnreadOnly ?
            getCommunityProjectionFolderCountDelta(this.projectedPeerFolderIds, peerFolderIds, this.filterId) :
            0;
        this.projectedPeerIds = hiddenPeerIds;
        this.projectedPeerFolderIds = peerFolderIds;
        // Community rows join the list, their hidden ordinary peers leave it.
        const communityRowsCount = hasCommunityRows ? rowCommunityIds.size : 0;
        let hiddenCount = hiddenPeerIds.size;
        if(isUnreadOnly) {
            hiddenCount = 0;
            for(const peerId of hiddenPeerIds) {
                if(this.keptPeerIds?.has(peerId)) {
                    ++hiddenCount;
                }
            }
        }
        this.sortedList.setTotalCountOffset(communityRowsCount - hiddenCount, folderCountDelta);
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
                const dialog = backend.communities.peekCommunityDialog(communityId);
                if (!dialog) {
                    return 0;
                }
                if (!backend.model.dialog.isPinned(dialog)) {
                    return dialog.sortDate * 0x10000;
                }
                return getPinnedIndexByPosition(dialog.pinnedOrderIndex >= 0 ? dialog.pinnedOrderIndex : 0);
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
    shouldKeepDialogOrRemove(dialog) {
        const collapsedCommunityId = this.getCollapsedCommunityId(dialog.peerId);
        if(collapsedCommunityId &&
            (REAL_FOLDERS.has(this.filterId) || !this.filterPinnedPeerIds.has(dialog.peerId))) {
            if(REAL_FOLDERS.has(this.filterId) && this.sortedList.has(dialog.peerId)) {
                this.sortedList.delete(dialog.peerId, false);
            } else if(this.getDialogElement(dialog.peerId)) {
                this.deleteDialog(dialog);
            }
            return false;
        }
        if(!this.testDialogForFilter(dialog)) {
            if(this.getDialogElement(dialog.peerId)) {
                this.deleteDialog(dialog);
            }
            return false;
        }
        return true;
    }
    async applyDialogsMultiUpdate(dialogs) {
        if(!dialogs?.length || !this.sortedList) {
            return;
        }
        const sortedItems = this.sortedList.getSortedItems();
        if(!this.loadedDialogsAtLeastOnce && !sortedItems.length) {
            this.needsRefreshOnActivate = true;
            return;
        }
        if(dialogs.length === 1) {
            this.updateDialog(dialogs[0]);
            return;
        }
        const indexUpdates = [];
        const dialogsToAdd = [];
        const bottomIndex = sortedItems.length ? sortedItems[sortedItems.length - 1].index : undefined;
        for(let i = 0; i < dialogs.length; ++i) {
            const dialog = dialogs[i];
            if(!dialog || !this.shouldKeepDialogOrRemove(dialog)) {
                continue;
            }
            const key = this.getDialogKey(dialog);
            const dialogIndex = backend.model.dialog.getIndex(dialog, this.indexKey);
            const canInclude = dialog.migratedTo === undefined &&
                (bottomIndex === undefined || dialogIndex >= bottomIndex || this.hasReachedTheEnd);
            if(!canInclude) {
                if(this.sortedList.has(key)) {
                    this.deleteDialog(dialog);
                }
                continue;
            }
            if(!this.sortedList.has(key)) {
                dialogsToAdd.push(dialog);
                continue;
            }
            const dialogElement = this.getDialogElement(key);
            if(dialogElement) {
                this.appDialogsManager.setLastMessageN({
                    dialog,
                    dialogElement,
                    setUnread: true
                });
            }
            if(dialogIndex !== undefined) {
                indexUpdates.push([key, dialogIndex]);
            }
        }
        if(indexUpdates.length) {
            this.sortedList.updateItems(indexUpdates);
        }
        if(dialogsToAdd.length) {
            dialogsToAdd.sort((a, b) => (backend.model.dialog.getIndex(b, this.indexKey) || 0) - (backend.model.dialog.getIndex(a, this.indexKey) || 0));
            await this.addDialogsToSortedList(dialogsToAdd, {
                canFinish: () => !!this.sortedList && this.isActive
            });
        }
    }
    /**
     * Удалит неподходящие чаты из списка, но не добавит их(!)
     */
    async validateListForFilter() {
        const keys = [...this.sortedList.getAllDialogElementsMap().keys()];
        await Promise.all(keys.map(async(key) => {
            const dialog = await backend.messages.getDialogOnly(key);
            if(!dialog || !this.testDialogForFilter(dialog)) {
                if(REAL_FOLDERS.has(this.filterId) &&
                    this.getCollapsedCommunityId(dialog ? dialog.peerId : key)) {
                    this.sortedList.delete(dialog ? dialog.peerId : key, false);
                } else if(dialog) {
                    this.deleteDialog(dialog);
                } else {
                    this.deleteDialogByKey(key);
                }
            }
        }));
    }
    updateDialog(dialog) {
        if(!this.shouldKeepDialogOrRemove(dialog)) {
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
        const chat = backend.chats.peekChat(peerId.toChatId());
        this.setCallStatus(dom, backend.model.peer.hasCallActive(chat) && backend.model.peer.hasCallNotEmpty(chat));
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
        return backend.messages.getDialogOnly(element.dataset.peerId.toPeerId());
    }
    canAddFetchedDialog(dialog) {
        if(!dialog || dialog.migratedTo !== undefined || !this.testDialogForFilter(dialog)) {
            return false;
        }
        const collapsedCommunityId = this.getCollapsedCommunityId(dialog.peerId);
        if(collapsedCommunityId && (REAL_FOLDERS.has(this.filterId) || !this.filterPinnedPeerIds.has(dialog.peerId))) {
            return false;
        }
        return true;
    }
    canUpdateDialog(dialog) {
        if (dialog.migratedTo !== undefined || !this.testDialogForFilter(dialog))
            return false;
        return super.canUpdateDialog(dialog);
    }
    async onHasArchiveDialogChanged(hasArchiveDialog) {
        if(!this.customPinnedDialog || !this.archiveDialogState)
            return;
        const version = this.archiveDialogVisibilityVersion = (this.archiveDialogVisibilityVersion || 0) + 1;
        const shouldShow = Boolean(hasArchiveDialog && this.archiveDialogState.hasArchiveDialog() && !this.isUnreadOnly);
        // * the archive is no chat of its own, and its unread ones are not this list's
        if(shouldShow) {
            await this.sortedList.ensurePinned(this.customPinnedDialog);
            if(this.archiveDialogVisibilityVersion !== version || !this.archiveDialogState.hasArchiveDialog() || this.isUnreadOnly) {
                this.sortedList.removePinned(this.customPinnedDialog);
            }
        }
        else {
            this.sortedList.removePinned(this.customPinnedDialog);
        }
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
        this.keptPeerIds = undefined;
        ++this.keptBuild;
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
