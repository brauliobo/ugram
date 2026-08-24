import filterUnique from '@helpers/array/filterUnique';
export default function getUniqueCustomEmojisFromMessage(message) {
    var _a, _b;
    const docIds = [];
    const iterateEntities = (entities) => {
        if (!entities) {
            return;
        }
        const filtered = entities.filter((entity) => entity._ === 'messageEntityCustomEmoji');
        docIds.push(...filtered.map((entity) => entity.document_id));
    };
    iterateEntities(message.entities);
    const reactions = message.reactions;
    if (reactions) {
        const results = reactions.results.filter((reactionCount) => reactionCount.reaction._ === 'reactionCustomEmoji');
        docIds.push(...results.map((reactionCount) => reactionCount.reaction.document_id));
    }
    const poll = (_a = message.media) === null || _a === void 0 ? void 0 : _a.poll;
    if (poll) {
        iterateEntities(poll.question.entities);
        poll.answers.forEach((answer) => {
            iterateEntities(answer.text.entities);
        });
    }
    const todo = (_b = message.media) === null || _b === void 0 ? void 0 : _b.todo;
    if (todo) {
        iterateEntities(todo.title.entities);
        todo.list.forEach((item) => {
            iterateEntities(item.title.entities);
        });
    }
    return filterUnique(docIds);
}
