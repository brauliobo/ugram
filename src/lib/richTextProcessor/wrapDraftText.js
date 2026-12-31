import backend from '@backend';
import {EntityKind} from '@backend/model';
import rootScope from '@lib/rootScope';
import wrapRichText from '@lib/richTextProcessor/wrapRichText';

export default function wrapDraftText(text, options = {}) {
  if(!text) {
    return wrapRichText('');
  }
  const entityModel = backend.model.entity;
  let entities = options.entities;
  if(entities && !rootScope.premium && options.wrappingForPeerId !== rootScope.myId) {
    entities = entities.filter((entity) => entityModel.kind(entity) !== EntityKind.CUSTOM_EMOJI);
  }
  const fragment = wrapRichText(text, Object.assign({}, options, {
    entities,
    noLinks: true,
    wrappingDraft: true,
    passEntities: {
      [EntityKind.TEXT_URL]: true,
      [EntityKind.MENTION_NAME]: true
    }
  }));
  return fragment;
}
