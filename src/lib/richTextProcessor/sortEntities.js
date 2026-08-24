export default function sortEntities(entities) {
    entities.sort((a, b) => {
        return (a.offset - b.offset) || (b.length - a.length);
    });
}
