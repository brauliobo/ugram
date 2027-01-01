import mergeEntities from './mergeEntities';
import parseEntities from './parseEntities';
export default function wrapMessageEntities(entityModel, rules, message, entities = []) {
    message = rules.fixEmoji(message, entities);
    const myEntities = parseEntities(entityModel, rules, message);
    const totalEntities = mergeEntities(entityModel, entities, myEntities); // ! only in this order, otherwise bold and emoji formatting won't work
    return {
        message,
        entities,
        myEntities,
        totalEntities
    };
}
