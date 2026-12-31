import backend from '@backend';
import {EntityKind} from '@backend/model';

const CAN_COMBINE_ENTITIES = new Set([
  EntityKind.BOLD,
  EntityKind.ITALIC,
  EntityKind.CODE,
  EntityKind.PRE,
  EntityKind.UNDERLINE,
  EntityKind.STRIKE,
  // EntityKind.BLOCKQUOTE,
  EntityKind.SPOILER,
  EntityKind.FORMATTED_DATE,
  EntityKind.TEXT_URL
]);

const combineMap = {
  [EntityKind.FORMATTED_DATE]: (entity1, entity2) => {
    return entity1.date === entity2.date && backend.model.entity.sameDateFormat(entity1, entity2);
  },
  [EntityKind.PRE]: (entity1, entity2) => {
    return entity1.language === entity2.language;
  },
  [EntityKind.TEXT_URL]: (entity1, entity2) => {
    return entity1.url === entity2.url;
  }
};

export default function combineSameEntities(entities) {
  const entityModel = backend.model.entity;
  for(let i = 0; i < entities.length; ++i) {
    const entity = entities[i];
    const entityKind = entityModel.kind(entity);
    if(!CAN_COMBINE_ENTITIES.has(entityKind)) {
      continue;
    }
    const verifyFunc = combineMap[entityKind];
    let nextEntityIdx = -1;
    do {
      nextEntityIdx = entities.findIndex((e, _i) => {
        return _i !== i &&
          entityModel.kind(e) === entityKind &&
          (e.offset - entity.length) === entity.offset &&
          (verifyFunc ? verifyFunc(entity, e) : true);
      });
      if(nextEntityIdx !== -1) {
        const nextEntity = entities[nextEntityIdx];
        entity.length += nextEntity.length;
        entities.splice(nextEntityIdx, 1);
      }
    } while(nextEntityIdx !== -1);
  }
}
