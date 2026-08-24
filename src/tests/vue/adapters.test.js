import { createAdapterLifecycle, createAppSettingsAdapter, createI18nAdapter, createManagerAccess, createAppSettingsSnapshot, getUiManager, subscribeToRootScopeEvent } from '@/vue/adapters';
const mocks = vi.hoisted(() => ({
    i18n: {
        format: vi.fn(),
        getSnapshot: vi.fn(),
        subscribe: vi.fn()
    },
    setAppSettings: vi.fn(),
    appSettings: {}
}));
vi.mock('@lib/rootScope', () => ({ default: {} }));
vi.mock('@lib/langPack', () => ({ default: mocks.i18n }));
vi.mock('@lib/getProxiedManagers', () => ({ default: vi.fn() }));
vi.mock('@stores/appSettings', () => ({
    appSettings: mocks.appSettings,
    setAppSettings: mocks.setAppSettings
}));
function createEventSource() {
    const listeners = new Map();
    const source = {
        addEventListener: vi.fn((name, callback) => {
            var _a;
            ((_a = listeners.get(name)) !== null && _a !== void 0 ? _a : (listeners.set(name, new Set()), listeners.get(name))).add(callback);
        }),
        removeEventListener: vi.fn((name, callback) => {
            var _a;
            (_a = listeners.get(name)) === null || _a === void 0 ? void 0 : _a.delete(callback);
        })
    };
    return {
        source: source,
        emit(name, ...args) {
            var _a;
            (_a = listeners.get(name)) === null || _a === void 0 ? void 0 : _a.forEach((callback) => callback(...args));
        }
    };
}
function settingsFixture() {
    return {
        theme: 'day',
        notifications: {
            desktop: true
        }
    };
}
describe('Vue adapter boundaries', () => {
    beforeEach(() => {
        vi.clearAllMocks();
        mocks.i18n.format.mockReturnValue('Translated');
        mocks.i18n.getSnapshot.mockReturnValue({
            languageCode: 'pt-BR',
            normalizedLanguageCode: 'pt',
            appliedLanguageCode: 'pt-BR',
            isRTL: false
        });
        mocks.i18n.subscribe.mockReturnValue(() => {});
    });
    it('runs lifecycle cleanups once and immediately cleans late registrations', () => {
        const lifecycle = createAdapterLifecycle();
        const cleanup = vi.fn();
        const removedCleanup = vi.fn();
        const unregister = lifecycle.onDispose(removedCleanup);
        unregister();
        lifecycle.onDispose(cleanup);
        lifecycle.dispose();
        lifecycle.dispose();
        expect(removedCleanup).not.toHaveBeenCalled();
        expect(cleanup).toHaveBeenCalledOnce();
        expect(lifecycle.disposed).toBe(true);
        const lateCleanup = vi.fn();
        lifecycle.onDispose(lateCleanup);
        expect(lateCleanup).toHaveBeenCalledOnce();
    });
    it('subscribes to rootScope with lifecycle-owned unsubscription', () => {
        const eventSource = createEventSource();
        const lifecycle = createAdapterLifecycle();
        const listener = vi.fn();
        const unsubscribe = subscribeToRootScopeEvent('language_apply', listener, lifecycle, eventSource.source);
        eventSource.emit('language_apply');
        expect(listener).toHaveBeenCalledOnce();
        unsubscribe();
        eventSource.emit('language_apply');
        expect(listener).toHaveBeenCalledOnce();
        expect(eventSource.source.removeEventListener).toHaveBeenCalledOnce();
        lifecycle.dispose();
        expect(eventSource.source.removeEventListener).toHaveBeenCalledOnce();
    });
    it('does not attach a rootScope listener to a disposed lifecycle', () => {
        const eventSource = createEventSource();
        const lifecycle = createAdapterLifecycle();
        lifecycle.dispose();
        subscribeToRootScopeEvent('language_apply', vi.fn(), lifecycle, eventSource.source);
        expect(eventSource.source.addEventListener).not.toHaveBeenCalled();
    });
    it('exposes domain managers without exposing apiManager', () => {
        const appMessagesManager = { getMessage: vi.fn() };
        const source = {
            appMessagesManager,
            apiManager: { invokeApi: vi.fn() }
        };
        const access = createManagerAccess(source);
        expect(access.get('appMessagesManager')).toBe(appMessagesManager);
        expect(getUiManager('appMessagesManager', source)).toBe(appMessagesManager);
        expect(() => access.get('apiManager')).toThrow('does not expose apiManager');
    });
    it('formats plain strings and reports both language lifecycle events', () => {
        const lifecycle = createAdapterLifecycle();
        const listener = vi.fn();
        const unsubscribeSource = vi.fn();
        let publish;
        const source = mocks.i18n;
        source.subscribe.mockImplementation((callback) => {
            publish = callback;
            return unsubscribeSource;
        });
        const adapter = createI18nAdapter(source);
        const key = 'Some.Key';
        expect(adapter.t(key, ['argument'])).toBe('Translated');
        expect(mocks.i18n.format).toHaveBeenCalledWith(key, true, ['argument']);
        expect(adapter.getSnapshot()).toEqual({
            languageCode: 'pt-BR',
            normalizedLanguageCode: 'pt',
            appliedLanguageCode: 'pt-BR',
            isRTL: false
        });
        adapter.subscribe(listener, lifecycle);
        publish({
            reason: 'language_change',
            languageCode: 'es',
            snapshot: adapter.getSnapshot()
        });
        publish({
            reason: 'language_apply',
            snapshot: adapter.getSnapshot()
        });
        expect(listener).toHaveBeenNthCalledWith(1, {
            reason: 'language_change',
            languageCode: 'es',
            snapshot: adapter.getSnapshot()
        });
        expect(listener).toHaveBeenNthCalledWith(2, {
            reason: 'language_apply',
            snapshot: adapter.getSnapshot()
        });
        lifecycle.dispose();
        expect(unsubscribeSource).toHaveBeenCalledOnce();
    });
    it('does not subscribe i18n after the Vue lifecycle is disposed', () => {
        const lifecycle = createAdapterLifecycle();
        lifecycle.dispose();
        const unsubscribe = createI18nAdapter(mocks.i18n).subscribe(vi.fn(), lifecycle);
        expect(mocks.i18n.subscribe).not.toHaveBeenCalled();
        expect(unsubscribe()).toBeUndefined();
    });
    it('returns detached app-settings snapshots and persists through the existing setter', () => {
        const settings = settingsFixture();
        const source = {
            get: vi.fn(() => settings),
            set: mocks.setAppSettings
        };
        const adapter = createAppSettingsAdapter(source, createEventSource().source);
        const snapshot = adapter.getSnapshot();
        const snapshotCopy = createAppSettingsSnapshot(settings);
        expect(snapshot).toEqual(settings);
        expect(snapshot).not.toBe(settings);
        expect(snapshot.notifications).not.toBe(settings.notifications);
        expect(snapshotCopy).not.toBe(settings);
        expect(adapter.set).toBe(mocks.setAppSettings);
        adapter.setPath(['theme'], 'night');
        expect(mocks.setAppSettings).toHaveBeenCalledWith('theme', 'night');
    });
    it('publishes cloned settings updates and stops after disposal', () => {
        const eventSource = createEventSource();
        const lifecycle = createAdapterLifecycle();
        const listener = vi.fn();
        const settings = settingsFixture();
        const adapter = createAppSettingsAdapter({
            get: () => settings,
            set: mocks.setAppSettings
        }, eventSource.source);
        adapter.subscribe(listener, lifecycle);
        eventSource.emit('settings_updated', {
            key: 'settings.theme',
            value: 'night',
            settings
        });
        expect(listener).toHaveBeenCalledWith({
            key: 'settings.theme',
            value: 'night',
            settings: expect.objectContaining({ theme: 'day' })
        });
        expect(listener.mock.calls[0][0].settings).not.toBe(settings);
        lifecycle.dispose();
        eventSource.emit('settings_updated', {
            key: 'settings.theme',
            value: 'light',
            settings
        });
        expect(listener).toHaveBeenCalledOnce();
    });
});
