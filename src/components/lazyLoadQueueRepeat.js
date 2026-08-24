import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import LazyLoadQueueIntersector from '@components/lazyLoadQueueIntersector';
import VisibilityIntersector from '@components/visibilityIntersector';
export default class LazyLoadQueueRepeat extends LazyLoadQueueIntersector {
    constructor(parallelLimit, onVisibilityChange, options) {
        super(parallelLimit);
        this.onVisibilityChange = onVisibilityChange;
        this.elementsMap = new Map();
        this.intersector = new VisibilityIntersector((item) => {
            var _a;
            const { target, visible } = item;
            const queueItem = this.elementsMap.get(target);
            queueItem.visible = visible;
            if (visible) {
                queueItem.wasSeen = true;
                if (!this.queue.includes(queueItem)) {
                    this.queue.push(queueItem);
                }
            }
            else {
                indexOfAndSplice(this.queue, queueItem);
            }
            (_a = this.onVisibilityChange) === null || _a === void 0 ? void 0 : _a.call(this, item);
            this.setProcessQueueTimeout();
        }, options);
    }
    clear() {
        super.clear();
        this.elementsMap.clear();
    }
    /* public async processItem(item: LazyLoadElement) {
      //await super.processItem(item);
      await LazyLoadQueueBase.prototype.processItem.call(this, item);
  
      if(this.lazyLoadMedia.length) {
        this.processQueue();
      }
    } */
    observe(el) {
        this.elementsMap.set(el.div, el);
        super.observe(el);
    }
    unobserve(el) {
        this.elementsMap.delete(el.div);
        super.unobserve(el);
    }
}
