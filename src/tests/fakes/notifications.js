/**
 * Web Notifications, Push API, and App Badging fake following the W3C specifications.
 * Defaults to permission `'default'` and records every created `Notification`,
 * push subscription, and badge count so integration tests can inspect and click them.
 */

export function installNotifications({
  permission = 'default',
  nextPermission = 'granted',
  keepServiceWorker = false
} = {}) {
  let nextSubId = 1;
  let currentPermission = permission;
  let queuedPermission = nextPermission;
  const created = [];
  const badges = [];
  let currentBadge = 0;

  function encodeKey(byteLength, fill) {
    return new Uint8Array(byteLength).fill(fill).buffer;
  }

  function toBase64Url(buffer) {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for(const b of bytes) binary += String.fromCharCode(b);
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  class FakePushSubscription {
    #onUnsubscribe;

    constructor(options, onUnsubscribe) {
      this.endpoint = `https://push.example/sub/${nextSubId++}`;
      this.expirationTime = null;
      this.options = {
        userVisibleOnly: !!options?.userVisibleOnly,
        applicationServerKey: options?.applicationServerKey ? new Uint8Array(options.applicationServerKey).buffer : null
      };
      this.#onUnsubscribe = onUnsubscribe;
      this._p256dh = encodeKey(65, 4);
      this._auth = encodeKey(16, 7);
    }

    getKey(name) {
      if(name === 'p256dh') return this._p256dh.slice(0);
      if(name === 'auth') return this._auth.slice(0);
      return null;
    }

    toJSON() {
      return {
        endpoint: this.endpoint,
        expirationTime: this.expirationTime,
        keys: {
          p256dh: toBase64Url(this._p256dh),
          auth: toBase64Url(this._auth)
        }
      };
    }

    unsubscribe() {
      this.#onUnsubscribe(this);
      return Promise.resolve(true);
    }
  }

  class FakePushManager {
    static supportedContentEncodings = ['aes128gcm', 'aesgcm'];
    #subscription = null;
    #getPermission;

    constructor(getPermission) {
      this.#getPermission = getPermission;
    }

    permissionState() {
      const p = this.#getPermission();
      return Promise.resolve(p === 'default' ? 'prompt' : p);
    }

    getSubscription() {
      return Promise.resolve(this.#subscription);
    }

    subscribe(options = {}) {
      if(this.#getPermission() === 'denied') {
        return Promise.reject(new DOMException('Registration failed - permission denied', 'NotAllowedError'));
      }
      this.#subscription = new FakePushSubscription(options, (sub) => {
        if(this.#subscription === sub) {
          this.#subscription = null;
        }
      });
      return Promise.resolve(this.#subscription);
    }
  }

  class FakeNotification extends EventTarget {
    static maxActions = 2;

    static get permission() {
      return currentPermission;
    }

    static set permission(value) {
      currentPermission = value;
    }

    static get created() {
      return created;
    }

    static requestPermission(deprecatedCallback) {
      currentPermission = queuedPermission;
      const result = currentPermission;
      if(typeof deprecatedCallback === 'function') {
        queueMicrotask(() => deprecatedCallback(result));
      }
      return Promise.resolve(result);
    }

    constructor(title, options = {}) {
      super();
      this.title = String(title);
      this.body = options.body ?? '';
      this.icon = options.icon ?? '';
      this.badge = options.badge ?? '';
      this.tag = options.tag ?? '';
      this.data = options.data ?? null;
      this.silent = !!options.silent;
      this.dir = options.dir ?? 'auto';
      this.lang = options.lang ?? '';
      this.onclick = null;
      this.onclose = null;
      this.onerror = null;
      this.onshow = null;
      this.closed = false;
      created.push(this);

      queueMicrotask(() => {
        if(currentPermission === 'granted') {
          const ev = new Event('show');
          this.onshow?.(ev);
          this.dispatchEvent(ev);
        } else {
          const ev = new Event('error');
          this.onerror?.(ev);
          this.dispatchEvent(ev);
        }
      });
    }

    close() {
      if(this.closed) return;
      this.closed = true;
      const ev = new Event('close');
      this.onclose?.(ev);
      this.dispatchEvent(ev);
    }

    click() {
      const ev = new Event('click');
      this.onclick?.(ev);
      this.dispatchEvent(ev);
    }
  }

  const activeWorker = new EventTarget();
  Object.assign(activeWorker, {state: 'activated', postMessage() {}});

  const pushManager = new FakePushManager(() => currentPermission);
  const registration = {
    scope: '/',
    pushManager,
    active: activeWorker,
    showNotification(title, options) {
      const notification = new FakeNotification(title, options);
      return Promise.resolve(notification);
    },
    getNotifications(filter = {}) {
      return Promise.resolve(created.filter((n) => !n.closed && (!filter.tag || n.tag === filter.tag)));
    },
    addEventListener() {},
    removeEventListener() {}
  };

  if(!keepServiceWorker || !('serviceWorker' in navigator)) {
    const serviceWorker = new EventTarget();
    Object.assign(serviceWorker, {
      ready: Promise.resolve(registration),
      controller: registration.active,
      register: () => Promise.resolve(registration),
      getRegistration: () => Promise.resolve(registration),
      getRegistrations: () => Promise.resolve([registration]),
      startMessages() {}
    });
    Object.defineProperty(navigator, 'serviceWorker', {configurable: true, value: serviceWorker});
  }

  Object.assign(globalThis, {
    Notification: FakeNotification,
    PushManager: FakePushManager,
    PushSubscription: FakePushSubscription
  });
  Object.assign(window, {
    Notification: FakeNotification,
    PushManager: FakePushManager,
    PushSubscription: FakePushSubscription
  });
  Object.defineProperty(navigator, 'setAppBadge', {
    configurable: true,
    writable: true,
    value(value = 0) {
      currentBadge = Number(value) || 0;
      badges.push(currentBadge);
      return Promise.resolve();
    }
  });
  Object.defineProperty(navigator, 'clearAppBadge', {
    configurable: true,
    writable: true,
    value() {
      currentBadge = 0;
      badges.push(0);
      return Promise.resolve();
    }
  });

  const env = {
    notifications: created,
    badges,
    get badge() {
      return currentBadge;
    },
    registration,
    pushManager,
    setPermission(value) {
      currentPermission = value;
    },
    setNextPermission(value) {
      queuedPermission = value;
    },
    reset() {
      currentPermission = permission;
      queuedPermission = nextPermission;
      created.length = 0;
      badges.length = 0;
      currentBadge = 0;
    }
  };
  globalThis.__fakeNotifications = env;
  return env;
}
