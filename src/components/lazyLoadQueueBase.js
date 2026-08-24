var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import throttle from '@helpers/schedulers/throttle';
import { logger, LogTypes } from '@lib/logger';
const PARALLEL_LIMIT = 8;
const IGNORE_ERRORS = new Set(['NO_ENTRY_FOUND', 'STORAGE_OFFLINE', 'MIDDLEWARE', 'NO_AUTO_DOWNLOAD']);
export default class LazyLoadQueueBase {
    constructor(parallelLimit = PARALLEL_LIMIT) {
        this.parallelLimit = parallelLimit;
        this.queueId = 0;
        this.queue = [];
        this.inProcess = new Set();
        this.lockPromise = null;
        this.unlockResolve = null;
        this.log = logger('LL', LogTypes.Error);
        this.processQueue = throttle(() => this._processQueue(), 8, false);
    }
    clear() {
        this.inProcess.clear(); // ацтеки забьются, будет плохо
        this.queue.length = 0;
        // unreachable code
        /* for(let item of this.inProcess) {
          this.lazyLoadMedia.push(item);
        } */
    }
    lock() {
        if (this.lockPromise)
            return;
        // const perf = performance.now();
        this.lockPromise = new Promise((resolve, reject) => {
            this.unlockResolve = resolve;
        });
        /* if(DEBUG) {
          this.lockPromise.then(() => {
            this.log('was locked for:', performance.now() - perf);
          });
        } */
    }
    unlock() {
        if (!this.unlockResolve)
            return;
        this.unlockResolve();
        this.unlockResolve = this.lockPromise = null;
        this.processQueue();
    }
    processItem(item) {
        return __awaiter(this, void 0, void 0, function* () {
            if (this.lockPromise) {
                return;
            }
            this.inProcess.add(item);
            /* if(DEBUG) {
              this.log('will load media', this.lockPromise, item);
            } */
            try {
                // await new Promise((resolve) => setTimeout(resolve, 2e3));
                // await new Promise((resolve, reject) => window.requestAnimationFrame(() => window.requestAnimationFrame(resolve)));
                // await item.load(item.div);
                yield this.loadItem(item);
            }
            catch (err) {
                if (!IGNORE_ERRORS.has(err === null || err === void 0 ? void 0 : err.type)) {
                    this.log.error('loadMediaQueue error:', err /* , item */);
                }
            }
            this.inProcess.delete(item);
            /* if(DEBUG) {
              this.log('loaded media', item);
            } */
            this.processQueue();
        });
    }
    loadItem(item) {
        return item.load();
    }
    getItem() {
        return this.queue.shift();
    }
    addElement(method, el) {
        this.queue[method](el);
        this.processQueue();
    }
    _processQueue(item) {
        if (!this.queue.length || this.lockPromise || (this.parallelLimit > 0 && this.inProcess.size >= this.parallelLimit))
            return;
        // console.log('_processQueue start');
        // let added = 0;
        do {
            if (item) {
                indexOfAndSplice(this.queue, item);
            }
            else {
                item = this.getItem();
            }
            if (item) {
                this.processItem(item);
            }
            else {
                break;
            }
            item = null;
            // ++added;
        } while (this.inProcess.size < this.parallelLimit && this.queue.length);
        // console.log('_processQueue end, added', added, this.queue.length);
    }
    push(el) {
        this.addElement('push', el);
    }
    unshift(el) {
        this.addElement('unshift', el);
    }
}
