import backend from '@backend';
import {EntityKind} from '@backend/model';
import encodeSpoiler from '@lib/richTextProcessor/encodeSpoiler';

/**
 * ! This function is still unsafe to use with .innerHTML
 */
export default function wrapPlainText(text, entities = []) {
  const entityModel = backend.model.entity;
  entities.forEach((entity) => {
    if(entityModel.kind(entity) === EntityKind.SPOILER) {
      text = encodeSpoiler(text, entity).text;
    }
  });
  return text;
}
