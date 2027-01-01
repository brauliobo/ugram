import AppSpellcheckManager from '@appManagers/appSpellcheckManager';

function createManager(initialState) {
    const manager = new AppSpellcheckManager();
    const vault = {
        get: vi.fn(async() => initialState),
        set: vi.fn(async(key, value) => { initialState = value; })
    };
    Object.assign(manager.controller, {
        rootScope: {dispatchEvent: vi.fn()},
        vault
    });
    manager.controller.state = undefined;
    manager.controller.statePromise = undefined;
    return {manager, vault};
}

describe('AppSpellcheckManager', () => {
    it('persists browser dictionary metadata and enabled state', async() => {
        const {manager, vault} = createManager();
        await manager.registerDictionary({id: 'en', language: 'en-US', name: 'English', version: 1});
        await manager.setDictionaryEnabled('en', true);
        await expect(manager.searchDictionaries('english')).resolves.toEqual([{
            enabled: true,
            id: 'en',
            language: 'en-US',
            name: 'English',
            version: '1'
        }]);
        expect(vault.set).toHaveBeenCalled();
    });

    it('normalizes custom words and supports removing them', async() => {
        const {manager} = createManager({customWords: [' Ugram ', 'ugram'], dictionaries: [], enabled: []});
        await expect(manager.getCustomWords()).resolves.toEqual(['ugram']);
        await manager.setCustomWord(' Telegram ', true);
        await manager.setCustomWord('UGRAM', false);
        await expect(manager.getCustomWords()).resolves.toEqual(['telegram']);
    });
});
