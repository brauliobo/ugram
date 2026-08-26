import {describe, expect, it, vi} from 'vitest';
import {AppEmojiManager} from '@appManagers/appEmojiManager';

function createManager({invokeApi = vi.fn(), invokeApiSingle = vi.fn(), invokeApiSingleProcess = vi.fn()} = {}) {
    const manager = new AppEmojiManager();
    Object.assign(manager, {
        apiManager: {invokeApi, invokeApiSingle, invokeApiSingleProcess},
        appStateManager: {
            storage: {
                get: vi.fn().mockResolvedValue(undefined),
                set: vi.fn()
            }
        },
        getCustomEmojiDocument: vi.fn(async(id) => ({id}))
    });
    return {manager, invokeApi, invokeApiSingle, invokeApiSingleProcess};
}

describe('AppEmojiManager catalog wrappers', () => {
    it('seeds keyword storage through messages.getEmojiKeywords', async() => {
        const invokeApiSingle = vi.fn().mockResolvedValue({
            _: 'emojiKeywordsDifference',
            version: 4,
            keywords: []
        });
        const {manager} = createManager({invokeApiSingle});

        const pack = await manager.getEmojiKeywords('en');

        expect(pack.version).toBe(4);
        expect(invokeApiSingle).toHaveBeenCalledWith('messages.getEmojiKeywords', {lang_code: 'en'});
    });

    it('loads keyword languages and deduplicates language codes', async() => {
        const invokeApiSingleProcess = vi.fn().mockResolvedValue([
            {_: 'emojiLanguage', lang_code: 'en'}
        ]);
        const {manager} = createManager({invokeApiSingleProcess});

        await manager.getEmojiKeywordsLanguages(['en', 'en', 'pt']);

        expect(invokeApiSingleProcess).toHaveBeenCalledWith(expect.objectContaining({
            method: 'messages.getEmojiKeywordsLanguages',
            params: {lang_codes: ['en', 'pt']}
        }));
    });

    it('uses the sticker-specific emoji groups endpoint', async() => {
        const invokeApiSingleProcess = vi.fn(({processResult}) => Promise.resolve(processResult({
            _: 'messages.emojiGroups',
            hash: 7,
            groups: [{_: 'emojiGroup', title: 'Animals', icon_emoji_id: 1, emoticons: ['🐱']}]
        })));
        const {manager} = createManager({invokeApiSingleProcess});

        const groups = await manager.getEmojiStickerGroups(7);

        expect(invokeApiSingleProcess).toHaveBeenCalledWith(expect.objectContaining({
            method: 'messages.getEmojiStickerGroups',
            params: {hash: 7}
        }));
        expect(groups[0].group.title).toBe('Animals');
    });

    it('gets the language-specific emoji asset URL through the manager', async() => {
        const invokeApiSingle = vi.fn().mockResolvedValue({
            _: 'emojiURL',
            url: 'https://cdn.example/emoji'
        });
        const {manager} = createManager({invokeApiSingle});

        const result = await manager.getEmojiURL('pt-br');

        expect(invokeApiSingle).toHaveBeenCalledWith('messages.getEmojiURL', {
            lang_code: 'pt-br'
        });
        expect(result.url).toBe('https://cdn.example/emoji');
    });
});
