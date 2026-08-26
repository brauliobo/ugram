import {describe, expect, it, vi} from 'vitest';
import {AppInlineBotsManager} from '@appManagers/appInlineBotsManager';
import AppBotsManager from '@appManagers/appBotsManager';
import {AppMessagesManager} from '@appManagers/appMessagesManager';

const inlineMessageId = {
    _: 'inputBotInlineMessageID',
    dc_id: 2,
    id: '11',
    access_hash: '22'
};

function makeInlineManager(response = {_: 'boolTrue'}) {
    const invokeApiSingle = vi.fn().mockResolvedValue(response);
    const invokeApiSingleProcess = vi.fn(({processResult}) => Promise.resolve(processResult ? processResult(response) : response));
    const manager = new AppInlineBotsManager();
    Object.assign(manager, {
        apiManager: {invokeApiSingle, invokeApiSingleProcess},
        appUsersManager: {
            getUserInput: vi.fn((id) => ({_: 'inputUser', user_id: id})),
            saveApiUsers: vi.fn()
        }
    });
    return {manager, invokeApiSingle, invokeApiSingleProcess};
}

describe('inline bot API manager wrappers', () => {
    it('edits inline messages with exact optional-field flags', async() => {
        const {manager, invokeApiSingle} = makeInlineManager();
        const media = {_: 'inputMediaEmpty'};
        const replyMarkup = {_: 'replyInlineMarkup', rows: []};
        const entities = [];
        const richMessage = {_: 'inputRichMessage', text: 'updated'};

        await manager.editInlineBotMessage({
            id: inlineMessageId,
            message: 'updated',
            media,
            replyMarkup,
            entities,
            noWebPage: true,
            invertMedia: true,
            richMessage
        });

        expect(invokeApiSingle).toHaveBeenCalledWith('messages.editInlineBotMessage', {
            flags: 2 | 4 | 8 | 2048 | 16384 | 65536 | 8388608,
            no_webpage: true,
            invert_media: true,
            id: inlineMessageId,
            message: 'updated',
            media,
            reply_markup: replyMarkup,
            entities,
            rich_message: richMessage
        });
    });

    it('saves users while loading inline game scores', async() => {
        const users = [{_: 'user', id: 7}];
        const response = {_: 'messages.highScores', scores: [], users, chats: []};
        const {manager, invokeApiSingleProcess} = makeInlineManager(response);

        await manager.getInlineGameHighScores(inlineMessageId, 7);

        expect(invokeApiSingleProcess).toHaveBeenCalledWith(expect.objectContaining({
            method: 'messages.getInlineGameHighScores',
            params: {
                id: inlineMessageId,
                user_id: {_: 'inputUser', user_id: 7}
            }
        }));
        expect(manager.appUsersManager.saveApiUsers).toHaveBeenCalledWith(users);
    });

    it('updates inline game scores and sends WebView results', async() => {
        const {manager, invokeApiSingle} = makeInlineManager();
        const result = {_: 'botInlineResult', id: 'result', type: 'article'};

        await manager.setInlineGameScore({
            id: inlineMessageId,
            userId: 7,
            score: 42,
            editMessage: true,
            force: true
        });
        await manager.sendWebViewResultMessage('query', result);

        expect(invokeApiSingle).toHaveBeenNthCalledWith(1, 'messages.setInlineGameScore', {
            flags: 3,
            edit_message: true,
            force: true,
            id: inlineMessageId,
            user_id: {_: 'inputUser', user_id: 7},
            score: 42
        });
        expect(invokeApiSingle).toHaveBeenNthCalledWith(2, 'messages.sendWebViewResultMessage', {
            bot_query_id: 'query',
            result
        });
    });
});

describe('prepared inline and edit-data manager wrappers', () => {
    it('saves a prepared inline result with peer-type flags', async() => {
        const invokeApiSingle = vi.fn().mockResolvedValue({_: 'messages.botPreparedInlineMessage'});
        const manager = new AppBotsManager();
        Object.assign(manager, {
            apiManager: {invokeApiSingle},
            appUsersManager: {getUserInput: vi.fn((id) => ({_: 'inputUser', user_id: id}))}
        });
        const peerTypes = [{_: 'inlineQueryPeerTypePM'}];
        const result = {_: 'inputBotInlineResult', id: 'result', type: 'article'};

        await manager.savePreparedInlineMessage({result, userId: 7, peerTypes});

        expect(invokeApiSingle).toHaveBeenCalledWith('messages.savePreparedInlineMessage', {
            flags: 1,
            result,
            user_id: {_: 'inputUser', user_id: 7},
            peer_types: peerTypes
        });
    });

    it('fetches edit data through the messages manager boundary', async() => {
        const invokeApiSingle = vi.fn().mockResolvedValue({_: 'messages.messageEditData'});
        const getInputPeerById = vi.fn(() => ({_: 'inputPeerUser', user_id: 7, access_hash: 'hash'}));
        const manager = new AppMessagesManager();
        Object.assign(manager, {
            apiManager: {invokeApiSingle},
            appPeersManager: {getInputPeerById}
        });

        await manager.getMessageEditData({peerId: 7, mid: 12});

        expect(invokeApiSingle).toHaveBeenCalledWith('messages.getMessageEditData', {
            peer: {_: 'inputPeerUser', user_id: 7, access_hash: 'hash'},
            id: 12
        });
    });
});
