import {describe, expect, it, vi} from 'vitest';
import '@helpers/peerIdPolyfill';
import {AppMessagesManager} from '@appManagers/appMessagesManager';

const peerId = (42).toPeerId(false);
const inputPeer = {_: 'inputPeerUser', user_id: 42, access_hash: 'hash'};

function createManager() {
    const manager = new AppMessagesManager();
    const processUpdateMessage = vi.fn();
    const dispatchEvent = vi.fn();
    const invokeApi = vi.fn();
    const invokeApiSingle = vi.fn();
    const invokeApiSingleProcess = vi.fn(({processResult}) => processResult({
        _: 'messages.searchResultsCalendar',
        count: 0,
        periods: [],
        messages: [],
        chats: [],
        users: []
    }));
    Object.assign(manager, {
        apiManager: {invokeApi, invokeApiSingle, invokeApiSingleProcess},
        apiUpdatesManager: {processUpdateMessage},
        appPeersManager: {
            getInputPeerById: vi.fn(() => inputPeer),
            getInputDialogPeerById: vi.fn(() => ({_: 'inputDialogPeer', peer: inputPeer})),
            saveApiPeers: vi.fn()
        },
        rootScope: {dispatchEvent},
        saveApiResult: vi.fn(),
        saveMessages: vi.fn(),
        dialogsStorage: {handleDialogsPinned: vi.fn()}
    });
    return {manager, invokeApi, invokeApiSingle, invokeApiSingleProcess, processUpdateMessage, dispatchEvent};
}

describe('AppMessagesManager messaging parity wrappers', () => {
    it('loads selected scheduled messages into the scheduled storage', async() => {
        const {manager, invokeApiSingleProcess} = createManager();
        const storage = new Map;
        const result = {
            _: 'messages.messages',
            messages: [{_: 'message', id: 7, pFlags: {}}],
            chats: [],
            users: []
        };
        manager.appUsersManager = {saveApiUsers: vi.fn()};
        manager.appChatsManager = {saveApiChats: vi.fn()};
        manager.getScheduledMessagesStorage = vi.fn(() => storage);
        manager.saveMessages = vi.fn();
        invokeApiSingleProcess.mockImplementation(({processResult}) => Promise.resolve(processResult(result)));

        await manager.getScheduledMessagesByIds(peerId, [7]);

        expect(invokeApiSingleProcess).toHaveBeenCalledWith(expect.objectContaining({
            method: 'messages.getScheduledMessages',
            params: {peer: inputPeer, id: [7]}
        }));
        expect(manager.saveMessages).toHaveBeenCalledWith(result.messages, {storage, isScheduled: true});
    });

    it('reports delivered message ids with the optional push flag', async() => {
        const {manager, invokeApiSingle} = createManager();
        manager.getMessageByPeer = vi.fn(() => undefined);
        manager.isEphemeralMessage = vi.fn(() => false);
        invokeApiSingle.mockResolvedValue(true);

        await manager.reportMessagesDelivery(peerId, [7, 8], {push: true});

        expect(invokeApiSingle).toHaveBeenCalledWith('messages.reportMessagesDelivery', {
            flags: 1,
            push: true,
            peer: inputPeer,
            id: [7, 8]
        });
    });

    it('sets chat theme and wallpaper using the official flag layout', async() => {
        const {manager, invokeApi, processUpdateMessage} = createManager();
        const updates = {_: 'updates', updates: []};
        invokeApi.mockResolvedValue(updates);

        await manager.setChatTheme(peerId, '🌙');
        expect(invokeApi).toHaveBeenNthCalledWith(1, 'messages.setChatTheme', {
            peer: inputPeer,
            theme: {_: 'inputChatTheme', emoticon: '🌙'}
        });
        await manager.setChatWallPaper(peerId, {
            forBoth: true,
            wallpaper: {_: 'inputWallPaperSlug', slug: 'paper'},
            settings: {_: 'wallPaperSettings', pFlags: {blur: true}}
        });
        expect(invokeApi).toHaveBeenNthCalledWith(2, 'messages.setChatWallPaper', {
            flags: 13,
            for_both: true,
            revert: undefined,
            peer: inputPeer,
            wallpaper: {_: 'inputWallPaperSlug', slug: 'paper'},
            settings: {_: 'wallPaperSettings', pFlags: {blur: true}},
            id: undefined
        });
        expect(processUpdateMessage).toHaveBeenCalledTimes(2);
    });

    it('sends screenshot notifications and deletes custom poll answers through Updates', async() => {
        const {manager, invokeApi, invokeApiSingle, processUpdateMessage} = createManager();
        const updates = {_: 'updates', updates: []};
        invokeApi.mockResolvedValue(updates);
        invokeApiSingle.mockResolvedValue(updates);
        const replyTo = {_: 'inputReplyToMessage', reply_to_msg_id: 7};

        await manager.sendScreenshotNotification({peerId, replyTo, randomId: '11'});
        expect(invokeApi).toHaveBeenCalledWith('messages.sendScreenshotNotification', {
            peer: inputPeer,
            reply_to: replyTo,
            random_id: '11'
        });
        await manager.deletePollAnswer({peerId, mid: 9, option: new Uint8Array([1, 2])});
        expect(invokeApiSingle).toHaveBeenCalledWith('messages.deletePollAnswer', {
            peer: inputPeer,
            msg_id: 9,
            option: new Uint8Array([1, 2])
        });
        expect(processUpdateMessage).toHaveBeenCalledTimes(2);
    });

    it('covers unread marks, pinned order and folder-tag toggles', async() => {
        const {manager, invokeApi, invokeApiSingle, dispatchEvent} = createManager();
        invokeApi.mockResolvedValue({_: 'boolTrue'});
        invokeApiSingle.mockResolvedValue([{_: 'dialogPeer', peer: {_: 'peerUser', user_id: 42}}]);

        await manager.getDialogUnreadMarks({parentPeerId: peerId});
        expect(invokeApiSingle).toHaveBeenCalledWith('messages.getDialogUnreadMarks', {
            flags: 1,
            parent_peer: inputPeer
        });
        await manager.reorderPinnedDialogs({folderId: 1, order: [peerId]});
        expect(invokeApi).toHaveBeenCalledWith('messages.reorderPinnedDialogs', {
            flags: 1,
            force: true,
            folder_id: 1,
            order: [{_: 'inputDialogPeer', peer: inputPeer}]
        });
        await manager.toggleDialogFilterTags(false);
        expect(invokeApi).toHaveBeenCalledWith('messages.toggleDialogFilterTags', {
            enabled: {_: 'boolFalse'}
        });
        expect(dispatchEvent).toHaveBeenCalledWith('dialog_filter_tags', {
            enabled: false,
            result: {_: 'boolTrue'}
        });
    });

    it('serializes rich translation/AI and search calendar/position requests', async() => {
        const {manager, invokeApiSingle, invokeApiSingleProcess} = createManager();
        invokeApiSingle.mockResolvedValue({_: 'messages.translatedRichMessage', result: []});
        await manager.translateRichMessage({
            peerId,
            mids: [7, 8],
            toLang: 'es',
            tone: 'formal'
        });
        expect(invokeApiSingle).toHaveBeenCalledWith('messages.translateRichMessage', {
            flags: 5,
            peer: inputPeer,
            id: [7, 8],
            text: undefined,
            to_lang: 'es',
            tone: 'formal'
        });

        await manager.composeRichMessageWithAI({text: 'hello', proofread: true, translateToLang: 'pt'});
        expect(invokeApiSingle).toHaveBeenCalledWith('messages.composeRichMessageWithAI', {
            flags: 19,
            proofread: true,
            emojify: undefined,
            text: {_: 'inputRichMessageMarkdown', markdown: 'hello'},
            translate_to_lang: 'pt',
            tone: undefined
        });

        await manager.getSearchResultsCalendar({peerId, offsetId: 10, offsetDate: 20});
        expect(invokeApiSingleProcess).toHaveBeenCalledWith(expect.objectContaining({
            method: 'messages.getSearchResultsCalendar',
            params: expect.objectContaining({offset_id: 10, offset_date: 20})
        }));
        invokeApiSingle.mockResolvedValue({_: 'messages.searchResultsPositions', count: 0, positions: []});
        await manager.getSearchResultsPositions({peerId, limit: 100});
        expect(invokeApiSingle).toHaveBeenCalledWith('messages.getSearchResultsPositions', expect.objectContaining({limit: 100}));
    });

    it('does not send empty scheduled-message batches and returns Updates', async() => {
        const {manager, invokeApi, processUpdateMessage} = createManager();
        const updates = {_: 'updates', updates: []};
        invokeApi.mockResolvedValue(updates);

        await expect(manager.sendScheduledMessages(peerId, [])).resolves.toBeUndefined();
        expect(invokeApi).not.toHaveBeenCalled();
        await expect(manager.deleteScheduledMessages(peerId, [3])).resolves.toBe(updates);
        expect(processUpdateMessage).toHaveBeenCalledWith(updates);
    });
});
