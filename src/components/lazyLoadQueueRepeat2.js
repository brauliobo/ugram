import findAndSpliceAll from '@helpers/array/findAndSpliceAll';
import LazyLoadQueueIntersector from '@components/lazyLoadQueueIntersector';
import VisibilityIntersector from '@components/visibilityIntersector';
export default class LazyLoadQueueRepeat2 extends LazyLoadQueueIntersector {
    constructor(parallelLimit, onVisibilityChange) {
        super(parallelLimit);
        this.onVisibilityChange = onVisibilityChange;
        this.intersector = new VisibilityIntersector((item) => {
            const { target, visible } = item;
            const spliced = findAndSpliceAll(this.queue, (i) => i.div === target);
            if (visible && spliced.length) {
                spliced.forEach((item) => {
                    this.queue.unshift(item);
                });
            }
            this.onVisibilityChange && this.onVisibilityChange(item);
            this.setProcessQueueTimeout();
        });
    }
    observe(el) {
        super.observe(el);
    }
}
