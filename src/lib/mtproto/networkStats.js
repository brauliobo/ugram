import { MOUNT_CLASS_TO } from '@config/debug';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import deferredPromise from '@helpers/cancellablePromise';
import noop from '@helpers/noop';
export class NetworkStats {
    constructor() {
        this.sent = this.received = 0;
        this.awaitingChunks = new Map();
    }
    addSent(dcId, length) {
        this.sent += length;
    }
    addReceived(dcId, length) {
        this.received += length;
        const awaitingChunks = this.awaitingChunks.get(dcId);
        const awaitingLength = awaitingChunks === null || awaitingChunks === void 0 ? void 0 : awaitingChunks.length;
        if (awaitingLength) {
            for (let i = 0; i < awaitingLength; ++i) {
                const awaiting = awaitingChunks[i];
                if (length >= awaiting.length) {
                    awaiting.deferred.resolve();
                    break;
                }
            }
        }
    }
    waitForChunk(dcId, length) {
        const deferred = deferredPromise();
        let awaitingChunks = this.awaitingChunks.get(dcId);
        if (!awaitingChunks) {
            this.awaitingChunks.set(dcId, awaitingChunks = []);
        }
        const awaiting = { length, deferred };
        deferred.catch(noop).finally(() => {
            indexOfAndSplice(awaitingChunks, awaiting);
        });
        awaitingChunks.push(awaiting);
        return deferred;
    }
}
const networkStats = new NetworkStats();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.networkStats = networkStats);
export default networkStats;
