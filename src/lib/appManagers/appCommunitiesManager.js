import deepEqual from '@helpers/object/deepEqual';
import makeError from '@helpers/makeError';
import applyMixins from '@helpers/applyMixins';
import {AppManager} from '@appManagers/manager';
import {FOLDER_ID_ALL} from '@appManagers/constants';
import isCommunityChat from '@appManagers/utils/communities/isCommunity';
import MTProtoMessagePort from '@lib/mainWorker/mainMessagePort';
import CoalescedRefresh from '@appManagers/utils/coalescedRefresh';
import {CommunitiesLinkedPeersMixin} from '@appManagers/communities/linkedPeers';
import {CommunitiesDialogsAndPinningMixin} from '@appManagers/communities/dialogsAndPinning';
import {CommunitiesPeerLinkRequestsMixin} from '@appManagers/communities/peerLinkRequests';
import {CommunitiesParticipantsAndAdminMixin} from '@appManagers/communities/participantsAndAdmin';

const COMMUNITY_EDIT_PERMISSIONS = [
  'change_info',
  'manage_linked_peers',
  'ban_users',
  'add_admins'
];
export class AppCommunitiesManager extends AppManager {
    constructor() {
        super(...arguments);
        this.linkedPeerIds = new Map();
        this.communityDialogs = {};
        this.communityNotifyOverrides = new Map();
        this.computedDialogs = {};
        this.mirroredCommunityDialogs = {};
        this.joinedCommunityIds = null;
        this.joinedCommunitiesAuthoritative = false;
        this.evictedCommunityIds = new Set();
        this.peerLinkRequests = new Map();
        this.peerLinkRequestsGeneration = new Map();
        this.communityMutationQueues = new Map();
        this.communityDataGeneration = new Map();
        this.dataGenerationCounter = 0;
        this.dataGenerationFloor = 0;
        this.joinedCommunitiesGeneration = 0;
        this.linkedPeersBatchDepth = 0;
        this.pendingLinkedCommunities = new Set();
        this.pendingCommunityDialogRecomputes = new Set();
        this.scheduledCommunityDialogRecomputes = new Set();
        this.managersReady = false;
        this.joinedCommunitiesRefresh = new CoalescedRefresh();
        this.communityFullRefresh = new CoalescedRefresh();
        this.kickedCountMutations = new Map();
        this.clear = () => {
            this.invalidateAllCommunityData();
            ++this.joinedCommunitiesGeneration;
            for (const communityId of this.linkedPeerIds.keys()) {
                this.peersStorage.requestPeersForKey([], this.getLinkedPeersStorageKey(communityId));
            }
            this.peersStorage.requestPeersForKey([], 'community');
            this.appProfileManager.clearCachedCommunityFulls();
            this.linkedPeerIds = new Map();
            this.communityDialogs = {};
            this.communityNotifyOverrides = new Map();
            this.computedDialogs = {};
            this.mirroredCommunityDialogs = {};
            this.joinedCommunityIds = null;
            this.joinedCommunitiesAuthoritative = false;
            this.evictedCommunityIds = new Set();
            this.peerLinkRequests = new Map();
            this.peerLinkRequestsGeneration = new Map();
            this.communityMutationQueues = new Map();
            this.linkedPeersBatchDepth = 0;
            this.pendingLinkedCommunities = new Set();
            this.pendingCommunityDialogRecomputes = new Set();
            this.scheduledCommunityDialogRecomputes = new Set();
            this.joinedCommunitiesRefresh.clear();
            this.communityFullRefresh.clear();
            this.kickedCountMutations = new Map();
            this.mirrorAllCommunityState();
        };
        this.onManagersReady = () => {
            this.managersReady = true;
            for (const communityId in this.communityDialogs) {
                const dialog = this.communityDialogs[communityId];
                this.appNotificationsManager.savePeerSettings({
                    communityId: dialog.community_id,
                    settings: dialog.notify_settings
                });
            }
            this.recomputeAllCommunityDialogs();
            this.refreshJoinedCommunities();
        };
        this.recomputeAllCommunityDialogs = () => {
            const communityIds = new Set([
                ...Object.keys(this.communityDialogs).map((communityId) => communityId.toChatId()),
                ...Object.keys(this.computedDialogs).map((communityId) => communityId.toChatId()),
                ...(this.joinedCommunityIds || []),
                ...this.pendingCommunityDialogRecomputes
            ]);
            for (const communityId of communityIds) {
                this.recomputeCommunityDialog(communityId);
            }
        };
        this.onUpdateChannel = (update) => {
            const communityId = update.channel_id.toChatId();
            if (this.isCommunity(communityId)) {
                this.refreshJoinedCommunities(true);
                this.refreshCommunityFull(communityId, true);
            }
        };
        this.onUpdateChannelParticipant = (update) => {
            const communityId = update.channel_id.toChatId();
            if (this.isCommunity(communityId) &&
                this.isCommunityMembershipCurrent(communityId)) {
                this.refreshCommunityFull(communityId, true);
            }
        };
        this.onUpdateChatDefaultBannedRights = (update) => {
            const communityId = this.appPeersManager.getPeerId(update.peer).toChatId();
            const community = this.appChatsManager.getChat(communityId);
            if ((community === null || community === void 0 ? void 0 : community._) !== 'community') {
                return;
            }
            this.appChatsManager.saveApiChat(Object.assign(Object.assign({}, community), { default_banned_rights: update.default_banned_rights }), true);
        };
    }
    after() {
        this.clear();
        this.apiUpdatesManager.addMultipleEventsListeners({
            updateChannel: this.onUpdateChannel,
            updateChannelParticipant: this.onUpdateChannelParticipant,
            updateChatDefaultBannedRights: this.onUpdateChatDefaultBannedRights
        });
        this.rootScope.addEventListener('dialogs_multiupdate', (dialogs) => {
            for (const peerId of dialogs.keys()) {
                this.recomputeCommunityDialogByPeer(peerId);
            }
        });
        this.rootScope.addEventListener('dialog_unread', ({ peerId }) => {
            this.recomputeCommunityDialogByPeer(peerId);
        });
        this.rootScope.addEventListener('dialog_drop', (dialog) => {
            this.recomputeCommunityDialogByPeer(dialog.peerId);
        });
        this.rootScope.addEventListener('dialog_draft', ({ peerId }) => {
            this.recomputeCommunityDialogByPeer(peerId);
        });
        this.rootScope.addEventListener('dialog_notify_settings', (dialog) => {
            this.recomputeCommunityDialogByPeer(dialog.peerId);
        });
        this.rootScope.addEventListener('chat_toggle_forum', ({ chatId }) => {
            this.recomputeCommunityDialogByPeer(chatId.toPeerId(true));
        });
        this.rootScope.addEventListener('history_append', ({ message }) => {
            this.processCommunityServiceMessage(message);
            this.recomputeCommunityDialogByPeer(message.peerId);
        });
        this.rootScope.addEventListener('history_update', ({ message }) => {
            this.processCommunityServiceMessage(message);
            this.recomputeCommunityDialogByPeer(message.peerId);
        });
        this.rootScope.addEventListener('history_multiappend', (message) => {
            this.processCommunityServiceMessage(message);
            this.recomputeCommunityDialogByPeer(message.peerId);
        });
        this.rootScope.addEventListener('state_cleared', this.clear);
        this.rootScope.addEventListener('state_synchronized', () => {
            this.restorePersistentState().then((restored) => {
                if (restored) {
                    this.refreshJoinedCommunities();
                }
            });
        });
        this.rootScope.addEventListener('user_auth', () => {
            this.refreshJoinedCommunities();
        });
        this.rootScope.addEventListener('managers_ready', this.onManagersReady);
        return this.restorePersistentState();
    }
    restorePersistentState() {
        const generationFloor = this.dataGenerationFloor;
        return this.appStateManager.getState().then((state) => {
            var _a, _b;
            if (generationFloor !== this.dataGenerationFloor) {
                return false;
            }
            this.communityDialogs = Object.assign({}, state.communityDialogs);
            this.joinedCommunityIds = (_b = (_a = state.joinedCommunityIds) === null || _a === void 0 ? void 0 : _a.map((communityId) => communityId.toChatId())) !== null && _b !== void 0 ? _b : null;
            this.joinedCommunitiesAuthoritative = false;
            this.rebuildLinkedPeerIdsFromCache();
            this.syncNeededCommunities();
            this.recomputeAllCommunityDialogs();
            return true;
        });
    }
    refreshJoinedCommunities(rerunIfPending = false) {
        if (!this.managersReady ||
            !this.rootScope.myId) {
            return;
        }
        return this.joinedCommunitiesRefresh.run(undefined, () => Promise.resolve(this.getJoinedCommunities(true)).then(() => undefined), rerunIfPending);
    }
    refreshCommunityFull(communityId, rerunIfPending = false) {
        communityId = communityId.toChatId();
        const community = this.appChatsManager.getChat(communityId);
        if (!this.managersReady ||
            !this.rootScope.myId ||
            !this.isCommunityMembershipCurrent(communityId) ||
            (community === null || community === void 0 ? void 0 : community._) !== 'community' ||
            community.pFlags.left) {
            return;
        }
        return this.communityFullRefresh.run(communityId, () => {
            const generation = this.getCommunityDataGeneration(communityId);
            return Promise.resolve(this.appProfileManager.getChatFull(communityId, true)).then(() => undefined).catch((error) => {
                const fullCommunity = this.appProfileManager.getCachedFullChat(communityId);
                if (this.isCommunityDataCurrent(communityId, generation) &&
                    (fullCommunity === null || fullCommunity === void 0 ? void 0 : fullCommunity._) === 'communityFull') {
                    this.appProfileManager.expireCachedFullChat(communityId);
                }
                throw error;
            });
        }, rerunIfPending);
    }
    mirrorCommunityDialog(communityId) {
        communityId = communityId.toChatId();
        const dialog = this.computedDialogs[communityId];
        const value = dialog === undefined ? undefined : structuredClone(dialog);
        if (deepEqual(this.mirroredCommunityDialogs[communityId], value)) {
            return;
        }
        if (value === undefined) {
            delete this.mirroredCommunityDialogs[communityId];
        }
        else {
            this.mirroredCommunityDialogs[communityId] = value;
        }
        MTProtoMessagePort.getInstance().invokeVoid('mirror', {
            name: 'communityDialogs',
            key: '' + communityId,
            value,
            accountNumber: this.getAccountNumber()
        });
    }
    mirrorCommunityPeerLinkRequests(communityId) {
        communityId = communityId.toChatId();
        const state = this.peerLinkRequests.get(communityId);
        MTProtoMessagePort.getInstance().invokeVoid('mirror', {
            name: 'communityPeerLinkRequests',
            key: '' + communityId,
            value: state === undefined ? undefined : structuredClone(state),
            accountNumber: this.getAccountNumber()
        });
    }
    mirrorAllCommunityState() {
        const port = MTProtoMessagePort.getInstance();
        const accountNumber = this.getAccountNumber();
        const communityDialogs = this.getCommunityDialogsMirror();
        port.invokeVoid('mirror', {
            name: 'communityDialogs',
            value: communityDialogs,
            accountNumber
        });
        this.mirroredCommunityDialogs = communityDialogs;
        port.invokeVoid('mirror', {
            name: 'communityPeerLinkRequests',
            value: this.getCommunityPeerLinkRequestsMirror(),
            accountNumber
        });
    }
    getCommunityDialogsMirror() {
        return structuredClone(this.computedDialogs);
    }
    getCommunityPeerLinkRequestsMirror() {
        return structuredClone(Object.fromEntries(this.peerLinkRequests));
    }
    isCommunity(communityId) {
        var _a, _b;
        communityId = communityId.toChatId();
        return this.appChatsManager.isCommunity(communityId) ||
            !!this.communityDialogs[communityId] ||
            ((_a = this.appProfileManager.getCachedFullChat(communityId)) === null || _a === void 0 ? void 0 : _a._) === 'communityFull' ||
            !!((_b = this.joinedCommunityIds) === null || _b === void 0 ? void 0 : _b.includes(communityId));
    }
    hasRights(communityId, permission) {
        if (!this.isCommunityMembershipCurrent(communityId)) {
            return false;
        }
        return this.appChatsManager.hasRights(communityId, permission);
    }
    canEditCommunity(communityId) {
        if (!this.isCommunityMembershipCurrent(communityId)) {
            return false;
        }
        return COMMUNITY_EDIT_PERMISSIONS.some((permission) => {
            return this.appChatsManager.hasRights(communityId, permission);
        });
    }
    canManageLinkedPeers(communityId) {
        return this.hasRights(communityId, 'manage_linked_peers');
    }
    canSuggestPeers(communityId) {
        var _a;
        if (!this.isCommunityMembershipCurrent(communityId)) {
            return false;
        }
        const community = this.appChatsManager.getChat(communityId);
        return (community === null || community === void 0 ? void 0 : community._) === 'community' &&
            !community.pFlags.left &&
            (this.canManageLinkedPeers(communityId) ||
                !((_a = community.default_banned_rights) === null || _a === void 0 ? void 0 : _a.pFlags.manage_linked_peers));
    }
    getTrackedCommunityIds() {
        const communityIds = new Set();
        const addObjectKeys = (value) => {
            for (const communityId of Object.keys(value)) {
                communityIds.add(communityId.toChatId());
            }
        };
        addObjectKeys(this.communityDialogs);
        addObjectKeys(this.computedDialogs);
        for (const fullChat of Object.values(this.appProfileManager.getCachedFullChats())) {
            if (fullChat._ === 'communityFull') {
                communityIds.add(fullChat.id.toChatId());
            }
        }
        for (const communityId of this.linkedPeerIds.keys()) {
            communityIds.add(communityId.toChatId());
        }
        for (const communityId of this.peerLinkRequests.keys()) {
            communityIds.add(communityId.toChatId());
        }
        for (const community of Object.values(this.appChatsManager.getChats()).filter(isCommunityChat)) {
            communityIds.add(community.id.toChatId());
        }
        return communityIds;
    }
    saveJoinedCommunityIds(communityIds, previousCommunityIds = this.joinedCommunityIds) {
        const previousIds = new Set(previousCommunityIds || []);
        if (this.joinedCommunitiesAuthoritative) {
            for (const communityId of this.getTrackedCommunityIds()) {
                previousIds.add(communityId);
            }
        }
        const nextCommunityIds = [...new Set(communityIds.map((communityId) => communityId.toChatId()))];
        for (const communityId of nextCommunityIds) {
            this.evictedCommunityIds.delete(communityId);
        }
        this.joinedCommunityIds = nextCommunityIds;
        this.appStateManager.pushToState('joinedCommunityIds', this.joinedCommunityIds);
        const nextCommunityIdsSet = new Set(nextCommunityIds);
        for (const communityId of previousIds) {
            if (!nextCommunityIdsSet.has(communityId)) {
                this.teardownCommunityState(communityId);
            }
        }
        this.syncNeededCommunities();
        this.recomputeAllCommunityDialogs();
    }
    noteObservedJoinedCommunity(communityId) {
        communityId = communityId.toChatId();
        if (this.evictedCommunityIds.has(communityId)) {
            return;
        }
        const refreshPending = this.joinedCommunitiesRefresh.isPending(undefined);
        if (this.joinedCommunityIds === null) {
            if (refreshPending) {
                this.invalidateJoinedCommunitiesFetch();
            }
            this.refreshJoinedCommunities(refreshPending);
            return;
        }
        if (this.joinedCommunityIds.includes(communityId)) {
            return;
        }
        const previousCommunityIds = this.joinedCommunityIds.slice();
        this.invalidateJoinedCommunitiesFetch();
        this.saveJoinedCommunityIds([...previousCommunityIds, communityId], previousCommunityIds);
        this.refreshJoinedCommunities(refreshPending);
    }
    invalidateJoinedCommunitiesFetch() {
        return ++this.joinedCommunitiesGeneration;
    }
    // Generations come from one monotonic counter, so a single number identifies
    // "the state this Community was in when the request started". A full reset
    // raises `dataGenerationFloor` instead of walking every entry — the floor is
    // what covers Communities that never had a generation of their own, whose
    // captured `0` would otherwise keep matching after the reset.
    getCommunityDataGeneration(communityId) {
        return Math.max(this.communityDataGeneration.get(communityId.toChatId()) || 0, this.dataGenerationFloor);
    }
    invalidateCommunityData(communityId) {
        const generation = ++this.dataGenerationCounter;
        this.communityDataGeneration.set(communityId.toChatId(), generation);
        return generation;
    }
    invalidateAllCommunityData() {
        this.dataGenerationFloor = ++this.dataGenerationCounter;
        this.communityDataGeneration = new Map();
    }
    isCommunityDataCurrent(communityId, generation) {
        communityId = communityId.toChatId();
        const community = this.appChatsManager.getChat(communityId);
        return this.isCommunityDataGenerationCurrent(communityId, generation) &&
            this.isCommunityMembershipCurrent(communityId) &&
            (community === null || community === void 0 ? void 0 : community._) === 'community' &&
            !community.pFlags.left;
    }
    isCommunityDataGenerationCurrent(communityId, generation) {
        return generation === this.getCommunityDataGeneration(communityId.toChatId());
    }
    isCommunityMembershipCurrent(communityId) {
        var _a;
        communityId = communityId.toChatId();
        return !this.evictedCommunityIds.has(communityId) &&
            (!this.joinedCommunitiesAuthoritative ||
                !!((_a = this.joinedCommunityIds) === null || _a === void 0 ? void 0 : _a.includes(communityId)));
    }
    captureFullCommunityRequest(communityId) {
        communityId = communityId.toChatId();
        return {
            communityId,
            generation: this.getCommunityDataGeneration(communityId)
        };
    }
    isFullCommunityRequestCurrent(state) {
        return this.isCommunityDataCurrent(state.communityId, state.generation);
    }
    assertCommunityDataCurrent(communityId) {
        communityId = communityId.toChatId();
        const generation = this.getCommunityDataGeneration(communityId);
        if (!this.isCommunityDataCurrent(communityId, generation)) {
            throw makeError('CHANNEL_INVALID');
        }
        return { communityId, generation };
    }
    getCachedJoinedCommunities() {
        if (this.joinedCommunityIds === null) {
            return null;
        }
        const communities = this.joinedCommunityIds
            .map((communityId) => this.appChatsManager.getChat(communityId))
            .filter(isCommunityChat);
        return communities.length === this.joinedCommunityIds.length ? communities : null;
    }
    getJoinedCommunities(overwrite = false) {
        if (!this.rootScope.myId) {
            return Promise.resolve([]);
        }
        const cached = this.getCachedJoinedCommunities();
        if (cached && !overwrite) {
            return Promise.resolve(cached);
        }
        const generation = this.joinedCommunitiesGeneration;
        return this.apiManager.invokeApiSingleProcess({
            method: 'communities.getJoinedCommunities',
            options: { overwrite },
            processResult: (result) => {
                const communities = result.chats.filter((chat) => {
                    return chat._ === 'community' && !chat.pFlags.left;
                });
                if (generation !== this.joinedCommunitiesGeneration) {
                    return communities;
                }
                const communityIds = communities.map((community) => community.id.toChatId());
                const previousCommunityIds = this.joinedCommunityIds;
                const readmittedCommunityIds = communityIds.filter((communityId) => {
                    return this.evictedCommunityIds.has(communityId);
                });
                this.joinedCommunitiesAuthoritative = true;
                this.joinedCommunityIds = communityIds;
                for (const communityId of communityIds) {
                    this.evictedCommunityIds.delete(communityId);
                }
                this.appPeersManager.saveApiPeers(result);
                this.restoreCachedLinkedPeerIds(readmittedCommunityIds);
                this.saveJoinedCommunityIds(communityIds, previousCommunityIds);
                for (const communityId of readmittedCommunityIds) {
                    this.refreshCommunityFull(communityId);
                }
                return communities;
            }
        });
    }
    async createCommunity(options) {
        const generationFloor = this.dataGenerationFloor;
        const updates = await this.apiManager.invokeApi('communities.create', {
            hidden: options.hidden || undefined,
            title: options.title,
            about: options.about || undefined,
            peer: this.appPeersManager.getInputPeerById(options.peerId)
        });
        if (generationFloor !== this.dataGenerationFloor) {
            throw makeError('CHANNEL_INVALID');
        }
        const community = (updates._ === 'updates' || updates._ === 'updatesCombined') ?
            updates.chats.find((chat) => chat._ === 'community') :
            undefined;
        if (!community) {
            this.apiUpdatesManager.processUpdateMessage(updates);
            throw makeError('CHANNEL_INVALID');
        }
        const communityId = community.id.toChatId();
        this.noteObservedJoinedCommunity(communityId);
        this.apiUpdatesManager.processUpdateMessage(updates);
        void Promise.resolve(this.appProfileManager.getChatFull(communityId, true)).catch(() => { });
        return communityId;
    }
    async getCommunity(communityId, force) {
        const cached = this.appChatsManager.getChat(communityId);
        if(!force && this.appChatsManager.isCommunity(communityId)) return cached;
        if(!this.rootScope.myId) return;
        await this.getJoinedCommunities(force);
        if(!this.joinedCommunityIds?.includes(communityId)) return;
        await this.appProfileManager.getChatFull(communityId, force);
        return this.appChatsManager.getChat(communityId);
    }
    getCachedFullCommunity(communityId) {
        const fullChat = this.appProfileManager.getCachedFullChat(communityId.toChatId());
        return (fullChat === null || fullChat === void 0 ? void 0 : fullChat._) === 'communityFull' ? fullChat : undefined;
    }
    touchCachedFullCommunity(communityId) {
        this.appProfileManager.modifyCachedFullChat(communityId.toChatId(), () => undefined);
    }
    prepareFullCommunity(fullCommunity) {
        var _a;
        const communityId = fullCommunity.id.toChatId();
        const kickedCountMutation = this.kickedCountMutations.get(communityId);
        if (!kickedCountMutation) {
            return;
        }
        const serverKickedCount = (_a = fullCommunity.kicked_count) !== null && _a !== void 0 ? _a : 0;
        if (serverKickedCount === kickedCountMutation.expected) {
            this.kickedCountMutations.delete(communityId);
        }
        else if (serverKickedCount === kickedCountMutation.baseline) {
            fullCommunity.kicked_count = kickedCountMutation.expected;
        }
        else {
            this.kickedCountMutations.delete(communityId);
        }
    }
    handleFullCommunityUpdate(fullCommunity) {
        const communityId = fullCommunity.id.toChatId();
        this.runLinkedPeersBatch(() => {
            this.reconcileLinkedPeers(communityId, fullCommunity.linked_peers);
            this.reconcilePeerLinkRequestsWithFull(communityId, fullCommunity);
        });
    }
    teardownCommunityState(communityId, clearLinkedPeers = false) {
        var _a;
        communityId = communityId.toChatId();
        this.evictedCommunityIds.add(communityId);
        this.invalidateCommunityData(communityId);
        this.invalidateJoinedCommunitiesFetch();
        this.invalidatePeerLinkRequestsFetch(communityId);
        this.communityMutationQueues.delete(communityId);
        this.communityFullRefresh.forget(communityId);
        this.kickedCountMutations.delete(communityId);
        if ((_a = this.joinedCommunityIds) === null || _a === void 0 ? void 0 : _a.includes(communityId)) {
            this.joinedCommunityIds = this.joinedCommunityIds.filter((id) => id !== communityId);
            this.appStateManager.pushToState('joinedCommunityIds', this.joinedCommunityIds);
        }
        if (this.communityDialogs[communityId]) {
            delete this.communityDialogs[communityId];
            this.appStateManager.pushToState('communityDialogs', Object.assign({}, this.communityDialogs));
        }
        const pinnedOrder = this.dialogsStorage.getPinnedOrders(FOLDER_ID_ALL);
        const pinnedIndex = pinnedOrder.indexOf(communityId.toPeerId(true));
        if (pinnedIndex !== -1) {
            pinnedOrder.splice(pinnedIndex, 1);
            this.dialogsStorage.savePinnedOrders();
        }
        this.appProfileManager.deleteCachedFullChat(communityId);
        this.peerLinkRequests.delete(communityId);
        this.mirrorCommunityPeerLinkRequests(communityId);
        if (clearLinkedPeers) {
            this.clearCommunityPeerLinks(communityId);
        }
        this.linkedPeerIds.delete(communityId);
        this.pendingLinkedCommunities.delete(communityId);
        this.peersStorage.requestPeersForKey(new Set(), this.getLinkedPeersStorageKey(communityId));
        this.syncNeededCommunities();
        delete this.computedDialogs[communityId];
        this.pendingCommunityDialogRecomputes.delete(communityId);
        this.mirrorCommunityDialog(communityId);
    }
    refreshFullAfterMutation(communityId, generation) {
        if (!this.isCommunityDataCurrent(communityId, generation)) {
            return;
        }
        this.refreshCommunityFull(communityId, true);
    }
    enqueueCommunityMutation(communityId, callback, canRun) {
        communityId = communityId.toChatId();
        const generation = this.getCommunityDataGeneration(communityId);
        const previous = this.communityMutationQueues.get(communityId);
        const run = () => {
            if (canRun ?
                !canRun(generation) :
                !this.isCommunityDataCurrent(communityId, generation)) {
                throw makeError('CHANNEL_INVALID');
            }
            return callback(generation);
        };
        let result;
        try {
            result = previous ? previous.then(run) : run();
        }
        catch (error) {
            result = Promise.reject(error);
        }
        const settle = () => {
            if (this.communityMutationQueues.get(communityId) === queue) {
                this.communityMutationQueues.delete(communityId);
            }
        };
        const queue = result.then(settle, settle);
        this.communityMutationQueues.set(communityId, queue);
        return result;
    }
}

applyMixins(AppCommunitiesManager, [
  CommunitiesLinkedPeersMixin,
  CommunitiesDialogsAndPinningMixin,
  CommunitiesPeerLinkRequestsMixin,
  CommunitiesParticipantsAndAdminMixin
]);
