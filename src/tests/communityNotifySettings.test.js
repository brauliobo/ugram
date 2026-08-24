var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { AppMessagesManager } from '@appManagers/appMessagesManager';
import { AppNotificationsManager } from '@appManagers/appNotificationsManager';
import DialogsStorage from '@lib/storages/dialogs';
import '@helpers/peerIdPolyfill';
describe('community notification settings', () => {
    test('saves community settings before reverse-processing linked dialogs', () => {
        const order = [];
        const storage = new DialogsStorage();
        Object.assign(storage, {
            appNotificationsManager: {
                savePeerSettings: () => order.push('community')
            }
        });
        const linkedDialog = {
            _: 'dialog',
            peer: { _: 'peerUser', user_id: 100 }
        };
        const dialogs = [{
                _: 'dialogCommunity',
                pFlags: {},
                community_id: 200,
                notify_settings: { _: 'peerNotifySettings' }
            }, linkedDialog];
        const filtered = storage.filterDialogsForStorage(dialogs);
        [...filtered].reverse().forEach(() => order.push('linked'));
        expect(filtered).toEqual([linkedDialog]);
        expect(order).toEqual(['community', 'linked']);
    });
    test('keeps dialogCommunity settings before filtering the unsupported dialog', () => {
        const settings = {
            _: 'peerNotifySettings',
            mute_until: 100
        };
        const savePeerSettings = vi.fn();
        const saveApiResult = vi.fn();
        const dialogs = [{
                _: 'dialogCommunity',
                pFlags: {},
                community_id: 200,
                notify_settings: settings
            }];
        const storage = new DialogsStorage();
        Object.assign(storage, {
            appMessagesManager: { saveApiResult },
            appNotificationsManager: { savePeerSettings }
        });
        const result = {
            _: 'messages.peerDialogs',
            chats: [],
            dialogs,
            messages: [],
            state: {
                _: 'updates.state',
                date: 0,
                pts: 0,
                qts: 0,
                seq: 0,
                unread_count: 0
            },
            users: []
        };
        DialogsStorage.prototype.applyDialogs.call(storage, result);
        expect(savePeerSettings).toHaveBeenCalledWith({
            communityId: 200,
            settings
        });
        expect(result.dialogs).toEqual([]);
        expect(saveApiResult).toHaveBeenCalledWith(result);
    });
    test('inherits linked channel settings between peer and global defaults', () => {
        const peerId = 300..toPeerId(true);
        const manager = new AppNotificationsManager();
        Object.assign(manager, {
            appChatsManager: {
                getChat: () => ({
                    _: 'channel',
                    linked_community_id: 200
                })
            },
            appPeersManager: {
                getInputNotifyPeerById: () => ({ _: 'inputNotifyBroadcasts' })
            }
        });
        Object.assign(manager.peerSettings, {
            notifyPeer: {
                [peerId]: {
                    _: 'peerNotifySettings',
                    mute_until: 0,
                    show_previews: false
                }
            },
            notifyCommunity: {
                200: {
                    _: 'peerNotifySettings',
                    mute_until: 100,
                    silent: true,
                    stories_muted: true
                }
            },
            notifyUsers: {
                _: 'peerNotifySettings',
                show_previews: true,
                silent: false,
                stories_muted: false
            },
            notifyBroadcasts: {
                _: 'peerNotifySettings',
                show_previews: true,
                silent: false,
                stories_muted: false
            }
        });
        expect(manager.getPeerLocalSettings({ peerId })).toMatchObject({
            _: 'peerNotifySettings',
            mute_until: 0,
            show_previews: false,
            silent: true,
            stories_muted: true
        });
    });
    test('does not inherit Community settings in a linked bot dialog', () => {
        const peerId = 100..toPeerId(false);
        const manager = new AppNotificationsManager();
        Object.assign(manager, {
            appChatsManager: {
                getChat: vi.fn()
            },
            appPeersManager: {
                getInputNotifyPeerById: () => ({ _: 'inputNotifyUsers' })
            }
        });
        Object.assign(manager.peerSettings, {
            notifyPeer: {
                [peerId]: {
                    _: 'peerNotifySettings',
                    mute_until: 0,
                    show_previews: false
                }
            },
            notifyCommunity: {
                200: {
                    _: 'peerNotifySettings',
                    mute_until: 100,
                    silent: true,
                    stories_muted: true
                }
            },
            notifyUsers: {
                _: 'peerNotifySettings',
                show_previews: true,
                silent: false,
                stories_muted: false
            }
        });
        expect(manager.getPeerLocalSettings({ peerId })).toMatchObject({
            _: 'peerNotifySettings',
            mute_until: 0,
            show_previews: false,
            silent: false,
            stories_muted: false
        });
    });
    test('invalidates cached linked dialogs when community settings change', () => {
        const peerId = 300..toPeerId(true);
        const dialog = { _: 'dialog', peerId };
        const dispatchEvent = vi.fn();
        const saveCommunityNotifySettings = vi.fn();
        const manager = new AppNotificationsManager();
        Object.assign(manager, {
            appCommunitiesManager: { saveCommunityNotifySettings },
            appChatsManager: {
                getChat: () => ({
                    _: 'channel',
                    linked_community_id: 200
                })
            },
            checkMuteUntilThrottled: vi.fn(),
            dialogsStorage: {
                getFolderDialogs: (folderId) => folderId ? [] : [dialog]
            },
            rootScope: { dispatchEvent }
        });
        const update = {
            _: 'updateNotifySettings',
            peer: {
                _: 'notifyCommunity',
                community_id: 200
            },
            notify_settings: {
                _: 'peerNotifySettings',
                mute_until: 100
            }
        };
        manager.onUpdateNotifySettings(update);
        expect(saveCommunityNotifySettings).toHaveBeenCalledWith(200, update.notify_settings);
        expect(dispatchEvent).toHaveBeenNthCalledWith(1, 'dialog_notify_settings', dialog);
        expect(dispatchEvent).toHaveBeenNthCalledWith(2, 'notify_settings', update);
    });
});
describe('community pinned dialog order', () => {
    const ordinaryA = 100..toPeerId(false);
    const communityId = 200;
    const communityPeerId = communityId.toPeerId(true);
    const ordinaryB = 300..toPeerId(false);
    const makeDialog = (userId) => ({
        _: 'dialog',
        pFlags: { pinned: true },
        peer: { _: 'peerUser', user_id: userId },
        top_message: 0,
        read_inbox_max_id: 0,
        read_outbox_max_id: 0,
        unread_count: 0,
        unread_mentions_count: 0,
        unread_reactions_count: 0,
        unread_poll_votes_count: 0,
        notify_settings: { _: 'peerNotifySettings' }
    });
    test('preserves cold-start order ordinary A, Community, ordinary B', () => __awaiter(void 0, void 0, void 0, function* () {
        const storage = new DialogsStorage();
        const communitiesManager = {
            getCommunityDialogsCount: () => 1,
            handlePinnedDialogsOrder: vi.fn(),
            isCommunity: (peerId) => peerId === communityPeerId,
            sanitizePinnedDialogsOrder: (order) => order,
            saveCommunityDialog: vi.fn()
        };
        Object.assign(storage, {
            allDialogsLoaded: {},
            dialogs: {},
            dialogsOffsetDate: {},
            folders: {},
            pinnedOrders: { 0: [] },
            appCommunitiesManager: communitiesManager,
            appMessagesManager: { scheduleHandleNewDialogs: vi.fn() },
            appPeersManager: {
                getPeerId: (peer) => peer._ === 'peerUser' ?
                    peer.user_id.toPeerId(false) :
                    peer._ === 'peerChannel' ?
                        peer.channel_id.toPeerId(true) :
                        peer.chat_id.toPeerId(true),
                isBotforum: () => false,
                peerId: 1..toPeerId(false)
            },
            appStateManager: { pushToState: vi.fn() },
            saveDialog: vi.fn(),
            setDialogsLoaded: vi.fn(),
            getFolderDialogs: () => []
        });
        const filterDialogsForStorage = storage.filterDialogsForStorage.bind(storage);
        vi.spyOn(storage, 'filterDialogsForStorage').mockImplementation((dialogs, onPinnedOrder) => {
            const filtered = filterDialogsForStorage(dialogs, onPinnedOrder);
            filtered.length = 0;
            return filtered;
        });
        const response = {
            _: 'messages.dialogsSlice',
            count: 3,
            chats: [],
            dialogs: [
                makeDialog(100),
                {
                    _: 'dialogCommunity',
                    pFlags: { pinned: true },
                    community_id: communityId,
                    notify_settings: { _: 'peerNotifySettings' }
                },
                makeDialog(300)
            ],
            messages: [],
            users: []
        };
        const manager = new AppMessagesManager();
        const log = Object.assign(vi.fn(), {
            bindPrefix: () => log,
            error: vi.fn(),
            warn: vi.fn()
        });
        Object.assign(manager, {
            apiManager: {
                invokeApiSingleProcess: vi.fn(({ processResult }) => Promise.resolve(processResult(response)))
            },
            appCommunitiesManager: communitiesManager,
            appDraftsManager: { addMissedDialogs: vi.fn() },
            appPeersManager: { getInputPeerById: vi.fn() },
            dialogsStorage: storage,
            log,
            middleware: { get: () => () => true },
            rootScope: { dispatchEvent: vi.fn() },
            saveApiResult: vi.fn()
        });
        const result = yield manager.getTopMessages({ limit: 20, folderId: 0 });
        expect(storage.getPinnedOrders(0)).toEqual([
            ordinaryA,
            communityPeerId,
            ordinaryB
        ]);
        expect(communitiesManager.handlePinnedDialogsOrder).toHaveBeenCalledWith(0);
        expect(result.count).toBe(2);
    }));
    test('does not clobber global order from a point getPeerDialogs response', () => {
        const saveApiResult = vi.fn();
        const storage = new DialogsStorage();
        Object.assign(storage, {
            pinnedOrders: {
                0: [ordinaryA, communityPeerId, ordinaryB]
            },
            appCommunitiesManager: {
                saveCommunityDialog: vi.fn()
            },
            appMessagesManager: { saveApiResult },
            appNotificationsManager: {
                savePeerSettings: vi.fn()
            }
        });
        const result = {
            _: 'messages.peerDialogs',
            chats: [],
            dialogs: [{
                    _: 'dialogCommunity',
                    pFlags: { pinned: true },
                    community_id: communityId,
                    notify_settings: { _: 'peerNotifySettings' }
                }],
            messages: [],
            state: {
                _: 'updates.state',
                date: 0,
                pts: 0,
                qts: 0,
                seq: 0,
                unread_count: 0
            },
            users: []
        };
        storage.applyDialogs(result);
        expect(storage.getPinnedOrders(0)).toEqual([
            ordinaryA,
            communityPeerId,
            ordinaryB
        ]);
        expect(saveApiResult).toHaveBeenCalledWith(result);
    });
    test('drops a stale Community from a late pinned-dialogs response', () => __awaiter(void 0, void 0, void 0, function* () {
        let resolvePinned;
        const pinnedPromise = new Promise((resolve) => {
            resolvePinned = resolve;
        });
        let pinState = 'collapsed:pinned';
        const currentPinnedOrder = [communityPeerId];
        const captureCommunityPinState = () => new Map([
            [communityId, pinState]
        ]);
        const getChangedCommunityIds = (snapshot) => {
            const changedCommunityIds = new Set();
            if (snapshot.get(communityId) !== pinState) {
                changedCommunityIds.add(communityId);
            }
            return changedCommunityIds;
        };
        const restoreCommunityPinPositions = (order, changedCommunityIds) => {
            const nextOrder = order.filter((peerId) => {
                return peerId !== communityPeerId;
            });
            if (changedCommunityIds.size &&
                currentPinnedOrder.includes(communityPeerId)) {
                nextOrder.unshift(communityPeerId);
            }
            return nextOrder;
        };
        const applyDialogs = vi.fn();
        const handleDialogsPinned = vi.fn();
        const storage = new DialogsStorage();
        Object.assign(storage, {
            apiManager: {
                invokeApi: vi.fn().mockReturnValue(pinnedPromise)
            },
            appCommunitiesManager: {
                captureCommunityPinState,
                getChangedCommunityIds,
                restoreCommunityPinPositions,
                handlePinnedDialogsOrder: vi.fn()
            },
            appPeersManager: {
                getPeerId: (peer) => {
                    return peer._ === 'peerUser' ?
                        peer.user_id.toPeerId(false) :
                        peer._ === 'peerChannel' ?
                            peer.channel_id.toPeerId(true) :
                            peer.chat_id.toPeerId(true);
                },
                peerId: 1..toPeerId(false)
            },
            applyDialogs,
            handleDialogsPinned
        });
        storage.onUpdatePinnedDialogs({
            _: 'updatePinnedDialogs',
            folder_id: 0
        });
        pinState = 'expanded:unpinned';
        currentPinnedOrder.length = 0;
        resolvePinned({
            _: 'messages.peerDialogs',
            chats: [{
                    _: 'community',
                    pFlags: { collapsed_in_dialogs: true },
                    id: communityId,
                    access_hash: 'community',
                    title: 'Community',
                    photo: { _: 'chatPhotoEmpty' },
                    date: 1
                }],
            dialogs: [
                makeDialog(100),
                {
                    _: 'dialogCommunity',
                    pFlags: { pinned: true },
                    community_id: communityId,
                    notify_settings: { _: 'peerNotifySettings' }
                }
            ],
            messages: [],
            state: {
                _: 'updates.state',
                date: 0,
                pts: 0,
                qts: 0,
                seq: 0,
                unread_count: 0
            },
            users: []
        });
        yield vi.waitFor(() => expect(applyDialogs).toHaveBeenCalledOnce());
        const applied = applyDialogs.mock.calls[0][0];
        expect(applied.dialogs).toEqual([makeDialog(100)]);
        expect(applied.chats).toEqual([]);
        expect(handleDialogsPinned).toHaveBeenCalledWith(0, [ordinaryA]);
    }));
    test('preserves a Community pinned while getPinnedDialogs was pending', () => __awaiter(void 0, void 0, void 0, function* () {
        let resolvePinned;
        const pinnedPromise = new Promise((resolve) => {
            resolvePinned = resolve;
        });
        let pinState = 'expanded:unpinned';
        const currentPinnedOrder = [];
        const snapshot = new Map([[communityId, pinState]]);
        const appCommunitiesManager = {
            captureCommunityPinState: () => new Map(snapshot),
            getChangedCommunityIds: (captured) => {
                const changedCommunityIds = new Set();
                if (captured.get(communityId) !== pinState) {
                    changedCommunityIds.add(communityId);
                }
                return changedCommunityIds;
            },
            restoreCommunityPinPositions: (order, changedCommunityIds) => {
                const nextOrder = order.filter((peerId) => {
                    return peerId !== communityPeerId;
                });
                if (changedCommunityIds.size &&
                    currentPinnedOrder.includes(communityPeerId)) {
                    nextOrder.unshift(communityPeerId);
                }
                return nextOrder;
            },
            handlePinnedDialogsOrder: vi.fn()
        };
        const applyDialogs = vi.fn();
        const handleDialogsPinned = vi.fn();
        const storage = new DialogsStorage();
        Object.assign(storage, {
            apiManager: {
                invokeApi: vi.fn().mockReturnValue(pinnedPromise)
            },
            appCommunitiesManager,
            appPeersManager: {
                getPeerId: (peer) => {
                    return peer._ === 'peerUser' ?
                        peer.user_id.toPeerId(false) :
                        peer._ === 'peerChannel' ?
                            peer.channel_id.toPeerId(true) :
                            peer.chat_id.toPeerId(true);
                },
                peerId: 1..toPeerId(false)
            },
            applyDialogs,
            handleDialogsPinned
        });
        storage.onUpdatePinnedDialogs({
            _: 'updatePinnedDialogs',
            folder_id: 0
        });
        pinState = 'collapsed:pinned';
        currentPinnedOrder.push(communityPeerId);
        resolvePinned({
            _: 'messages.peerDialogs',
            chats: [],
            dialogs: [makeDialog(100)],
            messages: [],
            state: {
                _: 'updates.state',
                date: 0,
                pts: 0,
                qts: 0,
                seq: 0,
                unread_count: 0
            },
            users: []
        });
        yield vi.waitFor(() => expect(applyDialogs).toHaveBeenCalledOnce());
        expect(handleDialogsPinned).toHaveBeenCalledWith(0, [
            communityPeerId,
            ordinaryA
        ]);
    }));
});
