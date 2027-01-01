import backend from '@backend';
import combineSameEntitiesWithModel from '@backend/richText/combineSameEntities';

export default function combineSameEntities(...args) {
  return combineSameEntitiesWithModel(backend.model.entity, ...args);
}
