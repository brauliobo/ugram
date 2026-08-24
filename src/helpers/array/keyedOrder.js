function uniqueKnownIds(ids, knownIds, excludedIds) {
    const seen = new Set();
    return ids.filter((id) => {
        if(seen.has(id) || excludedIds.has(id) || !knownIds.has(id))
            return false;
        seen.add(id);
        return true;
    });
}

export function normalizeKeyedOrder(currentOrder, requestedOrder, options = {}) {
    const excludedIds = new Set(options.excludedIds || []);
    const lockedIds = new Set(options.lockedIds || []);
    const knownIds = new Set(currentOrder.filter((id) => !excludedIds.has(id)));
    const current = uniqueKnownIds(currentOrder, knownIds, excludedIds);
    const requested = uniqueKnownIds(requestedOrder, knownIds, excludedIds);
    const requestedSet = new Set(requested);
    const normalized = requested.concat(current.filter((id) => !requestedSet.has(id)));

    current.forEach((id, index) => {
        if(!lockedIds.has(id))
            return;
        const currentIndex = normalized.indexOf(id);
        if(currentIndex !== -1)
            normalized.splice(currentIndex, 1);
        normalized.splice(Math.min(index, normalized.length), 0, id);
    });

    return normalized;
}

export function mergeKeyedSuborder(currentOrder, requestedOrder, options = {}) {
    const excludedIds = new Set(options.excludedIds || []);
    const requestedSet = new Set(requestedOrder);
    const normalizedSuborder = normalizeKeyedOrder(
        currentOrder.filter((id) => requestedSet.has(id)),
        requestedOrder,
        {excludedIds}
    );
    let index = 0;
    return currentOrder.map((id) => {
        if(excludedIds.has(id) || !requestedSet.has(id))
            return id;
        return normalizedSuborder[index++];
    });
}

export function moveKeyedItem(order, id, target, options = {}) {
    const lockedIds = new Set(options.lockedIds || []);
    if(lockedIds.has(id) || id === target)
        return order.slice();
    const from = order.indexOf(id);
    if(from === -1)
        return order.slice();
    const next = order.slice();
    next.splice(from, 1);
    let to;
    if(target === 'start')
        to = 0;
    else if(target === 'end')
        to = next.length;
    else {
        to = next.indexOf(target);
        if(to === -1)
            return order.slice();
        if(options.position === 'after')
            to++;
    }
    next.splice(to, 0, id);
    return normalizeKeyedOrder(order, next, {lockedIds});
}

export function moveKeyedItemByOffset(order, id, offset, options = {}) {
    const index = order.indexOf(id);
    if(index === -1 || !offset)
        return order.slice();
    const targetIndex = Math.max(0, Math.min(order.length - 1, index + offset));
    if(targetIndex === index)
        return order.slice();
    const target = order[targetIndex];
    return moveKeyedItem(order, id, target, {
        lockedIds: options.lockedIds,
        position: offset > 0 ? 'after' : 'before'
    });
}

export function keyedOrderFromChildren(container, attribute = 'filterId') {
    return Array.from(container.children)
        .map((element) => Number(element.dataset[attribute]))
        .filter((id) => Number.isFinite(id));
}
