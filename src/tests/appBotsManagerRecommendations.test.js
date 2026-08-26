import '@helpers/peerIdPolyfill';
import AppBotsManager from '@appManagers/appBotsManager';

function createManager() {
    const manager = new AppBotsManager();
    const values = new Map([
        ['17:device:theme', 'dark'],
        ['17:device:welcome', '1'],
        ['17:internal:deviceStorageUsed', '12']
    ]);
    Object.assign(manager, {
        apiManager: {invokeApi: vi.fn()},
        appUsersManager: {
            getUserInput: vi.fn((id) => ({_: 'inputUser', user_id: id, access_hash: 'hash'})),
            saveApiUsers: vi.fn()
        },
        rootScope: {dispatchEvent: vi.fn()},
        webAppStorage: {
            delete: vi.fn(async(key) => values.delete(key)),
            get: vi.fn(async(key) => values.get(key)),
            getAllKeys: vi.fn(async() => [...values.keys()]),
            set: vi.fn(async(entries) => Object.entries(entries).forEach(([key, value]) => values.set(key, value)))
        }
    });
    manager.recommendedBots = new Map();
    manager.recommendedBotsPromises = new Map();
    return {manager, values};
}

const bot = (id, username) => ({
    _: 'user',
    first_name: username,
    id,
    pFlags: {bot: true},
    username
});

describe('AppBotsManager recommendations and device transfer', () => {
    it('saves and caches recommended users in server order', async() => {
        const {manager} = createManager();
        const users = [bot(21, 'alpha'), bot(22, 'beta')];
        manager.apiManager.invokeApi.mockResolvedValue({_: 'users.usersSlice', count: 8, users});

        const first = await manager.getBotRecommendations((17).toPeerId(false));
        const second = await manager.getBotRecommendations((17).toPeerId(false));

        expect(first).toMatchObject({count: 8, users});
        expect(second).toBe(first);
        expect(manager.apiManager.invokeApi).toHaveBeenCalledOnce();
        expect(manager.appUsersManager.saveApiUsers).toHaveBeenCalledWith(users);
        expect(manager.rootScope.dispatchEvent).toHaveBeenCalledWith('bot_recommendations_update', expect.objectContaining({
            botId: 17,
            count: 8,
            users
        }));
    });

    it('exports only device keys and validates cross-account imports', async() => {
        const {manager} = createManager();
        const payload = await manager.exportBotDeviceStorage((17).toPeerId(false));

        expect(payload).toEqual({
            botId: '17',
            entries: [{key: 'theme', value: 'dark'}, {key: 'welcome', value: '1'}],
            version: 1
        });

        manager.clearBotDeviceStorage = vi.fn();
        manager.writeBotDeviceStorage = vi.fn(async() => null);
        await expect(manager.importBotDeviceStorage((17).toPeerId(false), payload, {replace: true})).resolves.toEqual({errors: [], imported: 2});
        expect(manager.clearBotDeviceStorage).toHaveBeenCalledOnce();
        expect(manager.writeBotDeviceStorage).toHaveBeenNthCalledWith(1, 17, 'theme', 'dark');
        await expect(manager.importBotDeviceStorage((18).toPeerId(false), payload)).resolves.toEqual({
            errors: [{key: '', reason: 'PAYLOAD_INVALID'}],
            imported: 0
        });
    });
});
