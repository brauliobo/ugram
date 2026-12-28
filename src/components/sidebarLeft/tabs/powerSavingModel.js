export const POWER_SAVING_OPTIONS = [
    { key: 'all', label: 'LiteMode.EnableText' },
    { key: 'video', label: 'LiteMode.Key.video.Title' },
    { key: 'gif', label: 'LiteMode.Key.gif.Title' },
    {
        key: 'stickers',
        label: 'LiteMode.Key.stickers.Title',
        nested: [
            { key: 'stickers_panel', label: 'LiteMode.Key.stickers_panel.Title' },
            { key: 'stickers_chat', label: 'LiteMode.Key.stickers_chat.Title' },
            { key: 'emoji_appear', label: 'LiteMode.Key.emoji_appear.Title' }
        ]
    },
    {
        key: 'effects',
        label: 'LiteMode.Key.effects.Title',
        nested: [
            { key: 'effects_reactions', label: 'LiteMode.Key.effects_reactions.Title' },
            { key: 'effects_premiumstickers', label: 'LiteMode.Key.effects_premiumstickers.Title' },
            { key: 'effects_emoji', label: 'LiteMode.Key.effects_emoji.Title' }
        ]
    },
    {
        key: 'chat',
        label: 'LiteMode.Key.chat.Title',
        nested: [
            { key: 'chat_background', label: 'LiteMode.Key.chat_background.Title' },
            { key: 'chat_spoilers', label: 'LiteMode.Key.chat_spoilers.Title' },
            { key: 'avatar_animations', label: 'LiteMode.Key.avatar_animations.Title', fallbackLabel: 'Animated profile pictures' }
        ]
    },
    { key: 'animations', label: 'LiteMode.Key.animations.Title' },
    { key: 'blur', label: 'LiteMode.Key.blur.Title' }
];
export function isPowerSavingOptionChecked(liteMode, option) {
    if (option.key === 'all') {
        return liteMode.all;
    }
    if (option.nested) {
        return option.nested.every((nestedOption) => isPowerSavingOptionChecked(liteMode, nestedOption));
    }
    return !liteMode[option.key];
}
function setPowerSavingOption(nextLiteMode, option, checked) {
    var _a;
    nextLiteMode[option.key] = option.key === 'all' ? checked : !checked;
    (_a = option.nested) === null || _a === void 0 ? void 0 : _a.forEach((nestedOption) => setPowerSavingOption(nextLiteMode, nestedOption, checked));
}
export function updatePowerSavingOption(liteMode, option, checked) {
    const nextLiteMode = Object.assign({}, liteMode);
    setPowerSavingOption(nextLiteMode, option, checked);
    return nextLiteMode;
}
