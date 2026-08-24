import parseEntities from '@lib/richTextProcessor/parseEntities';
function canBeRemoved(len, entity) {
    return entity.offset === 0 || entity.offset + entity.length === len;
}
export default function extractEmojiFromFilterTitle(textWithEntities) {
    const { text, entities } = textWithEntities;
    const emojis = entities.filter(entity => entity._ === 'messageEntityCustomEmoji');
    const otherEmojis = parseEntities(text).filter(entity => entity._ === 'messageEntityEmoji');
    const includedEmojis = emojis.length ? emojis : otherEmojis;
    const [emojiEntity] = includedEmojis;
    if (includedEmojis.length !== 1 || !canBeRemoved(text.length, emojiEntity))
        return {
            text: textWithEntities
        };
    const resultingTextWithEntities = {
        _: 'textWithEntities',
        text: (text.slice(0, emojiEntity.offset) + text.slice(emojiEntity.offset + emojiEntity.length)).trim(),
        entities: []
    };
    let docId;
    let emoji;
    if (emojiEntity._ === 'messageEntityCustomEmoji')
        docId = emojiEntity.document_id;
    if (emojiEntity._ === 'messageEntityEmoji')
        emoji = text.slice(emojiEntity.offset, emojiEntity.offset + emojiEntity.length);
    return {
        text: resultingTextWithEntities,
        docId,
        emoji
    };
}
