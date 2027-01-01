import {EntityKind} from '../model/kinds';
import findConflictingEntity from './findConflictingEntity';
import sortEntities from './sortEntities';

export default function mergeEntities(entityModel, currentEntities, newEntities) {
  currentEntities = currentEntities.slice();
  const filtered = newEntities.filter((e) => {
    return !findConflictingEntity(entityModel, currentEntities, e);
  });
  currentEntities.push(...filtered);
  sortEntities(currentEntities);
  // * fix splitted emoji. messageEntityTextUrl can split the emoji if starts before its end (e.g. on fe0f)
  // * have to fix even if emoji supported since it's being wrapped in span
  for(let i = 0; i < currentEntities.length; ++i) {
    let entity = currentEntities[i];
    if(entityModel.kind(entity) === EntityKind.EMOJI) {
      const nextEntity = currentEntities[i + 1];
      if(nextEntity && nextEntity.offset < (entity.offset + entity.length)) {
        entity = currentEntities[i] = Object.assign({}, entity);
        entity.length = nextEntity.offset - entity.offset;
      }
    }
  }
  return currentEntities;
}
