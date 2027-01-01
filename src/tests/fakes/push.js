import {installBrowserNotification} from './notification';

/** Minimal `PushManager` fake wired to the shared `Notification` fake for WebPush integration tests. */
export async function installPush(serviceWorker) {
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

  const FakeNotification = installBrowserNotification('default');
  const originalRequestPermission = FakeNotification.requestPermission.bind(FakeNotification);
  FakeNotification.requestPermission = (callback) => {
    FakeNotification.permission = 'granted';
    return originalRequestPermission(callback);
  };

  vi.stubGlobal('PushManager', FakePushManager);
  vi.stubGlobal('Notification', FakeNotification);
  return {
    get permission() { return FakeNotification.permission; },
    get subscription() { return subscription; }
  };
}
