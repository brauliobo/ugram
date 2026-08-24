export default function sliceMessageEntities(entities, offset, length) {
    if (!(entities === null || entities === void 0 ? void 0 : entities.length))
        return [];
    const result = [];
    const end = offset + length;
    for (const entity of entities) {
        const entityEnd = entity.offset + entity.length;
        if (entityEnd <= offset || entity.offset >= end)
            continue;
        const newOffset = Math.max(entity.offset, offset) - offset;
        const newLength = Math.min(entityEnd, end) - Math.max(entity.offset, offset);
        if (newLength > 0) {
            result.push(Object.assign(Object.assign({}, entity), { offset: newOffset, length: newLength }));
        }
    }
    return result;
}
