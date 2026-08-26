import AppExportManager from '@appManagers/appExportManager';

function createManager() {
    const manager = new AppExportManager();
    Object.assign(manager, {
        apiManager: {invokeApi: vi.fn(), invokeApiSingle: vi.fn()},
        appMessagesManager: {saveMessages: vi.fn()},
        appPeersManager: {
            getInputPeerById: vi.fn(() => ({_: 'inputPeerUser', user_id: 17, access_hash: 'hash'})),
            saveApiPeers: vi.fn()
        },
        rootScope: {dispatchEvent: vi.fn()}
    });
    manager.after();
    return manager;
}

describe('AppExportManager contracts', () => {
    it('initializes and finishes a takeout session with exact flags', async() => {
        const manager = createManager();
        const session = {_: 'account.takeout', id: 99};
        manager.apiManager.invokeApi.mockResolvedValueOnce(session).mockResolvedValueOnce({_: 'boolTrue'});

        await expect(manager.initTakeoutSession({
            contacts: true,
            fileMaxSize: 1024,
            files: true,
            messageChannels: true,
            messageChats: true,
            messageMegagroups: true,
            messageUsers: true
        })).resolves.toBe(session);
        expect(manager.apiManager.invokeApi).toHaveBeenNthCalledWith(1, 'account.initTakeoutSession', {
            contacts: true,
            file_max_size: 1024,
            files: true,
            flags: 63,
            message_channels: true,
            message_chats: true,
            message_megagroups: true,
            message_users: true
        });
        await expect(manager.finishTakeoutSession(true)).resolves.toEqual({_: 'boolTrue'});
        expect(manager.apiManager.invokeApi).toHaveBeenNthCalledWith(2, 'account.finishTakeoutSession', {flags: 1, success: true});
        expect(manager.getTakeoutSession()).toBeUndefined();
    });

    it('falls back to one complete range and wraps requests in takeout', async() => {
        const manager = createManager();
        manager.apiManager.invokeApi.mockResolvedValueOnce([]);
        await expect(manager.getSplitRanges()).resolves.toEqual([{_: 'messageRange', min_id: 1, max_id: 2147483647}]);

        manager.takeoutSession = {id: 77};
        manager.apiManager.invokeApi.mockResolvedValueOnce({ok: true});
        await expect(manager.invokeWithTakeout('messages.getHistory', {limit: 100})).resolves.toEqual({ok: true});
        const [, params, options] = manager.apiManager.invokeApi.mock.calls.at(-1);
        const serializer = {storeMethod: vi.fn(() => 'messages.Messages')};
        expect(params.takeout_id).toBe(77);
        expect(params.query(serializer)).toBe('messages.Messages');
        expect(serializer.storeMethod).toHaveBeenCalledWith('messages.getHistory', {limit: 100});
        expect(options).toEqual({});

        manager.apiManager.invokeApi.mockResolvedValueOnce({_: 'messages.messages', chats: [], messages: [{id: 1}], users: []});
        await manager.getTakeoutHistory({limit: 1, peerId: 17});
        expect(manager.appPeersManager.saveApiPeers).toHaveBeenCalledOnce();
        expect(manager.appMessagesManager.saveMessages).toHaveBeenCalledWith([{id: 1}]);
    });

    it('requires a file size when files are requested', async() => {
        const manager = createManager();
        await expect(manager.initTakeoutSession({files: true})).rejects.toThrow('FILE_MAX_SIZE_REQUIRED');
        expect(manager.apiManager.invokeApi).not.toHaveBeenCalled();
    });

    it('paginates takeout history by the lowest message id and deduplicates collection', async() => {
        const manager = createManager();
        const pages = [
            {messages: [{id: 5}, {id: 4}]},
            {messages: [{id: 4}, {id: 3}]},
            {messages: [{id: 2}]}
        ];
        manager.getTakeoutHistory = vi.fn(({offsetId}) => Promise.resolve({0: pages[0], 4: pages[1], 3: pages[2]}[offsetId]));
        const result = await manager.collectTakeoutHistory({limit: 2, peerId: 17});
        expect(manager.getTakeoutHistory).toHaveBeenNthCalledWith(1, {limit: 2, peerId: 17, offsetId: 0}, {});
        expect(manager.getTakeoutHistory).toHaveBeenNthCalledWith(2, {limit: 2, peerId: 17, offsetId: 4}, {});
        expect(manager.getTakeoutHistory).toHaveBeenNthCalledWith(3, {limit: 2, peerId: 17, offsetId: 3}, {});
        expect(result.messages).toEqual([{id: 5}, {id: 4}, {id: 3}, {id: 2}]);
    });

    it('routes history import methods through their exact manager contracts', async() => {
        const manager = createManager();
        manager.apiManager.invokeApiSingle.mockResolvedValue({_: 'boolTrue'});
        const media = {_: 'inputMediaEmpty'};
        const file = {_: 'inputFile', id: 1};
        await manager.checkHistoryImport('head');
        await manager.checkHistoryImportPeer(17);
        await manager.initHistoryImport({peerId: 17, file, mediaCount: 2});
        await manager.uploadImportedMedia({peerId: 17, importId: 99, fileName: 'photo.jpg', media});
        await manager.startHistoryImport({peerId: 17, importId: 99});
        expect(manager.apiManager.invokeApiSingle.mock.calls).toEqual([
            ['messages.checkHistoryImport', {import_head: 'head'}],
            ['messages.checkHistoryImportPeer', {peer: {_: 'inputPeerUser', user_id: 17, access_hash: 'hash'}}],
            ['messages.initHistoryImport', {peer: {_: 'inputPeerUser', user_id: 17, access_hash: 'hash'}, file, media_count: 2}],
            ['messages.uploadImportedMedia', {peer: {_: 'inputPeerUser', user_id: 17, access_hash: 'hash'}, import_id: 99, file_name: 'photo.jpg', media}],
            ['messages.startHistoryImport', {peer: {_: 'inputPeerUser', user_id: 17, access_hash: 'hash'}, import_id: 99}]
        ]);
    });
});
