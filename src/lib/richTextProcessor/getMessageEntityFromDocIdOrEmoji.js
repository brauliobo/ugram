import getEmojiEntityFromEmoji from '@lib/richTextProcessor/getEmojiEntityFromEmoji';
export function getMessageEntityForEmojiWithDocId({ docId, emoji }) {
    var _a;
    if (!docId)
        return getEmojiEntityFromEmoji(emoji);
    return {
        _: 'messageEntityCustomEmoji',
        document_id: docId,
        length: (_a = emoji === null || emoji === void 0 ? void 0 : emoji.length) !== null && _a !== void 0 ? _a : 0,
        offset: 0
    };
}
