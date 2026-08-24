import { SEND_PAID_WITH_STARS_DELAY } from '@appManagers/constants';
const FALLBACK_TIMEOUT = SEND_PAID_WITH_STARS_DELAY + 2e3;
export default class PaidMessagesQueue {
    constructor() {
        this.queued = new Map();
        /**
         * In case the client doesn't handle the sending properly
         */
        this.fallbackTimeouts = new Map();
    }
    add(peerId, item) {
        const queuedForThisPeer = this.queued.get(peerId) || [];
        const timeout = this.fallbackTimeouts.get(peerId);
        self.clearTimeout(timeout);
        queuedForThisPeer.push(item);
        this.queued.set(peerId, queuedForThisPeer);
        this.fallbackTimeouts.set(peerId, self.setTimeout(() => {
            this.cancelFor(peerId);
        }, FALLBACK_TIMEOUT));
    }
    remove(peerId) {
        const timeout = this.fallbackTimeouts.get(peerId);
        self.clearTimeout(timeout);
        this.queued.delete(peerId);
        this.fallbackTimeouts.delete(peerId);
    }
    sendFor(peerId) {
        const queuedForThisPeer = this.queued.get(peerId) || [];
        queuedForThisPeer.forEach((item) => {
            var _a;
            (_a = item.send) === null || _a === void 0 ? void 0 : _a.call(item);
        });
        this.remove(peerId);
    }
    cancelFor(peerId) {
        const queuedForThisPeer = this.queued.get(peerId) || [];
        queuedForThisPeer.forEach((item) => {
            var _a;
            (_a = item.cancel) === null || _a === void 0 ? void 0 : _a.call(item);
        });
        this.remove(peerId);
    }
}
