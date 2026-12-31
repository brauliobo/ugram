import backend from '@backend';
import {EntityKind} from '@backend/model';
import getEmojiEntityFromEmoji from '@lib/richTextProcessor/getEmojiEntityFromEmoji';

export function getMessageEntityForEmojiWithDocId({docId, emoji}) {
  if(!docId) {
    return getEmojiEntityFromEmoji(emoji);
  }
  return backend.model.entity.create(EntityKind.CUSTOM_EMOJI, {
    document_id: docId,
    length: emoji?.length ?? 0,
    offset: 0
  });
}
