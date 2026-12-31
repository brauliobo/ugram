const mocks = vi.hoisted(() => ({
  addShortcutListener: vi.fn(),
  appState: {
    settings: {
      passcode: {
        enabled: true,
        lockShortcutEnabled: true,
        lockShortcut: ['Shift']
      }
    }
  },
  apiLock: vi.fn(),
  controller: {
    getIsLocked: vi.fn(() => false),
    lock: vi.fn()
  },
  listeners: new Map(),
  rootScope: {
    addEventListener: vi.fn((name, listener) => {
      mocks.listeners.set(name, listener);
    }),
    removeEventListener: vi.fn((name, listener) => {
      if(mocks.listeners.get(name) === listener) {
        mocks.listeners.delete(name);
      }
    }),
    managers: {
      appStateManager: {
        getState: vi.fn(() => Promise.resolve(mocks.appState))
      }
    }
  }
}));

vi.mock('@components/passcodeLock/passcodeLockScreenController', () => ({default: mocks.controller}));
vi.mock('@helpers/appWindow', () => ({
  getAppWindow: () => ({document: {activeElement: null}})
}));
vi.mock('@helpers/shortcutListener', () => ({
  addShortcutListener: mocks.addShortcutListener
}));
vi.mock('@lib/apiManagerProxy', () => ({default: {lock: mocks.apiLock}}));
vi.mock('@lib/appImManager', () => ({default: {isShiftLockShortcut: false}}));
vi.mock('@lib/rootScope', () => ({default: mocks.rootScope}));

import useLockScreenShortcut from '@hooks/useLockScreenShortcut';
import {mockBackend} from '@/tests/helpers/mockBackend';

describe('lock screen shortcut controller', () => {
  beforeEach(() => {
    mocks.listeners.clear();
    mocks.addShortcutListener.mockReset();
    mocks.apiLock.mockReset();
    mocks.controller.getIsLocked.mockReturnValue(false);
    mocks.controller.lock.mockReset();
    mocks.rootScope.addEventListener.mockClear();
    mocks.rootScope.removeEventListener.mockClear();
    mocks.rootScope.managers.appStateManager.getState.mockReset().mockResolvedValue(mocks.appState);
    mockBackend({
      settings: {
        getState: mocks.rootScope.managers.appStateManager.getState
      }
    });
  });

  it('installs the configured shortcut and disposes both listeners', async() => {
    const removeShortcut = vi.fn();
    const shortcutCallback = vi.fn();
    mocks.addShortcutListener.mockImplementation((combos, callback) => {
      shortcutCallback.mockImplementation(callback);
      expect(combos).toEqual(['Shift+KeyL']);
      return removeShortcut;
    });

    const controller = useLockScreenShortcut();
    await Promise.resolve();
    await Promise.resolve();

    expect(mocks.addShortcutListener).toHaveBeenCalledOnce();
    expect(mocks.rootScope.addEventListener).toHaveBeenCalledWith('settings_updated', expect.any(Function), undefined);
    expect(mocks.rootScope.managers.appStateManager.getState).toHaveBeenCalledOnce();

    const event = {preventDefault: vi.fn()};
    shortcutCallback('Shift+KeyL', event);
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(mocks.controller.lock).toHaveBeenCalledWith(true, expect.any(Function));
    const onLock = mocks.controller.lock.mock.calls[0][1];
    onLock();
    expect(mocks.apiLock).toHaveBeenCalledOnce();

    controller.dispose();
    expect(removeShortcut).toHaveBeenCalledOnce();
    expect(mocks.rootScope.removeEventListener).toHaveBeenCalledWith('settings_updated', expect.any(Function), undefined);
  });

  it('replaces the shortcut when passcode settings change', async() => {
    const removeInitialShortcut = vi.fn();
    const removeNextShortcut = vi.fn();
    mocks.addShortcutListener
      .mockReturnValueOnce(removeInitialShortcut)
      .mockReturnValueOnce(removeNextShortcut);

    const controller = useLockScreenShortcut();
    await Promise.resolve();
    await Promise.resolve();

    const settingsListener = mocks.listeners.get('settings_updated');
    settingsListener({
      key: 'settings\u0001passcode\u0001lockShortcut',
      value: ['Ctrl']
    });

    expect(removeInitialShortcut).toHaveBeenCalledOnce();
    expect(mocks.addShortcutListener).toHaveBeenLastCalledWith(['Ctrl+KeyL'], expect.any(Function), false);
    controller.dispose();
    expect(removeNextShortcut).toHaveBeenCalledOnce();
  });
});
