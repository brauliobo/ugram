import {describe, expect, it, vi} from 'vitest';
import AppGamesManager from '@appManagers/appGamesManager';

describe('AppGamesManager emoji game catalog', () => {
    it('deduplicates emoji game info reads and preserves server constructors', async() => {
        const invokeApiSingleProcess = vi.fn().mockResolvedValue({
            _: 'messages.emojiGameDiceInfo',
            game_hash: 'hash',
            prev_stake: '1',
            current_streak: 2,
            params: [1, 2],
            plays_left: 3
        });
        const manager = new AppGamesManager();
        manager.apiManager = {invokeApiSingleProcess};

        const first = await manager.getEmojiGameInfo();
        const second = await manager.getEmojiGameInfo();

        expect(second).toBe(first);
        expect(invokeApiSingleProcess).toHaveBeenCalledOnce();
        expect(invokeApiSingleProcess).toHaveBeenCalledWith(expect.objectContaining({
            method: 'messages.getEmojiGameInfo',
            params: {}
        }));
    });
});
