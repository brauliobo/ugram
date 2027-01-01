import {afterEach, describe, expect, it, vi} from 'vitest';

vi.hoisted(() => {
  vi.stubGlobal('Worker', class Worker {
    addEventListener() {}
    terminate() {}
  });
});

vi.mock('@lib/uiNotificationsManager', () => ({default: {onPushConditionsChange: vi.fn()}}));
vi.mock('@components/popups/frozen', () => ({default: vi.fn()}));

import {createPendingSuggestionController} from './pendingSuggestionController';

function createSource(initial) {
  let snapshot = initial;
  const listeners = new Set();
  return {
    getSnapshot: () => snapshot,
    listenerCount: () => listeners.size,
    set(next) {
      snapshot = next;
      listeners.forEach((listener) => listener(snapshot));
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    }
  };
}

function createAccessor(initial) {
  let value = initial;
  const listeners = new Set();
  const accessor = () => value;
  accessor.set = (next) => {
    value = next;
    listeners.forEach((listener) => listener(value));
  };
  accessor.subscribe = (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };
  accessor.listenerCount = () => listeners.size;
  return accessor;
}

function createBirthdaySuggestions() {
  const subscriptions = new Set();
  return {
    contacts: {available: () => false},
    setup: {available: () => false},
    subscribe(listener) {
      subscriptions.add(listener);
      return () => subscriptions.delete(listener);
    },
    dispose: vi.fn(),
    listenerCount: () => subscriptions.size
  };
}

function createController(options = {}) {
  const pendingSuggestions = options.pendingSuggestions || createAccessor(new Set());
  const availabilitySource = options.availabilitySource || createSource({premiumPurchase: true});
  const freezeSource = options.freezeSource || createSource(undefined);
  const appSettingsSource = options.appSettingsSource || {
    get: () => ({notifications: {suggested: false}}),
    subscribe: () => () => {}
  };
  const foldersSidebarSource = options.foldersSidebarSource || createSource({isSidebarCollapsed: false});
  const botConnectionReviewsSource = options.botConnectionReviewsSource || createSource([]);
  const birthdaySuggestions = options.birthdaySuggestions || createBirthdaySuggestions();
  return {
    controller: createPendingSuggestionController({
      appSettingsSource,
      availabilitySource,
      freezeSource,
      actions: options.actions,
      birthdaySuggestions,
      botConnectionReviewsSource,
      foldersSidebarSource,
      notificationSupported: options.notificationSupported ?? false,
      pendingSuggestions,
      setAppSettings: options.setAppSettings || vi.fn(async() => {}),
      webAuthnSupported: options.webAuthnSupported ?? false
    }),
    availabilitySource,
    freezeSource,
    birthdaySuggestions,
    botConnectionReviewsSource,
    foldersSidebarSource,
    pendingSuggestions
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('pending suggestion controller', () => {
  it('keeps bot reviews first and releases every source on dispose', () => {
    const harness = createController();
    expect(harness.controller.getSnapshot().kind).toBeUndefined();

    harness.freezeSource.set({since: 1});
    expect(harness.controller.getSnapshot().kind).toBe('frozen');

    harness.botConnectionReviewsSource.set([{botId: 42}]);
    expect(harness.controller.getSnapshot().kind).toBe('bot');

    harness.botConnectionReviewsSource.set([]);
    expect(harness.controller.getSnapshot().kind).toBe('frozen');
    harness.foldersSidebarSource.set({isSidebarCollapsed: true});
    expect(harness.controller.getSnapshot().collapsed).toBe(true);

    harness.controller.dispose();
    expect(harness.availabilitySource.listenerCount()).toBe(0);
    expect(harness.freezeSource.listenerCount()).toBe(0);
    expect(harness.botConnectionReviewsSource.listenerCount()).toBe(0);
    expect(harness.foldersSidebarSource.listenerCount()).toBe(0);
    expect(harness.pendingSuggestions.listenerCount()).toBe(0);
    expect(harness.birthdaySuggestions.listenerCount()).toBe(0);
    expect(harness.birthdaySuggestions.dispose).not.toHaveBeenCalled();
  });

  it('dismisses the notification suggestion through the injected settings writer', async() => {
    const setAppSettings = vi.fn(async() => {});
    const harness = createController({
      actions: {showNotificationDismissed: vi.fn()},
      appSettingsSource: {
        get: () => ({notifications: {suggested: false}}),
        subscribe: () => () => {}
      },
      notificationSupported: true,
      setAppSettings
    });
    vi.stubGlobal('Notification', {permission: 'default'});

    expect(harness.controller.getSnapshot().kind).toBe('notifications');
    harness.controller.dismiss('notifications');
    await Promise.resolve();
    expect(setAppSettings).toHaveBeenCalledWith('notifications', 'suggested', true);
    harness.controller.dispose();
  });
});
