import EmojiSkinToneTemplates from '@config/emojiSkinTone';
import { EMOJI_TONE_MODIFIERS, emojiFromCodePoints, encodeEmoji, getEmojiToneIndex, getEmojiToneIndexes, removeEmojiTone } from '@vendor/emoji';
function getNormalizedKey(emoji) {
    return encodeEmoji(emoji).replace(/-?fe0f/g, '');
}
export function getEmojiSkinToneVariants(emoji) {
    const baseKey = getNormalizedKey(removeEmojiTone(emoji));
    const template = EmojiSkinToneTemplates[baseKey];
    if (!template) {
        return;
    }
    const baseEmoji = emojiFromCodePoints(baseKey);
    const variants = [
        baseEmoji,
        ...EMOJI_TONE_MODIFIERS.map((tone) => template.split(EMOJI_TONE_MODIFIERS[0]).join(tone))
    ];
    return {
        baseEmoji,
        variants
    };
}
export function getEmojiSkinToneBase(emoji) {
    var _a;
    return ((_a = getEmojiSkinToneVariants(emoji)) === null || _a === void 0 ? void 0 : _a.baseEmoji) || emoji;
}
export function getEmojiSkinTone(emoji) {
    const tones = getEmojiToneIndexes(emoji);
    if (!tones.length || !tones.every((tone) => tone === tones[0])) {
        return 0;
    }
    return getEmojiToneIndex(emoji);
}
