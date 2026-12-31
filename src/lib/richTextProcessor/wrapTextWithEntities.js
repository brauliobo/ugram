import backend from '@backend';
import {EntityKind} from '@backend/model';
import mergeEntities from '@lib/richTextProcessor/mergeEntities';
import wrapMessageEntities from '@lib/richTextProcessor/wrapMessageEntities';

export default function wrapTextWithEntities(textWithEntities) {
  const entityModel = backend.model.entity;
  const {message, entities, myEntities} = wrapMessageEntities(textWithEntities.text, textWithEntities.entities);
  const totalEntities = mergeEntities(entities, myEntities.filter((entity) => {
    const kind = entityModel.kind(entity);
    return kind === EntityKind.CUSTOM_EMOJI || kind === EntityKind.EMOJI;
  }));
  return entityModel.createTextWithEntities(message, totalEntities);
}
