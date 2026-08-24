import {FOLDER_ID_ALL, FOLDER_ID_ARCHIVE} from '@appManagers/constants';
import {mergeKeyedSuborder, normalizeKeyedOrder} from '@helpers/array/keyedOrder';

export function getCanonicalDialogFilterOrder(currentOrder, requestedOrder, isPremium) {
    const visible = normalizeKeyedOrder(currentOrder, requestedOrder, {
        excludedIds: [FOLDER_ID_ARCHIVE],
        lockedIds: isPremium ? [] : [FOLDER_ID_ALL]
    });
    const archiveIndex = visible[0] === FOLDER_ID_ALL ? 1 : 0;
    visible.splice(archiveIndex, 0, FOLDER_ID_ARCHIVE);
    return visible;
}

export function getServerDialogFilterOrder(order, isLocalDialogFilterId) {
    return order.filter((id) => id !== FOLDER_ID_ARCHIVE && !isLocalDialogFilterId(id));
}

export function mergeServerDialogFilterOrder(currentOrder, serverOrder, isLocalDialogFilterId, isPremium) {
    const serverIds = currentOrder.filter((id) => id !== FOLDER_ID_ARCHIVE && !isLocalDialogFilterId(id));
    const requestedServerOrder = normalizeKeyedOrder(serverIds, serverOrder, {
        lockedIds: isPremium ? [] : [FOLDER_ID_ALL]
    });
    return mergeKeyedSuborder(currentOrder, requestedServerOrder, {
        excludedIds: [FOLDER_ID_ARCHIVE]
    });
}

export class DialogFilterOrderWriter {
    constructor(write) {
        this.write = write;
        this.revision = 0;
        this.queued = undefined;
        this.running = false;
    }

    enqueue(order, previousOrder, onLatestFailure) {
        const revision = ++this.revision;
        return new Promise((resolve, reject) => {
            const request = {order, previousOrder, revision, onLatestFailure, waiters: [{resolve, reject}]};
            if(this.queued) {
                request.waiters.unshift(...this.queued.waiters);
            }
            this.queued = request;
            void this.drain();
        });
    }

    async drain() {
        if(this.running)
            return;
        this.running = true;
        while(this.queued) {
            const request = this.queued;
            this.queued = undefined;
            try {
                await this.write(request.order);
                request.waiters.forEach(({resolve}) => resolve(request.order));
            }
            catch(error) {
                if(request.revision === this.revision)
                    request.onLatestFailure(request.previousOrder);
                request.waiters.forEach(({reject}) => reject(error));
            }
        }
        this.running = false;
    }
}
