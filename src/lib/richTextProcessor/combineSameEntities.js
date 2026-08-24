import deepEqual from '@helpers/object/deepEqual';
const CAN_COMBINE_ENTITIES = new Set([
    'messageEntityBold',
    'messageEntityItalic',
    'messageEntityCode',
    'messageEntityPre',
    'messageEntityUnderline',
    'messageEntityStrike',
    // 'messageEntityBlockquote',
    'messageEntitySpoiler',
    'messageEntityFormattedDate',
    'messageEntityTextUrl'
]);
const combineMap = {
    messageEntityFormattedDate: (entity1, entity2) => {
        return entity1.date === entity2.date && deepEqual(entity1.pFlags, entity2.pFlags);
    },
    messageEntityPre: (entity1, entity2) => {
        return entity1.language === entity2.language;
    },
    messageEntityTextUrl: (entity1, entity2) => {
        return entity1.url === entity2.url;
    }
};
export default function combineSameEntities(entities) {
    // entities = entities.slice();
    for (let i = 0; i < entities.length; ++i) {
        const entity = entities[i];
        let nextEntityIdx = -1;
        do {
            nextEntityIdx = entities.findIndex((e, _i) => {
                var _a;
                const verifyFunc = combineMap[entity._];
                return CAN_COMBINE_ENTITIES.has(e._) &&
                    _i !== i &&
                    e._ === entity._ &&
                    (e.offset - entity.length) === entity.offset &&
                    ((_a = verifyFunc === null || verifyFunc === void 0 ? void 0 : verifyFunc(entity, e)) !== null && _a !== void 0 ? _a : true);
            });
            if (nextEntityIdx !== -1) {
                const nextEntity = entities[nextEntityIdx];
                entity.length += nextEntity.length;
                entities.splice(nextEntityIdx, 1);
            }
        } while (nextEntityIdx !== -1);
    }
    // return entities;
}
