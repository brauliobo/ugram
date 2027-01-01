import DEBUG from '@config/debug';
import tabId from '@config/tabId';
import ctx from '@environment/ctx';
import indexOfAndSplice from '@helpers/array/indexOfAndSplice';
import { IS_WORKER } from '@helpers/context';
import EventListenerBase from '@helpers/eventListenerBase';
import makeError from '@helpers/makeError';
import { logger } from '@lib/logger';
const USE_LOCKS = true;
const USE_BATCHING = true;
const SOLID_RAW_SYMBOL = Symbol.for('solid-proxy');

function unwrapReactiveProxy(value) {
    let current = value;
    let guard = 0;
    while(current && typeof current === 'object' && guard++ < 8) {
        if('__v_raw' in current && current.__v_raw) {
            current = current.__v_raw;
            continue;
        }
        if(SOLID_RAW_SYMBOL in current && current[SOLID_RAW_SYMBOL]) {
            current = current[SOLID_RAW_SYMBOL];
            continue;
        }
        break;
    }
    return current;
}

function sanitizePostMessageValue(value, seen = new WeakMap()) {
    if(value === null || typeof value !== 'object') {
        return value;
    }
    const raw = unwrapReactiveProxy(value);
    if(raw === null || typeof raw !== 'object') {
        return raw;
    }
    if(
        raw instanceof ArrayBuffer ||
        ArrayBuffer.isView(raw) ||
        raw instanceof Date ||
        raw instanceof RegExp ||
        (typeof Blob !== 'undefined' && raw instanceof Blob) ||
        (typeof MessagePort !== 'undefined' && raw instanceof MessagePort) ||
        (typeof ImageBitmap !== 'undefined' && raw instanceof ImageBitmap) ||
        (typeof OffscreenCanvas !== 'undefined' && raw instanceof OffscreenCanvas) ||
        raw instanceof Error
    ) {
        return raw;
    }
    if(seen.has(raw)) {
        return seen.get(raw);
    }
    if(Array.isArray(raw)) {
        const out = new Array(raw.length);
        seen.set(raw, out);
        for(let i = 0; i < raw.length; ++i) {
            out[i] = sanitizePostMessageValue(raw[i], seen);
        }
        return out;
    }
    if(raw instanceof Map) {
        const out = new Map();
        seen.set(raw, out);
        raw.forEach((entryValue, entryKey) => {
            out.set(sanitizePostMessageValue(entryKey, seen), sanitizePostMessageValue(entryValue, seen));
        });
        return out;
    }
    if(raw instanceof Set) {
        const out = new Set();
        seen.set(raw, out);
        raw.forEach((entryValue) => {
            out.add(sanitizePostMessageValue(entryValue, seen));
        });
        return out;
    }
    const proto = Object.getPrototypeOf(raw);
    if(proto !== Object.prototype && proto !== null) {
        return raw;
    }
    const out = {};
    seen.set(raw, out);
    for(const key of Object.keys(raw)) {
        out[key] = sanitizePostMessageValue(raw[key], seen);
    }
    return out;
}
// Stuck-invoke watchdog (DEBUG only).
const STUCK_WATCHDOG_INTERVAL_MS = 2000;
const STUCK_WARN_FIRST_MS = 5000;
const STUCK_WARN_PERSIST_MS = 30000;
// const PING_INTERVAL = DEBUG && false ? 0x7FFFFFFF : 5000;
// const PING_TIMEOUT = DEBUG && false ? 0x7FFFFFFF : 10000;
// A task payload holds the raw arguments of the call it carries — for 'computeSRP'
// argument 0 is the user's plaintext cloud password, the one credential SRP exists to
// keep on the device. logger.error always reaches console.error (LogTypes.Error survives
// DEBUG being off) and, in the worker realm, the exportable log ring buffer, so a task
// must never be logged whole: identify it instead.
function describeTask(task) {
    var _a;
    return {
        id: task === null || task === void 0 ? void 0 : task.id,
        type: task === null || task === void 0 ? void 0 : task.type,
        invoke: (task === null || task === void 0 ? void 0 : task.type) === 'invoke' ? (_a = task.payload) === null || _a === void 0 ? void 0 : _a.type : undefined
    };
}
function getInvokeTaskName(type, value) {
    const payload = value;
    return {
        taskType: type,
        taskName: payload === null || payload === void 0 ? void 0 : payload.name,
        taskMethod: payload === null || payload === void 0 ? void 0 : payload.method
    };
}
function formatAwaitingName(entry) {
    return [
        entry.taskType,
        entry.taskName,
        entry.taskMethod
    ].filter(Boolean).join(':');
}
class SuperMessagePort extends EventListenerBase {
    constructor(logSuffix) {
        super(false);
        this.logSuffix = logSuffix;
        this.scanStuckAwaiting = () => {
            const now = Date.now();
            for (const id in this.awaiting) {
                const entry = this.awaiting[id];
                const age = now - entry.createdAt;
                if (!entry.warned && age >= STUCK_WARN_FIRST_MS) {
                    entry.warned = true;
                    this.log.warn(`[STUCK] ${formatAwaitingName(entry)} pending ${age}ms (id=${id})`);
                }
                else if (entry.warned && age >= STUCK_WARN_PERSIST_MS && age % STUCK_WARN_PERSIST_MS < STUCK_WATCHDOG_INTERVAL_MS) {
                    this.log.error(`[STUCK] ${formatAwaitingName(entry)} still pending after ${age}ms (id=${id}) — likely no listener on peer or port not started`);
                }
            }
        };
        this.onMessage = (event) => {
            const task = event.data;
            // this.log('got message', task);
            const source = event.source || event.currentTarget; // can have no source
            // @ts-ignore
            this.processTaskMap[task.type](task, source, event);
        };
        this.processResultTask = (task) => {
            const { taskId, result, error } = task.payload;
            const deferred = this.awaiting[taskId];
            if (!deferred) {
                return;
            }
            this.debug && this.log.debug('done', formatAwaitingName(deferred));
            'error' in task.payload ? deferred.reject(error) : deferred.resolve(result);
            delete this.awaiting[taskId];
        };
        this.processAckTask = (task) => {
            const payload = task.payload;
            const deferred = this.awaiting[payload.taskId];
            if (!deferred) {
                return;
            }
            // * will finish the init promise with incoming result
            const previousResolve = deferred.resolve;
            // const previousReject = deferred.reject;
            // if(payload.cached) {
            //   if('result' in payload) {
            //     previousResolve({
            //       cached: true,
            //       result: payload.result
            //     });
            //   } else {
            //     previousReject(payload.error);
            //   }
            // } else {
            //   const ret: AckedResult<any> = {
            //     cached: false,
            //     result: new Promise((resolve, reject) => {
            //       deferred.resolve = resolve;
            //       deferred.reject = reject;
            //     })
            //   };
            //   previousResolve(ret);
            // }
            const ret = {
                cached: payload.cached,
                result: payload.cached ? ('result' in payload ? Promise.resolve(payload.result) : Promise.reject(payload.error)) : new Promise((resolve, reject) => {
                    deferred.resolve = resolve;
                    deferred.reject = reject;
                })
            };
            previousResolve(ret);
            if (payload.cached) {
                delete this.awaiting[payload.taskId];
            }
        };
        this.processPingTask = (task, source, event) => {
            this.pushTask(this.createTask('pong', undefined), event.source);
        };
        this.processPongTask = (task, source, event) => {
            const pingResolve = this.pingResolves.get(source);
            if (pingResolve) {
                this.pingResolves.delete(source);
                pingResolve();
            }
        };
        this.processCloseTask = (task, source, event) => {
            this.detachPort(source);
        };
        this.processBatchTask = (task, source, event) => {
            if (!USE_BATCHING) {
                return;
            }
            const newEvent = { data: event.data, source: event.source, currentTarget: event.currentTarget };
            task.payload.forEach((task) => {
                // @ts-ignore
                newEvent.data = task;
                this.onMessage(newEvent);
            });
        };
        // * it's just an 'open' callback, DO NOT attach port from here
        // protected processOpenTask = (task: OpenTask, source: MessageEventSource, event: MessageEvent) => {
        //   this.onPortConnect?.(source);
        // };
        this.processLockTask = (task, source, event) => {
            const id = task.payload;
            if (this.requestedLocks.has(id)) {
                return;
            }
            this.requestedLocks.set(id, source);
            navigator.locks.request(id, () => {
                this.processCloseTask(undefined, source, undefined);
                this.requestedLocks.delete(id);
            });
        };
        this.processInvokeTask = async (task, source, event) => {
            const id = task.id;
            const innerTask = task.payload;
            let resultTaskPayload;
            let resultTask, ackTask;
            if (!innerTask.void) {
                resultTaskPayload = { taskId: id };
                resultTask = this.createTask('result', resultTaskPayload);
            }
            if (innerTask.withAck) {
                ackTask = this.createTask('ack', {
                    taskId: id,
                    cached: true
                });
            }
            let isPromise;
            try {
                const listeners = this.listeners[innerTask.type];
                if (!(listeners === null || listeners === void 0 ? void 0 : listeners.size)) {
                    throw new Error('no listener');
                }
                const listener = listeners.values().next().value;
                // @ts-ignore
                let result = this.invokeListenerCallback(innerTask.type, listener, innerTask.payload, source, event);
                if (innerTask.void) {
                    return;
                }
                isPromise = result instanceof Promise;
                if (ackTask) {
                    const cached = !isPromise;
                    ackTask.payload.cached = cached;
                    if (cached)
                        ackTask.payload.result = result;
                    this.pushTask(ackTask, source);
                    if (cached) {
                        return;
                    }
                }
                if (isPromise) {
                    result = await result;
                }
                if (result instanceof SuperMessagePort.TransferableResult) {
                    resultTask.transfer = result.transferables;
                    result = result.value;
                }
                resultTaskPayload.result = result;
            }
            catch (error) {
                this.log.error('worker task error:', error, describeTask(task));
                if (innerTask.void) {
                    return;
                }
                if (ackTask && ackTask.payload.cached) {
                    ackTask.payload.error = error;
                    this.pushTask(ackTask, source);
                    return;
                }
                resultTaskPayload.error = error;
            }
            this.pushTask(resultTask, source);
        };
        this.listenPorts = [];
        this.sendPorts = [];
        this.pingResolves = new Map();
        this.taskId = Math.random(); // [0 <-> 1] Have some decimals to prevent tabs from overlapping ids
        this.awaiting = {};
        this.pending = new Map();
        this.log = logger('MP' + (logSuffix ? '-' + logSuffix : ''));
        this.debug = DEBUG && false;
        this.heldLocks = new Map();
        this.requestedLocks = new Map();
        this.processTaskMap = {
            result: this.processResultTask,
            ack: this.processAckTask,
            invoke: this.processInvokeTask,
            ping: this.processPingTask,
            pong: this.processPongTask,
            close: this.processCloseTask,
            // open: this.processOpenTask,
            lock: this.processLockTask,
            batch: this.processBatchTask
        };
        // Watchdog: when a port-bridged invoke hangs (handler unregistered, port
        // never started, peer crashed), the proxy quietly accumulates entries in
        // `awaiting` forever and the UI just doesn't progress. Periodically log
        // anything older than the threshold so the symptom surfaces immediately
        // — particularly important in Modes.noWorker where there's no cross-thread
        // boundary to blame.
        if (DEBUG) {
            this.stuckWatchdogInterval = ctx.setInterval(this.scanStuckAwaiting, STUCK_WATCHDOG_INTERVAL_MS);
        }
    }
    setOnPortDisconnect(callback) {
        this.onPortDisconnect = callback;
    }
    // public setOnPortConnect(callback: (source: MessageEventSource) => void) {
    //   this.onPortConnect = callback;
    // }
    attachPort(port) {
        this.attachListenPort(port);
        this.attachSendPort(port);
    }
    attachListenPort(port) {
        this.listenPorts.push(port);
        port.addEventListener('message', this.onMessage);
    }
    attachSendPort(port) {
        var _a, _b;
        this.log.warn('attaching send port');
        (_b = (_a = port).start) === null || _b === void 0 ? void 0 : _b.call(_a);
        this.sendPorts.push(port);
        // this.sendPing(port);
        // const task = this.createTask('open', undefined);
        // this.postMessage(port, task);
        if (typeof (window) !== 'undefined' && USE_LOCKS) {
            if ('locks' in navigator) {
                const id = ['lock', tabId, this.logSuffix || '', Math.random() * 0x7FFFFFFF | 0].join('-');
                this.log.warn('created lock', id);
                const promise = new Promise((resolve) => this.heldLocks.set(port, { resolve, id }))
                    .then(() => this.heldLocks.delete(port));
                navigator.locks.request(id, () => {
                    this.resendLockTask(port);
                    return promise;
                });
            }
            else {
                window.addEventListener('beforeunload', () => {
                    const task = this.createTask('close', undefined);
                    this.postMessage(undefined, task);
                });
            }
        }
        this.releasePending();
    }
    resendLockTask(port) {
        const lock = this.heldLocks.get(port);
        if (!lock) {
            return;
        }
        this.pushTask(this.createTask('lock', lock.id), port);
    }
    // ! Can't rely on ping because timers can be suspended
    // protected sendPing(port: SendPort, loop = IS_WORKER) {
    //   let timeout: number;
    //   const promise = new Promise<void>((resolve, reject) => {
    //     this.pingResolves.set(port, resolve);
    //     this.pushTask(this.createTask('ping', undefined), port);
    //     timeout = ctx.setTimeout(() => {
    //       reject();
    //     }, PING_TIMEOUT);
    //   });
    //   promise.then(() => {
    //     // this.log('got pong');
    //     clearTimeout(timeout);
    //     this.pingResolves.delete(port);
    //     if(loop) {
    //       this.sendPingWithTimeout(port);
    //     }
    //   }, () => {
    //     this.pingResolves.delete(port);
    //     this.detachPort(port);
    //   });
    // }
    // protected sendPingWithTimeout(port: SendPort, timeout = PING_INTERVAL) {
    //   ctx.setTimeout(() => {
    //     if(!this.sendPorts.includes(port)) {
    //       return;
    //     }
    //     this.sendPing(port);
    //   }, timeout);
    // }
    detachPort(port) {
        var _a, _b, _c, _d;
        this.log.warn('disconnecting port');
        indexOfAndSplice(this.listenPorts, port);
        indexOfAndSplice(this.sendPorts, port);
        (_a = port.removeEventListener) === null || _a === void 0 ? void 0 : _a.call(port, 'message', this.onMessage);
        (_c = (_b = port).close) === null || _c === void 0 ? void 0 : _c.call(_b);
        (_d = this.onPortDisconnect) === null || _d === void 0 ? void 0 : _d.call(this, port);
        const heldLock = this.heldLocks.get(port);
        heldLock === null || heldLock === void 0 ? void 0 : heldLock.resolve();
        const error = makeError('PORT_DISCONNECTED');
        for (const id in this.awaiting) {
            const task = this.awaiting[id];
            if (task.port === port) {
                task.reject(error);
                delete this.awaiting[id];
            }
        }
    }
    postMessage(port, task) {
        const ports = Array.isArray(port) ? port : (port ? [port] : this.sendPorts);
        ports.forEach((port) => {
            if (import.meta.env.MODE === 'test') {
                return;
            }
            // try {
            //   const perf = performance.now();
            //   const clone = structuredClone(task); clone;
            //   this.log('postMessage clone time',
            //     task.type,
            //     performance.now() - perf,
            //     task.type === 'batch' ? task.payload.length : undefined
            //   );
            // } catch(err) {
            //   console.error('postMessage clone error', err);
            // }
            port.postMessage(task, task.transfer);
        });
    }
    async releasePending() {
        // return;
        if ( /* !this.listenPorts.length || !this.sendPorts.length ||  */this.releasingPending) {
            return;
        }
        this.releasingPending = true;
        // const perf = performance.now();
        if (USE_BATCHING) {
            await Promise.resolve();
        }
        // await pause(0);
        this.debug && this.log.debug('releasing tasks, length:', this.pending.size /* , performance.now() - perf */);
        this.pending.forEach((portTasks, port) => {
            let tasks = portTasks;
            if (USE_BATCHING) {
                let batchTask;
                tasks = [];
                portTasks.forEach((task) => {
                    if (task.transfer) {
                        batchTask = undefined;
                        tasks.push(task);
                    }
                    else {
                        if (!batchTask) {
                            batchTask = this.createTask('batch', []);
                            tasks.push(batchTask);
                        }
                        batchTask.payload.push(task);
                    }
                });
            }
            const ports = port ? [port] : this.sendPorts;
            if (!ports.length) {
                return;
            }
            tasks.forEach((task) => {
                // if(USE_BATCHING && task.type === 'batch') {
                //   this.log(`batching ${task.payload.length} tasks`);
                // }
                this.sendTask(ports, task);
            });
            this.pending.delete(port);
        });
        this.debug && this.log.debug('released tasks');
        this.releasingPending = false;
    }
    createDataCloneError() {
        return {
            type: 'DATA_CLONE_ERROR',
            message: 'Message port task payload could not be cloned'
        };
    }
    isDataCloneError(error) {
        return (error === null || error === void 0 ? void 0 : error.name) === 'DataCloneError';
    }
    sendDataCloneError(port, taskId) {
        const task = this.createTask('result', {
            taskId,
            error: this.createDataCloneError()
        });
        try {
            this.postMessage(port, task);
        }
        catch (error) {
            this.log.error('postMessage clone-error fallback failed:', error, task.type, task.id);
        }
    }
    rejectUnsentInvoke(task, error) {
        const deferred = this.awaiting[task.id];
        if (!deferred) {
            return;
        }
        delete this.awaiting[task.id];
        deferred.reject(error);
    }
    getTaskDebugName(task) {
        return task.type === 'invoke' ?
            formatAwaitingName(getInvokeTaskName(task.payload.type, task.payload.payload)) :
            task.type;
    }
    sendTask(ports, task, deliveredElsewhere = false) {
        const failedPorts = [];
        const cloneFailedPorts = [];
        let firstError;
        let sent = false;
        let sanitizedTask;
        ports.forEach((port) => {
            try {
                this.postMessage(port, task);
                sent = true;
            }
            catch (error) {
                if (this.isDataCloneError(error) && task.type !== 'batch') {
                    try {
                        sanitizedTask ??= {
                            ...task,
                            payload: sanitizePostMessageValue(task.payload)
                        };
                        this.postMessage(port, sanitizedTask);
                        sent = true;
                        return;
                    }
                    catch (retryError) {
                        error = retryError;
                    }
                }
                failedPorts.push(port);
                firstError !== null && firstError !== void 0 ? firstError : (firstError = error);
                if (this.isDataCloneError(error)) {
                    cloneFailedPorts.push(port);
                }
                else {
                    this.log.error('postMessage error:', error, task.type, task.id);
                }
            }
        });
        if (!failedPorts.length) {
            return;
        }
        if (cloneFailedPorts.length && task.type !== 'batch') {
            this.log.error('postMessage data clone error:', this.getTaskDebugName(task), task.id);
        }
        if (task.type === 'batch') {
            const wasDelivered = deliveredElsewhere || sent;
            task.payload.forEach((innerTask) => {
                this.sendTask(failedPorts, innerTask, wasDelivered);
            });
        }
        else if (task.type === 'result' || task.type === 'ack') {
            cloneFailedPorts.forEach((port) => {
                this.sendDataCloneError(port, task.payload.taskId);
            });
        }
        else if (task.type === 'invoke' && !task.payload.void && !sent && !deliveredElsewhere) {
            this.rejectUnsentInvoke(task, cloneFailedPorts.length === failedPorts.length ?
                this.createDataCloneError() :
                firstError);
        }
    }
    createTask(type, payload, transfer) {
        return {
            type,
            payload,
            id: this.getNextTaskId(),
            transfer
        };
    }
    createInvokeTask(type, payload, withAck, _void, transfer) {
        return this.createTask('invoke', {
            type,
            payload,
            withAck,
            void: _void
        }, transfer);
    }
    pushTask(task, port) {
        let tasks = this.pending.get(port);
        if (!tasks) {
            this.pending.set(port, tasks = []);
        }
        tasks.push(task);
        this.releasePending();
    }
    getNextTaskId() {
        return this.taskId++;
    }
    invokeVoid(type, payload, port, transfer) {
        const task = this.createInvokeTask(type, payload, undefined, true, transfer);
        this.pushTask(task, port);
    }
    // typed cross-invoke: subclasses whose UI->worker methods aren't part of Send (both bundles
    // share one <false> instance) route through these instead of per-class @ts-ignore wrappers
    invokeVoidAs(type, payload, port, transfer) {
        this.invokeVoid(type, payload, port, transfer);
    }
    invokeAs(type, payload, port, transfer) {
        return this.invoke(type, payload, false, port, transfer);
    }
    invoke(type, payload, withAck, port, transfer, timeout) {
        this.debug && this.log.debug('start', formatAwaitingName(getInvokeTaskName(type, payload)));
        let task;
        const promise = new Promise((resolve, reject) => {
            task = this.createInvokeTask(type, payload, withAck, undefined, transfer);
            this.awaiting[task.id] = Object.assign(Object.assign({}, getInvokeTaskName(type, payload)), { resolve,
                reject,
                port, createdAt: Date.now() });
            this.pushTask(task, port);
        });
        if (timeout) {
            const deferred = this.awaiting[task.id];
            const timeoutId = setTimeout(() => {
                if (this.awaiting[task.id] !== deferred) {
                    return;
                }
                delete this.awaiting[task.id];
                deferred.reject(makeError('TIMEOUT'));
            }, timeout);
            promise.then(() => clearTimeout(timeoutId), () => clearTimeout(timeoutId));
        }
        if (IS_WORKER /*  || true */) {
            const clearLogInterval = () => {
                clearInterval(interval);
            };
            promise.then(clearLogInterval, clearLogInterval);
            const interval = ctx.setInterval(() => {
                this.log.error('task still has no result', describeTask(task), port);
            }, IS_WORKER ? 60e3 : 5e3);
        }
        else if (false) {
            // let timedOut = false;
            const startTime = Date.now();
            promise.finally(() => {
                const elapsedTime = Date.now() - startTime;
                if (elapsedTime >= TIMEOUT) {
                    this.log.error(`task was processing ${Date.now() - startTime}ms`, describeTask(task), port);
                } /*  else {
                  clearTimeout(timeout);
                } */
            });
            const TIMEOUT = 10;
            // const timeout = ctx.setTimeout(() => {
            //   timedOut = true;
            //   // this.log.error(`task is processing more than ${TIMEOUT} milliseconds`, task, port);
            // }, TIMEOUT);
        }
        return promise;
    }
    invokeExceptSource(type, payload, source) {
        const ports = this.sendPorts.slice();
        indexOfAndSplice(ports, source);
        ports.forEach((target) => {
            this.invokeVoid(type, payload, target);
        });
    }
    async invokeExceptSourceAsync(type, payload, source) {
        const ports = this.sendPorts.slice();
        indexOfAndSplice(ports, source);
        await Promise.all(ports.map((target) => this.invoke(type, payload, undefined, target)));
    }
}
(function (SuperMessagePort) {
    class TransferableResult {
        constructor(value, transferables) {
            this.value = value;
            this.transferables = transferables;
        }
    }
    SuperMessagePort.TransferableResult = TransferableResult;
    ;
})(SuperMessagePort || (SuperMessagePort = {}));
export default SuperMessagePort;
