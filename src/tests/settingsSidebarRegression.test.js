import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createObservableSnapshot} from '@helpers/observableSnapshot';
import subscribeToRootScopeEvent from '@lib/subscribeToRootScopeEvent';
import {createAppSettingsContract} from '@lib/appSettingsContract';
import {createAdapterLifecycle} from '@/vue/adapters/lifecycle';
import {createSettingsOverviewProfileController} from '@/vue/settings/settingsOverviewProfileController';
import {BACKEND_EVENTS} from '@backend';

function createEventSource() {
  const listeners = new Map();
  return {
    source: {
      addEventListener(name, listener) {
        const set = listeners.get(name) || new Set();
        set.add(listener);
        listeners.set(name, set);
      },
      removeEventListener(name, listener) {
        listeners.get(name)?.delete(listener);
      }
    },
    emit(name, payload) {
      listeners.get(name)?.forEach((listener) => listener(payload));
    },
    listenerCount(name) {
      return listeners.get(name)?.size || 0;
    }
  };
}

describe('settings & sidebar bottom bar regressions', () => {
  it('subscribes and unsubscribes cleanly in subscribeToRootScopeEvent when lifecycle is omitted', () => {
    const eventSource = createEventSource();
    const listener = vi.fn();

    const unsubscribe = subscribeToRootScopeEvent(BACKEND_EVENTS.SETTINGS_UPDATED, listener, undefined, eventSource.source);
    expect(eventSource.listenerCount(BACKEND_EVENTS.SETTINGS_UPDATED)).toBe(1);

    eventSource.emit(BACKEND_EVENTS.SETTINGS_UPDATED, {key: 'settings.theme', value: 'night'});
    expect(listener).toHaveBeenCalledOnce();

    unsubscribe();
    expect(eventSource.listenerCount(BACKEND_EVENTS.SETTINGS_UPDATED)).toBe(0);

    eventSource.emit(BACKEND_EVENTS.SETTINGS_UPDATED, {key: 'settings.theme', value: 'day'});
    expect(listener).toHaveBeenCalledOnce();
  });

  it('supports createAppSettingsContract.subscribe with and without a lifecycle', () => {
    const eventSource = createEventSource();
    let settings = {qrCode: {selectedThemeId: 'day'}};
    const contract = createAppSettingsContract({
      get: () => settings,
      set: vi.fn()
    }, eventSource.source);

    const listenerWithoutLifecycle = vi.fn();
    const unsubscribeManual = contract.subscribe(listenerWithoutLifecycle);
    expect(eventSource.listenerCount(BACKEND_EVENTS.SETTINGS_UPDATED)).toBe(1);

    settings = {qrCode: {selectedThemeId: 'night'}};
    eventSource.emit(BACKEND_EVENTS.SETTINGS_UPDATED, {key: 'settings.qrCode.selectedThemeId', settings, value: 'night'});
    expect(listenerWithoutLifecycle).toHaveBeenCalledOnce();

    unsubscribeManual();
    expect(eventSource.listenerCount(BACKEND_EVENTS.SETTINGS_UPDATED)).toBe(0);

    const lifecycle = createAdapterLifecycle();
    const listenerWithLifecycle = vi.fn();
    contract.subscribe(listenerWithLifecycle, lifecycle);
    expect(eventSource.listenerCount(BACKEND_EVENTS.SETTINGS_UPDATED)).toBe(1);

    lifecycle.dispose();
    expect(eventSource.listenerCount(BACKEND_EVENTS.SETTINGS_UPDATED)).toBe(0);
  });

  it('mounts createSettingsOverviewProfileController with real createAppSettingsContract without crashing', () => {
    const eventSource = createEventSource();
    let settings = {qrCode: {selectedThemeId: 'day'}};
    const appSettings = createAppSettingsContract({
      get: () => settings,
      set: vi.fn()
    }, eventSource.source);
    const peerSource = createObservableSnapshot(0);
    const fullSource = createObservableSnapshot(undefined);
    const accessor = () => fullSource.getSnapshot();
    accessor.subscribe = fullSource.subscribe;

    const createController = (lifecycle) => createSettingsOverviewProfileController({
      appSettings,
      fullPeers: {
        getAccessor: () => accessor,
        request: vi.fn(() => Promise.resolve(undefined))
      },
      lifecycle,
      peerId: 42,
      peers: {
        getPeer: () => ({first_name: 'Ada', last_name: 'Lovelace', username: 'ada'}),
        source: peerSource
      }
    });

    // Without lifecycle: must not throw Cannot read properties of undefined (reading 'disposed')
    const controllerNoLifecycle = createController(undefined);
    const snapshots = [];
    controllerNoLifecycle.subscribe((snapshot) => snapshots.push(snapshot));
    expect(eventSource.listenerCount(BACKEND_EVENTS.SETTINGS_UPDATED)).toBe(1);

    settings = {qrCode: {selectedThemeId: 'night'}};
    eventSource.emit(BACKEND_EVENTS.SETTINGS_UPDATED, {key: 'settings.qrCode.selectedThemeId', settings, value: 'night'});
    expect(snapshots.at(-1).actions[0]).toMatchObject({id: 'qr', intent: {themeId: 'night'}});

    controllerNoLifecycle.dispose();
    expect(eventSource.listenerCount(BACKEND_EVENTS.SETTINGS_UPDATED)).toBe(0);

    // With lifecycle: disposes automatically when lifecycle disposes
    const lifecycle = createAdapterLifecycle();
    const controllerWithLifecycle = createController(lifecycle);
    expect(eventSource.listenerCount(BACKEND_EVENTS.SETTINGS_UPDATED)).toBe(1);
    lifecycle.dispose();
    expect(eventSource.listenerCount(BACKEND_EVENTS.SETTINGS_UPDATED)).toBe(0);
    controllerWithLifecycle.dispose();
  });

  it('wires SettingsOverviewTab with lifecycle and disposes profileController on unmount', () => {
    const source = readFileSync(resolve('src/components/vueTabs/SettingsOverviewTab.vue'), 'utf8');

    expect(source).toMatch(/createSettingsOverviewProfileController\(\{[\s\S]*?lifecycle,[\s\S]*?\}\)/);
    expect(source).toContain('profileController.dispose();');
  });

  it('re-syncs desktop bottom bar selection after SidebarSlider.selectTab pushes historyTabIds', () => {
    const sidebarSource = readFileSync(resolve('src/components/sidebarLeft/index.js'), 'utf8');

    expect(sidebarSource).toMatch(/async selectTab\(id\)\s*\{\s*const selected = await super\.selectTab\(id\);\s*if\(selected\)\s*\{\s*this\.onSomethingOpenInsideChange\(\);\s*\}\s*return selected;\s*\}/);
    expect(sidebarSource).toContain('this.openDesktopNavigationTab(AppContactsTab);');
    expect(sidebarSource).toContain('this.openDesktopNavigationTab(AppCallsTab);');
    expect(sidebarSource).toContain('this.openDesktopNavigationTab(AppSettingsTab);');
    expect(sidebarSource).toContain('this.closeTabsBeforeToken');
  });

  it('cancels stale closeTabsBefore callbacks and avoids reopening an already-active destination tab', async() => {
    vi.useFakeTimers();
    try {
      class FakeContactsTab {}
      class FakeCallsTab {}
      class FakeSettingsTab {}
      class FakeSubTab {}

      const opened = [];
      const historyTabIds = [];
      let selectedNav = 'chats';
      let closeTabsBeforeToken = 0;

      const host = {
        getHistory: () => historyTabIds,
        getTab: (ctor) => historyTabIds.find((tab) => tab instanceof ctor),
        hasTab: (ctor) => historyTabIds.some((tab) => tab instanceof ctor),
        closeEverythingInside: () => {
          const hadTabs = historyTabIds.length > 0;
          historyTabIds.length = 0;
          return hadTabs;
        },
        closeTabsUntilTab: async(target) => {
          while(historyTabIds.length && historyTabIds[historyTabIds.length - 1] !== target) {
            historyTabIds.pop();
          }
          return true;
        },
        onSomethingOpenInsideChange: () => {
          selectedNav = host.hasTab(FakeSettingsTab) ? 'settings' :
            host.hasTab(FakeCallsTab) ? 'calls' :
              host.hasTab(FakeContactsTab) ? 'contacts' : 'chats';
        },
        createTab: (ctor) => {
          const tab = new ctor();
          return {
            open: () => {
              opened.push(ctor.name);
              historyTabIds.push(tab);
              host.onSomethingOpenInsideChange();
            }
          };
        },
        async closeTabsBefore(clb) {
          const token = ++closeTabsBeforeToken;
          if(host.closeEverythingInside()) {
            await new Promise((resolvePromise) => setTimeout(resolvePromise, 200));
          }
          if(token !== closeTabsBeforeToken) {
            return;
          }
          clb();
        },
        openDesktopNavigationTab(ctor) {
          const existingTab = host.getTab(ctor);
          if(existingTab) {
            if(historyTabIds[historyTabIds.length - 1] === existingTab) {
              host.onSomethingOpenInsideChange();
              return;
            }
            void host.closeTabsUntilTab(existingTab).then(() => {
              host.onSomethingOpenInsideChange();
            });
            return;
          }
          void host.closeTabsBefore(() => {
            host.createTab(ctor).open();
          });
        }
      };

      // Open Contacts from Chats -> opens immediately and selects contacts
      host.openDesktopNavigationTab(FakeContactsTab);
      expect(opened).toEqual(['FakeContactsTab']);
      expect(selectedNav).toBe('contacts');

      // Clicking Contacts again while already on Contacts -> no duplicate open
      host.openDesktopNavigationTab(FakeContactsTab);
      expect(opened).toEqual(['FakeContactsTab']);
      expect(selectedNav).toBe('contacts');

      // Rapid switch: Contacts -> Calls (starts 200ms timer) -> Settings (cancels Calls!)
      host.openDesktopNavigationTab(FakeCallsTab);
      host.openDesktopNavigationTab(FakeSettingsTab);
      await vi.advanceTimersByTimeAsync(250);
      expect(opened).toEqual(['FakeContactsTab', 'FakeSettingsTab']);
      expect(selectedNav).toBe('settings');

      // Push a Settings sub-tab, then click Settings -> pops back to Settings root without reopening
      historyTabIds.push(new FakeSubTab());
      host.openDesktopNavigationTab(FakeSettingsTab);
      await Promise.resolve();
      expect(historyTabIds).toHaveLength(1);
      expect(historyTabIds[0]).toBeInstanceOf(FakeSettingsTab);
      expect(selectedNav).toBe('settings');
    } finally {
      vi.useRealTimers();
    }
  });
});
