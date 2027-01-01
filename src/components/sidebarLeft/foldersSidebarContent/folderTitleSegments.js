import backend from '@backend';
import {EntityKind} from '@backend/model';

export function segmentFolderTitle(title) {
  const text = title?.text || '';
  const entities = (title?.entities || [])
  .map((entity, index) => ({entity, index}))
  .filter(({entity}) => backend.model.entity.kind(entity) === EntityKind.CUSTOM_EMOJI)
  .sort((a, b) => a.entity.offset - b.entity.offset || a.index - b.index);
  const segments = [];
  let offset = 0;

  for(const {entity, index} of entities) {
    const end = entity.offset + entity.length;
    if(entity.offset < offset || entity.offset < 0 || entity.length <= 0 || end > text.length)
      continue;
    if(entity.offset > offset)
      segments.push({type: 'text', key: `text:${offset}:${entity.offset}`, text: text.slice(offset, entity.offset)});
    const documentId = backend.model.media.customEmojiId(entity);
    segments.push({
      type:       'customEmoji',
      documentId,
      key:        `${entity.offset}:${entity.length}:${documentId}:${index}`,
      text:       text.slice(entity.offset, end)
    });
    offset = end;
  }

  if(offset < text.length || !segments.length)
    segments.push({type: 'text', key: `text:${offset}:${text.length}`, text: text.slice(offset)});
  return segments;
}
