import backend from '@backend';
import findConflictingEntityWithModel from '@backend/richText/findConflictingEntity';

export default function findConflictingEntity(...args) {
  return findConflictingEntityWithModel(backend.model.entity, ...args);
}
