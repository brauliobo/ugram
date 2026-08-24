var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import VisibilityIntersector from '@components/visibilityIntersector';
import findAndSpliceAll from '@helpers/array/findAndSpliceAll';
import findAndSplice from '@helpers/array/findAndSplice';
import LazyLoadQueueIntersector from '@components/lazyLoadQueueIntersector';
import useHeavyAnimationCheck from '@hooks/useHeavyAnimationCheck';
export default class LazyLoadQueue extends LazyLoadQueueIntersector {
    constructor(parallelLimit, ignoreHeavyAnimation) {
        super(parallelLimit);
        this.onVisibilityChange = ({ target, visible }) => {
            // if(DEBUG) {
            //   this.log('isIntersecting', target, visible);
            // }
            // if visible - will move to the end of visible arary
            findAndSpliceAll(this.queue, (i) => i.div === target).forEach((item) => {
                if (visible) {
                    item.wasSeen = true;
                }
                item.visible = visible;
                const index = this.queue.findIndex((item) => !item.visible);
                this.queue.splice(Math.max(0, index), 0, item);
            });
            this.setProcessQueueTimeout();
        };
        this.intersector = new VisibilityIntersector(this.onVisibilityChange);
        !ignoreHeavyAnimation && useHeavyAnimationCheck(() => {
            this.lock();
        }, () => {
            this.unlockAndRefresh();
        });
    }
    getItem() {
        return findAndSplice(this.queue, (item) => item.wasSeen);
    }
    processItem(item) {
        const _super = Object.create(null, {
            processItem: { get: () => super.processItem }
        });
        return __awaiter(this, void 0, void 0, function* () {
            yield _super.processItem.call(this, item);
            this.intersector.unobserve(item.div);
        });
    }
    addElement(method, el) {
        var _a;
        const inserted = super.addElement(method, el);
        if (!inserted)
            return false;
        this.observe(el);
        /* if(el.wasSeen) {
          this.processQueue(el);
        } else  */
        (_a = el.wasSeen) !== null && _a !== void 0 ? _a : (el.wasSeen = false);
        return true;
    }
    setAllSeen() {
        this.queue.forEach((item) => {
            item.wasSeen = true;
        });
        this.setProcessQueueTimeout();
    }
}
