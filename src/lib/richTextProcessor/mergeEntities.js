import backend from '@backend';
import mergeEntitiesWithModel from '@backend/richText/mergeEntities';

export default function mergeEntities(...args) {
  return mergeEntitiesWithModel(backend.model.entity, ...args);
}
