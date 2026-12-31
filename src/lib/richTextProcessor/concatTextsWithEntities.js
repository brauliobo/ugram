import backend from '@backend';

export function concatTextsWithEntities(items) {
  const result = backend.model.entity.createTextWithEntities('', []);
  for(const item of items) {
    const entities = item.entities?.map((entity) => Object.assign({}, entity, {offset: entity.offset + result.text.length})) ?? [];
    result.entities.push(...entities);
    result.text += item.text;
  }
  return result;
}
