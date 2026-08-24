import {moveKeyedItem, moveKeyedItemByOffset} from '@helpers/array/keyedOrder';

export function createFolderReorderController(options) {
    let activeId;
    let startingOrder;

    const announcePosition = (id, order) => {
        const position = order.indexOf(id) + 1;
        options.announce(`Moved ${options.getName(id)} to position ${position} of ${order.length}`);
    };
    const preview = (id, order) => {
        options.applyOrder(order);
        announcePosition(id, order);
        queueMicrotask(() => options.focus(id));
    };

    return {
        get activeId() {
            return activeId;
        },
        handleKeydown(event, id) {
            const activation = event.key === 'Enter' || event.key === ' ';
            if(activation) {
                event.preventDefault();
                if(activeId === undefined) {
                    if(options.isLocked(id))
                        return;
                    activeId = id;
                    startingOrder = options.getOrder();
                    options.setActive(id);
                    options.announce(`Picked up ${options.getName(id)}`);
                }
                else if(activeId === id) {
                    activeId = undefined;
                    startingOrder = undefined;
                    options.setActive(undefined);
                    options.announce(`Placed ${options.getName(id)}`);
                    void Promise.resolve(options.commitOrder(options.getOrder())).catch(() => undefined);
                }
                return;
            }
            if(activeId !== id)
                return;
            if(event.key === 'Escape') {
                event.preventDefault();
                const rollbackOrder = startingOrder;
                activeId = undefined;
                startingOrder = undefined;
                options.setActive(undefined);
                options.applyOrder(rollbackOrder);
                options.announce(`Cancelled moving ${options.getName(id)}`);
                queueMicrotask(() => options.focus(id));
                return;
            }
            const offsets = {ArrowUp: -1, ArrowDown: 1};
            let nextOrder;
            if(offsets[event.key])
                nextOrder = moveKeyedItemByOffset(options.getOrder(), id, offsets[event.key], {lockedIds: options.getLockedIds()});
            else if(event.key === 'Home')
                nextOrder = moveKeyedItem(options.getOrder(), id, 'start', {lockedIds: options.getLockedIds()});
            else if(event.key === 'End')
                nextOrder = moveKeyedItem(options.getOrder(), id, 'end', {lockedIds: options.getLockedIds()});
            else
                return;
            event.preventDefault();
            preview(id, nextOrder);
        }
    };
}
