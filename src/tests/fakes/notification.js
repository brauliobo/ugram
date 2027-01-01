/**
 * Spec-shaped `Notification` fake for jsdom (Vitest) and Chromium (Playwright):
 * whatwg / Notifications API (`permission`, `requestPermission`, constructor options,
 * `EventTarget` listeners / `on*` properties, `close()`).
 */
export function installBrowserNotification(permission = 'granted') {
  const shown = [];

  class FakeNotification extends EventTarget {
    static permission = permission;
    static maxActions = 2;
    static shown = shown;

    static requestPermission(callback) {
      const promise = Promise.resolve(this.permission);
      if(typeof callback === 'function') {
        promise.then(callback);
      }
      return promise;
    }

    #closed = false;
    get closed() { return this.#closed; }

    click() {
      const event = new Event('click');
      this.onclick?.(event);
      this.dispatchEvent(event);
    }

    constructor(title, options = {}) {
      if(arguments.length < 1) {
        throw new TypeError('Failed to construct \'Notification\': 1 argument required, but only 0 present.');
      }
      super();
      this.title = String(title);
      this.dir = options.dir ?? 'auto';
      this.lang = options.lang ?? '';
      this.body = options.body !== undefined ? String(options.body) : '';
      this.tag = options.tag !== undefined ? String(options.tag) : '';
      this.icon = options.icon ?? '';
      this.badge = options.badge ?? '';
      this.image = options.image ?? '';
      this.data = options.data ?? null;
      this.renotify = Boolean(options.renotify);
      this.requireInteraction = Boolean(options.requireInteraction);
      this.silent = options.silent ?? null;
      this.timestamp = options.timestamp ?? Date.now();
      this.onclick = null;
      this.onshow = null;
      this.onerror = null;
      this.onclose = null;
      shown.push(this);
      queueMicrotask(() => {
        if(!this.#closed) {
          const event = new Event('show');
          this.onshow?.(event);
          this.dispatchEvent(event);
        }
      });
    }

    close() {
      if(this.#closed) {
        return;
      }
      this.#closed = true;
      const event = new Event('close');
      this.onclose?.(event);
      this.dispatchEvent(event);
    }
  }

  globalThis.Notification = FakeNotification;
  return FakeNotification;
}
