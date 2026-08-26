import {describe, expect, it, vi} from 'vitest';
import AppAccountManager from '@appManagers/appAccountManager';
import AppThemesManager from '@appManagers/appThemesManager';

function createAccountManager() {
    const invokeApi = vi.fn().mockResolvedValue({_: 'boolTrue'});
    const invokeApiSingle = vi.fn().mockResolvedValue({});
    const invokeApiHashable = vi.fn(({processResult, result = {}}) => Promise.resolve(processResult ? processResult(result) : result));
    const manager = new AppAccountManager();
    Object.assign(manager, {
        apiManager: {invokeApi, invokeApiSingle, invokeApiHashable},
        appDocsManager: {saveDoc: vi.fn((doc) => Object.assign({saved: true}, doc))},
        rootScope: {dispatchEvent: vi.fn()}
    });
    return {manager, invokeApi, invokeApiSingle, invokeApiHashable};
}

describe('account feature parity manager APIs', () => {
    it('loads and mutates the account saved-music index', async() => {
        const {manager, invokeApi, invokeApiHashable} = createAccountManager();
        invokeApiHashable.mockImplementation(({processResult}) => Promise.resolve(processResult({
            _: 'account.savedMusicIds',
            ids: [12, '13']
        })));
        await manager.getSavedMusicIds();
        expect(manager.isMusicSaved({id: 12})).toBe(true);

        const document = {id: 14, access_hash: 15, file_reference: new Uint8Array([1])};
        await manager.saveMusic(document);
        expect(invokeApi).toHaveBeenCalledWith('account.saveMusic', {
            flags: 0,
            unsave: undefined,
            id: {
                _: 'inputDocument',
                id: 14,
                access_hash: 15,
                file_reference: document.file_reference
            },
            after_id: undefined
        });
        expect(manager.isMusicSaved(document)).toBe(true);

        await manager.saveMusic(document, true);
        expect(manager.isMusicSaved(document)).toBe(false);
    });

    it('keeps app update documents and diagnostic events behind the account manager', async() => {
        const {manager, invokeApi, invokeApiSingle} = createAccountManager();
        const update = {
            _: 'help.appUpdate',
            document: {id: 1},
            sticker: {id: 2}
        };
        invokeApiSingle.mockResolvedValue(update);
        await manager.getAppUpdate('web');
        await manager.saveAppLog([{_: 'inputAppEvent', time: 1, type: 'open'}]);

        expect(invokeApiSingle).toHaveBeenCalledWith('help.getAppUpdate', {source: 'web'});
        expect(invokeApi).toHaveBeenCalledWith('help.saveAppLog', {
            events: [{_: 'inputAppEvent', time: 1, type: 'open'}]
        });
        expect(manager.appDocsManager.saveDoc).toHaveBeenCalledTimes(2);
    });
});

describe('theme feature parity manager APIs', () => {
    it('loads collectible gift themes and saves returned peers', async() => {
        const invokeApiHashable = vi.fn(({processResult}) => Promise.resolve(processResult({
            _: 'account.chatThemes',
            themes: [],
            chats: [{id: 2}],
            users: [{id: 3}]
        })));
        const manager = new AppThemesManager();
        Object.assign(manager, {
            apiManager: {invokeApiHashable},
            appUsersManager: {saveApiUsers: vi.fn()},
            appChatsManager: {saveApiChats: vi.fn()}
        });

        await manager.getUniqueGiftChatThemes('next', 20, 7);

        expect(invokeApiHashable).toHaveBeenCalledWith(expect.objectContaining({
            method: 'account.getUniqueGiftChatThemes',
            params: {offset: 'next', limit: 20, hash: 7}
        }));
        expect(manager.appUsersManager.saveApiUsers).toHaveBeenCalledWith([{id: 3}]);
        expect(manager.appChatsManager.saveApiChats).toHaveBeenCalledWith([{id: 2}]);
    });

    it('uploads a theme bundle and optional preview with correct flags', async() => {
        const invokeApi = vi.fn().mockResolvedValue({_: 'document', id: 8});
        const upload = vi.fn(({file, fileName}) => Promise.resolve({
            _: 'inputFile',
            id: fileName,
            source: file
        }));
        const saveDoc = vi.fn((document) => Object.assign({saved: true}, document));
        const manager = new AppThemesManager();
        Object.assign(manager, {
            apiManager: {invokeApi},
            apiFileManager: {upload},
            appDocsManager: {saveDoc}
        });

        await manager.uploadTheme({name: 'theme.tdesktop-theme', type: 'application/x-tgtheme-macos'}, {name: 'preview.jpg'});

        expect(invokeApi).toHaveBeenCalledWith('account.uploadTheme', {
            flags: 1,
            file: expect.objectContaining({_: 'inputFile'}),
            thumb: expect.objectContaining({_: 'inputFile'}),
            file_name: 'theme.tdesktop-theme',
            mime_type: 'application/x-tgtheme-macos'
        });
        expect(saveDoc).toHaveBeenCalledWith({_: 'document', id: 8}, {type: 'theme'});
    });
});
