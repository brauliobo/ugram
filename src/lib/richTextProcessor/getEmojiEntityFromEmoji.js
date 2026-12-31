import backend from '@backend';
import {EntityKind} from '@backend/model';
import {toCodePoints} from '@vendor/emoji';

export default function getEmojiEntityFromEmoji(emoji) {
  return backend.model.entity.create(EntityKind.EMOJI, {
    offset: 0,
    length: emoji.length,
    unicode: toCodePoints(emoji).join('-').replace(/-?fe0f/g, '')
  });
}
