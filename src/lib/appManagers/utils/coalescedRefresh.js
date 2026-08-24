import noop from '@helpers/noop';
export default class CoalescedRefresh {
    constructor() {
        this.pending = new Map();
        this.reruns = new Map();
    }
    run(key, task, rerunIfPending = false) {
        const pending = this.pending.get(key);
        if (pending) {
            if (rerunIfPending) {
                this.reruns.set(key, task);
            }
            return pending;
        }
        const promise = task();
        this.pending.set(key, promise);
        promise.catch(noop).finally(() => {
            if (this.pending.get(key) !== promise) {
                return;
            }
            this.pending.delete(key);
            const rerun = this.reruns.get(key);
            this.reruns.delete(key);
            if (rerun) {
                this.run(key, rerun);
            }
        });
        return promise;
    }
    isPending(key) {
        return this.pending.has(key);
    }
    forget(key) {
        this.pending.delete(key);
        this.reruns.delete(key);
    }
    clear() {
        this.pending.clear();
        this.reruns.clear();
    }
}
