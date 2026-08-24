import findAndSpliceAll from '@helpers/array/findAndSpliceAll';
import LazyLoadQueueBase from '@components/lazyLoadQueueBase';
export default class LazyLoadQueueIntersector extends LazyLoadQueueBase {
    constructor(parallelLimit) {
        super(parallelLimit);
        this.queue = [];
        this.inProcess = new Set();
    }
    lock() {
        super.lock();
        this.intersector.lock();
    }
    unlock() {
        super.unlock();
        this.intersector.unlock();
    }
    unlockAndRefresh() {
        super.unlock();
        this.intersector.unlockAndRefresh();
    }
    clear() {
        super.clear();
        this.intersector.disconnect();
    }
    refresh() {
        this.intersector.refresh();
    }
    loadItem(item) {
        return item.load(item.div);
    }
    addElement(method, el) {
        const item = this.queue.find((i) => i.div === el.div && i.load === el.load);
        if (item) {
            return false;
        }
        else {
            for (const item of this.inProcess) {
                if (item.div === el.div && item.load === el.load) {
                    return false;
                }
            }
        }
        this.queue[method](el);
        return true;
    }
    setProcessQueueTimeout() {
        var _a;
        (_a = this.intersectorTimeout) !== null && _a !== void 0 ? _a : (this.intersectorTimeout = window.setTimeout(() => {
            this.intersectorTimeout = undefined;
            this.processQueue();
        }, 0));
    }
    push(el) {
        return super.push(el);
    }
    unshift(el) {
        return super.unshift(el);
    }
    delete(el) {
        findAndSpliceAll(this.queue, (i) => i.div === el.div);
        this.unobserve(el);
    }
    observe(el) {
        this.intersector.observe(el.div);
    }
    unobserve(el) {
        this.intersector.unobserve(el.div);
    }
}
