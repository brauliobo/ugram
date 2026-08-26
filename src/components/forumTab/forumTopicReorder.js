import {mergeKeyedSuborder, moveKeyedItem, moveKeyedItemByOffset} from '@helpers/array/keyedOrder';

function uniqueTopicIds(ids = []) {
    const seen = new Set;
    return ids.map(Number).filter((id) => {
        if(!Number.isFinite(id) || seen.has(id))
            return false;
        seen.add(id);
        return true;
    });
}

export function mergeForumTopicOrder(currentOrder, requestedOrder) {
    const current = uniqueTopicIds(currentOrder);
    const requested = uniqueTopicIds(requestedOrder);
    if(!current.length)
        return requested;
    const known = new Set(current);
    const knownRequested = requested.filter((id) => known.has(id));
    const unknownRequested = requested.filter((id) => !known.has(id));
    return mergeKeyedSuborder(current, knownRequested).concat(unknownRequested);
}

export function moveForumTopicByOffset(order, topicId, offset) {
    return moveKeyedItemByOffset(uniqueTopicIds(order), Number(topicId), offset);
}

export function moveForumTopicToEdge(order, topicId, edge) {
    return moveKeyedItem(uniqueTopicIds(order), Number(topicId), edge);
}

export function getForumTopicOrderFromRows(rows, pinnedIds) {
    const pinned = new Set(uniqueTopicIds(pinnedIds));
    return Array.from(rows || [])
        .map((row) => Number(row.dataset.threadId))
        .filter((id) => Number.isFinite(id) && pinned.has(id));
}
