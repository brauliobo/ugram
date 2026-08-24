var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import AppBusinessManager from '@appManagers/appBusinessManager';
import '@helpers/peerIdPolyfill';
function makeConnectedBot(botId, device) {
    return {
        _: 'connectedBot',
        bot_id: botId,
        recipients: {
            _: 'businessBotRecipients',
            pFlags: {}
        },
        rights: {
            _: 'businessBotRights',
            pFlags: {}
        },
        device,
        date: 1000,
        location: 'Dubai'
    };
}
function makeConnectedBotsResult(connectedBot) {
    return {
        _: 'account.connectedBots',
        connected_bots: connectedBot ? [connectedBot] : [],
        users: []
    };
}
function makeManager(apiManager) {
    const manager = new AppBusinessManager();
    Object.assign(manager, {
        apiManager,
        apiUpdatesManager: {
            processUpdateMessage: vi.fn()
        },
        appPeersManager: {
            saveApiPeers: vi.fn(),
            getInputPeerById: vi.fn(() => ({ _: 'inputPeerUser' }))
        },
        appUsersManager: {
            getUserInput: vi.fn((userId) => ({
                _: 'inputUser',
                user_id: userId,
                access_hash: `hash-${userId}`
            }))
        },
        rootScope: {
            dispatchEvent: vi.fn()
        },
        appProfileManager: {
            modifyCachedPeerSettings: vi.fn(),
            refreshPeerSettings: vi.fn().mockResolvedValue(undefined)
        }
    });
    return manager;
}
function makeReviewManager(options) {
    return __awaiter(this, void 0, void 0, function* () {
        const rootListeners = {};
        const pushToState = vi.fn();
        const manager = new AppBusinessManager();
        const state = {
            appConfig: { authorization_autoconfirm_period: options.period },
            botConnectionReviews: options.saved
        };
        Object.assign(manager, {
            apiUpdatesManager: {
                addMultipleEventsListeners: vi.fn()
            },
            appStateManager: {
                getState: vi.fn().mockResolvedValue(state),
                pushToState
            },
            rootScope: {
                addEventListener: (name, listener) => {
                    rootListeners[name] = listener;
                },
                dispatchEvent: vi.fn()
            },
            timeManager: {
                getServerTimeOffset: () => 0
            },
            refreshConnectedBot: vi.fn()
        });
        yield manager.after();
        return { manager, pushToState, rootListeners };
    });
}
afterEach(() => {
    vi.useRealTimers();
});
describe('AppBusinessManager chat automation', () => {
    test('uses the fallback review period for zero and reschedules on app config updates', () => __awaiter(void 0, void 0, void 0, function* () {
        const now = 1000000;
        vi.useFakeTimers();
        vi.setSystemTime(now * 1000);
        const review = { botId: 10, date: now - 10 };
        const { manager, pushToState, rootListeners } = yield makeReviewManager({
            saved: [review],
            period: 0
        });
        expect(manager.botConnectionReviews).toEqual([review]);
        rootListeners.app_config({ authorization_autoconfirm_period: 20 });
        yield vi.advanceTimersByTimeAsync(10000);
        expect(manager.botConnectionReviews).toEqual([]);
        expect(pushToState).toHaveBeenLastCalledWith('botConnectionReviews', []);
    }));
    test('forces an overwritten request and ignores an older response that finishes last', () => __awaiter(void 0, void 0, void 0, function* () {
        const pending = [];
        const invokeApiSingleProcess = vi.fn((request) => {
            return new Promise((resolve) => {
                pending.push({ request, resolve });
            }).then((result) => request.processResult(result));
        });
        const manager = makeManager({ invokeApiSingleProcess });
        const staleBot = makeConnectedBot(10, 'Old browser');
        const currentBot = makeConnectedBot(20, 'Current browser');
        const staleRequest = manager.getConnectedBot();
        const currentRequest = manager.getConnectedBot(true);
        expect(pending[1].request.options).toEqual({ overwrite: true });
        pending[1].resolve(makeConnectedBotsResult(currentBot));
        yield expect(currentRequest).resolves.toEqual(currentBot);
        pending[0].resolve(makeConnectedBotsResult(staleBot));
        yield expect(staleRequest).resolves.toEqual(currentBot);
        yield expect(manager.getConnectedBot()).resolves.toEqual(currentBot);
        expect(manager.appPeersManager.saveApiPeers).toHaveBeenCalledTimes(1);
    }));
    test('keeps an older response pending until the overwritten request finishes', () => __awaiter(void 0, void 0, void 0, function* () {
        const pending = [];
        const invokeApiSingleProcess = vi.fn((request) => {
            return new Promise((resolve) => {
                pending.push({ request, resolve });
            }).then((result) => request.processResult(result));
        });
        const manager = makeManager({ invokeApiSingleProcess });
        const staleRequest = manager.getConnectedBot();
        const currentRequest = manager.getConnectedBot(true);
        const currentBot = makeConnectedBot(20, 'Current browser');
        let staleSettled = false;
        staleRequest.finally(() => staleSettled = true);
        pending[0].resolve(makeConnectedBotsResult(makeConnectedBot(10, 'Old browser')));
        yield Promise.resolve();
        yield Promise.resolve();
        expect(staleSettled).toBe(false);
        pending[1].resolve(makeConnectedBotsResult(currentBot));
        yield expect(staleRequest).resolves.toEqual(currentBot);
        yield expect(currentRequest).resolves.toEqual(currentBot);
    }));
    test('propagates an overwritten request failure to the older caller', () => __awaiter(void 0, void 0, void 0, function* () {
        const pending = [];
        const invokeApiSingleProcess = vi.fn((request) => {
            return new Promise((resolve, reject) => {
                pending.push({ request, resolve, reject });
            }).then((result) => request.processResult(result));
        });
        const manager = makeManager({ invokeApiSingleProcess });
        const staleRequest = manager.getConnectedBot();
        const currentRequest = manager.getConnectedBot(true);
        const currentError = new Error('current request failed');
        const currentExpectation = expect(currentRequest).rejects.toBe(currentError);
        const staleExpectation = expect(staleRequest).rejects.toBe(currentError);
        pending[1].reject(currentError);
        yield currentExpectation;
        pending[0].resolve(makeConnectedBotsResult(makeConnectedBot(10, 'Old browser')));
        yield staleExpectation;
        expect(manager.connectedBot).toBeUndefined();
        expect(manager.appPeersManager.saveApiPeers).not.toHaveBeenCalled();
    }));
    test.each([
        ['confirm', (manager, botId) => manager.confirmBotConnection(botId)],
        ['reject', (manager, botId) => manager.rejectBotConnection(botId)]
    ])('keeps the review when %s preflight finds another connected bot', (_name, action) => __awaiter(void 0, void 0, void 0, function* () {
        const invokeApiSingleProcess = vi.fn((request) => __awaiter(void 0, void 0, void 0, function* () {
            return request.processResult(makeConnectedBotsResult(makeConnectedBot(20, 'Current browser')));
        }));
        const manager = makeManager({ invokeApiSingleProcess });
        const review = { botId: 10, device: 'Unknown browser' };
        manager.botConnectionReviews = [review];
        yield expect(action(manager, 10)).resolves.toBe(false);
        expect(manager.botConnectionReviews).toEqual([review]);
        expect(invokeApiSingleProcess).toHaveBeenCalledTimes(1);
    }));
    test('refetches canonical connection metadata after replacing a bot', () => __awaiter(void 0, void 0, void 0, function* () {
        const originalBot = makeConnectedBot(10, 'Old browser');
        const canonicalBot = makeConnectedBot(20, 'Chrome on macOS');
        const updates = {
            _: 'updates',
            updates: [],
            users: [],
            chats: [],
            date: 1000,
            seq: 1
        };
        let getCount = 0;
        const invokeApiSingleProcess = vi.fn((request) => __awaiter(void 0, void 0, void 0, function* () {
            if (request.method === 'account.updateConnectedBot') {
                return request.processResult(updates);
            }
            return request.processResult(makeConnectedBotsResult(++getCount === 1 ? originalBot : canonicalBot));
        }));
        const manager = makeManager({ invokeApiSingleProcess });
        const recipients = canonicalBot.recipients;
        const rights = canonicalBot.rights;
        yield manager.updateConnectedBot({
            botId: 20,
            previousBotId: 10,
            recipients,
            rights
        });
        expect(invokeApiSingleProcess).toHaveBeenNthCalledWith(3, expect.objectContaining({
            method: 'account.getConnectedBots',
            options: { overwrite: true }
        }));
        expect(manager.connectedBot).toEqual(canonicalBot);
        expect(manager.rootScope.dispatchEvent).toHaveBeenCalledWith('chat_automation_update', canonicalBot);
    }));
    test('keeps a successful update committed when the canonical refetch fails', () => __awaiter(void 0, void 0, void 0, function* () {
        const originalBot = makeConnectedBot(10, 'Old browser');
        const updates = {
            _: 'updates',
            updates: [],
            users: [],
            chats: [],
            date: 1000,
            seq: 1
        };
        let getCount = 0;
        const invokeApiSingleProcess = vi.fn((request) => __awaiter(void 0, void 0, void 0, function* () {
            if (request.method === 'account.updateConnectedBot') {
                return request.processResult(updates);
            }
            if (++getCount === 1) {
                return request.processResult(makeConnectedBotsResult(originalBot));
            }
            throw new Error('network unavailable');
        }));
        const manager = makeManager({ invokeApiSingleProcess });
        const optimisticBot = makeConnectedBot(20, '');
        yield expect(manager.updateConnectedBot({
            botId: 20,
            previousBotId: 10,
            recipients: optimisticBot.recipients,
            rights: optimisticBot.rights
        })).resolves.toBeUndefined();
        expect(manager.connectedBot).toMatchObject({
            _: 'connectedBot',
            bot_id: 20,
            recipients: optimisticBot.recipients,
            rights: optimisticBot.rights
        });
        expect(manager.rootScope.dispatchEvent).toHaveBeenCalledWith('chat_automation_update', expect.objectContaining({ bot_id: 20 }));
        expect(invokeApiSingleProcess).toHaveBeenCalledTimes(4);
    }));
    test('propagates an exact username lookup failure', () => __awaiter(void 0, void 0, void 0, function* () {
        const manager = makeManager({ invokeApiSingleProcess: vi.fn() });
        const error = new Error('network unavailable');
        Object.assign(manager.appUsersManager, {
            resolveUsername: vi.fn().mockRejectedValue(error)
        });
        yield expect(manager.searchBusinessBots('automation_bot')).rejects.toBe(error);
    }));
    test('reconciles a successful peer revoke after an overlapping stale read', () => __awaiter(void 0, void 0, void 0, function* () {
        const pendingGets = [];
        let resolveDisable;
        const invokeApiSingleProcess = vi.fn((request) => {
            return new Promise((resolve) => {
                pendingGets.push({ request, resolve });
            }).then((result) => request.processResult(result));
        });
        const invokeApiSingle = vi.fn(() => new Promise((resolve) => {
            resolveDisable = resolve;
        }));
        const manager = makeManager({
            invokeApiSingleProcess,
            invokeApiSingle
        });
        const originalBot = makeConnectedBot(10, 'Old browser');
        originalBot.recipients.users = [30];
        const revokedBot = makeConnectedBot(10, 'Old browser');
        revokedBot.recipients.exclude_users = [30];
        manager.connectedBot = originalBot;
        const revoke = manager.disablePeerConnectedBot(30..toPeerId(false), 10);
        yield vi.waitFor(() => expect(pendingGets).toHaveLength(1));
        const staleRead = manager.getConnectedBot(true);
        yield vi.waitFor(() => expect(pendingGets).toHaveLength(2));
        pendingGets[0].resolve(makeConnectedBotsResult(originalBot));
        pendingGets[1].resolve(makeConnectedBotsResult(originalBot));
        yield expect(staleRead).resolves.toMatchObject({
            recipients: {
                users: undefined,
                exclude_users: [30]
            }
        });
        yield vi.waitFor(() => expect(invokeApiSingle).toHaveBeenCalledTimes(1));
        resolveDisable(true);
        yield vi.waitFor(() => expect(pendingGets).toHaveLength(3));
        pendingGets[2].resolve(makeConnectedBotsResult(revokedBot));
        yield expect(revoke).resolves.toBe(true);
        expect(manager.connectedBot).toEqual(revokedBot);
        expect(manager.rootScope.dispatchEvent).toHaveBeenLastCalledWith('chat_automation_update', revokedBot);
    }));
    test('keeps a later queued revoke while an earlier failed revoke reconciles', () => __awaiter(void 0, void 0, void 0, function* () {
        const pendingGets = [];
        const pendingDisables = [];
        const invokeApiSingleProcess = vi.fn((request) => {
            return new Promise((resolve) => {
                pendingGets.push({ request, resolve });
            }).then((result) => request.processResult(result));
        });
        const invokeApiSingle = vi.fn(() => new Promise((resolve, reject) => {
            pendingDisables.push({ resolve, reject });
        }));
        const manager = makeManager({ invokeApiSingleProcess, invokeApiSingle });
        const originalBot = makeConnectedBot(10, 'Browser');
        originalBot.recipients.users = [30, 40];
        const secondRevokedBot = makeConnectedBot(10, 'Browser');
        secondRevokedBot.recipients.users = [30];
        secondRevokedBot.recipients.exclude_users = [40];
        manager.connectedBot = originalBot;
        const firstRevoke = manager.disablePeerConnectedBot(30..toPeerId(false), 10);
        const secondRevoke = manager.disablePeerConnectedBot(40..toPeerId(false), 10);
        yield vi.waitFor(() => expect(pendingGets).toHaveLength(1));
        pendingGets[0].resolve(makeConnectedBotsResult(originalBot));
        yield vi.waitFor(() => expect(pendingDisables).toHaveLength(1));
        pendingDisables[0].reject(new Error('first revoke failed'));
        yield vi.waitFor(() => expect(pendingGets).toHaveLength(2));
        pendingGets[1].resolve(makeConnectedBotsResult(originalBot));
        yield expect(firstRevoke).rejects.toThrow('first revoke failed');
        yield vi.waitFor(() => expect(pendingGets).toHaveLength(3));
        expect(manager.connectedBot).toMatchObject({
            recipients: {
                users: [30],
                exclude_users: [40]
            }
        });
        pendingGets[2].resolve(makeConnectedBotsResult(originalBot));
        yield vi.waitFor(() => expect(pendingDisables).toHaveLength(2));
        pendingDisables[1].resolve(true);
        yield vi.waitFor(() => expect(pendingGets).toHaveLength(4));
        pendingGets[3].resolve(makeConnectedBotsResult(secondRevokedBot));
        yield expect(secondRevoke).resolves.toBe(true);
        expect(manager.connectedBot).toEqual(secondRevokedBot);
    }));
    test('does not revoke a replacement bot queued behind an older bot update', () => __awaiter(void 0, void 0, void 0, function* () {
        const canonicalBot = makeConnectedBot(20, 'New browser');
        const updates = {
            _: 'updates',
            updates: [],
            users: [],
            chats: [],
            date: 1000,
            seq: 1
        };
        const pendingGets = [];
        const invokeApiSingleProcess = vi.fn((request) => {
            if (request.method === 'account.updateConnectedBot') {
                return Promise.resolve(request.processResult(updates));
            }
            return new Promise((resolve) => {
                pendingGets.push({ request, resolve });
            }).then((result) => request.processResult(result));
        });
        const invokeApiSingle = vi.fn();
        const manager = makeManager({ invokeApiSingleProcess, invokeApiSingle });
        const originalBot = makeConnectedBot(10, 'Old browser');
        manager.connectedBot = originalBot;
        const replace = manager.updateConnectedBot({
            botId: 20,
            previousBotId: 10,
            recipients: canonicalBot.recipients,
            rights: canonicalBot.rights
        });
        const staleRevoke = manager.disablePeerConnectedBot(30..toPeerId(false), 10);
        yield vi.waitFor(() => expect(pendingGets).toHaveLength(1));
        pendingGets[0].resolve(makeConnectedBotsResult(originalBot));
        yield vi.waitFor(() => expect(pendingGets).toHaveLength(2));
        pendingGets[1].resolve(makeConnectedBotsResult(canonicalBot));
        yield expect(replace).resolves.toBeUndefined();
        yield vi.waitFor(() => expect(pendingGets).toHaveLength(3));
        pendingGets[2].resolve(makeConnectedBotsResult(canonicalBot));
        yield expect(staleRevoke).resolves.toBe(true);
        expect(invokeApiSingle).not.toHaveBeenCalled();
        expect(manager.connectedBot).toEqual(canonicalBot);
    }));
    test('treats a peer revoke queued behind bot removal as already complete', () => __awaiter(void 0, void 0, void 0, function* () {
        const updates = {
            _: 'updates',
            updates: [],
            users: [],
            chats: [],
            date: 1000,
            seq: 1
        };
        let getCount = 0;
        const invokeApiSingleProcess = vi.fn((request) => __awaiter(void 0, void 0, void 0, function* () {
            if (request.method === 'account.updateConnectedBot') {
                return request.processResult(updates);
            }
            return request.processResult(makeConnectedBotsResult(++getCount === 1 ? originalBot : undefined));
        }));
        const invokeApiSingle = vi.fn();
        const manager = makeManager({ invokeApiSingleProcess, invokeApiSingle });
        const originalBot = makeConnectedBot(10, 'Old browser');
        manager.connectedBot = originalBot;
        const remove = manager.updateConnectedBot({ previousBotId: 10 });
        const staleRevoke = manager.disablePeerConnectedBot(30..toPeerId(false), 10);
        yield expect(remove).resolves.toBeUndefined();
        yield expect(staleRevoke).resolves.toBe(true);
        expect(invokeApiSingle).not.toHaveBeenCalled();
        expect(manager.connectedBot).toBeUndefined();
    }));
    test('does not pause a replacement bot from a stale chat plate', () => __awaiter(void 0, void 0, void 0, function* () {
        const pendingGets = [];
        const invokeApiSingleProcess = vi.fn((request) => {
            return new Promise((resolve) => {
                pendingGets.push({ request, resolve });
            }).then((result) => request.processResult(result));
        });
        const invokeApiSingle = vi.fn();
        const manager = makeManager({ invokeApiSingleProcess, invokeApiSingle });
        const staleBot = makeConnectedBot(10, 'Old browser');
        const replacementBot = makeConnectedBot(20, 'New browser');
        manager.connectedBotBase = staleBot;
        manager.connectedBot = staleBot;
        const pendingRefresh = manager.getConnectedBot(true);
        const toggle = manager.toggleConnectedBotPaused(30..toPeerId(false), true, 10);
        yield vi.waitFor(() => expect(pendingGets).toHaveLength(2));
        pendingGets[0].resolve(makeConnectedBotsResult(replacementBot));
        expect(invokeApiSingle).not.toHaveBeenCalled();
        pendingGets[1].resolve(makeConnectedBotsResult(replacementBot));
        yield expect(pendingRefresh).resolves.toEqual(replacementBot);
        yield expect(toggle).rejects.toThrow('CONNECTED_BOT_CHANGED');
        expect(invokeApiSingle).not.toHaveBeenCalled();
        expect(manager.appProfileManager.modifyCachedPeerSettings).not.toHaveBeenCalled();
        expect(manager.rootScope.dispatchEvent).toHaveBeenLastCalledWith('chat_automation_update', replacementBot);
    }));
    test('does not run a bot-less action when the latest principal read fails', () => __awaiter(void 0, void 0, void 0, function* () {
        const pendingGets = [];
        const invokeApiSingleProcess = vi.fn((request) => {
            return new Promise((_resolve, reject) => {
                pendingGets.push({ request, reject });
            }).then((result) => request.processResult(result));
        });
        const invokeApiSingle = vi.fn();
        const manager = makeManager({ invokeApiSingleProcess, invokeApiSingle });
        const cachedBot = makeConnectedBot(10, 'Cached browser');
        manager.connectedBotBase = cachedBot;
        manager.connectedBot = cachedBot;
        const toggle = manager.toggleConnectedBotPaused(30..toPeerId(false), true, 10);
        yield vi.waitFor(() => expect(pendingGets).toHaveLength(1));
        const publicRead = manager.getConnectedBot(true);
        yield vi.waitFor(() => expect(pendingGets).toHaveLength(2));
        const currentError = new Error('current principal read failed');
        const currentExpectation = expect(publicRead).rejects.toBe(currentError);
        const toggleExpectation = expect(toggle).rejects.toBe(currentError);
        pendingGets[1].reject(currentError);
        yield currentExpectation;
        pendingGets[0].reject(new Error('stale principal read failed'));
        yield toggleExpectation;
        expect(invokeApiSingle).not.toHaveBeenCalled();
    }));
    test('does not mutate peer settings when pausing is rejected by the server', () => __awaiter(void 0, void 0, void 0, function* () {
        const connectedBot = makeConnectedBot(10, 'Browser');
        const invokeApiSingleProcess = vi.fn((request) => __awaiter(void 0, void 0, void 0, function* () {
            return request.processResult(makeConnectedBotsResult(connectedBot));
        }));
        const invokeApiSingle = vi.fn().mockResolvedValue(false);
        const manager = makeManager({ invokeApiSingleProcess, invokeApiSingle });
        yield expect(manager.toggleConnectedBotPaused(30..toPeerId(false), true, 10)).rejects.toThrow('ACCOUNT_TOGGLE_CONNECTED_BOT_PAUSED_FAILED');
        expect(manager.appProfileManager.modifyCachedPeerSettings).not.toHaveBeenCalled();
    }));
    test('forces a peer settings refresh when an overlapping read has evicted the cache', () => __awaiter(void 0, void 0, void 0, function* () {
        const connectedBot = makeConnectedBot(10, 'Browser');
        const invokeApiSingleProcess = vi.fn((request) => __awaiter(void 0, void 0, void 0, function* () {
            return request.processResult(makeConnectedBotsResult(connectedBot));
        }));
        const invokeApiSingle = vi.fn().mockResolvedValue(true);
        const manager = makeManager({ invokeApiSingleProcess, invokeApiSingle });
        const peerId = 30..toPeerId(false);
        const profileManager = manager.appProfileManager;
        profileManager.modifyCachedPeerSettings.mockReturnValue(false);
        yield expect(manager.toggleConnectedBotPaused(peerId, true, 10)).resolves.toBe(true);
        expect(profileManager.modifyCachedPeerSettings).toHaveBeenCalledWith(peerId, expect.any(Function));
        expect(profileManager.refreshPeerSettings).toHaveBeenCalledWith(peerId);
    }));
    test('rolls back a failed revoke even when both reconciliation reads fail', () => __awaiter(void 0, void 0, void 0, function* () {
        const originalBot = makeConnectedBot(10, 'Browser');
        originalBot.recipients.users = [30];
        let getCount = 0;
        const invokeApiSingleProcess = vi.fn((request) => __awaiter(void 0, void 0, void 0, function* () {
            if (++getCount === 1) {
                return request.processResult(makeConnectedBotsResult(originalBot));
            }
            throw new Error('network unavailable');
        }));
        const invokeApiSingle = vi.fn().mockResolvedValue(false);
        const manager = makeManager({ invokeApiSingleProcess, invokeApiSingle });
        manager.connectedBotBase = originalBot;
        manager.connectedBot = originalBot;
        yield expect(manager.disablePeerConnectedBot(30..toPeerId(false), 10)).rejects.toThrow('ACCOUNT_DISABLE_PEER_CONNECTED_BOT_FAILED');
        yield vi.waitFor(() => expect(invokeApiSingleProcess).toHaveBeenCalledTimes(3));
        expect(manager.connectedBot).toEqual(originalBot);
        expect(manager.pendingConnectedBotPeerRevokes.size).toBe(0);
    }));
    test('accepts a later canonical read after two revoke reconciliation failures', () => __awaiter(void 0, void 0, void 0, function* () {
        const originalBot = makeConnectedBot(10, 'Browser');
        originalBot.recipients.users = [30];
        let getCount = 0;
        const invokeApiSingleProcess = vi.fn((request) => __awaiter(void 0, void 0, void 0, function* () {
            ++getCount;
            if (getCount === 2 || getCount === 3) {
                throw new Error('network unavailable');
            }
            return request.processResult(makeConnectedBotsResult(originalBot));
        }));
        const invokeApiSingle = vi.fn().mockResolvedValue(true);
        const manager = makeManager({ invokeApiSingleProcess, invokeApiSingle });
        manager.connectedBotBase = originalBot;
        manager.connectedBot = originalBot;
        yield expect(manager.disablePeerConnectedBot(30..toPeerId(false), 10)).resolves.toBe(true);
        yield vi.waitFor(() => expect(invokeApiSingleProcess).toHaveBeenCalledTimes(3));
        expect(manager.connectedBot).toMatchObject({
            recipients: {
                users: undefined,
                exclude_users: [30]
            }
        });
        yield expect(manager.getConnectedBot(true)).resolves.toEqual(originalBot);
        expect(manager.connectedBot).toEqual(originalBot);
        expect(manager.pendingConnectedBotPeerRevokes.size).toBe(0);
    }));
    test('does not clear a revoke confirmed after a canonical request started', () => __awaiter(void 0, void 0, void 0, function* () {
        const pendingGets = [];
        const invokeApiSingleProcess = vi.fn((request) => {
            return new Promise((resolve) => {
                pendingGets.push({ request, resolve });
            }).then((result) => request.processResult(result));
        });
        const manager = makeManager({ invokeApiSingleProcess });
        const canonicalBot = makeConnectedBot(10, 'Browser');
        canonicalBot.recipients.users = [40];
        canonicalBot.recipients.exclude_users = [30];
        manager.pendingConnectedBotPeerRevokes.set(1, {
            botId: 10,
            userId: 30,
            confirmed: true
        });
        const read = manager.getConnectedBot(true);
        manager.pendingConnectedBotPeerRevokes.set(2, {
            botId: 10,
            userId: 40,
            confirmed: true
        });
        pendingGets[0].resolve(makeConnectedBotsResult(canonicalBot));
        yield expect(read).resolves.toMatchObject({
            recipients: {
                users: undefined,
                exclude_users: [30, 40]
            }
        });
        expect([...manager.pendingConnectedBotPeerRevokes.keys()]).toEqual([2]);
    }));
    test('keeps a later public canonical result over an update reconciliation response', () => __awaiter(void 0, void 0, void 0, function* () {
        const pendingGets = [];
        const updates = {
            _: 'updates',
            updates: [],
            users: [],
            chats: [],
            date: 1000,
            seq: 1
        };
        const invokeApiSingleProcess = vi.fn((request) => {
            if (request.method === 'account.updateConnectedBot') {
                return Promise.resolve(request.processResult(updates));
            }
            return new Promise((resolve) => {
                pendingGets.push({ request, resolve });
            }).then((result) => request.processResult(result));
        });
        const manager = makeManager({ invokeApiSingleProcess });
        const originalBot = makeConnectedBot(10, 'Original browser');
        const updateResult = makeConnectedBot(10, 'Update response');
        const laterResult = makeConnectedBot(20, 'Later public response');
        const update = manager.updateConnectedBot({
            botId: 10,
            previousBotId: 10,
            recipients: updateResult.recipients,
            rights: updateResult.rights
        });
        yield vi.waitFor(() => expect(pendingGets).toHaveLength(1));
        pendingGets[0].resolve(makeConnectedBotsResult(originalBot));
        yield vi.waitFor(() => expect(pendingGets).toHaveLength(2));
        const publicRead = manager.getConnectedBot(true);
        yield vi.waitFor(() => expect(pendingGets).toHaveLength(3));
        pendingGets[2].resolve(makeConnectedBotsResult(laterResult));
        yield expect(publicRead).resolves.toEqual(laterResult);
        pendingGets[1].resolve(makeConnectedBotsResult(updateResult));
        yield expect(update).resolves.toBeUndefined();
        expect(manager.connectedBot).toEqual(laterResult);
        expect(manager.rootScope.dispatchEvent).toHaveBeenLastCalledWith('chat_automation_update', laterResult);
    }));
    test('rejects a stale editor save before updating the replacement bot', () => __awaiter(void 0, void 0, void 0, function* () {
        const replacementBot = makeConnectedBot(20, 'New browser');
        const invokeApiSingleProcess = vi.fn((request) => __awaiter(void 0, void 0, void 0, function* () {
            return request.processResult(makeConnectedBotsResult(replacementBot));
        }));
        const manager = makeManager({ invokeApiSingleProcess });
        yield expect(manager.updateConnectedBot({
            botId: 10,
            previousBotId: 10,
            recipients: makeConnectedBot(10, 'Old browser').recipients,
            rights: makeConnectedBot(10, 'Old browser').rights
        })).rejects.toThrow('CONNECTED_BOT_CHANGED');
        expect(invokeApiSingleProcess).toHaveBeenCalledTimes(1);
        expect(invokeApiSingleProcess).not.toHaveBeenCalledWith(expect.objectContaining({ method: 'account.updateConnectedBot' }));
        expect(manager.rootScope.dispatchEvent).toHaveBeenLastCalledWith('chat_automation_update', replacementBot);
    }));
});
