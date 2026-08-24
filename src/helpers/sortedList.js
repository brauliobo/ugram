var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { logger, LogTypes } from '@lib/logger';
import insertInDescendSortedArray from '@helpers/array/insertInDescendSortedArray';
import { getMiddleware } from '@helpers/middleware';
import middlewarePromise from '@helpers/middlewarePromise';
import safeAssign from '@helpers/object/safeAssign';
import pause from '@helpers/schedulers/pause';
let id = 0;
export class BatchProcessor {
    constructor(options) {
        var _a;
        safeAssign(this, options);
        this.queue = [];
        (_a = this.middlewareHelper) !== null && _a !== void 0 ? _a : (this.middlewareHelper = getMiddleware());
        const prefix = 'BATCH-PROCESSOR-' + ++id;
        const logTypes = LogTypes.Log | LogTypes.Warn | LogTypes.Error;
        if (this.log) {
            this.log = this.log.bindPrefix(prefix, logTypes);
        }
        else {
            this.log = logger(prefix, logTypes);
        }
    }
    get queuePromise() {
        return this.promise;
    }
    clear() {
        this.log('clear');
        this.queue.length = 0;
        this.promise = undefined;
        this.middlewareHelper.clean();
    }
    addToQueue(item) {
        this.queue.push(item);
        return this.setQueue();
    }
    setQueue() {
        if (!this.queue.length) {
            return Promise.resolve();
        }
        if (this.promise) {
            return this.promise;
        }
        const middleware = this.middlewareHelper.get();
        const log = this.log.bindPrefix('queue');
        const m = middlewarePromise(middleware, this.possibleError);
        const processQueue = () => __awaiter(this, void 0, void 0, function* () {
            log('start', this.queue.length);
            const queue = this.queue.splice(0, this.queue.length);
            const perf = performance.now();
            const promises = queue.map((promise) => {
                if (promise instanceof Promise) {
                    promise.then((details) => {
                        log('render item time', performance.now() - perf, details);
                    });
                }
                return promise;
            });
            const renderedQueue = yield m(Promise.all(promises));
            yield m(this.process(renderedQueue, m, log));
            log('queue rendered');
            if (this.queue.length) {
                log('have new items to render');
                return processQueue();
            }
            else {
                log('end');
            }
        });
        log('setting pause');
        const promise = this.promise = m(pause(0))
            .then(() => processQueue().catch((err) => {
            if (err !== this.possibleError) {
                log.error('process queue error', err);
            }
            throw err;
        }), (err) => {
            log('pause has been cleared');
            throw err;
        })
            .finally(() => {
            if (this.promise === promise) {
                this.promise = undefined;
            }
        });
        return promise;
    }
}
export default class SortedList {
    constructor(options) {
        var _a;
        this.updateElementWith = (callback) => callback();
        this.updateListWith = (callback) => callback(true);
        safeAssign(this, options);
        this.elements = new Map();
        this.sorted = [];
        this.middlewareHelper = ((_a = options.middleware) === null || _a === void 0 ? void 0 : _a.create()) || getMiddleware();
        this.batchProcessor = new BatchProcessor({
            log: this.log,
            process: (batch, m, log) => __awaiter(this, void 0, void 0, function* () {
                // const elements = await Promise.all(batch.map((element) => this.onElementCreate(element)));
                const elements = batch;
                const promises = elements.map((element) => this.update(element.id, element));
                yield m(Promise.all(promises));
            })
        });
    }
    clear() {
        this.batchProcessor.clear();
        this.middlewareHelper.clean();
        this.elements.clear();
        this.sorted.length = 0;
    }
    _updateList() {
        this.elements.forEach((element) => {
            this.update(element.id);
        });
        if (this.onSort) {
            this.sorted.forEach((element, idx) => {
                this.onSort(element, idx);
            });
        }
    }
    updateList(callback) {
        const middleware = this.middlewareHelper.get();
        this.updateListWith((canUpdate) => {
            if (!middleware() || (canUpdate !== undefined && !canUpdate)) {
                callback === null || callback === void 0 ? void 0 : callback(false);
                return;
            }
            this._updateList();
            callback === null || callback === void 0 ? void 0 : callback(true);
        });
    }
    has(id) {
        return this.elements.has(id);
    }
    get(id) {
        return this.elements.get(id);
    }
    getAll() {
        return this.elements;
    }
    add(id) {
        return __awaiter(this, void 0, void 0, function* () {
            const element = this.get(id);
            if (element) {
                return;
                // return element;
            }
            const base = {
                id,
                index: 0
            };
            this.elements.set(id, base);
            let result = this.onElementCreate(base);
            if (result instanceof Promise) {
                let processed = false;
                result = Promise.race([
                    result.then((result) => {
                        processed = true;
                        return result;
                    }),
                    pause(1000).then(() => {
                        if (!processed) {
                            console.error('loadPromises are still pending?', base);
                            return base;
                        }
                    })
                ]);
            }
            return this.batchProcessor.addToQueue(result);
            // return element;
        });
    }
    delete(id, noScheduler) {
        const element = this.elements.get(id);
        if (!element) {
            return false;
        }
        this.elements.delete(id);
        const idx = this.sorted.indexOf(element);
        if (idx !== -1) {
            this.sorted.splice(idx, 1);
        }
        if (this.onDelete) {
            if (noScheduler) {
                this.onDelete(element);
            }
            else {
                const middleware = this.middlewareHelper.get();
                this.updateElementWith(() => {
                    if (!middleware()) {
                        return;
                    }
                    this.onDelete(element);
                });
            }
        }
        return true;
    }
    update(id_1) {
        return __awaiter(this, arguments, void 0, function* (id, element = this.get(id)) {
            var _a;
            if (!element) {
                return;
            }
            element.index = yield this.getIndex(element);
            if (this.get(id) !== element) {
                return;
            }
            (_a = this.onUpdate) === null || _a === void 0 ? void 0 : _a.call(this, element);
            const idx = insertInDescendSortedArray(this.sorted, element, 'index');
            this.onSort(element, idx);
        });
    }
}
