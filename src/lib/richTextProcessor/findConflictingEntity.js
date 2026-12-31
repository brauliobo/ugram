import backend from '@backend';
import {EntityKind} from '@backend/model';
import {
  PASS_CONFLICTING_ENTITY_KINDS,
  PASS_SINGLE_CONFLICTING_ENTITY_KINDS,
  PASS_SINGLE_CONFLICTING_ENTITY_KINDS_WITH_QUOTE,
  SINGLE_ENTITY_KINDS
} from '.';
import isEntityIntersecting from '@lib/richTextProcessor/isEntityIntersecting';

export default function findConflictingEntity(currentEntities, newEntity, isInsertingSingleEntity) {
  const entityModel = backend.model.entity;
  const newKind = entityModel.kind(newEntity);
  if(isInsertingSingleEntity === undefined) {
    isInsertingSingleEntity = SINGLE_ENTITY_KINDS.has(newKind);
  }
  if(isInsertingSingleEntity) {
    return currentEntities.find((currentEntity) => {
      return isEntityIntersecting(currentEntity, newEntity);
    });
  }
  let singleStart = -1, singleEnd = -1, singleType;
  return currentEntities.find((currentEntity) => {
    const {offset, length} = currentEntity;
    const currentKind = entityModel.kind(currentEntity);
    if(SINGLE_ENTITY_KINDS.has(currentKind)) {
      singleStart = offset;
      singleEnd = singleStart + length;
      singleType = currentKind;
    }
    const isQuoteException = newKind === EntityKind.BLOCKQUOTE && PASS_SINGLE_CONFLICTING_ENTITY_KINDS_WITH_QUOTE.has(singleType);
    if(singleStart !== -1) {
      if(newEntity.offset >= singleStart &&
        newEntity.offset < singleEnd &&
        !PASS_SINGLE_CONFLICTING_ENTITY_KINDS.has(newKind) &&
        !isQuoteException) {
        return true;
      }
    }
    const isConflictingTypes = newKind === currentKind ||
      (!PASS_CONFLICTING_ENTITY_KINDS.has(newKind) &&
        !PASS_CONFLICTING_ENTITY_KINDS.has(currentKind) &&
        !isQuoteException);
    if(!isConflictingTypes) {
      return false;
    }
    const isConflictingOffset = newEntity.offset >= offset &&
      (newEntity.length + newEntity.offset) <= (length + offset);
    return isConflictingOffset;
  });
}
