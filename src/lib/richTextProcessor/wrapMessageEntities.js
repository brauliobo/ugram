import backend from '@backend';
import wrapMessageEntitiesWithModel from '@backend/richText/wrapMessageEntities';
import rules from '@lib/richTextProcessor/rules';

export default function wrapMessageEntities(...args) {
  return wrapMessageEntitiesWithModel(backend.model.entity, rules, ...args);
}
