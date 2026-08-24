import getEmojiEntityFromEmoji from '@lib/richTextProcessor/getEmojiEntityFromEmoji';
import emojiRegExp from '@vendor/emoji/regex';
const EMOJI_REG_EXP = new RegExp(`(^${emojiRegExp})`);
export default function getAbbreviation(str, onlyFirst = false) {
    const splitted = (str || '').trim().split(' ');
    if (!splitted[0])
        return { text: '', entities: [] };
    const entities = [];
    const firstEmojiMatch = splitted[0].match(EMOJI_REG_EXP);
    const first = (firstEmojiMatch === null || firstEmojiMatch === void 0 ? void 0 : firstEmojiMatch[0]) || splitted[0][0];
    if (firstEmojiMatch) {
        entities.push(getEmojiEntityFromEmoji(first));
    }
    const length = splitted.length;
    if (onlyFirst || length === 1)
        return { text: first, entities };
    const lastEmojiMatch = splitted[length - 1].match(EMOJI_REG_EXP);
    const last = (lastEmojiMatch === null || lastEmojiMatch === void 0 ? void 0 : lastEmojiMatch[0]) || splitted[length - 1][0];
    if (lastEmojiMatch) {
        entities.push(Object.assign(Object.assign({}, getEmojiEntityFromEmoji(last)), { offset: first.length }));
    }
    return { text: first + last, entities };
}
