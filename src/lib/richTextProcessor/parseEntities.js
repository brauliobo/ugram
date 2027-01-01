import backend from '@backend';
import parseEntitiesWithModel from '@backend/richText/parseEntities';
import rules from '@lib/richTextProcessor/rules';

export default function parseEntities(...args) {
  return parseEntitiesWithModel(backend.model.entity, rules, ...args);
}
