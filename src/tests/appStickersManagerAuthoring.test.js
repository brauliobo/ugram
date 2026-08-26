import '@helpers/peerIdPolyfill';
import {AppStickersManager} from '@appManagers/appStickersManager';

function createManager() {
    const manager = new AppStickersManager();
    const invokeApi = vi.fn();
    const dispatchEvent = vi.fn();
    Object.assign(manager, {
        apiManager: {invokeApi},
        appDocsManager: {saveDoc: vi.fn((doc) => doc)},
        appUsersManager: {getUserInput: vi.fn((id) => ({_: 'inputUser', user_id: id, access_hash: 'hash'}))},
        rootScope: {dispatchEvent, myId: (42).toPeerId(false)},
        storage: {
            delete: vi.fn(),
            getFromCache: vi.fn(),
            setToCache: vi.fn()
        },
        saveStickerSet: vi.fn()
    });
    manager.clear(true);
    manager.apiManager.invokeApi = invokeApi;
    manager.appDocsManager = {saveDoc: vi.fn((doc) => doc)};
    manager.appUsersManager = {getUserInput: vi.fn((id) => ({_: 'inputUser', user_id: id, access_hash: 'hash'}))};
    manager.rootScope = {dispatchEvent, myId: (42).toPeerId(false)};
    manager.storage = {
        delete: vi.fn(),
        getFromCache: vi.fn(),
        setToCache: vi.fn()
    };
    manager.saveStickerSet = vi.fn();
    return manager;
}

const stickerSet = (id) => ({
    _: 'stickerSet',
    access_hash: `hash-${id}`,
    count: 1,
    id,
    short_name: `set_${id}`,
    title: `Set ${id}`
});

const document = (id) => ({
    _: 'document',
    access_hash: `doc-${id}`,
    file_reference: new Uint8Array([id]),
    id
});

describe('AppStickersManager authoring contracts', () => {
    it('pages authored sets by the last set id and preserves covers', async() => {
        const manager = createManager();
        const pages = [
            {_: 'messages.myStickers', count: 3, sets: [{_: 'stickerSetCovered', cover: document(101), set: stickerSet(10)}, {_: 'stickerSetCovered', cover: document(102), set: stickerSet(5)}]},
            {_: 'messages.myStickers', count: 3, sets: [{_: 'stickerSetCovered', cover: document(103), set: stickerSet(2)}]}
        ];
        manager.apiManager.invokeApi.mockImplementation(async(method, params) => {
            expect(method).toBe('messages.getMyStickers');
            return params.offset_id === 0 ? pages[0] : pages[1];
        });

        const result = await manager.getMyStickerSets();

        expect(result.count).toBe(3);
        expect(result.sets.map(({set}) => set.id)).toEqual([10, 5, 2]);
        expect(manager.appDocsManager.saveDoc).toHaveBeenCalledTimes(3);
        expect(manager.apiManager.invokeApi.mock.calls.map(([, params]) => params.offset_id)).toEqual([0, 5]);
    });

    it('sends exact create and item flags and serializes mutations', async() => {
        const manager = createManager();
        const thumb = document(20);
        const source = document(21);
        const replacement = document(22);
        const fullSet = {_: 'messages.stickerSet', documents: [], keywords: [], packs: [], set: stickerSet(7)};
        manager.apiManager.invokeApi.mockResolvedValue(fullSet);

        await manager.createStickerSet({
            emojis: true,
            masks: true,
            shortName: 'owned_set',
            software: 'ugram',
            stickers: [{_: 'inputStickerSetItem', document: {_: 'inputDocument', id: 1}, emoji: '😀'}],
            textColor: true,
            thumb,
            title: 'Owned Set'
        });
        await manager.addStickerToSet({
            document: source,
            emoji: '😀',
            keywords: 'happy,face',
            maskCoords: {_: 'maskCoords', n: 1, zoom: 1, x: 0, y: 0},
            stickerSet: stickerSet(7)
        });
        const rename = manager.renameStickerSet({stickerSet: stickerSet(7), title: 'Renamed'});
        const replace = manager.replaceSticker({document: source, emoji: '😃', keywords: 'joy', newDocument: replacement});
        await Promise.all([rename, replace]);

        expect(manager.apiManager.invokeApi).toHaveBeenNthCalledWith(1, 'stickers.createStickerSet', expect.objectContaining({
            flags: 109,
            short_name: 'owned_set',
            thumb: expect.objectContaining({_: 'inputDocument', id: 20})
        }));
        expect(manager.apiManager.invokeApi).toHaveBeenNthCalledWith(2, 'stickers.addStickerToSet', expect.objectContaining({
            sticker: expect.objectContaining({flags: 3, keywords: 'happy,face', mask_coords: expect.any(Object)})
        }));
        expect(manager.apiManager.invokeApi.mock.calls.map(([method]) => method)).toEqual([
            'stickers.createStickerSet',
            'stickers.addStickerToSet',
            'stickers.renameStickerSet',
            'stickers.replaceSticker'
        ]);
        expect(manager.rootScope.dispatchEvent).toHaveBeenCalledWith('sticker_set_updated', fullSet);
    });

    it('maps short-name checks and invalidates authored-set cache after deletion', async() => {
        const manager = createManager();
        manager.apiManager.invokeApi.mockRejectedValueOnce({type: 'SHORT_NAME_OCCUPIED'}).mockResolvedValueOnce({short_name: 'suggested'}).mockResolvedValueOnce(true);

        await expect(manager.checkShortName('taken')).resolves.toBe('taken');
        await expect(manager.suggestShortName('A title')).resolves.toBe('suggested');
        await manager.deleteStickerSet(stickerSet(9));

        expect(manager.apiManager.invokeApi).toHaveBeenLastCalledWith('stickers.deleteStickerSet', {
            stickerset: {_: 'inputStickerSetID', access_hash: 'hash-9', id: 9}
        });
        expect(manager.storage.delete).toHaveBeenCalledOnce();
        expect(manager.rootScope.dispatchEvent).toHaveBeenCalledWith('stickers_deleted', stickerSet(9));
    });

    it('changes sticker metadata with protocol-presence flags', async() => {
        const manager = createManager();
        const fullSet = {_: 'messages.stickerSet', documents: [], keywords: [], packs: [], set: stickerSet(8)};
        manager.apiManager.invokeApi.mockResolvedValue(fullSet);

        await manager.changeSticker({
            document: document(31),
            emoji: '😃',
            keywords: 'happy'
        });

        expect(manager.apiManager.invokeApi).toHaveBeenCalledWith('stickers.changeSticker', {
            flags: 5,
            sticker: expect.objectContaining({_: 'inputDocument', id: 31}),
            emoji: '😃',
            keywords: 'happy',
            mask_coords: undefined
        });
    });
});
