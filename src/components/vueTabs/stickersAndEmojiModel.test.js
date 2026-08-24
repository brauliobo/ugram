import { applyStickerSetOrder, moveStickerSetToTop, removeStickerSet, updateStickersAndEmojiSettings, upsertStickerSet } from '@components/vueTabs/stickersAndEmojiModel';
function stickerSet(id) {
    return {
        _: 'stickerSet',
        id,
        access_hash: id,
        title: `Set ${id}`,
        short_name: `set_${id}`,
        count: id,
        hash: id,
        pFlags: {}
    };
}
describe('stickers and emoji settings model', () => {
    it('updates sticker suggestion and emoji toggle settings immutably', () => {
        const settings = {
            stickers: {
                suggest: 'all',
                dynamicPackOrder: true,
                loop: true,
                hiddenGroupSets: {},
                hiddenGroupEmojiSets: {}
            },
            emoji: {
                suggest: true,
                big: true
            }
        };
        const next = updateStickersAndEmojiSettings(settings, ['stickers', 'suggest'], 'installed');
        const final = updateStickersAndEmojiSettings(next, ['emoji', 'big'], false);
        expect(settings.stickers.suggest).toBe('all');
        expect(settings.emoji.big).toBe(true);
        expect(final.stickers.suggest).toBe('installed');
        expect(final.emoji.big).toBe(false);
    });
    it('keeps installed pack updates and server order deterministic', () => {
        const first = stickerSet(1);
        const second = stickerSet(2);
        const third = stickerSet(3);
        expect(upsertStickerSet([first, second], third).map((set) => set.id)).toEqual([1, 2, 3]);
        expect(upsertStickerSet([first, second], third, true).map((set) => set.id)).toEqual([3, 1, 2]);
        expect(applyStickerSetOrder([first, second, third], [3, 1]).map((set) => set.id)).toEqual([3, 1, 2]);
        expect(moveStickerSetToTop([first, second, third], 2).map((set) => set.id)).toEqual([2, 1, 3]);
        expect(removeStickerSet([first, second, third], 1).map((set) => set.id)).toEqual([2, 3]);
    });
});
