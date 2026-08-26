import {describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
import AppBotsManager from '@appManagers/appBotsManager';

function createManager(response) {
    const invokeApi = vi.fn().mockResolvedValue(response);
    const invokeApiSingle = vi.fn().mockResolvedValue(response);
    const invokeApiSingleProcess = vi.fn(({processResult}) => Promise.resolve(processResult ? processResult(response) : response));
    const manager = new AppBotsManager();
    Object.assign(manager, {
        apiManager: {invokeApi, invokeApiSingle, invokeApiSingleProcess},
        appDocsManager: {saveDoc: vi.fn((doc) => doc)},
        appPhotosManager: {savePhoto: vi.fn((photo) => photo)},
        appUsersManager: {getUserInput: vi.fn((id) => ({_: 'inputUser', user_id: id}))},
        rootScope: {dispatchEvent: vi.fn()}
    });
    return {manager, invokeApi, invokeApiSingle, invokeApiSingleProcess};
}

describe('AppBotsManager preview and bot settings wrappers', () => {
    it('loads and saves preview media through the manager boundary', async() => {
        const preview = [{
            date: 10,
            media: {_: 'messageMediaDocument', document: {_: 'document', id: 5}}
        }];
        const {manager, invokeApiSingleProcess} = createManager({media: preview});

        const info = await manager.getBotPreviewInfo((17).toPeerId(false), 'en');
        expect(info.media).toBe(preview);
        expect(manager.appDocsManager.saveDoc).toHaveBeenCalledWith(preview[0].media.document, {type: 'botPreviewMedia'});
        expect(invokeApiSingleProcess).toHaveBeenCalledWith(expect.objectContaining({
            method: 'bots.getPreviewInfo',
            params: {bot: {_: 'inputUser', user_id: (17).toPeerId(false)}, lang_code: 'en'}
        }));

        const media = {_: 'inputMediaUploadedPhoto', file: {_: 'inputFile', id: 1}};
        await manager.addBotPreviewMedia({botId: (17).toPeerId(false), langCode: 'en', media});
        expect(invokeApiSingleProcess).toHaveBeenLastCalledWith(expect.objectContaining({
            method: 'bots.addPreviewMedia',
            params: {bot: {_: 'inputUser', user_id: (17).toPeerId(false)}, lang_code: 'en', media}
        }));
    });

    it('exposes preview mutation, download checks, and Star Ref settings', async() => {
        const response = {_: 'botPreviewMedia', date: 20, media: {_: 'messageMediaPhoto', photo: {_: 'photo', id: 3}}};
        const {manager, invokeApiSingleProcess, invokeApiSingle} = createManager(response);
        const botId = (17).toPeerId(false);

        await manager.editBotPreviewMedia({botId, media: {_: 'inputMediaEmpty'}, newMedia: {_: 'inputMediaEmpty'}});
        await manager.deleteBotPreviewMedia({botId, langCode: 'en', media: [{_: 'inputMediaEmpty'}]});
        await manager.reorderBotPreviewMedias({botId, order: [{_: 'inputMediaEmpty'}]});
        await manager.checkBotDownloadFileParams(botId, 'file.txt', 'https://example.test/file.txt');
        await manager.updateBotStarRefProgram({botId, commissionPermille: 100, durationMonths: 12});

        expect(invokeApiSingleProcess.mock.calls.map(([arg]) => arg.method)).toEqual([
            'bots.editPreviewMedia',
            'bots.deletePreviewMedia',
            'bots.reorderPreviewMedias',
            'bots.updateStarRefProgram'
        ]);
        expect(invokeApiSingle).toHaveBeenCalledWith('bots.checkDownloadFileParams', {
            bot: {_: 'inputUser', user_id: botId},
            file_name: 'file.txt',
            url: 'https://example.test/file.txt'
        });
        expect(manager.rootScope.dispatchEvent).toHaveBeenCalledWith('bot_star_ref_program_update', {botId, program: response});
    });

    it('writes custom verification with exact optional-field flags', async() => {
        const response = {_: 'boolTrue'};
        const {manager, invokeApiSingle} = createManager(response);
        const refreshFullPeerIfNeeded = vi.fn();
        const peerId = (31).toPeerId(true);
        manager.appPeersManager = {
            getInputPeerById: vi.fn(() => ({_: 'inputPeerChannel', channel_id: 31, access_hash: 'hash'}))
        };
        manager.appProfileManager = {refreshFullPeerIfNeeded};

        await manager.setCustomVerification({
            peerId,
            botId: 17,
            enabled: true,
            customDescription: 'Trusted bot'
        });

        expect(invokeApiSingle).toHaveBeenLastCalledWith('bots.setCustomVerification', {
            flags: 7,
            enabled: true,
            bot: {_: 'inputUser', user_id: 17},
            peer: {_: 'inputPeerChannel', channel_id: 31, access_hash: 'hash'},
            custom_description: 'Trusted bot'
        });
        expect(refreshFullPeerIfNeeded).toHaveBeenCalledWith(peerId);
    });
});
