/* const originalAddEventListener = HTMLElement.prototype.addEventListener;
HTMLElement.prototype.addEventListener = function(this, name: string, callback: EventListenerOrEventListenerObject, options: AddEventListenerOptions) {
  console.log('nu zdarova', name);
  originalAddEventListener.call(this, name, callback, options);

  if(options?.ls) {
    return options.ls.addFromElement(this, name, callback as any, options);
  }
}; */
export default class ListenerSetter {
    constructor() {
        this.listeners = new Set();
        this.owned = new Set();
    }
    own(unsubscribe) {
        if(typeof unsubscribe !== 'function') {
            return unsubscribe;
        }
        let active = true;
        const release = () => {
            if(!active) {
                return;
            }
            active = false;
            this.owned.delete(release);
            unsubscribe();
        };
        this.owned.add(release);
        return release;
    }
    add(element) {
        return ((event, callback, options) => {
            const listener = { element, event, callback, options };
            this.addManual(listener);
            return listener;
        });
    }
    /* public addFromElement<T extends ListenerElement>(element: T, event: ListenerEvent, callback: ListenerCallback, options: ListenerOptions) {
      const listener: Listener = {element, event, callback, options};
      this.addManual(listener);
      return listener;
    } */
    addManual(listener) {
        var _a;
        // @ts-ignore
        listener.element.addEventListener(listener.event, listener.callback, listener.options);
        if ((_a = listener.options) === null || _a === void 0 ? void 0 : _a.once) { // remove listener when its called
            listener.onceCallback = () => {
                this.remove(listener);
                listener.onceFired = true;
            };
            // @ts-ignore
            listener.element.addEventListener(listener.event, listener.onceCallback, listener.options);
        }
        this.listeners.add(listener);
    }
    remove(listener) {
        if(typeof listener === 'function' && this.owned.has(listener)) {
            listener();
            return;
        }
        if (!listener.onceFired) {
            // @ts-ignore
            listener.element.removeEventListener(listener.event, listener.callback, listener.options);
            if (listener.onceCallback) {
                // @ts-ignore
                listener.element.removeEventListener(listener.event, listener.onceCallback, listener.options);
            }
        }
        this.listeners.delete(listener);
    }
    removeManual(element, event, callback, options) {
        let listener;
        for (const _listener of this.listeners) {
            if (_listener.element === element &&
                _listener.event === event &&
                _listener.callback === callback &&
                _listener.options === options) {
                listener = _listener;
                break;
            }
        }
        if (listener) {
            this.remove(listener);
        }
    }
    removeAll() {
        this.listeners.forEach((listener) => {
            this.remove(listener);
        });
        for(const release of [...this.owned]) {
            release();
        }
    }
}
