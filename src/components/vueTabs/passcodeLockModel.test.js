import {createPasscodeLockController, PasscodeMismatchError, toggleShortcutKey} from '@components/vueTabs/passcodeLockModel';
import {mockBackend} from '@/tests/helpers/mockBackend';

function settingsAdapter(initial) {
  const settings = structuredClone(initial);
  return {
    getSnapshot: () => settings,
    async setPath(path, value) {
      let target = settings;
      path.slice(0, -1).forEach((key) => target = target[key]);
      target[path.at(-1)] = value;
    },
    subscribe: () => () => {}
  };
}

describe('passcode lock view models', () => {
  it('identifies passcode confirmation mismatches without conflating action failures', () => {
    expect(new PasscodeMismatchError()).toMatchObject({name: 'PasscodeMismatchError'});
  });

  it('keeps the shortcut non-empty when its last modifier is toggled off', () => {
    expect(toggleShortcutKey(['Ctrl'], 'Ctrl', () => 0)).toEqual(['Alt']);
    expect(toggleShortcutKey(['Ctrl'], 'Alt')).toEqual(['Ctrl', 'Alt']);
  });

  it('loads and persists passcode settings through the app-settings adapter', async () => {
    const adapter = settingsAdapter({passcode: {
      enabled: true,
      autoLockTimeoutMins: 5,
      lockShortcutEnabled: true,
      lockShortcut: ['Ctrl']
    }});
    const controller = createPasscodeLockController({
      managers: ((__m) => { mockBackend({settings: {...__m.appStateManager}}); return __m; })({appStateManager: {getState: async () => ({settings: adapter.getSnapshot()})}}),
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

  it('publishes a retryable error state when settings cannot be loaded', async () => {
    const adapter = settingsAdapter({passcode: {}});
    const controller = createPasscodeLockController({
      managers: ((__m) => { mockBackend({settings: {...__m.appStateManager}}); return __m; })({appStateManager: {getState: async () => { throw new Error('offline'); }}}),
      settingsAdapter: adapter
    });

    await controller.load();
    expect(controller.getState().status).toBe('error');
    controller.dispose();
  });
});
