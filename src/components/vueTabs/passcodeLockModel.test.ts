import type {AppSettingsAdapter} from '@/vue/adapters/appSettings';
import type {State} from '@config/state';
import {createPasscodeLockController, toggleShortcutKey} from '@components/vueTabs/passcodeLockModel';

function settingsAdapter(initial: any) {
  const settings = structuredClone(initial);
  return {
    getSnapshot: () => settings,
    set: async(...path: unknown[]) => {
      const value = path.pop();
      let target = settings;
      (path as string[]).forEach((key) => target = target[key]);
      target.value = value;
    },
    setPath: async(path: readonly string[], value: unknown) => {
      let target = settings;
      path.slice(0, -1).forEach((key) => target = target[key]);
      target[path[path.length - 1]] = value;
    },
    subscribe: () => () => {}
  } as unknown as AppSettingsAdapter;
}

describe('passcode lock view models', () => {
  it('keeps the shortcut non-empty when its last modifier is toggled off', () => {
    expect(toggleShortcutKey(['Ctrl'], 'Ctrl', () => 0)).toEqual(['Alt']);
    expect(toggleShortcutKey(['Ctrl'], 'Alt')).toEqual(['Ctrl', 'Alt']);
  });

  it('loads and persists passcode settings through the app-settings adapter', async() => {
    const adapter = settingsAdapter({passcode: {
      enabled: true,
      autoLockTimeoutMins: 5,
      lockShortcutEnabled: true,
      lockShortcut: ['Ctrl']
    }});
    const controller = createPasscodeLockController({
      managers: {appStateManager: {getState: async() => ({settings: adapter.getSnapshot()} as unknown as Pick<State, 'settings'>)}},
      settingsAdapter: adapter
    });

    await controller.load();
    expect(controller.getState()).toMatchObject({
      status: 'ready',
      enabled: true,
      autoLockTimeoutMins: 5,
      lockShortcutEnabled: true,
      lockShortcut: ['Ctrl']
    });

    await controller.setAutoLockTimeout(15);
    await controller.setLockShortcutEnabled(false);
    expect(adapter.getSnapshot().passcode).toMatchObject({
      autoLockTimeoutMins: 15,
      lockShortcutEnabled: false
    });
    controller.dispose();
  });
});
