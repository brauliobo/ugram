// type EventLitenerCallback<T> = (data: T) =>
// export default class EventListenerBase<Listeners extends {[name: string]: Function}> {
export default class EventListenerBase {
    constructor(reuseResults) {
        this._constructor(reuseResults);
    }
    _constructor(reuseResults) {
        this.reuseResults = reuseResults;
        this.listeners = {};
        this.listenerResults = {};
    }
    addEventListener(name, callback, options) {
        var _a;
        var _b;
        const listenerObject = { callback, options };
        ((_a = (_b = this.listeners)[name]) !== null && _a !== void 0 ? _a : (_b[name] = new Set())).add(listenerObject); // ! add before because if you don't, you won't be able to delete it from callback
        if (this.listenerResults.hasOwnProperty(name)) {
            callback(...this.listenerResults[name]);
            if (options === null || options === void 0 ? void 0 : options.once) {
                this.listeners[name].delete(listenerObject);
                return;
            }
        }
        // e.add(this, name, {callback, once});
    }
    addMultipleEventsListeners(obj) {
        for (const i in obj) {
            this.addEventListener(i, obj[i]);
        }
    }
    removeEventListener(name, callback, options) {
        if (this.listeners[name]) {
            for (const l of this.listeners[name]) {
                if (l.callback === callback) {
                    this.listeners[name].delete(l);
                    break;
                }
            }
        }
        // e.remove(this, name, callback);
    }
    invokeListenerCallback(name, listener, ...args) {
        var _a;
        let result, error;
        try {
            result = listener.callback(...args);
        }
        catch (err) {
            error = err;
            // console.error('listener callback error', err);
        }
        if ((_a = listener.options) === null || _a === void 0 ? void 0 : _a.once) {
            this.removeEventListener(name, listener.callback);
        }
        if (error) {
            throw error;
        }
        return result;
    }
    _dispatchEvent(name, collectResults, ...args) {
        if (this.reuseResults) {
            this.listenerResults[name] = args;
        }
        const results = collectResults && [];
        const listeners = this.listeners[name];
        const snapshot = listeners ? Array.from(listeners) : [];
        for (const listener of snapshot) {
            if (!listeners.has(listener)) {
                continue;
            }
            try {
                const result = this.invokeListenerCallback(name, listener, ...args);
                if (results) {
                    results.push(result);
                }
            }
            catch (err) {
                if (results) {
                    throw err;
                }
            }
        }
        return results;
    }
    dispatchResultableEvent(name, ...args) {
        return this._dispatchEvent(name, true, ...args);
    }
    // * must be protected, but who cares
    dispatchEvent(name, ...args) {
        // @ts-ignore
        this._dispatchEvent(name, false, ...args);
    }
    cleanup() {
        this.listeners = {};
        this.listenerResults = {};
    }
}
