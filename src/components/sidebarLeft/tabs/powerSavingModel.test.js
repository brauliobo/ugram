import { POWER_SAVING_OPTIONS, isPowerSavingOptionChecked, updatePowerSavingOption } from '@components/sidebarLeft/tabs/powerSavingModel';
function settings(overrides = {}) {
    return Object.assign({ all: false, animations: false, avatar_animations: false, blur: false, chat: false, chat_background: false, chat_spoilers: false, effects: false, effects_premiumstickers: false, effects_reactions: false, effects_emoji: false, emoji: false, emoji_appear: false, emoji_messages: false, emoji_panel: false, gif: false, stickers: false, stickers_chat: false, stickers_panel: false, video: false }, overrides);
}
describe('power saving option model', () => {
    it('derives inverted leaf and grouped checked state', () => {
        const liteMode = settings({
            stickers_panel: true,
            stickers_chat: true,
            emoji_appear: true
        });
        const stickers = POWER_SAVING_OPTIONS.find((option) => option.key === 'stickers');
        const video = POWER_SAVING_OPTIONS.find((option) => option.key === 'video');
        expect(isPowerSavingOptionChecked(liteMode, video)).toBe(true);
        expect(isPowerSavingOptionChecked(liteMode, stickers)).toBe(false);
    });
    it('updates a group and preserves settings outside the rendered controls', () => {
        const liteMode = settings({ emoji: true });
        const effects = POWER_SAVING_OPTIONS.find((option) => option.key === 'effects');
        const nextLiteMode = updatePowerSavingOption(liteMode, effects, false);
        expect(nextLiteMode.effects).toBe(true);
        expect(nextLiteMode.effects_reactions).toBe(true);
        expect(nextLiteMode.effects_premiumstickers).toBe(true);
        expect(nextLiteMode.effects_emoji).toBe(true);
        expect(nextLiteMode.emoji).toBe(true);
        expect(liteMode.effects).toBe(false);
    });
    it('toggles animated profile pictures individually and via the chat group', () => {
        const chat = POWER_SAVING_OPTIONS.find((option) => option.key === 'chat');
        const avatars = chat.nested.find((option) => option.key === 'avatar_animations');
        expect(avatars).toBeDefined();

        const liteMode = settings();
        expect(isPowerSavingOptionChecked(liteMode, avatars)).toBe(true);
        expect(isPowerSavingOptionChecked(liteMode, chat)).toBe(true);

        const disabledAvatars = updatePowerSavingOption(liteMode, avatars, false);
        expect(disabledAvatars.avatar_animations).toBe(true);
        expect(isPowerSavingOptionChecked(disabledAvatars, avatars)).toBe(false);
        expect(isPowerSavingOptionChecked(disabledAvatars, chat)).toBe(false);

        const enabledChat = updatePowerSavingOption(disabledAvatars, chat, true);
        expect(enabledChat.avatar_animations).toBe(false);
        expect(isPowerSavingOptionChecked(enabledChat, avatars)).toBe(true);
    });
});
