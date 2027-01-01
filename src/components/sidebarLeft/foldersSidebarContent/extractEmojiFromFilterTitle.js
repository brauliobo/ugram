import parseEntities from '@lib/richTextProcessor/parseEntities';
import backend from '@backend';
import {EntityKind} from '@backend/model';

function canBeRemoved(len, entity) {
  return entity.offset === 0 || entity.offset + entity.length === len;
}

export default function extractEmojiFromFilterTitle(textWithEntities) {
  const {text, entities} = textWithEntities;
  const emojis = entities.filter((entity) => backend.model.entity.kind(entity) === EntityKind.CUSTOM_EMOJI);
  const otherEmojis = parseEntities(text).filter((entity) => backend.model.entity.kind(entity) === EntityKind.EMOJI);
  const includedEmojis = emojis.length ? emojis : otherEmojis;
  const [emojiEntity] = includedEmojis;
  if(includedEmojis.length !== 1 || !canBeRemoved(text.length, emojiEntity))
    return {
      text: textWithEntities
    };
  const resultingTextWithEntities = backend.model.entity.createTextWithEntities(
    (text.slice(0, emojiEntity.offset) + text.slice(emojiEntity.offset + emojiEntity.length)).trim(),
    []
  );
  let docId;
  let emoji;
  const kind = backend.model.entity.kind(emojiEntity);
  if(kind === EntityKind.CUSTOM_EMOJI)
    docId = backend.model.media.customEmojiId(emojiEntity);
  if(kind === EntityKind.EMOJI)
    emoji = text.slice(emojiEntity.offset, emojiEntity.offset + emojiEntity.length);
  return {
    text: resultingTextWithEntities,
    docId,
    emoji
  };
}
