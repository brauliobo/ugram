import {existsSync, readFileSync} from 'node:fs';
import {describe, expect, it, vi} from 'vitest';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

vi.mock('@components/monkeys/password', () => ({default: class {
  constructor() {
    this.container = document.createElement('div');
  }
  load() {
    return Promise.resolve();
  }
  remove() {}
}}));
vi.mock('@components/passcodeLock/passcodeLockScreenController', () => ({default: {lock: vi.fn()}}));
vi.mock('@components/passcodeLock/passcodeLockScreenActions', () => ({
  createPasscodeLockScreenActions: () => ({isMyPasscode: vi.fn(), unlockWithPasscode: vi.fn()})
}));
vi.mock('@components/chat/gradientRenderer', () => ({default: {
  create: () => ({canvas: document.createElement('canvas'), gradientRenderer: {cleanup: vi.fn()}})
}}));
vi.mock('@helpers/themeController', () => ({default: {
  getTheme: () => ({name: 'day'}),
  getThemeSettings: () => ({wallpaper: {settings: {background_color: 0xffffff}}})
}}));
vi.mock('@lib/accounts/accountController', () => ({default: {getUnencryptedTotalAccounts: async() => 1}}));
vi.mock('@lib/apiManagerProxy', () => ({default: {invokeVoid: vi.fn()}}));
vi.mock('@lib/commonStateStorage', () => ({default: {get: async() => ({}), set: vi.fn()}}));

describe('sidebar lock Vue boundary', () => {
  it('compiles the native Vue/Pug lock button and lock-screen subtree', async() => {
    const modules = await Promise.all([
      import('@/vue/sidebar/LockButton.vue'),
      import('@components/passcodeLock/PasscodeLockScreen.vue'),
      import('@components/passcodeLock/PasscodeBackground.vue'),
      import('@components/passcodeLock/PasswordMonkey.vue'),
      import('@components/passcodeLock/SimplePopup.vue')
    ]);
    modules.forEach((module) => expect(module.default).toBeTruthy());
  });

  it('has no direct or transitive Solid-rendered owner in the lock path', () => {
    const files = [
      './LockButton.vue',
      './lockButtonModel.js',
      '../../components/passcodeLock/passcodeLockScreenController.js',
      '../../components/passcodeLock/PasscodeLockScreen.vue',
      '../../components/passcodeLock/PasscodeBackground.vue',
      '../../components/passcodeLock/PasswordMonkey.vue',
      '../../components/passcodeLock/SimplePopup.vue',
      '../../components/passcodeLock/passcodeLockScreenActions.js',
      '../../components/passcodeLock/passcodeLockScreenModel.js'
    ];
    const source = files.map(read).join('\n');
    expect(source).not.toMatch(/from ['"]solid-js|solid-js\/web|render\s*\(/);
    expect(source).not.toMatch(/useLockScreenHotReloadGuard|LockScreenHotReloadGuardProvider/);
    expect(source).toContain('<template lang="pug">');
  });

  it('removes each superseded zero-consumer Solid lock owner', () => {
    [
      '../../components/passcodeLock/background.jsx',
      '../../components/passcodeLock/passcodeLockScreen.jsx',
      '../../components/passcodeLock/passcodeLockScreenController.jsx',
      '../../components/passcodeLock/passwordMonkeyTsx.jsx',
      '../../components/passcodeLock/simplePopup.jsx',
      '../../lib/passcode/usePasscodeActions.js',
      '../../lib/solidjs/lockScreenHotReloadGuardProvider.jsx'
    ].forEach((path) => expect(existsSync(new URL(path, import.meta.url))).toBe(false));
  });

  it('moves passcode visibility subscription out of the legacy sidebar owner', () => {
    const sidebar = read('../../components/sidebarLeft/index.js');
    const lockButton = read('./LockButton.vue');
    expect(sidebar).not.toMatch(/addEventListener\(['"]toggle_using_passcode/);
    expect(lockButton).toContain("rootScope.addEventListener('toggle_using_passcode', listener)");
    expect(lockButton).toContain("rootScope.removeEventListener('toggle_using_passcode', listener)");
  });
});
