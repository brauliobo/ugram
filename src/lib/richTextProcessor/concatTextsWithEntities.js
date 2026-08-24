export function concatTextsWithEntities(items) {
    var _a, _b;
    const result = {
        _: 'textWithEntities',
        text: '',
        entities: []
    };
    for (const item of items) {
        const entities = (_b = (_a = item.entities) === null || _a === void 0 ? void 0 : _a.map(entity => (Object.assign(Object.assign({}, entity), { offset: entity.offset + result.text.length })))) !== null && _b !== void 0 ? _b : [];
        result.entities.push(...entities);
        result.text += item.text;
    }
    return result;
}
