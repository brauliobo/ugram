/** Minimal `PushManager` and `Notification` fakes for jsdom WebPush integration tests. */
export async function installPush(serviceWorker) {
  let permission = 'default';
  let subscription = null;

  class FakePushSubscription {
    constructor(data) {
      this.endpoint = data.endpoint;
      this._json = data;
    }
    toJSON() {
      return structuredClone(this._json);
    }
    unsubscribe() {
      subscription = null;
      return Promise.resolve(true);
    }
  }

  class FakePushManager {
    getSubscription() {
      return Promise.resolve(subscription);
    }
    subscribe() {
      subscription = new FakePushSubscription({
        endpoint: 'https://push.example/sub-1',
        keys: {p256dh: 'p256dh-test-key', auth: 'auth-test-secret'}
      });
      return Promise.resolve(subscription);
    }
  }

  const pushManager = new FakePushManager();
  const reg = await serviceWorker.ready;
  reg.pushManager = pushManager;

  class FakeNotification {
    static get permission() {
      return permission;
    }
    static requestPermission() {
      permission = 'granted';
      return Promise.resolve(permission);
    }
    constructor(title, options) {
      this.title = title;
      this.options = options;
    }
    close() {}
  }

  vi.stubGlobal('PushManager', FakePushManager);
  vi.stubGlobal('Notification', FakeNotification);
  return {
    get permission() { return permission; },
    get subscription() { return subscription; }
  };
}
