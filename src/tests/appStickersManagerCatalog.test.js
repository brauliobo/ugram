import {describe, expect, it, vi} from 'vitest';
import {AppStickersManager} from '@appManagers/appStickersManager';

function createManager({invokeApi = vi.fn().mockResolvedValue(true), invokeApiHashable, invokeApiSingle = invokeApi} = {}) {
    const manager = new AppStickersManager();
    Object.assign(manager, {
        apiManager: {
            invokeApi,
            invokeApiSingle,
            invokeApiHashable
        },
        appDocsManager: {
            saveDoc: vi.fn((doc) => doc)
        },
        storage: {
            getFromCache: vi.fn(),
            setToCache: vi.fn(),
            set: vi.fn()
        }
    });
    manager.clear(true);
    return {manager, invokeApi, invokeApiHashable};
}

describe('AppStickersManager reaction and emoji catalog wrappers', () => {
    it('clears recent reactions through the stickers manager', async() => {
        const {manager, invokeApi} = createManager();

        await expect(manager.clearRecentReactions()).resolves.toBe(true);

        expect(invokeApi).toHaveBeenCalledWith('messages.clearRecentReactions');
    });

    it('caches featured emoji stickers and tracks unread set ids', async() => {
        const result = {
            _: 'messages.featuredStickers',
            hash: 15,
            sets: [],
            unread: [101, 202]
        };
        const invokeApiHashable = vi.fn(({processResult}) => Promise.resolve(processResult(result)));
        const {manager} = createManager({invokeApiHashable});

        const first = await manager.getFeaturedEmojiStickersPage();
        const second = await manager.getFeaturedEmojiStickersPage();

        expect(second).toBe(first);
        expect(manager.featuredEmojiStickersUnread).toEqual(new Set([101, 202]));
        expect(invokeApiHashable).toHaveBeenCalledOnce();
        expect(invokeApiHashable).toHaveBeenCalledWith(expect.objectContaining({
            method: 'messages.getFeaturedEmojiStickers',
            params: {hash: 0}
        }));
    });

    it('refreshes featured emoji stickers when overwrite is requested', async() => {
        const responses = [
            {_: 'messages.featuredStickers', hash: 1, sets: [], unread: [7]},
            {_: 'messages.featuredStickers', hash: 2, sets: [], unread: [8]}
        ];
        const invokeApiHashable = vi.fn(({processResult}) => Promise.resolve(processResult(responses.shift())));
        const {manager} = createManager({invokeApiHashable});

        await manager.getFeaturedEmojiStickersPage();
        const refreshed = await manager.getFeaturedEmojiStickersPage({hash: 1, overwrite: true});

        expect(refreshed.hash).toBe(2);
        expect(manager.featuredEmojiStickersUnread).toEqual(new Set([8]));
        expect(invokeApiHashable).toHaveBeenNthCalledWith(2, expect.objectContaining({
            method: 'messages.getFeaturedEmojiStickers',
            params: {hash: 1},
            overwrite: true
        }));
    });

    it('passes search sticker catalog parameters through the manager', async() => {
        const result = {_: 'messages.foundStickers', hash: 3, stickers: []};
        const invokeApiHashable = vi.fn(({processResult}) => Promise.resolve(processResult(result)));
        const {manager} = createManager({invokeApiHashable});

        await manager.searchStickersPage({
            query: 'cat',
            emojis: true,
            emoticon: '🐱',
            langCodes: ['en'],
            offset: 20,
            limit: 15,
            hash: 9
        });

        expect(invokeApiHashable).toHaveBeenCalledWith(expect.objectContaining({
            method: 'messages.searchStickers',
            params: {
                flags: 1,
                emojis: true,
                q: 'cat',
                emoticon: '🐱',
                lang_code: ['en'],
                offset: 20,
                limit: 15,
                hash: 9
            }
        }));
    });

    it('uses the server bulk toggle for archive operations', async() => {
        const {manager, invokeApi} = createManager();

        await manager.toggleStickerSets([{id: 11, access_hash: 'hash'}], {archive: true});

        expect(invokeApi).toHaveBeenCalledWith('messages.toggleStickerSets', {
            flags: 2,
            uninstall: undefined,
            archive: true,
            unarchive: undefined,
            stickersets: [{_: 'inputStickerSetID', id: 11, access_hash: 'hash'}]
        });
    });
});
