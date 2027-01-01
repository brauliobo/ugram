export default function isEntityIntersecting(entity1, entity2) {
    return entity1.offset < entity2.offset + entity2.length && entity1.offset + entity1.length > entity2.offset;
}
