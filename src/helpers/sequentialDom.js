import { fastRaf } from '@helpers/schedulers';
import deferredPromise from '@helpers/cancellablePromise';
import { MOUNT_CLASS_TO } from '@config/debug';
import isInDOM from '@helpers/dom/isInDOM';
class SequentialDom {
    constructor() {
        this.promises = {};
        this.raf = fastRaf.bind(null);
        this.scheduled = false;
    }
    do(kind, callback) {
        let promise = this.promises[kind];
        if (!promise) {
            this.scheduleFlush();
            promise = this.promises[kind] = deferredPromise();
        }
        if (callback !== undefined) {
            promise.then(() => callback());
        }
        return promise;
    }
    measure(callback) {
        return this.do('read', callback);
    }
    mutate(callback) {
        return this.do('write', callback);
    }
    /**
     * Will fire instantly if element is not connected
     * @param element
     * @param callback
     */
    mutateElement(element, callback) {
        const isConnected = isInDOM(element);
        const promise = isConnected ? this.mutate() : Promise.resolve();
        if (callback !== undefined) {
            if (!isConnected) {
                callback();
            }
            else {
                promise.then(() => callback());
            }
        }
        return promise;
    }
    scheduleFlush() {
        if (!this.scheduled) {
            this.scheduled = true;
            this.raf(() => {
                this.promises.read && this.promises.read.resolve();
                this.promises.write && this.promises.write.resolve();
                this.scheduled = false;
                this.promises = {};
            });
        }
    }
}
const sequentialDom = new SequentialDom();
MOUNT_CLASS_TO && (MOUNT_CLASS_TO.sequentialDom = sequentialDom);
export default sequentialDom;
